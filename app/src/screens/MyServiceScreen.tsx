import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Dimensions,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Music,
  BookOpen,
  ChevronRight,
  ShieldCheck,
  CalendarX,
  Plus,
  Trash2,
  Radio,
  X,
  Volume2,
  Mic,
  Smile,
  Sparkles,
  Layers,
  Users,
  User,
  Heart,
  Gift,
  ListChecks,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useChurch } from '../context/ChurchContext';
import { useAdminTheme } from '../utils/adminThemeHelper';
import ServiceRosterService from '../services/ServiceRosterService';
import { getInstantMemory, loadWithInstantCache, makeScopedCacheKey } from '../utils/instantCache';
import { tryAcquireInFlightFetch, releaseInFlightFetch } from '../utils/tabLoadingHelper';
import {
  MemberServiceDuty,
  SetlistItem,
  ServiceRehearsal,
  MemberAvailabilityRecord,
  ServicePlan,
  RunSheetItem,
  ActivityCategoryDef,
} from '../types/serviceRoster';
import { formatDateMonthYear, formatTimeTo12Hour } from '../utils/DateUtils';

const { width } = Dimensions.get('window');

const DECLINE_REASONS = [
  'Out of town / Traveling',
  'Work / Business commitment',
  'Family engagement / Function',
  'Health / Not feeling well',
  'Academic exams / Studies',
  'Other personal reason',
];

const CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
  preparation: { bg: '#F3F4F6', text: '#4B5563' },
  starting_prayer: { bg: '#FEF3C7', text: '#92400E' },
  opening_song: { bg: '#EDE9FE', text: '#5B21B6' },
  worship_songs: { bg: '#FDF2F8', text: '#9D174D' },
  music: { bg: '#E0E7FF', text: '#3730A3' },
  bible_reading: { bg: '#E0F2FE', text: '#0369A1' },
  offering: { bg: '#ECFDF5', text: '#065F46' },
  announcements: { bg: '#FFFBEB', text: '#B45309' },
  sermon: { bg: '#FEF3C7', text: '#92400E' },
  communion: { bg: '#FCE7F3', text: '#831843' },
  special_performance: { bg: '#F5F3FF', text: '#6D28D9' },
  closing_prayer: { bg: '#FEF2F2', text: '#991B1B' },
  benediction: { bg: '#F0FDF4', text: '#166534' },
  break: { bg: '#F3F4F6', text: '#6B7280' },
  other: { bg: '#F1F5F9', text: '#334155' }
};

const getCategoryStyle = (
  category: string,
  isDark: boolean,
  customCategories: ActivityCategoryDef[] = []
) => {
  const custom = customCategories.find(
    c => c.id === category || c.label.toLowerCase() === category.toLowerCase()
  );
  if (custom) {
    if (!isDark) return { bg: custom.bg, text: custom.text };
    return {
      bg: custom.text.startsWith('#') && custom.text.length === 7 ? `${custom.text}40` : 'rgba(255,255,255,0.10)',
      text: custom.bg.startsWith('#') ? custom.bg : '#E2E8F0',
    };
  }
  const base = CATEGORY_COLORS[category] || CATEGORY_COLORS['other'];
  if (!isDark) return base;
  const darkMap: Record<string, { bg: string; text: string }> = {
    preparation: { bg: 'rgba(107, 114, 128, 0.25)', text: '#E5E7EB' },
    starting_prayer: { bg: 'rgba(217, 119, 6, 0.25)', text: '#FDE68A' },
    opening_song: { bg: 'rgba(124, 58, 237, 0.25)', text: '#DDD6FE' },
    worship_songs: { bg: 'rgba(236, 72, 153, 0.25)', text: '#FBCFE8' },
    music: { bg: 'rgba(99, 102, 241, 0.25)', text: '#C7D2FE' },
    bible_reading: { bg: 'rgba(14, 165, 233, 0.25)', text: '#BAE6FD' },
    offering: { bg: 'rgba(16, 185, 129, 0.25)', text: '#A7F3D0' },
    announcements: { bg: 'rgba(245, 158, 11, 0.25)', text: '#FDE68A' },
    sermon: { bg: 'rgba(234, 88, 12, 0.25)', text: '#FED7AA' },
    communion: { bg: 'rgba(219, 39, 119, 0.25)', text: '#FBCFE8' },
    closing_prayer: { bg: 'rgba(239, 68, 68, 0.25)', text: '#FECACA' },
    benediction: { bg: 'rgba(16, 185, 129, 0.25)', text: '#A7F3D0' },
  };
  return darkMap[category] || { bg: 'rgba(255,255,255,0.08)', text: '#E2E8F0' };
};

const resolveActivityAssignment = (
  item: RunSheetItem,
  plan: ServicePlan,
  memberId?: string,
  memberName?: string
) => {
  const pLower = (item.program || '').toLowerCase();
  const cat = item.category;

  const isWorship = cat === 'worship_songs' ||
    cat === 'music' ||
    cat === 'opening_song' ||
    cat === 'special_performance' ||
    pLower.includes('worship') ||
    pLower.includes('praise') ||
    pLower.includes('setlist');

  const isSermon = cat === 'sermon' || pLower.includes('sermon') || pLower.includes('message');
  const isPrep = cat === 'preparation' || pLower.includes('sound check') || pLower.includes('preparation');

  // Multi-musician roster for worship activities
  if (isWorship) {
    const bandRoster = [
      { role: 'Worship Leader', name: plan.assignments?.['role_worship_leader'] || plan.assignments?.['worship_leader'] || '', emoji: '🎤', key: 'role_worship_leader' },
      { role: 'Keyboard / Piano', name: plan.assignments?.['role_keyboard'] || plan.assignments?.['keyboard'] || '', emoji: '🎹', key: 'role_keyboard' },
      { role: 'Drums', name: plan.assignments?.['role_drums'] || plan.assignments?.['drums'] || '', emoji: '🥁', key: 'role_drums' },
      { role: 'Bass Guitar', name: plan.assignments?.['role_bass'] || plan.assignments?.['bass'] || '', emoji: '🎸', key: 'role_bass' },
      { role: 'Acoustic Guitar', name: plan.assignments?.['role_acoustic'] || plan.assignments?.['acoustic'] || '', emoji: '🎸', key: 'role_acoustic' },
      { role: 'Electric Guitar', name: plan.assignments?.['role_electric'] || plan.assignments?.['electric'] || '', emoji: '⚡', key: 'role_electric' },
      { role: 'Sound / Audio', name: plan.assignments?.['role_sound'] || plan.assignments?.['sound'] || '', emoji: '🎧', key: 'role_sound' },
    ];

    const activeBand = bandRoster.filter(b => b.name && b.name.trim().length > 0).map(b => {
      const isYou = (plan.assignmentMemberIds?.[b.key] === memberId) ||
        (memberName && b.name && memberName.toLowerCase().trim() === b.name.toLowerCase().trim());
      return { ...b, isYou: Boolean(isYou) };
    });

    const isMyServing = activeBand.some(b => b.isYou) ||
      (item.responsibleMemberId && item.responsibleMemberId === memberId) ||
      (memberName && item.responsiblePerson && memberName.toLowerCase().trim() === item.responsiblePerson.toLowerCase().trim());

    return {
      roleTitle: 'Worship Team & Musicians',
      assignedName: activeBand.length > 0 ? `${activeBand.length} Musicians Assigned` : 'Not Assigned',
      isAssigned: activeBand.length > 0,
      isMyServing: Boolean(isMyServing),
      myRoleName: activeBand.find(b => b.isYou)?.role || 'Worship Musician',
      bandMusicians: activeBand,
      prepTeamSlots: [] as Array<{ role: string; name: string; emoji: string; key: string; isYou: boolean; isAssigned: boolean }>,
    };
  }

  // Sermon / Preaching
  if (isSermon) {
    const preacher = (plan.preacher && plan.preacher.trim() && plan.preacher.trim().toLowerCase() !== 'bro. y. rajesh')
      ? plan.preacher.trim()
      : (plan.assignments?.['duty_preacher'] || plan.assignments?.['role_preacher'] || null);

    const assigned = preacher || (item.responsibleMemberId ? item.responsiblePerson : null);
    const isAssigned = Boolean(assigned && assigned.trim().length > 0);
    const assignedName = isAssigned ? assigned!.trim() : 'Not Assigned';
    const isMyServing = Boolean(
      (memberName && assigned && memberName.toLowerCase().trim() === assigned.toLowerCase().trim()) ||
      (item.responsibleMemberId && item.responsibleMemberId === memberId)
    );

    return {
      roleTitle: 'Preacher / Speaker',
      assignedName,
      isAssigned,
      isMyServing,
      myRoleName: 'Preacher / Speaker',
      bandMusicians: [],
      prepTeamSlots: [] as Array<{ role: string; name: string; emoji: string; key: string; isYou: boolean; isAssigned: boolean }>,
    };
  }

  // Preparation & Sound Check
  if (isPrep) {
    const prepPlaceholders = [
      'sound & media team',
      'sound team',
      'media team',
      'unassigned',
    ];
    const soundName = (plan.assignments?.['role_sound'] || plan.assignments?.['sound'] || '').trim();
    const soundId = plan.assignmentMemberIds?.['role_sound'] || plan.assignmentMemberIds?.['sound'];
    const mediaName = (plan.assignments?.['role_media'] || plan.assignments?.['media'] || '').trim();
    const mediaId = plan.assignmentMemberIds?.['role_media'] || plan.assignmentMemberIds?.['media'];

    const directActName = (
      plan.assignments?.[item.id] ||
      plan.assignments?.[item.id.replace('act_', '')] ||
      plan.assignments?.[`act_${item.id}`] ||
      ''
    ).trim();
    const directActId =
      plan.assignmentMemberIds?.[item.id] ||
      plan.assignmentMemberIds?.[item.id.replace('act_', '')] ||
      plan.assignmentMemberIds?.[`act_${item.id}`] ||
      item.responsibleMemberId;
    const itemPersonClean = (item.responsiblePerson || '').trim();
    const fallbackLead =
      item.responsibleMemberId ||
        (itemPersonClean && !prepPlaceholders.includes(itemPersonClean.toLowerCase()))
        ? itemPersonClean
        : '';
    const leadName = directActName || fallbackLead;

    const isPersonYou = (id?: string, name?: string) =>
      Boolean(
        (id && memberId && id === memberId) ||
        (name && memberName && name.toLowerCase().trim() === memberName.toLowerCase().trim())
      );

    const prepTeamSlots = [
      {
        role: 'Sound Check',
        name: soundName || 'Not Assigned',
        emoji: '🎧',
        key: 'role_sound',
        isAssigned: Boolean(soundName),
        isYou: isPersonYou(soundId, soundName),
      },
      {
        role: 'Media / Slides',
        name: mediaName || 'Not Assigned',
        emoji: '📽️',
        key: 'role_media',
        isAssigned: Boolean(mediaName),
        isYou: isPersonYou(mediaId, mediaName),
      },
    ];

    if (
      leadName &&
      leadName.toLowerCase() !== soundName.toLowerCase() &&
      leadName.toLowerCase() !== mediaName.toLowerCase()
    ) {
      prepTeamSlots.unshift({
        role: 'Prep Lead',
        name: leadName,
        emoji: '🎛️',
        key: item.id || 'prep_lead',
        isAssigned: true,
        isYou: isPersonYou(directActId, leadName),
      });
    }

    const uniqueAssignedNames: string[] = [];
    for (const candidate of [leadName, soundName, mediaName]) {
      if (candidate && !uniqueAssignedNames.some(n => n.toLowerCase() === candidate.toLowerCase())) {
        uniqueAssignedNames.push(candidate);
      }
    }

    const isAssigned = uniqueAssignedNames.length > 0;
    const mySlots = prepTeamSlots.filter(s => s.isYou);
    const isMyServing = mySlots.length > 0;
    const myRoleName = mySlots.length > 0
      ? mySlots.map(s => s.role).join(' & ')
      : 'Sound & Preparation Team';

    return {
      roleTitle: 'Sound & Media Team',
      assignedName: isAssigned ? uniqueAssignedNames.join(', ') : 'Not Assigned',
      isAssigned,
      isMyServing,
      myRoleName,
      bandMusicians: [],
      prepTeamSlots,
    };
  }

  // General Activities (Prayer, Scripture Reading, Announcements, Offering, Communion, Benediction, etc.)
  const roleTitle = item.program;
  const placeholderPatterns = [
    'elder / associate pastor',
    'elder',
    'service host',
    'assigned reader',
    'reader',
    'offering team',
    'church secretary',
    'pastor / speaker',
    'pastor',
    'lead pastor',
    'unassigned',
  ];

  // Check plan.assignments by item.id
  const directAssignment = plan.assignments?.[item.id] ||
    plan.assignments?.[item.id.replace('act_', '')] ||
    plan.assignments?.[`act_${item.id}`];

  let resolvedPerson: string | null = null;
  if (directAssignment && directAssignment.trim()) {
    resolvedPerson = directAssignment.trim();
  } else if (item.responsibleMemberId && item.responsiblePerson && item.responsiblePerson.trim()) {
    resolvedPerson = item.responsiblePerson.trim();
  } else if (item.responsiblePerson && item.responsiblePerson.trim() && !placeholderPatterns.includes(item.responsiblePerson.toLowerCase().trim())) {
    resolvedPerson = item.responsiblePerson.trim();
  }

  const isAssigned = Boolean(resolvedPerson && resolvedPerson.length > 0);
  const assignedName = isAssigned ? resolvedPerson! : 'Not Assigned';
  const isMyServing = Boolean(
    (item.responsibleMemberId && item.responsibleMemberId === memberId) ||
    (memberName && resolvedPerson && memberName.toLowerCase().trim() === resolvedPerson.toLowerCase().trim())
  );

  return {
    roleTitle,
    assignedName,
    isAssigned,
    isMyServing,
    myRoleName: roleTitle,
    bandMusicians: [],
    prepTeamSlots: [] as Array<{ role: string; name: string; emoji: string; key: string; isYou: boolean; isAssigned: boolean }>,
  };
};

