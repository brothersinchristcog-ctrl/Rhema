import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
  StatusBar,
  Platform,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Keyboard,
  BackHandler,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  CheckCircle,
  MessageCircle,
  CheckCircle2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Heart,
  BookOpen,
  MoreVertical,
  Check,
  Sparkles,
  Send,
} from 'lucide-react-native';
import { loadStartupFonts } from '../utils/ThumbnailTypography';
import { useAuth } from '../context/AuthContext';
import { useChurch } from '../context/ChurchContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import FirestoreService, { AppMember } from '../services/FirestoreService';
import { BibleService } from '../services/BibleService';
import { PrayerRequest } from '../types/schema';
import { getInstantMemory, loadWithInstantCache, makeScopedCacheKey } from '../utils/instantCache';
import {
  shouldShowTabSpinner,
  tryAcquireInFlightFetch,
  releaseInFlightFetch,
} from '../utils/tabLoadingHelper';

interface PrayerFormProps {
  prayerInput: string;
  setPrayerInput: (text: string) => void;
  category: string;
  setCategory: (cat: string) => void;
  categories: Array<{ label: string; icon: string }>;
  isSubmitting: boolean;
  handleSubmit: () => void;
  isPublic: boolean;
  setIsPublic: (val: boolean) => void;
}

const getPrayerCategoryLabel = (label: string, t: any) => {
  if (!label) return '';
  const normalized = label.trim().toLowerCase();
  if (normalized.includes('me')) {
    return t('prayer.categories.prayForMe');
  }
  if (normalized.includes('family')) {
    return t('prayer.categories.prayForFamily');
  }
  if (normalized.includes('healing')) {
    return t('prayer.categories.prayForHealing');
  }
  if (normalized.includes('peace') || normalized.includes('strength')) {
    return t('prayer.categories.prayForPeaceAndStrength');
  }
  if (normalized.includes('other')) {
    return t('prayer.categories.other');
  }
  return label;
};

