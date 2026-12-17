import React, { useState, useEffect, useContext, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  ToastAndroid,
  Linking,
  Dimensions,
  FlatList,
  Image,
  StatusBar,
  RefreshControl,
  Animated,
  Easing,
  BackHandler,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, G, Rect } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronLeft,
  ChevronDown,
  Calendar,
  Users,
  QrCode,
  Download,
  Share2,
  X,
  Building2,
  Search,
  MessageCircle,
  Phone,
  ArrowLeft,
  RefreshCw,
  UserCheck,
  UserX,
  UserPlus,
  CheckCircle2,
  TrendingUp,
  Award,
  Clock,
  MapPin,
  Eye,
  Check,
  AlertCircle,
  Sparkles,
  PieChart,
  Trash2,
} from 'lucide-react-native';

import AttendanceService, { AttendanceRecord } from '../../services/AttendanceService';
import FirestoreService from '../../services/FirestoreService';
import { isGuestMemberDoc, normalizePhone10, stripGuestSuffix } from '../../utils/phoneUtils';
import { useAdminTheme, createAdminThemedStyles } from '../../utils/adminThemeHelper';
import { useChurch } from '../../context/ChurchContext';
import { AdminTabContext } from '../../context/AdminTabContext';
import firestore from '@react-native-firebase/firestore';
import {
  getInstantMemory,
  makeScopedCacheKey,
  readInstantCache,
  writeInstantCache,
} from '../../utils/instantCache';

const { width } = Dimensions.get('window');

const COLORS = {
  ink: '#1A2D5A',
  inkDark: '#0F172A',
  inkSoft: '#64748B',
  inkLight: '#94A3B8',
  bg: '#F8FAFC',
  cardBg: '#FFFFFF',
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  green: '#10B981',
  greenDark: '#047857',
  greenSoft: '#ECFDF5',
  blue: '#3B82F6',
  blueSoft: '#EFF6FF',
  purple: '#8B5CF6',
  purpleSoft: '#F5F3FF',
  red: '#EF4444',
  redSoft: '#FEF2F2',
  gold: '#F59E0B',
  goldSoft: '#FFFBEB',
  whatsapp: '#25D366',
  whatsappSoft: '#E8FBF0',
};

interface EventItemWithStats {
  id: string;
  title: string;
  date: string;
  dateObj: Date;
  dateStr: string;
  timeStr: string;
  location?: string;
  description?: string;
  presentCount: number;
  familyCount: number;
  guestCount: number;
  totalExpected: number;
  absentCount: number;
  turnoutPercent: number;
  status: 'Today' | 'Upcoming' | 'Past';
  requireEventQR?: boolean;
  recurringGroupId?: string;
  recurring?: string;
  occurrenceIndex?: number;
  totalOccurrences?: number;
}

type TimelineFilter = 'All' | 'This Week' | 'Upcoming' | 'Past';
type MemberReportFilter = 'Absent' | 'Present' | 'Guests' | 'All';

interface CachedAttendance {
  churchId: string;
  eventsList: EventItemWithStats[];
  churchMembers: any[];
  timestamp: number;
}
let memoryAttendanceCache: CachedAttendance | null = null;

const formatAdminDisplayTime = (timeRaw?: string, startTime?: any, endTime?: any, fallbackDateObj?: Date): string => {
  const parseSingle = (val: any): string => {
    if (!val) return '';

    if (val?.toDate && typeof val.toDate === 'function') {
      try {
        const d = val.toDate();
        if (!isNaN(d.getTime())) {
          return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        }
      } catch {}
    }

    if (val instanceof Date && !isNaN(val.getTime())) {
      const res = val.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      if (!res.includes('Invalid')) return res;
    }

    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return '';

      // If already formatted like "10:30 AM" or "10:30 PM"
      if (/^\d{1,2}:\d{2}\s*(AM|PM|am|pm)$/i.test(trimmed)) {
        return trimmed.toUpperCase();
      }
      if (/(?:AM|PM)/i.test(trimmed) && trimmed.length <= 10) {
        return trimmed.toUpperCase();
      }

      // Handle raw times like "10:30:00.000Z", "17:00:00.000Z", "18:00:00", "19:30Z", "09:30"
      const cleanTime = trimmed.includes('T') ? trimmed.split('T')[1] : trimmed;
      const timeMatch = cleanTime.match(/^(\d{1,2}):(\d{2})/);
      if (timeMatch) {
        let h = parseInt(timeMatch[1], 10);
        const m = timeMatch[2];
        if (!isNaN(h) && h >= 0 && h < 24) {
          const ampm = h >= 12 ? 'PM' : 'AM';
          const h12 = h % 12 || 12;
          return `${h12}:${m} ${ampm}`;
        }
      }

      // If ISO string or date string, try new Date
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        const res = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        if (!res.includes('Invalid')) return res;
      }

      return trimmed;
    }

    return '';
  };

  const s = parseSingle(startTime);
  const e = parseSingle(endTime);

  if (s && e && !s.includes('Invalid') && !e.includes('Invalid')) {
    return `${s} - ${e}`;
  }
  if (s && !s.includes('Invalid')) {
    return s;
  }
  if (e && !e.includes('Invalid')) {
    return e;
  }

  if (timeRaw && typeof timeRaw === 'string') {
    const rawTrimmed = timeRaw.trim();
    if (rawTrimmed && !rawTrimmed.includes('Invalid')) {
      // Handle ranges inside timeRaw, like "10:30:00.000Z - 17:00:00.000Z" or "10:30 to 17:00"
      const delimiter = rawTrimmed.includes(' - ')
        ? ' - '
        : rawTrimmed.includes(' – ')
        ? ' – '
        : rawTrimmed.includes(' to ')
        ? ' to '
        : null;

      if (delimiter) {
        const [p1, p2] = rawTrimmed.split(delimiter);
        const f1 = parseSingle(p1.trim());
        const f2 = parseSingle(p2.trim());
        if (f1 && f2 && !f1.includes('Invalid') && !f2.includes('Invalid')) {
          return `${f1} - ${f2}`;
        }
        if (f1 && !f1.includes('Invalid')) return f1;
      }

      const parsedRaw = parseSingle(rawTrimmed);
      if (parsedRaw && !parsedRaw.includes('Invalid')) return parsedRaw;
      return rawTrimmed;
    }
  }

  if (fallbackDateObj && !isNaN(fallbackDateObj.getTime())) {
    const fallbackStr = fallbackDateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (!fallbackStr.includes('Invalid') && fallbackStr !== '12:00 AM') return fallbackStr;
  }

  return 'Service Time';
};

