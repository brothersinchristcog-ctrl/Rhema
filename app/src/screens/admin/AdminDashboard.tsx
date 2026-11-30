import React, { useContext, useMemo, useRef, useLayoutEffect, useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  StatusBar,
  Platform,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  RadialGradient,
  Stop,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import {
  LogOut,
  Smartphone,
  ChevronRight,
  Heart,
} from 'lucide-react-native';
import { useChurch } from '../../context/ChurchContext';
import { AdminTabContext } from '../../context/AdminTabContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme, FONT_STYLE_OPTIONS } from '../../context/ThemeContext';
import { AdminMatrimonyCounts, matrimonyApi } from '../../modules/matrimony';
import { CachedImage } from '../../components/CachedImage';
import {
  makeScopedCacheKey,
  getInstantMemory,
  readInstantCache,
  writeInstantCache,
} from '../../utils/instantCache';

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

interface SectionConfig {
  id: string;
  title: string;
  tabNames: string[];
  accent: string;
  accentDark: string;
  gradientLight: readonly [string, string, string];
  gradientDark: readonly [string, string, string];
  watermarkLight: string;
  watermarkDark: string;
  dividerLight: string;
  dividerDark: string;
}

// ── Categorized Editorial Sections with Exact Color Palettes ──
const SECTIONS: SectionConfig[] = [
  {
    id: 'ministry',
    title: 'Ministry & Word',
    tabNames: ['Promises', 'Daily Verses', 'Sermons', 'Songs', 'Bible Quiz', 'Kids Ministry'],
    accent: '#0D9488',
    accentDark: '#2DD4BF',
    gradientLight: ['#D5F5F0', '#EFFCF9', '#FFFFFF'],
    gradientDark: ['#0F2927', '#0D1B1A', '#0B0C10'],
    watermarkLight: 'rgba(13, 148, 136, 0.22)',
    watermarkDark: 'rgba(45, 212, 191, 0.14)',
    dividerLight: 'rgba(13, 148, 136, 0.13)',
    dividerDark: 'rgba(45, 212, 191, 0.14)',
  },
  {
    id: 'people',
    title: 'People &\nFellowship',
    tabNames: ['Members', 'Attendance', 'Prayers', 'Testimonies', 'Care Cells', 'Baptism', 'Volunteer Management', 'Approvals'],
    accent: '#7C3AED',
    accentDark: '#A78BFA',
    gradientLight: ['#ECE6FF', '#F6F3FF', '#FFFFFF'],
    gradientDark: ['#1E1633', '#151224', '#0B0C10'],
    watermarkLight: 'rgba(124, 58, 237, 0.18)',
    watermarkDark: 'rgba(167, 139, 250, 0.14)',
    dividerLight: 'rgba(124, 58, 237, 0.12)',
    dividerDark: 'rgba(167, 139, 250, 0.14)',
  },
  {
    id: 'events',
    title: 'Services & Events',
    tabNames: ['Events', 'Schedule', 'Service Roster', 'Pastor Event'],
    accent: '#D97706',
    accentDark: '#FBBF24',
    gradientLight: ['#FDEBD3', '#FEF6EB', '#FFFFFF'],
    gradientDark: ['#2B1E0E', '#1C150D', '#0B0C10'],
    watermarkLight: 'rgba(217, 119, 6, 0.20)',
    watermarkDark: 'rgba(251, 191, 36, 0.14)',
    dividerLight: 'rgba(217, 119, 6, 0.14)',
    dividerDark: 'rgba(251, 191, 36, 0.14)',
  },
  {
    id: 'finance',
    title: 'Finance &\nCelebrations',
    tabNames: ['Donations', 'Expense', 'Celebrations'],
    accent: '#059669',
    accentDark: '#34D399',
    gradientLight: ['#D7F5E5', '#EEFBF4', '#FFFFFF'],
    gradientDark: ['#0F291E', '#0D1C16', '#0B0C10'],
    watermarkLight: 'rgba(5, 150, 105, 0.20)',
    watermarkDark: 'rgba(52, 211, 153, 0.14)',
    dividerLight: 'rgba(5, 150, 105, 0.13)',
    dividerDark: 'rgba(52, 211, 153, 0.14)',
  },
  {
    id: 'media',
    title: 'Media &\nCommunications',
    tabNames: ['Notifications', 'WhatsApp', 'Gallery', 'Online Meetings'],
    accent: '#2563EB',
    accentDark: '#60A5FA',
    gradientLight: ['#DCEBFF', '#F0F7FF', '#FFFFFF'],
    gradientDark: ['#111F38', '#0E1626', '#0B0C10'],
    watermarkLight: 'rgba(37, 99, 235, 0.18)',
    watermarkDark: 'rgba(96, 165, 250, 0.14)',
    dividerLight: 'rgba(37, 99, 235, 0.12)',
    dividerDark: 'rgba(96, 165, 250, 0.14)',
  },
  {
    id: 'system',
    title: 'Church\nManagement',
    tabNames: ['Church Branches', 'Church Settings', 'Support Team', 'App Admin'],
    accent: '#475569',
    accentDark: '#94A3B8',
    gradientLight: ['#E5EBF1', '#F3F6F9', '#FFFFFF'],
    gradientDark: ['#1B2028', '#13161C', '#0B0C10'],
    watermarkLight: 'rgba(71, 85, 105, 0.16)',
    watermarkDark: 'rgba(148, 163, 184, 0.14)',
    dividerLight: 'rgba(71, 85, 105, 0.13)',
    dividerDark: 'rgba(148, 163, 184, 0.15)',
  },
];

const FALLBACK_SECTION_STYLE: Omit<SectionConfig, 'id' | 'title' | 'tabNames'> = {
  accent: '#BE185D',
  accentDark: '#F472B6',
  gradientLight: ['#FCE7F3', '#FDF2F8', '#FFFFFF'],
  gradientDark: ['#2B1222', '#1C0F18', '#0B0C10'],
  watermarkLight: 'rgba(190, 24, 93, 0.17)',
  watermarkDark: 'rgba(244, 114, 182, 0.14)',
  dividerLight: 'rgba(190, 24, 93, 0.12)',
  dividerDark: 'rgba(244, 114, 182, 0.14)',
};

// Omit duplicate creation screens per user request
const EXCLUDED_TAB_NAMES = [
  'Dashboard',
  'New Promise',
  'New Sermon',
  'New Event',
  'New Online Meeting',
  'Rhema Matrimony',
];

const padTwo = (n: number) => (n < 10 ? `0${n}` : `${n}`);

export default function AdminDashboard({ navigation, allTabs = [] }: any) {
  const { setActiveTab, dashboardScrollY, getDashboardScrollY, setDashboardScrollY } = useContext(AdminTabContext);
  const { member, user, signOut, setViewMode, isSuperAdminUser, canAccessAdminModule } = useAuth();
  const canAccessMatrimony = canAccessAdminModule('matrimony');
  const { activeChurch } = useChurch();
  const { isDark, fontStyle, scaleFont } = useTheme();

  const countsCacheKey = useMemo(
    () => makeScopedCacheKey('admin_dashboard_matrimony_v1', activeChurch?.id, user?.uid),
    [activeChurch?.id, user?.uid]
  );
  const initialMatrimonyCounts = useMemo(
    () => getInstantMemory<AdminMatrimonyCounts>(countsCacheKey),
    [countsCacheKey]
  );

  const appFontFamily =
    FONT_STYLE_OPTIONS.find((o) => o.id === fontStyle)?.family ||
    (Platform.OS === 'ios' ? 'System' : 'sans-serif');

  const screenBg = isDark ? '#0B0C10' : '#FFFFFF';
  const primaryText = isDark ? '#F8FAFC' : '#0F172A';
  const itemTextColor = isDark ? '#E2E8F0' : '#1E293B';
  const secondaryText = isDark ? '#94A3B8' : '#64748B';

  const scrollRef = useRef<ScrollView>(null);

  useLayoutEffect(() => {
    const savedY = getDashboardScrollY ? getDashboardScrollY() : dashboardScrollY || 0;
    if (savedY && scrollRef.current) {
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: savedY, animated: false });
      }, 0);
    }
  }, [getDashboardScrollY]);

  const handleScroll = (event: any) => {
    const y = event.nativeEvent.contentOffset.y;
    if (setDashboardScrollY) setDashboardScrollY(y);
  };

  // Map every active tab by name
  const validTabsMap = useMemo(() => {
    const map = new Map<string, any>();
    allTabs.forEach((tab: any, index: number) => {
      if (!EXCLUDED_TAB_NAMES.includes(tab.name)) {
        map.set(tab.name, { ...tab, index });
      }
    });
    return map;
  }, [allTabs]);

  const { width: windowWidth } = useWindowDimensions();
  const isSmallDevice = windowWidth < 375;
  const horizontalPadding = isSmallDevice ? 18 : 22;

  const fullName = member?.name || user?.displayName || 'Administrator';

  const isFocused = useIsFocused();
  const [matrimonyCounts, setMatrimonyCounts] = useState<AdminMatrimonyCounts | null>(initialMatrimonyCounts);
  const [seedingTestUsers, setSeedingTestUsers] = useState(false);
  const [deletingTestUsers, setDeletingTestUsers] = useState(false);
  const lastCountsFetchAtRef = useRef<number>(0);

  const loadMatrimonyCounts = useCallback(
    async (force = false) => {
      if (
        !force &&
        lastCountsFetchAtRef.current > 0 &&
        Date.now() - lastCountsFetchAtRef.current < 90 * 1000
      ) {
        return;
      }
      try {
        const res = await matrimonyApi.getAdminDashboard();
        lastCountsFetchAtRef.current = Date.now();
        if (res?.counts) {
          setMatrimonyCounts(res.counts);
          writeInstantCache(countsCacheKey, res.counts).catch(() => {});
        }
      } catch (err: any) {
        console.warn('AdminDashboard matrimony counts error:', err?.code, err?.message);
      }
    },
    [countsCacheKey]
  );

  const handleAdd30TestUsers = () => {
    if (seedingTestUsers || deletingTestUsers) return;
    Alert.alert(
      'Add 30 Test Users',
      'Create 30 synthetic test accounts (15 Men and 15 Women) with complete Rhema Member and Rhema Matrimony profiles?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Create 30 Users',
          onPress: async () => {
            setSeedingTestUsers(true);
            try {
              const res = await matrimonyApi.seedTestUsers();
              await loadMatrimonyCounts(true);
              Alert.alert(
                'Test Users Created',
                `Added ${res.createdCount} test users (${res.maleCount} Men, ${res.femaleCount} Women) to Rhema & Rhema Matrimony.`
              );
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Unable to create test users.');
            } finally {
              setSeedingTestUsers(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteTestUsers = () => {
    if (seedingTestUsers || deletingTestUsers) return;
    Alert.alert(
      'Delete Test Users',
      'Remove all synthetic test users from Rhema & Rhema Matrimony? Real user accounts will NOT be affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Test Users',
          style: 'destructive',
          onPress: async () => {
            setDeletingTestUsers(true);
            try {
              const res = await matrimonyApi.deleteTestUsers();
              await loadMatrimonyCounts(true);
              Alert.alert(
                'Test Users Deleted',
                res.deletedCount > 0
                  ? `Removed ${res.deletedCount} test user accounts.`
                  : 'No synthetic test users were found.'
              );
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Unable to delete test users.');
            } finally {
              setDeletingTestUsers(false);
            }
          },
        },
      ]
    );
  };

  useEffect(() => {
    let active = true;
    const mem = getInstantMemory<AdminMatrimonyCounts>(countsCacheKey);
    if (mem) {
      setMatrimonyCounts(mem);
    } else {
      readInstantCache<AdminMatrimonyCounts>(countsCacheKey).then((cached) => {
        if (active && cached?.data) {
          setMatrimonyCounts(cached.data);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [countsCacheKey]);

  useEffect(() => {
    if (isFocused && canAccessMatrimony) {
      loadMatrimonyCounts(false);
    }
  }, [isFocused, canAccessMatrimony, loadMatrimonyCounts]);

  const matrimonyTabIndex = useMemo(
    () => allTabs.findIndex((t: any) => t.name === 'Rhema Matrimony'),
    [allTabs]
  );

  const handleOpenMatrimony = () => {
    if (matrimonyTabIndex !== -1) {
      setActiveTab(matrimonyTabIndex);
    }
  };

  const handleSwitchToMemberView = () => {
    setViewMode('member');
    try {
      if (navigation?.navigate) {
        navigation.navigate('Tabs');
      }
    } catch (_) {}
  };

  // Build ordered visible sections + guaranteed fallback section so NO button is ever missed
  const renderedSections = useMemo(() => {
    const renderedNames = new Set<string>();
    const list: Array<{ config: SectionConfig; tabs: any[] }> = [];

    SECTIONS.forEach((sec) => {
      const sectionTabs = sec.tabNames
        .map((name) => {
          const tab = validTabsMap.get(name);
          if (tab) renderedNames.add(name);
          return tab;
        })
        .filter(Boolean);

      if (sectionTabs.length > 0) {
        list.push({ config: sec, tabs: sectionTabs });
      }
    });

    const unrenderedTabs: any[] = [];
    validTabsMap.forEach((tab, name) => {
      if (!renderedNames.has(name)) {
        unrenderedTabs.push(tab);
      }
    });

    if (unrenderedTabs.length > 0) {
      list.push({
        config: {
          id: 'additional',
          title: 'Additional\nModules',
          tabNames: [],
          ...FALLBACK_SECTION_STYLE,
        },
        tabs: unrenderedTabs,
      });
    }

    return list;
  }, [validTabsMap]);

  const heroTitleSize = isSmallDevice ? 30 : 34;
  const heroSvgHeight = Math.round(heroTitleSize * 1.24);
  const heroSvgWidth = Math.max(windowWidth - horizontalPadding * 2, 220);

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={screenBg}
      />

      <ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={64}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        bounces={true}
      >
        {/* Over-scroll cover above 0 */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -800,
            left: 0,
            right: 0,
            height: 800,
            backgroundColor: screenBg,
          }}
        />

        {/* ── Top Editorial Hero Section with Soft Radial Ambient Glows ── */}
        <View style={[styles.heroSection, { paddingHorizontal: horizontalPadding }]}>
          {/* Ambient radial glow layer (golden top-right + lavender mid-left) */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%" preserveAspectRatio="none">
              <Defs>
                <RadialGradient id="goldGlow" cx="88%" cy="16%" r="52%" fx="88%" fy="16%">
                  <Stop offset="0%" stopColor={isDark ? '#F59E0B' : '#FCD34D'} stopOpacity={isDark ? '0.22' : '0.42'} />
                  <Stop offset="55%" stopColor={isDark ? '#D97706' : '#FDE68A'} stopOpacity={isDark ? '0.08' : '0.16'} />
                  <Stop offset="100%" stopColor={screenBg} stopOpacity="0" />
                </RadialGradient>
                <RadialGradient id="lavenderGlow" cx="12%" cy="56%" r="54%" fx="12%" fy="56%">
                  <Stop offset="0%" stopColor={isDark ? '#8B5CF6' : '#C4B5FD'} stopOpacity={isDark ? '0.20' : '0.32'} />
                  <Stop offset="55%" stopColor={isDark ? '#7C3AED' : '#DDD6FE'} stopOpacity={isDark ? '0.07' : '0.12'} />
                  <Stop offset="100%" stopColor={screenBg} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#goldGlow)" />
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#lavenderGlow)" />
            </Svg>
          </View>

          {/* Top Row: Circular Church Logo + Church Name/Tagline + Member View Quick-Switch */}
          <View style={styles.heroTopRow}>
            <View
              style={[
                styles.heroLogoRing,
                {
                  backgroundColor: isDark ? '#27272A' : '#F97316',
                  borderColor: isDark ? '#3F3F46' : 'rgba(255,255,255,0.85)',
                },
              ]}
            >
              {activeChurch?.theme?.logoUrl ? (
                <CachedImage
                  source={{ uri: activeChurch.theme.logoUrl }}
                  style={styles.heroLogoImg}
                  resizeMode="cover"
                />
              ) : (
                <Image
                  source={require('../../../assets/logo.png')}
                  style={styles.heroLogoImg}
                  resizeMode="cover"
                />
              )}
            </View>

            <View style={styles.heroTextCol}>
              <Text
                style={[
                  styles.heroChurchName,
                  {
                    color: primaryText,
                    fontSize: scaleFont(isSmallDevice ? 14 : 15),
                    fontFamily: appFontFamily,
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                {activeChurch?.name || 'Rhema Global Ministries'}
              </Text>
              <Text
                style={[
                  styles.heroTagline,
                  {
                    color: secondaryText,
                    fontSize: scaleFont(10.5),
                    fontFamily: appFontFamily,
                  },
                ]}
                numberOfLines={1}
              >
                {activeChurch?.tagline || 'Transforming Lives Through The Word'}
              </Text>
            </View>

            {/* Quick Switch to Member View */}
            <TouchableOpacity
              style={[
                styles.quickSwitchBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.72)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.08)',
                },
              ]}
              onPress={handleSwitchToMemberView}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Smartphone size={17} color={isDark ? '#FCD34D' : '#0F172A'} strokeWidth={2.1} />
            </TouchableOpacity>
          </View>

          {/* Left-Aligned Editorial Title Block: "Admin" + Gradient Italic "Dashboard" */}
          <View style={styles.heroTitleBlock}>
            <Text
              style={[
                styles.heroTitleTop,
                {
                  color: primaryText,
                  fontFamily: appFontFamily,
                  fontSize: heroTitleSize,
                  lineHeight: Math.round(heroTitleSize * 1.12),
                },
              ]}
            >
              Admin
            </Text>

            <View style={{ height: heroSvgHeight, marginTop: -2 }}>
              <Svg width={heroSvgWidth} height={heroSvgHeight}>
                <Defs>
                  <SvgLinearGradient id="dashboardTitleGrad" x1="0%" y1="0%" x2="72%" y2="0%">
                    <Stop offset="0%" stopColor="#7C3AED" />
                    <Stop offset="48%" stopColor="#DB2777" />
                    <Stop offset="100%" stopColor="#EA580C" />
                  </SvgLinearGradient>
                </Defs>
                <SvgText
                  fill="url(#dashboardTitleGrad)"
                  fontFamily={appFontFamily}
                  fontSize={heroTitleSize}
                  fontWeight="700"
                  fontStyle="italic"
                  x="0"
                  y={Math.round(heroTitleSize * 0.96)}
                >
                  Dashboard
                </SvgText>
              </Svg>
            </View>

            <Text
              style={[
                styles.welcomeLine,
                {
                  color: isDark ? '#94A3B8' : '#64748B',
                  fontFamily: appFontFamily,
                  fontSize: scaleFont(12.5),
                },
              ]}
            >
              Welcome back,{' '}
              <Text
                style={[
                  styles.welcomeName,
                  { color: isDark ? '#FDBA74' : '#B44B3A' },
                ]}
              >
                {fullName}
              </Text>
            </Text>
          </View>

          {/* ── Rhema Matrimony Featured Card ── */}
          {matrimonyTabIndex !== -1 && (
            <View
              style={[
                styles.matrimonyCard,
                {
                  backgroundColor: isDark ? '#18131A' : '#FFF9FA',
                  borderColor: isDark ? 'rgba(244, 63, 94, 0.28)' : '#FBCFE8',
                  shadowColor: isDark ? '#000000' : '#E11D48',
                },
              ]}
            >
              <TouchableOpacity onPress={handleOpenMatrimony} activeOpacity={0.85}>
                {/* Header Row */}
                <View style={styles.matrimonyHeaderRow}>
                  <View
                    style={[
                      styles.matrimonyHeartBox,
                      {
                        backgroundColor: isDark ? 'rgba(244, 63, 94, 0.16)' : '#FCE7EC',
                      },
                    ]}
                  >
                    <Heart
                      size={18}
                      color={isDark ? '#FB7185' : '#0F172A'}
                      fill={isDark ? '#FB7185' : '#0F172A'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.matrimonyTitle,
                        {
                          color: primaryText,
                          fontFamily: appFontFamily,
                          fontSize: scaleFont(14.5),
                        },
                      ]}
                    >
                      Rhema Matrimony
                    </Text>
                    <Text
                      style={[
                        styles.matrimonySubtitle,
                        {
                          color: secondaryText,
                          fontFamily: appFontFamily,
                          fontSize: scaleFont(11),
                        },
                      ]}
                    >
                      Review & verify member profiles
                    </Text>
                  </View>
                  <ChevronRight size={17} color={isDark ? '#94A3B8' : '#334155'} strokeWidth={2.4} />
                </View>

                {/* 4-Column Clean Stats Row */}
                <View style={styles.matrimonyStatsRow}>
                  <View style={styles.matrimonyStatCol}>
                    <Text style={[styles.matrimonyStatLabel, { color: secondaryText, fontFamily: appFontFamily }]}>
                      Profiles
                    </Text>
                    <Text style={[styles.matrimonyStatValue, { color: primaryText, fontFamily: appFontFamily }]}>
                      {matrimonyCounts?.total ?? '—'}
                    </Text>
                  </View>

                  <View style={styles.matrimonyStatCol}>
                    <Text style={[styles.matrimonyStatLabel, { color: secondaryText, fontFamily: appFontFamily }]}>
                      Verified
                    </Text>
                    <Text style={[styles.matrimonyStatValue, { color: '#059669', fontFamily: appFontFamily }]}>
                      {matrimonyCounts?.verified ?? '—'}
                    </Text>
                  </View>

                  <View style={styles.matrimonyStatCol}>
                    <Text style={[styles.matrimonyStatLabel, { color: secondaryText, fontFamily: appFontFamily }]}>
                      Pending
                    </Text>
                    <Text style={[styles.matrimonyStatValue, { color: '#D97706', fontFamily: appFontFamily }]}>
                      {matrimonyCounts?.pending ?? '—'}
                    </Text>
                  </View>

                  <View style={styles.matrimonyStatCol}>
                    <Text style={[styles.matrimonyStatLabel, { color: secondaryText, fontFamily: appFontFamily }]}>
                      {(matrimonyCounts?.openReports ?? 0) === 0 && (matrimonyCounts?.inactive ?? 0) > 0
                        ? 'Inactive'
                        : 'Reports'}
                    </Text>
                    <Text style={[styles.matrimonyStatValue, { color: '#DC2626', fontFamily: appFontFamily }]}>
                      {(matrimonyCounts?.openReports ?? 0) === 0 && (matrimonyCounts?.inactive ?? 0) > 0
                        ? matrimonyCounts?.inactive
                        : matrimonyCounts?.openReports ?? 0}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>

              {/* Super Admin Test User Action Buttons */}
              {isSuperAdminUser && (
                <View style={styles.matrimonyTestActionsRow}>
                  <TouchableOpacity
                    style={[
                      styles.matrimonyTestBtn,
                      styles.matrimonyAddTestBtn,
                      (seedingTestUsers || deletingTestUsers) && { opacity: 0.65 },
                    ]}
                    onPress={handleAdd30TestUsers}
                    disabled={seedingTestUsers || deletingTestUsers}
                    activeOpacity={0.82}
                  >
                    {seedingTestUsers ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text
                        style={[
                          styles.matrimonyAddTestBtnTxt,
                          { fontFamily: appFontFamily, fontSize: scaleFont(13.5) },
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        Add 30 Test Users
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.matrimonyTestBtn,
                      styles.matrimonyDeleteTestBtn,
                      {
                        backgroundColor: isDark ? 'rgba(220, 38, 38, 0.14)' : '#FFF5F6',
                        borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#FECDD3',
                      },
                      (seedingTestUsers || deletingTestUsers) && { opacity: 0.65 },
                    ]}
                    onPress={handleDeleteTestUsers}
                    disabled={seedingTestUsers || deletingTestUsers}
                    activeOpacity={0.82}
                  >
                    {deletingTestUsers ? (
                      <ActivityIndicator size="small" color="#C82D3A" />
                    ) : (
                      <Text
                        style={[
                          styles.matrimonyDeleteTestBtnTxt,
                          {
                            color: isDark ? '#FDA4AF' : '#C82D3A',
                            fontFamily: appFontFamily,
                            fontSize: scaleFont(13.5),
                          },
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        Delete Test Users
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>

        {/* ── Numbered Editorial Sections (01 – 06+) ── */}
        <View style={styles.sectionsWrapper}>
          {renderedSections.map(({ config, tabs }, secIdx) => {
            const sectionNumber = padTwo(secIdx + 1);
            const accent = isDark ? config.accentDark : config.accent;
            const gradientColors = isDark ? config.gradientDark : config.gradientLight;
            const watermarkColor = isDark ? config.watermarkDark : config.watermarkLight;
            const dividerColor = isDark ? config.dividerDark : config.dividerLight;

            return (
              <View key={`sec_${config.id}`} style={styles.editorialSection}>
                {/* Soft Pastel Top-to-White Editorial Band */}
                <LinearGradient
                  colors={gradientColors}
                  locations={[0, 0.52, 1]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                  style={[
                    styles.sectionGradientBand,
                    { paddingHorizontal: horizontalPadding },
                  ]}
                >
                  {/* Massive Right-Aligned Watermark Number ("01", "02"...) */}
                  <Text
                    pointerEvents="none"
                    style={[
                      styles.sectionWatermark,
                      { color: watermarkColor, fontFamily: appFontFamily },
                    ]}
                  >
                    {sectionNumber}
                  </Text>

                  {/* Left-Aligned Section Header (Fixed Size, Theme Font Style) */}
                  <View style={styles.sectionHeaderBlock}>
                    <Text
                      style={[
                        styles.sectionEyebrow,
                        { color: accent, fontFamily: appFontFamily },
                      ]}
                    >
                      {tabs.length} {tabs.length === 1 ? 'ITEM' : 'ITEMS'}
                    </Text>

                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color: primaryText,
                          fontFamily: appFontFamily,
                          fontSize: isSmallDevice ? 22 : 25,
                          lineHeight: isSmallDevice ? 26 : 30,
                        },
                      ]}
                    >
                      {config.title}
                    </Text>

                    {/* Signature Short Accent Bar */}
                    <View style={[styles.sectionAccentBar, { backgroundColor: accent }]} />
                  </View>

                  {/* 2-Column Numbered Editorial Items Grid */}
                  <View style={styles.editorialGrid}>
                    {Array.from({ length: Math.ceil(tabs.length / 2) }).map((_, rowIndex) => {
                      const leftTab = tabs[rowIndex * 2];
                      const rightTab = tabs[rowIndex * 2 + 1];

                      return (
                        <View
                          key={`row_${config.id}_${rowIndex}`}
                          style={styles.editorialRow}
                        >
                          {/* Left Column Item */}
                          {leftTab && (
                            <TouchableOpacity
                              key={`tab_${leftTab.name}_${leftTab.index}`}
                              style={[
                                styles.editorialItem,
                                { borderBottomColor: dividerColor },
                              ]}
                              activeOpacity={0.65}
                              onPress={() => setActiveTab(leftTab.index)}
                            >
                              <Text
                                style={[
                                  styles.editorialItemIndex,
                                  {
                                    color: accent,
                                    fontFamily: appFontFamily,
                                    fontSize: scaleFont(12),
                                  },
                                ]}
                              >
                                {padTwo(rowIndex * 2 + 1)}
                              </Text>
                              <Text
                                style={[
                                  styles.editorialItemLabel,
                                  {
                                    color: itemTextColor,
                                    fontFamily: appFontFamily,
                                    fontSize: scaleFont(isSmallDevice ? 15.5 : 17),
                                    lineHeight: scaleFont(isSmallDevice ? 21 : 23),
                                  },
                                ]}
                                numberOfLines={2}
                              >
                                {leftTab.name}
                              </Text>
                            </TouchableOpacity>
                          )}

                          {/* Right Column Item (or balanced spacer for odd count) */}
                          {rightTab ? (
                            <TouchableOpacity
                              key={`tab_${rightTab.name}_${rightTab.index}`}
                              style={[
                                styles.editorialItem,
                                { borderBottomColor: dividerColor },
                              ]}
                              activeOpacity={0.65}
                              onPress={() => setActiveTab(rightTab.index)}
                            >
                              <Text
                                style={[
                                  styles.editorialItemIndex,
                                  {
                                    color: accent,
                                    fontFamily: appFontFamily,
                                    fontSize: scaleFont(12),
                                  },
                                ]}
                              >
                                {padTwo(rowIndex * 2 + 2)}
                              </Text>
                              <Text
                                style={[
                                  styles.editorialItemLabel,
                                  {
                                    color: itemTextColor,
                                    fontFamily: appFontFamily,
                                    fontSize: scaleFont(isSmallDevice ? 15.5 : 17),
                                    lineHeight: scaleFont(isSmallDevice ? 21 : 23),
                                  },
                                ]}
                                numberOfLines={2}
                              >
                                {rightTab.name}
                              </Text>
                            </TouchableOpacity>
                          ) : (
                            <View style={styles.editorialItemSpacer} />
                          )}
                        </View>
                      );
                    })}
                  </View>
                </LinearGradient>
              </View>
            );
          })}
        </View>

        {/* ── Bottom Editorial Footer: Sign Out & Member View ── */}
        <LinearGradient
          colors={
            isDark
              ? ['#14131D', '#0E0E14', '#0B0C10']
              : ['#FAF7FF', '#FFF9FA', '#FFFFFF']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[
            styles.bottomFooterBand,
            {
              paddingHorizontal: horizontalPadding,
              borderTopColor: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(124, 58, 237, 0.10)',
            },
          ]}
        >
          <View style={styles.bottomFooterHeader}>
            <Text
              style={[
                styles.bottomFooterEyebrow,
                { color: secondaryText, fontFamily: appFontFamily },
              ]}
            >
              SESSION & VIEW
            </Text>
            <View
              style={[
                styles.bottomFooterRule,
                { backgroundColor: isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.08)' },
              ]}
            />
          </View>

          <View style={styles.bottomActions}>
            <TouchableOpacity
              onPress={signOut}
              style={styles.bottomBtnWrap}
              activeOpacity={0.82}
            >
              <LinearGradient
                colors={isDark ? ['#334155', '#1E293B'] : ['#334155', '#1E293B']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.actionBtn, styles.signOutActionBtn]}
              >
                <LogOut size={17} color="#FCA5A5" strokeWidth={2.2} />
                <Text
                  style={[
                    styles.actionBtnTxt,
                    { fontFamily: appFontFamily, fontSize: scaleFont(15.5) },
                  ]}
                  numberOfLines={1}
                >
                  Sign Out
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleSwitchToMemberView}
              style={styles.bottomBtnWrap}
              activeOpacity={0.82}
            >
              <LinearGradient
                colors={isDark ? ['#4F46E5', '#3730A3'] : ['#5B21B6', '#4338CA']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.actionBtn, styles.memberViewActionBtn]}
              >
                <Smartphone size={17} color="#FFFFFF" strokeWidth={2.2} />
                <Text
                  style={[
                    styles.actionBtnTxt,
                    { fontFamily: appFontFamily, fontSize: scaleFont(15.5) },
                  ]}
                  numberOfLines={1}
                >
                  Member View
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    paddingBottom: 36,
  },

  // ── Hero Section ──
  heroSection: {
    paddingTop: Platform.OS === 'ios' ? 14 : 16,
    paddingBottom: 22,
    position: 'relative',
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroLogoRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  heroLogoImg: {
    width: '100%',
    height: '100%',
  },
  heroTextCol: {
    flex: 1,
    marginLeft: 11,
    marginRight: 8,
    justifyContent: 'center',
  },
  heroChurchName: {
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  heroTagline: {
    marginTop: 1,
    fontWeight: '400',
  },
  quickSwitchBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },

  // ── Editorial Hero Title ──
  heroTitleBlock: {
    marginTop: 22,
    alignItems: 'flex-start',
  },
  heroTitleTop: {
    fontFamily: SERIF_FONT,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  welcomeLine: {
    marginTop: 4,
    fontWeight: '400',
  },
  welcomeName: {
    fontWeight: '700',
  },

  // ── Featured Rhema Matrimony Card ──
  matrimonyCard: {
    marginTop: 20,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 18,
    elevation: 4,
  },
  matrimonyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  matrimonyHeartBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matrimonyTitle: {
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  matrimonySubtitle: {
    marginTop: 1,
    fontWeight: '400',
  },
  matrimonyStatsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingHorizontal: 2,
  },
  matrimonyStatCol: {
    flex: 1,
    alignItems: 'flex-start',
  },
  matrimonyStatLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    marginBottom: 3,
  },
  matrimonyStatValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  matrimonyTestActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  matrimonyTestBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  matrimonyAddTestBtn: {
    backgroundColor: '#C82D3A',
  },
  matrimonyAddTestBtnTxt: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  matrimonyDeleteTestBtn: {
    borderWidth: 1,
  },
  matrimonyDeleteTestBtnTxt: {
    fontSize: 13.5,
    fontWeight: '700',
  },

  // ── Editorial Numbered Sections ──
  sectionsWrapper: {
    gap: 14,
  },
  editorialSection: {
    width: '100%',
    overflow: 'hidden',
  },
  sectionGradientBand: {
    paddingTop: 22,
    paddingBottom: 14,
    position: 'relative',
    overflow: 'hidden',
  },
  sectionWatermark: {
    position: 'absolute',
    top: -10,
    right: 6,
    fontFamily: SERIF_FONT,
    fontSize: 104,
    fontWeight: '700',
    letterSpacing: -4,
    lineHeight: 112,
  },
  sectionHeaderBlock: {
    marginBottom: 16,
    paddingRight: 96,
  },
  sectionEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  sectionTitle: {
    fontFamily: SERIF_FONT,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionAccentBar: {
    width: 34,
    height: 2.5,
    borderRadius: 2,
    marginTop: 10,
  },

  // ── 2-Column Editorial Items Grid ──
  editorialGrid: {
    width: '100%',
  },
  editorialRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 18,
  },
  editorialItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 8,
  },
  editorialItemSpacer: {
    flex: 1,
  },
  editorialItemIndex: {
    fontSize: 12,
    fontWeight: '700',
    width: 22,
    marginTop: 3,
  },
  editorialItemLabel: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontWeight: '600',
    lineHeight: 22,
  },

  // ── Bottom Editorial Footer & Action Buttons ──
  bottomFooterBand: {
    marginTop: 18,
    paddingTop: 18,
    paddingBottom: 28,
    borderTopWidth: 1,
  },
  bottomFooterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  bottomFooterEyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  bottomFooterRule: {
    flex: 1,
    height: 1,
  },
  bottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bottomBtnWrap: {
    flex: 1,
    flexBasis: 0,
  },
  actionBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 999,
    gap: 8,
  },
  signOutActionBtn: {
    shadowColor: '#1E293B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  memberViewActionBtn: {
    shadowColor: '#4338CA',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 4,
  },
  actionBtnTxt: {
    fontFamily: SERIF_FONT,
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
});