const PrayerForm = ({
  prayerInput,
  setPrayerInput,
  category,
  setCategory,
  categories,
  isSubmitting,
  handleSubmit,
  isPublic,
  setIsPublic
}: PrayerFormProps) => {
  const { t } = useLanguage();
  const { isDark, colors } = useTheme();
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const borderTone = isDark ? 'rgba(212, 181, 158, 0.55)' : '#7C5C48';
  const sideFadeMid = isDark ? 'rgba(212, 181, 158, 0.2)' : 'rgba(124, 92, 72, 0.35)';
  const selectedCatObj =
    categories.find((c) => c.label === category) || categories[0];

  return (
    <LinearGradient
      colors={
        isDark
          ? ['rgba(212, 181, 158, 0.14)', 'rgba(212, 181, 158, 0.04)', 'rgba(0, 0, 0, 0)']
          : ['rgba(124, 92, 72, 0.10)', 'rgba(124, 92, 72, 0.03)', 'rgba(255, 255, 255, 0)']
      }
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={[
        styles.composeCard,
        {
          borderTopColor: borderTone,
        },
      ]}
    >
      {/* Left 1px Border Line: Visible upper half, fading smoothly to transparent */}
      <LinearGradient
        pointerEvents="none"
        colors={[borderTone, sideFadeMid, 'rgba(255, 255, 255, 0)']}
        locations={[0, 0.4, 0.65]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.composeSideBorderLeft}
      />
      {/* Right 1px Border Line: Visible upper half, fading smoothly to transparent */}
      <LinearGradient
        pointerEvents="none"
        colors={[borderTone, sideFadeMid, 'rgba(255, 255, 255, 0)']}
        locations={[0, 0.4, 0.65]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.composeSideBorderRight}
      />
      <View
        style={[
          styles.composeHeader,
          {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
          },
        ]}
      >
        <Text style={[styles.dropdownFieldLabel, { color: colors.textSecondary }]}>
          {t('prayer.selectCategory')}
        </Text>
        <TouchableOpacity
          style={[
            styles.categoryDropdownTrigger,
            {
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
            },
          ]}
          onPress={() => setCategoryDropdownOpen((prev) => !prev)}
          activeOpacity={0.8}
        >
          <Text style={styles.catIcon}>{selectedCatObj?.icon || '🙏'}</Text>
          <Text
            style={[styles.categoryDropdownValue, { color: colors.text }]}
            numberOfLines={1}
          >
            {getPrayerCategoryLabel(category, t)}
          </Text>
          {categoryDropdownOpen ? (
            <ChevronUp size={16} color={colors.textSecondary} />
          ) : (
            <ChevronDown size={16} color={colors.textSecondary} />
          )}
        </TouchableOpacity>
      </View>

      {categoryDropdownOpen && (
        <View
          style={[
            styles.categoryDropdownMenu,
            {
              backgroundColor: isDark ? '#18181B' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0',
            },
          ]}
        >
          {categories.map((cat, idx) => {
            const isSelected = category === cat.label;
            return (
              <TouchableOpacity
                key={cat.label}
                style={[
                  styles.categoryDropdownOption,
                  idx < categories.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: isDark
                      ? 'rgba(255, 255, 255, 0.08)'
                      : '#F1F5F9',
                  },
                  isSelected && {
                    backgroundColor: isDark
                      ? 'rgba(255, 255, 255, 0.08)'
                      : '#F8FAFC',
                  },
                ]}
                onPress={() => {
                  setCategory(cat.label);
                  setCategoryDropdownOpen(false);
                }}
                activeOpacity={0.75}
              >
                <Text style={styles.catIcon}>{cat.icon}</Text>
                <Text
                  style={[
                    styles.categoryDropdownOptionTxt,
                    {
                      color: colors.text,
                      fontWeight: isSelected ? '800' : '600',
                    },
                  ]}
                >
                  {getPrayerCategoryLabel(cat.label, t)}
                </Text>
                {isSelected && (
                  <Check size={16} color={isDark ? '#FFFFFF' : '#000000'} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <View style={styles.composeBody}>
        <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
          {t('prayer.detailedRequest')}
        </Text>
        <TextInput
          style={[
            styles.composeInput,
            {
              backgroundColor: isDark ? '#18181B' : '#FFFFFF',
              borderColor: isDark ? 'rgba(212, 181, 158, 0.35)' : '#94A3B8',
              color: colors.text,
            },
          ]}
          placeholder={t('prayer.requestPlaceholder')}
          placeholderTextColor={isDark ? '#71717A' : '#64748B'}
          multiline
          numberOfLines={4}
          value={prayerInput}
          onChangeText={setPrayerInput}
          blurOnSubmit={false}
        />

        {/* Public checkbox above the button */}
        <TouchableOpacity
          style={styles.publicCheckboxRow}
          onPress={() => setIsPublic(!isPublic)}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <View
            style={[
              styles.checkboxBox,
              {
                borderColor: isPublic
                  ? isDark ? '#FFFFFF' : '#0F172A'
                  : isDark ? 'rgba(255, 255, 255, 0.4)' : '#94A3B8',
                backgroundColor: isPublic
                  ? isDark ? '#FFFFFF' : '#0F172A'
                  : 'transparent',
              },
            ]}
          >
            {isPublic && (
              <Check size={13} color={isDark ? '#000000' : '#FFFFFF'} strokeWidth={3} />
            )}
          </View>
          <Text
            style={[styles.publicCheckboxLabel, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            Share publicly on the church prayer wall
          </Text>
        </TouchableOpacity>

        {/* Full-width circle-pill Post to the Wall button */}
        <TouchableOpacity
          style={[
            styles.postWallBtn,
            { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' },
            isSubmitting && { opacity: 0.7 },
          ]}
          onPress={handleSubmit}
          disabled={isSubmitting}
          activeOpacity={0.85}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={isDark ? '#000000' : '#FFFFFF'} />
          ) : (
            <Text style={[styles.postWallBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
              Post to the Wall
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
};

export default function PrayerWallScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { user, member: authMember } = useAuth();
  const { churchId } = useChurch();
  const { isDark, toggleTheme, colors } = useTheme();
  const { t } = useLanguage();
  const prayerCacheKey = makeScopedCacheKey(
    'prayers_list_v2',
    churchId,
    user?.uid || authMember?.id || 'guest'
  );
  const initialPrayers = getInstantMemory<PrayerRequest[]>(prayerCacheKey);
  const [member, setMember] = useState<AppMember | null>(authMember as AppMember | null);
  const [prayers, setPrayers] = useState<PrayerRequest[]>(() => initialPrayers || []);
  const [loading, setLoading] = useState(() => !initialPrayers?.length);
  const [refreshing, setRefreshing] = useState(false);
  const hasPrayersRef = React.useRef<boolean>(Boolean(initialPrayers?.length));
  const inFlightMapRef = React.useRef<Map<string, number>>(new Map());
  const [prayedSet, setPrayedSet] = useState(new Set<string>());
  const [replyInputs, setReplyInputs] = useState<{ [key: string]: string }>({});
  const [submittingReplyId, setSubmittingReplyId] = useState<string | null>(null);

  // Form State
  const [prayerInput, setPrayerInput] = useState('');
  const [category, setCategory] = useState('Pray for me');
  const [isPublic, setIsPublic] = useState(false);
  const [activeTab, setActiveTab] = useState<'my_requests' | 'public_requests'>(route?.params?.tab || 'my_requests');
  const [allPrayersCategory, setAllPrayersCategory] = useState<string>('All');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [menuVisible, setMenuVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const flatListRef = React.useRef<FlatList<PrayerRequest>>(null);

  useEffect(() => {
    loadStartupFonts().catch(() => {});
  }, []);

  const handleBackPress = React.useCallback(() => {
    if (activeTab === 'public_requests') {
      setActiveTab('my_requests');
      return true;
    }
    navigation.goBack();
    return true;
  }, [activeTab, navigation]);

  useEffect(() => {
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeTab === 'public_requests') {
        setActiveTab('my_requests');
        return true;
      }
      return false;
    });
    return () => backSub.remove();
  }, [activeTab]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (route?.params?.tab) {
      setActiveTab(route.params.tab);
    }
  }, [route?.params?.tab]);

  const categories = [
    { label: 'Pray for me', icon: '👤' },
    { label: 'Pray for my family', icon: '🏠' },
    { label: 'Pray for healing', icon: '🏥' },
    { label: 'Pray for peace and strength', icon: '🕊️' },
    { label: 'Other (if necessary)', icon: '✨' }
  ];

  const syncPrayedSetFromList = (list: PrayerRequest[]) => {
    const uid = user?.uid;
    const phone = user?.phoneNumber;
    if (!uid && !phone) return;
    const alreadyPrayed = new Set<string>();
    list.forEach((p: any) => {
      if (
        (uid && p.prayedBy?.includes(uid)) ||
        (phone && p.prayedBy?.includes(phone))
      ) {
        alreadyPrayed.add(p.id);
      }
    });
    setPrayedSet(alreadyPrayed);
  };

  const fetchPrayers = async (contactId?: string, isRefreshing = false) => {
    const fetchKey = `prayers_${prayerCacheKey}_${contactId || 'public'}`;
    if (!isRefreshing && !tryAcquireInFlightFetch(inFlightMapRef.current, fetchKey)) {
      return;
    }

    const memHit = getInstantMemory<PrayerRequest[]>(prayerCacheKey);
    if (memHit?.length) {
      hasPrayersRef.current = true;
      setPrayers(memHit);
      syncPrayedSetFromList(memHit);
      setLoading(false);
    } else if (!hasPrayersRef.current && !isRefreshing) {
      setLoading(true);
    }

    try {
      await loadWithInstantCache<PrayerRequest[]>({
        key: prayerCacheKey,
        screenName: 'PrayerWall',
        freshSkipMs: 60 * 1000,
        forceRefresh: isRefreshing,
        fetcher: () => FirestoreService.getPrayerRequests({ contactId }),
        onCached: (cached) => {
          hasPrayersRef.current = (cached || []).length > 0;
          setPrayers(cached);
          syncPrayedSetFromList(cached);
          setLoading(false);
        },
        onFresh: (data) => {
          hasPrayersRef.current = (data || []).length > 0;
          setPrayers(data);
          syncPrayedSetFromList(data);
          setLoading(false);
        },
      });
    } catch (error) {
      console.error('Error fetching prayers:', error);
    } finally {
      releaseInFlightFetch(inFlightMapRef.current, fetchKey);
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      const knownMemberId = authMember?.id || member?.id;
      if (authMember && !member) {
        setMember(authMember as AppMember);
      }
      if (knownMemberId) {
        fetchPrayers(knownMemberId, false);
        return;
      }
      if (user?.phoneNumber) {
        const result = await FirestoreService.checkContactExists(user.phoneNumber);
        if (result?.exists && result.member) {
          setMember(result.member);
          fetchPrayers(result.member.id, false);
          return;
        }
      }
      fetchPrayers(undefined, false);
    };
    init();
  }, [user?.uid, user?.phoneNumber, authMember?.id, churchId]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchPrayers(member?.id || undefined, true);
  };

  const handleSubmit = async () => {
    if (!prayerInput.trim()) {
      Alert.alert(t('prayer.missingInfo'), t('prayer.pleaseShareRequest'));
      return;
    }

    const submitterName = (member?.name || authMember?.name || user?.displayName || '').trim() || 'Church Member';
    const submitterPhone = user?.phoneNumber || member?.phone || authMember?.phone || '';
    const submitterId = member?.id || authMember?.id || user?.uid || null;

    setIsSubmitting(true);
    try {
      await FirestoreService.submitPrayerRequest({
        name: submitterName,
        memberName: submitterName,
        authorName: submitterName,
        phone: submitterPhone,
        contactId: submitterId,
        request: prayerInput,
        category: category,
        isAnonymous: false,
        uid: user?.uid || submitterId,
        type: isPublic ? 'public' : 'private',
        isPublic: isPublic
      });

      setShowSuccess(true);
      setPrayerInput('');
      fetchPrayers(member?.id || undefined, true);
    } catch (err) {
      Alert.alert(t('common.error'), t('prayer.submitError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const getTimeAgo = (rawDate: any) => {
    try {
      // Firestore Timestamp has a .toDate() method
      const date: Date = rawDate?.toDate ? rawDate.toDate()
        : rawDate instanceof Date ? rawDate
          : new Date(rawDate);

      if (!date || isNaN(date.getTime())) return 'Recently';

      const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
      if (seconds < 60) return 'Just now';
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return `${minutes}m ago`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours}h ago`;
      const days = Math.floor(hours / 24);
      if (days === 1) return 'Yesterday';
      if (days < 7) return `${days} days ago`;
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch {
      return 'Recently';
    }
  };



  const handleReplySubmit = async (caseId: string) => {
    const comment = replyInputs[caseId]?.trim();
    if (!comment) return;

    setSubmittingReplyId(caseId);
    try {
      const authorName = member?.name || user?.displayName || 'Member';
      await FirestoreService.addPrayerComment(caseId, comment, authorName, 'member');
      setReplyInputs(prev => ({ ...prev, [caseId]: '' }));
      fetchPrayers(member?.id || undefined, true);
    } catch (err) {
      Alert.alert('Error', 'Unable to post comment. Please try again.');
    } finally {
      setSubmittingReplyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    Alert.alert(
      t('prayer.deleteRequestTitle'),
      t('prayer.deleteRequestConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await FirestoreService.deletePrayerRequest(id);
              fetchPrayers(member?.id || undefined, true);
            } catch (err) {
              Alert.alert(t('common.error'), t('prayer.submitError'));
            }
          }
        }
      ]
    );
  };

  const handlePray = async (id: string) => {
    if (prayedSet.has(id)) return;
    const uid = user?.uid || user?.phoneNumber || 'anon';
    const memberName = member?.name || user?.displayName || 'A Member';
    // Optimistic update
    setPrayedSet(prev => new Set([...prev, id]));
    setPrayers(prev => prev.map(p =>
      p.id === id
        ? { ...p, prayCount: (p.prayCount || 0) + 1, prayedByNames: [...(p.prayedByNames || []), memberName] }
        : p
    ));
    try {
      await FirestoreService.incrementPrayCount(id, uid, memberName);
    } catch (err) {
      // Rollback on failure
      setPrayedSet(prev => { const s = new Set(prev); s.delete(id); return s; });
      setPrayers(prev => prev.map(p =>
        p.id === id
          ? { ...p, prayCount: Math.max(0, (p.prayCount || 0) - 1), prayedByNames: (p.prayedByNames || []).filter(n => n !== memberName) }
          : p
      ));
      Alert.alert('Error', 'Could not record your prayer. Try again.');
    }
  };

  const renderPrayerItem = ({ item, index }: { item: PrayerRequest; index: number }) => {
    const isAnswered = item.isAnswered;
    const initial = item.name.charAt(0).toUpperCase();
    const isOwner = !!(user?.phoneNumber && item.phone && user.phoneNumber === item.phone)
      || !!(member?.id && (item.contactId === member.id || item.authorId === member.id));
    const hasPrayed = prayedSet.has(item.id) || !!(user?.uid && item.prayedBy?.includes(user.uid))
      || !!(user?.phoneNumber && item.prayedBy?.includes(user.phoneNumber));
    const isPublicTab = activeTab === 'public_requests';
    const isExpanded = expandedItems.has(item.id);
    const prayedNames: string[] = Array.isArray(item.prayedByNames) ? item.prayedByNames : [];
    const prayCount = item.prayCount || 0;
    const versePosterName =
      (item as any).lastAdminName ||
      item.replies?.find((r: any) => r.senderRole === 'admin' || r.isAdmin)?.author ||
      item.replies?.[0]?.author ||
      'Pastor';

    const toggleExpand = () => {
      setExpandedItems(prev => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id); else next.add(item.id);
        return next;
      });
    };

    // ── PUBLIC PRAYERS TAB ─────────────────────────────────
    if (isPublicTab) {
      return (
        <View
          style={[
            styles.editorialCard,
            {
              backgroundColor: isDark ? '#18181B' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.24)' : '#B8C0CC',
            },
          ]}
        >
          {/* Header: Soft Lavender Avatar + Name/Time */}
          <View style={styles.editorialCardHeader}>
            <View
              style={[
                styles.editorialAvatar,
                { backgroundColor: isDark ? 'rgba(139, 92, 246, 0.22)' : '#EAE6F3' },
              ]}
            >
              <Text
                style={[
                  styles.editorialAvatarText,
                  { color: isDark ? '#E4E4E7' : '#1E2448' },
                ]}
              >
                {initial}
              </Text>
            </View>
            <View style={styles.editorialHeaderInfo}>
              <Text
                style={[styles.editorialName, { color: isDark ? '#FFFFFF' : '#1B2333' }]}
                numberOfLines={1}
              >
                {item.name}
              </Text>
              <Text style={[styles.editorialTime, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
                {getTimeAgo(item.createdAt)}
              </Text>
            </View>
          </View>

          {/* Editorial Serif Prayer Text */}
          <Text
            style={[
              styles.editorialPrayerText,
              { color: isDark ? '#F4F4F5' : '#1B2333' },
            ]}
          >
            {item.text}
          </Text>

          {/* Attached Bible Verse from Pastor */}
          {(item.bibleVerse || item.verseReference) ? (
            <View style={{
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#F8FAFC',
              borderRadius: 12,
              padding: 12,
              marginBottom: 14,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                  <BookOpen size={14} color={isDark ? '#CBD5E1' : '#334155'} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: isDark ? '#F1F5F9' : '#1E293B' }} numberOfLines={1}>
                    {item.bibleVerse || item.verseReference}
                  </Text>
                </View>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: isDark ? '#94A3B8' : '#64748B', flexShrink: 0 }} numberOfLines={1}>
                  — {versePosterName}
                </Text>
              </View>
              {item.verseText ? (
                <Text style={{ fontSize: 12.5, fontStyle: 'italic', color: isDark ? '#CBD5E1' : '#475569', lineHeight: 18 }}>
                  "{BibleService.cleanVerseText(item.verseText)}"
                </Text>
              ) : null}
              {item.verseTextTe && BibleService.cleanVerseText(item.verseTextTe) !== BibleService.cleanVerseText(item.verseText || '') ? (
                <Text style={{ fontSize: 11.5, fontStyle: 'italic', color: isDark ? '#94A3B8' : '#64748B', marginTop: 3, lineHeight: 16 }}>
                  "{BibleService.cleanVerseText(item.verseTextTe)}"
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* Footer: People Praying Count (tappable to expand) + Outlined "I prayed" Pill */}
          <View style={styles.editorialFooterRow}>
            <TouchableOpacity
              onPress={toggleExpand}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <Text style={[styles.editorialPrayingCount, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
                {prayCount} {prayCount === 1 ? 'person' : 'people'} praying
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.editorialPrayBtn,
                {
                  borderColor: isDark ? '#FFFFFF' : '#1E2448',
                  backgroundColor: hasPrayed
                    ? isDark ? '#FFFFFF' : '#1E2448'
                    : 'transparent',
                },
              ]}
              onPress={() => handlePray(item.id)}
              disabled={hasPrayed}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.editorialPrayBtnTxt,
                  {
                    color: hasPrayed
                      ? isDark ? '#000000' : '#FFFFFF'
                      : isDark ? '#FFFFFF' : '#1E2448',
                  },
                ]}
              >
                {hasPrayed ? 'Prayed ✓' : 'I prayed'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Dropdown: Members Praying List */}
          {isExpanded && prayedNames.length > 0 && (
            <View style={[styles.prayingNamesBox, { marginTop: 12 }]}>
              <Text style={[styles.prayingNamesHeader, { color: colors.textSecondary }]}>{t('prayer.membersPraying')}</Text>
              {prayedNames.map((name, idx) => (
                <View key={idx} style={styles.prayingNameRow}>
                  <View style={[styles.prayingNameDot, { backgroundColor: colors.accent }]} />
                  <Text style={[styles.prayingNameText, { color: colors.text }]}>{name}</Text>
                </View>
              ))}
            </View>
          )}
          {isExpanded && prayedNames.length === 0 && (
            <Text style={{ fontSize: 13, color: '#94a3b8', marginTop: 10, fontStyle: 'italic' }}>
              {t('prayer.beFirstToPray')}
            </Text>
          )}
        </View>
      );
    }

    // ── MY REQUESTS TAB ────────────────────────────────────
    return (
      <View
        style={[
          styles.editorialCard,
          {
            backgroundColor: isDark ? '#18181B' : '#FFFFFF',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.24)' : '#B8C0CC',
          },
        ]}
      >
        {/* Header */}
        <View style={styles.editorialCardHeader}>
          <View
            style={[
              styles.editorialAvatar,
              {
                backgroundColor: item.isAnswered
                  ? isDark ? 'rgba(22, 163, 74, 0.22)' : '#DCFCE7'
                  : isDark ? 'rgba(139, 92, 246, 0.22)' : '#EAE6F3',
              },
            ]}
          >
            <Text
              style={[
                styles.editorialAvatarText,
                {
                  color: item.isAnswered
                    ? isDark ? '#4ADE80' : '#15803D'
                    : isDark ? '#E4E4E7' : '#1E2448',
                },
              ]}
            >
              {initial}
            </Text>
          </View>
          <View style={styles.editorialHeaderInfo}>
            <Text
              style={[styles.editorialName, { color: isDark ? '#FFFFFF' : '#1B2333' }]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            <Text style={[styles.editorialTime, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
              {getTimeAgo(item.createdAt)}
              {item.isAnswered ? ` · ${t('prayer.answered')}` : ''}
            </Text>
          </View>
          {isOwner && (
            <TouchableOpacity onPress={() => handleDelete(item.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Trash2 size={17} color="#ef4444" />
            </TouchableOpacity>
          )}
        </View>

        {/* Editorial Serif Prayer Text */}
        <Text
          style={[
            styles.editorialPrayerText,
            { color: isDark ? '#F4F4F5' : '#1B2333' },
          ]}
        >
          {item.text}
        </Text>

        {/* Attached Bible Verse from Pastor */}
        {(item.bibleVerse || item.verseReference) ? (
          <View style={{
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#F8FAFC',
            borderRadius: 12,
            padding: 12,
            marginTop: 4,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                <BookOpen size={14} color={isDark ? '#CBD5E1' : '#334155'} />
                <Text style={{ fontSize: 13, fontWeight: '800', color: isDark ? '#F1F5F9' : '#1E293B' }} numberOfLines={1}>
                  {item.bibleVerse || item.verseReference}
                </Text>
              </View>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: isDark ? '#94A3B8' : '#64748B', flexShrink: 0 }} numberOfLines={1}>
                — {versePosterName}
              </Text>
            </View>
            {item.verseText ? (
              <Text style={{ fontSize: 13, fontStyle: 'italic', color: isDark ? '#CBD5E1' : '#475569', lineHeight: 18 }}>
                "{BibleService.cleanVerseText(item.verseText)}"
              </Text>
            ) : null}
            {item.verseTextTe && BibleService.cleanVerseText(item.verseTextTe) !== BibleService.cleanVerseText(item.verseText || '') ? (
              <Text style={{ fontSize: 12, fontStyle: 'italic', color: isDark ? '#94A3B8' : '#64748B', marginTop: 4, lineHeight: 17 }}>
                "{BibleService.cleanVerseText(item.verseTextTe)}"
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Chat-Style Replies Thread: Pastor on Left, Member Comments on Right */}
        {item.isAnswered && item.replies && item.replies.length > 0 && (
          <View style={styles.chatThreadWrap}>
            {item.replies.map((reply: any, idx: number) => {
              const replyAuthorLower = String(reply.author || '').trim().toLowerCase();
              const replyBodyTrim = String(reply.body || '').trim();
              const lastAdminRespTrim = String((item as any).lastAdminResponse || '').trim();

              let isPastorMessage = false;
              if (reply.senderRole === 'admin' || reply.isAdmin === true) {
                isPastorMessage = true;
              } else if (reply.senderRole === 'member') {
                isPastorMessage = false;
              } else {
                // Legacy comments without senderRole:
                // 1) Matches lastAdminResponse from markAsAnswered
                // 2) First reply on an answered prayer (member cannot comment until pastor answers)
                // 3) Author title includes pastor/admin/church/leader
                const matchesLastAdmin = Boolean(lastAdminRespTrim && replyBodyTrim === lastAdminRespTrim);
                const hasPastorTitle = /\b(pastor|admin|church|leader|elder|ministry|team)\b/i.test(replyAuthorLower);
                isPastorMessage = matchesLastAdmin || hasPastorTitle || idx === 0;
              }

              const isMyComment = !isPastorMessage;
              const displaySenderName = isPastorMessage
                ? reply.author || (item as any).lastAdminName || 'Pastor'
                : reply.author || member?.name || user?.displayName || item.name || 'Member';

              const formattedReplyDate = reply.date
                ? new Date(reply.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                : '';

              return (
                <View
                  key={reply.id || idx}
                  style={[
                    styles.chatBubble,
                    isMyComment
                      ? [
                          styles.chatBubbleRight,
                          {
                            backgroundColor: isDark
                              ? 'rgba(212, 181, 158, 0.16)'
                              : '#F5EFE6',
                            borderWidth: 1,
                            borderColor: isDark
                              ? 'rgba(212, 181, 158, 0.28)'
                              : '#E6DDD0',
                          },
                        ]
                      : [
                          styles.chatBubbleLeft,
                          {
                            backgroundColor: isDark ? '#27272A' : '#F1F5F9',
                          },
                        ],
                  ]}
                >
                  <View style={styles.chatBubbleMetaRow}>
                    <Text
                      style={[
                        styles.chatBubbleAuthor,
                        {
                          color: isMyComment
                            ? isDark ? '#E7D3C2' : '#5C4A3B'
                            : isDark ? '#D4D4D8' : '#334155',
                        },
                      ]}
                    >
                      {displaySenderName}
                    </Text>
                    {Boolean(formattedReplyDate) && (
                      <Text
                        style={[
                          styles.chatBubbleDate,
                          {
                            color: isMyComment
                              ? isDark ? '#A1A1AA' : '#8C7B6B'
                              : isDark ? '#71717A' : '#94A3B8',
                          },
                        ]}
                      >
                        {formattedReplyDate}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.chatBubbleBody,
                      {
                        color: isDark ? '#F4F4F5' : '#1E293B',
                      },
                    ]}
                  >
                    {reply.body}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Comment Input — always visible for owner */}
        {isOwner && (() => {
          const canSend = Boolean(replyInputs[item.id]?.trim() && item.isAnswered);
          const isSending = submittingReplyId === item.id;
          return (
            <View style={[styles.addReplyContainer, { marginTop: 8 }]}>
              <TextInput
                style={[
                  styles.replyInput,
                  {
                    backgroundColor: isDark ? '#27272A' : '#F8FAFC',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : '#CBD5E1',
                    color: colors.text,
                  },
                ]}
                placeholder={item.isAnswered ? 'Write a thank you or comment...' : 'Awaiting Admin response...'}
                placeholderTextColor="#94a3b8"
                value={replyInputs[item.id] || ''}
                onChangeText={(text) => setReplyInputs(prev => ({ ...prev, [item.id]: text }))}
                onFocus={() => {
                  setTimeout(() => {
                    flatListRef.current?.scrollToIndex({
                      index,
                      animated: true,
                      viewPosition: 0.3,
                    });
                  }, 180);
                }}
                multiline
                editable={!!item.isAnswered}
              />
              <TouchableOpacity
                style={[
                  styles.replySubmitBtn,
                  {
                    backgroundColor: canSend
                      ? isDark ? '#FFFFFF' : '#0F172A'
                      : isDark ? '#3F3F46' : '#CBD5E1',
                  },
                ]}
                onPress={() => handleReplySubmit(item.id)}
                disabled={!canSend || isSending}
                activeOpacity={0.8}
              >
                {isSending ? (
                  <ActivityIndicator size="small" color={isDark ? '#000000' : '#FFFFFF'} />
                ) : (
                  <Send
                    size={17}
                    color={
                      canSend
                        ? isDark ? '#000000' : '#FFFFFF'
                        : isDark ? '#A1A1AA' : '#64748B'
                    }
                  />
                )}
              </TouchableOpacity>
            </View>
          );
        })()}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={colors.barStyle} backgroundColor={colors.background} />

      {/* ── Screen Header (Clean back button & title) ── */}
      <View
        style={[
          styles.headerRow,
          {
            paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 44 : 28) + 8,
            borderBottomWidth: 1.2,
            borderBottomColor: isDark ? '#2E2E2E' : '#CBD5E1',
          }
        ]}
      >
        <TouchableOpacity
          style={styles.circularBackBtn}
          onPress={handleBackPress}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.8}
        >
          <ArrowLeft size={22} color={colors.text} strokeWidth={2.4} />
        </TouchableOpacity>

        <Text style={[styles.headerTitleText, { color: colors.text }]} numberOfLines={1}>
          {t('prayer.title')}
        </Text>

        {(() => {
          const allPrayersBadgeCount = prayers.filter(
            (p) => p.isPublic && p.isAnswered && !p.isClosed
          ).length;
          return (
            <TouchableOpacity
              style={styles.headerMenuBtn}
              onPress={() => setMenuVisible(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.75}
            >
              <MoreVertical size={21} color={colors.text} strokeWidth={2.2} />
              <View
                style={[
                  styles.threeDotCountBadge,
                  {
                    backgroundColor: isDark ? '#FFFFFF' : '#000000',
                    borderColor: colors.background,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.threeDotCountTxt,
                    { color: isDark ? '#000000' : '#FFFFFF' },
                  ]}
                >
                  {allPrayersBadgeCount}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })()}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <FlatList
          ref={flatListRef}
          style={{ flex: 1, backgroundColor: colors.background }}
          data={activeTab === 'my_requests'
            ? prayers.filter(p =>
              p.contactId === member?.id || p.authorId === member?.id
            )
            : prayers.filter(p => {
              if (!(p.isPublic && p.isAnswered && !p.isClosed)) return false;
              if (allPrayersCategory === 'All') return true;
              return (p.category || '').trim().toLowerCase() === allPrayersCategory.trim().toLowerCase();
            })}
          renderItem={renderPrayerItem}
          keyExtractor={item => item.id}
          contentContainerStyle={[
            styles.listContainer,
            { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 120 : 150 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onScrollToIndexFailed={(info) => {
            setTimeout(() => {
              flatListRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
            }, 120);
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1a2d5a" />}
        ListHeaderComponent={
          <View>
            {/* All Prayers View Header + Horizontal Category Filter Pills */}
            {activeTab === 'public_requests' && (
              <View>
                <View style={styles.allPrayersHeadingWrap}>
                  <Text
                    style={[
                      styles.shareHeadingSub,
                      { color: isDark ? '#A1A1AA' : '#5B6476', marginTop: 0 },
                    ]}
                  >
                    Carry one another&apos;s burdens. Pray for a request today.
                  </Text>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.allPrayersCatScroll}
                >
                  {['All', ...categories.map((c) => c.label)].map((catKey) => {
                    const isSelected = allPrayersCategory === catKey;
                    const displayLabel =
                      catKey === 'All' ? 'All' : getPrayerCategoryLabel(catKey, t);
                    return (
                      <TouchableOpacity
                        key={catKey}
                        onPress={() => setAllPrayersCategory(catKey)}
                        activeOpacity={0.8}
                        style={[
                          styles.allPrayersCatPill,
                          {
                            backgroundColor: isSelected
                              ? isDark ? '#FFFFFF' : '#1E2448'
                              : isDark ? '#18181B' : 'transparent',
                            borderColor: isSelected
                              ? isDark ? '#FFFFFF' : '#1E2448'
                              : isDark ? '#3F3F46' : '#D6CFC2',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.allPrayersCatPillTxt,
                            {
                              color: isSelected
                                ? isDark ? '#000000' : '#FFFFFF'
                                : isDark ? '#E4E4E7' : '#1E2448',
                              fontWeight: isSelected ? '700' : '600',
                            },
                          ]}
                        >
                          {displayLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Creative Cursive Prompt & Category Dropdown Prayer Typing Card */}
            {activeTab === 'my_requests' && (
              <>
                <View style={styles.shareHeadingWrap}>
                  <Text
                    style={[
                      styles.shareHeadingTitle,
                      { color: isDark ? '#FFFFFF' : '#1B2333' },
                    ]}
                  >
                    Share a prayer request
                  </Text>
                  <Text
                    style={[
                      styles.shareHeadingSub,
                      { color: isDark ? '#A1A1AA' : '#5B6476' },
                    ]}
                  >
                    Our members will pray with you. Share as much or as little as you like.
                  </Text>
                </View>

                {/* Prayer Typing Card: Categories Dropdown + Top, Half Left & Right borders */}
                <PrayerForm
                  prayerInput={prayerInput}
                  setPrayerInput={setPrayerInput}
                  category={category}
                  setCategory={setCategory}
                  categories={categories}
                  isSubmitting={isSubmitting}
                  handleSubmit={handleSubmit}
                  isPublic={isPublic}
                  setIsPublic={setIsPublic}
                />
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          shouldShowTabSpinner({ loading, hasData: prayers.length > 0, refreshing }) ? (
            <View style={styles.emptyState}>
              <ActivityIndicator size="large" color={colors.accent || colors.primary} />
              <Text style={[styles.loadingText, { color: colors.text }]}>{t('prayer.connecting')}</Text>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <MessageCircle size={50} color={colors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('prayer.noPrayers')}</Text>
            </View>
          )
        }
        />
      </KeyboardAvoidingView>

      {/* Top-Right Three-Dot Dropdown Menu */}
      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuVisible(false)}
        >
          <View
            style={[
              styles.dropdownMenuCard,
              {
                top: Math.max(insets.top, Platform.OS === 'ios' ? 44 : 28) + 52,
                backgroundColor: isDark ? '#18181B' : '#FFFFFF',
                borderColor: isDark ? '#3F3F46' : '#CBD5E1',
              },
            ]}
          >
            {(() => {
              const allCount = prayers.filter(
                (p) => p.isPublic && p.isAnswered && !p.isClosed
              ).length;
              const myCount = prayers.filter(
                (p) => p.contactId === member?.id || p.authorId === member?.id
              ).length;

              return (
                <>
                  <TouchableOpacity
                    style={[
                      styles.dropdownMenuItem,
                      {
                        borderBottomColor: colors.border,
                        borderBottomWidth: StyleSheet.hairlineWidth,
                      },
                    ]}
                    onPress={() => {
                      setMenuVisible(false);
                      setActiveTab('public_requests');
                    }}
                    activeOpacity={0.75}
                  >
                    <Heart
                      size={16}
                      color={colors.text}
                    />
                    <Text
                      style={[
                        styles.dropdownMenuItemTxt,
                        { color: colors.text },
                      ]}
                    >
                      {t('prayer.allPrayers')}
                    </Text>
                    <View
                      style={[
                        styles.dropdownCountPill,
                        {
                          backgroundColor: isDark ? '#FFFFFF' : '#000000',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dropdownCountTxt,
                          { color: isDark ? '#000000' : '#FFFFFF' },
                        ]}
                      >
                        {allCount}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.dropdownMenuItem}
                    onPress={() => {
                      setMenuVisible(false);
                      setActiveTab('my_requests');
                    }}
                    activeOpacity={0.75}
                  >
                    <MessageCircle size={16} color={colors.text} />
                    <Text
                      style={[
                        styles.dropdownMenuItemTxt,
                        { color: colors.text },
                      ]}
                    >
                      {t('prayer.myPrayers')}
                    </Text>
                    <View
                      style={[
                        styles.dropdownCountPill,
                        {
                          backgroundColor: isDark ? '#27272A' : '#E2E8F0',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dropdownCountTxt,
                          { color: colors.text },
                        ]}
                      >
                        {myCount}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </>
              );
            })()}
          </View>
        </Pressable>
      </Modal>

      {/* Success Modal */}
      <Modal visible={showSuccess} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.successCard, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={styles.successIconBox}><CheckCircle size={40} color="#fff" /></View>
            <Text style={[styles.successTitle, { color: colors.text }]}>{t('prayer.requestSubmitted')}</Text>
            <Text style={[styles.successSub, { color: colors.textSecondary }]}>{t('prayer.requestSubmittedSub')}</Text>
            <TouchableOpacity
              style={[styles.doneBtn, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }]}
              onPress={() => setShowSuccess(false)}
              activeOpacity={0.85}
            >
              <Text style={[styles.doneBtnTxt, { color: isDark ? '#000000' : '#FFFFFF' }]}>{t('prayer.amen')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF7F2' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FAF7F2' },
  loadingText: { color: '#1a2d5a', marginTop: 15, fontWeight: '600' },

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  circularBackBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  headerMenuBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  threeDotCountBadge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  threeDotCountTxt: {
    fontSize: 10,
    fontWeight: '800',
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  dropdownMenuCard: {
    position: 'absolute',
    right: 16,
    minWidth: 210,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 10,
  },
  dropdownMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  dropdownMenuItemTxt: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  dropdownCountPill: {
    minWidth: 24,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdownCountTxt: {
    fontSize: 11,
    fontWeight: '800',
  },
  activeViewBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    gap: 10,
  },
  activeCirclePillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 999,
  },
  activeCirclePillTxt: {
    fontSize: 13,
    fontWeight: '800',
  },
  switchBackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  switchBackPillTxt: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  shareHeadingWrap: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
  },
  shareHeadingTitle: {
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  shareHeadingSub: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  cursiveHeadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 12,
  },
  cursiveSubmitHeading: {
    fontFamily: 'DancingScript_700Bold',
    fontStyle: 'normal',
    fontWeight: 'normal',
    fontSize: 25,
    lineHeight: 33,
    textAlign: 'center',
  },
  cursiveFlourishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    width: 140,
  },
  cursiveFlourishLine: {
    flex: 1,
    height: 1,
  },
  headerCardWrapper: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(228, 238, 234, 0.25)',
  },
  headerDecoCircle1: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(228, 238, 234, 0.10)',
    top: -50,
    right: -25,
  },
  headerDecoCircle2: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(228, 238, 234, 0.08)',
    bottom: -40,
    left: 35,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#E4EEEA',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  headerCenterTitleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  headerTitleAccentBar: {
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#E4EEEA',
    marginTop: 5,
    opacity: 0.85,
  },
  headerRightIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#E4EEEA',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  headerSub: { color: '#aac4e8', fontSize: 12, marginTop: 2 },
  themeToggle: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)'
  },
  themeToggleText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  listContainer: { paddingBottom: 150 },

  // Compose Card (Top line full, Left & Right half-visible fading down, Bottom hidden)
  composeCard: {
    position: 'relative',
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 16,
    borderRadius: 0,
    borderTopWidth: 1,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  composeSideBorderLeft: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 1,
  },
  composeSideBorderRight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 1,
  },
  composeHeader: {
    backgroundColor: 'transparent',
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 6,
  },
  dropdownFieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  categoryDropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  categoryDropdownValue: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
  },
  categoryDropdownMenu: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  categoryDropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  categoryDropdownOptionTxt: {
    flex: 1,
    fontSize: 13.5,
  },
  composeHeaderText: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase' },
  composeBody: { padding: 16 },
  inputLabel: { fontSize: 11.5, fontWeight: '800', color: '#1e293b', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },

  topCatScroll: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  catList: { gap: 10, paddingBottom: 12 },
  catBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF7F2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    gap: 6,
  },
  catBtnActive: { backgroundColor: '#1a2d5a', borderColor: '#1a2d5a' },
  catIcon: { fontSize: 15 },
  catLabel: { fontSize: 12.5, color: '#475569', fontWeight: '700' },
  catLabelActive: { color: '#fff' },

  composeInput: {
    width: '100%',
    backgroundColor: '#FAF7F2',
    borderRadius: 16,
    padding: 14,
    fontSize: 14.5,
    lineHeight: 22,
    color: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    minHeight: 120,
    textAlignVertical: 'top',
    marginBottom: 4,
    shadowColor: '#000',
    shadowOpacity: 0.02,
    shadowRadius: 3,
  },

  postWallBtn: {
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postWallBtnText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  publicCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  publicCheckboxLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  composeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 8,
  },
  toggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  toggleLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1e293b',
  },
  toggleSwitch: {
    width: 40,
    height: 24,
    backgroundColor: '#cbd5e1',
    borderRadius: 12,
    padding: 2,
    justifyContent: 'center',
  },
  toggleSwitchActive: { backgroundColor: '#1a2d5a' },
  toggleThumb: {
    width: 20,
    height: 20,
    backgroundColor: '#fff',
    borderRadius: 10,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  toggleThumbActive: { transform: [{ translateX: 16 }] },

  tabsContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
    borderRadius: 999,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  tabBtnActive: {
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tabBtnText: { fontSize: 13.5, fontWeight: '700' },
  tabCircleBadge: {
    minWidth: 21,
    height: 21,
    borderRadius: 10.5,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCircleBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
  },
  tabBtnTextActive: { color: '#fff', fontWeight: '800' },

  quickReplyBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickReplyText: { fontSize: 13, fontWeight: '600', color: '#475569' },

  submitBtn: {
    backgroundColor: '#1a2d5a',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    elevation: 4,
    shadowColor: '#1a2d5a',
    shadowOpacity: 0.3,
    shadowRadius: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
  submitBtnText: { color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center' },

  // Editorial Prayer Card (matches Prayer Wall reference)
  allPrayersHeadingWrap: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
  },
  allPrayersTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  allPrayersCatScroll: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  allPrayersCatPill: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  allPrayersCatPillTxt: {
    fontSize: 13.5,
  },
  editorialCard: {
    borderRadius: 20,
    padding: 18,
    marginHorizontal: 16,
    marginBottom: 14,
    borderTopWidth: 1.2,
    borderRightWidth: 1.2,
    borderBottomWidth: 1.2,
    borderLeftWidth: 0,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  editorialCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  editorialAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  editorialAvatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  editorialHeaderInfo: {
    flex: 1,
    minWidth: 0,
  },
  editorialName: {
    fontSize: 15,
    fontWeight: '700',
  },
  editorialTime: {
    fontSize: 12.5,
    marginTop: 1,
  },
  editorialCategoryPill: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: 150,
    flexShrink: 0,
  },
  editorialCategoryText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  editorialPrayerText: {
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontSize: 16,
    lineHeight: 24,
    marginTop: 14,
    marginBottom: 16,
  },
  editorialFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  editorialPrayingCount: {
    fontSize: 13,
    fontWeight: '500',
  },
  editorialPrayBtn: {
    paddingHorizontal: 20,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorialPrayBtnTxt: {
    fontSize: 13.5,
    fontWeight: '700',
  },

  // Prayer Card
  prayerCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 18,
    marginHorizontal: 20,
    marginBottom: 16,
    elevation: 4,
    shadowColor: '#1a2d5a',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9'
  },
  cardAnswered: { borderColor: '#e2e8f0' },
  cardHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 15 },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  headerInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '800', color: '#1e293b' },
  nameAnswered: { color: '#1e293b' },
  answeredBadge: { color: '#059669', fontWeight: '700', fontSize: 12 },
  countBadge: { backgroundColor: '#f0fdf4', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  countText: { fontSize: 11, color: '#16a34a', fontWeight: '700' },
  countTextAnswered: { color: '#059669', backgroundColor: '#f0fdf4' },
  metaText: { fontSize: 12, color: '#94a3b8', marginTop: 2 },

  textContainer: { backgroundColor: '#FAF7F2', padding: 18, borderRadius: 18, marginBottom: 15, borderWidth: 1, borderColor: '#f1f5f9' },
  textContainerAnswered: { backgroundColor: '#f8fafc', borderLeftWidth: 3, borderLeftColor: '#10b981' },
  prayerText: { fontSize: 15, color: '#1e293b', lineHeight: 24, marginTop: 10, marginBottom: 16 },
  prayerTextAnswered: { color: '#334155', fontWeight: '500' },

  // Action Row
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  prayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1a2d5a',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    flex: 1,
  },
  prayBtnSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1a2d5a',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  prayBtnActive: { backgroundColor: '#15803d', borderWidth: 2, borderColor: '#4ade80' },
  prayBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  prayBtnTextActive: { color: '#bbf7d0' },
  chevronBtn: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#e2e8f0'
  },
  chevronIcon: { fontSize: 16, color: '#1a2d5a', fontWeight: '700' },
  ownerBadge: { flex: 1, backgroundColor: '#f8fafc', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  ownerBadgeText: { fontSize: 13, color: '#475569', fontWeight: '600' },

  // Expanded section
  expandedSection: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  prayingNamesBox: { marginBottom: 12 },
  prayingNamesHeader: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 1, marginBottom: 8 },
  prayingNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  prayingNameDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#1a2d5a' },
  prayingNameText: { fontSize: 14, color: '#1e293b', fontWeight: '500' },

  repliesContainer: { marginBottom: 15, marginLeft: 15, paddingLeft: 15, borderLeftWidth: 2, borderLeftColor: '#e2e8f0' },
  repliesHeader: { fontSize: 13, fontWeight: '800', color: '#1a2d5a', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 },
  replyCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: '#f1f5f9' },
  replyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  replyAuthor: { fontSize: 13, fontWeight: '700', color: '#1a2d5a' },
  replyDate: { fontSize: 11, color: '#94a3b8', fontWeight: '500' },
  replyBody: { fontSize: 14, color: '#475569', lineHeight: 22 },

  chatThreadWrap: {
    marginTop: 10,
    marginBottom: 4,
    gap: 8,
  },
  chatBubble: {
    maxWidth: '84%',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 16,
  },
  chatBubbleLeft: {
    alignSelf: 'flex-start',
    borderTopLeftRadius: 4,
  },
  chatBubbleRight: {
    alignSelf: 'flex-end',
    borderTopRightRadius: 4,
  },
  chatBubbleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 4,
  },
  chatBubbleAuthor: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  chatBubbleDate: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  chatBubbleBody: {
    fontSize: 14,
    lineHeight: 20,
  },

  addReplyContainer: {
    paddingHorizontal: 0,
    paddingBottom: 0,
    paddingTop: 6,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  replyInput: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 14,
    color: '#1e293b',
    minHeight: 44,
    maxHeight: 100,
  },
  replySubmitBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  replySubmitBtnDisabled: {
    backgroundColor: '#94a3b8'
  },
  replySubmitText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700'
  },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iprayedBtn: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  iprayedBtnActive: { backgroundColor: '#1a2d5a', borderColor: '#1a2d5a' },
  iprayedText: { fontSize: 13, color: '#fff', fontWeight: '800' },
  iprayedTextAnswered: { color: '#16a34a' },
  footerDate: { fontSize: 12, color: '#94a3b8' },

  // Empty State
  emptyState: { padding: 40, alignItems: 'center', marginTop: 40 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#1a2d5a', marginTop: 15 },
  emptySub: { fontSize: 14, color: '#94a3b8', textAlign: 'center', marginTop: 6, lineHeight: 20 },

  // Success Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.52)', justifyContent: 'center', alignItems: 'center', padding: 25 },
  successCard: { backgroundColor: '#fff', width: '100%', borderRadius: 28, padding: 32, alignItems: 'center', elevation: 16 },
  successIconBox: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#16a34a', justifyContent: 'center', alignItems: 'center', marginBottom: 25 },
  successTitle: { fontSize: 22, fontWeight: '900', color: '#1a2d5a', marginBottom: 12, textAlign: 'center' },
  successSub: { fontSize: 15, color: '#64748b', textAlign: 'center', lineHeight: 24, marginBottom: 30 },
  doneBtn: { backgroundColor: '#0F172A', paddingVertical: 15, paddingHorizontal: 40, borderRadius: 999, width: '100%', alignItems: 'center' },
  doneBtnTxt: { color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: 1 },

  // Wall Section Header
  wallSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 15,
    paddingHorizontal: 20
  },
  wallHeaderLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e2e8f0'
  },
  wallHeaderText: {
    marginHorizontal: 15,
    fontSize: 11,
    fontWeight: '800',
    color: '#1a2d5a',
    letterSpacing: 1.5,
    textTransform: 'uppercase'
  }
});