const PrayingHandsIcon = ({ size = 30, color = '#7C5C48' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {/* Left palm pressed to center */}
    <Path
      d="M16 4.5 C14.5 4.8 13.6 6.2 13.1 8.4 L11.4 15.8 C11.1 17.0 10.4 18.0 9.4 18.9 L12.4 21.9 C13.5 20.8 14.8 19.6 16 19.2"
      stroke={color}
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Right palm pressed to center */}
    <Path
      d="M16 4.5 C17.5 4.8 18.4 6.2 18.9 8.4 L20.6 15.8 C20.9 17.0 21.6 18.0 22.6 18.9 L19.6 21.9 C18.5 20.8 17.2 19.6 16 19.2"
      stroke={color}
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Center seam line between pressed palms */}
    <Path
      d="M16 4.5 L16 19.2"
      stroke={color}
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Left angled sleeve cuff */}
    <Path
      d="M9.4 18.9 L5.8 21.3 C5.3 21.6 5.2 22.3 5.6 22.8 L7.5 25.1 C7.9 25.6 8.6 25.7 9.1 25.3 L12.4 21.9"
      stroke={color}
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Right angled sleeve cuff */}
    <Path
      d="M22.6 18.9 L26.2 21.3 C26.7 21.6 26.8 22.3 26.4 22.8 L24.5 25.1 C24.1 25.6 23.4 25.7 22.9 25.3 L19.6 21.9"
      stroke={color}
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const renderRunSheetCategoryIcon = (category: string, program: string, color: string) => {
  const key = `${category || ''} ${program || ''}`.toLowerCase();
  if (key.includes('prayer') || key.includes('intercession') || key.includes('benediction') || key.includes('blessing')) {
    return <PrayingHandsIcon size={30} color={color} />;
  }
  if (key.includes('worship') || key.includes('song') || key.includes('music') || key.includes('praise') || key.includes('choir') || key.includes('devotional')) {
    return <Music size={24} color={color} strokeWidth={1.7} />;
  }
  if (key.includes('sermon') || key.includes('word') || key.includes('message') || key.includes('bible') || key.includes('scripture') || key.includes('preach')) {
    return <BookOpen size={24} color={color} strokeWidth={1.7} />;
  }
  if (key.includes('offering') || key.includes('tithe') || key.includes('give') || key.includes('communion') || key.includes('gift')) {
    return <Gift size={24} color={color} strokeWidth={1.7} />;
  }
  if (key.includes('prep') || key.includes('sound') || key.includes('audio') || key.includes('check')) {
    return <Volume2 size={24} color={color} strokeWidth={1.7} />;
  }
  if (key.includes('testimony') || key.includes('fellowship') || key.includes('welcome') || key.includes('greet')) {
    return <Heart size={24} color={color} strokeWidth={1.7} />;
  }
  if (key.includes('announcement') || key.includes('notice') || key.includes('host') || key.includes('mc')) {
    return <Mic size={24} color={color} strokeWidth={1.7} />;
  }
  return <Calendar size={24} color={color} strokeWidth={1.7} />;
};

