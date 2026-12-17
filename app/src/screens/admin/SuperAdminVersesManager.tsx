// Lazy load 5,863-verse JSON only when fallback or bundled import is needed
const getBundledBulkVerses = () => require('../../../assets/bulk_verses.json') as any[];
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  TouchableWithoutFeedback,
  ImageBackground,
} from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { LinearGradient } from 'expo-linear-gradient';
import {
  getVerseBackgroundUrl,
  fetchRelevantUnsplashForVerse,
  getCalendarDayNumber,
  isStaticCuratedBackgroundUrl,
} from '../../constants/VerseBackgrounds';
import {
  UploadCloud,
  Trash2,
  Eye,
  Pencil,
  X,
  RefreshCw,
  Database,
  Image as ImageIcon,
  Bell,
  Search,
  Calendar,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  BookOpen,
  Plus,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import VerseNotificationService from '../../services/VerseNotificationService';
import { useAdminTheme, createAdminThemedStyles } from '../../utils/adminThemeHelper';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PERIOD_NAMES = ['Morning', 'Afternoon', 'Evening', 'Night'];
const PERIOD_TIMES = ['6:00 AM', '12:00 PM', '6:00 PM', '9:00 PM'];
const PERIOD_COLORS = ['#F59E0B', '#3B82F6', '#A855F7', '#06B6D4'];
const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Module-level cache for instant 0ms tab switching
let cachedUpcomingVerses: any[] | null = null;
let cachedTotalVerses: number = 0;
let cachedAllVerses: any[] = [];
let allVersesLastDoc: any = null;
let allVersesHasMore: boolean = true;

export default function SuperAdminVersesManager({ searchQuery: externalQuery = '' }: { searchQuery?: string }) {
  const navigation = useNavigation<any>();
  const {
    isDark,
    screenBg,
    cardSurface,
    secondarySurface,
    primaryText,
    secondaryText,
    borderColor: adminBorderColor,
  } = useAdminTheme();

  const [upcomingVerses, setUpcomingVerses] = useState<any[]>(cachedUpcomingVerses || []);
  const [allVerses, setAllVerses] = useState<any[]>(cachedAllVerses);
  const [totalVerses, setTotalVerses] = useState<number>(cachedTotalVerses || 5863);

  const [loading, setLoading] = useState(!cachedUpcomingVerses);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [showTools, setShowTools] = useState(false);

  const [timelineTab, setTimelineTab] = useState<'upcoming' | 'all'>('upcoming');
  const [selectedPeriod, setSelectedPeriod] = useState('All');
  const [localSearchQuery, setLocalSearchQuery] = useState(externalQuery);
  const [editingVerse, setEditingVerse] = useState<any | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newVerse, setNewVerse] = useState({
    verseEn: '',
    referenceEn: '',
    verseTe: '',
    referenceTe: '',
    period: 'Morning',
    autoFetchImage: true,
  });

  const PERIOD_OPTIONS = [
    { label: 'All', period: 'All', count: totalVerses },
    { label: '🌅 Morning (6 AM)', period: 'Morning' },
    { label: '☀️ Afternoon (12 PM)', period: 'Afternoon' },
    { label: '🌇 Evening (6 PM)', period: 'Evening' },
    { label: '🌙 Night (9 PM)', period: 'Night' },
  ];

  // Anchor date: Today at local midnight
  const todayMidnight = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }, []);

  // Compute Fast Future Schedule:
  // Dynamically aligned with the global anchor schedule
  const getFastSchedule = useCallback((index: number) => {
    const total = totalVerses || 5863;
    const safeIdx = ((typeof index === 'number' && index >= 0) ? index : 0) % total;

    const todayIndices = VerseNotificationService.getIndicesForDate(new Date(), total);
    const todayBase = todayIndices[0];
    const diffIndex = safeIdx - todayBase;
    const daysOffset = Math.floor(diffIndex / 4);
    const periodIndex = safeIdx % 4;
    const period = PERIOD_NAMES[periodIndex] || 'Morning';
    const periodTime = PERIOD_TIMES[periodIndex] || '6:00 AM';

    const isToday = daysOffset === 0;
    const isTomorrow = daysOffset === 1;

    let label = '';
    if (isToday) {
      label = `Today · ${period} (${periodTime})`;
    } else if (isTomorrow) {
      label = `Tomorrow · ${period} (${periodTime})`;
    } else {
      const targetTime = todayMidnight + daysOffset * MS_PER_DAY;
      const d = new Date(targetTime);
      label = `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} · ${period} (${periodTime})`;
    }

    return { label, period, periodTime, periodIndex, isToday, isTomorrow, daysOffset };
  }, [totalVerses, todayMidnight]);

  // Fetch upcoming verses for the next 30 days (120 verses from index 0)
  const fetchUpcomingVerses = async (forceRefresh = false) => {
    if (!forceRefresh && cachedUpcomingVerses && cachedUpcomingVerses.length > 0) {
      setUpcomingVerses(cachedUpcomingVerses);
      setTotalVerses(cachedTotalVerses);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      // 1. Fetch metadata total
      let total = 0;
      try {
        const metaDoc = await firestore().collection('daily_verses_meta').doc('metadata').get();
        const metaExists = typeof metaDoc.exists === 'function' ? metaDoc.exists() : metaDoc.exists;
        total = metaExists ? (metaDoc.data()?.totalVerses || 0) : 0;
      } catch (err) {
        console.warn('Could not read daily_verses_meta:', err);
      }

      if (total === 0) {
        try {
          const bundled = getBundledBulkVerses();
          total = bundled.length || 5863;
        } catch (_) {
          total = 5863;
        }
      }

      setTotalVerses(total);
      cachedTotalVerses = total;

      const COUNT = 120; // Next 30 upcoming days (4 per day)
      const todayIndices = VerseNotificationService.getIndicesForDate(new Date(), total);
      const todayBase = todayIndices[0] || 0;
      let fetched: any[] = [];
      try {
        const snap = await firestore().collection('daily_verses')
          .where('index', '>=', todayBase)
          .where('index', '<', todayBase + COUNT)
          .get();
        fetched = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      } catch (fErr) {
        console.warn('Firestore range query failed, falling back to bundled verses:', fErr);
      }

      // Offline / fallback if Firestore returned nothing: populate from bundled verses
      if (fetched.length === 0) {
        try {
          const bundled = getBundledBulkVerses();
          for (let offset = 0; offset < COUNT; offset++) {
            const idx = (todayBase + offset) % total;
            const bv = bundled[idx];
            if (bv) {
              fetched.push({
                id: `verse_${idx}`,
                index: idx,
                verseEn: bv.verseEn,
                verseTe: bv.verseTe,
                referenceEn: bv.referenceEn,
                referenceTe: bv.referenceTe,
              });
            }
          }
        } catch (_) {}
      }

      // Sort chronologically starting from Today (index 0, 1, 2...) and deduplicate by index
      const indexMap = new Map<number, any>();
      for (const item of fetched) {
        const idx = typeof item.index === 'number' ? item.index : -1;
        if (idx >= 0) {
          const existing = indexMap.get(idx);
          if (!existing) {
            indexMap.set(idx, item);
          } else {
            const tExisting = existing.updatedAt?.toMillis ? existing.updatedAt.toMillis() : (existing.updatedAt || existing.createdAt || 0);
            const tItem = item.updatedAt?.toMillis ? item.updatedAt.toMillis() : (item.updatedAt || item.createdAt || 0);
            if (tItem >= tExisting) {
              indexMap.set(idx, item);
            }
          }
        }
      }
      fetched = Array.from(indexMap.values());
      fetched.sort((a, b) => a.index - b.index);

      cachedUpcomingVerses = fetched;
      setUpcomingVerses(fetched);
    } catch (error) {
      console.error('Error fetching upcoming verses:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Fetch initial page of All Verses (paginated 50 items)
  const fetchAllVersesInitial = async () => {
    if (cachedAllVerses.length > 0) {
      setAllVerses(cachedAllVerses);
      return;
    }
    try {
      setLoading(true);
      const snap = await firestore().collection('daily_verses')
        .orderBy('index')
        .limit(50)
        .get();

      let docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      if (docs.length === 0) {
        try {
          const bundled = getBundledBulkVerses();
          docs = bundled.slice(0, 50).map((bv: any, idx: number) => ({
            id: `verse_${idx}`,
            index: idx,
            verseEn: bv.verseEn,
            verseTe: bv.verseTe,
            referenceEn: bv.referenceEn,
            referenceTe: bv.referenceTe,
          }));
        } catch (_) {}
      }

      cachedAllVerses = docs;
      allVersesLastDoc = snap.docs[snap.docs.length - 1] || null;
      allVersesHasMore = snap.docs.length === 50;
      setAllVerses(docs);
    } catch (e) {
      console.error('Error fetching all verses:', e);
      try {
        const bundled = getBundledBulkVerses();
        const docs = bundled.slice(0, 50).map((bv: any, idx: number) => ({
          id: `verse_${idx}`,
          index: idx,
          verseEn: bv.verseEn,
          verseTe: bv.verseTe,
          referenceEn: bv.referenceEn,
          referenceTe: bv.referenceTe,
        }));
        cachedAllVerses = docs;
        setAllVerses(docs);
      } catch (_) {}
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleLoadMoreAll = async () => {
    if (loadingMore || !allVersesHasMore || !allVersesLastDoc || timelineTab !== 'all') return;
    try {
      setLoadingMore(true);
      const snap = await firestore().collection('daily_verses')
        .orderBy('index')
        .startAfter(allVersesLastDoc)
        .limit(50)
        .get();

      if (snap.docs.length > 0) {
        const newDocs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const updated = [...allVerses, ...newDocs];
        cachedAllVerses = updated;
        allVersesLastDoc = snap.docs[snap.docs.length - 1];
        allVersesHasMore = snap.docs.length === 50;
        setAllVerses(updated);
      } else {
        allVersesHasMore = false;
      }
    } catch (e) {
      console.error('Error loading more verses:', e);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchUpcomingVerses();
  }, []);

  const handleTabSwitch = (tab: 'upcoming' | 'all') => {
    setTimelineTab(tab);
    if (tab === 'all' && allVerses.length === 0) {
      fetchAllVersesInitial();
    }
  };

  // Filter memoization
  const activeList = timelineTab === 'upcoming' ? upcomingVerses : allVerses;
  const filteredVerses = useMemo(() => {
    const query = (localSearchQuery || externalQuery).trim().toLowerCase();

    return activeList.filter(v => {
      const periodIdx = (typeof v.index === 'number' && v.index >= 0) ? (v.index % 4) : 0;
      const period = PERIOD_NAMES[periodIdx] || 'Morning';

      // 1. Period filter
      if (selectedPeriod !== 'All' && period !== selectedPeriod) {
        return false;
      }

      // 2. Search filter
      if (query.length > 0) {
        const vEn = (v.verseEn || '').toLowerCase();
        const vTe = (v.verseTe || '').toLowerCase();
        const rEn = (v.referenceEn || '').toLowerCase();
        const rTe = (v.referenceTe || '').toLowerCase();
        if (!vEn.includes(query) && !vTe.includes(query) && !rEn.includes(query) && !rTe.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [activeList, selectedPeriod, localSearchQuery, externalQuery]);

  // Reassign all 5,863 verses to future schedule starting from Today
  const handleReassignSchedule = async () => {
    const today = new Date();
    const todayLabel = `${MONTH_NAMES[today.getMonth()]} ${today.getDate()}, ${today.getFullYear()}`;
    Alert.alert(
      'Reassign Schedule to Future Dates',
      `This will remove all past dates from the schedule and assign all 5,863 verses sequentially starting from Today (${todayLabel}) through 2030.\n\n• Zero past dates\n• Zero lost verses\n• Zero duplicated verses\n• Complete 4-year schedule\n\nDo you want to proceed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reassign Schedule',
          style: 'default',
          onPress: async () => {
            try {
              setIsUpdating(true);
              const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
              
              await firestore().collection('daily_verses_meta').doc('metadata').set({
                scheduleStartDate: todayStr,
                totalVerses: totalVerses || 5863,
                lastReassignedAt: firestore.FieldValue.serverTimestamp(),
                lastUpdatedAt: firestore.FieldValue.serverTimestamp(),
                reassignedBy: 'admin',
              }, { merge: true });
              await VerseNotificationService.invalidateCache();

              cachedUpcomingVerses = null;
              cachedAllVerses = [];
              await fetchUpcomingVerses(true);

              Alert.alert(
                'Schedule Reassigned',
                `Successfully updated! All 5,863 verses are now assigned to future dates starting from Today (${todayLabel}). The schedule covers the next 1,466 days (~4 years) with zero past dates.`
              );
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to reassign schedule');
            } finally {
              setIsUpdating(false);
            }
          },
        },
      ]
    );
  };

  const handleCreateVerse = async () => {
    if (!newVerse.verseEn?.trim() || !newVerse.referenceEn?.trim()) {
      Alert.alert('Required Fields', 'Please enter at least the English Verse text and Scripture Reference.');
      return;
    }
    try {
      setIsCreating(true);
      let imageUrl: string | null = null;
      let photographer = '';
      let theme = 'nature sunrise';

      const periodIdx = PERIOD_NAMES.indexOf(newVerse.period);
      const todayIndices = VerseNotificationService.getIndicesForDate(new Date(), totalVerses || 5863);
      const targetIndex = todayIndices[periodIdx >= 0 ? periodIdx : 0] ?? (periodIdx >= 0 ? periodIdx : 0);

      if (newVerse.autoFetchImage) {
        try {
          const fetched = await fetchRelevantUnsplashForVerse(
            {
              index: targetIndex,
              verseEn: newVerse.verseEn.trim(),
              referenceEn: newVerse.referenceEn.trim(),
            },
            newVerse.period,
            getCalendarDayNumber(new Date())
          );
          if (fetched) {
            imageUrl = fetched.url;
            photographer = fetched.photographer;
            theme = fetched.theme;
          }
        } catch (imgErr) {
          console.warn('Auto fetch Unsplash image error:', imgErr);
        }
      }

      // Check if a document already exists with this index to prevent duplicates
      const existingSnap = await firestore().collection('daily_verses').where('index', '==', targetIndex).get();
      const docRef = !existingSnap.empty ? existingSnap.docs[0].ref : firestore().collection('daily_verses').doc();

      // If multiple duplicate docs exist for this index in Firestore, clean up the redundant ones
      if (existingSnap.docs.length > 1) {
        for (let i = 1; i < existingSnap.docs.length; i++) {
          await existingSnap.docs[i].ref.delete().catch(() => {});
        }
      }

      const versePayload: any = {
        id: docRef.id,
        index: targetIndex,
        verseEn: newVerse.verseEn.trim(),
        referenceEn: newVerse.referenceEn.trim(),
        verseTe: (newVerse.verseTe?.trim() || newVerse.verseEn.trim()),
        referenceTe: (newVerse.referenceTe?.trim() || newVerse.referenceEn.trim()),
        createdAt: firestore.FieldValue.serverTimestamp(),
        updatedAt: firestore.FieldValue.serverTimestamp(),
      };

      if (imageUrl) {
        versePayload.backgroundUrl = imageUrl;
        versePayload.unsplashPhotographer = photographer;
        versePayload.backgroundTheme = theme;
      }

      await docRef.set(versePayload);

      // Trigger global real-time synchronization and invalidate local cache
      await firestore().collection('daily_verses_meta').doc('metadata').set({
        lastUpdatedAt: firestore.FieldValue.serverTimestamp(),
      }, { merge: true }).catch(() => {});
      await VerseNotificationService.invalidateCache();

      const updateList = (list: any[]) => [versePayload, ...list.filter(v => v.index !== targetIndex && v.id !== docRef.id)].sort((a, b) => a.index - b.index);
      setUpcomingVerses(prev => updateList(prev));
      setAllVerses(prev => updateList(prev));
      if (cachedUpcomingVerses) cachedUpcomingVerses = updateList(cachedUpcomingVerses);
      if (cachedAllVerses) cachedAllVerses = updateList(cachedAllVerses);

      Alert.alert('Success', 'New Daily Verse created and scheduled successfully!');
      setShowCreateModal(false);
      setNewVerse({
        verseEn: '',
        referenceEn: '',
        verseTe: '',
        referenceTe: '',
        period: 'Morning',
        autoFetchImage: true,
      });
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e?.message || 'Failed to create verse.');
    } finally {
      setIsCreating(false);
    }
  };
  const handleUpdateVerse = async () => {
    if (!editingVerse || !editingVerse.id) return;
    setIsUpdating(true);
    try {
      await firestore().collection('daily_verses').doc(editingVerse.id).update({
        verseEn: (editingVerse.verseEn || '').trim(),
        verseTe: (editingVerse.verseTe || '').trim(),
        referenceEn: (editingVerse.referenceEn || '').trim(),
        referenceTe: (editingVerse.referenceTe || '').trim(),
        updatedAt: firestore.FieldValue.serverTimestamp(),
      });

      // Trigger global real-time synchronization and invalidate local cache
      await firestore().collection('daily_verses_meta').doc('metadata').set({
        lastUpdatedAt: firestore.FieldValue.serverTimestamp(),
      }, { merge: true }).catch(() => {});
      await VerseNotificationService.invalidateCache();

      const updateList = (list: any[]) => list.map(v => (v.id === editingVerse.id ? editingVerse : v));
      setUpcomingVerses(prev => updateList(prev));
      setAllVerses(prev => updateList(prev));
      if (cachedUpcomingVerses) cachedUpcomingVerses = updateList(cachedUpcomingVerses);
      if (cachedAllVerses) cachedAllVerses = updateList(cachedAllVerses);

      setEditingVerse(null);
      Alert.alert('Success', 'Verse updated successfully!');
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to update verse.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteVerse = async (id: string, refText: string) => {
    Alert.alert(
      'Delete Verse',
      `Are you sure you want to delete this verse (${refText || 'Selected'})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await firestore().collection('daily_verses').doc(id).delete();
              await firestore().collection('daily_verses_meta').doc('metadata').set({
                lastUpdatedAt: firestore.FieldValue.serverTimestamp(),
              }, { merge: true }).catch(() => {});
              await VerseNotificationService.invalidateCache();

              const filterList = (list: any[]) => list.filter(v => v.id !== id);
              setUpcomingVerses(prev => filterList(prev));
              setAllVerses(prev => filterList(prev));
              if (cachedUpcomingVerses) cachedUpcomingVerses = filterList(cachedUpcomingVerses);
              if (cachedAllVerses) cachedAllVerses = filterList(cachedAllVerses);
              Alert.alert('Deleted', 'Verse deleted successfully.');
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Failed to delete verse.');
            }
          },
        },
      ]
    );
  };

  const handleClearAll = async () => {
    Alert.alert('Confirm Delete', 'Are you sure you want to delete ALL daily verses from Firestore?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete All',
        style: 'destructive',
        onPress: async () => {
          setIsUploading(true);
          try {
            const snapshot = await firestore().collection('daily_verses').get();
            const commitPromises: Promise<any>[] = [];
            let batch = firestore().batch();
            let ops = 0;
            snapshot.docs.forEach(doc => {
              batch.delete(doc.ref);
              ops++;
              if (ops % 450 === 0) {
                commitPromises.push(batch.commit());
                batch = firestore().batch();
              }
            });
            if (ops % 450 !== 0) {
              commitPromises.push(batch.commit());
            }
            await Promise.all(commitPromises);
            await VerseNotificationService.invalidateCache();
            cachedUpcomingVerses = null;
            cachedAllVerses = [];
            fetchUpcomingVerses(true);
          } catch (e) {
            console.error(e);
          } finally {
            setIsUploading(false);
          }
        },
      },
    ]);
  };

  const handleBulkUpload = async (directData?: any) => {
    try {
      const parsedData = directData || JSON.parse(jsonInput);
      if (!Array.isArray(parsedData)) {
        Alert.alert('Error', 'Input must be a JSON array of verses.');
        return;
      }

      setIsUploading(true);
      const versesRef = firestore().collection('daily_verses');

      let count = 0;
      let index = 0;
      const batches = [];
      let currentBatch = firestore().batch();

      for (const verse of parsedData) {
        if (verse.verseEn && verse.verseTe) {
          const docRef = versesRef.doc();
          currentBatch.set(docRef, {
            ...verse,
            index: index,
            createdAt: firestore.FieldValue.serverTimestamp(),
          });
          count++;
          index++;

          if (count % 450 === 0) {
            batches.push(currentBatch.commit());
            currentBatch = firestore().batch();
          }
        }
      }

      if (count % 450 !== 0) {
        batches.push(currentBatch.commit());
      }

      await Promise.all(batches);

      await firestore().collection('daily_verses_meta').doc('metadata').set({
        totalVerses: count,
        scheduleStartDate: new Date().toISOString().split('T')[0],
        updatedAt: firestore.FieldValue.serverTimestamp(),
        lastUpdatedAt: firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
      await VerseNotificationService.invalidateCache();

      Alert.alert('Success', `Successfully uploaded ${count} verses.`);
      setJsonInput('');
      setShowInput(false);
      cachedUpcomingVerses = null;
      cachedAllVerses = [];
      fetchUpcomingVerses(true);
    } catch (error) {
      console.error(error);
      Alert.alert('Invalid JSON', 'Please check your JSON format.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadBundledVerses = () => {
    Alert.alert(
      'Import Bundled Verses',
      'Import all 5,863 bundled Scripture verses into Firestore? This will populate the entire future daily verse database.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Import (5,863)',
          onPress: async () => {
            try {
              const bundled = getBundledBulkVerses();
              await handleBulkUpload(bundled);
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Failed to load bundled verses');
            }
          },
        },
      ]
    );
  };

  const handleFetchUnsplashBackgrounds = async () => {
    try {
      setIsUpdating(true);
      const missing = upcomingVerses
        .filter(v => !v.backgroundUrl || !v.isDynamicUnsplash || isStaticCuratedBackgroundUrl(v.backgroundUrl))
        .slice(0, 12);
      if (missing.length === 0) {
        Alert.alert('Up to Date', 'Upcoming verses already have unique verse-relevant Unsplash backgrounds.');
        setIsUpdating(false);
        return;
      }
      const usedSet = new Set<string>(
        upcomingVerses
          .filter(v => v.backgroundUrl && !isStaticCuratedBackgroundUrl(v.backgroundUrl))
          .map(v => v.backgroundUrl)
      );
      let updated = 0;
      const CHUNK_SIZE = 4;
      for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
        const chunk = missing.slice(i, i + CHUNK_SIZE);
        await Promise.all(
          chunk.map(async (verse) => {
            const schedule = getFastSchedule(verse.index);
            const dayNum = getCalendarDayNumber(new Date()) + (schedule.daysOffset || 0);
            try {
              const fetched = await fetchRelevantUnsplashForVerse(verse, schedule.period, dayNum, usedSet);
              if (fetched && fetched.url) {
                await firestore().collection('daily_verses').doc(verse.id).set({
                  ...verse,
                  backgroundUrl: fetched.url,
                  isDynamicUnsplash: true,
                  unsplashPhotographer: fetched.photographer,
                  backgroundTheme: fetched.theme,
                  updatedAt: firestore.FieldValue.serverTimestamp(),
                }, { merge: true });
                verse.backgroundUrl = fetched.url;
                verse.isDynamicUnsplash = true;
                updated++;
              }
            } catch (err) {
              console.warn('Unsplash fetch error:', err);
            }
          })
        );
      }
      await VerseNotificationService.invalidateCache();
      Alert.alert('Success', `Updated ${updated} verses with fresh, verse-relevant Unsplash backgrounds.`);
      cachedUpcomingVerses = null;
      fetchUpcomingVerses(true);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to fetch backgrounds');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleTestNotifications = async () => {
    try {
      const h = new Date().getHours();
      let currentPeriod = 'Night';
      if (h >= 5 && h < 12) currentPeriod = 'Morning';
      else if (h >= 12 && h < 17) currentPeriod = 'Afternoon';
      else if (h >= 17 && h < 21) currentPeriod = 'Evening';

      const periodIndices: Record<string, number> = { Morning: 0, Afternoon: 1, Evening: 2, Night: 3 };
      const targetIdx = periodIndices[currentPeriod] ?? 3;
      const targetVerse = upcomingVerses.find(v => v.index === targetIdx) || upcomingVerses[0] || allVerses[0];

      const success = await VerseNotificationService.triggerTestPair(targetVerse, currentPeriod);
      if (success) {
        Alert.alert(
          'Notification Sent',
          `Sent 1 combined bilingual notification for ${currentPeriod}:\n"${targetVerse?.referenceEn || 'Scripture'}"\n\nCheck your notification drawer!`
        );
      } else {
        Alert.alert('Error', 'Failed to trigger test notification.');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to trigger test notification');
    }
  };

  // Render a Single Verse Card
  const renderVerseItem = useCallback(({ item }: { item: any }) => {
    const schedule = getFastSchedule(item.index);
    const bgUrl = getVerseBackgroundUrl(item, schedule.period, item.index);

    return (
      <View
        style={[
          styles.verseCard,
          {
            backgroundColor: '#141414',
            borderColor: adminBorderColor,
            overflow: 'hidden',
          },
        ]}
      >
        <ImageBackground
          source={{ uri: bgUrl }}
          style={StyleSheet.absoluteFillObject}
          imageStyle={{ borderRadius: 14, opacity: 0.65 }}
          resizeMode="cover"
        />
        <LinearGradient
          colors={['rgba(0, 0, 0, 0.45)', 'rgba(0, 0, 0, 0.78)']}
          style={StyleSheet.absoluteFillObject}
        />
        {/* Card Header Badge Row */}
        <View style={styles.cardHeaderRow}>
          <View
            style={[
              styles.schedulePill,
              {
                backgroundColor: 'rgba(0, 0, 0, 0.55)',
                borderColor: 'rgba(255, 255, 255, 0.2)',
              },
              schedule.isToday && styles.schedulePillToday,
              schedule.isTomorrow && styles.schedulePillTomorrow,
            ]}
          >
            <Text
              style={[
                styles.schedulePillText,
                { color: '#FFFFFF' },
                schedule.isToday && { color: '#FBBF24' },
                schedule.isTomorrow && { color: '#38BDF8' },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {schedule.isToday ? '🌟 ' : '📅 '}{schedule.label}
            </Text>
          </View>

          <View style={styles.cardHeaderRight}>
            <View style={[styles.indexPill, { backgroundColor: 'rgba(0, 0, 0, 0.55)' }]}>
              <Text style={[styles.indexPillText, { color: '#E2E8F0' }]}>Idx #{item.index}</Text>
            </View>
            <TouchableOpacity
              onPress={() => setEditingVerse({ ...item })}
              style={[styles.cardActionBtn, { backgroundColor: 'rgba(255, 255, 255, 0.18)' }]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Pencil size={15} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleDeleteVerse(item.id, item.referenceEn || item.referenceTe)}
              style={[styles.cardActionBtn, styles.deleteActionBtn]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Trash2 size={15} color="#EF4444" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Scripture Content */}
        <View style={styles.cardScriptureBody}>
          <Text style={[styles.verseEn, { color: '#FFFFFF' }]}>"{item.verseEn}"</Text>
          <Text style={[styles.refEn, { color: '#FBBF24' }]}>— {item.referenceEn}</Text>

          <View style={[styles.verseDivider, { backgroundColor: 'rgba(255, 255, 255, 0.15)' }]} />

          <Text style={[styles.verseTe, { color: '#F8FAFC' }]}>"{item.verseTe}"</Text>
          <Text style={[styles.refTe, { color: '#FBBF24' }]}>— {item.referenceTe}</Text>
        </View>

        {/* Card Footer Info */}
        <View style={[styles.cardFooter, { borderTopColor: 'rgba(255, 255, 255, 0.15)' }]}>
          <View style={styles.slotTag}>
            <Clock size={12} color="#CBD5E1" />
            <Text style={[styles.slotTagText, { color: '#CBD5E1' }]}>
              Slot {schedule.periodIndex + 1} · {schedule.periodTime}
            </Text>
          </View>

          <View style={styles.imageTag}>
            <ImageIcon size={12} color="#10B981" />
            <Text style={styles.imageTagText}>Image Ready</Text>
          </View>
        </View>
      </View>
    );
  }, [getFastSchedule, isDark, adminBorderColor]);

  // ListHeaderComponent: Everything at the top scrolls seamlessly with the verses
  const renderListHeader = () => (
    <View style={styles.scrollableHeaderContainer}>
      {/* ── 1. Hero Stats Grid ── */}
      <View style={[styles.statsCard, { backgroundColor: cardSurface, borderColor: adminBorderColor }]}>
        <View style={styles.statsTopRow}>
          <View style={[styles.statsIconWrap, { backgroundColor: secondarySurface }]}>
            <BookOpen size={20} color={primaryText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.statsHeading, { color: primaryText }]}>Daily Verses Master Schedule</Text>
            <Text style={[styles.statsSubheading, { color: secondaryText }]}>Deterministic 4-Slot Multi-Year Rotation</Text>
          </View>
          <View style={styles.activeBadge}>
            <View style={styles.activeDot} />
            <Text style={styles.activeBadgeText}>Active</Text>
          </View>
        </View>

        <View style={[styles.statsGrid, { backgroundColor: secondarySurface, borderColor: adminBorderColor }]}>
          <View style={styles.statTile}>
            <Text style={[styles.statNumber, { color: primaryText }]}>5,863</Text>
            <Text style={[styles.statLabel, { color: secondaryText }]}>Total Verses</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={[styles.statNumber, { color: primaryText }]}>4 / Day</Text>
            <Text style={[styles.statLabel, { color: secondaryText }]}>Time Slots</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={[styles.statNumber, { color: primaryText }]}>1,466</Text>
            <Text style={[styles.statLabel, { color: secondaryText }]}>Days Covered</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={[styles.statNumber, { color: '#10B981' }]}>0</Text>
            <Text style={[styles.statLabel, { color: secondaryText }]}>Past Dates</Text>
          </View>
        </View>
      </View>

      {/* ── 2. Schedule Reassign Action Banner ── */}
      <View style={[styles.reassignBanner, { backgroundColor: cardSurface, borderColor: adminBorderColor }]}>
        <View style={styles.reassignLeft}>
          <Calendar size={20} color={primaryText} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.reassignTitle, { color: primaryText }]}>Schedule Starting Today</Text>
            <Text style={[styles.reassignSub, { color: secondaryText }]}>
              All 5,863 verses are scheduled into future dates (through late 2030) with zero past dates.
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.reassignBtn, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }]}
          onPress={handleReassignSchedule}
          disabled={isUpdating}
          activeOpacity={0.8}
        >
          {isUpdating ? (
            <ActivityIndicator size="small" color={isDark ? '#000000' : '#FFFFFF'} />
          ) : (
            <>
              <CheckCircle2 size={14} color={isDark ? '#000000' : '#FFFFFF'} />
              <Text style={[styles.reassignBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>Reassign</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* ── 3. Search Bar ── */}
      <View style={[styles.searchBar, { backgroundColor: cardSurface, borderColor: adminBorderColor }]}>
        <Search size={16} color={secondaryText} />
        <TextInput
          style={[styles.searchInput, { color: primaryText }]}
          placeholder="Search verses by scripture text or reference..."
          placeholderTextColor={secondaryText}
          value={localSearchQuery}
          onChangeText={setLocalSearchQuery}
        />
        {localSearchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setLocalSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <X size={16} color={secondaryText} />
          </TouchableOpacity>
        )}
      </View>

      {/* ── 4. Timeline Tab Toggle (Long Pill Badge with Outlined Inner Buttons) ── */}
      <View style={[styles.tabToggleRow, { backgroundColor: cardSurface, borderColor: adminBorderColor }]}>
        <TouchableOpacity
          style={[
            styles.tabToggleBtn,
            {
              backgroundColor: 'transparent',
              borderColor:
                timelineTab === 'upcoming'
                  ? isDark ? '#FFFFFF' : '#0F172A'
                  : 'transparent',
              borderWidth: timelineTab === 'upcoming' ? 1.4 : 1,
            },
          ]}
          onPress={() => handleTabSwitch('upcoming')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.tabToggleTxt,
              {
                color: timelineTab === 'upcoming' ? primaryText : secondaryText,
                fontWeight: timelineTab === 'upcoming' ? '700' : '500',
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            🌟 Today & Upcoming (30 Days)
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tabToggleBtn,
            {
              backgroundColor: 'transparent',
              borderColor:
                timelineTab === 'all'
                  ? isDark ? '#FFFFFF' : '#0F172A'
                  : 'transparent',
              borderWidth: timelineTab === 'all' ? 1.4 : 1,
            },
          ]}
          onPress={() => handleTabSwitch('all')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.tabToggleTxt,
              {
                color: timelineTab === 'all' ? primaryText : secondaryText,
                fontWeight: timelineTab === 'all' ? '700' : '500',
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            📚 All Verses ({totalVerses || 5863})
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── 5. Period Filter Pills ── */}
      <View style={styles.periodPillRow}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={PERIOD_OPTIONS}
          keyExtractor={item => item.period}
          contentContainerStyle={{ paddingHorizontal: 2 }}
          renderItem={({ item }) => {
            const isActive = selectedPeriod === item.period;
            return (
              <TouchableOpacity
                style={[
                  styles.periodChip,
                  {
                    backgroundColor: isActive ? (isDark ? '#FFFFFF' : '#0F172A') : cardSurface,
                    borderColor: isActive ? (isDark ? '#FFFFFF' : '#0F172A') : adminBorderColor,
                  },
                ]}
                onPress={() => setSelectedPeriod(item.period)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.periodChipText,
                    {
                      color: isActive ? (isDark ? '#000000' : '#FFFFFF') : secondaryText,
                      fontWeight: isActive ? '800' : '600',
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* ── 6. Admin Tools Collapsible Accordion ── */}
      <View style={[styles.toolsCard, { backgroundColor: cardSurface, borderColor: adminBorderColor }]}>
        <TouchableOpacity
          style={styles.toolsHeader}
          onPress={() => setShowTools(!showTools)}
          activeOpacity={0.8}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Database size={16} color={primaryText} />
            <Text style={[styles.toolsTitle, { color: primaryText }]}>Admin Controls & Quick Tools</Text>
          </View>
          {showTools ? <ChevronUp size={18} color={secondaryText} /> : <ChevronDown size={18} color={secondaryText} />}
        </TouchableOpacity>

        {showTools && (
          <View style={styles.toolsBody}>
            <View style={styles.toolBtnRow}>
              <TouchableOpacity
                style={[styles.toolBtn, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }]}
                onPress={() => {
                  const firstVerse = upcomingVerses[0] || allVerses[0];
                  if (firstVerse) {
                    navigation.navigate('VerseOfTheDay', { verseId: firstVerse.id, period: 'Morning' });
                  } else {
                    Alert.alert('No verses', 'Load verses first to preview UI.');
                  }
                }}
                activeOpacity={0.8}
              >
                <Eye size={15} color={isDark ? '#000000' : '#FFFFFF'} />
                <Text style={[styles.toolBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>Test Verse UI</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.toolBtn, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }]}
                onPress={handleTestNotifications}
                activeOpacity={0.8}
              >
                <Bell size={15} color={isDark ? '#000000' : '#FFFFFF'} />
                <Text style={[styles.toolBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>Test Verse Push</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.toolBtnRow}>
              <TouchableOpacity
                style={[styles.toolBtn, { backgroundColor: secondarySurface, borderWidth: 1, borderColor: adminBorderColor }]}
                onPress={handleLoadBundledVerses}
                disabled={isUploading}
                activeOpacity={0.8}
              >
                <Database size={15} color={primaryText} />
                <Text style={[styles.toolBtnText, { color: primaryText }]}>Seed 5,863 Verses</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.toolBtn, { backgroundColor: secondarySurface, borderWidth: 1, borderColor: adminBorderColor }]}
                onPress={handleFetchUnsplashBackgrounds}
                disabled={isUpdating}
                activeOpacity={0.8}
              >
                <ImageIcon size={15} color={primaryText} />
                <Text style={[styles.toolBtnText, { color: primaryText }]}>Fetch Images</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.toolBtnRow}>
              <TouchableOpacity
                style={[styles.toolBtn, { backgroundColor: secondarySurface, borderWidth: 1, borderColor: adminBorderColor }]}
                onPress={() => setShowInput(!showInput)}
                activeOpacity={0.8}
              >
                <UploadCloud size={15} color={primaryText} />
                <Text style={[styles.toolBtnText, { color: primaryText }]}>{showInput ? 'Hide JSON' : 'Upload JSON'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.toolBtn, { backgroundColor: secondarySurface, borderWidth: 1, borderColor: adminBorderColor }]}
                onPress={() => {
                  cachedUpcomingVerses = null;
                  cachedAllVerses = [];
                  fetchUpcomingVerses(true);
                }}
                activeOpacity={0.8}
              >
                <RefreshCw size={15} color={primaryText} />
                <Text style={[styles.toolBtnText, { color: primaryText }]}>Refresh List</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.toolBtn, { backgroundColor: '#EF4444', flex: 0.6 }]}
                onPress={handleClearAll}
                activeOpacity={0.8}
              >
                <Trash2 size={15} color="#FFF" />
                <Text style={styles.toolBtnText}>Clear</Text>
              </TouchableOpacity>
            </View>

            {/* JSON Bulk Upload Section */}
            {showInput && (
              <View style={[styles.jsonUploadBox, { backgroundColor: secondarySurface, borderColor: adminBorderColor }]}>
                <Text style={[styles.jsonLabel, { color: primaryText }]}>Paste JSON Array of Verses:</Text>
                <Text style={[styles.jsonHelper, { color: secondaryText }]}>
                  Format: [{`{ "verseEn": "...", "referenceEn": "...", "verseTe": "...", "referenceTe": "..." }`}]
                </Text>
                <TextInput
                  style={[styles.jsonInput, { backgroundColor: cardSurface, color: primaryText, borderColor: adminBorderColor, borderWidth: 1 }]}
                  multiline
                  value={jsonInput}
                  onChangeText={setJsonInput}
                  placeholder="[ { ... } ]"
                  placeholderTextColor={secondaryText}
                />
                <TouchableOpacity
                  style={[styles.jsonSubmitBtn, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }]}
                  onPress={() => handleBulkUpload()}
                  disabled={isUploading}
                >
                  {isUploading ? (
                    <ActivityIndicator color={isDark ? '#000000' : '#FFFFFF'} size="small" />
                  ) : (
                    <Text style={[styles.jsonSubmitBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>Upload to Database</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>

      {/* ── 7. Result Header Label ── */}
      <View style={styles.resultsHeaderRow}>
        <Text style={[styles.resultsTitle, { color: primaryText }]}>
          {timelineTab === 'upcoming' ? 'Upcoming 30-Day Schedule' : 'Complete Scripture Catalog'}
        </Text>
        <Text style={[styles.resultsCount, { color: secondaryText }]}>
          Showing {filteredVerses.length} verses
        </Text>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={primaryText} />
          <Text style={[styles.loadingText, { color: secondaryText }]}>Loading future verse schedule...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredVerses}
          keyExtractor={item => item.id}
          renderItem={renderVerseItem}
          ListHeaderComponent={renderListHeader}
          contentContainerStyle={styles.listContentContainer}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          onEndReached={timelineTab === 'all' ? handleLoadMoreAll : undefined}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                cachedUpcomingVerses = null;
                cachedAllVerses = [];
                fetchUpcomingVerses(true);
              }}
              tintColor={primaryText}
              colors={[primaryText]}
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: 20 }}>
                <ActivityIndicator size="small" color={primaryText} />
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <BookOpen size={40} color={secondaryText} />
              <Text style={[styles.emptyTitle, { color: primaryText }]}>No Verses Found</Text>
              <Text style={[styles.emptySub, { color: secondaryText }]}>
                {localSearchQuery.trim()
                  ? `No verses matched "${localSearchQuery}". Try another keyword or reference.`
                  : 'No scheduled verses for this filter.'}
              </Text>
            </View>
          }
        />
      )}

      {/* ── Edit Modal ── */}
      {editingVerse && (
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: cardSurface, borderColor: adminBorderColor }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pencil size={18} color={primaryText} />
                <Text style={[styles.modalTitle, { color: primaryText }]}>Edit Scripture Verse</Text>
              </View>
              <TouchableOpacity onPress={() => setEditingVerse(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={20} color={secondaryText} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: secondaryText }]}>Verse Text (English)</Text>
            <TextInput
              style={[styles.modalInput, { height: 75, backgroundColor: secondarySurface, color: primaryText, borderColor: adminBorderColor }]}
              multiline
              value={editingVerse.verseEn}
              onChangeText={t => setEditingVerse({ ...editingVerse, verseEn: t })}
              placeholderTextColor={secondaryText}
            />

            <Text style={[styles.inputLabel, { color: secondaryText }]}>Reference (English)</Text>
            <TextInput
              style={[styles.modalInput, { height: 42, backgroundColor: secondarySurface, color: primaryText, borderColor: adminBorderColor }]}
              value={editingVerse.referenceEn}
              onChangeText={t => setEditingVerse({ ...editingVerse, referenceEn: t })}
              placeholderTextColor={secondaryText}
            />

            <Text style={[styles.inputLabel, { color: secondaryText }]}>Verse Text (Telugu)</Text>
            <TextInput
              style={[styles.modalInput, { height: 75, backgroundColor: secondarySurface, color: primaryText, borderColor: adminBorderColor }]}
              multiline
              value={editingVerse.verseTe}
              onChangeText={t => setEditingVerse({ ...editingVerse, verseTe: t })}
              placeholderTextColor={secondaryText}
            />

            <Text style={[styles.inputLabel, { color: secondaryText }]}>Reference (Telugu)</Text>
            <TextInput
              style={[styles.modalInput, { height: 42, backgroundColor: secondarySurface, color: primaryText, borderColor: adminBorderColor }]}
              value={editingVerse.referenceTe}
              onChangeText={t => setEditingVerse({ ...editingVerse, referenceTe: t })}
              placeholderTextColor={secondaryText}
            />

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { backgroundColor: secondarySurface }]}
                onPress={() => setEditingVerse(null)}
              >
                <Text style={[styles.modalCancelBtnText, { color: primaryText }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalSaveBtn, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }]}
                onPress={handleUpdateVerse}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <ActivityIndicator color={isDark ? '#000000' : '#FFFFFF'} size="small" />
                ) : (
                  <Text style={[styles.modalSaveBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = createAdminThemedStyles(StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  listContentContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  scrollableHeaderContainer: {
    paddingTop: 10,
    paddingBottom: 8,
  },

  // 1. Stats Card
  statsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statsTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 10,
  },
  statsIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.2,
  },
  statsSubheading: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 5,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  activeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#10B981',
  },
  statsGrid: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statTile: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  statLabel: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },

  // 2. Reassign Banner
  reassignBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  reassignLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reassignTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  reassignSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 15,
  },
  reassignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  reassignBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // 3. Search Bar
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 13,
    padding: 0,
  },

  // 4. Tab Toggle Row (Long Capsule Badge Container)
  tabToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    padding: 4,
    marginBottom: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabToggleBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
  tabToggleTxt: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '500',
  },

  // 5. Period Chips
  periodPillRow: {
    marginBottom: 12,
  },
  periodChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    marginRight: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  periodChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  periodChipText: {
    color: '#64748B',
    fontWeight: '600',
    fontSize: 11,
  },
  periodChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // 6. Tools Card
  toolsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  toolsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  toolsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  toolsBody: {
    padding: 12,
    paddingTop: 0,
    gap: 8,
  },
  toolBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toolBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    gap: 6,
  },
  toolBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  jsonUploadBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 12,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  jsonLabel: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  jsonHelper: {
    color: '#64748B',
    fontSize: 10,
    marginBottom: 8,
  },
  jsonInput: {
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    height: 110,
    borderRadius: 8,
    padding: 10,
    fontSize: 11,
    textAlignVertical: 'top',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  jsonSubmitBtn: {
    backgroundColor: '#0F172A',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  jsonSubmitBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },

  // 7. Results Header
  resultsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 4,
  },
  resultsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  resultsCount: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },

  // Verse Card
  verseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  schedulePill: {
    flexShrink: 1,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  schedulePillToday: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: '#F59E0B',
  },
  schedulePillTomorrow: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: '#38BDF8',
  },
  schedulePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  indexPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  indexPillText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  cardActionBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteActionBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },

  // Scripture text
  cardScriptureBody: {
    marginBottom: 10,
  },
  verseEn: {
    color: '#0F172A',
    fontSize: 14,
    fontStyle: 'italic',
    lineHeight: 20,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  refEn: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'right',
  },
  verseDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 8,
  },
  verseTe: {
    color: '#0F172A',
    fontSize: 14,
    lineHeight: 21,
  },
  refTe: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'right',
  },

  // Footer info
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
  },
  slotTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  slotTagText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  imageTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 4,
  },
  imageTagText: {
    fontSize: 10,
    color: '#10B981',
    fontWeight: '600',
  },
  noImageTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  noImageTagText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '500',
  },

  // Loading & Empty States
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 12,
    fontWeight: '500',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },
  emptyTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 4,
  },
  emptySub: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },

  addVerseHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  addVerseHeaderBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  createPeriodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  createPeriodChip: {
    flex: 1,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  createPeriodChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  createPeriodChipText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
  },
  createPeriodChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  autoImageToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
    marginBottom: 16,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#64748B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  autoImageToggleText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '500',
  },
  // Edit Modal
  modalOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    padding: 16,
    zIndex: 100,
  },
  keyboardAvoidingWrap: {
    width: '100%',
    maxHeight: '92%',
    justifyContent: 'center',
  },
  modalScrollContent: {
    paddingBottom: 24,
    flexGrow: 1,
  },
  modalCard: {
    maxHeight: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '800',
  },
  inputLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  modalInput: {
    backgroundColor: '#F1F5F9',
    color: '#0F172A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    textAlignVertical: 'top',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalCancelBtnText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  modalSaveBtn: {
    flex: 1,
    backgroundColor: '#0F172A',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
}));