export default function AdminAttendance() {
  const { isDark, colors: adminColors, screenBg, cardSurface, secondarySurface, primaryText, secondaryText, borderColor: adminBorderColor, appFontFamily, barStyle, scaleFont } = useAdminTheme();
  const insets = useSafeAreaInsets();
  const { setActiveTab } = useContext(AdminTabContext);
  const { activeChurch } = useChurch();

  const churchId = activeChurch?.id || '';
  const churchName = activeChurch?.name || 'Church of God';
  const churchCode = (activeChurch as any)?.code || (activeChurch as any)?.churchCode || '';
  const attendanceCacheKey = useMemo(
    () => makeScopedCacheKey('admin_attendance_v1', churchId || 'default', 'admin'),
    [churchId]
  );

  // Navigation State
  const [selectedEvent, setSelectedEvent] = useState<EventItemWithStats | null>(null);
  const selectedEventIdRef = useRef<string | null>(null);

  // Fast in-memory cache initialization (0ms screen mount!)
  const [eventsList, setEventsList] = useState<EventItemWithStats[]>(() => {
    const diskMem = getInstantMemory<CachedAttendance>(attendanceCacheKey);
    if (diskMem && diskMem.churchId === churchId && Array.isArray(diskMem.eventsList)) {
      return diskMem.eventsList.map(ev => ({ ...ev, dateObj: new Date(ev.dateObj || ev.date) }));
    }
    if (memoryAttendanceCache && memoryAttendanceCache.churchId === churchId) {
      return memoryAttendanceCache.eventsList;
    }
    return [];
  });
  const [churchMembers, setChurchMembers] = useState<any[]>(() => {
    const diskMem = getInstantMemory<CachedAttendance>(attendanceCacheKey);
    if (diskMem && diskMem.churchId === churchId && Array.isArray(diskMem.churchMembers)) {
      return diskMem.churchMembers;
    }
    if (memoryAttendanceCache && memoryAttendanceCache.churchId === churchId) {
      return memoryAttendanceCache.churchMembers;
    }
    return [];
  });

  // Data Loading States - if cache exists, don't block the screen with a spinner!
  const [loading, setLoading] = useState<boolean>(() => {
    const diskMem = getInstantMemory<CachedAttendance>(attendanceCacheKey);
    if (diskMem && diskMem.churchId === churchId && diskMem.eventsList?.length > 0) {
      return false;
    }
    if (memoryAttendanceCache && memoryAttendanceCache.churchId === churchId && memoryAttendanceCache.eventsList.length > 0) {
      return false;
    }
    return true;
  });
  const [refreshing, setRefreshing] = useState(false);
  const [eventDetailLoading, setEventDetailLoading] = useState(false);
  const spinnerAnim = useRef(new Animated.Value(0)).current;

  // Selected Event Details Data
  const [attendees, setAttendees] = useState<AttendanceRecord[]>([]);
  const [reportFilter, setReportFilter] = useState<MemberReportFilter>('Absent');
  const [searchMemberQuery, setSearchMemberQuery] = useState('');

  // Event List Search & Filter (Default: 'All' with this week's events sorted first at index 0-5)
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('All');
  const [visibleEventsCount, setVisibleEventsCount] = useState<number>(6);
  const [searchEventQuery, setSearchEventQuery] = useState('');

  // Reset pagination to 6 whenever filter or search query changes
  useEffect(() => {
    setVisibleEventsCount(6);
  }, [timelineFilter, searchEventQuery]);

  // Unified QR Code Modal (Supports Church permanent QR and Event-specific QR)
  interface QRModalState {
    visible: boolean;
    type: 'church' | 'event';
    event?: EventItemWithStats;
  }
  const [qrModalState, setQrModalState] = useState<QRModalState>({
    visible: false,
    type: 'church',
  });
  const qrRef = useRef<any>(null);

  const openChurchQRModal = () => {
    setQrModalState({
      visible: true,
      type: 'church',
    });
  };

  const openEventQRModal = (event: EventItemWithStats) => {
    setQrModalState({
      visible: true,
      type: 'event',
      event,
    });
  };

  const closeQRModal = () => {
    setQrModalState(prev => ({ ...prev, visible: false }));
  };

  // Delete Event States
  const [eventToDelete, setEventToDelete] = useState<EventItemWithStats | null>(null);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);
  const [showDeleteSuccess, setShowDeleteSuccess] = useState(false);

  const confirmDeleteEvent = async (deleteMode?: 'single' | 'future') => {
    if (!eventToDelete?.id) return;
    try {
      setIsDeletingEvent(true);
      await FirestoreService.deleteEvent(eventToDelete.id, deleteMode);
      setEventsList(prev => {
        const next = prev.filter(e => e.id !== eventToDelete.id);
        if (memoryAttendanceCache && memoryAttendanceCache.churchId === churchId) {
          memoryAttendanceCache = { ...memoryAttendanceCache, eventsList: next, timestamp: Date.now() };
        }
        return next;
      });
      if (selectedEvent?.id === eventToDelete.id) {
        setSelectedEvent(null);
      }
      setEventToDelete(null);
      setShowDeleteSuccess(true);
      setTimeout(() => setShowDeleteSuccess(false), 2500);
    } catch (err: any) {
      Alert.alert('Delete Failed', err?.message || 'Could not delete event.');
      setEventToDelete(null);
    } finally {
      setIsDeletingEvent(false);
    }
  };

  // ─── Initial Load & Spinner Animation ────────────────────────────────────
  useEffect(() => {
    if (!loading && !eventDetailLoading) return;
    spinnerAnim.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spinnerAnim, {
        toValue: 1,
        duration: 850,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [loading, eventDetailLoading, spinnerAnim]);

  useEffect(() => {
    loadAllAttendanceData();
  }, [churchId]);

  useEffect(() => {
    selectedEventIdRef.current = selectedEvent?.id || null;
    if (!selectedEvent) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedEvent(null);
      return true;
    });
    return () => sub.remove();
  }, [selectedEvent]);

  const buildEnrichedAttendance = (
    members: any[],
    eventsDocs: any[],
    reqDocs: any[],
    recordDocs: any[]
  ) => {
    const rawEventsMap = new Map<string, any>();

    eventsDocs.forEach(doc => {
      rawEventsMap.set(doc.id, { id: doc.id, ...doc.data() });
    });

    reqDocs.forEach(doc => {
      const d = doc.data();
      if (!rawEventsMap.has(doc.id)) {
        rawEventsMap.set(doc.id, {
          id: doc.id,
          title: d.title || 'Church Service',
          name: d.title || 'Church Service',
          date: d.date || '',
          startTime: d.startTime || '',
          endTime: d.endTime || '',
          description: d.description || '',
          location: activeChurch?.address || churchName,
        });
      }
    });

    const statsByEvent = new Map<string, { presentCount: number; guestCount: number; familyCount: number }>();
    recordDocs.forEach(doc => {
      const d = doc.data();
      const evId = d.eventId || (doc.id.includes('_') ? doc.id.split('_')[0] : '');
      if (!evId) return;
      let entry = statsByEvent.get(evId);
      if (!entry) {
        entry = { presentCount: 0, guestCount: 0, familyCount: 0 };
        statsByEvent.set(evId, entry);
      }
      entry.presentCount++;
      const isGuest = Boolean(d.isGuest || doc.id.startsWith('guest_') || (d.memberName && /\(guest\)\s*$/i.test(d.memberName)));
      const isFamily = !isGuest && (d.method === 'FAMILY_CHECKIN' || doc.id.startsWith('fam_') || (d.memberName && d.memberName.includes('Family')));
      if (isGuest) entry.guestCount++;
      if (isFamily) entry.familyCount++;
    });

    const totalExpected = members.filter((m: any) => !isGuestMemberDoc(m)).length;
    const todayStr = new Date().toISOString().split('T')[0];
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const enrichedEvents: EventItemWithStats[] = Array.from(rawEventsMap.values()).map(ev => {
      let dateObj = new Date();
      let dateStr = 'Upcoming';

      if (ev.date) {
        const parsed = new Date(ev.date);
        if (!isNaN(parsed.getTime())) dateObj = parsed;
      } else if (ev.startTime) {
        const parsed = new Date(ev.startTime);
        if (!isNaN(parsed.getTime())) dateObj = parsed;
      } else if (ev.createdAt?.toDate) {
        dateObj = ev.createdAt.toDate();
      }

      try {
        dateStr = dateObj.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
      } catch {}

      const timeStr = formatAdminDisplayTime(ev.time, ev.startTime, ev.endTime, dateObj);
      const evDateOnly = dateObj.toISOString().split('T')[0];

      let status: 'Today' | 'Upcoming' | 'Past' = 'Past';
      if (String(ev.status || '').toLowerCase() === 'completed') {
        status = 'Past';
      } else if (evDateOnly === todayStr) {
        status = 'Today';
      } else if (dateObj >= startOfToday) {
        status = 'Upcoming';
      }

      let presentCount = 0;
      let guestCount = 0;
      let familyCount = 0;

      if (status !== 'Upcoming') {
        if (statsByEvent.has(ev.id)) {
          const s = statsByEvent.get(ev.id)!;
          presentCount = s.presentCount;
          guestCount = s.guestCount;
          familyCount = s.familyCount;
        } else if (typeof ev.presentCount === 'number') {
          presentCount = ev.presentCount;
          guestCount = ev.guestCount || 0;
          familyCount = ev.familyCount || 0;
        }
      }

      const absentCount = Math.max(0, totalExpected - Math.max(0, presentCount - guestCount));
      const turnoutPercent = totalExpected > 0 ? Math.min(100, Math.round((presentCount / totalExpected) * 100)) : 0;

      return {
        id: ev.id,
        title: ev.title || ev.name || 'Church Service',
        date: ev.date || evDateOnly,
        dateObj,
        dateStr,
        timeStr,
        location: ev.location || activeChurch?.address || churchName,
        description: ev.description || '',
        presentCount,
        familyCount,
        guestCount,
        totalExpected,
        absentCount,
        turnoutPercent,
        status,
        requireEventQR: ev.requireEventQR === true || (ev as any).requireEventQr === true,
        recurringGroupId: ev.recurringGroupId,
        recurring: ev.recurring,
        occurrenceIndex: ev.occurrenceIndex,
        totalOccurrences: ev.totalOccurrences,
      };
    });

    enrichedEvents.sort((a, b) => {
      if (a.status === 'Today' && b.status !== 'Today') return -1;
      if (b.status === 'Today' && a.status !== 'Today') return 1;
      if (a.status === 'Upcoming' && b.status === 'Past') return -1;
      if (b.status === 'Upcoming' && a.status === 'Past') return 1;
      if (a.status === 'Upcoming' && b.status === 'Upcoming') {
        return a.dateObj.getTime() - b.dateObj.getTime();
      }
      return b.dateObj.getTime() - a.dateObj.getTime();
    });

    return { enrichedEvents, statsByEvent };
  };

  const loadAllAttendanceData = async (forceRefresh = false) => {
    if (!churchId) {
      setLoading(false);
      return;
    }

    let hasPaintedInstant = Boolean(
      (memoryAttendanceCache && memoryAttendanceCache.churchId === churchId && memoryAttendanceCache.eventsList.length > 0) ||
      eventsList.length > 0
    );

    if (!hasPaintedInstant && !forceRefresh) {
      setLoading(true);
      // 0a. Try persisted AsyncStorage cache first (~5ms)
      readInstantCache<CachedAttendance>(attendanceCacheKey, 10 * 60 * 1000)
        .then(cached => {
          if (cached?.data?.eventsList?.length && !hasPaintedInstant) {
            const revivedEvents = cached.data.eventsList.map(ev => ({
              ...ev,
              dateObj: new Date(ev.dateObj || ev.date),
            }));
            memoryAttendanceCache = { ...cached.data, eventsList: revivedEvents };
            hasPaintedInstant = true;
            setChurchMembers(cached.data.churchMembers || []);
            setEventsList(revivedEvents);
            setLoading(false);
          }
        })
        .catch(() => {});

      // 0b. Fast Firestore local SQLite cache fallback in parallel before live network returns
      Promise.allSettled([
        AttendanceService.getChurchMembers(churchId),
        firestore().collection('Rhema Church').doc(churchId).collection('events').limit(150).get({ source: 'cache' } as any),
        firestore().collection('Rhema Church').doc(churchId).collection('attendanceRequests').limit(200).get({ source: 'cache' } as any),
        firestore().collection('Rhema Church').doc(churchId).collection('attendanceRecords').limit(250).get({ source: 'cache' } as any),
      ])
        .then(([mRes, eRes, reqRes, recRes]) => {
          if (hasPaintedInstant) return;
          const m = mRes.status === 'fulfilled' ? mRes.value : [];
          const eDocs = eRes.status === 'fulfilled' ? eRes.value.docs : [];
          const reqDocs = reqRes.status === 'fulfilled' ? reqRes.value.docs : [];
          const recDocs = recRes.status === 'fulfilled' ? recRes.value.docs : [];
          if (eDocs.length === 0 && reqDocs.length === 0) return;
          const { enrichedEvents } = buildEnrichedAttendance(m, eDocs, reqDocs, recDocs);
          if (enrichedEvents.length > 0 && !hasPaintedInstant) {
            hasPaintedInstant = true;
            setChurchMembers(m);
            setEventsList(enrichedEvents);
            setLoading(false);
          }
        })
        .catch(() => {});
    }

    try {
      // 1. Fetch Church Members, Events, Requests, and Church-wide Attendance Records concurrently in PARALLEL
      const [membersRes, eventsSnapRes, reqsSnapRes, churchRecordsRes] = await Promise.allSettled([
        AttendanceService.getChurchMembers(churchId),
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('events')
          .limit(150)
          .get(),
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRequests')
          .limit(200)
          .get(),
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRecords')
          .limit(250)
          .get(),
      ]);

      const members = membersRes.status === 'fulfilled' ? membersRes.value : [];
      setChurchMembers(members);

      const eDocs = eventsSnapRes.status === 'fulfilled' ? eventsSnapRes.value.docs : [];
      const reqDocs = reqsSnapRes.status === 'fulfilled' ? reqsSnapRes.value.docs : [];
      const recDocs = churchRecordsRes.status === 'fulfilled' ? churchRecordsRes.value.docs : [];

      const { enrichedEvents, statsByEvent } = buildEnrichedAttendance(members, eDocs, reqDocs, recDocs);

      // Save to fast in-memory + disk cache
      const nextCache: CachedAttendance = {
        churchId,
        eventsList: enrichedEvents,
        churchMembers: members,
        timestamp: Date.now(),
      };
      memoryAttendanceCache = nextCache;
      setTimeout(() => {
        writeInstantCache(attendanceCacheKey, nextCache).catch(() => {});
      }, 0);

      // Render the events list immediately!
      hasPaintedInstant = true;
      setEventsList(enrichedEvents);
      setLoading(false);
      setRefreshing(false);

      // 4. Background lightweight sync: Only check subcollections for events missing from statsByEvent
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const eventsNeedingDeepCheck = enrichedEvents
        .filter(ev => !statsByEvent.has(ev.id) && (ev.status === 'Today' || (ev.status === 'Past' && ev.dateObj >= sevenDaysAgo)))
        .slice(0, 5);

      if (eventsNeedingDeepCheck.length > 0) {
        Promise.all(
          eventsNeedingDeepCheck.map(async (ev) => {
            try {
              const attendeesSnap = await firestore()
                .collection('Rhema Church')
                .doc(churchId)
                .collection('events')
                .doc(ev.id)
                .collection('attendees')
                .get();

              let pCount = attendeesSnap.size;
              let gCount = 0;
              let fCount = 0;

              attendeesSnap.forEach(doc => {
                const d = doc.data();
                const isGuest = Boolean(d.isGuest || doc.id.startsWith('guest_') || (d.memberName && d.memberName.includes('(Guest)')));
                const isFamily = !isGuest && (d.method === 'FAMILY_CHECKIN' || doc.id.startsWith('fam_') || (d.memberName && d.memberName.includes('Family')));
                if (isGuest) gCount++;
                if (isFamily) fCount++;
              });

              if (pCount !== ev.presentCount || gCount !== ev.guestCount || fCount !== ev.familyCount) {
                const aCount = Math.max(0, ev.totalExpected - Math.max(0, pCount - gCount));
                const tPercent = ev.totalExpected > 0 ? Math.min(100, Math.round((pCount / ev.totalExpected) * 100)) : 0;
                return {
                  id: ev.id,
                  presentCount: pCount,
                  guestCount: gCount,
                  familyCount: fCount,
                  absentCount: aCount,
                  turnoutPercent: tPercent,
                };
              }
              return null;
            } catch {
              return null;
            }
          })
        ).then(reconciledUpdates => {
          const valid = reconciledUpdates.filter(Boolean);
          if (valid.length > 0) {
            setEventsList(prev => prev.map(item => {
              const u = valid.find(up => up?.id === item.id);
              return u ? { ...item, ...u } : item;
            }));
          }
        }).catch(() => {});
      }
    } catch (error) {
      console.error('[AdminAttendance] Error loading attendance events:', error);
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ─── Select Event to View Report ─────────────────────────────────────────
  const handleSelectEvent = async (event: EventItemWithStats) => {
    selectedEventIdRef.current = event.id;
    setSelectedEvent(event);
    setAttendees([]);
    setEventDetailLoading(true);
    setReportFilter('Absent');
    setSearchMemberQuery('');

    let settled = false;

    // 1. Instant local Firestore cache lookup (~5ms)
    AttendanceService.getEventAttendees(churchId, event.id, { source: 'cache' })
      .then((cachedRecords) => {
        if (!settled && selectedEventIdRef.current === event.id && cachedRecords.length > 0) {
          setAttendees(cachedRecords);
          setEventDetailLoading(false);
        }
      })
      .catch(() => {});

    // 2. Ensure church members roster is loaded if empty
    const membersPromise = churchMembers.length === 0 && churchId
      ? AttendanceService.getChurchMembers(churchId)
          .then((members) => {
            if (selectedEventIdRef.current === event.id && members.length > 0) {
              setChurchMembers(members);
            }
          })
          .catch(() => {})
      : Promise.resolve();

    // 3. Live attendees fetch with 10s safety timeout so UI never stays stuck loading
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10000));
    try {
      const [records] = await Promise.all([
        Promise.race([
          AttendanceService.getEventAttendees(churchId, event.id),
          timeoutPromise,
        ]),
        Promise.race([membersPromise, timeoutPromise]),
      ]);
      settled = true;
      if (selectedEventIdRef.current === event.id && Array.isArray(records)) {
        setAttendees(records);
      }
    } catch (e) {
      console.error('[AdminAttendance] Error loading attendees for event:', e);
    } finally {
      settled = true;
      if (selectedEventIdRef.current === event.id) {
        setEventDetailLoading(false);
      }
    }
  };

  const handleRefreshSelectedEvent = async () => {
    if (!selectedEvent) return;
    setEventDetailLoading(true);
    try {
      const records = await AttendanceService.getEventAttendees(churchId, selectedEvent.id);
      setAttendees(records);

      // Update event stats in state
      let presentCount = records.length;
      let guestCount = 0;
      let familyCount = 0;

      records.forEach(r => {
        const isGuest = Boolean(r.isGuest || r.id?.startsWith('guest_') || (r.memberName && r.memberName.includes('(Guest)')));
        const isFamily = !isGuest && (r.method === 'FAMILY_CHECKIN' || r.id?.startsWith('fam_') || (r.memberName && r.memberName.includes('Family')));
        if (isGuest) guestCount++;
        if (isFamily) familyCount++;
      });

      const totalExpected = churchMembers.length;
      const absentCount = Math.max(0, totalExpected - Math.max(0, presentCount - guestCount));
      const turnoutPercent = totalExpected > 0 ? Math.min(100, Math.round((presentCount / totalExpected) * 100)) : 0;

      setSelectedEvent(prev => prev ? {
        ...prev,
        presentCount,
        familyCount,
        guestCount,
        absentCount,
        turnoutPercent,
      } : null);
    } catch (e) {
      console.error(e);
    } finally {
      setEventDetailLoading(false);
    }
  };

  const [markingMemberId, setMarkingMemberId] = useState<string | null>(null);

  // ─── Mark Attendance Manually (Independent Per Occurrence) ─────────────────
  const handleToggleAttendance = async (member: any, targetStatus: 'Present' | 'Absent') => {
    if (!selectedEvent?.id || !churchId) return;
    const memberId = member.id || member.Id || member.memberId;
    if (!memberId) return;

    const name = member.name || member.Name || member.memberName || 'Member';
    const phone = member.phone || member.MobilePhone || member.memberPhone || '';

    try {
      setMarkingMemberId(memberId);
      if (targetStatus === 'Present') {
        const photo = member.photoURL || member.profilePicture || member.photoUrl || '';
        const res = await AttendanceService.recordAttendance({
          churchId,
          eventId: selectedEvent.id,
          eventName: selectedEvent.title,
          memberId,
          memberName: name,
          memberPhone: phone,
          photoUrl: photo,
          method: 'ADMIN_MANUAL',
        });

        if (res.success) {
          const newRecord: AttendanceRecord = {
            id: memberId,
            memberId,
            memberName: name,
            memberPhone: phone,
            photoUrl: photo,
            status: 'Present',
            timestamp: new Date(),
            method: 'ADMIN_MANUAL',
            churchId,
            eventId: selectedEvent.id,
            eventName: selectedEvent.title,
          };
          setAttendees(prev => [newRecord, ...prev.filter(a => (a.memberId || a.id) !== memberId)]);

          setEventsList(prev => prev.map(ev => {
            if (ev.id === selectedEvent.id) {
              const newPresent = (ev.presentCount || 0) + 1;
              const newAbsent = Math.max(0, (ev.totalExpected || 0) - newPresent);
              const newTurnout = ev.totalExpected > 0 ? Math.min(100, Math.round((newPresent / ev.totalExpected) * 100)) : 0;
              return { ...ev, presentCount: newPresent, absentCount: newAbsent, turnoutPercent: newTurnout };
            }
            return ev;
          }));

          if (Platform.OS === 'android') {
            ToastAndroid.show(`Marked ${name} as Present`, ToastAndroid.SHORT);
          } else {
            Alert.alert('Attendance Updated', `Marked ${name} as Present for this service.`);
          }
        } else {
          Alert.alert('Notice', res.message || 'Could not record attendance.');
        }
      } else {
        const res = await AttendanceService.removeAttendee({
          churchId,
          eventId: selectedEvent.id,
          memberId,
        });

        if (res.success) {
          setAttendees(prev => prev.filter(a => (a.memberId || a.id) !== memberId));

          setEventsList(prev => prev.map(ev => {
            if (ev.id === selectedEvent.id) {
              const newPresent = Math.max(0, (ev.presentCount || 0) - 1);
              const newAbsent = Math.max(0, (ev.totalExpected || 0) - newPresent);
              const newTurnout = ev.totalExpected > 0 ? Math.min(100, Math.round((newPresent / ev.totalExpected) * 100)) : 0;
              return { ...ev, presentCount: newPresent, absentCount: newAbsent, turnoutPercent: newTurnout };
            }
            return ev;
          }));

          if (Platform.OS === 'android') {
            ToastAndroid.show(`Marked ${name} as Absent`, ToastAndroid.SHORT);
          } else {
            Alert.alert('Attendance Updated', `Removed ${name} from attendees for this service.`);
          }
        } else {
          Alert.alert('Error', 'Could not remove attendee.');
        }
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to update attendance.');
    } finally {
      setMarkingMemberId(null);
    }
  };

  // ─── Compute Absent, Present & Guests for Selected Event ─────────────────
  const reportData = useMemo(() => {
    if (!selectedEvent) {
      return {
        presentList: [],
        absentList: [],
        absentIdsSet: new Set<string>(),
        absentPhonesSet: new Set<string>(),
        guestsList: [],
        totalExpected: 0,
        presentCount: 0,
        absentCount: 0,
        familyCount: 0,
        guestCount: 0,
        turnoutPercent: 0,
      };
    }

    const presentList: any[] = [];
    const guestsList: any[] = [];
    const attendedMemberIds = new Set<string>();
    const attendedPhones = new Set<string>();

    attendees.forEach(a => {
      const mId = a.memberId || a.id;
      const cleanPhone = normalizePhone10(a.memberPhone || (a as any).normalizedPhone10 || '');
      if (mId && attendedMemberIds.has(mId)) return;
      if (cleanPhone && attendedPhones.has(cleanPhone)) return;

      const isGuest = Boolean(
        a.isGuest ||
        a.id?.startsWith('guest_') ||
        a.memberId?.startsWith('guest_') ||
        (a.memberName && /\(guest\)\s*$/i.test(a.memberName))
      );

      if (mId) attendedMemberIds.add(mId);
      if (cleanPhone) attendedPhones.add(cleanPhone);

      if (isGuest) {
        guestsList.push(a);
      } else {
        presentList.push(a);
      }
    });

    // Exclude guest records from regular-member Absent expectations on other events
    const expectedRegularMembers = churchMembers.filter(m => !isGuestMemberDoc(m));

    // Absent members = Registered full church members who did NOT attend
    const absentList = expectedRegularMembers.filter(m => {
      const mId = m.id || m.Id;
      const cleanPhone = normalizePhone10(m.phone || m.MobilePhone || m.phoneNumber || '');

      const attendedById = mId ? attendedMemberIds.has(mId) : false;
      const attendedByPhone = cleanPhone ? attendedPhones.has(cleanPhone) : false;

      return !attendedById && !attendedByPhone;
    });

    const totalExpected = expectedRegularMembers.length;
    const presentCount = presentList.length + guestsList.length;
    const guestCount = guestsList.length;
    const familyCount = presentList.filter(
      p => p.method === 'FAMILY_CHECKIN' || p.id?.startsWith('fam_') || (p.memberName && p.memberName.includes('Family'))
    ).length;
    const absentCount = absentList.length;
    const absentIdsSet = new Set<string>();
    const absentPhonesSet = new Set<string>();
    absentList.forEach(a => {
      if (a.id) absentIdsSet.add(a.id);
      if (a.Id) absentIdsSet.add(a.Id);
      const p = normalizePhone10(a.phone || a.MobilePhone || a.phoneNumber || '');
      if (p) absentPhonesSet.add(p);
    });
    const turnoutPercent = totalExpected > 0 ? Math.min(100, Math.round((presentList.length / totalExpected) * 100)) : 0;

    return {
      presentList,
      absentList,
      absentIdsSet,
      absentPhonesSet,
      guestsList,
      totalExpected,
      presentCount,
      absentCount,
      familyCount,
      guestCount,
      turnoutPercent,
    };
  }, [selectedEvent, attendees, churchMembers]);

  // Filtered Member List in Report
  const filteredReportMembers = useMemo(() => {
    let list: any[] = [];

    if (reportFilter === 'Absent') {
      list = reportData.absentList;
    } else if (reportFilter === 'Present') {
      list = reportData.presentList;
    } else if (reportFilter === 'Guests') {
      list = reportData.guestsList;
    } else {
      // All
      list = [...reportData.presentList, ...reportData.guestsList, ...reportData.absentList];
    }

    if (!searchMemberQuery.trim()) return list;

    const q = searchMemberQuery.trim().toLowerCase();
    return list.filter(m => {
      const name = (m.name || m.Name || m.memberName || '').toLowerCase();
      const phone = (m.phone || m.MobilePhone || m.memberPhone || '').replace(/\D/g, '');
      return name.includes(q) || phone.includes(q);
    });
  }, [reportData, reportFilter, searchMemberQuery]);

  // Pre-calculate live counts for timeline filter pills
  const eventCounts = useMemo(() => {
    const now = new Date();
    const startOfWeek = new Date(now);
    const day = now.getDay();
    startOfWeek.setDate(now.getDate() - day);
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    let thisWeek = 0;
    let upcoming = 0;
    let past = 0;

    eventsList.forEach(e => {
      if (e.status === 'Today' || (e.dateObj && !isNaN(e.dateObj.getTime()) && e.dateObj >= startOfWeek && e.dateObj <= endOfWeek)) {
        thisWeek++;
      }
      if (e.status === 'Today' || e.status === 'Upcoming') {
        upcoming++;
      }
      if (e.status === 'Past') {
        past++;
      }
    });

    return {
      all: eventsList.length,
      thisWeek,
      upcoming,
      past,
    };
  }, [eventsList]);

  // Filtered Events List
  const filteredEvents = useMemo(() => {
    let list = eventsList;

    if (timelineFilter === 'This Week') {
      const now = new Date();
      // Calculate start of current week (Sunday)
      const startOfWeek = new Date(now);
      const day = now.getDay();
      startOfWeek.setDate(now.getDate() - day);
      startOfWeek.setHours(0, 0, 0, 0);

      // Calculate end of current week (Saturday 23:59:59.999)
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      endOfWeek.setHours(23, 59, 59, 999);

      list = list.filter(e => {
        if (e.status === 'Today') return true;
        if (!e.dateObj || isNaN(e.dateObj.getTime())) return false;
        return e.dateObj >= startOfWeek && e.dateObj <= endOfWeek;
      });
    } else if (timelineFilter === 'Upcoming') {
      list = list.filter(e => e.status === 'Today' || e.status === 'Upcoming');
    } else if (timelineFilter === 'Past') {
      list = list.filter(e => e.status === 'Past');
    }

    if (!searchEventQuery.trim()) return list;

    const q = searchEventQuery.trim().toLowerCase();
    return list.filter(e =>
      e.title.toLowerCase().includes(q) ||
      e.dateStr.toLowerCase().includes(q) ||
      (e.location && e.location.toLowerCase().includes(q))
    );
  }, [eventsList, timelineFilter, searchEventQuery]);

  const displayedEvents = useMemo(() => {
    return filteredEvents.slice(0, visibleEventsCount);
  }, [filteredEvents, visibleEventsCount]);

  const hasMoreEvents = filteredEvents.length > visibleEventsCount;

  const handleShowMoreEvents = () => {
    setVisibleEventsCount(prev => prev + 6);
  };

  // ─── WhatsApp Deeplink Action ─────────────────────────────────────────────
  const handleWhatsApp = (memberPhone?: string, memberName?: string, eventTitle?: string) => {
    if (!memberPhone) {
      Alert.alert(
        'Phone Number Not Found',
        `${memberName || 'This member'} does not have a registered mobile phone number in church records.`
      );
      return;
    }

    const clean = String(memberPhone).replace(/\D/g, '');
    if (!clean || clean.length < 8) {
      Alert.alert('Invalid Phone Number', 'The phone number format is invalid.');
      return;
    }

    // Default to country code 91 if standard 10 digit Indian number without prefix
    const cleanPhone = clean.length === 10 ? `91${clean}` : clean;
    const message = `Hello ${memberName || 'Brother/Sister'}, greetings from ${churchName}! We missed you today at ${eventTitle || 'church'}. We hope everything is well with you and your family. Please let us know if you need any prayers. God bless you! 🙏`;
    const encoded = encodeURIComponent(message);

    const appUrl = `whatsapp://send?phone=${cleanPhone}&text=${encoded}`;
    const webUrl = `https://wa.me/${cleanPhone}?text=${encoded}`;

    Linking.openURL(appUrl).catch(() => {
      Linking.openURL(webUrl).catch(() => {
        Alert.alert(
          'WhatsApp Not Available',
          'Could not open WhatsApp. Please check if WhatsApp is installed on your device.'
        );
      });
    });
  };

  // ─── Phone Call Action ────────────────────────────────────────────────────
  const handleCall = (memberPhone?: string) => {
    if (!memberPhone) {
      Alert.alert('Phone Number Not Found', 'No phone number is registered for this member.');
      return;
    }
    Linking.openURL(`tel:${memberPhone}`).catch(() => {
      Alert.alert('Call Error', 'Could not open phone dialer.');
    });
  };

  // ─── QR Code Save & Share (Supports Church and Event QR) ─────────────────
  const handleSaveQR = async () => {
    if (qrRef.current) {
      qrRef.current.toDataURL(async (data: string) => {
        try {
          const { status } = await MediaLibrary.requestPermissionsAsync();
          if (status !== 'granted') {
            Alert.alert('Permission needed', 'Please grant gallery permissions to save the QR code.');
            return;
          }

          const isEvent = qrModalState.type === 'event' && qrModalState.event;
          const cleanName = isEvent
            ? (qrModalState.event!.title || 'event').toLowerCase().replace(/[^a-z0-9]/g, '-')
            : (churchCode || 'church').toLowerCase();
          const filename = `${cleanName}-attendance-qr.png`;
          const filepath = FileSystem.documentDirectory + filename;
          await FileSystem.writeAsStringAsync(filepath, data, {
            encoding: FileSystem.EncodingType.Base64,
          });

          await MediaLibrary.saveToLibraryAsync(filepath);

          const successMsg = isEvent
            ? `QR Code for "${qrModalState.event!.title}" saved to gallery!`
            : 'Church QR Code saved to gallery!';

          if (Platform.OS === 'android') {
            ToastAndroid.show(successMsg, ToastAndroid.SHORT);
          } else {
            Alert.alert('Saved', successMsg);
          }
        } catch {
          Alert.alert('Error', 'Failed to save QR Code.');
        }
      });
    }
  };

  const handleShareQR = () => {
    if (qrRef.current) {
      qrRef.current.toDataURL(async (data: string) => {
        try {
          const isEvent = qrModalState.type === 'event' && qrModalState.event;
          const cleanName = isEvent
            ? (qrModalState.event!.title || 'event').toLowerCase().replace(/[^a-z0-9]/g, '-')
            : (churchCode || 'church').toLowerCase();
          const filename = `${cleanName}-attendance-qr.png`;
          const filepath = FileSystem.documentDirectory + filename;
          await FileSystem.writeAsStringAsync(filepath, data, {
            encoding: FileSystem.EncodingType.Base64,
          });

          if (await Sharing.isAvailableAsync()) {
            const shareTitle = isEvent
              ? `${qrModalState.event!.title} - Attendance QR Code`
              : `${churchName} Attendance QR Code`;
            await Sharing.shareAsync(filepath, {
              mimeType: 'image/png',
              dialogTitle: shareTitle,
            });
          }
        } catch {
          Alert.alert('Error', 'Failed to share QR Code.');
        }
      });
    }
  };

  // ─── Render Unified QR Modal ──────────────────────────────────────────────
  const renderQRModal = () => {
    const isEvent = qrModalState.type === 'event' && qrModalState.event;
    const qrValue = isEvent
      ? AttendanceService.generateAttendanceQRPayload(churchId, churchName, churchCode, qrModalState.event!.id, qrModalState.event!.title)
      : AttendanceService.generateAttendanceQRPayload(churchId, churchName, churchCode);

    return (
      <Modal visible={qrModalState.visible} transparent animationType="fade" onRequestClose={closeQRModal}>
        <View style={styles.qrModalOverlay}>
          <View style={styles.qrModalCard}>
            <View style={styles.qrModalHeader}>
              <View style={{ flex: 1 }}>
                <View style={[styles.qrTypeBadge, isEvent && styles.qrTypeBadgeEvent]}>
                  <Text style={[styles.qrTypeBadgeTxt, isEvent && styles.qrTypeBadgeTxtEvent]}>
                    {isEvent ? '📅 Event Attendance QR' : '🏛️ Church Permanent QR'}
                  </Text>
                </View>
                <Text style={styles.qrModalTitle} numberOfLines={1}>
                  {isEvent ? qrModalState.event!.title : churchName}
                </Text>
                <Text style={styles.qrModalSub} numberOfLines={1}>
                  {isEvent 
                    ? `${qrModalState.event!.dateStr} · ${qrModalState.event!.timeStr}`
                    : 'Rhema Global Ministries Attendance QR'}
                </Text>
              </View>
              <TouchableOpacity onPress={closeQRModal} style={styles.qrModalCloseBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.qrWrapper}>
              <QRCode
                value={qrValue}
                size={210}
                getRef={(ref: any) => {
                  qrRef.current = ref;
                }}
              />
            </View>

            <Text style={styles.qrHintTxt}>
              {isEvent
                ? (qrModalState.event?.requireEventQR
                    ? `⚠️ Attendance for "${qrModalState.event!.title}" strictly requires this Event QR Code. The general Church QR will NOT work.`
                    : `Members can scan this QR code to mark attendance directly for "${qrModalState.event!.title}". (Church QR is also allowed)`)
                : `Permanent church QR code. Members can scan this code to check in to any service at ${churchName}.`}
            </Text>

            <View style={styles.qrActionButtons}>
              <TouchableOpacity style={styles.qrSaveBtn} onPress={handleSaveQR}>
                <Download size={16} color="#1A2D5A" />
                <Text style={styles.qrSaveBtnTxt}>Save to Gallery</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.qrShareBtn} onPress={handleShareQR}>
                <Share2 size={16} color="#FFFFFF" />
                <Text style={styles.qrShareBtnTxt}>Share</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // ─── Render Delete Confirmation Modal ──────────────────────────────────────
  const renderDeleteModal = () => {
    if (!eventToDelete) return null;

    const isRecurring = !!(eventToDelete as any).recurringGroupId;

    return (
      <Modal transparent animationType="fade" visible onRequestClose={() => setEventToDelete(null)}>
        <View style={styles.deleteModalOverlay}>
          <View style={styles.deleteModalCard}>
            <View style={styles.deleteIconOuter}>
              <View style={styles.deleteIconInner}>
                <Trash2 size={26} color="#FFFFFF" />
              </View>
            </View>
            <Text style={styles.deleteModalTitle}>Delete Event?</Text>
            <Text style={styles.deleteModalDesc}>
              {isRecurring
                ? 'You are deleting a recurring event. Do you want to delete only this specific occurrence, or this and all future occurrences?'
                : `Are you sure you want to delete "${eventToDelete.title}"? This action cannot be undone.`}
            </Text>
            {isRecurring ? (
              <View style={{ gap: 10, width: '100%' }}>
                <TouchableOpacity 
                  style={[styles.deleteConfirmBtn, { backgroundColor: '#DC2626' }]} 
                  onPress={() => confirmDeleteEvent('single')}
                  disabled={isDeletingEvent}
                >
                  {isDeletingEvent ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.deleteConfirmBtnTxt}>Only this event</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.deleteConfirmBtn, { backgroundColor: '#DC2626' }]} 
                  onPress={() => confirmDeleteEvent('future')}
                  disabled={isDeletingEvent}
                >
                  <Text style={styles.deleteConfirmBtnTxt}>This and future events</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.deleteCancelBtn} onPress={() => setEventToDelete(null)}>
                  <Text style={styles.deleteCancelBtnTxt}>Cancel</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.deleteButtonsRow}>
                <TouchableOpacity 
                  style={styles.deleteCancelBtn} 
                  onPress={() => setEventToDelete(null)}
                  disabled={isDeletingEvent}
                >
                  <Text style={styles.deleteCancelBtnTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.deleteConfirmBtn} 
                  onPress={() => confirmDeleteEvent('single')}
                  disabled={isDeletingEvent}
                >
                  {isDeletingEvent ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.deleteConfirmBtnTxt}>Delete</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    );
  };

  // ─── SVG Donut Chart Renderer ─────────────────────────────────────────────
  const renderDonutChart = () => {
    const size = 170;
    const strokeWidth = 18;
    const center = size / 2;
    const radius = center - strokeWidth;
    const circumference = 2 * Math.PI * radius;

    const total = Math.max(1, reportData.totalExpected + reportData.guestCount);
    const presentReg = Math.max(0, reportData.presentList.length - reportData.familyCount);
    const family = reportData.familyCount;
    const guests = reportData.guestCount;
    const absent = reportData.absentCount;

    const presentRegPct = presentReg / total;
    const familyPct = family / total;
    const guestsPct = guests / total;
    const absentPct = absent / total;

    const presentRegStroke = presentRegPct * circumference;
    const familyStroke = familyPct * circumference;
    const guestsStroke = guestsPct * circumference;
    const absentStroke = absentPct * circumference;

    let offset = 0;
    const seg1Offset = offset;
    offset += presentRegStroke;
    const seg2Offset = offset;
    offset += familyStroke;
    const seg3Offset = offset;
    offset += guestsStroke;
    const seg4Offset = offset;

    return (
      <View style={styles.chartContainer}>
        <View style={styles.chartRingWrap}>
          <Svg width={size} height={size}>
            <G rotation="-90" origin={`${center}, ${center}`}>
              {/* Background Base Ring */}
              <Circle
                cx={center}
                cy={center}
                r={radius}
                stroke="#F1F5F9"
                strokeWidth={strokeWidth}
                fill="none"
              />

              {/* Segment 1: Present Members (Green) */}
              {presentRegStroke > 0 && (
                <Circle
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={COLORS.green}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${presentRegStroke} ${circumference}`}
                  strokeDashoffset={-seg1Offset}
                  strokeLinecap="round"
                  fill="none"
                />
              )}

              {/* Segment 2: Family Members (Blue) */}
              {familyStroke > 0 && (
                <Circle
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={COLORS.blue}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${familyStroke} ${circumference}`}
                  strokeDashoffset={-seg2Offset}
                  strokeLinecap="round"
                  fill="none"
                />
              )}

              {/* Segment 3: Guests & Visitors (Purple) */}
              {guestsStroke > 0 && (
                <Circle
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={COLORS.purple}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${guestsStroke} ${circumference}`}
                  strokeDashoffset={-seg3Offset}
                  strokeLinecap="round"
                  fill="none"
                />
              )}

              {/* Segment 4: Absent Members (Red) */}
              {absentStroke > 0 && (
                <Circle
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={COLORS.red}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${absentStroke} ${circumference}`}
                  strokeDashoffset={-seg4Offset}
                  strokeLinecap="round"
                  fill="none"
                />
              )}
            </G>
          </Svg>

          {/* Center Callout */}
          <View style={styles.chartCenterCallout}>
            <Text style={styles.chartCenterNumber}>{reportData.turnoutPercent}%</Text>
            <Text style={styles.chartCenterLabel}>Turnout</Text>
          </View>
        </View>

        {/* Legend */}
        <View style={styles.chartLegendWrap}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.green }]} />
            <Text style={styles.legendLabel}>Present Members</Text>
            <Text style={styles.legendValue}>{presentReg}</Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.blue }]} />
            <Text style={styles.legendLabel}>Household Family</Text>
            <Text style={styles.legendValue}>{family}</Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.purple }]} />
            <Text style={styles.legendLabel}>Guests & Visitors</Text>
            <Text style={styles.legendValue}>{guests}</Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.red }]} />
            <Text style={styles.legendLabel}>Absent Members</Text>
            <Text style={styles.legendValue}>{absent}</Text>
          </View>
        </View>
      </View>
    );
  };

  // ─── Render Loading Screen ───────────────────────────────────────────────
  if (loading) {
    const spinRotate = spinnerAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '360deg'],
    });
    const ringPrimary = isDark ? '#FFFFFF' : '#0F172A';
    const ringTrack = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.12)';

    return (
      <View style={[styles.container, styles.centerContent, { backgroundColor: screenBg }]}>
        <View style={styles.orbitalWrap}>
          <View style={[styles.orbitalTrack, { borderColor: ringTrack }]} />
          <Animated.View
            style={[
              styles.orbitalSpinnerArc,
              {
                borderTopColor: ringPrimary,
                borderRightColor: ringPrimary,
                transform: [{ rotate: spinRotate }],
              },
            ]}
          />
        </View>
        <Text style={[styles.loadingTxt, { color: secondaryText }]}>Loading attendance...</Text>
      </View>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW B: EVENT ATTENDANCE REPORT & ABSENTEE FOLLOW-UP
  // ═══════════════════════════════════════════════════════════════════════════
  if (selectedEvent) {
    const reportHeaderElement = (
      <View>
        {eventDetailLoading ? (
          <View style={styles.centerLoaderWrap}>
            <Animated.View
              style={[
                styles.smallOrbitalSpinner,
                {
                  borderTopColor: isDark ? '#FFFFFF' : '#0F172A',
                  borderRightColor: isDark ? '#FFFFFF' : '#0F172A',
                  transform: [
                    {
                      rotate: spinnerAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '360deg'],
                      }),
                    },
                  ],
                },
              ]}
            />
            <Text style={[styles.smallLoadingTxt, { color: secondaryText }]}>Updating stats...</Text>
          </View>
        ) : null}

        {/* Independent Occurrence Notice for Recurring Events */}
        {selectedEvent.recurringGroupId ? (
          <View style={styles.independentDayNotice}>
            <Calendar size={15} color="#0D9488" style={{ marginRight: 8, marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.independentDayNoticeTitle}>
                Daily Occurrence · Independent Attendance Record
              </Text>
              <Text style={styles.independentDayNoticeSub}>
                Attendance recorded here is recorded specifically for {selectedEvent.dateStr}. It does not affect attendance records for any other day in this recurring series.
              </Text>
            </View>
          </View>
        ) : null}

        {/* ── 5 Key Statistics Cards (Requirement 3) ── */}
        <Text style={styles.sectionHeading}>EVENT ATTENDANCE BREAKDOWN</Text>

        <View style={styles.kpiGrid}>
          {/* 1. Expected Members */}
          <View style={[styles.kpiCard, { borderColor: '#94A3B8', borderWidth: 1.5 }]}>
            <View style={[styles.kpiIconWrap, { backgroundColor: '#F1F5F9' }]}>
              <Users size={17} color="#475569" strokeWidth={2.2} />
            </View>
            <Text style={styles.kpiNumber}>{reportData.totalExpected}</Text>
            <Text style={styles.kpiLabel}>Expected</Text>
            <Text style={styles.kpiSub}>Registered Roster</Text>
          </View>

          {/* 2. Total Present */}
          <View style={[
            styles.kpiCard,
            {
              borderColor: isDark ? '#059669' : '#86EFAC',
              backgroundColor: isDark ? 'rgba(5, 150, 105, 0.15)' : '#F0FDF4',
              borderWidth: 1.5
            }
          ]}>
            <View style={[styles.kpiIconWrap, { backgroundColor: '#DCFCE7' }]}>
              <UserCheck size={17} color={COLORS.greenDark} strokeWidth={2.2} />
            </View>
            <Text style={[styles.kpiNumber, { color: COLORS.greenDark }]}>{reportData.presentCount}</Text>
            <Text style={[styles.kpiLabel, { color: COLORS.greenDark }]}>Present</Text>
            <Text style={styles.kpiSub}>{reportData.turnoutPercent}% Turnout</Text>
          </View>

          {/* 3. Absent Members */}
          <View style={[
            styles.kpiCard,
            {
              borderColor: isDark ? '#DC2626' : '#FECACA',
              backgroundColor: isDark ? 'rgba(220, 38, 38, 0.15)' : '#FEF2F2',
              borderWidth: 1.5
            }
          ]}>
            <View style={[styles.kpiIconWrap, { backgroundColor: '#FEE2E2' }]}>
              <UserX size={17} color="#DC2626" strokeWidth={2.2} />
            </View>
            <Text style={[styles.kpiNumber, { color: '#DC2626' }]}>{reportData.absentCount}</Text>
            <Text style={[styles.kpiLabel, { color: '#DC2626' }]}>Absent</Text>
            <Text style={styles.kpiSub}>Needs Follow-up</Text>
          </View>

          {/* 4. Family Members */}
          <View style={[
            styles.kpiCard,
            {
              borderColor: isDark ? '#2563EB' : '#BFDBFE',
              backgroundColor: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
              borderWidth: 1.5
            }
          ]}>
            <View style={[styles.kpiIconWrap, { backgroundColor: '#DBEAFE' }]}>
              <Users size={17} color="#1D4ED8" strokeWidth={2.2} />
            </View>
            <Text style={[styles.kpiNumber, { color: '#1D4ED8' }]}>{reportData.familyCount}</Text>
            <Text style={[styles.kpiLabel, { color: '#1D4ED8' }]}>Family</Text>
            <Text style={styles.kpiSub}>Household Attendees</Text>
          </View>

          {/* 5. Guests & Visitors */}
          <View style={[
            styles.kpiCard,
            {
              borderColor: isDark ? '#7C3AED' : '#DDD6FE',
              backgroundColor: isDark ? 'rgba(124, 58, 237, 0.15)' : '#FAF5FF',
              borderWidth: 1.5
            }
          ]}>
            <View style={[styles.kpiIconWrap, { backgroundColor: '#EDE9FE' }]}>
              <UserPlus size={17} color="#6D28D9" strokeWidth={2.2} />
            </View>
            <Text style={[styles.kpiNumber, { color: '#6D28D9' }]}>{reportData.guestCount}</Text>
            <Text style={[styles.kpiLabel, { color: '#6D28D9' }]}>Guests</Text>
            <Text style={styles.kpiSub}>Visitors Brought</Text>
          </View>
        </View>

        {/* ── Attendance Chart (Requirement 2) ── */}
        <View style={[
          styles.chartCard,
          !isDark && {
            backgroundColor: '#FFFFFF',
            borderWidth: 1.5,
            borderColor: '#94A3B8',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 6,
            elevation: 3,
          },
          isDark && {
            backgroundColor: '#18181B',
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, 0.14)',
          }
        ]}>
          <View style={styles.chartCardHeader}>
            <PieChart size={18} color={COLORS.ink} style={{ marginRight: 8 }} />
            <Text style={styles.chartCardTitle}>Attendance Distribution Chart</Text>
          </View>
          {renderDonutChart()}
        </View>

        {/* ── Absent Members & Follow-up Section (Requirements 4 & 5) ── */}
        <View style={styles.rosterSectionHeader}>
          <Text style={styles.sectionHeading}>MEMBER ROSTER & PASTORAL OUTREACH</Text>
        </View>

        {/* Tab Selector */}
        <View style={styles.rosterFilterRow}>
          <TouchableOpacity
            style={[styles.rosterFilterTab, reportFilter === 'Absent' && styles.rosterFilterTabActiveRed]}
            onPress={() => setReportFilter('Absent')}
          >
            <Text style={[styles.rosterFilterTabTxt, reportFilter === 'Absent' && styles.rosterFilterTabTxtActiveRed]}>
              Absent ({reportData.absentCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.rosterFilterTab, reportFilter === 'Present' && styles.rosterFilterTabActiveGreen]}
            onPress={() => setReportFilter('Present')}
          >
            <Text style={[styles.rosterFilterTabTxt, reportFilter === 'Present' && styles.rosterFilterTabTxtActiveGreen]}>
              Present ({reportData.presentList.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.rosterFilterTab, reportFilter === 'Guests' && styles.rosterFilterTabActivePurple]}
            onPress={() => setReportFilter('Guests')}
          >
            <Text style={[styles.rosterFilterTabTxt, reportFilter === 'Guests' && styles.rosterFilterTabTxtActivePurple]}>
              Guests ({reportData.guestCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.rosterFilterTab, reportFilter === 'All' && styles.rosterFilterTabActive]}
            onPress={() => setReportFilter('All')}
          >
            <Text style={[styles.rosterFilterTabTxt, reportFilter === 'All' && styles.rosterFilterTabTxtActive]}>
              All
            </Text>
          </TouchableOpacity>
        </View>

        {/* Search Box */}
        <View style={[
          styles.searchBox,
          !isDark && {
            backgroundColor: '#FFFFFF',
            borderWidth: 1.5,
            borderColor: '#94A3B8',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.06,
            shadowRadius: 4,
            elevation: 2,
          },
          isDark && {
            backgroundColor: '#18181B',
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, 0.14)',
          }
        ]}>
          <Search size={16} color={isDark ? '#94A3B8' : '#64748B'} style={{ marginRight: 8 }} />
          <TextInput
            key="attendance-report-member-search"
            style={[styles.searchInput, isDark && { color: '#FFFFFF' }, !isDark && { color: '#0F172A' }]}
            placeholder={`Search ${reportFilter.toLowerCase()} members...`}
            placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
            value={searchMemberQuery}
            onChangeText={setSearchMemberQuery}
          />
          {searchMemberQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchMemberQuery('')}>
              <X size={15} color={isDark ? '#94A3B8' : '#64748B'} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );

    const renderReportMemberItem = ({ item, index }: { item: any; index: number }) => {
      const rawName = item.guestName || item.name || item.Name || item.memberName || 'Member';
      const name = stripGuestSuffix(rawName) || 'Member';
      const phone = item.phone || item.MobilePhone || item.memberPhone || '';
      const cleanPhone = normalizePhone10(phone);
      const isAbsent = reportFilter === 'Absent' || (item.id ? reportData.absentIdsSet.has(item.id) : false) || (cleanPhone ? reportData.absentPhonesSet.has(cleanPhone) : false);
      const isGuest = Boolean(item.isGuest || item.id?.startsWith('guest_') || (item.memberName && /\(guest\)\s*$/i.test(item.memberName)));

      return (
        <View
          key={item.id || index}
          style={[
            styles.memberRowCard,
            { marginBottom: 10 },
            !isDark && {
              backgroundColor: '#FFFFFF',
              borderWidth: 1.5,
              borderColor: '#94A3B8',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.05,
              shadowRadius: 4,
              elevation: 2,
            },
            isDark && {
              backgroundColor: '#18181B',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.12)',
            }
          ]}
        >
          <View style={styles.memberRowTop}>
            {/* Initials Avatar */}
            <View style={[
              styles.memberAvatar,
              isAbsent ? styles.memberAvatarAbsent : isGuest ? styles.memberAvatarGuest : styles.memberAvatarPresent
            ]}>
              <Text style={[
                styles.memberAvatarTxt,
                isAbsent ? styles.memberAvatarTxtAbsent : isGuest ? styles.memberAvatarTxtGuest : styles.memberAvatarTxtPresent
              ]}>
                {name.charAt(0).toUpperCase()}
              </Text>
            </View>

            {/* Name & Phone */}
            <View style={{ flex: 1, marginLeft: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={styles.memberNameTxt} numberOfLines={1}>{name}</Text>
                {isAbsent ? (
                  <View style={styles.absentPill}>
                    <Text style={styles.absentPillTxt}>Absent</Text>
                  </View>
                ) : isGuest ? (
                  <View style={styles.guestPill}>
                    <Text style={styles.guestPillTxt}>Guest</Text>
                  </View>
                ) : (
                  <View style={styles.presentPill}>
                    <Text style={styles.presentPillTxt}>Present</Text>
                  </View>
                )}
              </View>

              <Text style={styles.memberPhoneTxt}>
                {phone ? phone : 'No phone number registered'}
              </Text>

              {isGuest && (item.guestRelation || item.invitedByMemberName) ? (
                <Text style={styles.guestInviterTxt}>
                  {item.guestRelation ? `${item.guestRelation}` : ''}
                  {item.guestRelation && item.invitedByMemberName ? ' · ' : ''}
                  {item.invitedByMemberName ? `Brought by ${item.invitedByMemberName}` : ''}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Actions Row: Mark Present/Absent, WhatsApp Deeplink & Call */}
          <View style={styles.memberActionsRow}>
            {isAbsent ? (
              <>
                <TouchableOpacity
                  style={styles.markPresentBtn}
                  onPress={() => handleToggleAttendance(item, 'Present')}
                  disabled={markingMemberId === (item.id || item.Id)}
                  activeOpacity={0.8}
                >
                  {markingMemberId === (item.id || item.Id) ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <CheckCircle2 size={14} color="#FFFFFF" strokeWidth={2.4} style={{ marginRight: 5 }} />
                      <Text style={styles.markPresentBtnTxt}>Mark Present</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.whatsappBtn}
                  onPress={() => handleWhatsApp(phone, name, selectedEvent.title)}
                  activeOpacity={0.8}
                >
                  <MessageCircle size={14} color="#15803D" strokeWidth={2.4} style={{ marginRight: 5 }} />
                  <Text style={styles.whatsappBtnTxt}>WhatsApp</Text>
                </TouchableOpacity>

                {phone ? (
                  <TouchableOpacity
                    style={styles.callBtn}
                    onPress={() => handleCall(phone)}
                    activeOpacity={0.8}
                  >
                    <Phone size={13} color="#1E3A8A" strokeWidth={2.2} style={{ marginRight: 4 }} />
                    <Text style={styles.callBtnTxt}>Call</Text>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : (
              <TouchableOpacity
                style={styles.markAbsentBtn}
                onPress={() => handleToggleAttendance(item, 'Absent')}
                disabled={markingMemberId === (item.id || item.Id || item.memberId)}
                activeOpacity={0.8}
              >
                {markingMemberId === (item.id || item.Id || item.memberId) ? (
                  <ActivityIndicator size="small" color="#DC2626" />
                ) : (
                  <>
                    <UserX size={13} color="#DC2626" strokeWidth={2.2} style={{ marginRight: 5 }} />
                    <Text style={styles.markAbsentBtnTxt}>Remove / Mark Absent</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      );
    };

    return (
      <View style={styles.container}>
        <StatusBar barStyle={barStyle} backgroundColor={isDark ? '#000000' : '#FFFFFF'} />

        {/* ── Hero Section (Top Mini Card Header) ── */}
        <View style={[styles.hero, {
          backgroundColor: isDark ? '#000000' : '#FFFFFF',
          borderBottomWidth: 1,
          borderBottomColor: isDark ? '#27272A' : '#E2E8F0',
          paddingTop: 6,
          paddingBottom: 10,
          marginBottom: 4,
        }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <View style={{ minWidth: 54, alignItems: 'flex-start', justifyContent: 'center' }}>
              <TouchableOpacity
                onPress={() => setSelectedEvent(null)}
                style={styles.circularBackBtn}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <ArrowLeft size={22} color={isDark ? '#FFFFFF' : '#0F172A'} strokeWidth={2.2} />
              </TouchableOpacity>
            </View>

            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text
                style={[
                  styles.heroTitle,
                  {
                    color: isDark ? '#FFFFFF' : '#0F172A',
                    textAlign: 'center',
                    fontSize: 20,
                    fontWeight: '800',
                    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
                    letterSpacing: -0.4,
                  }
                ]}
                numberOfLines={1}
              >
                {selectedEvent.title}
              </Text>
            </View>

            <View style={{ minWidth: 54, alignItems: 'flex-end', justifyContent: 'center' }}>
              <TouchableOpacity
                style={{ alignItems: 'center', justifyContent: 'center' }}
                onPress={() => openEventQRModal(selectedEvent)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.circularBackBtn,
                    {
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: isDark ? '#000000' : '#FFFFFF',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : '#E2E8F0',
                      borderWidth: 1.5,
                    }
                  ]}
                >
                  <QrCode size={16} color={isDark ? '#FFFFFF' : '#0F172A'} strokeWidth={2} />
                </View>
                <Text
                  style={{
                    fontSize: 9,
                    fontWeight: '700',
                    color: isDark ? '#94A3B8' : '#64748B',
                    marginTop: 2,
                    textAlign: 'center',
                  }}
                  numberOfLines={1}
                >
                  Event QR
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <FlatList
          data={filteredReportMembers}
          extraData={{ reportFilter, markingMemberId, isDark }}
          keyExtractor={(item, idx) => String(item.id || item.memberId || `rep-member-${idx}`)}
          renderItem={renderReportMemberItem}
          ListHeaderComponent={reportHeaderElement}
          ListEmptyComponent={(
            <View style={styles.emptyWrap}>
              <CheckCircle2 size={32} color="#10B981" />
              <Text style={styles.emptyTitle}>
                {reportFilter === 'Absent'
                  ? 'No Absent Members Found'
                  : `No ${reportFilter} records match your search`}
              </Text>
              <Text style={styles.emptySub}>
                {reportFilter === 'Absent'
                  ? 'Great turnout! Everyone attended this service.'
                  : 'Try searching with a different name or number.'}
              </Text>
            </View>
          )}
          ListFooterComponent={<View style={{ height: 40 }} />}
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
        />

        {renderQRModal()}
      </View>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW A: EVENTS ATTENDANCE LIST & SELECTOR
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <View style={styles.container}>
      <StatusBar barStyle={barStyle} backgroundColor={isDark ? '#000000' : '#FFFFFF'} />

      {/* ── Hero Section (Top Mini Card Header) ── */}
      <View style={[styles.hero, {
        backgroundColor: isDark ? '#000000' : '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: isDark ? '#27272A' : '#E2E8F0',
        paddingTop: 6,
        paddingBottom: 10,
        marginBottom: 4,
      }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <View style={{ minWidth: 54, alignItems: 'flex-start', justifyContent: 'center' }}>
            <TouchableOpacity
              onPress={() => setActiveTab(0)}
              style={styles.circularBackBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <ArrowLeft size={22} color={isDark ? '#FFFFFF' : '#0F172A'} strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
            <Text
              style={[
                styles.heroTitle,
                {
                  color: isDark ? '#FFFFFF' : '#0F172A',
                  textAlign: 'center',
                  fontSize: 20,
                  fontWeight: '800',
                  fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
                  letterSpacing: -0.4,
                }
              ]}
              numberOfLines={1}
            >
              Attendance
            </Text>
          </View>

          <View style={{ minWidth: 54, alignItems: 'flex-end', justifyContent: 'center' }}>
            <TouchableOpacity
              style={{ alignItems: 'center', justifyContent: 'center' }}
              onPress={openChurchQRModal}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.circularBackBtn,
                  {
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: isDark ? '#000000' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : '#E2E8F0',
                    borderWidth: 1.5,
                  }
                ]}
              >
                <QrCode size={16} color={isDark ? '#FFFFFF' : '#0F172A'} strokeWidth={2} />
              </View>
              <Text
                style={{
                  fontSize: 9,
                  fontWeight: '700',
                  color: isDark ? '#94A3B8' : '#64748B',
                  marginTop: 2,
                  textAlign: 'center',
                }}
                numberOfLines={1}
              >
                Church QR
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* ── Main Content ── */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAllAttendanceData(true);
            }}
            colors={[isDark ? '#FFFFFF' : '#0F172A']}
            tintColor={isDark ? '#FFFFFF' : '#0F172A'}
          />
        }
      >
        {/* Timeline Filter Pills: All Events | This Week | Upcoming | Past */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillScrollContent}
          style={styles.filterPillScrollView}
        >
          {([
            { id: 'All' as TimelineFilter, label: `All Events (${eventCounts.all})` },
            { id: 'This Week' as TimelineFilter, label: `This Week (${eventCounts.thisWeek})` },
            { id: 'Upcoming' as TimelineFilter, label: `Upcoming (${eventCounts.upcoming})` },
            { id: 'Past' as TimelineFilter, label: `Past (${eventCounts.past})` },
          ]).map(tab => {
            const isActive = timelineFilter === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[
                  styles.filterPill,
                  isDark
                    ? (isActive
                        ? { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' }
                        : { backgroundColor: '#18181B', borderColor: 'rgba(255, 255, 255, 0.14)' })
                    : (isActive
                        ? { backgroundColor: '#000000', borderColor: '#000000' }
                        : { backgroundColor: '#F8FAFC', borderColor: '#CBD5E1' })
                ]}
                onPress={() => setTimelineFilter(tab.id)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.filterPillTxt,
                    isDark
                      ? (isActive ? { color: '#000000', fontWeight: '800' } : { color: '#A1A1AA' })
                      : (isActive ? { color: '#FFFFFF', fontWeight: '800' } : { color: '#64748B' })
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Search Input */}
        <View style={[
          styles.searchBox,
          !isDark && {
            backgroundColor: '#FFFFFF',
            borderWidth: 1.5,
            borderColor: '#94A3B8',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.06,
            shadowRadius: 4,
            elevation: 2,
          },
          isDark && {
            backgroundColor: '#18181B',
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, 0.14)',
          }
        ]}>
          <Search size={16} color={isDark ? '#94A3B8' : '#64748B'} style={{ marginRight: 8 }} />
          <TextInput
            style={[styles.searchInput, isDark && { color: '#FFFFFF' }, !isDark && { color: '#0F172A' }]}
            placeholder="Search events by title or date..."
            placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
            value={searchEventQuery}
            onChangeText={setSearchEventQuery}
          />
          {searchEventQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchEventQuery('')}>
              <X size={16} color={isDark ? '#94A3B8' : '#64748B'} />
            </TouchableOpacity>
          )}
        </View>

        {/* List of Events */}
        <View style={styles.eventsListHeaderRow}>
          <Text style={styles.sectionHeading}>SELECT AN EVENT TO VIEW REPORT</Text>
          <Text style={styles.eventsCountTxt}>
            Showing {Math.min(displayedEvents.length, filteredEvents.length)} of {filteredEvents.length}
          </Text>
        </View>

        {filteredEvents.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Calendar size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Events Found</Text>
            <Text style={styles.emptySub}>
              {searchEventQuery
                ? 'No events match your search query.'
                : 'No church events have been scheduled yet.'}
            </Text>
          </View>
        ) : (
          <View style={styles.eventsCardList}>
            {displayedEvents.map(event => {
              const isToday = event.status === 'Today';

              return (
                <View
                  key={event.id}
                  style={[
                    styles.eventReportCard,
                    !isDark && {
                      backgroundColor: isToday ? '#FAFDF9' : '#FFFFFF',
                      borderWidth: 1.5,
                      borderColor: isToday ? '#10B981' : '#94A3B8',
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.08,
                      shadowRadius: 6,
                      elevation: 3,
                    },
                    isDark && {
                      backgroundColor: '#18181B',
                      borderWidth: 1,
                      borderColor: isToday ? '#059669' : 'rgba(255, 255, 255, 0.14)',
                    }
                  ]}
                >
                  {/* Top Badge & Date & Delete */}
                  <View style={styles.eventCardTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                      <View style={[
                        styles.statusPill,
                        isToday ? styles.statusPillToday : event.status === 'Upcoming' ? styles.statusPillUpcoming : styles.statusPillPast
                      ]}>
                        <Text style={[
                          styles.statusPillTxt,
                          isToday ? styles.statusPillTxtToday : event.status === 'Upcoming' ? styles.statusPillTxtUpcoming : styles.statusPillTxtPast
                        ]}>
                          {event.status}
                        </Text>
                      </View>

                      {event.requireEventQR ? (
                        <View style={styles.qrReqBadge}>
                          <QrCode size={11} color="#6D28D9" style={{ marginRight: 3 }} />
                          <Text style={styles.qrReqBadgeTxt}>Event QR Only</Text>
                        </View>
                      ) : (
                        <View style={styles.churchAllowedBadge}>
                          <Building2 size={11} color="#047857" style={{ marginRight: 3 }} />
                          <Text style={styles.churchAllowedBadgeTxt}>Church QR Allowed</Text>
                        </View>
                      )}

                      {event.recurringGroupId ? (
                        <View style={styles.recurringOccurrenceBadge}>
                          <Text style={styles.recurringOccurrenceBadgeTxt}>
                            {event.recurring === 'Every day' ? '🔁 Daily' : '🔁 Recurring'}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={styles.eventCardDate}>{event.dateStr}</Text>
                      <TouchableOpacity
                        style={styles.cardDeleteBtn}
                        onPress={() => setEventToDelete(event)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Trash2 size={16} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Title & Time */}
                  <Text style={styles.eventCardTitle} numberOfLines={2}>{event.title}</Text>
                  <Text style={styles.eventCardTime}>{event.timeStr}</Text>

                  {/* Mini Metrics Row */}
                  <View style={styles.eventMetricsRow}>
                    <View style={styles.miniMetric}>
                      <UserCheck size={14} color={COLORS.greenDark} style={{ marginRight: 4 }} />
                      <Text style={styles.miniMetricVal}>{event.presentCount}</Text>
                      <Text style={styles.miniMetricLbl}>Present</Text>
                    </View>

                    <View style={styles.miniMetric}>
                      <TrendingUp size={14} color={COLORS.blue} style={{ marginRight: 4 }} />
                      <Text style={styles.miniMetricVal}>{event.turnoutPercent}%</Text>
                      <Text style={styles.miniMetricLbl}>Turnout</Text>
                    </View>

                    <View style={styles.miniMetric}>
                      <UserX size={14} color="#DC2626" style={{ marginRight: 4 }} />
                      <Text style={[styles.miniMetricVal, { color: '#DC2626' }]}>{event.absentCount}</Text>
                      <Text style={styles.miniMetricLbl}>Absent</Text>
                    </View>
                  </View>

                  {/* Bottom Action Row: View Report & Event QR */}
                  <View style={styles.eventCardActionsRow}>
                    <TouchableOpacity
                      style={styles.cardQrBtn}
                      onPress={() => openEventQRModal(event)}
                      activeOpacity={0.8}
                    >
                      <QrCode size={14} color="#1A2D5A" style={{ marginRight: 5 }} />
                      <Text style={styles.cardQrBtnTxt}>Event QR</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.cardReportBtn}
                      onPress={() => handleSelectEvent(event)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.cardReportBtnTxt}>View Report & Charts</Text>
                      <ChevronLeft size={15} color="#FFFFFF" style={{ transform: [{ rotate: '180deg' }], marginLeft: 4 }} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Show More Events (+6) Button */}
        {hasMoreEvents && (
          <TouchableOpacity
            style={styles.showMoreBtn}
            onPress={handleShowMoreEvents}
            activeOpacity={0.85}
          >
            <View style={styles.showMoreBtnInner}>
              <Text style={styles.showMoreBtnTxt}>
                Show More Events (+{Math.min(6, filteredEvents.length - visibleEventsCount)})
              </Text>
              <ChevronDown size={18} color="#1A2D5A" />
            </View>
            <Text style={styles.showMoreCountSub}>
              Showing {displayedEvents.length} of {filteredEvents.length} events
            </Text>
          </TouchableOpacity>
        )}

        {/* If user filtered by This Week and reaches end, provide quick button to load from all 66 events */}
        {!hasMoreEvents && timelineFilter === 'This Week' && eventsList.length > filteredEvents.length && (
          <TouchableOpacity
            style={styles.showMoreFromAllBtn}
            onPress={() => {
              setTimelineFilter('All');
              setVisibleEventsCount(12);
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.showMoreFromAllBtnTxt}>
              Show Next 6 Events from All ({eventsList.length} total)
            </Text>
            <ChevronLeft size={16} color="#0284C7" style={{ transform: [{ rotate: '180deg' }], marginLeft: 4 }} />
          </TouchableOpacity>
        )}

        {!hasMoreEvents && filteredEvents.length > 6 && (
          <View style={styles.allLoadedBox}>
            <Text style={styles.allLoadedTxt}>
              All {filteredEvents.length} events loaded
            </Text>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {renderQRModal()}
      {renderDeleteModal()}

      {/* Delete Success Toast Modal */}
      {showDeleteSuccess && (
        <View style={styles.deleteToastOverlay}>
          <View style={styles.deleteToastCard}>
            <View style={styles.deleteToastIcon}>
              <Trash2 size={20} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.deleteToastTitle}>Event Deleted</Text>
              <Text style={styles.deleteToastSub}>The event has been permanently removed.</Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = createAdminThemedStyles(StyleSheet.create({
  circularBackBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  orbitalWrap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitalTrack: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3.2,
  },
  orbitalSpinnerArc: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3.2,
    borderLeftColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  smallOrbitalSpinner: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2.2,
    borderLeftColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  loadingTxt: {
    fontSize: 13.5,
    marginTop: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 30,
  },

  // ── Hero Header (Consistent with AdminTabs like AdminEventList, AdminMembers) ──
  hero: {
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
    overflow: 'visible',
    position: 'relative',
    marginBottom: 2,
  },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center' },
  heroTitle: {
    color: '#0F172A',
    fontSize: 20,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  heroSub: { color: '#64748b',
    fontSize: 13,
  },
  newBtn: { 
    backgroundColor: '#C9A84C', 
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12, 
    paddingVertical: 6, 
    borderRadius: 10,
    shadowColor: '#C9A84C',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  newBtnTxt: {
    color: '#1a2d5a',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  heroRefreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Event Card Actions (Event QR, View Report, Delete) ──
  cardDeleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrReqBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  qrReqBadgeTxt: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#6D28D9',
  },
  churchAllowedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  churchAllowedBadgeTxt: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#047857',
  },
  eventCardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  cardQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardQrBtnTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1A2D5A',
  },
  cardReportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1A2D5A',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  cardReportBtnTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // ── Unified QR Modal Badges ──
  qrTypeBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 6,
  },
  qrTypeBadgeTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  qrTypeBadgeEvent: {
    backgroundColor: '#FAF5FF',
    borderColor: '#E9D5FF',
  },
  qrTypeBadgeTxtEvent: {
    color: '#7E22CE',
  },

  // ── Delete Confirmation Modal ──
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  deleteModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  deleteIconOuter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  deleteIconInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteModalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  deleteModalDesc: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 19,
  },
  deleteButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  deleteCancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  deleteCancelBtnTxt: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
  deleteConfirmBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#DC2626',
  },
  deleteConfirmBtnTxt: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  deleteToastOverlay: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    zIndex: 9999,
    alignItems: 'center',
  },
  deleteToastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 6,
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
  },
  deleteToastIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteToastTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  deleteToastSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },

  // ── Filters & Search ──
  filterPillScrollView: {
    marginBottom: 12,
  },
  filterPillScrollContent: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 16,
  },
  filterPillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  filterPillActive: {
    backgroundColor: '#000000',
    borderColor: '#000000',
  },
  filterPillTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  filterPillTxtActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  eventsListHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionHeading: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  eventsCountTxt: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },

  // ── Events List Cards ──
  eventsCardList: {
    gap: 12,
  },
  eventReportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    padding: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  eventReportCardToday: {
    borderColor: '#86EFAC',
    backgroundColor: '#FAFDF9',
  },
  eventCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusPillToday: {
    backgroundColor: '#DCFCE7',
  },
  statusPillUpcoming: {
    backgroundColor: '#EFF6FF',
  },
  statusPillPast: {
    backgroundColor: '#F1F5F9',
  },
  statusPillTxt: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  statusPillTxtToday: {
    color: '#15803D',
  },
  statusPillTxtUpcoming: {
    color: '#1D4ED8',
  },
  statusPillTxtPast: {
    color: '#64748B',
  },
  eventCardDate: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  eventCardTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 3,
  },
  eventCardTime: {
    fontSize: 12.5,
    color: '#64748B',
    marginBottom: 12,
  },
  eventMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 10,
  },
  miniMetric: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniMetricVal: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    marginRight: 4,
  },
  miniMetricLbl: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  viewReportAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  viewReportActionTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1A2D5A',
  },

  // ── 5 KPI Cards Grid ──
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
    marginBottom: 16,
  },
  kpiCard: {
    width: (width - 32 - 10) / 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    padding: 12,
  },
  kpiIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kpiNumber: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  kpiLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
    marginTop: 1,
  },
  kpiSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },

  // ── Donut Chart Card ──
  chartCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    padding: 18,
    marginBottom: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
  },
  chartCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  chartCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  chartContainer: {
    alignItems: 'center',
  },
  chartRingWrap: {
    width: 170,
    height: 170,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  chartCenterCallout: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartCenterNumber: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  chartCenterLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  chartLegendWrap: {
    width: '100%',
    gap: 8,
    borderTopWidth: 1,
    borderColor: '#F1F5F9',
    paddingTop: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  legendLabel: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  legendValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },

  // ── Roster & Absentee List ──
  rosterSectionHeader: {
    marginBottom: 10,
  },
  rosterFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  rosterFilterTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rosterFilterTabActive: {
    backgroundColor: '#1A2D5A',
    borderColor: '#1A2D5A',
  },
  rosterFilterTabActiveRed: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  rosterFilterTabActiveGreen: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  rosterFilterTabActivePurple: {
    backgroundColor: '#6D28D9',
    borderColor: '#6D28D9',
  },
  rosterFilterTabTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  rosterFilterTabTxtActive: {
    color: '#FFFFFF',
  },
  rosterFilterTabTxtActiveRed: {
    color: '#FFFFFF',
  },
  rosterFilterTabTxtActiveGreen: {
    color: '#FFFFFF',
  },
  rosterFilterTabTxtActivePurple: {
    color: '#FFFFFF',
  },
  memberListWrap: {
    gap: 10,
  },
  memberRowCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    padding: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
  },
  memberRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarAbsent: {
    backgroundColor: '#FEE2E2',
  },
  memberAvatarPresent: {
    backgroundColor: '#DCFCE7',
  },
  memberAvatarGuest: {
    backgroundColor: '#EDE9FE',
  },
  memberAvatarTxt: {
    fontSize: 14,
    fontWeight: '800',
  },
  memberAvatarTxtAbsent: {
    color: '#DC2626',
  },
  memberAvatarTxtPresent: {
    color: '#15803D',
  },
  memberAvatarTxtGuest: {
    color: '#6D28D9',
  },
  memberNameTxt: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  memberPhoneTxt: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  guestInviterTxt: {
    fontSize: 11,
    color: '#6D28D9',
    marginTop: 2,
    fontStyle: 'italic',
  },
  absentPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  absentPillTxt: {
    fontSize: 10,
    fontWeight: '700',
    color: '#DC2626',
  },
  presentPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  presentPillTxt: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  guestPill: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  guestPillTxt: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6D28D9',
  },

  // ── Actions Row & Follow-up Actions ──
  memberActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#F1F5F9',
  },
  markPresentBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  markPresentBtnTxt: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  markAbsentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  markAbsentBtnTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  heroRecurringPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  heroRecurringPillTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  independentDayNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  independentDayNoticeTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F766E',
    marginBottom: 2,
  },
  independentDayNoticeSub: {
    fontSize: 11.5,
    color: '#115E59',
    lineHeight: 16,
  },
  recurringOccurrenceBadge: {
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  recurringOccurrenceBadgeTxt: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F766E',
  },
  absentActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#F1F5F9',
  },
  whatsappBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DCFCE7',
    borderRadius: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  whatsappBtnTxt: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#15803D',
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  callBtnTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E3A8A',
  },

  // ── Empty State ──
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
  centerLoaderWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  smallLoadingTxt: {
    fontSize: 12,
    color: '#64748B',
  },

  // ── QR Modal Styles ──
  qrModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  qrModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  qrModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    width: '100%',
  },
  qrModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  qrModalSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  qrModalCloseBtn: {
    padding: 4,
  },
  qrWrapper: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  qrHintTxt: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 18,
    lineHeight: 18,
  },
  qrActionButtons: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  qrSaveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 12,
  },
  qrSaveBtnTxt: {
    color: '#1A2D5A',
    fontSize: 13,
    fontWeight: '700',
  },
  qrShareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1A2D5A',
    borderRadius: 12,
    paddingVertical: 12,
  },
  qrShareBtnTxt: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  showMoreBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#1A2D5A',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    marginBottom: 6,
    shadowColor: '#1A2D5A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  showMoreBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  showMoreBtnTxt: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1A2D5A',
  },
  showMoreCountSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 3,
    fontWeight: '500',
  },
  allLoadedBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    marginTop: 10,
  },
  allLoadedTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  showMoreFromAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0F9FF',
    borderWidth: 1.5,
    borderColor: '#0284C7',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 12,
    marginBottom: 6,
  },
  showMoreFromAllBtnTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0284C7',
  },
}));