const RUN_SHEET_PALETTES = [
  {
    accentLight: '#7C5C48', // 1. Warm Bronze
    accentDark: '#D4B59E',
    tintLight: ['rgba(124, 92, 72, 0.11)', 'rgba(124, 92, 72, 0.04)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(212, 181, 158, 0.14)', 'rgba(212, 181, 158, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#4338CA', // 2. Royal Indigo
    accentDark: '#A5B4FC',
    tintLight: ['rgba(67, 56, 202, 0.11)', 'rgba(67, 56, 202, 0.04)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(165, 180, 252, 0.15)', 'rgba(165, 180, 252, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#BE123C', // 3. Crimson Rose
    accentDark: '#FDA4AF',
    tintLight: ['rgba(190, 18, 60, 0.10)', 'rgba(190, 18, 60, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(253, 164, 175, 0.14)', 'rgba(253, 164, 175, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#D97706', // 4. Warm Amber Gold
    accentDark: '#FDE68A',
    tintLight: ['rgba(217, 119, 6, 0.11)', 'rgba(217, 119, 6, 0.04)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(253, 230, 138, 0.14)', 'rgba(253, 230, 138, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#0F766E', // 5. Deep Ocean Teal
    accentDark: '#5EEAD4',
    tintLight: ['rgba(15, 118, 110, 0.10)', 'rgba(15, 118, 110, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(94, 234, 212, 0.14)', 'rgba(94, 234, 212, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#A21CAF', // 6. Magenta Orchid
    accentDark: '#F0ABFC',
    tintLight: ['rgba(162, 28, 175, 0.10)', 'rgba(162, 28, 175, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(240, 171, 252, 0.14)', 'rgba(240, 171, 252, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#C2410C', // 7. Terracotta Rust
    accentDark: '#FDBA74',
    tintLight: ['rgba(194, 65, 12, 0.10)', 'rgba(194, 65, 12, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(253, 186, 116, 0.14)', 'rgba(253, 186, 116, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#0284C7', // 8. Cerulean Sky
    accentDark: '#7DD3FC',
    tintLight: ['rgba(2, 132, 199, 0.10)', 'rgba(2, 132, 199, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(125, 211, 252, 0.14)', 'rgba(125, 211, 252, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#6D28D9', // 9. Deep Plum Violet
    accentDark: '#C4B5FD',
    tintLight: ['rgba(109, 40, 217, 0.10)', 'rgba(109, 40, 217, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(196, 181, 253, 0.14)', 'rgba(196, 181, 253, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#334155', // 10. Charcoal Slate
    accentDark: '#CBD5E1',
    tintLight: ['rgba(51, 65, 85, 0.10)', 'rgba(51, 65, 85, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(203, 213, 225, 0.14)', 'rgba(203, 213, 225, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#4D7C0F', // 11. Olive Moss
    accentDark: '#BEF264',
    tintLight: ['rgba(77, 124, 15, 0.10)', 'rgba(77, 124, 15, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(190, 242, 100, 0.14)', 'rgba(190, 242, 100, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
  {
    accentLight: '#881337', // 12. Deep Wine Aubergine
    accentDark: '#F472B6',
    tintLight: ['rgba(136, 19, 55, 0.10)', 'rgba(136, 19, 55, 0.03)', 'rgba(255, 255, 255, 0)'] as const,
    tintDark: ['rgba(244, 114, 182, 0.14)', 'rgba(244, 114, 182, 0.05)', 'rgba(24, 24, 30, 0)'] as const,
  },
];

const getRunSheetCardPalette = (idx: number, isDark: boolean) => {
  const p = RUN_SHEET_PALETTES[idx % RUN_SHEET_PALETTES.length];
  return {
    accent: isDark ? p.accentDark : p.accentLight,
    gradient: isDark ? p.tintDark : p.tintLight,
  };
};

const BlinkingStatusDot = ({ color = '#10B981', size = 8 }: { color?: string; size?: number }) => {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.2,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: pulse,
      }}
    />
  );
};

export default function MyServiceScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { member } = useAuth();
  const { activeChurch } = useChurch();
  const { isDark, screenBg, cardSurface, primaryText, secondaryText, borderColor } =
    useAdminTheme();

  const publishBtnBg = isDark ? '#10B981' : '#2E6B4F';
  const primaryBtnBg = isDark ? '#FFFFFF' : '#000000';
  const primaryBtnText = isDark ? '#000000' : '#FFFFFF';

  const churchId = route?.params?.churchId || activeChurch?.id || 'rhema';
  const memberId = member?.id || '';
  const serviceCacheKey = useMemo(
    () => makeScopedCacheKey('my_service_v1', churchId, memberId),
    [churchId, memberId]
  );
  const initialServiceCache = getInstantMemory<{
    duties: MemberServiceDuty[];
    publishedPlans: ServicePlan[];
    blockouts: Array<{ date: string; reason?: string }>;
    customCategories: ActivityCategoryDef[];
  }>(serviceCacheKey);

  // Tab: 'roster' (Full Service Roster) | 'responsibilities' (Upcoming & Pending Personal Responsibilities)
  const [activeTab, setActiveTab] = useState<'roster' | 'responsibilities'>(
    (route?.params?.initialTab as any) || 'roster'
  );

  const [duties, setDuties] = useState<MemberServiceDuty[]>(() => initialServiceCache?.duties || []);
  const [publishedPlans, setPublishedPlans] = useState<ServicePlan[]>(() => initialServiceCache?.publishedPlans || []);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(() => {
    if (route?.params?.serviceId) return route.params.serviceId;
    return initialServiceCache?.publishedPlans?.[0]?.id || '';
  });
  const [loading, setLoading] = useState<boolean>(() => !initialServiceCache);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [customCategories, setCustomCategories] = useState<ActivityCategoryDef[]>(() => initialServiceCache?.customCategories || []);

  // Decline Modal state
  const [selectedDutyForDecline, setSelectedDutyForDecline] = useState<MemberServiceDuty | null>(
    null
  );
  const [declineReason, setDeclineReason] = useState<string>(DECLINE_REASONS[0]);
  const [customDeclineReason, setCustomDeclineReason] = useState<string>('');
  const [submittingResponse, setSubmittingResponse] = useState<boolean>(false);

  // Lyrics Sheet Modal state
  const [showLyricsModal, setShowLyricsModal] = useState<boolean>(false);
  const [selectedSongForLyrics, setSelectedSongForLyrics] = useState<SetlistItem | null>(null);

  // Availability state
  const [blockouts, setBlockouts] = useState<Array<{ date: string; reason?: string }>>(() => initialServiceCache?.blockouts || []);
  const [showAddBlockoutModal, setShowAddBlockoutModal] = useState<boolean>(false);
  const [newBlockoutDate, setNewBlockoutDate] = useState<string>('');
  const [newBlockoutReason, setNewBlockoutReason] = useState<string>('Traveling / Family commitment');
  const [savingBlockout, setSavingBlockout] = useState<boolean>(false);
  const lastListenerPlansFetchRef = useRef<number>(0);
  const inFlightMapRef = useRef<Map<string, number>>(new Map());

  const applyServicePayload = useCallback((payload: {
    duties: MemberServiceDuty[];
    publishedPlans: ServicePlan[];
    blockouts: Array<{ date: string; reason?: string }>;
    customCategories: ActivityCategoryDef[];
  }) => {
    setDuties(payload.duties || []);
    if (route?.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    } else if ((payload.duties || []).length === 0) {
      setActiveTab('roster');
    }

    const published = payload.publishedPlans || [];
    setPublishedPlans(published);
    if (published.length > 0) {
      const paramId = route?.params?.serviceId;
      const paramValid = paramId && published.some(p => p.id === paramId);
      setSelectedPlanId(prev =>
        prev && published.some(p => p.id === prev)
          ? prev
          : paramValid
            ? paramId
            : published[0].id
      );
    } else {
      setSelectedPlanId('');
    }
    setBlockouts(payload.blockouts || []);
    setCustomCategories(payload.customCategories || []);
    setLoading(false);
  }, [route?.params?.initialTab, route?.params?.serviceId]);

  const fetchDuties = useCallback(async (forceRefresh = false) => {
    if (!churchId || !memberId) {
      setLoading(false);
      return;
    }
    const fetchKey = `service_${serviceCacheKey}`;
    if (!forceRefresh && !tryAcquireInFlightFetch(inFlightMapRef.current, fetchKey)) {
      return;
    }
    try {
      const memHit = getInstantMemory<{
        duties: MemberServiceDuty[];
        publishedPlans: ServicePlan[];
        blockouts: Array<{ date: string; reason?: string }>;
        customCategories: ActivityCategoryDef[];
      }>(serviceCacheKey);
      if (memHit) {
        applyServicePayload(memHit);
      }

      await loadWithInstantCache({
        key: serviceCacheKey,
        screenName: 'MyService',
        freshSkipMs: 90 * 1000,
        forceRefresh,
        fetcher: async () => {
          const [list, allPlans, avail, customCats] = await Promise.all([
            ServiceRosterService.getMemberUpcomingDuties(churchId, memberId, member?.name),
            ServiceRosterService.getServicePlans(churchId, { limitCount: 40 }),
            ServiceRosterService.getMemberAvailability(churchId, memberId),
            ServiceRosterService.getCustomActivityCategories(churchId),
          ]);
          const published = (allPlans || [])
            .filter(p => !ServiceRosterService.isServicePlanCompletedOrPast(p))
            .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          const nextBlockouts =
            avail?.blockouts ||
            (avail?.unavailableDates || []).map((d: string) => ({ date: d, reason: 'Unavailable' }));
          lastListenerPlansFetchRef.current = Date.now();
          return {
            duties: list,
            publishedPlans: published,
            blockouts: nextBlockouts,
            customCategories: customCats || [],
          };
        },
        onCached: (cached) => {
          applyServicePayload(cached);
        },
        onFresh: (fresh) => {
          applyServicePayload(fresh);
        },
      });
    } catch (err) {
      console.error('[MyServiceScreen] fetchDuties error:', err);
    } finally {
      releaseInFlightFetch(inFlightMapRef.current, fetchKey);
      setLoading(false);
      setRefreshing(false);
    }
  }, [churchId, memberId, member?.name, serviceCacheKey, applyServicePayload]);

  useEffect(() => {
    fetchDuties(false);

    // Listen to real-time updates (debounced secondary plans fetch so initial snapshot doesn't duplicate fetchDuties)
    const unsubscribe = ServiceRosterService.listenMemberUpcomingDuties(
      churchId,
      memberId,
      async (updatedList) => {
        setDuties(updatedList);
        if (Date.now() - lastListenerPlansFetchRef.current < 15000) return;
        lastListenerPlansFetchRef.current = Date.now();
        try {
          const allPlans = await ServiceRosterService.getServicePlans(churchId, { limitCount: 40 });
          const published = (allPlans || [])
            .filter(p => !ServiceRosterService.isServicePlanCompletedOrPast(p))
            .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          setPublishedPlans(published);
        } catch (_) { }
      }
    );

    return () => unsubscribe();
  }, [churchId, memberId, fetchDuties]);

  useEffect(() => {
    if (route?.params?.serviceId) {
      setSelectedPlanId(route.params.serviceId);
    }
    if (route?.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    }
  }, [route?.params?.serviceId, route?.params?.initialTab]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchDuties(true);
  };

  // ── 1-Tap Accept Responsibility ──
  const handleAcceptDuty = async (duty: MemberServiceDuty) => {
    Alert.alert(
      'Accept Responsibility',
      `Confirm your responsibility as "${duty.roleTitle}" for "${duty.serviceTitle}" on ${formatDateMonthYear(duty.date)}? First to accept gets booked.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Accept Responsibility',
          style: 'default',
          onPress: async () => {
            try {
              setSubmittingResponse(true);
              await ServiceRosterService.respondToAssignment(
                churchId,
                duty.serviceId,
                duty.roleId,
                memberId,
                'accept',
                undefined,
                member?.name
              );
              Alert.alert(
                'Responsibility Booked! 🎉',
                `Thank you for your service! Your role as "${duty.roleTitle}" is confirmed and booked. Reporting call time is ${duty.callTime}.`
              );
              fetchDuties();
            } catch (err: any) {
              const msg = err.message || 'Failed to accept responsibility.';
              if (msg.includes('already been booked')) {
                Alert.alert('Slot Already Booked', msg);
              } else {
                Alert.alert('Error', msg);
              }
            } finally {
              setSubmittingResponse(false);
            }
          },
        },
      ]
    );
  };

  // ── Decline Responsibility with Reason Modal ──
  const handleConfirmDecline = async () => {
    if (!selectedDutyForDecline) return;
    const finalReason =
      declineReason === 'Other personal reason' && customDeclineReason.trim()
        ? customDeclineReason.trim()
        : declineReason;

    try {
      setSubmittingResponse(true);
      await ServiceRosterService.respondToAssignment(
        churchId,
        selectedDutyForDecline.serviceId,
        selectedDutyForDecline.roleId,
        memberId,
        'decline',
        finalReason,
        member?.name
      );

      setSelectedDutyForDecline(null);
      Alert.alert(
        'Response Recorded',
        'Thank you for informing us. The slot is available for other eligible volunteers.'
      );
      fetchDuties();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to record response.');
    } finally {
      setSubmittingResponse(false);
    }
  };

  // ── Delete / Cancel Responsibility Assignment ──
  const handleDeleteOrCancelDuty = (duty: MemberServiceDuty) => {
    Alert.alert(
      'Cancel Responsibility',
      `Are you sure you want to cancel your responsibility for "${duty.roleTitle}" on ${formatDateMonthYear(duty.date)}? This will make the slot available for other eligible members.`,
      [
        { text: 'Keep Responsibility', style: 'cancel' },
        {
          text: 'Cancel Responsibility',
          style: 'destructive',
          onPress: async () => {
            try {
              setSubmittingResponse(true);
              await ServiceRosterService.cancelOrDeleteDutyAssignment(
                churchId,
                duty.serviceId,
                duty.roleId,
                memberId,
                member?.name,
                'Canceled by member'
              );
              // Optimistically remove from local state
              setDuties(prev => prev.filter(d => d.id !== duty.id && !(d.serviceId === duty.serviceId && d.roleId === duty.roleId)));
              Alert.alert('Responsibility Cancelled', 'Your responsibility has been removed and reopened for other members.');
              fetchDuties();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to cancel responsibility.');
            } finally {
              setSubmittingResponse(false);
            }
          }
        }
      ]
    );
  };

  // ── Blockout Dates Handlers ──
  const handleSaveBlockout = async () => {
    if (!newBlockoutDate.trim()) {
      Alert.alert('Required', 'Please enter unavailable date (YYYY-MM-DD).');
      return;
    }
    try {
      setSavingBlockout(true);
      const memberName = member?.name || 'Church Volunteer';
      await ServiceRosterService.addMemberBlockoutDate(
        churchId,
        memberId,
        memberName,
        newBlockoutDate.trim(),
        newBlockoutReason.trim()
      );
      setShowAddBlockoutModal(false);
      setNewBlockoutDate('');
      fetchDuties();
      Alert.alert('Blockout Added', 'Admins will see that you are unavailable on this date.');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to add blockout date.');
    } finally {
      setSavingBlockout(false);
    }
  };

  const handleRemoveBlockout = async (date: string) => {
    Alert.alert('Remove Blockout', `Mark yourself as available again on ${date}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await ServiceRosterService.removeMemberBlockoutDate(churchId, memberId, date);
            fetchDuties();
          } catch (err: any) {
            Alert.alert('Error', err.message || 'Failed to remove blockout.');
          }
        },
      },
    ]);
  };

  // Group duties
  const pendingInvitations = duties.filter((d) => d.status === 'pending');
  const confirmedDuties = duties.filter(
    (d) => d.status === 'confirmed' || d.status === 'accepted'
  );

  const selectedPlan = publishedPlans.find(p => p.id === selectedPlanId) || publishedPlans[0] || null;

  // Aggregate all songs from upcoming confirmed duties or selected plan for setlist practice
  const practiceSongs: Array<{ song: SetlistItem; serviceTitle: string; serviceDate: string }> = [];
  if (confirmedDuties.length > 0) {
    confirmedDuties.forEach((d) => {
      (d.setlist || []).forEach((s) => {
        practiceSongs.push({
          song: s,
          serviceTitle: d.serviceTitle,
          serviceDate: d.date,
        });
      });
    });
  } else if (selectedPlan?.setlist) {
    (selectedPlan.setlist || []).forEach((s) => {
      practiceSongs.push({
        song: s,
        serviceTitle: selectedPlan.serviceTitle,
        serviceDate: selectedPlan.date,
      });
    });
  }

  return (
    <View style={[styles.root, { backgroundColor: screenBg, paddingTop: insets.top }]}>
      {/* ── HEADER BAR ── */}
      <View style={[styles.header, { borderBottomColor: isDark ? '#2E2E2E' : '#CBD5E1' }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.8}
        >
          <ArrowLeft size={20} color={primaryText} strokeWidth={2.4} />
        </TouchableOpacity>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
          <Text style={[styles.headerTitle, { color: primaryText }]} numberOfLines={1}>
            Service Roster
          </Text>
        </View>

        {pendingInvitations.length > 0 ? (
          <View style={styles.pendingBadgeHeader}>
            <Text style={styles.pendingBadgeHeaderTxt}>
              {pendingInvitations.length} Pending
            </Text>
          </View>
        ) : (
          <View style={{ width: 40, height: 40 }} />
        )}
      </View>

      {/* ── GLASSMORPHISM CIRCLE-BADGE TABS: SERVICE ROSTER vs MY RESPONSIBILITIES ── */}
      {duties.length > 0 && (
        <View style={{ paddingHorizontal: 16, marginTop: 8, marginBottom: 10 }}>
          <View
            style={[
              styles.segmentGlassOuter,
              {
                borderColor: isDark ? 'rgba(255, 255, 255, 0.26)' : '#CBD5E1',
                shadowColor: isDark ? '#000000' : '#64748B',
              },
            ]}
          >
            <BlurView
              intensity={isDark ? 38 : 55}
              tint={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={
                isDark
                  ? ['rgba(255, 255, 255, 0.11)', 'rgba(255, 255, 255, 0.04)']
                  : ['rgba(255, 255, 255, 0.72)', 'rgba(226, 232, 240, 0.45)']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.segmentContainer}
            >
              {/* Service Roster Pill Tab */}
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  activeTab === 'roster' && [
                    styles.segmentBtnActive,
                    {
                      backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.18)'
                        : '#000000',
                      borderColor: isDark
                        ? 'rgba(255, 255, 255, 0.30)'
                        : 'rgba(0, 0, 0, 0.9)',
                    },
                  ],
                ]}
                onPress={() => setActiveTab('roster')}
                activeOpacity={0.82}
              >
                <Text
                  style={[
                    styles.segmentBtnTxt,
                    { color: isDark ? '#94A3B8' : '#475569' },
                    activeTab === 'roster' && {
                      color: '#FFFFFF',
                      fontWeight: '800',
                    },
                  ]}
                  numberOfLines={1}
                >
                  Service Roster
                </Text>
              </TouchableOpacity>

              {/* My Responsibilities Pill Tab */}
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  activeTab === 'responsibilities' && [
                    styles.segmentBtnActive,
                    {
                      backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.18)'
                        : '#000000',
                      borderColor: isDark
                        ? 'rgba(255, 255, 255, 0.30)'
                        : 'rgba(0, 0, 0, 0.9)',
                    },
                  ],
                ]}
                onPress={() => setActiveTab('responsibilities')}
                activeOpacity={0.82}
              >
                <Text
                  style={[
                    styles.segmentBtnTxt,
                    { color: isDark ? '#94A3B8' : '#475569' },
                    activeTab === 'responsibilities' && {
                      color: '#FFFFFF',
                      fontWeight: '800',
                    },
                  ]}
                  numberOfLines={1}
                >
                  My Responsibilities
                </Text>
                <View
                  style={[
                    styles.segmentBadge,
                    {
                      backgroundColor:
                        activeTab === 'responsibilities'
                          ? 'rgba(255, 255, 255, 0.22)'
                          : isDark
                            ? 'rgba(255, 255, 255, 0.10)'
                            : 'rgba(15, 23, 42, 0.08)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentBadgeTxt,
                      {
                        color:
                          activeTab === 'responsibilities'
                            ? '#FFFFFF'
                            : isDark
                              ? '#CBD5E1'
                              : '#475569',
                      },
                    ]}
                  >
                    {duties.length}
                  </Text>
                </View>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={[styles.loadingTxt, { color: secondaryText }]}>
            Loading your ministry duties...
          </Text>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#2563EB']} />}
          showsVerticalScrollIndicator={false}
        >
          {/* =========================================================================
              TAB 0: FULL CHURCH SERVICE ROSTER (ACCESSIBLE TO ALL MEMBERS)
              ========================================================================= */}
          {activeTab === 'roster' && (
            <View>
              {publishedPlans.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: cardSurface, borderColor }]}>
                  <Smile size={38} color="#94A3B8" style={{ marginBottom: 10 }} />
                  <Text style={[styles.emptyTitle, { color: primaryText }]}>
                    No Upcoming Service Roster
                  </Text>
                  <Text style={[styles.emptySub, { color: secondaryText }]}>
                    There are no active or upcoming church services scheduled right now. Completed services are no longer shown here.
                  </Text>
                </View>
              ) : (
                <View>
                  {/* Multiple Service Horizontal Picker */}
                  {publishedPlans.length > 1 && (
                    <View style={{ marginBottom: 12 }}>
                      <Text style={[styles.sectionTitle, { color: secondaryText, fontSize: 11, marginBottom: 6 }]}>
                        UPCOMING SERVICES ({publishedPlans.length})
                      </Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                        {publishedPlans.map((p) => {
                          const isSel = selectedPlan?.id === p.id;
                          return (
                            <TouchableOpacity
                              key={p.id}
                              style={[
                                styles.servicePickerChip,
                                { backgroundColor: isSel ? publishBtnBg : cardSurface, borderColor: isSel ? publishBtnBg : borderColor }
                              ]}
                              onPress={() => setSelectedPlanId(p.id)}
                              activeOpacity={0.8}
                            >
                              <Text style={[styles.servicePickerChipTitle, { color: isSel ? '#FFFFFF' : primaryText }]}>
                                {p.serviceTitle}
                              </Text>
                              <Text style={[styles.servicePickerChipDate, { color: isSel ? 'rgba(255,255,255,0.85)' : secondaryText }]}>
                                {formatDateMonthYear(p.date)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}

                  {selectedPlan && (
                    <View>
                      {/* SERVICE OVERVIEW BANNER */}
                      <View
                        style={[
                          styles.rosterServiceBanner,
                          {
                            backgroundColor: cardSurface,
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0',
                            borderRadius: 0,
                            padding: 18,
                            shadowColor: '#0F172A',
                            shadowOffset: { width: 0, height: 6 },
                            shadowOpacity: isDark ? 0.35 : 0.06,
                            shadowRadius: 14,
                            elevation: 3,
                          },
                        ]}
                      >
                        {/* Status Row: Plain Text + Blinking Green Dot */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                          {(() => {
                            const displayStatus = ServiceRosterService.getServicePlanDisplayStatus(selectedPlan);
                            const statusMeta =
                              displayStatus === 'live'
                                ? {
                                  label: 'LIVE SERVICE NOW',
                                  dot: '#10B981',
                                  text: isDark ? '#34D399' : '#047857',
                                }
                                : displayStatus === 'today'
                                  ? {
                                    label: 'TODAY’S SERVICE',
                                    dot: '#10B981',
                                    text: isDark ? '#34D399' : '#059669',
                                  }
                                  : displayStatus === 'completed'
                                    ? {
                                      label: 'COMPLETED SERVICE',
                                      dot: '#64748B',
                                      text: isDark ? '#94A3B8' : '#475569',
                                    }
                                    : {
                                      label: 'UPCOMING SERVICE',
                                      dot: '#10B981',
                                      text: isDark ? '#34D399' : '#059669',
                                    };
                            return (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                                <BlinkingStatusDot color={statusMeta.dot} size={8} />
                                <Text style={[styles.rosterBannerTag, { fontSize: 11, letterSpacing: 1.1, color: statusMeta.text }]}>
                                  {statusMeta.label}
                                </Text>
                              </View>
                            );
                          })()}
                        </View>

                        {/* Event Name / Title */}
                        <Text
                          style={[
                            styles.rosterBannerTitle,
                            {
                              color: primaryText,
                              fontSize: 21,
                              fontWeight: '800',
                              letterSpacing: -0.4,
                              lineHeight: 27,
                            },
                          ]}
                        >
                          {selectedPlan.serviceTitle}
                        </Text>

                        {/* Normal Date Text Below Event Name (No Badge Container) */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }}>
                          <Calendar size={13} color={isDark ? '#34D399' : '#059669'} />
                          <Text
                            style={[
                              styles.rosterBannerDate,
                              {
                                color: isDark ? '#34D399' : '#059669',
                                fontSize: 13,
                                fontWeight: '700',
                              },
                            ]}
                          >
                            {formatDateMonthYear(selectedPlan.date)}
                          </Text>
                        </View>

                        {/* Clean Hairline Divider */}
                        <View
                          style={{
                            height: 1,
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
                            marginTop: 12,
                            marginBottom: 12,
                          }}
                        />

                        {/* Timing, Location, Preacher, Theme (Clean Typographic Rows, No Star Icons) */}
                        <View style={{ gap: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Clock size={14} color={secondaryText} />
                            <Text style={{ fontSize: 13, color: primaryText, fontWeight: '600' }}>
                              {formatTimeTo12Hour(selectedPlan.startTime)} - {formatTimeTo12Hour(selectedPlan.endTime)}
                            </Text>
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <MapPin size={14} color={secondaryText} />
                            <Text style={{ fontSize: 13, color: secondaryText, flex: 1 }}>
                              {selectedPlan.location || 'Church Sanctuary'}
                            </Text>
                          </View>

                          {selectedPlan.preacher && selectedPlan.preacher.trim() && selectedPlan.preacher.trim().toLowerCase() !== 'bro. y. rajesh' ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <BookOpen size={14} color={secondaryText} />
                              <Text style={{ fontSize: 13, color: secondaryText, flex: 1 }}>
                                Preacher / Speaker:{' '}
                                <Text style={{ fontWeight: '700', color: primaryText }}>
                                  {selectedPlan.preacher.trim()}
                                </Text>
                              </Text>
                            </View>
                          ) : null}

                          {selectedPlan.theme ? (
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 8,
                                paddingLeft: 2,
                              }}
                            >
                              <View
                                style={{
                                  width: 3,
                                  height: 14,
                                  borderRadius: 2,
                                  backgroundColor: isDark ? '#FBBF24' : '#D97706',
                                }}
                              />
                              <Text style={{ fontSize: 13, color: secondaryText, flex: 1 }}>
                                Theme:{' '}
                                <Text style={{ fontWeight: '700', color: isDark ? '#FBBF24' : '#B45309' }}>
                                  {selectedPlan.theme}
                                </Text>
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Clean Architectural Personal Duty Mini-Card (Zero Badges, All Text Preserved) */}
                        {(() => {
                          const myDutyInThisService = duties.find(d => d.serviceId === selectedPlan.id);
                          if (!myDutyInThisService) return null;
                          const isPending = myDutyInThisService.status === 'pending';

                          const rLower = (myDutyInThisService.roleTitle || '').toLowerCase();
                          const renderRoleVectorIcon = () => {
                            const iconColor = '#FFFFFF';
                            if (rLower.includes('song') || rLower.includes('devotional') || rLower.includes('music') || rLower.includes('choir') || rLower.includes('keyboard') || rLower.includes('piano') || rLower.includes('drum') || rLower.includes('bass') || rLower.includes('guitar')) {
                              return <Music size={21} color={iconColor} strokeWidth={2.2} />;
                            }
                            if (rLower.includes('worship') || rLower.includes('lead') || rLower.includes('sing') || rLower.includes('preach') || rLower.includes('speak')) {
                              return <Mic size={21} color={iconColor} strokeWidth={2.2} />;
                            }
                            if (rLower.includes('sound') || rLower.includes('audio')) {
                              return <Volume2 size={21} color={iconColor} strokeWidth={2.2} />;
                            }
                            if (rLower.includes('usher') || rLower.includes('greet') || rLower.includes('welcome') || rLower.includes('team')) {
                              return <Users size={21} color={iconColor} strokeWidth={2.2} />;
                            }
                            if (rLower.includes('media') || rLower.includes('camera') || rLower.includes('stream') || rLower.includes('live')) {
                              return <Radio size={21} color={iconColor} strokeWidth={2.2} />;
                            }
                            if (rLower.includes('prayer') || rLower.includes('bible') || rLower.includes('word') || rLower.includes('scripture')) {
                              return <BookOpen size={21} color={iconColor} strokeWidth={2.2} />;
                            }
                            return <ShieldCheck size={21} color={iconColor} strokeWidth={2.2} />;
                          };

                          const accentColor = isPending
                            ? (isDark ? '#FBBF24' : '#B45309')
                            : (isDark ? '#A5B4FC' : '#4338CA');

                          const miniCardColors: readonly [string, string, string] = isPending
                            ? isDark
                              ? ['#261C0D', '#1B150B', '#14110C']
                              : ['#FFFBEB', '#FEF6DC', '#FFFFFF']
                            : isDark
                              ? ['#1D1A38', '#151428', '#10101D']
                              : ['#EEF2FF', '#F6F4FF', '#FFFDF9'];

                          const miniCardBorder = isPending
                            ? (isDark ? 'rgba(251, 191, 36, 0.30)' : '#FDE68A')
                            : (isDark ? 'rgba(165, 180, 252, 0.28)' : '#DDD6FE');

                          return (
                            <LinearGradient
                              colors={miniCardColors}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[
                                styles.personalCalloutBox,
                                {
                                  borderColor: miniCardBorder,
                                  borderWidth: 1,
                                  borderRadius: 0,
                                  padding: 16,
                                  marginTop: 16,
                                  overflow: 'hidden',
                                  position: 'relative',
                                  shadowColor: isPending ? '#B45309' : '#4F46E5',
                                  shadowOffset: { width: 0, height: 6 },
                                  shadowOpacity: isDark ? 0.30 : 0.11,
                                  shadowRadius: 14,
                                  elevation: 3,
                                },
                              ]}
                            >
                              {/* Subtle Decorative Ambient Corner Glow */}
                              <View
                                pointerEvents="none"
                                style={{
                                  position: 'absolute',
                                  top: -28,
                                  right: -28,
                                  width: 110,
                                  height: 110,
                                  borderRadius: 55,
                                  backgroundColor: isPending
                                    ? (isDark ? 'rgba(251, 191, 36, 0.10)' : 'rgba(245, 158, 11, 0.10)')
                                    : (isDark ? 'rgba(129, 140, 248, 0.12)' : 'rgba(99, 102, 241, 0.10)'),
                                }}
                              />

                              {/* Top Status & Call Time Row: Plain Clean Text (No Badges) */}
                              <View
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: 8,
                                  paddingBottom: 11,
                                  marginBottom: 13,
                                  borderBottomWidth: 1,
                                  borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(79, 70, 229, 0.11)',
                                }}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  {isPending ? (
                                    <AlertCircle size={13.5} color={accentColor} />
                                  ) : (
                                    <CheckCircle2 size={13.5} color={accentColor} />
                                  )}
                                  <Text
                                    style={{
                                      fontSize: 10.5,
                                      fontWeight: '800',
                                      color: accentColor,
                                      letterSpacing: 0.9,
                                    }}
                                  >
                                    {isPending ? 'INVITATION · ACTION REQUIRED' : 'CONFIRMED DUTY'}
                                  </Text>
                                </View>

                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                  <Clock size={12} color={isDark ? '#FDE68A' : '#B45309'} />
                                  <Text
                                    style={{
                                      fontSize: 11.5,
                                      fontWeight: '700',
                                      color: isDark ? '#FDE68A' : '#92400E',
                                    }}
                                  >
                                    Call: {formatTimeTo12Hour(myDutyInThisService.callTime)}
                                  </Text>
                                </View>
                              </View>

                              {/* Main Role Row: Stylish Vector Icon Medallion + Full Single-Line Role Title */}
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                                <LinearGradient
                                  colors={
                                    isPending
                                      ? ['#F59E0B', '#D97706']
                                      : ['#6366F1', '#4338CA']
                                  }
                                  start={{ x: 0, y: 0 }}
                                  end={{ x: 1, y: 1 }}
                                  style={{
                                    width: 44,
                                    height: 44,
                                    borderRadius: 14,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    shadowColor: isPending ? '#D97706' : '#4338CA',
                                    shadowOffset: { width: 0, height: 4 },
                                    shadowOpacity: 0.28,
                                    shadowRadius: 8,
                                    elevation: 4,
                                  }}
                                >
                                  {renderRoleVectorIcon()}
                                </LinearGradient>

                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text
                                    style={{
                                      fontSize: 10,
                                      fontWeight: '700',
                                      color: secondaryText,
                                      letterSpacing: 1.1,
                                      textTransform: 'uppercase',
                                    }}
                                  >
                                    Your Assigned Role
                                  </Text>
                                  <Text
                                    style={{
                                      fontSize: 16,
                                      fontWeight: '800',
                                      color: primaryText,
                                      marginTop: 2,
                                      lineHeight: 21,
                                      letterSpacing: -0.2,
                                    }}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.72}
                                  >
                                    {myDutyInThisService.roleTitle}
                                  </Text>
                                  <Text
                                    style={{
                                      fontSize: 11.5,
                                      color: accentColor,
                                      marginTop: 3,
                                      lineHeight: 16,
                                      fontWeight: '600',
                                    }}
                                  >
                                    {isPending
                                      ? 'Tap below to accept or decline'
                                      : '✓ Active on service roster · You are serving this service'}
                                  </Text>
                                </View>
                              </View>

                              {/* Reporting Call Time Footer Row */}
                              <View
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 7,
                                  marginTop: 13,
                                  paddingTop: 10,
                                  borderTopWidth: 1,
                                  borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(67, 56, 202, 0.10)',
                                }}
                              >
                                <Clock size={13} color={accentColor} />
                                <Text style={{ fontSize: 12, color: secondaryText }}>
                                  Reporting Call Time:{' '}
                                  <Text style={{ fontWeight: '800', color: primaryText }}>
                                    {formatTimeTo12Hour(myDutyInThisService.callTime)}
                                  </Text>
                                </Text>
                              </View>

                              {isPending && (
                                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                                  <TouchableOpacity
                                    style={[
                                      styles.dutyAcceptBtn,
                                      { flex: 1, paddingVertical: 10, backgroundColor: publishBtnBg, borderRadius: 10 },
                                    ]}
                                    onPress={() => handleAcceptDuty(myDutyInThisService)}
                                  >
                                    <CheckCircle2 size={14} color="#FFFFFF" style={{ marginRight: 5 }} />
                                    <Text style={[styles.dutyAcceptBtnTxt, { fontSize: 12.5, fontWeight: '700' }]}>
                                      Accept Duty
                                    </Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[
                                      styles.dutyDeclineBtn,
                                      { flex: 1, paddingVertical: 10, borderRadius: 10, borderColor: '#EF4444' },
                                    ]}
                                    onPress={() => setSelectedDutyForDecline(myDutyInThisService)}
                                  >
                                    <XCircle size={14} color="#EF4444" style={{ marginRight: 5 }} />
                                    <Text style={[styles.dutyDeclineBtnTxt, { fontSize: 12.5, fontWeight: '700', color: '#EF4444' }]}>
                                      Decline
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              )}
                            </LinearGradient>
                          );
                        })()}
                      </View>

                      {/* 1. SERVICE WORSHIP BAND & MUSICIANS ROSTER */}
                      <View
                        style={[
                          styles.rosterSectionCard,
                          {
                            backgroundColor: cardSurface,
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0',
                            borderRadius: 0,
                          },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                          <Music size={16} color={isDark ? '#A5B4FC' : '#4338CA'} />
                          <View>
                            <Text style={[styles.sectionTitle, { color: primaryText, marginBottom: 0 }]}>
                              SERVICE WORSHIP BAND & MUSICIANS
                            </Text>
                            <Text style={{ fontSize: 10.5, color: secondaryText }}>
                              Assigned for the entire service and all setlist songs
                            </Text>
                          </View>
                        </View>

                        {/* 2-Column Symmetric Glassmorphism Grid */}
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
                          {[
                            {
                              emoji: '🎹',
                              role: 'KEYBOARD',
                              key: 'role_keyboard',
                              lightGrad: ['#EDE9FE', '#E0E7FF', '#F5F3FF'] as const,
                              darkGrad: ['#261D42', '#1C1B36', '#161626'] as const,
                              borderLight: 'rgba(124, 58, 237, 0.28)',
                              borderDark: 'rgba(167, 139, 250, 0.34)',
                              accentLight: '#6D28D9',
                              accentDark: '#C4B5FD',
                              iconBgLight: 'rgba(124, 58, 237, 0.14)',
                              iconBgDark: 'rgba(167, 139, 250, 0.20)',
                            },
                            {
                              emoji: '🥁',
                              role: 'DRUMS',
                              key: 'role_drums',
                              lightGrad: ['#FEF3C7', '#FFEDD5', '#FFFBEB'] as const,
                              darkGrad: ['#332312', '#261B12', '#1B1510'] as const,
                              borderLight: 'rgba(217, 119, 6, 0.28)',
                              borderDark: 'rgba(251, 191, 36, 0.34)',
                              accentLight: '#B45309',
                              accentDark: '#FDE68A',
                              iconBgLight: 'rgba(217, 119, 6, 0.14)',
                              iconBgDark: 'rgba(251, 191, 36, 0.20)',
                            },
                            {
                              emoji: '🎸',
                              role: 'BASS GUITAR',
                              key: 'role_bass',
                              lightGrad: ['#E0F2FE', '#CFFAFE', '#F0F9FF'] as const,
                              darkGrad: ['#122638', '#122230', '#111A24'] as const,
                              borderLight: 'rgba(2, 132, 199, 0.28)',
                              borderDark: 'rgba(56, 189, 248, 0.34)',
                              accentLight: '#0369A1',
                              accentDark: '#7DD3FC',
                              iconBgLight: 'rgba(2, 132, 199, 0.14)',
                              iconBgDark: 'rgba(56, 189, 248, 0.20)',
                            },
                            {
                              emoji: '🎸',
                              role: 'ACOUSTIC GUITAR',
                              key: 'role_acoustic',
                              lightGrad: ['#FFE4E6', '#FCE7F3', '#FFF1F2'] as const,
                              darkGrad: ['#331624', '#271522', '#1C1219'] as const,
                              borderLight: 'rgba(225, 29, 72, 0.26)',
                              borderDark: 'rgba(251, 113, 133, 0.34)',
                              accentLight: '#BE123C',
                              accentDark: '#FDA4AF',
                              iconBgLight: 'rgba(225, 29, 72, 0.14)',
                              iconBgDark: 'rgba(251, 113, 133, 0.20)',
                            },
                            {
                              emoji: '⚡',
                              role: 'ELECTRIC GUITAR',
                              key: 'role_electric',
                              lightGrad: ['#DBEAFE', '#E0E7FF', '#EFF6FF'] as const,
                              darkGrad: ['#17223B', '#161C33', '#121626'] as const,
                              borderLight: 'rgba(37, 99, 235, 0.28)',
                              borderDark: 'rgba(96, 165, 250, 0.34)',
                              accentLight: '#1D4ED8',
                              accentDark: '#93C5FD',
                              iconBgLight: 'rgba(37, 99, 235, 0.14)',
                              iconBgDark: 'rgba(96, 165, 250, 0.20)',
                            },
                            {
                              emoji: '🎧',
                              role: 'SOUND / AUDIO',
                              key: 'role_sound',
                              lightGrad: ['#CCFBF1', '#E0F2FE', '#F0FDFA'] as const,
                              darkGrad: ['#122B2B', '#122229', '#101B1E'] as const,
                              borderLight: 'rgba(13, 148, 136, 0.28)',
                              borderDark: 'rgba(45, 212, 191, 0.34)',
                              accentLight: '#0F766E',
                              accentDark: '#5EEAD4',
                              iconBgLight: 'rgba(13, 148, 136, 0.14)',
                              iconBgDark: 'rgba(45, 212, 191, 0.20)',
                            },
                          ].map((inst) => {
                            const assignedName = selectedPlan.assignments?.[inst.key] ||
                              selectedPlan.assignments?.[inst.key.replace('role_', '')] ||
                              '';
                            const assignedId = selectedPlan.assignmentMemberIds?.[inst.key] ||
                              selectedPlan.assignmentMemberIds?.[inst.key.replace('role_', '')];
                            const isAssigned = Boolean(assignedName && assignedName.trim());
                            const isMyRole = (assignedId && assignedId === memberId) ||
                              (member?.name && assignedName && member.name.toLowerCase().trim() === assignedName.toLowerCase().trim());

                            const cardGrad: readonly [string, string, string] = isAssigned
                              ? (isDark ? inst.darkGrad : inst.lightGrad)
                              : isDark
                                ? ['#1C1C22', '#18181D', '#15151A']
                                : ['#F8FAFC', '#F1F5F9', '#F8FAFC'];

                            const cardBorder = isAssigned
                              ? (isDark ? inst.borderDark : inst.borderLight)
                              : (isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0');

                            const roleAccent = isDark ? inst.accentDark : inst.accentLight;

                            return (
                              <LinearGradient
                                key={inst.role}
                                colors={cardGrad}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[
                                  styles.bandMemberPill,
                                  {
                                    borderColor: cardBorder,
                                    borderWidth: isMyRole ? 1.6 : 1,
                                    borderRadius: 0,
                                    paddingVertical: 11,
                                    paddingHorizontal: 10,
                                    minHeight: 66,
                                    overflow: 'hidden',
                                    position: 'relative',
                                  },
                                ]}
                              >
                                {/* Subtle Top Specular Glass Sheen */}
                                <View
                                  pointerEvents="none"
                                  style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    height: 1,
                                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.85)',
                                  }}
                                />

                                <View
                                  style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: 16,
                                    backgroundColor: isAssigned
                                      ? (isDark ? inst.iconBgDark : inst.iconBgLight)
                                      : (isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.05)'),
                                    borderWidth: 1,
                                    borderColor: isAssigned
                                      ? (isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.75)')
                                      : 'transparent',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Text style={{ fontSize: 15 }}>{inst.emoji}</Text>
                                </View>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                    <Text
                                      style={{
                                        fontSize: 9.5,
                                        color: isAssigned ? roleAccent : secondaryText,
                                        fontWeight: '800',
                                        letterSpacing: 0.4,
                                      }}
                                      numberOfLines={1}
                                    >
                                      {inst.role}
                                    </Text>
                                    {isMyRole && (
                                      <Text style={{ fontSize: 8.5, color: roleAccent, fontWeight: '900' }}>• YOU</Text>
                                    )}
                                  </View>
                                  <Text
                                    style={{
                                      fontSize: 12.5,
                                      fontWeight: isAssigned ? '800' : '600',
                                      color: isAssigned ? primaryText : '#94A3B8',
                                      lineHeight: 16.5,
                                      marginTop: 2,
                                    }}
                                    numberOfLines={2}
                                  >
                                    {assignedName || 'Not Assigned'}
                                  </Text>
                                </View>
                              </LinearGradient>
                            );
                          })}

                          {/* Worship Leader Full-Width Gradient Glassmorphism Card */}
                          {(() => {
                            const leaderName = selectedPlan.assignments?.['role_worship_leader'] || selectedPlan.assignments?.['worship_leader'];
                            if (!leaderName) return null;
                            const isMyLeader =
                              selectedPlan.assignmentMemberIds?.['role_worship_leader'] === memberId ||
                              Boolean(
                                member?.name &&
                                selectedPlan.assignments['role_worship_leader'] &&
                                member.name.toLowerCase().trim() === selectedPlan.assignments['role_worship_leader'].toLowerCase().trim()
                              );
                            const leaderAccent = isDark ? '#C4B5FD' : '#6D28D9';

                            return (
                              <LinearGradient
                                colors={
                                  isDark
                                    ? ['#281C44', '#241834', '#1A1626']
                                    : ['#EDE9FE', '#FCE7F3', '#FEF3C7']
                                }
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[
                                  styles.bandMemberPill,
                                  {
                                    width: '100%',
                                    borderColor: isDark ? 'rgba(196, 181, 253, 0.36)' : 'rgba(124, 58, 237, 0.30)',
                                    borderWidth: isMyLeader ? 1.6 : 1,
                                    borderRadius: 0,
                                    paddingVertical: 12,
                                    paddingHorizontal: 12,
                                    minHeight: 66,
                                    overflow: 'hidden',
                                    position: 'relative',
                                  },
                                ]}
                              >
                                <View
                                  pointerEvents="none"
                                  style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    height: 1,
                                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.85)',
                                  }}
                                />
                                <View
                                  style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: 17,
                                    backgroundColor: isDark ? 'rgba(196, 181, 253, 0.20)' : 'rgba(124, 58, 237, 0.14)',
                                    borderWidth: 1,
                                    borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.80)',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Text style={{ fontSize: 16 }}>🎤</Text>
                                </View>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                    <Text
                                      style={{
                                        fontSize: 9.5,
                                        color: leaderAccent,
                                        fontWeight: '800',
                                        letterSpacing: 0.5,
                                      }}
                                      numberOfLines={1}
                                    >
                                      WORSHIP LEADER
                                    </Text>
                                    {isMyLeader && (
                                      <Text style={{ fontSize: 8.5, color: leaderAccent, fontWeight: '900' }}>• YOU</Text>
                                    )}
                                  </View>
                                  <Text
                                    style={{
                                      fontSize: 13.5,
                                      fontWeight: '800',
                                      color: primaryText,
                                      lineHeight: 18,
                                      marginTop: 2,
                                    }}
                                    numberOfLines={2}
                                  >
                                    {leaderName}
                                  </Text>
                                </View>
                              </LinearGradient>
                            );
                          })()}
                        </View>
                      </View>

                      {/* 2. ORDER OF SERVICE TIMELINE & ROSTER */}
                      <View
                        style={[
                          styles.rosterSectionCard,
                          {
                            backgroundColor: cardSurface,
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0',
                            borderRadius: 0,
                          },
                        ]}
                      >
                        {/* Header with Full Unclipped Title + Normal Time Color */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 16 }}>
                          <View style={{
                            width: 38,
                            height: 38,
                            borderRadius: 12,
                            backgroundColor: isDark ? 'rgba(129, 140, 248, 0.16)' : '#EEF2FF',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}>
                            <ListChecks size={18} color={isDark ? '#A5B4FC' : '#4338CA'} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                              style={[
                                styles.sectionTitle,
                                {
                                  color: primaryText,
                                  marginBottom: 3,
                                  fontSize: 13.5,
                                  lineHeight: 18,
                                  letterSpacing: 0.3,
                                },
                              ]}
                            >
                              ORDER OF SERVICE & RESPONSIBILITIES
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={{ fontSize: 11.5, color: secondaryText }}>
                                {selectedPlan.runSheet?.length || 0} Scheduled items
                              </Text>
                              <Text style={{ fontSize: 11.5, color: secondaryText }}>•</Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Clock size={11.5} color={secondaryText} />
                                <Text style={{ fontSize: 11.5, fontWeight: '600', color: primaryText }}>
                                  {formatTimeTo12Hour(selectedPlan.startTime)} – {formatTimeTo12Hour(selectedPlan.endTime)}
                                </Text>
                              </View>
                            </View>
                          </View>
                        </View>

                        {(!selectedPlan.runSheet || selectedPlan.runSheet.length === 0) ? (
                          <Text style={{ fontSize: 12, color: secondaryText, fontStyle: 'italic', paddingVertical: 8 }}>
                            Order of service details will appear here once finalized by coordinators.
                          </Text>
                        ) : (
                          selectedPlan.runSheet.map((item, idx) => {
                            const isFirst = idx === 0;
                            const isLast = idx === (selectedPlan.runSheet.length - 1);
                            const catStyle = getCategoryStyle(item.category, isDark, customCategories);

                            const assignment = resolveActivityAssignment(
                              item,
                              selectedPlan,
                              memberId,
                              member?.name
                            );

                            const isHighlighted = assignment.isMyServing;
                            const myDutyInThisService = duties.find(d => d.serviceId === selectedPlan.id);
                            const cardPalette = getRunSheetCardPalette(idx, isDark);
                            const itemAccent = cardPalette.accent;

                            return (
                              <View key={item.id || `run_${idx}`} style={{ flexDirection: 'row', minHeight: 74 }}>
                                {/* Timeline vertical connector & sleek numbered step node */}
                                <View style={{ width: 28, alignItems: 'center' }}>
                                  <View style={{
                                    width: 2,
                                    height: 14,
                                    backgroundColor: isFirst ? 'transparent' : (isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0')
                                  }} />
                                  <View style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 12,
                                    backgroundColor: isHighlighted ? itemAccent : (isDark ? '#27272A' : '#F1F5F9'),
                                    borderWidth: 1.5,
                                    borderColor: isHighlighted ? itemAccent : (isDark ? '#3F3F46' : '#CBD5E1'),
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    zIndex: 2
                                  }}>
                                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: isHighlighted ? '#FFFFFF' : (isDark ? '#A1A1AA' : '#475569') }}>
                                      {idx + 1}
                                    </Text>
                                  </View>
                                  <View style={{
                                    width: 2,
                                    flex: 1,
                                    backgroundColor: isLast ? 'transparent' : (isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0')
                                  }} />
                                </View>

                                {/* Sharp Box Card: Normal 1px Left, Top & Bottom Lines Fading Seamlessly into White on Right */}
                                <LinearGradient
                                  colors={cardPalette.gradient}
                                  start={{ x: 0, y: 0.5 }}
                                  end={{ x: 1, y: 0.5 }}
                                  style={{
                                    flex: 1,
                                    marginLeft: 10,
                                    marginBottom: 12,
                                    borderRadius: 0,
                                    borderLeftWidth: 1,
                                    borderLeftColor: itemAccent,
                                    paddingVertical: 14,
                                    paddingLeft: 14,
                                    paddingRight: 10,
                                    position: 'relative',
                                  }}
                                >
                                  {/* Normal 1px Top Border Line Fading Right into White */}
                                  <LinearGradient
                                    pointerEvents="none"
                                    colors={[itemAccent, `${itemAccent}44`, 'rgba(255, 255, 255, 0)']}
                                    start={{ x: 0, y: 0.5 }}
                                    end={{ x: 1, y: 0.5 }}
                                    style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1 }}
                                  />
                                  {/* Normal 1px Bottom Border Line Fading Right into White */}
                                  <LinearGradient
                                    pointerEvents="none"
                                    colors={[itemAccent, `${itemAccent}44`, 'rgba(255, 255, 255, 0)']}
                                    start={{ x: 0, y: 0.5 }}
                                    end={{ x: 1, y: 0.5 }}
                                    style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 1 }}
                                  />
                                  {/* Top Row: Contextual Line-Art Icon Left + Distinct Colored Category & Time Stacked Right */}
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                                    <View
                                      style={{
                                        width: 34,
                                        height: 34,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      {renderRunSheetCategoryIcon(
                                        item.category,
                                        item.program,
                                        itemAccent
                                      )}
                                    </View>

                                    <View style={{ flex: 1, minWidth: 0 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                        <Text
                                          style={{
                                            fontSize: 11.5,
                                            fontWeight: '800',
                                            color: itemAccent,
                                            letterSpacing: 0.7,
                                          }}
                                        >
                                          {(
                                            customCategories.find(c => c.id === item.category)?.label ||
                                            item.category.replace(/_/g, ' ')
                                          ).toUpperCase()}
                                        </Text>
                                        {isHighlighted && (
                                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                            <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: itemAccent }} />
                                            <Text style={{ fontSize: 9.5, color: itemAccent, fontWeight: '800', letterSpacing: 0.4 }}>
                                              YOU'RE SERVING
                                            </Text>
                                          </View>
                                        )}
                                      </View>

                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                                        <Clock size={12.5} color={secondaryText} strokeWidth={1.9} />
                                        <Text style={{ fontSize: 12.5, fontWeight: '500', color: isDark ? '#CBD5E1' : '#334155' }}>
                                          {formatTimeTo12Hour(item.startTime)} – {formatTimeTo12Hour(item.endTime)}
                                        </Text>
                                        <Text style={{ fontSize: 12, color: '#94A3B8' }}>•</Text>
                                        <Text style={{ fontSize: 12.5, color: secondaryText, fontWeight: '500' }}>
                                          {item.durationMinutes}m
                                        </Text>
                                      </View>
                                    </View>
                                  </View>

                                  {/* Prominent Bold Program Title (e.g. Opening Prayer) */}
                                  <Text
                                    style={[
                                      styles.runSheetProgramTitle,
                                      {
                                        color: primaryText,
                                        marginTop: 13,
                                        fontSize: 17.5,
                                        fontWeight: '800',
                                        lineHeight: 23,
                                        letterSpacing: -0.3,
                                      },
                                    ]}
                                  >
                                    {item.program}
                                  </Text>

                                  {/* Subtle Hairline Divider */}
                                  <View
                                    style={{
                                      height: 1,
                                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
                                      marginTop: 12,
                                      marginBottom: 11,
                                    }}
                                  />

                                  {/* Bottom Assigned Row with Bright Accent Circular Avatar & Crisp Text */}
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                                    <View
                                      style={{
                                        width: 26,
                                        height: 26,
                                        borderRadius: 13,
                                        backgroundColor: assignment.isAssigned
                                          ? itemAccent
                                          : (isDark ? 'rgba(255, 255, 255, 0.16)' : '#CBD5E1'),
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      <User
                                        size={14}
                                        color={assignment.isAssigned ? '#FFFFFF' : (isDark ? '#E2E8F0' : '#475569')}
                                        strokeWidth={2.4}
                                      />
                                    </View>
                                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: primaryText, flex: 1 }}>
                                      Assigned:{' '}
                                      {assignment.isAssigned ? (
                                        <Text style={{ fontWeight: '800', color: itemAccent }}>
                                          {assignment.assignedName}
                                        </Text>
                                      ) : (
                                        <Text style={{ fontStyle: 'italic', color: secondaryText }}>
                                          Not Assigned
                                        </Text>
                                      )}
                                    </Text>
                                  </View>

                                  {/* Multi-Musician details for Worship Band — Clean Box (No Side Line), Each Role Has Left Charcoal Border Fading Right into White */}
                                  {assignment.bandMusicians && assignment.bandMusicians.length > 0 && (
                                    <View
                                      style={{
                                        marginTop: 10,
                                        padding: 10,
                                        borderRadius: 0,
                                        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#FFFFFF',
                                        borderWidth: 1,
                                        borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : '#F1F5F9',
                                      }}
                                    >
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 }}>
                                        <Music size={12} color={isDark ? '#E5E7EB' : '#27272A'} />
                                        <Text style={{ fontSize: 10, fontWeight: '800', color: isDark ? '#E5E7EB' : '#27272A', letterSpacing: 0.6 }}>
                                          WORSHIP TEAM & MUSICIANS
                                        </Text>
                                      </View>
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                        {assignment.bandMusicians.map(b => {
                                          const roleBorderColor = b.isYou
                                            ? (isDark ? '#E4E4E7' : '#27272A')
                                            : (isDark ? '#71717A' : '#52525B');
                                          return (
                                            <LinearGradient
                                              key={b.key}
                                              colors={
                                                b.isYou
                                                  ? isDark
                                                    ? ['rgba(161, 161, 170, 0.24)', 'rgba(161, 161, 170, 0.09)', 'rgba(24, 24, 30, 0)']
                                                    : ['rgba(39, 39, 42, 0.18)', 'rgba(39, 39, 42, 0.07)', 'rgba(255, 255, 255, 0)']
                                                  : isDark
                                                    ? ['rgba(255, 255, 255, 0.10)', 'rgba(255, 255, 255, 0.04)', 'rgba(24, 24, 30, 0)']
                                                    : ['rgba(39, 39, 42, 0.10)', 'rgba(39, 39, 42, 0.04)', 'rgba(255, 255, 255, 0)']
                                              }
                                              start={{ x: 0, y: 0.5 }}
                                              end={{ x: 1, y: 0.5 }}
                                              style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: 5,
                                                borderLeftWidth: 1,
                                                borderLeftColor: roleBorderColor,
                                                borderRadius: 0,
                                                paddingLeft: 8,
                                                paddingRight: 12,
                                                paddingVertical: 5,
                                                position: 'relative',
                                              }}
                                            >
                                              <LinearGradient
                                                pointerEvents="none"
                                                colors={[roleBorderColor, `${roleBorderColor}44`, 'rgba(255, 255, 255, 0)']}
                                                start={{ x: 0, y: 0.5 }}
                                                end={{ x: 1, y: 0.5 }}
                                                style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1 }}
                                              />
                                              <LinearGradient
                                                pointerEvents="none"
                                                colors={[roleBorderColor, `${roleBorderColor}44`, 'rgba(255, 255, 255, 0)']}
                                                start={{ x: 0, y: 0.5 }}
                                                end={{ x: 1, y: 0.5 }}
                                                style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 1 }}
                                              />
                                              <Text style={{ fontSize: 11.5 }}>{b.emoji}</Text>
                                              <Text style={{
                                                fontSize: 11.5,
                                                fontWeight: b.isYou ? '800' : '700',
                                                color: isDark ? '#F4F4F5' : '#18181B',
                                              }}>
                                                {b.role.split(' ')[0]}: {b.name}
                                              </Text>
                                              {b.isYou && (
                                                <Text style={{ fontSize: 8.5, color: isDark ? '#D4D4D8' : '#27272A', fontWeight: '900', marginLeft: 2 }}>• YOU</Text>
                                              )}
                                            </LinearGradient>
                                          );
                                        })}
                                      </View>

                                      {isHighlighted && (
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 }}>
                                          <CheckCircle2 size={11.5} color={isDark ? '#D4D4D8' : '#3F3F46'} />
                                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: isDark ? '#D4D4D8' : '#3F3F46', flex: 1 }}>
                                            You are actively serving on {assignment.myRoleName} for this worship segment
                                          </Text>
                                        </View>
                                      )}
                                    </View>
                                  )}

                                  {/* Multi-slot details for Preparation & Sound Check — Clean Box (No Side Line), Each Role Has Left Charcoal Border Fading Right into White */}
                                  {assignment.prepTeamSlots && assignment.prepTeamSlots.length > 0 && assignment.isAssigned && (
                                    <View
                                      style={{
                                        marginTop: 10,
                                        padding: 10,
                                        borderRadius: 0,
                                        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#FFFFFF',
                                        borderWidth: 1,
                                        borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : '#F1F5F9',
                                      }}
                                    >
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 }}>
                                        <Users size={12} color={isDark ? '#E5E7EB' : '#27272A'} />
                                        <Text style={{ fontSize: 10, fontWeight: '800', color: isDark ? '#E5E7EB' : '#27272A', letterSpacing: 0.6 }}>
                                          SOUND & MEDIA PREP TEAM
                                        </Text>
                                      </View>
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                        {assignment.prepTeamSlots.map(slot => {
                                          const slotBorderColor = slot.isYou
                                            ? (isDark ? '#E4E4E7' : '#27272A')
                                            : (isDark ? '#71717A' : '#52525B');
                                          return (
                                            <LinearGradient
                                              key={slot.key}
                                              colors={
                                                slot.isYou
                                                  ? isDark
                                                    ? ['rgba(161, 161, 170, 0.24)', 'rgba(161, 161, 170, 0.09)', 'rgba(24, 24, 30, 0)']
                                                    : ['rgba(39, 39, 42, 0.18)', 'rgba(39, 39, 42, 0.07)', 'rgba(255, 255, 255, 0)']
                                                  : isDark
                                                    ? ['rgba(255, 255, 255, 0.10)', 'rgba(255, 255, 255, 0.04)', 'rgba(24, 24, 30, 0)']
                                                    : ['rgba(39, 39, 42, 0.10)', 'rgba(39, 39, 42, 0.04)', 'rgba(255, 255, 255, 0)']
                                              }
                                              start={{ x: 0, y: 0.5 }}
                                              end={{ x: 1, y: 0.5 }}
                                              style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: 5,
                                                borderLeftWidth: 1,
                                                borderLeftColor: slotBorderColor,
                                                borderRadius: 0,
                                                paddingLeft: 8,
                                                paddingRight: 12,
                                                paddingVertical: 5,
                                                position: 'relative',
                                              }}
                                            >
                                              <LinearGradient
                                                pointerEvents="none"
                                                colors={[slotBorderColor, `${slotBorderColor}44`, 'rgba(255, 255, 255, 0)']}
                                                start={{ x: 0, y: 0.5 }}
                                                end={{ x: 1, y: 0.5 }}
                                                style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1 }}
                                              />
                                              <LinearGradient
                                                pointerEvents="none"
                                                colors={[slotBorderColor, `${slotBorderColor}44`, 'rgba(255, 255, 255, 0)']}
                                                start={{ x: 0, y: 0.5 }}
                                                end={{ x: 1, y: 0.5 }}
                                                style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 1 }}
                                              />
                                              <Text style={{ fontSize: 11.5 }}>{slot.emoji}</Text>
                                              <Text style={{
                                                fontSize: 11.5,
                                                fontWeight: slot.isYou ? '800' : '700',
                                                color: slot.isAssigned
                                                  ? (isDark ? '#F4F4F5' : '#18181B')
                                                  : '#94A3B8',
                                                fontStyle: slot.isAssigned ? 'normal' : 'italic',
                                              }}>
                                                {slot.role}: {slot.name}
                                              </Text>
                                              {slot.isYou && (
                                                <Text style={{ fontSize: 8.5, color: isDark ? '#D4D4D8' : '#27272A', fontWeight: '900', marginLeft: 2 }}>• YOU</Text>
                                              )}
                                            </LinearGradient>
                                          );
                                        })}
                                      </View>

                                      {isHighlighted && (
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 }}>
                                          <CheckCircle2 size={11.5} color={isDark ? '#D4D4D8' : '#3F3F46'} />
                                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: isDark ? '#D4D4D8' : '#3F3F46', flex: 1 }}>
                                            You are serving in {assignment.myRoleName}
                                          </Text>
                                        </View>
                                      )}
                                    </View>
                                  )}

                                  {/* Preparation & Sound check call reminder */}
                                  {item.category === 'preparation' && myDutyInThisService && (
                                    <View style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 4,
                                      backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#FEF3C7',
                                      paddingHorizontal: 7,
                                      paddingVertical: 3.5,
                                      borderRadius: 6,
                                      marginTop: 6
                                    }}>
                                      <Clock size={11} color="#D97706" />
                                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: isDark ? '#FBBF24' : '#92400E' }}>
                                        Sound Check Call: Please arrive by {formatTimeTo12Hour(myDutyInThisService.callTime)}
                                      </Text>
                                    </View>
                                  )}
                                </LinearGradient>
                              </View>
                            );
                          })
                        )}
                      </View>

                      {/* 3. WORSHIP SETLIST SONGS */}
                      {selectedPlan.setlist && selectedPlan.setlist.length > 0 && (
                        <View style={[styles.rosterSectionCard, { backgroundColor: cardSurface, borderColor }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 }}>
                            <Music size={16} color={isDark ? '#34D399' : '#2E6B4F'} />
                            <View>
                              <Text style={[styles.sectionTitle, { color: primaryText, marginBottom: 0 }]}>
                                WORSHIP SETLIST ({selectedPlan.setlist.length} Songs)
                              </Text>
                              <Text style={{ fontSize: 10.5, color: secondaryText }}>
                                Praise & worship songs selected for this service
                              </Text>
                            </View>
                          </View>

                          {selectedPlan.setlist.map((song, sIdx) => (
                            <View
                              key={song.id || `set_${sIdx}`}
                              style={[styles.setlistSongCard, { backgroundColor: isDark ? '#27272A' : '#FAFAF9', borderColor }]}
                            >
                              <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                  <View style={styles.songKeyPill}>
                                    <Text style={styles.songKeyPillTxt}>Key {song.key || 'G'}</Text>
                                  </View>
                                  {song.tempo ? (
                                    <View style={styles.songBpmPill}>
                                      <Text style={styles.songBpmPillTxt}>{song.tempo} BPM</Text>
                                    </View>
                                  ) : null}
                                  {song.timeSignature ? (
                                    <View style={styles.songBpmPill}>
                                      <Text style={styles.songBpmPillTxt}>{song.timeSignature}</Text>
                                    </View>
                                  ) : null}
                                </View>

                                <Text style={[styles.songTitleTxt, { color: primaryText }]}>
                                  {sIdx + 1}. {song.title}
                                </Text>
                                {song.titleTe ? (
                                  <Text style={[styles.songSubTxt, { color: '#D97706' }]}>
                                    {song.titleTe}
                                  </Text>
                                ) : null}
                                <Text style={{ fontSize: 11, color: secondaryText, marginTop: 2 }}>
                                  Lead: <Text style={{ fontWeight: '700', color: primaryText }}>{song.ledBy || selectedPlan.assignments?.['role_worship_leader'] || 'Worship Team'}</Text>
                                </Text>
                              </View>

                              {(song.lyricsTe || song.lyricsEn) && (
                                <TouchableOpacity
                                  style={[styles.viewLyricsBtn, { backgroundColor: publishBtnBg }]}
                                  onPress={() => {
                                    setSelectedSongForLyrics(song);
                                    setShowLyricsModal(true);
                                  }}
                                  activeOpacity={0.8}
                                >
                                  <BookOpen size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                                  <Text style={{ fontSize: 11, color: '#FFFFFF', fontWeight: '700' }}>Lyrics</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}
            </View>
          )}

          {/* =========================================================================
              TAB 1: UPCOMING RESPONSIBILITIES & PENDING INVITATIONS
              ========================================================================= */}
          {activeTab === 'responsibilities' && (
            <View>
              {/* SECTION: PENDING ACTIONABLE INVITATIONS */}
              {pendingInvitations.length > 0 && (
                <View style={styles.sectionWrap}>
                  <View style={styles.sectionHeadingRow}>
                    <AlertCircle size={16} color="#D97706" style={{ marginRight: 6 }} />
                    <Text style={styles.pendingSectionTitle}>
                      ACTION REQUIRED · స్పందించండి ({pendingInvitations.length})
                    </Text>
                  </View>
                  <Text style={[styles.pendingSectionSub, { color: secondaryText }]}>
                    Please accept or decline your assigned responsibility so coordinators can finalize the roster.
                  </Text>

                  {pendingInvitations.map((duty, pIdx) => {
                    const pPalette = getRunSheetCardPalette(pIdx + 3, isDark);
                    const pAccent = pPalette.accent;
                    return (
                      <LinearGradient
                        key={duty.id}
                        colors={pPalette.gradient}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={{
                          marginBottom: 14,
                          borderRadius: 0,
                          borderLeftWidth: 1,
                          borderLeftColor: pAccent,
                          paddingVertical: 15,
                          paddingLeft: 14,
                          paddingRight: 12,
                          position: 'relative',
                        }}
                      >
                        <LinearGradient
                          pointerEvents="none"
                          colors={[pAccent, `${pAccent}44`, 'rgba(255, 255, 255, 0)']}
                          start={{ x: 0, y: 0.5 }}
                          end={{ x: 1, y: 0.5 }}
                          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1 }}
                        />
                        <LinearGradient
                          pointerEvents="none"
                          colors={[pAccent, `${pAccent}44`, 'rgba(255, 255, 255, 0)']}
                          start={{ x: 0, y: 0.5 }}
                          end={{ x: 1, y: 0.5 }}
                          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 1 }}
                        />

                        {/* Top Row: Plain Status Text Left + Delete Icon Right (No Badge, No Date Here) */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            <Clock size={12.5} color={pAccent} />
                            <Text style={{ fontSize: 11, fontWeight: '800', color: pAccent, letterSpacing: 0.7 }}>
                              {duty.instructions?.includes('First-come') ? 'OPEN RESPONSIBILITY · FIRST-COME' : 'INVITATION PENDING'}
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => handleDeleteOrCancelDuty(duty)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            activeOpacity={0.7}
                            style={{ padding: 2 }}
                          >
                            <Trash2 size={15} color="#DC2626" />
                          </TouchableOpacity>
                        </View>

                        {/* Role Title */}
                        <Text style={[styles.dutyRoleTitle, { color: primaryText, fontSize: 17, marginBottom: 4 }]}>
                          {duty.roleTitle}
                        </Text>

                        {/* Event Name + Date Text Right Next to It */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '700', color: pAccent }}>
                            {duty.serviceTitle}
                          </Text>
                          <Text style={{ fontSize: 12, color: secondaryText }}>•</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Calendar size={12} color={secondaryText} />
                            <Text style={{ fontSize: 12.5, fontWeight: '600', color: primaryText }}>
                              {formatDateMonthYear(duty.date)}
                            </Text>
                          </View>
                        </View>

                        {/* Hairline Divider */}
                        <View style={{ height: 1, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9', marginBottom: 10 }} />

                        {/* Call Time, Sanctuary & Notes */}
                        <View style={{ gap: 5, marginBottom: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
                            <Clock size={13} color={pAccent} style={{ marginTop: 2 }} />
                            <Text style={{ fontSize: 12.5, color: secondaryText, flex: 1, lineHeight: 18 }}>
                              Reporting / Call Time: <Text style={{ fontWeight: '700', color: primaryText }}>{formatTimeTo12Hour(duty.callTime)}</Text>
                              {duty.startTime ? ` (Service starts ${formatTimeTo12Hour(duty.startTime)})` : ''}
                            </Text>
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
                            <MapPin size={13} color={secondaryText} style={{ marginTop: 2 }} />
                            <Text style={{ fontSize: 12.5, color: secondaryText, flex: 1, lineHeight: 18 }}>
                              Sanctuary: <Text style={{ fontWeight: '700', color: primaryText }}>{duty.location || 'Church Sanctuary'}</Text>
                              {duty.preacher && duty.preacher.trim().toLowerCase() !== 'bro. y. rajesh' ? ` · Preacher: ${duty.preacher.trim()}` : ''}
                            </Text>
                          </View>

                          {duty.instructions ? (
                            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
                              <Volume2 size={13} color={pAccent} style={{ marginTop: 2 }} />
                              <Text style={{ fontSize: 12.5, color: secondaryText, flex: 1, lineHeight: 18 }}>
                                Notes: <Text style={{ fontWeight: '600', color: primaryText }}>{duty.instructions}</Text>
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {/* 1-Tap Action Row */}
                        <View style={styles.dutyActionRow}>
                          <TouchableOpacity
                            style={[styles.dutyDeclineBtn, { borderColor }]}
                            onPress={() => setSelectedDutyForDecline(duty)}
                            activeOpacity={0.8}
                            disabled={submittingResponse}
                          >
                            <XCircle size={15} color="#DC2626" style={{ marginRight: 6 }} />
                            <Text style={styles.dutyDeclineBtnTxt}>Decline</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.dutyAcceptBtn}
                            onPress={() => handleAcceptDuty(duty)}
                            activeOpacity={0.85}
                            disabled={submittingResponse}
                          >
                            <CheckCircle2 size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                            <Text style={styles.dutyAcceptBtnTxt}>Accept Responsibility</Text>
                          </TouchableOpacity>
                        </View>
                      </LinearGradient>
                    );
                  })}
                </View>
              )}

              {/* SECTION: CONFIRMED UPCOMING DUTIES */}
              <View style={styles.sectionWrap}>
                <Text style={[styles.sectionTitle, { color: primaryText }]}>
                  CONFIRMED UPCOMING SERVICES ({confirmedDuties.length})
                </Text>

                {confirmedDuties.length === 0 && pendingInvitations.length === 0 ? (
                  <View style={[styles.emptyCard, { backgroundColor: cardSurface, borderColor }]}>
                    <Smile size={38} color="#94A3B8" style={{ marginBottom: 10 }} />
                    <Text style={[styles.emptyTitle, { color: primaryText }]}>
                      No Upcoming Responsibilities Scheduled
                    </Text>
                    <Text style={[styles.emptySub, { color: secondaryText }]}>
                      You currently have no scheduled service responsibilities. You will automatically receive a push notification when coordinators publish a service with matching skills.
                    </Text>
                  </View>
                ) : (
                  confirmedDuties.map((duty, cIdx) => {
                    const cPalette = getRunSheetCardPalette(cIdx, isDark);
                    const cAccent = cPalette.accent;
                    return (
                      <LinearGradient
                        key={duty.id}
                        colors={cPalette.gradient}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={{
                          marginBottom: 14,
                          borderRadius: 0,
                          borderLeftWidth: 1,
                          borderLeftColor: cAccent,
                          paddingVertical: 15,
                          paddingLeft: 14,
                          paddingRight: 12,
                          position: 'relative',
                        }}
                      >
                        <LinearGradient
                          pointerEvents="none"
                          colors={[cAccent, `${cAccent}44`, 'rgba(255, 255, 255, 0)']}
                          start={{ x: 0, y: 0.5 }}
                          end={{ x: 1, y: 0.5 }}
                          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1 }}
                        />
                        <LinearGradient
                          pointerEvents="none"
                          colors={[cAccent, `${cAccent}44`, 'rgba(255, 255, 255, 0)']}
                          start={{ x: 0, y: 0.5 }}
                          end={{ x: 1, y: 0.5 }}
                          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 1 }}
                        />

                        {/* Top Row: Plain CONFIRMED Text Left + Delete Icon Right (No Badge, No Date Here) */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <CheckCircle2 size={13} color={cAccent} />
                            <Text style={{ fontSize: 11, fontWeight: '800', color: cAccent, letterSpacing: 0.8 }}>
                              CONFIRMED
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => handleDeleteOrCancelDuty(duty)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            activeOpacity={0.7}
                            style={{ padding: 2 }}
                          >
                            <Trash2 size={15} color="#DC2626" />
                          </TouchableOpacity>
                        </View>

                        {/* Role Title */}
                        <Text style={[styles.dutyRoleTitle, { color: primaryText, fontSize: 17, marginBottom: 4 }]}>
                          {duty.roleTitle}
                        </Text>

                        {/* Event Name + Date Text Right Next to It */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '700', color: cAccent }}>
                            {duty.serviceTitle}
                          </Text>
                          <Text style={{ fontSize: 12, color: secondaryText }}>•</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Calendar size={12} color={secondaryText} />
                            <Text style={{ fontSize: 12.5, fontWeight: '600', color: primaryText }}>
                              {formatDateMonthYear(duty.date)}
                            </Text>
                          </View>
                        </View>

                        {/* Hairline Divider */}
                        <View style={{ height: 1, backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9', marginBottom: 10 }} />

                        <View style={{ gap: 5, marginBottom: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
                            <Clock size={13} color={cAccent} style={{ marginTop: 2 }} />
                            <Text style={{ fontSize: 12.5, color: secondaryText, flex: 1, lineHeight: 18 }}>
                              Reporting Call Time: <Text style={{ fontWeight: '700', color: primaryText }}>{formatTimeTo12Hour(duty.callTime)}</Text>
                              {duty.startTime ? ` (Service: ${formatTimeTo12Hour(duty.startTime)}${duty.endTime ? ` - ${formatTimeTo12Hour(duty.endTime)}` : ''})` : ''}
                            </Text>
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
                            <MapPin size={13} color={secondaryText} style={{ marginTop: 2 }} />
                            <Text style={{ fontSize: 12.5, color: secondaryText, flex: 1, lineHeight: 18 }}>
                              Location: <Text style={{ fontWeight: '700', color: primaryText }}>{duty.location || 'Church Sanctuary'}</Text>
                              {duty.preacher && duty.preacher.trim().toLowerCase() !== 'bro. y. rajesh' ? ` · Preacher: ${duty.preacher.trim()}` : ''}
                            </Text>
                          </View>
                        </View>

                        {/* Actions Row: Setlist & Cancel/Delete Duty */}
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                          {duty.setlist?.length > 0 && (
                            <TouchableOpacity
                              style={[styles.viewSetlistBtn, { flex: 1, marginTop: 0 }]}
                              onPress={() => {
                                setSelectedPlanId(duty.serviceId);
                                setActiveTab('roster');
                              }}
                              activeOpacity={0.8}
                            >
                              <Music size={13} color="#2563EB" style={{ marginRight: 6 }} />
                              <Text style={styles.viewSetlistBtnTxt}>
                                {duty.setlist.length} Songs in Roster
                              </Text>
                              <ChevronRight size={14} color="#2563EB" />
                            </TouchableOpacity>
                          )}

                          <TouchableOpacity
                            style={{ flex: duty.setlist?.length > 0 ? 0.9 : 1 }}
                            onPress={() => handleDeleteOrCancelDuty(duty)}
                            activeOpacity={0.8}
                          >
                            {/* Outer 1px Gradient Border Shell: Crisp Rounded Left Border Fading Right into Theme BG */}
                            <LinearGradient
                              colors={
                                isDark
                                  ? ['#F87171', 'rgba(248, 113, 113, 0.35)', 'rgba(0, 0, 0, 0)']
                                  : ['#DC2626', 'rgba(220, 38, 38, 0.32)', 'rgba(255, 255, 255, 0)']
                              }
                              start={{ x: 0, y: 0.5 }}
                              end={{ x: 1, y: 0.5 }}
                              style={{
                                borderRadius: 999,
                                padding: 1,
                              }}
                            >
                              {/* Inner Pill Fill Fading Smoothly into Black (Dark) / White (Light) on Right */}
                              <LinearGradient
                                colors={
                                  isDark
                                    ? ['#3B1218', '#1F0A0E', screenBg]
                                    : ['#FEE2E2', '#FEF2F2', '#FFFFFF']
                                }
                                start={{ x: 0, y: 0.5 }}
                                end={{ x: 1, y: 0.5 }}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: 999,
                                  paddingVertical: 9,
                                  paddingHorizontal: 14,
                                }}
                              >
                                <Trash2 size={13.5} color={isDark ? '#FCA5A5' : '#DC2626'} style={{ marginRight: 6 }} />
                                <Text
                                  style={[
                                    styles.cancelDutyBtnTxt,
                                    { color: isDark ? '#FCA5A5' : '#DC2626' },
                                  ]}
                                >
                                  Cancel Responsibility
                                </Text>
                              </LinearGradient>
                            </LinearGradient>
                          </TouchableOpacity>
                        </View>
                      </LinearGradient>
                    );
                  })
                )}
              </View>

              {/* SECTION: BLOCKOUT / UNAVAILABILITY DATES */}
              <View style={[styles.sectionWrap, { marginTop: 24 }]}>
                <View style={styles.availTopRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.sectionTitle, { color: primaryText }]}>
                      MY BLOCKOUT DATES ({blockouts.length})
                    </Text>
                    <Text style={[styles.pendingSectionSub, { color: secondaryText }]}>
                      Mark dates when you are traveling or unavailable so coordinators don't schedule you.
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.addBlockoutBtn, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]}
                    onPress={() => setShowAddBlockoutModal(true)}
                    activeOpacity={0.85}
                  >
                    <Plus size={14} color={isDark ? '#000000' : '#FFFFFF'} style={{ marginRight: 4 }} />
                    <Text style={[styles.addBlockoutBtnTxt, { color: isDark ? '#000000' : '#FFFFFF' }]}>Add Date</Text>
                  </TouchableOpacity>
                </View>

                {blockouts.length === 0 ? (
                  <View style={[styles.emptyCard, { backgroundColor: cardSurface, borderColor, paddingVertical: 18 }]}>
                    <CalendarX size={28} color="#94A3B8" style={{ marginBottom: 8 }} />
                    <Text style={[styles.emptyTitle, { color: primaryText, fontSize: 14 }]}>
                      No Blockout Dates Set
                    </Text>
                    <Text style={[styles.emptySub, { color: secondaryText, fontSize: 11 }]}>
                      You are currently marked as available for upcoming services.
                    </Text>
                  </View>
                ) : (
                  blockouts.map((b, idx) => (
                    <View
                      key={`${b.date}_${idx}`}
                      style={[styles.blockoutCard, { backgroundColor: cardSurface, borderColor }]}
                    >
                      <View style={styles.blockoutDateBox}>
                        <CalendarX size={16} color="#DC2626" style={{ marginRight: 8 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.blockoutDateTxt, { color: primaryText }]}>
                            {b.date}
                          </Text>
                          <Text style={[styles.blockoutReasonTxt, { color: secondaryText }]}>
                            {b.reason || 'Personal blockout'}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={styles.deleteBlockoutBtn}
                        onPress={() => handleRemoveBlockout(b.date)}
                        activeOpacity={0.8}
                      >
                        <Trash2 size={16} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {/* ── MODAL: DECLINE REASON SELECTOR ── */}
      <Modal visible={!!selectedDutyForDecline} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: cardSurface }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: primaryText }]}>
                  Decline Service Responsibility
                </Text>
                <Text style={[styles.modalSub, { color: secondaryText }]}>
                  {selectedDutyForDecline?.roleTitle} · {selectedDutyForDecline?.date}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedDutyForDecline(null)}>
                <X size={20} color={secondaryText} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.fieldLabel, { color: primaryText, marginTop: 12 }]}>
              Please select a reason:
            </Text>

            {DECLINE_REASONS.map((reason) => (
              <TouchableOpacity
                key={reason}
                style={[
                  styles.reasonOption,
                  declineReason === reason && styles.reasonOptionSelected,
                ]}
                onPress={() => setDeclineReason(reason)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.radioCircle,
                    declineReason === reason && styles.radioCircleActive,
                  ]}
                />
                <Text
                  style={[
                    styles.reasonTxt,
                    { color: primaryText },
                    declineReason === reason && { fontWeight: '700' },
                  ]}
                >
                  {reason}
                </Text>
              </TouchableOpacity>
            ))}

            {declineReason === 'Other personal reason' && (
              <TextInput
                style={[styles.customReasonInput, { borderColor, color: primaryText }]}
                placeholder="Explain reason briefly..."
                placeholderTextColor={secondaryText}
                value={customDeclineReason}
                onChangeText={setCustomDeclineReason}
              />
            )}

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { borderColor }]}
                onPress={() => setSelectedDutyForDecline(null)}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalCancelBtnTxt, { color: primaryText }]}>Keep Responsibility</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalConfirmDeclineBtn}
                onPress={handleConfirmDecline}
                activeOpacity={0.85}
                disabled={submittingResponse}
              >
                {submittingResponse ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmDeclineBtnTxt}>Confirm Decline</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── MODAL: LYRICS & PRACTICE SHEET ── */}
      <Modal visible={showLyricsModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.lyricsSheet, { backgroundColor: cardSurface }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 4 }}>
                  <View style={styles.songKeyPill}>
                    <Text style={styles.songKeyPillTxt}>Key {selectedSongForLyrics?.key || 'G'}</Text>
                  </View>
                  <View style={styles.songBpmPill}>
                    <Text style={styles.songBpmPillTxt}>
                      {selectedSongForLyrics?.tempo ? `${selectedSongForLyrics.tempo} BPM` : '120 BPM'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.lyricsModalTitle, { color: primaryText }]}>
                  {selectedSongForLyrics?.title}
                </Text>
                {selectedSongForLyrics?.titleTe ? (
                  <Text style={[styles.lyricsModalSub, { color: secondaryText }]}>
                    {selectedSongForLyrics.titleTe}
                  </Text>
                ) : null}
              </View>

              <TouchableOpacity onPress={() => setShowLyricsModal(false)}>
                <X size={22} color={secondaryText} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              {selectedSongForLyrics?.lyricsTe ? (
                <View style={styles.lyricsBlock}>
                  <Text style={styles.lyricsBlockHeading}>TELUGU LYRICS · సాహిత్యం</Text>
                  <Text style={[styles.lyricsTeTxt, { color: primaryText }]}>
                    {selectedSongForLyrics.lyricsTe}
                  </Text>
                </View>
              ) : null}

              {selectedSongForLyrics?.lyricsEn ? (
                <View style={styles.lyricsBlock}>
                  <Text style={styles.lyricsBlockHeading}>ENGLISH / TRANSLITERATION</Text>
                  <Text style={[styles.lyricsEnTxt, { color: primaryText }]}>
                    {selectedSongForLyrics.lyricsEn}
                  </Text>
                </View>
              ) : null}

              {!selectedSongForLyrics?.lyricsTe && !selectedSongForLyrics?.lyricsEn && (
                <View style={styles.noLyricsWrap}>
                  <BookOpen size={36} color="#94A3B8" style={{ marginBottom: 10 }} />
                  <Text style={[styles.emptyTitle, { color: primaryText }]}>
                    No Lyrics Uploaded
                  </Text>
                  <Text style={[styles.emptySub, { color: secondaryText }]}>
                    Lyrics have not been uploaded for this song yet.
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── MODAL: ADD BLOCKOUT DATE ── */}
      <Modal visible={showAddBlockoutModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: cardSurface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: primaryText }]}>Add Blockout Date</Text>
              <TouchableOpacity onPress={() => setShowAddBlockoutModal(false)}>
                <X size={20} color={secondaryText} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.fieldLabel, { color: primaryText, marginTop: 12 }]}>
              Unavailable Date (YYYY-MM-DD)
            </Text>
            <TextInput
              style={[styles.inputBox, { borderColor, color: primaryText }]}
              placeholder="e.g. 2026-11-15"
              placeholderTextColor={secondaryText}
              value={newBlockoutDate}
              onChangeText={setNewBlockoutDate}
            />

            <Text style={[styles.fieldLabel, { color: primaryText, marginTop: 10 }]}>
              Reason (Optional)
            </Text>
            <TextInput
              style={[styles.inputBox, { borderColor, color: primaryText }]}
              placeholder="e.g. Family wedding / Traveling"
              placeholderTextColor={secondaryText}
              value={newBlockoutReason}
              onChangeText={setNewBlockoutReason}
            />

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { borderColor }]}
                onPress={() => setShowAddBlockoutModal(false)}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalCancelBtnTxt, { color: primaryText }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={handleSaveBlockout}
                activeOpacity={0.85}
                disabled={savingBlockout}
              >
                {savingBlockout ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSaveBtnTxt}>Save Blockout</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1.2,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  pendingBadgeHeader: {
    backgroundColor: '#D97706',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pendingBadgeHeaderTxt: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },

  // ── Glassmorphism Circle-Badge Segmented Control Tabs ──
  segmentGlassOuter: {
    borderRadius: 999,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 4,
  },
  segmentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    padding: 5,
    gap: 5,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    gap: 6,
  },
  segmentBtnActive: {
    elevation: 3,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  segmentBtnTxt: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  segmentBadge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
  },

  // ── Tabs Bar (Legacy fallback) ──
  tabsBarWrapper: {
    borderBottomWidth: 1,
  },
  tabsScroll: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginRight: 8,
    borderWidth: 1,
  },
  tabBtnTxt: {
    fontSize: 12.5,
    fontWeight: '700',
  },

  // ── Content ──
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingTxt: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
  },
  scrollContent: {
    padding: 16,
  },
  sectionWrap: {
    marginBottom: 20,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  pendingSectionTitle: {
    color: '#D97706',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  pendingSectionSub: {
    fontSize: 12,
    marginBottom: 12,
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 10,
  },

  // ── Pending Duty Card ──
  pendingDutyCard: {
    borderRadius: 0,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 14,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  pendingDutyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D97706',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pendingPillTxt: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  dutyDateTxt: {
    fontSize: 12,
    fontWeight: '700',
  },
  dutyRoleTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  dutyServiceTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 10,
  },
  dutyMetaBox: {
    backgroundColor: 'rgba(0,0,0,0.03)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  dutyMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dutyMetaLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginRight: 6,
  },
  dutyMetaVal: {
    fontSize: 12.5,
    fontWeight: '700',
    flex: 1,
  },
  rehearsalMiniBox: {
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  rehearsalMiniHeading: {
    color: '#2563EB',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  rehearsalMiniTxt: {
    color: '#1E40AF',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
  },
  dutyActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dutyDeclineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  dutyDeclineBtnTxt: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '800',
  },
  dutyAcceptBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    paddingVertical: 11,
    borderRadius: 10,
  },
  dutyAcceptBtnTxt: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  // ── Confirmed Duty Card ──
  confirmedDutyCard: {
    borderRadius: 0,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  confirmedTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  confirmedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  confirmedTagTxt: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  viewSetlistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 10,
  },
  viewSetlistBtnTxt: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  cancelDutyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  cancelDutyBtnTxt: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '700',
  },

  // ── Practice Songs ──
  songCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  songCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  songKeyPill: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  songKeyPillTxt: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  songBpmPill: {
    backgroundColor: '#475569',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  songBpmPillTxt: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  songTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  songTitleTe: {
    fontSize: 12,
    marginTop: 1,
  },
  songCardBottom: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  songMetaTxt: {
    fontSize: 11,
  },
  songServiceTxt: {
    fontSize: 11,
    fontWeight: '700',
  },

  // ── Availability ──
  availTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  addBlockoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addBlockoutBtnTxt: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  blockoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  blockoutDateBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  blockoutDateTxt: {
    fontSize: 14,
    fontWeight: '800',
  },
  blockoutReasonTxt: {
    fontSize: 11.5,
    marginTop: 1,
  },
  deleteBlockoutBtn: {
    padding: 8,
  },

  // ── Empty Card ──
  emptyCard: {
    borderRadius: 0,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },

  // ── Modals ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  lyricsSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    height: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  reasonOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 6,
  },
  reasonOptionSelected: {
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#94A3B8',
    marginRight: 10,
  },
  radioCircleActive: {
    borderColor: '#DC2626',
    backgroundColor: '#DC2626',
  },
  reasonTxt: {
    fontSize: 13,
  },
  customReasonInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    marginTop: 6,
    marginBottom: 10,
  },
  inputBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 12,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  modalCancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalCancelBtnTxt: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalConfirmDeclineBtn: {
    flex: 1.2,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  modalConfirmDeclineBtnTxt: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  modalSaveBtn: {
    flex: 1.2,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  modalSaveBtnTxt: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  // ── Lyrics Sheet Modal Content ──
  lyricsModalTitle: {
    fontSize: 18,
    fontWeight: '900',
  },
  lyricsModalSub: {
    fontSize: 13,
    marginTop: 2,
  },
  lyricsBlock: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#CBD5E1',
  },
  lyricsBlockHeading: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  lyricsTeTxt: {
    fontSize: 15,
    lineHeight: 26,
    fontWeight: '600',
  },
  lyricsEnTxt: {
    fontSize: 14.5,
    lineHeight: 24,
    fontWeight: '500',
  },
  noLyricsWrap: {
    padding: 30,
    alignItems: 'center',
  },

  // ── Full Service Roster View ──
  servicePickerChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 6,
  },
  servicePickerChipTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  servicePickerChipDate: {
    fontSize: 10.5,
    marginTop: 2,
  },
  rosterServiceBanner: {
    borderRadius: 0,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  rosterBannerTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#10B981',
  },
  rosterBannerDate: {
    fontSize: 12,
    fontWeight: '700',
  },
  rosterBannerTitle: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginTop: 2,
  },
  personalCalloutBox: {
    borderRadius: 0,
    borderWidth: 1,
    padding: 12,
    marginTop: 12,
  },
  rosterSectionCard: {
    borderRadius: 0,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  bandMemberPill: {
    width: '48.5%',
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 0,
    marginBottom: 8,
  },
  runSheetItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  categoryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  categoryBadgeTxt: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  runSheetProgramTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  setlistSongCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  songTitleTxt: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  songSubTxt: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  viewLyricsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
});

