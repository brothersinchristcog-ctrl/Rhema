import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  PanResponder,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Image,
  ImageBackground,
  RefreshControl,
  Alert,
  StatusBar,
  Platform,
  Share,
  Modal,
  Linking,
  AppState,
  Animated,
  Easing,
  Pressable,
  useWindowDimensions,
  LayoutAnimation,
  UIManager,
  InteractionManager
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Font from 'expo-font';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatDateDisplay, formatDateMonthYear, formatSermonDuration, formatTimeTo12Hour } from '../utils/DateUtils';
import { readInstantCache, writeInstantCache } from '../utils/instantCache';
import { CachedImage, CachedImageBackground } from '../components/CachedImage';
import { registerHomeCacheReset } from '../utils/cacheReset';
import {
  Bell,
  Hexagon,
  Book,
  Play,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Share2,
  Mic,
  Heart,
  Calendar,
  MapPin,
  CircleDollarSign as DollarSign,
  BookOpen,
  Sparkles,
  MoreHorizontal,
  CheckCircle,
  AlertCircle,
  Sun,
  Sunset,
  Moon,
  Award,
  Trophy,
  Music,
  Image as ImageIcon,
  FileText,
  X,
  Globe,
  Check,
  Phone,
  Mail,
  Info,
  Video,
  Download,
  Image as LucideImage,
  Clock,
  CalendarCheck,
  ArrowUpRight,
  ArrowRight,
  User,
  Radio,
  Maximize2
} from 'lucide-react-native';
import ViewShot from 'react-native-view-shot';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import * as Clipboard from 'expo-clipboard';
import RNShare from 'react-native-share';

import firestore from '@react-native-firebase/firestore';
import { useNavigation, useFocusEffect, useIsFocused } from '@react-navigation/native';
import HexagonDate from '../components/HexagonDate';
import RhemaYouTubePlayer from '../components/RhemaYouTubePlayer';
import { useAuth } from '../context/AuthContext';
import { useChurch } from '../context/ChurchContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useProfileDrawerActions } from '../context/ProfileDrawerContext';
import Theme from '../theme/Theme';
import FirestoreService, { DailyPromise, ScheduleEvent, AppMember, Sermon } from '../services/FirestoreService';
import VerseNotificationService, { DailyVerse } from '../services/VerseNotificationService';
import { getVerseBackgroundUrl } from '../constants/VerseBackgrounds';
import { BibleService } from '../services/BibleService';
import { SupportedLanguage } from '../locales';
import { CustomAlert } from '../components/CustomAlert';
import ServiceRosterService from '../services/ServiceRosterService';
import {
  RHEMA_YOUTUBE_CHANNEL_URL,
  RHEMA_YOUTUBE_STREAMS_URL,
  RHEMA_YOUTUBE_CHANNEL_ID,
  resolveRhemaYoutubeUrl,
  findActiveLiveStream,
  checkVideoLiveStatus,
} from '../services/YouTubeService';
import { MemberServiceDuty } from '../types/serviceRoster';
import Svg, { Path, Circle, Ellipse, Rect, Polygon, Defs, LinearGradient as SvgLinearGradient, RadialGradient as SvgRadialGradient, Stop, Text as SvgText, Mask, G } from 'react-native-svg';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

const YoutubeIcon = ({ size = 26, color = '#fff' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M23.498 6.163a3.003 3.003 0 0 0-2.11-2.11C19.517 3.545 12 3.545 12 3.545s-7.517 0-9.388.507a3.003 3.003 0 0 0-2.11 2.11C0 8.033 0 12 0 12s0 3.967.502 5.837a3.003 3.003 0 0 0 2.11 2.11c1.871.507 9.388.507 9.388.507s7.517 0 9.388-.507a3.003 3.003 0 0 0 2.11-2.11C24 15.967 24 12 24 12s0-3.967-.502-5.837z" />
    <Polygon points="9.5 8.5 15.5 12 9.5 15.5" fill="#ef4444" />
  </Svg>
);

const extractYoutubeId = (url: string) => {
  if (!url || typeof url !== 'string') return '';
  const cleanUrl = url.trim();
  const match = cleanUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))([\w-]+)/);
  return match ? match[1] : cleanUrl;
};

const AnimatedCameraIcon = ({ size = 20, color = "#fff", scrollY, triggerY }: { size?: number, color?: string, scrollY?: Animated.Value, triggerY?: number }) => {
  const bodyTranslateX = useRef(new Animated.Value(-50)).current;
  const bodyTranslateY = useRef(new Animated.Value(-50)).current;
  const bodyRotate = useRef(new Animated.Value(-90)).current;
  const bodyOpacity = useRef(new Animated.Value(0)).current;

  const lensTranslateX = useRef(new Animated.Value(50)).current;
  const lensTranslateY = useRef(new Animated.Value(50)).current;
  const lensRotate = useRef(new Animated.Value(90)).current;
  const lensOpacity = useRef(new Animated.Value(0)).current;

  const played = useRef(false);

  useEffect(() => {
    // Reset values
    bodyTranslateX.setValue(-50);
    bodyTranslateY.setValue(-50);
    bodyRotate.setValue(-90);
    bodyOpacity.setValue(0);

    lensTranslateX.setValue(50);
    lensTranslateY.setValue(50);
    lensRotate.setValue(90);
    lensOpacity.setValue(0);
    played.current = false;

    const playAnim = () => {
      if (played.current) return;
      played.current = true;
      Animated.sequence([
        Animated.delay(100),
        Animated.parallel([
          Animated.spring(bodyTranslateX, { toValue: 0, friction: 5, tension: 40, useNativeDriver: true }),
          Animated.spring(bodyTranslateY, { toValue: 0, friction: 5, tension: 40, useNativeDriver: true }),
          Animated.spring(bodyRotate, { toValue: 0, friction: 4, tension: 40, useNativeDriver: true }),
          Animated.timing(bodyOpacity, { toValue: 1, duration: 500, easing: Easing.out(Easing.ease), useNativeDriver: true }),

          Animated.spring(lensTranslateX, { toValue: 0, friction: 5, tension: 40, useNativeDriver: true }),
          Animated.spring(lensTranslateY, { toValue: 0, friction: 5, tension: 40, useNativeDriver: true }),
          Animated.spring(lensRotate, { toValue: 0, friction: 4, tension: 40, useNativeDriver: true }),
          Animated.timing(lensOpacity, { toValue: 1, duration: 500, easing: Easing.out(Easing.ease), useNativeDriver: true })
        ])
      ]).start();
    };

    let listenerId: string | undefined;

    if (scrollY && triggerY !== undefined && triggerY > 0) {
      const windowHeight = Dimensions.get('window').height;
      // Account for the ScrollView's massive top padding (~280px)
      const absoluteY = triggerY + 280;

      listenerId = scrollY.addListener(({ value }) => {
        // It enters the bottom of the screen when `value + windowHeight >= absoluteY + 50`
        // It leaves the top of the screen when `value > absoluteY`
        const isVisible = (value + windowHeight >= absoluteY + 100) && (value <= absoluteY + 50);

        if (isVisible && !played.current) {
          playAnim();
        } else if (!isVisible && played.current) {
          // Reset animation so it plays AGAIN next time it scrolls into view
          played.current = false;
          bodyTranslateX.setValue(-50);
          bodyTranslateY.setValue(-50);
          bodyRotate.setValue(-90);
          bodyOpacity.setValue(0);
          lensTranslateX.setValue(50);
          lensTranslateY.setValue(50);
          lensRotate.setValue(90);
          lensOpacity.setValue(0);
        }
      });

    } else if (!scrollY) {
      playAnim();
    }

    return () => {
      if (scrollY && listenerId) {
        scrollY.removeListener(listenerId);
      }
    };
  }, [scrollY, triggerY]);

  const bodySpin = bodyRotate.interpolate({
    inputRange: [-90, 0],
    outputRange: ['-90deg', '0deg']
  });

  const lensSpin = lensRotate.interpolate({
    inputRange: [0, 90],
    outputRange: ['0deg', '90deg']
  });

  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      {/* Body Part */}
      <Animated.View style={{
        position: 'absolute',
        transform: [{ translateX: bodyTranslateX }, { translateY: bodyTranslateY }, { rotate: bodySpin }],
        opacity: bodyOpacity
      }}>
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <Rect x="2" y="6" width="14" height="12" rx="2" />
        </Svg>
      </Animated.View>

      {/* Lens Part */}
      <Animated.View style={{
        position: 'absolute',
        transform: [{ translateX: lensTranslateX }, { translateY: lensTranslateY }, { rotate: lensSpin }],
        opacity: lensOpacity
      }}>
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <Path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
        </Svg>
      </Animated.View>
    </View>
  );
};

const { width, height } = Dimensions.get('window');

// Utility to strip HTML tags
const stripHtml = (html: string | undefined): string => {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, '').trim();
};

/* ───────────── Premium Top Section: Theme & Icons ───────────── */
const C = {
  navy: '#1b2a5e', teal: '#527a73', tealD: '#1c3834', ink: '#17302c',
  gold: '#e8c46e', goldD: '#a47c28', ivory: '#fffaf0', bg: '#faf7f2', muted: '#5d6c93',
  foil: ['#fff6d6', '#f0d58a', '#c99a3a', '#f4e0a0', '#d9b255'] as const,
};
const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

const HeaderSun = ({ size = 21, color = C.gold }: { size?: number, color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round">
    <Circle cx="12" cy="12" r="4" />
    <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Svg>
);
const HeaderSunset = ({ size = 21, color = C.gold }: { size?: number, color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round">
    <Path d="M5 18a7 7 0 0 1 14 0M12 5v3M4.9 9.9l1.4 1.4M19.1 9.9l-1.4 1.4M2 18h20" />
  </Svg>
);
const HeaderMoon = ({ size = 21, color = C.gold }: { size?: number, color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round">
    <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </Svg>
);
const Cross = ({ w = 9, h = 12, color = C.gold }: { w?: number, h?: number, color?: string }) => (
  <Svg width={w} height={h} viewBox="0 0 24 28">
    <Path d="M9.5 0h5v8H22v5h-7.5v15h-5V13H2V8h7.5z" fill={color} />
  </Svg>
);
const BellFilled = ({ size = 20, color = C.tealD }: { size?: number, color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M12 2a1.5 1.5 0 0 1 1.5 1.5v.6A6.5 6.5 0 0 1 18.5 10.5c0 4.5 2 5.5 2.5 6.5H3c.5-1 2.5-2 2.5-6.5A6.5 6.5 0 0 1 10.5 4.1V3.5A1.5 1.5 0 0 1 12 2zM9.5 19h5a2.5 2.5 0 0 1-5 0z"
      fill={color}
    />
  </Svg>
);
const Corner = ({ style }: { style?: any }) => (
  <Svg width={22} height={22} viewBox="0 0 22 22" style={[{ position: 'absolute' }, style]}>
    <Path d="M1 21V9Q1 1 9 1H21" stroke={C.gold} strokeWidth={1.3} fill="none" />
    <Path d="M6 6l2.5 2.5L6 11 3.5 8.5z" fill={C.gold} />
  </Svg>
);
const ArchWindow = () => (
  <Svg width={136} height={232} viewBox="0 -14 120 214" style={gStyles.arch} fill="none" stroke={C.gold} strokeWidth={1}>
    <Path d="M6 200V84Q6 22 60 6Q114 22 114 84V200" />
    <Path d="M20 200V88Q20 32 60 18Q100 32 100 88V200" />
    <Path d="M34 200V92Q34 44 60 32Q86 44 86 92V200" />
    <Circle cx="60" cy="78" r="12" />
    <Path d="M60 66v24M48 78h24" />
    <Path d="M60 -12V2M54 -6h12" strokeWidth={1.6} />
  </Svg>
);

const DAYS_LIST = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONS_LIST = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const getGreetingData = (d: Date) => {
  const h = d.getHours();
  if (h < 12) return { text: 'Good Morning,', Icon: HeaderSun };
  if (h < 17) return { text: 'Good Afternoon,', Icon: HeaderSun };
  if (h < 21) return { text: 'Good Evening,', Icon: HeaderSunset };
  return { text: 'Good Night,', Icon: HeaderMoon };
};

const formatEventTime = (timeStr?: string, lang: 'en' | 'te' = 'en') => {
  if (!timeStr) return '';
  try {
    // If string already contains AM/PM, clean any extra duplicate AM/PM and return clean
    const cleanStr = timeStr.replace(/\b(am|pm)\s+(am|pm)\b/gi, '$1').trim();
    if (/am|pm/i.test(cleanStr) && !cleanStr.includes('T')) {
      return cleanStr;
    }
    const timePart = cleanStr.includes('T') ? cleanStr.split('T')[1].split('.')[0] : cleanStr;
    const parts = timePart.split(':');
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) || 0;
    if (isNaN(h)) return cleanStr;
    const ampmEn = h >= 12 ? 'PM' : 'AM';
    const formattedHours = h % 12 || 12;
    const formattedMinutes = m < 10 ? `0${m}` : `${m}`;
    return `${formattedHours}:${formattedMinutes} ${ampmEn}`;
  } catch {
    return timeStr;
  }
};

/* ───────────── floating gold dust ───────────── */
const Dust = () => {
  const specks = useMemo(
    () => Array.from({ length: 12 }, (_, k) => ({
      left: `${6 + k * 8}%`, dur: 7000 + (k % 5) * 1600, delay: k * 900, drift: (k % 2 ? 1 : -1) * (8 + (k % 4) * 6),
      v: new Animated.Value(0),
    })), []);
  useEffect(() => {
    const loops = specks.map((s) => Animated.loop(Animated.sequence([
      Animated.delay(s.delay),
      Animated.timing(s.v, { toValue: 1, duration: s.dur, easing: Easing.linear, useNativeDriver: true }),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [specks]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {specks.map((s, i) => (
        <Animated.View
          key={i}
          style={[gStyles.speck, {
            left: s.left as any,
            opacity: s.v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
            transform: [
              { translateY: s.v.interpolate({ inputRange: [0, 1], outputRange: [0, -230] }) },
              { translateX: s.v.interpolate({ inputRange: [0, 1], outputRange: [0, s.drift] }) },
            ],
          }]}
        />
      ))}
    </View>
  );
};

/* ───────────── greeting card ───────────── */
export const GreetingCard = ({ userName = 'Prabhakar Yeddula' }: { userName?: string }) => {
  const now = useMemo(() => new Date(), []);
  const { text: greet, Icon } = getGreetingData(now);
  const [first, ...rest] = (userName || 'Beloved').trim().split(/\s+/);
  const last = rest.join(' ');

  // entrance, tilt, glare, sheen
  const enter = useRef(new Animated.Value(0)).current;
  const tiltX = useRef(new Animated.Value(0)).current;
  const tiltY = useRef(new Animated.Value(0)).current;
  const glareX = useRef(new Animated.Value(0)).current;
  const glareY = useRef(new Animated.Value(0)).current;
  const glareO = useRef(new Animated.Value(0)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const size = useRef({ w: 360, h: 204 });

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(3500),
      Animated.timing(sheen, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [enter, sheen]);

  const spring = (v: Animated.Value, to: number) => Animated.spring(v, { toValue: to, friction: 7, tension: 80, useNativeDriver: true }).start();
  const onTouch = (e: any) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    const { w, h } = size.current;
    const nx = Math.min(Math.max(x / w, 0), 1), ny = Math.min(Math.max(y / h, 0), 1);
    spring(tiltY, (nx - 0.5) * 2);   // -1..1
    spring(tiltX, (0.5 - ny) * 2);
    glareX.setValue(nx * w - 110); glareY.setValue(ny * h - 110);
    spring(glareO, 1);
  };
  const onRelease = () => { spring(tiltX, 0); spring(tiltY, 0); spring(glareO, 0); };

  return (
    <Animated.View
      onLayout={(e) => { size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}
      onTouchStart={onTouch} onTouchMove={onTouch} onTouchEnd={onRelease} onTouchCancel={onRelease}
      style={[gStyles.cardWrap, {
        opacity: enter,
        transform: [
          { perspective: 900 },
          { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
          { rotateX: tiltX.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] }) },
          { rotateY: tiltY.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] }) },
        ],
      }]}
    >
      {/* gold foil border */}
      <LinearGradient colors={C.foil} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={gStyles.foilBorder}>
        <View style={gStyles.cardInner}>
          <LinearGradient colors={['#4f8076', '#2d5750', '#15302c']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          {/* warm light top-left */}
          <View style={[gStyles.glow, { width: 300, height: 300, top: -170, left: -150, backgroundColor: 'rgba(255,232,160,0.10)' }]} />
          <View style={[gStyles.glow, { width: 190, height: 190, top: -100, left: -90, backgroundColor: 'rgba(255,232,160,0.12)' }]} />
          <ArchWindow />
          <Dust />

          {/* sheen sweep */}
          <Animated.View
            pointerEvents="none"
            style={[gStyles.sheen, { transform: [{ translateX: sheen.interpolate({ inputRange: [0, 1], outputRange: [-120, 480] }) }, { rotate: '18deg' }] }]}
          >
            <LinearGradient colors={['transparent', 'rgba(255,240,190,0.22)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
          </Animated.View>

          {/* inner frame + corner ornaments */}
          <View pointerEvents="none" style={gStyles.innerFrame} />
          <Corner style={{ left: 10, top: 10 }} />
          <Corner style={{ right: 10, top: 10, transform: [{ scaleX: -1 }] }} />
          <Corner style={{ left: 10, bottom: 10, transform: [{ scaleY: -1 }] }} />
          <Corner style={{ right: 10, bottom: 10, transform: [{ scaleX: -1 }, { scaleY: -1 }] }} />

          {/* content */}
          <View style={gStyles.cardRow}>
            <View style={{ flex: 1 }}>
              <View style={gStyles.eyeRow}>
                <LinearGradient colors={['rgba(232,196,110,0)', C.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={gStyles.eyeLine} />
                <Text style={gStyles.eye}>BELOVED IN CHRIST</Text>
              </View>
              <View style={gStyles.greetRow}>
                <Icon />
                <Text style={gStyles.greet}>{greet}</Text>
              </View>
              <Text style={gStyles.name}>{first}</Text>
              {!!last && <Text style={gStyles.name}>{last}</Text>}

              <View style={gStyles.rule}>
                <LinearGradient colors={['rgba(232,196,110,0)', C.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={gStyles.ruleLine} />
                <View style={gStyles.diamond} />
                <LinearGradient colors={[C.gold, 'rgba(232,196,110,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={gStyles.ruleLine} />
              </View>

              <View style={gStyles.blessed}>
                <LinearGradient colors={C.foil} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={gStyles.blessedCoin}>
                  <Cross w={8} h={11} color="#3a2a06" />
                </LinearGradient>
                <Text style={gStyles.blessedText}>Blessed {DAYS_LIST[now.getDay()]}</Text>
              </View>
            </View>

            {/* calendar card */}
            <View style={gStyles.cal}>
              <LinearGradient colors={['#ffe5cd', '#ffd9b8']} style={gStyles.calMonthBox}>
                <Text style={gStyles.calMonth}>{MONS_LIST[now.getMonth()]}</Text>
              </LinearGradient>
              <Text style={gStyles.calDay}>{now.getDate()}</Text>
              <Text style={gStyles.calWeek}>{DAYS_LIST[now.getDay()]}</Text>
            </View>
          </View>

          {/* glare that follows the finger */}
          <Animated.View
            pointerEvents="none"
            style={[gStyles.glare, { opacity: glareO, transform: [{ translateX: glareX }, { translateY: glareY }] }]}
          />
        </View>
      </LinearGradient>
    </Animated.View>
  );
};

/* ───────────── theme palette engine for full-screen appearance ───────────── */
interface ScreenThemeConfig {
  appearance: string;
  bg: string;
  gradient: readonly [string, string, ...string[]];
  gradientHeight?: number;
  overscrollTop: string;
  overscrollBottom: string;
  text: string;
  textMuted: string;
  heroText: string;
  heroTagline: string;
  heroDateNum: string;
  heroDateMonth: string;
  heroGreet: string;
  cardBg: string;
  cardBorder: string;
  barStyle: 'dark-content' | 'light-content';
  isDark: boolean;
  accent: string;
  // Button Colors
  btnPrimaryBg: string;
  btnPrimaryText: string;
  btnPrimaryBorder: string;
  seeAllColor: string;
  medallionBg: readonly [string, string];
  medallionBorder: string;
  sermonCardGradient: readonly [string, string, ...string[]];
  sermonCardBorder: string;
  // Marquee
  mqBg: string;
  mqBorder: string;
  mqTitle: string;
  mqLine: readonly [string, string];
  mqRule: readonly [string, string];
  mqRowBorder: string;
  mqItemTitle: string;
  mqItemTitleTe: string;
  mqTimeCapBg: string;
  mqTimeCapBorder: string;
  mqTimeText: string;
  mqSeeAll: string;
  mqSep: string;
  // Promise & Verse Card
  promiseCardBg: string;
  promiseCardBorder: string;
  promiseLabel: string;
  promiseVerseTe: string;
  promiseVerseEn: string;
  promiseRefPrimary: string;
  promiseRefSecondary: string;
  promiseRefDivider: string;
  promiseQuote: string;
  promiseLine: string;
  promiseBtnBg: string;
  promiseBtnBorder: string;
  promiseBtnText: string;
  promiseBtnIcon: string;
  dotColor: string;
  dotActiveColor: string;
  // Quick Actions / Bento Grid Cards
  bentoSermonsGradient: readonly [string, string, ...string[]];
  bentoSermonsBorder: string;
  bentoSermonsText: string;
  bentoSermonsSub: string;
  bentoEventsGradient: readonly [string, string, ...string[]];
  bentoEventsBorder: string;
  bentoEventsText: string;
  bentoEventsSub: string;
  bentoSongsGradient: readonly [string, string, ...string[]];
  bentoSongsBorder: string;
  bentoSongsText: string;
  bentoSongsSub: string;
  bentoGiveGradient: readonly [string, string, ...string[]];
  bentoGiveBorder: string;
  bentoGiveText: string;
  bentoGiveSub: string;
  bentoVerseGradient: readonly [string, string, ...string[]];
  bentoVerseBorder: string;
  bentoVerseText: string;
  bentoAttendanceGradient: readonly [string, string, ...string[]];
  bentoAttendanceBorder: string;
  bentoAttendanceText: string;
  bentoNotesGradient: readonly [string, string, ...string[]];
  bentoNotesBorder: string;
  bentoNotesText: string;
  bentoQuizGradient: readonly [string, string, ...string[]];
  bentoQuizBorder: string;
  bentoQuizText: string;
  bentoMembersGradient: readonly [string, string, ...string[]];
  bentoMembersBorder: string;
  bentoMembersText: string;
  bentoMeetingsGradient: readonly [string, string, ...string[]];
  bentoMeetingsBorder: string;
  bentoMeetingsText: string;
  bentoGalleryGradient: readonly [string, string, ...string[]];
  bentoGalleryBorder: string;
  bentoGalleryText: string;
  bentoGallerySub: string;
  bentoYoutubeGradient: readonly [string, string, ...string[]];
  bentoYoutubeBorder: string;
  bentoYoutubeText: string;
  bentoYoutubeSub: string;
  bentoRosterGradient: readonly [string, string, ...string[]];
  bentoRosterBorder: string;
  bentoRosterText: string;
  bentoRosterSub: string;
}

const getScreenTheme = (appearance: string = 'warm_white'): ScreenThemeConfig => {
  switch (appearance) {
    case 'warm_white':
      return {
        appearance: 'warm_white',
        bg: '#FAF7F2',
        gradient: [
          '#FBF5EE',
          '#FAF3EA',
          '#FCF7F1',
          '#FAF4EC',
        ],
        gradientHeight: 285,
        overscrollTop: '#FBF5EE',
        overscrollBottom: '#FAF7F2',
        text: '#0B1938',
        textMuted: '#5A708E',
        heroText: '#0F172A',
        heroTagline: '#334155',
        heroDateNum: '#0F172A',
        heroDateMonth: '#C2410C',
        heroGreet: '#0F172A',
        cardBg: '#F1F5F9', // Lightish ash color
        cardBorder: '#E2E8F0',
        barStyle: 'dark-content' as const,
        isDark: false,
        accent: '#2563EB',
        btnPrimaryBg: '#F1F5F9',
        btnPrimaryText: '#0F766E',
        btnPrimaryBorder: '#E2E8F0',
        seeAllColor: '#0F766E',
        medallionBg: ['#F8FAFC', '#E2E8F0'], // Lightish ash gradient
        medallionBorder: '#CBD5E1',
        sermonCardGradient: ['#243348', '#141E2C'],
        sermonCardBorder: '#3E4E68',
        mqBg: '#FFFFFF',
        mqBorder: '#E2E8F0',
        mqTitle: '#1E3A8A',
        mqLine: ['#2563EB', 'transparent'],
        mqRule: ['#E2E8F0', '#CBD5E1'],
        mqRowBorder: '#F1F5F9',
        mqItemTitle: '#0F172A',
        mqItemTitleTe: '#334155',
        mqTimeCapBg: '#EFF6FF',
        mqTimeCapBorder: '#BFDBFE',
        mqTimeText: '#2563EB',
        mqSeeAll: '#1E3A8A',
        mqSep: '#BFDBFE',
        promiseCardBg: '#FFFFFF',
        promiseCardBorder: '#E2E8F0',
        promiseLabel: '#2563EB',
        promiseVerseTe: '#0F172A',
        promiseVerseEn: '#334155',
        promiseRefPrimary: '#2563EB',
        promiseRefSecondary: '#64748B',
        promiseRefDivider: '#CBD5E1',
        promiseQuote: 'rgba(37, 99, 235, 0.08)',
        promiseLine: '#2563EB',
        promiseBtnBg: '#EFF6FF',
        promiseBtnBorder: '#BFDBFE',
        promiseBtnText: '#2563EB',
        promiseBtnIcon: '#2563EB',
        dotColor: 'rgba(37, 99, 235, 0.2)',
        dotActiveColor: '#2563EB',
        // Quick Actions Bento Cards (Warm White - Warm organic jewel tones)
        bentoSermonsGradient: ['#243348', '#141E2C'],
        bentoSermonsBorder: '#3E4E68',
        bentoSermonsText: '#FFFFFF',
        bentoSermonsSub: '#CBD5E1',
        bentoEventsGradient: ['#A06334', '#794318'],
        bentoEventsBorder: '#B87B4A',
        bentoEventsText: '#FFFFFF',
        bentoEventsSub: '#FCEEE3',
        bentoSongsGradient: ['#9E3B4F', '#782335'],
        bentoSongsBorder: '#BD5268',
        bentoSongsText: '#FFFFFF',
        bentoSongsSub: '#FCE7EC',
        bentoGiveGradient: ['#7A5813', '#4E3507'],
        bentoGiveBorder: '#9E7422',
        bentoGiveText: '#FFEAA8',
        bentoGiveSub: '#E5CB82',
        bentoVerseGradient: ['#1E3A8A', '#0E1E45'],
        bentoVerseBorder: '#3B82F6',
        bentoVerseText: '#FFFFFF',
        bentoAttendanceGradient: ['#475569', '#334155'],
        bentoAttendanceBorder: '#64748B',
        bentoAttendanceText: '#FFFFFF',
        bentoNotesGradient: ['#4E2A84', '#2C1354'],
        bentoNotesBorder: '#7844C4',
        bentoNotesText: '#FFFFFF',
        bentoQuizGradient: ['#157347', '#0B4226'],
        bentoQuizBorder: '#22A85C',
        bentoQuizText: '#FFFFFF',
        bentoMembersGradient: ['#D9651A', '#8F3805'],
        bentoMembersBorder: '#F97316',
        bentoMembersText: '#FFFFFF',
        bentoMeetingsGradient: ['#0E6BA8', '#074269'],
        bentoMeetingsBorder: '#1A86CC',
        bentoMeetingsText: '#FFFFFF',
        bentoGalleryGradient: ['#18181B', '#09090B'],
        bentoGalleryBorder: '#3F3F46',
        bentoGalleryText: '#FFFFFF',
        bentoGallerySub: '#A1A1AA',
        bentoYoutubeGradient: ['#7A1A1A', '#450A0A'],
        bentoYoutubeBorder: '#991B1B',
        bentoYoutubeText: '#FFFFFF',
        bentoYoutubeSub: '#FECACA',
        bentoRosterGradient: ['#0F5A54', '#083733'],
        bentoRosterBorder: '#14847B',
        bentoRosterText: '#FFFFFF',
        bentoRosterSub: '#CCFBF1',
      };
    case 'pure_dark':
      return {
        appearance: 'pure_dark',
        bg: '#000000',
        gradient: [
          '#FBF5EE',
          '#FAF3EA',
          '#FCF7F1',
          '#FAF4EC',
        ],
        gradientHeight: 285,
        overscrollTop: '#FBF5EE',
        overscrollBottom: '#000000',
        text: '#FFFFFF',
        textMuted: '#A1A1AA',
        heroText: '#0F172A',
        heroTagline: '#334155',
        heroDateNum: '#0F172A',
        heroDateMonth: '#C2410C',
        heroGreet: '#0F172A',
        cardBg: '#121212',
        cardBorder: '#27272A',
        barStyle: 'dark-content' as const,
        isDark: true,
        accent: '#38BDF8',
        btnPrimaryBg: '#18181B',
        btnPrimaryText: '#38BDF8',
        btnPrimaryBorder: '#27272A',
        seeAllColor: '#38BDF8',
        medallionBg: ['#18181B', '#09090B'],
        medallionBorder: '#27272A',
        sermonCardGradient: ['#18181B', '#09090B'],
        sermonCardBorder: '#27272A',
        mqBg: '#121212',
        mqBorder: '#27272A',
        mqTitle: '#38BDF8',
        mqLine: ['#38BDF8', 'transparent'],
        mqRule: ['#27272A', '#3F3F46'],
        mqRowBorder: '#27272A',
        mqItemTitle: '#F8FAFC',
        mqItemTitleTe: '#E4E4E7',
        mqTimeCapBg: '#18181B',
        mqTimeCapBorder: '#27272A',
        mqTimeText: '#38BDF8',
        mqSeeAll: '#38BDF8',
        mqSep: '#38BDF8',
        promiseCardBg: '#121212',
        promiseCardBorder: '#27272A',
        promiseLabel: '#38BDF8',
        promiseVerseTe: '#FFFFFF',
        promiseVerseEn: '#E4E4E7',
        promiseRefPrimary: '#38BDF8',
        promiseRefSecondary: '#A1A1AA',
        promiseRefDivider: '#27272A',
        promiseQuote: 'rgba(255, 255, 255, 0.12)',
        promiseLine: '#38BDF8',
        promiseBtnBg: '#18181B',
        promiseBtnBorder: '#27272A',
        promiseBtnText: '#38BDF8',
        promiseBtnIcon: '#38BDF8',
        dotColor: 'rgba(255,255,255,0.3)',
        dotActiveColor: '#38BDF8',
        // Quick Actions Bento Cards (Pure Dark - AMOLED dark surface, NO blue)
        bentoSermonsGradient: ['#18181B', '#121212'],
        bentoSermonsBorder: '#27272A',
        bentoSermonsText: '#F8FAFC',
        bentoSermonsSub: '#94A3B8',
        bentoEventsGradient: ['#2A2438', '#181424'],
        bentoEventsBorder: '#433A59',
        bentoEventsText: '#F8FAFC',
        bentoEventsSub: '#A79BBF',
        bentoSongsGradient: ['#2E1825', '#1A0C14'],
        bentoSongsBorder: '#4D293E',
        bentoSongsText: '#F8FAFC',
        bentoSongsSub: '#BFA0B2',
        bentoGiveGradient: ['#261E0E', '#161005'],
        bentoGiveBorder: '#4A3C1D',
        bentoGiveText: '#FDE68A',
        bentoGiveSub: '#C2AE74',
        bentoVerseGradient: ['#1E3A8A', '#0E1E45'],
        bentoVerseBorder: '#3B82F6',
        bentoVerseText: '#FFFFFF',
        bentoAttendanceGradient: ['#1C2333', '#0E131F'],
        bentoAttendanceBorder: '#2D3952',
        bentoAttendanceText: '#F8FAFC',
        bentoNotesGradient: ['#281845', '#160C28'],
        bentoNotesBorder: '#482C75',
        bentoNotesText: '#F8FAFC',
        bentoQuizGradient: ['#143826', '#0B2016'],
        bentoQuizBorder: '#235E42',
        bentoQuizText: '#F8FAFC',
        bentoMembersGradient: ['#3D1E0C', '#241005'],
        bentoMembersBorder: '#6E3816',
        bentoMembersText: '#F8FAFC',
        bentoMeetingsGradient: ['#0C2538', '#061622'],
        bentoMeetingsBorder: '#194363',
        bentoMeetingsText: '#F8FAFC',
        bentoGalleryGradient: ['#18181B', '#09090B'],
        bentoGalleryBorder: '#3F3F46',
        bentoGalleryText: '#FFFFFF',
        bentoGallerySub: '#A1A1AA',
        bentoYoutubeGradient: ['#331010', '#1C0808'],
        bentoYoutubeBorder: '#591D1D',
        bentoYoutubeText: '#F8FAFC',
        bentoYoutubeSub: '#FCA5A5',
        bentoRosterGradient: ['#112E2B', '#091B19'],
        bentoRosterBorder: '#1F524C',
        bentoRosterText: '#F8FAFC',
        bentoRosterSub: '#99F6E4',
      };
    case 'pure_white':
      return {
        appearance: 'pure_white',
        bg: '#FFFFFF',
        gradient: [
          '#FBF5EE',
          '#FAF3EA',
          '#FCF7F1',
          '#FAF4EC',
        ],
        gradientHeight: 285,
        overscrollTop: '#FBF5EE',
        overscrollBottom: '#FFFFFF',
        text: '#0B1938',
        textMuted: '#5A708E',
        heroText: '#0F172A',
        heroTagline: '#334155',
        heroDateNum: '#0F172A',
        heroDateMonth: '#C2410C',
        heroGreet: '#0F172A',
        cardBg: '#F1F5F9', // Lightish ash color
        cardBorder: '#E2E8F0',
        barStyle: 'dark-content' as const,
        isDark: false,
        accent: '#2563EB',
        btnPrimaryBg: '#F8FAFC',
        btnPrimaryText: '#0F766E',
        btnPrimaryBorder: '#E2E8F0',
        seeAllColor: '#0F766E',
        medallionBg: ['#F8FAFC', '#E2E8F0'], // Lightish ash gradient
        medallionBorder: '#CBD5E1',
        sermonCardGradient: ['#1E293B', '#0F172A'],
        sermonCardBorder: '#27272A',
        mqBg: '#FFFFFF',
        mqBorder: '#E2E8F0',
        mqTitle: '#0F766E',
        mqLine: ['#0F766E', 'transparent'],
        mqRule: ['#E2E8F0', '#CBD5E1'],
        mqRowBorder: '#F8FAFC',
        mqItemTitle: '#0F172A',
        mqItemTitleTe: '#334155',
        mqTimeCapBg: '#F8FAFC',
        mqTimeCapBorder: '#E2E8F0',
        mqTimeText: '#0F766E',
        mqSeeAll: '#0F766E',
        mqSep: '#CBD5E1',
        promiseCardBg: '#FFFFFF',
        promiseCardBorder: '#E2E8F0',
        promiseLabel: '#0F766E',
        promiseVerseTe: '#0F172A',
        promiseVerseEn: '#334155',
        promiseRefPrimary: '#854D0E',
        promiseRefSecondary: '#64748B',
        promiseRefDivider: '#CBD5E1',
        promiseQuote: 'rgba(15, 23, 42, 0.08)',
        promiseLine: '#0F766E',
        promiseBtnBg: '#F8FAFC',
        promiseBtnBorder: '#E2E8F0',
        promiseBtnText: '#0F766E',
        promiseBtnIcon: '#0F766E',
        dotColor: 'rgba(15, 23, 42, 0.2)',
        dotActiveColor: '#0F766E',
        // Quick Actions Bento Cards (Pure White)
        bentoSermonsGradient: ['#243348', '#141E2C'],
        bentoSermonsBorder: '#3E4E68',
        bentoSermonsText: '#FFFFFF',
        bentoSermonsSub: '#CBD5E1',
        bentoEventsGradient: ['#A06334', '#794318'],
        bentoEventsBorder: '#B87B4A',
        bentoEventsText: '#FFFFFF',
        bentoEventsSub: '#FCEEE3',
        bentoSongsGradient: ['#9E3B4F', '#782335'],
        bentoSongsBorder: '#BD5268',
        bentoSongsText: '#FFFFFF',
        bentoSongsSub: '#FCE7EC',
        bentoGiveGradient: ['#7A5813', '#4E3507'],
        bentoGiveBorder: '#9E7422',
        bentoGiveText: '#FFEAA8',
        bentoGiveSub: '#E5CB82',
        bentoVerseGradient: ['#1E3A8A', '#0E1E45'],
        bentoVerseBorder: '#3B82F6',
        bentoVerseText: '#FFFFFF',
        bentoAttendanceGradient: ['#475569', '#334155'],
        bentoAttendanceBorder: '#64748B',
        bentoAttendanceText: '#FFFFFF',
        bentoNotesGradient: ['#4E2A84', '#2C1354'],
        bentoNotesBorder: '#7844C4',
        bentoNotesText: '#FFFFFF',
        bentoQuizGradient: ['#157347', '#0B4226'],
        bentoQuizBorder: '#22A85C',
        bentoQuizText: '#FFFFFF',
        bentoMembersGradient: ['#D9651A', '#8F3805'],
        bentoMembersBorder: '#F97316',
        bentoMembersText: '#FFFFFF',
        bentoMeetingsGradient: ['#0E6BA8', '#074269'],
        bentoMeetingsBorder: '#1A86CC',
        bentoMeetingsText: '#FFFFFF',
        bentoGalleryGradient: ['#18181B', '#09090B'],
        bentoGalleryBorder: '#3F3F46',
        bentoGalleryText: '#FFFFFF',
        bentoGallerySub: '#A1A1AA',
        bentoYoutubeGradient: ['#7A1A1A', '#450A0A'],
        bentoYoutubeBorder: '#991B1B',
        bentoYoutubeText: '#FFFFFF',
        bentoYoutubeSub: '#FECACA',
        bentoRosterGradient: ['#0F5A54', '#083733'],
        bentoRosterBorder: '#14847B',
        bentoRosterText: '#FFFFFF',
        bentoRosterSub: '#CCFBF1',
      };
    case 'theme_green':
    default:
      return getScreenTheme('warm_white');
  }
};

/* ───────────── unique signature church hero & greeting card ───────────── */
type HeroSlideIcon = 'sermons' | 'prayer' | 'celebrate' | 'giving' | 'matrimony';

interface HeroSlideItem {
  key: string;
  eyebrow?: string;
  icon?: HeroSlideIcon;
  brand?: string;
  title: string;
  telugu: string;
  subtitle: string;
  ctaLabel?: string;
  route?: 'Sermons' | 'Prayer' | 'Celebration' | 'Give' | 'Matrimony';
}

const HERO_SLIDES: HeroSlideItem[] = [
  {
    key: 'welcome',
    eyebrow: 'Welcome to',
    brand: 'Rhema',
    title: 'Global Ministries',
    telugu: 'రేమా కుటుంబానికి స్వాగతం',
    subtitle: 'Always with you, wherever you are.',
  },
];

/* ───────────── Ornate Copperplate Calligraphic "G" Glyph ───────────── */
const OrnateCalligraphicG = ({ size = 38, color = '#5A141E' }: { size?: number; color?: string }) => (
  <Svg
    width={Math.round(size * 0.96)}
    height={size}
    viewBox="0 0 48 50"
    fill="none"
    style={{ marginRight: -3, marginBottom: -7 }}
  >
    {/* Outer calligraphic crown & left bow with graceful swell */}
    <Path
      d="M35.5 11.5 C34 5.5, 23 4.5, 15.5 9.5 C8 14.5, 6 24.5, 11.5 31.5 C16.5 37.5, 27.5 36.5, 34 27.5"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    {/* Delicate calligraphic inner swell on left curve */}
    <Path
      d="M14.5 10.5 C9.2 15.2, 8.2 24, 12.8 30.2 C16.2 34.8, 23.2 35.5, 29 31.5"
      stroke={color}
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.85"
    />
    {/* Top-right decorative Spencerian curl */}
    <Path
      d="M35.5 11.5 C37 15.2, 32.5 18.2, 28 16.5 C24.5 15.2, 25 11, 28.5 10.2 C31.5 9.5, 34 11, 35 13"
      stroke={color}
      strokeWidth="1.45"
      strokeLinecap="round"
    />
    {/* Descending calligraphic stem & bottom-left flourish loop */}
    <Path
      d="M36 21.5 C34.5 28.5, 31 38, 23.5 43.2 C16.5 48, 7.5 46.2, 6.2 40.5 C5 35.2, 10.5 31.5, 16.5 33.2 C20.5 34.4, 22 37.8, 19.5 40.2"
      stroke={color}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Crisp crossbar flourish entry on right */}
    <Path
      d="M31.5 22.5 C34.5 21, 38.5 20.5, 41 21.8"
      stroke={color}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </Svg>
);

/* ───────────── Ornate Antique Gold Calligraphic Flourish ───────────── */
const GoldFlourish = ({ width = 220 }: { width?: number }) => {
  const height = Math.round(width * 0.145);
  return (
    <Svg width={width} height={height} viewBox="0 0 260 38" fill="none">
      <Defs>
        <SvgLinearGradient id="heroGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor="#9E7B3B" />
          <Stop offset="25%" stopColor="#C9A351" />
          <Stop offset="50%" stopColor="#8C6A2B" />
          <Stop offset="75%" stopColor="#D6B260" />
          <Stop offset="100%" stopColor="#9E7B3B" />
        </SvgLinearGradient>
        <SvgLinearGradient id="heroGoldLight" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor="#B8944C" stopOpacity="0.65" />
          <Stop offset="50%" stopColor="#DFBE72" stopOpacity="0.95" />
          <Stop offset="100%" stopColor="#B8944C" stopOpacity="0.65" />
        </SvgLinearGradient>
      </Defs>
      {/* Primary symmetrical sweeping calligraphic scroll */}
      <Path
        d="M12 6 C14 14, 24 17, 42 15 C64 12, 82 6, 108 12 C121 15, 130 21, 146 25 C164 29, 180 26, 179 20 C178 14, 162 12, 142 17 C124 21, 106 30, 86 27 C74 25, 72 19, 82 15 C96 10, 118 14, 136 18 C160 23, 186 8, 214 13 C234 16, 246 14, 248 6"
        stroke="url(#heroGoldGrad)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Secondary delicate twin ribbon echo */}
      <Path
        d="M20 10 C28 16, 44 16, 62 12 C84 7, 104 9, 126 16 C142 21, 160 28, 174 24 C184 21, 182 14, 168 12 C150 9, 128 17, 108 24 C92 29, 76 28, 75 21 C74 15, 88 12, 106 14 C128 17, 152 15, 174 11 C198 6, 224 16, 240 10"
        stroke="url(#heroGoldLight)"
        strokeWidth="0.95"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

const PremiumHero = ({
  userName, userPhotoUrl, bellRotate, onBellPress, onProfilePress, onSlideAction, topInset, onHeight, theme,
}: {
  userName: string; userPhotoUrl?: string | null;
  bellRotate: any; onBellPress: () => void; onProfilePress?: () => void;
  onSlideAction?: (route: NonNullable<HeroSlideItem['route']>) => void;
  topInset: number; onHeight?: (h: number) => void;
  theme: any;
}) => {
  const now = useMemo(() => new Date(), []);
  const { text: greet } = getGreetingData(now);
  const [first, ...rest] = (userName || 'Beloved').trim().split(/\s+/);
  const last = rest.join(' ');
  const fullName = [first, last].filter(Boolean).join(' ');
  const memberInitials = (
    [first, rest[0]]
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('')
  ) || 'M';
  const [avatarError, setAvatarError] = useState(false);
  const [heroFontsLoaded, setHeroFontsLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Font.loadAsync({
      GreatVibes: require('../../assets/fonts/GreatVibes-Regular.ttf'),
      CinzelSemiBold: require('../../assets/fonts/Cinzel-SemiBold.ttf'),
    })
      .then(() => {
        if (active) setHeroFontsLoaded(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setAvatarError(false);
  }, [userPhotoUrl]);

  // Device responsive scaling (user's phone stays 100% exact, smaller phones scale seamlessly)
  const { width: heroWidth } = useWindowDimensions();
  const isCompactPhone = heroWidth < 385; // e.g. Samsung M30/M31, Galaxy A-series (~360px)
  const isSmallPhone = heroWidth < 350;   // e.g. iPhone SE (~320-340px)
  const deviceScale = isSmallPhone ? 0.86 : isCompactPhone ? 0.92 : 1.0;

  // 1. User Name & Greeting Text: Clean sans-serif matching reference image
  const nameLen = fullName.length;
  const baseUserNameSize = nameLen <= 10 ? 22 : nameLen <= 16 ? 20 : nameLen <= 22 ? 18.5 : 16.5;
  const dynamicUserNameSize = Math.round(baseUserNameSize * deviceScale);
  const greetingTextSize = dynamicUserNameSize;

  // Responsive element widths
  const avatarSize = isSmallPhone ? 52 : isCompactPhone ? 56 : 60;
  const bellSize = isSmallPhone ? 38 : isCompactPhone ? 40 : 44;

  // Static Welcome showcase (single slide, no rotation)
  const welcomeSlide = HERO_SLIDES[0];

  const renderWelcomeShowcase = (slide: HeroSlideItem) => {
    const rhemaSize = isSmallPhone ? 38 : isCompactPhone ? 42 : 46;
    const subTitleSize = isSmallPhone ? 18 : isCompactPhone ? 20 : 22;
    const ornateGSize = isSmallPhone ? 32 : isCompactPhone ? 35 : 38;
    const titleUpper = (slide.title || 'Global Ministries').toUpperCase();
    const firstChar = titleUpper.charAt(0);
    const restChars = titleUpper.slice(1);

    return (
      <View style={hStyles.royalWelcomeWrap}>
        {/* Two-Tone Serif Eyebrow: WELCOME (burgundy) + TO (antique gold) */}
        <Text
          {...({ fixedFontSize: true, allowFontScaling: false } as any)}
          style={[
            hStyles.royalEyebrow,
            {
              fontFamily: heroFontsLoaded ? 'CinzelSemiBold' : SERIF,
              fontWeight: heroFontsLoaded ? 'normal' : '600',
            },
            isSmallPhone && { fontSize: 11.5, letterSpacing: 3.2 },
          ]}
        >
          {(() => {
            const eyebrowText = (slide.eyebrow || 'WELCOME TO').toUpperCase().trim();
            const parts = eyebrowText.split(/\s+/);
            if (parts.length >= 2) {
              const lastWord = parts.pop();
              return (
                <>
                  <Text style={{ color: '#5C1D24' }}>{parts.join(' ')} </Text>
                  <Text style={{ color: '#A68238' }}>{lastWord}</Text>
                </>
              );
            }
            return <Text style={{ color: '#5C1D24' }}>{eyebrowText}</Text>;
          })()}
        </Text>

        {/* Cinzel Display Serif: RHEMA (compact height) */}
        <Text
          {...({ fixedFontSize: true, allowFontScaling: false } as any)}
          style={[
            hStyles.royalBrandName,
            {
              fontSize: rhemaSize,
              lineHeight: Math.round(rhemaSize * 1.02),
              fontFamily: heroFontsLoaded ? 'CinzelSemiBold' : SERIF,
              fontWeight: heroFontsLoaded ? 'normal' : '600',
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {(slide.brand || 'Rhema').toUpperCase()}
        </Text>

        {/* Ornate Calligraphic G + Cinzel Burgundy LOBAL MINISTRIES */}
        <View style={hStyles.royalSubTitleRow}>
          {firstChar === 'G' ? (
            <OrnateCalligraphicG size={ornateGSize} color="#5A141E" />
          ) : (
            <Text
              {...({ fixedFontSize: true, allowFontScaling: false } as any)}
              style={[
                hStyles.royalOrnateInitial,
                {
                  fontSize: ornateGSize,
                  lineHeight: Math.round(ornateGSize * 1.05),
                  fontFamily: heroFontsLoaded ? 'GreatVibes' : SERIF,
                  fontStyle: heroFontsLoaded ? 'normal' : 'italic',
                },
              ]}
            >
              {firstChar}
            </Text>
          )}
          <Text
            {...({ fixedFontSize: true, allowFontScaling: false } as any)}
            style={[
              hStyles.royalSubTitleText,
              {
                fontSize: subTitleSize,
                lineHeight: Math.round(subTitleSize * 1.16),
                fontFamily: heroFontsLoaded ? 'CinzelSemiBold' : SERIF,
                fontWeight: heroFontsLoaded ? 'normal' : '600',
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {restChars}
          </Text>
        </View>

        {/* Antique Gold Calligraphic Flourish */}
        <View style={hStyles.royalFlourishWrap}>
          <GoldFlourish width={isSmallPhone ? 180 : isCompactPhone ? 200 : 220} />
        </View>

        {/* Tagline: Always with you, wherever you are. */}
        <Text
          {...({ fixedFontSize: true, allowFontScaling: false } as any)}
          style={[
            hStyles.royalTagline,
            isSmallPhone && { fontSize: 13 },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
        >
          {slide.subtitle}
        </Text>
      </View>
    );
  };

  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);

  return (
    <View style={[hStyles.hero, { paddingTop: Math.max(4, topInset) }]} onLayout={(e) => onHeight && onHeight(e.nativeEvent.layout.height)}>
      <Animated.View style={{ opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>

        {/* GREETING ROW: Member Profile Circle + Greeting/Name + White Bell Circle */}
        <View style={hStyles.greetingRowDirect}>
          {/* Member Profile Circle */}
          <Pressable
            onPress={onProfilePress}
            hitSlop={8}
            style={({ pressed }) => [
              hStyles.avatarRing,
              {
                width: avatarSize,
                height: avatarSize,
                borderRadius: avatarSize / 2,
              },
              pressed && { opacity: 0.84, transform: [{ scale: 0.95 }] },
            ]}
          >
            <View style={[hStyles.avatarInner, { borderRadius: (avatarSize - 5) / 2 }]}>
              {userPhotoUrl && !avatarError ? (
                <CachedImage
                  source={{ uri: userPhotoUrl }}
                  style={hStyles.avatarImg}
                  resizeMode="cover"
                  onError={() => setAvatarError(true)}
                />
              ) : (
                <LinearGradient
                  colors={['#5A141E', '#3D0D14']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={hStyles.avatarFallback}
                >
                  <Text style={[hStyles.avatarInitials, isSmallPhone && { fontSize: 17 }]}>
                    {memberInitials}
                  </Text>
                </LinearGradient>
              )}
            </View>
          </Pressable>

          {/* Center Column: Clean Sans-Serif Greeting + Bold User Name */}
          <View style={{ flex: 1, minWidth: 0, marginLeft: isSmallPhone ? 12 : 14, paddingRight: isCompactPhone ? 8 : 12, justifyContent: 'center' }}>
            <Text
              {...({ fixedFontSize: true, allowFontScaling: false } as any)}
              style={[
                hStyles.greetingText,
                {
                  color: '#1C1917',
                  fontSize: greetingTextSize,
                }
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
            >
              {greet}
            </Text>

            <Text
              {...({ fixedFontSize: true, allowFontScaling: false } as any)}
              style={[
                hStyles.userName,
                {
                  color: '#141210',
                  marginTop: 1,
                  fontSize: dynamicUserNameSize,
                }
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
            >
              {fullName}
            </Text>
          </View>

          {/* Right Column: Clean White Circular Bell Button */}
          <TouchableOpacity
            style={[
              hStyles.bellBtn,
              {
                width: bellSize,
                height: bellSize,
                borderRadius: bellSize / 2,
                marginLeft: 0,
                backgroundColor: '#FFFFFF',
                borderColor: 'rgba(15, 23, 42, 0.04)',
              }
            ]}
            onPress={onBellPress}
            activeOpacity={0.75}
          >
            <Animated.View style={{ transform: [{ rotate: bellRotate }] }}>
              <Bell color="#274685" size={isSmallPhone ? 18 : isCompactPhone ? 19 : 21} strokeWidth={1.9} />
            </Animated.View>
            <View style={[hStyles.bellDot, { borderColor: '#FFFFFF' }]} />
          </TouchableOpacity>
        </View>

        {/* Static Welcome Showcase (no remaining slides) */}
        <View style={[hStyles.celebrationWrap, { height: isSmallPhone ? 192 : 208 }]}>
          <View style={hStyles.slidePage}>
            {renderWelcomeShowcase(welcomeSlide)}
          </View>
        </View>

      </Animated.View>
    </View>
  );
};

const hStyles = StyleSheet.create({
  hero: { paddingHorizontal: 0, paddingBottom: 4, backgroundColor: 'transparent' },
  identityRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  logoRing: { width: 52, height: 52, borderRadius: 26, padding: 2, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  logoInner: { flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#15302c' },
  logoImg: { width: '100%', height: '100%' },
  logoFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logoInitials: { color: C.gold, fontSize: 17, fontWeight: '800', fontFamily: SERIF, letterSpacing: 0.5 },
  avatarRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    padding: 2.5,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
    flexShrink: 0,
  },
  avatarInner: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', fontFamily: SERIF, letterSpacing: 0.5 },
  churchName: { fontSize: 18, fontWeight: '800', fontFamily: SERIF, letterSpacing: 0 },
  taglineRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 5 },
  tagline: { flexShrink: 1, fontSize: 14, fontStyle: 'italic', fontFamily: SERIF, letterSpacing: 0.4 },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: '#EA580C', borderWidth: 1.5 },
  greetingRowDirect: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 6, paddingBottom: 6 },
  heroDivider: {
    height: 1,
    marginHorizontal: 20,
    marginTop: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.10)',
  },
  celebrationWrap: {
    position: 'relative',
    overflow: 'hidden',
    height: 208,
  },
  slidePage: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  royalWelcomeWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  royalSlideWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  royalEyebrow: {
    fontFamily: SERIF,
    fontSize: 13,
    letterSpacing: 3.8,
    color: '#5C1D24',
    textAlign: 'center',
    marginBottom: 4,
  },
  royalBrandName: {
    fontFamily: SERIF,
    fontSize: 46,
    lineHeight: 47,
    letterSpacing: 3.0,
    color: '#1E1E22',
    textAlign: 'center',
    transform: [{ scaleY: 0.92 }],
    textShadowColor: 'rgba(0, 0, 0, 0.18)',
    textShadowOffset: { width: 0, height: 2.5 },
    textShadowRadius: 5,
  },
  royalSubTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    paddingHorizontal: 8,
  },
  royalOrnateInitial: {
    color: '#5A141E',
    marginRight: -1,
    paddingLeft: 4,
    paddingRight: 2,
  },
  royalSubTitleText: {
    fontFamily: SERIF,
    letterSpacing: 1.0,
    color: '#5A141E',
    textAlign: 'center',
  },
  royalFlourishWrap: {
    marginTop: 2,
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  royalTagline: {
    fontSize: 14.5,
    fontWeight: '400',
    color: '#4A4542',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  slideMainTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    fontFamily: SERIF,
    color: '#1E1E22',
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  slideTelugu: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#5A141E',
    textAlign: 'center',
    marginTop: 1,
  },
  slideSub: {
    fontSize: 13,
    fontWeight: '400',
    color: '#4A4542',
    textAlign: 'center',
    lineHeight: 18,
    width: '100%',
  },
  celebrateCta: {
    marginTop: 10,
    backgroundColor: '#5A141E',
    borderRadius: 99,
    paddingLeft: 14,
    paddingRight: 7,
    paddingVertical: 6.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#5A141E',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  celebrateCtaText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  celebrateCtaArrow: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardWrap: { borderRadius: 24, overflow: 'hidden', marginBottom: 6 },
  greetingCard: { borderRadius: 24, paddingVertical: 18, paddingHorizontal: 18, borderWidth: 1, overflow: 'hidden', position: 'relative' },
  cardInnerFrame: { position: 'absolute', top: 6, left: 6, right: 6, bottom: 6, borderRadius: 18, borderWidth: 1 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  greetingText: { fontSize: 21, fontWeight: '400', letterSpacing: -0.1 },
  userName: { fontSize: 21, fontWeight: '800', letterSpacing: -0.2, marginTop: 1 },
  blessedPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingVertical: 4.5, paddingLeft: 8, paddingRight: 12, borderRadius: 20, borderWidth: 1, gap: 6 },
  blessedText: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.5 },
  dateCol: { flexDirection: 'row', alignItems: 'center', marginLeft: 4 },
  dateRule: { width: 1, height: 96, marginRight: 12 },
  dateBlock: { width: 68, alignItems: 'center' },
  dateMonth: { fontSize: 11.5, fontWeight: '800', letterSpacing: 2.5, marginBottom: 0 },
  dateDay: { fontSize: 40, lineHeight: 46, fontWeight: '700', fontFamily: SERIF },
  dateWeek: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.8 },
});

/* ───────────── Premium Badge Marquee (Exact match to reference card marquee) ───────────── */
const TICKER_SPEED = 40; // px per second

const getTeluguServiceTitle = (title: string, rawTelugu?: string): string => {
  if (rawTelugu && rawTelugu.trim() && rawTelugu.trim().toLowerCase() !== (title || '').trim().toLowerCase()) {
    return rawTelugu.trim();
  }
  const lower = (title || '').toLowerCase().trim();
  if (lower.includes('sunday')) return 'ఆదివారపు ఆరాధన';
  if (lower.includes('worship')) return 'ఆరాధన కూడిక';
  if (lower.includes('bible')) return 'బైబిల్ స్టడీ';
  if (lower.includes('prayer')) return 'ప్రార్థన కూడిక';
  if (lower.includes('morning')) return 'ఉదయ కాల ప్రార్థన';
  if (lower.includes('evening') || lower.includes('fellowship')) return 'సాయంకాల సహవాసం';
  if (lower.includes('fasting')) return 'ఉపవాస ప్రార్థన';
  if (lower.includes('youth')) return 'యూత్ మీటింగ్';
  return (rawTelugu && rawTelugu.trim()) || 'ప్రత్యేక ఆరాధన';
};

const cleanEnglishTitle = (title: string): string => {
  if (!title) return 'Church Service';
  const match = title.match(/^(.*?)\s*[\(\[].*?[\)\]]\s*$/);
  if (match && match[1].trim()) {
    return match[1].trim();
  }
  return title.trim();
};

const cleanTimeText = (timeStr?: string): string => {
  if (!timeStr) return '';
  return timeStr
    .replace(/ఉదయం|మధ్యాహ్నం|సాయంత్రం|రాత్రి/g, '')
    .replace(/\b(am|pm)\s+(am|pm)\b/gi, '$1')
    .replace(/\s+/g, ' ')
    .replace(/(\d+:\d+)\s+(am|pm)/gi, '$1\u00A0$2')
    .replace(/(\s*-\s*)/g, '\u00A0-\u00A0')
    .trim();
};

const GoldMedalBadge = () => (
  <View style={mqStyles.iconWrap}>
    <Svg width={30} height={34} viewBox="0 0 30 34">
      <Defs>
        <SvgLinearGradient id="gmGoldGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FDE047" />
          <Stop offset="50%" stopColor="#EAB308" />
          <Stop offset="100%" stopColor="#CA8A04" />
        </SvgLinearGradient>
        <SvgLinearGradient id="gmRibbonL" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#EA580C" />
          <Stop offset="100%" stopColor="#C2410C" />
        </SvgLinearGradient>
        <SvgLinearGradient id="gmRibbonR" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#F97316" />
          <Stop offset="100%" stopColor="#EA580C" />
        </SvgLinearGradient>
      </Defs>
      {/* Ribbon tails with chevron notch */}
      <Path d="M10 16 L4 31 L10 27 L13 31 L14 16 Z" fill="url(#gmRibbonL)" />
      <Path d="M16 16 L17 31 L20 27 L26 31 L20 16 Z" fill="url(#gmRibbonR)" />
      {/* Gold Circle Medal */}
      <Circle cx="15" cy="13" r="12.5" fill="url(#gmGoldGrad)" stroke="#B45309" strokeWidth={1} />
      <Circle cx="15" cy="13" r="10.5" fill="none" stroke="#FEF08A" strokeWidth={0.8} />
      {/* Bold numeral 1 */}
      <SvgText x="15" y="18" fill="#FFFFFF" fontSize="14" fontWeight="900" textAnchor="middle" fontFamily="System">
        1
      </SvgText>
    </Svg>
  </View>
);

const ProductHuntBadge = () => (
  <View style={mqStyles.iconWrap}>
    <Svg width={28} height={28} viewBox="0 0 28 28">
      <Defs>
        <SvgLinearGradient id="phGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#DDE3EA" />
          <Stop offset="100%" stopColor="#94A3B8" />
        </SvgLinearGradient>
      </Defs>
      <Circle cx="14" cy="14" r="13" fill="url(#phGrad)" stroke="#64748B" strokeWidth={0.8} />
      <Circle cx="14" cy="14" r="11.5" fill="#E2E8F0" />
      <SvgText x="14" y="19" fill="#475569" fontSize="15" fontWeight="900" textAnchor="middle" fontFamily="System">
        P
      </SvgText>
    </Svg>
  </View>
);

const StarTrophyBadge = () => (
  <View style={mqStyles.iconWrap}>
    <Svg width={28} height={28} viewBox="0 0 28 28">
      <Defs>
        <SvgLinearGradient id="starGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#38BDF8" />
          <Stop offset="100%" stopColor="#0284C7" />
        </SvgLinearGradient>
      </Defs>
      <Circle cx="14" cy="14" r="13" fill="url(#starGrad)" stroke="#0369A1" strokeWidth={0.8} />
      <Path
        d="M14 5.5 L16 10.2 L21 10.8 L17.2 14.3 L18.2 19.3 L14 16.7 L9.8 19.3 L10.8 14.3 L7 10.8 L12 10.2 Z"
        fill="#FEF08A"
        stroke="#CA8A04"
        strokeWidth={0.6}
      />
    </Svg>
  </View>
);

const ChurchEventBadge = () => (
  <View style={mqStyles.iconWrap}>
    <Svg width={28} height={28} viewBox="0 0 28 28">
      <Defs>
        <SvgLinearGradient id="crossGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#F59E0B" />
          <Stop offset="100%" stopColor="#B45309" />
        </SvgLinearGradient>
      </Defs>
      <Circle cx="14" cy="14" r="13" fill="url(#crossGrad)" stroke="#92400E" strokeWidth={0.8} />
      <Path d="M12 6h4v4h4v3h-4v9h-4v-9h-4v-3h4z" fill="#FFFFFF" />
    </Svg>
  </View>
);

// 38 Designer Palette Colors provided by user for each event card
const EVENT_CARD_PALETTE = [
  { name: 'Cove', bg: '#1B3B48', isLight: false },
  { name: 'Velours Noir', bg: '#141416', isLight: false },
  { name: 'Cognac', bg: '#9A4B1C', isLight: false },
  { name: 'Charcoal', bg: '#26282B', isLight: false },
  { name: 'Cashmere', bg: '#E6DDD3', isLight: true },
  { name: 'Truffle', bg: '#46342E', isLight: false },
  { name: 'Forest', bg: '#1E3A2B', isLight: false },
  { name: 'Gunmetal', bg: '#2A2F35', isLight: false },
  { name: 'Moss', bg: '#4A583B', isLight: false },
  { name: 'Deep Burgundy', bg: '#4E1424', isLight: false },
  { name: 'Ocean Blue', bg: '#154360', isLight: false },
  { name: 'Pumpkin', bg: '#C85A17', isLight: false },
  { name: 'Ultra Violet', bg: '#3E2069', isLight: false },
  { name: 'Deep Olive', bg: '#3D4228', isLight: false },
  { name: 'Soft Sage', bg: '#9EB39F', isLight: true },
  { name: 'Lavender Pink', bg: '#E4C1D9', isLight: true },
  { name: 'Mint Green', bg: '#88C9A1', isLight: true },
  { name: 'Golden Yellow', bg: '#D99B00', isLight: true },
  { name: 'Sage Green', bg: '#778D73', isLight: false },
  { name: 'Peach Pink', bg: '#F4A694', isLight: true },
  { name: 'Dark Emerald', bg: '#0B4734', isLight: false },
  { name: 'Alabaster', bg: '#EDE8DF', isLight: true },
  { name: 'Slate Green', bg: '#415852', isLight: false },
  { name: 'Ivory', bg: '#F7F4EB', isLight: true },
  { name: 'Natural', bg: '#D9CEBE', isLight: true },
  { name: 'Apricot', bg: '#F89868', isLight: true },
  { name: 'Organic', bg: '#8C7867', isLight: false },
  { name: 'Candle', bg: '#E29D38', isLight: true },
  { name: 'Coral', bg: '#E05A47', isLight: false },
  { name: 'Leaf', bg: '#3B7A32', isLight: false },
  { name: 'Juniper', bg: '#224D50', isLight: false },
  { name: 'Orange', bg: '#EA580C', isLight: false },
  { name: 'Olive Grove', bg: '#556B2F', isLight: false },
  { name: 'Warm Sand', bg: '#CDB296', isLight: true },
  { name: 'Merlot Bliss', bg: '#54142B', isLight: false },
  { name: 'Creamy Taupe', bg: '#C2B2A3', isLight: true },
  { name: 'Midnight Luxe', bg: '#121324', isLight: false },
  { name: 'Soft Ivory', bg: '#FAF6ED', isLight: true },
];

export const EventsTicker = ({
  events = [],
  onSeeAll,
  onEventPress,
  theme,
}: {
  events?: any[];
  onSeeAll?: () => void;
  onEventPress?: (event: any) => void;
  theme?: any;
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const [cardWidth, setCardWidth] = useState(windowWidth || Dimensions.get('window').width);
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentIndexRef = useRef(0);
  currentIndexRef.current = currentIndex;

  const scrollRef = useRef<ScrollView>(null);
  const timerAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const isDraggingRef = useRef(false);
  const cardWidthRef = useRef(cardWidth);
  cardWidthRef.current = cardWidth;

  // Both English and Telugu cards generated with 38 designer colors
  const items = useMemo(() => {
    const evList = (events && events.length > 0) ? events : [
      { title: 'Sunday Worship Service', titleTelugu: 'ఆదివారపు ఆరాధన', time: '10:00 AM - 12:30 PM', isServiceTiming: true },
      { title: 'Midweek Bible Study', titleTelugu: 'బైబిల్ స్టడీ', time: '7:00 PM - 8:30 PM', isServiceTiming: true },
      { title: 'Early Morning Prayer', titleTelugu: 'ఉదయ కాల ప్రార్థన', time: '6:00 AM - 7:30 AM', isServiceTiming: true },
      { title: 'Youth Revival Fellowship', titleTelugu: 'యూత్ కూడిక', time: '6:30 PM - 8:30 PM', isServiceTiming: true },
    ];

    const result: any[] = [];
    evList.forEach((ev: any, idx: number) => {
      const enTitle = cleanEnglishTitle(ev.title);
      const teTitle = getTeluguServiceTitle(ev.title, ev.titleTelugu);
      const cleanTime = cleanTimeText(ev.time || '');
      const cleanDateLabel = (ev.dateLabel || '').trim();
      const scheduleLine = cleanDateLabel
        ? (cleanTime ? `${cleanDateLabel}  •  ${cleanTime}` : cleanDateLabel)
        : cleanTime;

      const enCategory = ev.isServiceTiming
        ? 'CHURCH SERVICE TIMINGS'
        : ev.categoryEn || 'UPCOMING EVENT';
      const teCategory = ev.isServiceTiming
        ? 'ఆరాధన సమయములు'
        : ev.categoryTe || 'రాబోవు కూడిక';

      // 1. English Card
      const enColor = EVENT_CARD_PALETTE[(idx * 2) % EVENT_CARD_PALETTE.length];
      result.push({
        id: `ev-en-${idx}`,
        category: enCategory,
        eventName: enTitle,
        time: cleanTime,
        scheduleMeta: scheduleLine,
        title: scheduleLine ? `${enTitle}  •  ${scheduleLine}` : enTitle,
        raw: ev.isServiceTiming ? null : ev,
        isServiceTiming: Boolean(ev.isServiceTiming),
        colorConfig: enColor,
      });

      // 2. Dedicated Telugu Card
      const teColor = EVENT_CARD_PALETTE[(idx * 2 + 1) % EVENT_CARD_PALETTE.length];
      result.push({
        id: `ev-te-${idx}`,
        category: teCategory,
        eventName: teTitle,
        time: cleanTime,
        scheduleMeta: scheduleLine,
        title: scheduleLine ? `${teTitle}  •  ${scheduleLine}` : teTitle,
        raw: ev.isServiceTiming ? null : ev,
        isServiceTiming: Boolean(ev.isServiceTiming),
        colorConfig: teColor,
      });
    });

    return result;
  }, [events]);

  const itemsCount = Math.max(1, items.length);

  // Timer runner: fills over 5500ms; restarts from 0 whenever index changes
  const startTimer = (index: number) => {
    timerAnimRef.current?.stop();
    progressAnim.setValue(0);

    timerAnimRef.current = Animated.timing(progressAnim, {
      toValue: 1,
      duration: 5500,
      easing: Easing.linear,
      useNativeDriver: false,
    });

    timerAnimRef.current.start(({ finished }) => {
      if (finished) {
        const nextIndex = (index + 1) % itemsCount;
        scrollRef.current?.scrollTo({
          x: nextIndex * cardWidthRef.current,
          animated: true,
        });
        setCurrentIndex(nextIndex);
        startTimer(nextIndex);
      }
    });
  };

  useEffect(() => {
    startTimer(0);
    return () => {
      timerAnimRef.current?.stop();
    };
  }, [itemsCount]);

  // Handle manual scroll/swipe gestures smoothly (no blinking, restarts line from 0)
  const onScrollBeginDrag = () => {
    isDraggingRef.current = true;
    timerAnimRef.current?.stop();
  };

  const onMomentumScrollEnd = (e: any) => {
    // Only handle user drag momentum end, ignore programmatic auto-scrolls!
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    const offsetX = e.nativeEvent.contentOffset.x;
    const newIndex = Math.round(offsetX / cardWidthRef.current);
    const clampedIndex = Math.max(0, Math.min(newIndex, itemsCount - 1));
    setCurrentIndex(clampedIndex);
    // When user scrolls back or forward, timer immediately restarts from the starting point
    startTimer(clampedIndex);
  };

  const onScrollEndDrag = (e: any) => {
    // If user released with low velocity and momentum scroll will not trigger
    const velocity = Math.abs(e.nativeEvent.velocity?.x || 0);
    if (velocity < 0.05 && isDraggingRef.current) {
      isDraggingRef.current = false;
      const offsetX = e.nativeEvent.contentOffset.x;
      const newIndex = Math.round(offsetX / cardWidthRef.current);
      const clampedIndex = Math.max(0, Math.min(newIndex, itemsCount - 1));
      scrollRef.current?.scrollTo({
        x: clampedIndex * cardWidthRef.current,
        animated: true,
      });
      setCurrentIndex(clampedIndex);
      startTimer(clampedIndex);
    }
  };

  const activeItem = items[currentIndex] || items[0];
  const activeColorConfig = activeItem?.colorConfig || EVENT_CARD_PALETTE[0];
  const timerTrackColor = activeColorConfig.isLight ? 'rgba(0, 0, 0, 0.15)' : 'rgba(255, 255, 255, 0.25)';
  const timerFillColor = activeColorConfig.isLight ? '#111827' : '#FFFFFF';

  return (
    <View
      style={mqCardStyles.containerWrap}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - cardWidth) > 1) {
          setCardWidth(w);
        }
      }}
    >
      {/* Horizontally scrollable smooth carousel */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        scrollEventThrottle={16}
        onScrollBeginDrag={onScrollBeginDrag}
        onScrollEndDrag={onScrollEndDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        style={{ width: cardWidth }}
      >
        {items.map((item, idx) => {
          const cfg = item.colorConfig || EVENT_CARD_PALETTE[idx % EVENT_CARD_PALETTE.length];
          const textColor = cfg.isLight ? '#111827' : '#FFFFFF';
          const kickerColor = cfg.isLight ? '#4B5563' : 'rgba(255, 255, 255, 0.78)';
          const hasScheduleMeta = Boolean(item.scheduleMeta);

          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.92}
              style={[
                mqCardStyles.cardContainer,
                { width: cardWidth, backgroundColor: cfg.bg }
              ]}
              onPress={() => {
                if (item.raw && !item.isServiceTiming) {
                  onEventPress ? onEventPress(item.raw) : onSeeAll?.();
                } else {
                  onSeeAll?.();
                }
              }}
            >
              <View style={mqCardStyles.contentRow}>
                <View style={mqCardStyles.textColumn}>
                  <Text style={[mqCardStyles.kickerText, { color: kickerColor }]} numberOfLines={1}>
                    {item.category || 'Upcoming Event'}
                  </Text>
                  {hasScheduleMeta ? (
                    <View style={mqCardStyles.twoRowWrap}>
                      <Text
                        style={[mqCardStyles.titleText, { color: textColor }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {item.eventName}
                      </Text>
                      <View style={mqCardStyles.timeRow}>
                        {item.isServiceTiming ? (
                          <Clock size={11} color={kickerColor} strokeWidth={2.2} style={{ marginRight: 4 }} />
                        ) : (
                          <Calendar size={11} color={kickerColor} strokeWidth={2.2} style={{ marginRight: 4 }} />
                        )}
                        <Text style={[mqCardStyles.timeRowText, { color: kickerColor }]} numberOfLines={1}>
                          {item.scheduleMeta}
                        </Text>
                      </View>
                    </View>
                  ) : (
                    <Text
                      style={[mqCardStyles.titleText, { color: textColor }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                    >
                      {item.title}
                    </Text>
                  )}
                </View>

                {/* Calendar / Event 3D Icon */}
                <View style={mqCardStyles.imageWrap}>
                  <CachedImage
                    source={
                      item.raw?.imageUrl
                        ? { uri: item.raw.imageUrl }
                        : require('../../assets/3d_events.png')
                    }
                    style={mqCardStyles.eventGraphic}
                    resizeMode="contain"
                  />
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Bottom Segmented Progress Timer Lines (always stable, smooth restart on scroll) */}
      <View style={mqCardStyles.timerRowAbsolute} pointerEvents="none">
        {items.map((_, idx) => {
          return (
            <View key={idx} style={[mqCardStyles.timerTrack, { backgroundColor: timerTrackColor }]}>
              {idx < currentIndex ? (
                <View style={[mqCardStyles.timerFillFull, { backgroundColor: timerFillColor }]} />
              ) : idx === currentIndex ? (
                <Animated.View
                  style={[
                    mqCardStyles.timerFillAnimated,
                    {
                      backgroundColor: timerFillColor,
                      width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
};

const mqCardStyles = StyleSheet.create({
  containerWrap: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  iconWrap: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardContainer: {
    paddingTop: 12,
    paddingBottom: 22, // Space for the timer bar
    paddingHorizontal: 16,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
    justifyContent: 'center',
  },
  twoRowWrap: {
    flexShrink: 1,
  },
  kickerText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: 2.5,
    textTransform: 'uppercase',
  },
  titleText: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  timeRowText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  imageWrap: {
    width: 36,
    height: 36, // Compact calendar icon size
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginLeft: 6,
  },
  eventGraphic: {
    width: '100%',
    height: '100%',
  },
  timerRowAbsolute: {
    position: 'absolute',
    bottom: 8,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerTrack: {
    flex: 1,
    height: 2.5,
    borderRadius: 2,
    overflow: 'hidden',
  },
  timerFillFull: {
    width: '100%',
    height: '100%',
  },
  timerFillAnimated: {
    height: '100%',
  },
});

const mqStyles = mqCardStyles;

/* ───────────── styles for greeting card & ticker ───────────── */
const gStyles = StyleSheet.create({
  cardWrap: { borderRadius: 30, backgroundColor: '#2d5750', elevation: 14, shadowColor: '#15302c', shadowOpacity: 0.42, shadowRadius: 20, shadowOffset: { width: 0, height: 14 } },
  foilBorder: { borderRadius: 30, padding: 1.5 },
  cardInner: { borderRadius: 28.5, overflow: 'hidden', minHeight: 204 },
  glow: { position: 'absolute', borderRadius: 999 },
  arch: { position: 'absolute', right: 2, top: -6, opacity: 0.34 },
  speck: { position: 'absolute', bottom: -8, width: 3, height: 3, borderRadius: 2, backgroundColor: '#ffe9a8', shadowColor: '#ffe28c', shadowOpacity: 0.9, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  sheen: { position: 'absolute', top: -40, bottom: -40, width: 90 },
  innerFrame: { position: 'absolute', top: 8, left: 8, right: 8, bottom: 8, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(232,196,110,0.28)' },
  glare: { position: 'absolute', left: 0, top: 0, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,244,200,0.14)' },
  cardRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 26, paddingLeft: 26, paddingRight: 18, gap: 12 },
  eyeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  eyeLine: { width: 22, height: 1 },
  eye: { color: C.gold, fontSize: 9.5, fontWeight: '600', letterSpacing: 3 },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  greet: { color: '#0F172A', fontFamily: 'Pacifico', fontStyle: 'normal', fontWeight: 'normal', fontSize: 27 },
  name: { color: '#fbe9b4', fontFamily: SERIF, fontWeight: '700', fontSize: 30, lineHeight: 34, letterSpacing: -0.2, textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 5 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 15, marginBottom: 14, width: 90 },
  ruleLine: { flex: 1, height: 1 },
  diamond: { width: 6, height: 6, backgroundColor: '#f0d58a', transform: [{ rotate: '45deg' }] },
  blessed: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6, paddingLeft: 7, paddingRight: 16, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(232,196,110,0.65)', backgroundColor: 'rgba(255,255,255,0.08)' },
  blessedCoin: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  blessedText: { color: '#fff3cf', fontSize: 12, fontWeight: '500', letterSpacing: 0.8 },

  cal: { width: 92, borderRadius: 22, overflow: 'hidden', backgroundColor: '#fff', alignItems: 'center', elevation: 10, shadowColor: '#000', shadowOpacity: 0.38, shadowRadius: 12, shadowOffset: { width: 0, height: 10 }, borderWidth: 3, borderColor: 'rgba(232,196,110,0.45)' },
  calMonthBox: { alignSelf: 'stretch', alignItems: 'center', paddingTop: 8, paddingBottom: 7 },
  calMonth: { color: '#e8590c', fontSize: 13, fontWeight: '700', letterSpacing: 2.5 },
  calDay: { color: C.navy, fontSize: 35, fontWeight: '800', lineHeight: 40, paddingTop: 5 },
  calWeek: { color: '#2c3b6b', fontSize: 13, fontWeight: '500', paddingTop: 2, paddingBottom: 12 },

  mq: {
    backgroundColor: '#fbf3dd',
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#5a3c0a',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    borderWidth: 1.5,
    borderColor: 'rgba(201,162,74,0.45)',
  },
  rule5: { position: 'absolute', left: 0, right: 0, height: 4, overflow: 'hidden', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#c9a24a', zIndex: 5 },
  mqHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 7, paddingBottom: 6 },
  mqTitle: { color: C.goldD, fontSize: 10.5, fontWeight: '700', letterSpacing: 2.2 },
  mqLine: { flex: 1, height: 1 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seeAllText: { color: C.teal, fontSize: 11, fontWeight: '600' },
  row: { height: 44, overflow: 'hidden', borderTopWidth: 1, borderTopColor: 'rgba(201,162,74,0.5)', justifyContent: 'center' },
  tickerViewport: { position: 'absolute', left: 102, right: 0, top: 0, bottom: 0, overflow: 'hidden', justifyContent: 'center' },
  track: { flexDirection: 'row', alignItems: 'center' },
  set: { flexDirection: 'row', alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  itemTitle: { color: '#0B1938', fontWeight: '800', fontSize: 14.5, letterSpacing: -0.2 },
  itemTitleTe: { color: '#1c3834', fontWeight: '700', fontSize: 13.5, letterSpacing: -0.1 },
  langDivider: { color: 'rgba(164, 124, 40, 0.45)', fontSize: 13, marginHorizontal: 3, fontWeight: '300' },
  timeCap: { paddingVertical: 2, paddingHorizontal: 9, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(164,124,40,0.5)', backgroundColor: 'rgba(255,255,255,0.6)' },
  timeText: { color: C.goldD, fontFamily: SERIF, fontStyle: 'italic', fontSize: 12 },
  sep: { width: 6, height: 6, marginLeft: 12, marginRight: 24, backgroundColor: '#e0bb62', transform: [{ rotate: '45deg' }] },
  fadeRight: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 32, zIndex: 5 },
  fadeLeft: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 22, zIndex: 5 },
  fix: { position: 'absolute', left: 6, top: 0, bottom: 0, justifyContent: 'center', zIndex: 20 },
  badgeRow: { flexDirection: 'row', alignItems: 'center' },
  medal: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', zIndex: 2, borderWidth: 1.5, borderColor: '#fff6d6', elevation: 4, shadowColor: '#15302c', shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width: 0, height: 3 } },
  ribbon: { width: 86, height: 30, marginLeft: -13, flexDirection: 'row', alignItems: 'center', paddingLeft: 18 },
  liveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#ff6a5c', marginRight: 5, shadowColor: '#ff6a5c', shadowOpacity: 0.9, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } },
  todayText: { color: '#f4e0a0', fontSize: 10, fontWeight: '800', letterSpacing: 1.8 },
});


// --- Memory Cache for Instant Navigation ---
let cachedPromise: DailyPromise | null = null;
let cachedPromiseThumbnail: string | null = null;
let cachedTodayEvents: ScheduleEvent[] = [];
let cachedEvents: ScheduleEvent[] = [];
let cachedLatestSermons: Sermon[] = [];
let cachedLatestPrayer: any | null = null;
let cachedPrayerCount: number = 0;
let cachedTodayFourVerses: DailyVerse[] = [];
let cachedTodayFourVersesDateStr: string = '';

export const clearHomeScreenVersesCache = () => {
  cachedTodayFourVerses = [];
  cachedTodayFourVersesDateStr = '';
};

export const clearAllHomeScreenCaches = () => {
  cachedPromise = null;
  cachedPromiseThumbnail = null;
  cachedTodayEvents = [];
  cachedEvents = [];
  cachedLatestSermons = [];
  cachedLatestPrayer = null;
  cachedPrayerCount = 0;
  cachedTodayFourVerses = [];
  cachedTodayFourVersesDateStr = '';
};

registerHomeCacheReset(clearAllHomeScreenCaches);

const AnimatedParticle = ({ left, size, duration, delay, color, opacity }: any) => {
  const translateY = React.useRef(new Animated.Value(0)).current;
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(translateY, { toValue: 20, duration: 0, useNativeDriver: true }),
          Animated.timing(fadeAnim, { toValue: 0, duration: 0, useNativeDriver: true })
        ]),
        Animated.parallel([
          Animated.timing(translateY, { toValue: -150, duration: duration, easing: Easing.linear, useNativeDriver: true }),
          Animated.sequence([
            Animated.timing(fadeAnim, { toValue: opacity, duration: duration * 0.3, useNativeDriver: true }),
            Animated.timing(fadeAnim, { toValue: opacity, duration: duration * 0.4, useNativeDriver: true }),
            Animated.timing(fadeAnim, { toValue: 0, duration: duration * 0.3, useNativeDriver: true })
          ])
        ])
      ])
    );
    const timeout = setTimeout(() => {
      anim.start();
    }, delay || 0);
    return () => { clearTimeout(timeout); anim.stop(); };
  }, []);

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          borderRadius: size / 2,
          left: left,
          width: size,
          height: size,
          backgroundColor: color || '#FCD34D',
          opacity: fadeAnim,
          transform: [{ translateY }],
          bottom: '0%'
        }
      ]}
    />
  );
};

let hasShownCelebrationThisSession = false; /* forced refresh */ // Reset by script

// ── Daily Verse Card ───────────────────────────────────────────────────────
// Curated daily shades for each period (rotates each day of the year)
const MORNING_ORANGE_SHADES = [
  '#f97316', // Sunrise Vibrant Orange
  '#fb923c', // Tangerine Glow
  '#ff6b35', // Warm Coral Orange
  '#f59e0b', // Amber Sun Orange
  '#ff7a00', // Electric Sunset Orange
  '#ea580c', // Warm Autumn Rust
  '#f9844a', // Terracotta Dawn
  '#fdba74', // Radiant Apricot
  '#ff5722', // Deep Sunrise Flame
  '#f77f00', // Marigold Orange
  '#d97706', // Honey Gold Orange
  '#fc5c65', // Sunset Coral
  '#e65100', // Rich Deep Orange
  '#ff9f43', // Golden Tangerine
];

const AFTERNOON_BLUE_SHADES = [
  '#3b82f6', // Vivid Afternoon Blue
  '#2563eb', // Royal Cobalt Blue
  '#0284c7', // Deep Ocean Blue
  '#1d4ed8', // Sapphire Blue
  '#0ea5e9', // Horizon Blue
  '#4f46e5', // Indigo Azure
  '#6366f1', // Electric Iris Blue
  '#2980b9', // Belize Blue
  '#3498db', // Summer Sky Blue
  '#1e40af', // Midnight Blue
  '#0984e3', // Electronic Ocean
  '#4338ca', // Deep Royal Blue
  '#5352ed', // Neon Blue
  '#3c40c6', // Majestic Cobalt
];

const EVENING_PURPLE_SHADES = [
  '#a855f7', // Twilight Purple
  '#9333ea', // Deep Amethyst
  '#c084fc', // Radiant Orchid
  '#8b5cf6', // Electric Violet
  '#d946ef', // Fuchsia Twilight
  '#7c3aed', // Imperial Purple
  '#a21caf', // Sunset Berry
  '#e879f9', // Lilac Glow
  '#8e44ad', // Wisteria Purple
  '#6c5ce7', // Exotic Iris
  '#b83280', // Plum Twilight
  '#9b59b6', // Amethyst Dusk
  '#be185d', // Velvet Dusk
  '#706fd3', // Lavender Nightfall
];

const NIGHT_SKYBLUE_SHADES = [
  '#38bdf8', // Luminous Sky Blue
  '#06b6d4', // Cyan Sky
  '#22d3ee', // Electric Ice Sky
  '#0ea5e9', // Clear Sky Blue
  '#67e8f9', // Glacier Blue
  '#00cec9', // Robin Egg Cyan
  '#7dd3fc', // Celestial Azure
  '#00d2d3', // Neon Sky Turquoise
  '#2bcbba', // Aqua Marine Sky
  '#48dbfb', // Vibrant Ice Sky
  '#1dd1a1', // Breeze Aqua
  '#54a0ff', // Clear Daybreak Sky
  '#0abde3', // Pacific Sky
  '#81ecec', // Crystal Sky
];

const getDayIndex = (date: Date = new Date()): number => {
  const epoch = new Date('2026-10-30T00:00:00Z');
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.floor((target.getTime() - epoch.getTime()) / (1000 * 60 * 60 * 24));
  return Math.abs(diffDays);
};

export const getPeriodGreeting = (period: string, t?: any): string => {
  if (!t) return `Good ${period}`;
  const p = (period || '').toLowerCase();
  if (p.includes('morning')) return t('home.greetingMorning');
  if (p.includes('afternoon')) return t('home.greetingAfternoon');
  if (p.includes('evening')) return t('home.greetingEvening');
  if (p.includes('night')) return t('home.greetingNight');
  return `Good ${period}`;
};

export interface LocalizedVerseDisplay {
  primaryVerse: string;
  primaryReference: string;
  secondaryVerse?: string;
  secondaryReference?: string;
  isAvailableInLanguage: boolean;
}

export const getSynchronousVersesForToday = (date: Date = new Date()): DailyVerse[] => {
  const dateStr = date.toDateString();
  if (cachedTodayFourVerses && cachedTodayFourVerses.length >= 4 && cachedTodayFourVersesDateStr === dateStr) {
    return cachedTodayFourVerses;
  }
  cachedTodayFourVersesDateStr = dateStr;
  try {
    const list = VerseNotificationService.getSynchronousInitialVerses(0);
    if (list && list[0]?.verses && list[0].verses.length >= 4) {
      return list[0].verses;
    }
  } catch (_) { }
  try {
    const bulk = require('../../assets/bulk_verses.json');
    const total = bulk.length || 5863;
    const PERIODS = ['Morning', 'Afternoon', 'Evening', 'Night'];
    const indices = VerseNotificationService.getIndicesForDate(date, total, 'rhema');
    return indices.map((idx, pIdx) => {
      const bv = bulk[idx] || {};
      const period = PERIODS[pIdx];
      const bgUrl = getVerseBackgroundUrl({ ...bv, index: idx }, period, idx, date);
      return {
        id: `today_verse_${idx}_${pIdx}`,
        index: idx,
        verseEn: bv.verseEn || '',
        verseTe: bv.verseTe || '',
        referenceEn: bv.referenceEn || '',
        referenceTe: bv.referenceTe || '',
        backgroundUrl: bgUrl,
      };
    });
  } catch (e) {
    const PERIODS = ['Morning', 'Afternoon', 'Evening', 'Night'];
    const defs = [
      { id: 'morning_default', index: 0, verseEn: 'The LORD is my shepherd; I shall not want.', verseTe: 'యెహోవా నా కాపరి నాకు లేమి కలుగదు.', referenceEn: 'Psalms 23:1', referenceTe: 'కీర్తనలు 23:1' },
      { id: 'afternoon_default', index: 1, verseEn: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.', verseTe: 'నీ స్వబుద్ధిని ఆధారము చేసికొనక నీ పూర్ణహృదయముతో యెహోవాయందు నమ్మకముంచుము.', referenceEn: 'Proverbs 3:5', referenceTe: 'సామెతలు 3:5' },
      { id: 'evening_default', index: 2, verseEn: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.', verseTe: 'ప్రయాసపడి భారము మోసికొనుచున్న సమస్త జనులారా, నాయొద్దకు రండి; నేను మీకు విశ్రాంతి కలుగజేతును.', referenceEn: 'Matthew 11:28', referenceTe: 'మత్తయి 11:28' },
      { id: 'night_default', index: 3, verseEn: 'I will both lay me down in peace, and sleep: for thou, LORD, only makest me dwell in safety.', verseTe: 'నెమ్మదితో పరుండి నిద్రపోవుదును; యెహోవా, నెమ్మదిగా నేను నివసించునట్లు చేయువాడవు నీవే.', referenceEn: 'Psalms 4:8', referenceTe: 'కీర్తనలు 4:8' },
    ];
    return defs.map((d, pIdx) => ({
      ...d,
      backgroundUrl: getVerseBackgroundUrl(d, PERIODS[pIdx], d.index, date),
    }));
  }
};

export const getLocalizedVerse = (verse: any, lang: string): LocalizedVerseDisplay => {
  if (!verse) {
    const fallback = getSynchronousVersesForToday()[0];
    return getLocalizedVerse(fallback, lang);
  }

  let result: LocalizedVerseDisplay;

  // 1. If language is English ('en')
  if (lang === 'en') {
    // When English is selected, display both Telugu and English on the card if Telugu is available
    if (verse.verseTe && verse.verseTe.trim().length > 0) {
      result = {
        primaryVerse: verse.verseTe.trim(),
        primaryReference: verse.referenceTe || '',
        secondaryVerse: (verse.verseEn || verse.verse || '').trim(),
        secondaryReference: verse.referenceEn || verse.reference || '',
        isAvailableInLanguage: true,
      };
    } else {
      result = {
        primaryVerse: verse.verseEn || verse.verse || '',
        primaryReference: verse.referenceEn || verse.reference || '',
        isAvailableInLanguage: true,
      };
    }
  } else {
    // 2. Check direct language-specific fields on the verse:
    const cap = lang.charAt(0).toUpperCase() + lang.slice(1);
    const directVerse = verse[`verse${cap}`] || verse[`verse_${lang}`] || verse.translations?.[lang]?.verse || (typeof verse.translations?.[lang] === 'string' ? verse.translations[lang] : undefined);
    const directRef = verse[`reference${cap}`] || verse[`reference_${lang}`] || verse.translations?.[lang]?.reference;

    if (directVerse && typeof directVerse === 'string' && directVerse.trim().length > 0) {
      const locRef = directRef || BibleService.getLocalizedReference(verse.referenceEn || verse.reference || '', lang as any) || verse.referenceEn || '';
      result = {
        primaryVerse: directVerse.trim(),
        primaryReference: locRef,
        secondaryVerse: verse.verseEn ? verse.verseEn.trim() : undefined,
        secondaryReference: verse.referenceEn || '',
        isAvailableInLanguage: true,
      };
    } else if (lang === 'te' && verse.verseTe && verse.verseTe.trim().length > 0) {
      const teRef = verse.referenceTe || BibleService.getLocalizedReference(verse.referenceEn || verse.reference || '', 'te') || verse.referenceEn || '';
      result = {
        primaryVerse: verse.verseTe.trim(),
        primaryReference: teRef,
        secondaryVerse: verse.verseEn ? verse.verseEn.trim() : undefined,
        secondaryReference: verse.referenceEn || '',
        isAvailableInLanguage: true,
      };
    } else {
      const localizedRef = BibleService.getLocalizedReference(verse.referenceEn || verse.reference || '', lang as any);
      result = {
        primaryVerse: verse.verseEn || verse.verse || '',
        primaryReference: localizedRef || verse.referenceEn || verse.reference || '',
        isAvailableInLanguage: false,
      };
    }
  }

  // Failsafe: Never return an empty primaryVerse or primaryReference
  if (!result.primaryVerse || result.primaryVerse.trim().length === 0) {
    const idx = typeof verse.index === 'number' ? verse.index : 0;
    try {
      const bulk = require('../../assets/bulk_verses.json');
      const bv = bulk[idx % bulk.length] || bulk[0];
      if (bv) {
        result = {
          primaryVerse: (lang === 'te' ? bv.verseTe : bv.verseEn) || bv.verseEn || bv.verseTe || '',
          primaryReference: (lang === 'te' ? bv.referenceTe : bv.referenceEn) || bv.referenceEn || bv.referenceTe || '',
          secondaryVerse: lang === 'te' ? bv.verseEn : undefined,
          secondaryReference: lang === 'te' ? bv.referenceEn : undefined,
          isAvailableInLanguage: true,
        };
      }
    } catch (_) { }
  }

  return result;
};

export const getPeriodTheme = (period: string, date: Date = new Date(), t?: any) => {
  const dayIdx = getDayIndex(date);
  const greeting = t ? getPeriodGreeting(period, t) : `Good ${period}`;
  if (period === 'Morning') {
    const color = MORNING_ORANGE_SHADES[dayIdx % MORNING_ORANGE_SHADES.length];
    return { Icon: Sun, color, greeting };
  } else if (period === 'Afternoon') {
    const color = AFTERNOON_BLUE_SHADES[dayIdx % AFTERNOON_BLUE_SHADES.length];
    return { Icon: Sun, color, greeting };
  } else if (period === 'Evening') {
    const color = EVENING_PURPLE_SHADES[dayIdx % EVENING_PURPLE_SHADES.length];
    return { Icon: Sunset, color, greeting };
  } else {
    const color = NIGHT_SKYBLUE_SHADES[dayIdx % NIGHT_SKYBLUE_SHADES.length];
    return { Icon: Moon, color, greeting };
  }
};

const PERIOD_COLORS: Record<string, string[]> = {
  get Morning() { return [getPeriodTheme('Morning').color, '#ea580c']; },
  get Afternoon() { return [getPeriodTheme('Afternoon').color, '#1d4ed8']; },
  get Evening() { return [getPeriodTheme('Evening').color, '#7e22ce']; },
  get Night() { return [getPeriodTheme('Night').color, '#0284c7']; },
};

/**
 * Progressive time-based unlock for Daily Verses:
 * - 12:00 AM – 11:59 AM (hour < 12) : 1 card  (Good Morning)
 * - 12:00 PM –  4:59 PM (hour < 17) : 2 cards (Good Morning + Good Afternoon)
 * -  5:00 PM –  7:59 PM (hour < 20) : 3 cards (Good Morning + Good Afternoon + Good Evening)
 * -  8:00 PM – 11:59 PM (hour >= 20): 4 cards (Good Morning + Good Afternoon + Good Evening + Good Night)
 */
const getUnlockedVersesCount = (date: Date = new Date()): number => {
  const hour = date.getHours();
  if (hour < 12) return 1; // 12:00 AM - 11:59 AM
  if (hour < 17) return 2; // 12:00 PM - 4:59 PM
  if (hour < 20) return 3; // 5:00 PM - 7:59 PM
  return 4;                // 8:00 PM - 11:59 PM
};

const getCurrentPeriod = (date: Date = new Date()): string => {
  const hour = date.getHours();
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  if (hour < 20) return 'Evening';
  return 'Night';
};

const VERSE_PERIODS = ['Morning', 'Afternoon', 'Evening', 'Night'];
const VERSE_THEMES: Record<string, { Icon: any; color: string; greeting: string }> = {
  get Morning() { return getPeriodTheme('Morning'); },
  get Afternoon() { return getPeriodTheme('Afternoon'); },
  get Evening() { return getPeriodTheme('Evening'); },
  get Night() { return getPeriodTheme('Night'); },
};

const getDynamicGradient = (date: Date, period: string, periodIndex: number): readonly [string, string, ...string[]] => {
  const theme = getPeriodTheme(period, date);
  const color = theme.color;
  if (period === 'Morning') {
    return ['#7c2d12', color];
  } else if (period === 'Afternoon') {
    return ['#172554', color];
  } else if (period === 'Evening') {
    return ['#3b0764', color];
  } else {
    return ['#082f49', color];
  }
};

const DailyVerseCard = ({ verse, period, onPress }: { verse: DailyVerse | null; period: string; onPress: () => void }) => {
  const { language, t } = useLanguage();
  if (!verse) return null;
  const colors = PERIOD_COLORS[period] || PERIOD_COLORS.Morning;
  const loc = getLocalizedVerse(verse, language);
  const greeting = getPeriodGreeting(period, t);
  const cardTitle = `🕊️  ${greeting.toUpperCase()} · ${t('home.quickDailyVerse').toUpperCase()}`;
  const bgUrl = getVerseBackgroundUrl(verse, period);

  const cardContent = (
    <>
      {/* Decorative circles */}
      <View style={{ position: 'absolute', top: -30, right: -30, width: 130, height: 130, borderRadius: 65, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)' }} />
      <View style={{ position: 'absolute', bottom: -20, left: -20, width: 100, height: 100, borderRadius: 50, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.15)' }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 }}>
          {cardTitle}
        </Text>
        <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '700' }}>
          {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
        </Text>
      </View>
      <Text style={{
        color: '#fff', fontSize: 16, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
        fontWeight: '700', lineHeight: 24, marginBottom: loc.secondaryVerse && loc.secondaryVerse !== loc.primaryVerse ? 6 : 10,
      }}>
        {loc.primaryVerse}
      </Text>
      {loc.secondaryVerse && loc.secondaryVerse !== loc.primaryVerse ? (
        <Text style={{
          color: 'rgba(255,255,255,0.92)', fontSize: 15, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
          fontStyle: 'italic', lineHeight: 22, fontWeight: '500', marginBottom: 10,
        }}>
          {loc.secondaryVerse}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '700' }}>
          — {loc.secondaryReference && loc.secondaryReference !== loc.primaryReference ? `${loc.primaryReference}   —   ${loc.secondaryReference}` : loc.primaryReference}
        </Text>
        <View style={{
          flexDirection: 'row', alignItems: 'center', gap: 4,
          backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
        }}>
          <BookOpen size={14} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{t('home.readFullVerse')}</Text>
        </View>
      </View>
    </>
  );

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={{ marginHorizontal: 0, marginBottom: 20 }}>
      <CachedImageBackground
        source={{ uri: bgUrl }}
        style={{
          borderRadius: 20, padding: 20, overflow: 'hidden',
          shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 8,
        }}
        imageStyle={{ borderRadius: 20 }}
        resizeMode="cover"
      >
        <LinearGradient
          colors={['rgba(0,0,0,0.3)', 'rgba(0,0,0,0.85)']}
          style={StyleSheet.absoluteFillObject}
        />
        {cardContent}
      </CachedImageBackground>
    </TouchableOpacity>
  );
};
// ─────────────────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const profileDrawer = useProfileDrawerActions();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { user, signOut, member: authMember } = useAuth();
  const { activeChurch, isImpersonating, impersonatedBranchName, stopImpersonation } = useChurch();
  const { mode, toggleTheme, colors, appearance, quickActionsStyle } = useTheme();
  const screenTheme = useMemo(() => getScreenTheme(appearance), [appearance]);
  const isDark = screenTheme.isDark;
  const { language, setLanguage, languages, t } = useLanguage();
  const [member, setMember] = useState<AppMember | null>(authMember as AppMember | null);
  const [promise, setPromise] = useState<DailyPromise | null>(cachedPromise);
  const [todayEvents, setTodayEvents] = useState<ScheduleEvent[]>(cachedTodayEvents);
  const [events, setEvents] = useState<ScheduleEvent[]>(cachedEvents);
  const [latestSermons, setLatestSermons] = useState<Sermon[]>(cachedLatestSermons);
  const latestSermon = latestSermons[0] || null;
  const [latestPrayer, setLatestPrayer] = useState<any | null>(cachedLatestPrayer);
  const [prayerCount, setPrayerCount] = useState(cachedPrayerCount);
  const [loading, setLoading] = useState(false);
  const [initialFetchDone, setInitialFetchDone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dynamicHeaderHeight, setDynamicHeaderHeight] = useState(0);
  const [todayVerse, setTodayVerse] = useState<DailyVerse | null>(null);
  const [todayPeriod, setTodayPeriod] = useState<string>(getCurrentPeriod());
  // Phase 8: Member Service Duty & Roster Notification Banner
  const [upcomingDuty, setUpcomingDuty] = useState<MemberServiceDuty | null>(null);
  const isHomeFocused = useIsFocused();
  const [homeLiveVideoId, setHomeLiveVideoId] = useState<string | null>(null);
  const [homeLiveTitle, setHomeLiveTitle] = useState<string>('');
  const [homeIsLive, setHomeIsLive] = useState<boolean>(false);

  const refreshHomeLiveStream = useCallback(async () => {
    try {
      const targetChurchId = activeChurch?.id || 'rhema';
      const churchDoc = await firestore()
        .collection('Rhema Church')
        .doc(targetChurchId)
        .get();

      let churchData: any = null;
      const expectedChannelId = targetChurchId === 'rhema' ? RHEMA_YOUTUBE_CHANNEL_ID : undefined;
      if (churchDoc.exists) {
        churchData = churchDoc.data();
        const lData = churchData?.youtubeLiveState;
        const liveVid = lData?.videoId;
        if (lData?.isLive && liveVid) {
          const vCheck = await checkVideoLiveStatus(liveVid, expectedChannelId);
          if (!vCheck.channelMismatch && (vCheck.status === 'live' || vCheck.isLiveNow)) {
            setHomeLiveVideoId(liveVid);
            setHomeLiveTitle(lData.title || vCheck.title || 'Live Worship Service');
            setHomeIsLive(true);
            return;
          }
        }
      }

      const targetUrl = resolveRhemaYoutubeUrl(
        churchData?.socialLinks?.youtube ||
        churchData?.youtubeChannelUrl ||
        churchData?.youtubeLiveUrl ||
        activeChurch?.socialLinks?.youtube
      );
      const liveResult = await findActiveLiveStream(targetUrl, expectedChannelId);
      if (liveResult.status === 'live' && liveResult.isLiveNow && liveResult.videoId) {
        setHomeLiveVideoId(liveResult.videoId);
        setHomeLiveTitle(liveResult.title || 'Live Worship Service');
        setHomeIsLive(true);
        return;
      }

      setHomeIsLive(false);
      setHomeLiveVideoId(null);
    } catch {
      // Keep current live state silently on transient network errors
    }
  }, [activeChurch?.id, activeChurch?.socialLinks?.youtube]);

  useEffect(() => {
    const targetChurchId = activeChurch?.id || 'rhema';
    const expectedChannelId = targetChurchId === 'rhema' ? RHEMA_YOUTUBE_CHANNEL_ID : undefined;
    const unsubChurch = firestore()
      .collection('Rhema Church')
      .doc(targetChurchId)
      .onSnapshot(
        async (snapshot) => {
          if (!snapshot.exists) return;
          const lData = snapshot.data()?.youtubeLiveState;
          const liveVid = lData?.videoId;
          if (lData?.isLive && liveVid) {
            const vCheck = await checkVideoLiveStatus(liveVid, expectedChannelId);
            if (!vCheck.channelMismatch && (vCheck.status === 'live' || vCheck.isLiveNow)) {
              setHomeLiveVideoId(liveVid);
              setHomeLiveTitle(lData.title || vCheck.title || 'Live Worship Service');
              setHomeIsLive(true);
            } else if (vCheck.channelMismatch || vCheck.status === 'completed' || vCheck.hasEnded) {
              setHomeIsLive(false);
              setHomeLiveVideoId(null);
            }
          } else if (lData && !lData.isLive) {
            setHomeIsLive(false);
            setHomeLiveVideoId(null);
          }
        },
        () => { }
      );

    // Defer initial external YouTube discovery until interactions settle so 1st launch UI stays instant
    const interactionHandle = InteractionManager.runAfterInteractions(() => {
      refreshHomeLiveStream();
    });
    const pollTimer = setInterval(refreshHomeLiveStream, 60000);
    return () => {
      interactionHandle?.cancel?.();
      unsubChurch();
      clearInterval(pollTimer);
    };
  }, [activeChurch?.id, refreshHomeLiveStream]);

  // Inline YouTube live player removed per user preference; users access the stream via the dedicated YouTube Live screen.
  const renderInlineLiveYouTubeCard = () => null;

  useEffect(() => {
    const cId = activeChurch?.id || 'rhema';
    const mId = authMember?.id;
    if (!cId || !mId) {
      setUpcomingDuty(null);
      return;
    }

    const unsub = ServiceRosterService.listenMemberUpcomingDuties(cId, mId, (duties) => {
      setUpcomingDuty(duties[0] || null);
    });

    return () => unsub();
  }, [activeChurch?.id, authMember?.id]);
  // Floating Live Celebrations State
  const [liveCelebrations, setLiveCelebrations] = useState<any[]>([]);
  const [unreadLiveMsgs, setUnreadLiveMsgs] = useState(0);
  const pan = useRef(new Animated.ValueXY()).current;
  const emojiAnim = useRef(new Animated.Value(0)).current;
  const waveAnim = useRef(new Animated.Value(0)).current;
  const curveLineAnim = useRef(new Animated.Value(0)).current;
  const [currentEmojiIdx, setCurrentEmojiIdx] = useState(0);
  const bellRingAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(2600),
        Animated.timing(bellRingAnim, {
          toValue: 1,
          duration: 850,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(bellRingAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bellRingAnim]);

  const bellRotate = bellRingAnim.interpolate({
    inputRange: [0, 0.12, 0.25, 0.38, 0.52, 0.66, 0.8, 1],
    outputRange: ['0deg', '-18deg', '16deg', '-12deg', '8deg', '-4deg', '2deg', '0deg'],
  });

  // Load today's daily verse & listen to foreground resume for date advancement
  useEffect(() => {
    let active = true;
    const loadCurrentVerse = () => {
      const period = getCurrentPeriod();
      setTodayPeriod(period);
      VerseNotificationService.getVerseForDate(new Date(), period, false).then(async v => {
        if (!active) return;
        if (v) {
          if (language !== 'en') {
            const lv = await VerseNotificationService.localizeVerse(v, language as any);
            if (active) setTodayVerse(lv);
          } else {
            if (active) setTodayVerse(v);
          }
        }
      }).catch(() => { });
    };

    loadCurrentVerse();

    // Re-check periodically & on app focus so date/period changes reflect immediately
    const interval = setInterval(loadCurrentVerse, 60000);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        loadCurrentVerse();
      }
    });

    return () => {
      active = false;
      clearInterval(interval);
      sub.remove();
    };
  }, [language]);

  const allCelebrationsRef = useRef<{ churchId: string; dateStr: string; list: any[] } | null>(null);

  const appendSelfCelebrations = (baseTodays: any[], ist: any) => {
    const todays = [...baseTodays];
    if (!member) return todays;
    const { matchesIstCelebrationDay } = require('../utils/celebrationDateHelper');
    const mAny = member as any;
    const selfChecks = [
      {
        raw: mAny.Birthdate || mAny.dob || mAny.birthdate || mAny.dateOfBirth || mAny.birthday,
        suffix: 'bday',
        type: 'Birthday',
      },
      {
        raw: mAny.Anniversary_Date__c || mAny.anniversaryDate || mAny.marriageDate || mAny.weddingAnniversary || mAny.anniversary,
        suffix: 'anniv',
        type: 'Wedding Anniversary',
      },
      {
        raw: mAny.Baptism_Date__c || mAny.baptismDate || mAny.baptism,
        suffix: 'bap',
        type: 'Baptism Anniversary',
      },
    ];

    const selfId = String(mAny.id || mAny.Id || 'self');
    const selfName = String(mAny.name || mAny.firstName || 'Member').trim();
    const selfPhone10 = String(mAny.phone || mAny.mobile || '').replace(/\D/g, '').slice(-10);

    for (const chk of selfChecks) {
      if (!matchesIstCelebrationDay(chk.raw, ist)) continue;
      const alreadyInTodays = todays.some(
        (t: any) =>
          t.type === chk.type &&
          (t.memberId === selfId ||
            t.Id === selfId ||
            (selfPhone10 &&
              String(t.directPhone || t.Phone || t.phone || '')
                .replace(/\D/g, '')
                .slice(-10) === selfPhone10 &&
              String(t.Name || t.name || '').trim().toLowerCase() === selfName.toLowerCase()))
      );
      if (!alreadyInTodays) {
        todays.push({
          ...member,
          id: `${selfId}_${chk.suffix}`,
          memberId: selfId,
          Id: selfId,
          Name: selfName,
          name: selfName,
          type: chk.type,
          celebrationType: chk.type,
          isSelf: true,
        });
      }
    }
    return todays;
  };

  const fetchLiveCelebrations = async () => {
    if (!activeChurch?.id) return;
    try {
      const FirestoreService = require('../services/FirestoreService').default;
      const {
        getIstCalendarParts,
        extractTodaysCelebrants,
      } = require('../utils/celebrationDateHelper');

      const ist = getIstCalendarParts();
      const celebCacheKey = `home_live_celebrations_${activeChurch.id}_${ist.dateStr}_v1`;

      // Reuse today's cached celebrants list immediately if already fetched for this church/day
      if (
        allCelebrationsRef.current &&
        allCelebrationsRef.current.churchId === activeChurch.id &&
        allCelebrationsRef.current.dateStr === ist.dateStr
      ) {
        setLiveCelebrations(appendSelfCelebrations(allCelebrationsRef.current.list, ist));
        return;
      }

      const cached = await readInstantCache<any[]>(celebCacheKey).catch(() => null);
      if (cached?.data) {
        allCelebrationsRef.current = { churchId: activeChurch.id, dateStr: ist.dateStr, list: cached.data };
        setLiveCelebrations(appendSelfCelebrations(cached.data, ist));
        if (!cached.isStale && Date.now() - cached.fetchedAt < 5 * 60_000) {
          return;
        }
      }

      const allCelebs = await FirestoreService.getAllCelebrations(activeChurch.id);
      const todaysBase = extractTodaysCelebrants(allCelebs, ist);
      allCelebrationsRef.current = { churchId: activeChurch.id, dateStr: ist.dateStr, list: todaysBase };
      writeInstantCache(celebCacheKey, todaysBase).catch(() => {});

      setLiveCelebrations(appendSelfCelebrations(todaysBase, ist));
    } catch (e) {
      console.error(e);
    }
  };

  // Initialize to mount timestamp so initial focus does not duplicate fetchData() queries
  const lastHomeFocusRefreshAtRef = useRef<number>(Date.now());

  useEffect(() => {
    const handle = InteractionManager.runAfterInteractions(() => {
      fetchLiveCelebrations();
    });
    return () => handle?.cancel?.();
  }, [activeChurch?.id, member]);

  useFocusEffect(
    React.useCallback(() => {
      // Refresh current time on focus to unlock new time-based cards immediately
      setCurrentTime(new Date());

      const nowMs = Date.now();
      const shouldRevalidate = nowMs - lastHomeFocusRefreshAtRef.current >= 25_000;

      if (shouldRevalidate) {
        lastHomeFocusRefreshAtRef.current = nowMs;
        const churchKey = activeChurch?.id || 'rhema';

        // Re-fetch latest daily promise on focus when cooldown elapsed
        FirestoreService.getDailyPromise(true).then((fresh) => {
          if (fresh) {
            cachedPromise = fresh;
            setPromise(fresh);
            AsyncStorage.setItem('@cached_daily_promise', JSON.stringify(fresh)).catch(() => { });
            cachedPromiseThumbnail = fresh.imageUrl || null;
            setPromiseThumbnail(fresh.imageUrl || null);
          }
        }).catch(() => { });

        // Re-fetch latest published sermons and update instant cache
        FirestoreService.getLatestSermons(2).then((fresh) => {
          if (fresh && fresh.length > 0) {
            cachedLatestSermons = fresh;
            setLatestSermons(fresh);
            writeInstantCache(`home_latest_sermons_${churchKey}_v1`, fresh).catch(() => { });
          }
        }).catch(() => { });

        // Re-fetch today's 4 daily verses and update instant cache
        VerseNotificationService.getTodayVerses(true).then((freshVerses) => {
          if (freshVerses && freshVerses.length >= 4) {
            const today = new Date();
            const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
            cachedTodayFourVerses = freshVerses;
            setTodayFourVerses(freshVerses);
            writeInstantCache(`home_today_verses_${language}_v1`, {
              date: todayStr,
              verses: freshVerses,
            }).catch(() => { });
            if (language !== 'en') {
              VerseNotificationService.localizeVerses(freshVerses, language as any).then(lv => {
                if (lv) {
                  cachedTodayFourVerses = lv;
                  setTodayFourVerses(lv);
                  writeInstantCache(`home_today_verses_${language}_v1`, {
                    date: todayStr,
                    verses: lv,
                  }).catch(() => { });
                }
              }).catch(() => { });
            }
          }
        }).catch(() => { });

        refreshHomeLiveStream();

        const curPeriod = getCurrentPeriod();
        VerseNotificationService.getVerseForDate(new Date(), curPeriod, true).then(v => {
          if (v) {
            if (language !== 'en') {
              VerseNotificationService.localizeVerse(v, language as any).then(lv => setTodayVerse(lv));
            } else {
              setTodayVerse(v);
            }
          }
        }).catch(() => { });
      }

      if (liveCelebrations.length === 0 || !activeChurch?.id) return;

      const { getIstCalendarParts } = require('../utils/celebrationDateHelper');
      const todayStr = getIstCalendarParts().dateStr;
      const unsubscribe = firestore()
        .collection('Rhema Church')
        .doc(activeChurch.id)
        .collection('live_celebrations')
        .doc(todayStr)
        .collection('messages')
        .orderBy('createdAt', 'desc')
        .limit(30)
        .onSnapshot(async (snapshot) => {
          if (!snapshot) return;
          const lastRead = await AsyncStorage.getItem(`@lastReadCeleb_${todayStr}`);
          const lastReadTime = lastRead ? parseInt(lastRead, 10) : 0;

          let unread = 0;
          snapshot.docs.forEach(doc => {
            const data = doc.data();
            const msgTime = data.createdAt?.toMillis?.() || (typeof data.createdAt === 'number' ? data.createdAt : 0);
            if (msgTime > lastReadTime) {
              unread++;
            }
          });
          setUnreadLiveMsgs(unread);
        });

      return () => unsubscribe();
    }, [liveCelebrations.length, activeChurch?.id])
  );

  // Load saved position (Commented out to reset position)
  /*
  AsyncStorage.getItem('@live_celebrations_pos').then(val => {
    if (val) {
      try {
        const { x, y } = JSON.parse(val);
        if (typeof x === 'number' && typeof y === 'number' && !isNaN(x) && !isNaN(y) && Math.abs(x) < 2000 && Math.abs(y) < 2000) {
          pan.setValue({ x, y });
        } else {
           AsyncStorage.removeItem('@live_celebrations_pos');
        }
      } catch (e) {}
    }
  });
  */
  useEffect(() => {
    if (liveCelebrations.length === 0) return;
    const interval = setInterval(() => {
      Animated.sequence([
        Animated.timing(emojiAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(emojiAnim, { toValue: 0, duration: 250, useNativeDriver: true })
      ]).start(() => {
        setCurrentEmojiIdx(prev => (prev + 1) % 4);
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [liveCelebrations.length]);

  useEffect(() => {
    if (liveCelebrations.length === 0) return;
    const wave = Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(waveAnim, { toValue: 0, duration: 800, useNativeDriver: true }),
        Animated.delay(1500)
      ])
    );
    wave.start();
    return () => wave.stop();
  }, [liveCelebrations.length]);

  useEffect(() => {
    const anim = Animated.loop(
      Animated.timing(curveLineAnim, {
        toValue: 1,
        duration: 12000, // Doubled to maintain speed since travel distance is much larger
        easing: Easing.linear, // Prevents jumping/stuttering from default ease-in-out
        useNativeDriver: false,
      })
    );
    anim.start();
    return () => anim.stop();
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (e, gestureState) => Math.abs(gestureState.dx) > 5 || Math.abs(gestureState.dy) > 5,
      onPanResponderGrant: () => {
        pan.setOffset({
          x: (pan.x as any)._value,
          y: (pan.y as any)._value
        });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (e, gesture) => {
        pan.flattenOffset();
        AsyncStorage.setItem('@live_celebrations_pos', JSON.stringify({ x: (pan.x as any)._value, y: (pan.y as any)._value }));
      }
    })
  ).current;

  const getEmoji = () => {
    const emojis = ['🎂', '💍', '💧', '🎉'];
    return emojis[currentEmojiIdx];
  };

  const [activeMeeting, setActiveMeeting] = useState<any | null>(null);
  const isGuest = user?.isAnonymous;

  const [promiseThumbnail, setPromiseThumbnail] = useState<string | null>(cachedPromiseThumbnail);
  const [carouselSlide, setCarouselSlide] = useState(0); // 0 = text, 1 = image
  const carouselScrollRef = useRef<ScrollView>(null);

  // Daily Verses & Custom Promise Carousel State
  // Unified slide count for both Custom Promise and 4 Daily Verses
  const getUnifiedSlideCount = () => {
    const customSlides = (promise ? 1 : 0) + (promise && promiseThumbnail ? 1 : 0);
    const versesCount = visibleVerses.length;
    const timingsCount = hasServiceTimings ? 1 : 0;
    return customSlides + (versesCount > 0 ? versesCount : (customSlides > 0 ? 0 : 1)) + timingsCount;
  };
  const useWeChristianDailyPromise = true;
  const hasServiceTimings = !!(activeChurch?.serviceTimings && activeChurch.serviceTimings.length > 0);
  const [todayFourVerses, setTodayFourVerses] = useState<DailyVerse[]>(() => {
    if (cachedTodayFourVerses && cachedTodayFourVerses.length >= 4 && cachedTodayFourVerses[0]?.backgroundUrl) return cachedTodayFourVerses;
    try {
      const initial = getSynchronousVersesForToday();
      if (initial && initial.length >= 4) {
        cachedTodayFourVerses = initial;
        return initial;
      }
    } catch (_) { }
    return getSynchronousVersesForToday();
  });
  const [currentTime, setCurrentTime] = useState(new Date());

  // Periodically refresh time every 60s
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // Time-based progressive unlocked verses (Morning -> +Afternoon -> +Evening -> +Night)
  const unlockedCount = getUnlockedVersesCount(currentTime);
  const allVerses = todayFourVerses && todayFourVerses.length >= 4
    ? todayFourVerses
    : getSynchronousVersesForToday(currentTime);
  const visibleVerses = allVerses.slice(0, Math.min(allVerses.length, unlockedCount));
  const verseAutoScrollTimer = useRef<any>(null);
  const captureVerseRef = useRef<ViewShot>(null);
  const capturePromiseRef = useRef<ViewShot>(null);
  const [captureVerseConfig, setCaptureVerseConfig] = useState<{ verse: DailyVerse; period: string; theme: any } | null>(null);
  const [isSavingCard, setIsSavingCard] = useState(false);
  const [isSharingCard, setIsSharingCard] = useState(false);

  // Sermons Card Swipeable & Auto-Scroll Carousel State
  const [sermonSlide, setSermonSlide] = useState(0);
  const [sermonCardWidth, setSermonCardWidth] = useState(0);
  const sermonScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (sermonCardWidth <= 0) return;
    const timer = setInterval(() => {
      setSermonSlide(prev => {
        const next = (prev + 1) % 3;
        sermonScrollRef.current?.scrollTo({ x: next * sermonCardWidth, animated: true });
        return next;
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [sermonCardWidth]);

  const sermonSlideRef = useRef(0);
  const sermonCardWidthRef = useRef(0);
  sermonSlideRef.current = sermonSlide;
  sermonCardWidthRef.current = sermonCardWidth;

  const quickActionsGridItems = [
    // Row 1: Core Worship
    {
      id: 'sermons',
      title: t('home.quickSermons') || 'Sermons',
      icon: require('../../assets/retro_mic_3d.png'),
      onPress: () => navigation.navigate('Sermons'),
    },
    {
      id: 'events',
      title: t('home.quickEvents') || 'Events',
      icon: require('../../assets/3d_events.png'),
      onPress: () => navigation.navigate('Events'),
    },
    {
      id: 'songs',
      title: t('home.quickSongs') || 'Songs',
      icon: require('../../assets/3d_sermons.png'),
      onPress: () => handleGuestProtectedNavigation('Songs'),
    },
    {
      id: 'give',
      title: language === 'en' ? 'Give' : t('home.quickGiving') || 'Give',
      icon: require('../../assets/3d_give.png'),
      onPress: () => {
        if (!activeChurch?.features?.hasGiving) {
          setAlertConfig({
            visible: true,
            title: 'Coming Soon',
            message: 'Online donations via the app are coming soon. Please contact the church administration for offline donation options.',
            type: 'info'
          });
        } else {
          handleGuestProtectedNavigation('Give');
        }
      },
    },
    // Row 2: Spiritual Growth & Engagement
    {
      id: 'daily_verse',
      title: t('home.quickDailyVerse') || 'Daily Verse',
      icon: require('../../assets/3d_daily_verse.png'),
      onPress: () => {
        if (todayVerse) {
          navigation.navigate('VerseOfTheDay', { verseId: todayVerse.id, period: todayPeriod });
        } else if (visibleVerses && visibleVerses.length > 0) {
          navigation.navigate('VerseOfTheDay', { verseId: visibleVerses[0].id, period: VERSE_PERIODS[0] || 'Morning' });
        } else {
          handleGuestProtectedNavigation('Promise');
        }
      },
    },
    {
      id: 'attendance',
      title: t('nav.attendance') || 'Attendance',
      icon: require('../../assets/3d_attendance.png'),
      onPress: () => navigation.navigate('Attendance'),
    },
    {
      id: 'notes',
      title: t('home.quickSermonNotes') || 'Notes',
      icon: require('../../assets/3d_sermon_notes.png'),
      onPress: () => handleGuestProtectedNavigation('MemberNotes'),
    },
    {
      id: 'quiz',
      title: t('home.quickBibleQuiz') || 'Bible Quiz',
      icon: require('../../assets/3d_bible_quiz.png'),
      onPress: () => navigation.navigate('BibleQuizHome'),
    },
    // Row 3: Community & Multimedia
    {
      id: 'kids_ministry',
      title: 'Rhema Kids',
      icon: require('../../assets/gallery_3d_family.png'),
      onPress: () => navigation.navigate('KidsMinistry'),
    },
    {
      id: 'members',
      title: t('home.quickMembers') || 'Members',
      icon: require('../../assets/3d_members_family.png'),
      onPress: () => handleOpenMembers(),
    },
    {
      id: 'meetings',
      title: 'Online Meetings',
      icon: require('../../assets/3d_online_meetings.png'),
      onPress: () => navigation.navigate('OnlineMeetings'),
    },
    {
      id: 'gallery',
      title: t('home.gallery') || 'Gallery',
      icon: require('../../assets/3d_gallery.png'),
      onPress: () => navigation.navigate('Gallery'),
    },
    {
      id: 'myService',
      title: t('nav.serviceRoster') === 'nav.serviceRoster' ? 'Service Roster' : t('nav.serviceRoster'),
      icon: require('../../assets/gallery_3d_stage.png'),
      onPress: () => navigation.navigate('MyService'),
    },
    {
      id: 'youtube',
      title: t('home.quickYoutubeLive') || 'YouTube Live',
      icon: require('../../assets/3d_youtube.png'),
      onPress: () => {
        const yUrl = resolveRhemaYoutubeUrl(activeChurch?.socialLinks?.youtube);
        navigation.navigate('YouTubeLive', {
          channelUrl: yUrl,
          streamsUrl: RHEMA_YOUTUBE_STREAMS_URL,
          videoId: homeIsLive ? homeLiveVideoId || undefined : undefined,
          title: homeIsLive ? homeLiveTitle || undefined : undefined,
        });
      },
    },
    {
      id: 'testimonies',
      title: t('nav.testimonies') === 'nav.testimonies' ? 'Testimonies' : t('nav.testimonies'),
      icon: require('../../assets/3d_party_popper.png'),
      onPress: () => navigation.navigate('Testimonies'),
    },
  ];

  const sermonPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy) && Math.abs(g.dx) > 8,
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > Math.abs(g.dy) && Math.abs(g.dx) > 8,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        const width = sermonCardWidthRef.current || 140;
        const cur = sermonSlideRef.current;
        if (g.dx < -20 || g.dx > 20) {
          const next = g.dx < 0 ? (cur + 1) % 3 : (cur + 2) % 3;
          setSermonSlide(next);
          sermonScrollRef.current?.scrollTo({ x: next * width, animated: true });
        }
      },
    })
  ).current;

  // Automatically localize the 4 Daily Verses when language changes or when verses are fetched
  useEffect(() => {
    if (!todayFourVerses || todayFourVerses.length === 0) return;
    if (language === 'en') return;

    let isMounted = true;
    VerseNotificationService.localizeVerses(todayFourVerses, language as any)
      .then(localized => {
        if (!isMounted || !localized) return;
        const cap = language.charAt(0).toUpperCase() + language.slice(1);
        const hasLocalized = localized.some((v: any) => v[`verse${cap}`]);
        if (hasLocalized) {
          cachedTodayFourVerses = localized;
          setTodayFourVerses(localized);
        }
      })
      .catch(() => { });

    return () => {
      isMounted = false;
    };
  }, [language, todayFourVerses.length]);

  // -- Sticky Header Animation --
  const [onlineMeetingsY, setOnlineMeetingsY] = useState(0);
  const [quickAccessY, setQuickAccessY] = useState(0);
  const [showAllBento, setShowAllBento] = useState(false);

  const scrollY = useRef(new Animated.Value(0)).current;
  const headerPadding = Math.max(insets.top + 8, Platform.OS === 'ios' ? 50 : (StatusBar.currentHeight ? StatusBar.currentHeight + 12 : 36));
  // Hero draws edge-to-edge behind a transparent status bar, so push content below camera cut-out / notifications
  const heroTopInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0,
    Platform.OS === 'ios' ? 54 : 50
  ) + 2;
  const [heroHeight, setHeroHeight] = useState(300);
  const HEADER_SCROLL_DISTANCE = 85;
  const headerTranslateY = scrollY.interpolate({
    inputRange: [0, HEADER_SCROLL_DISTANCE],
    outputRange: [0, -HEADER_SCROLL_DISTANCE],
    extrapolate: 'clamp'
  });
  const topRowOpacity = scrollY.interpolate({
    inputRange: [0, HEADER_SCROLL_DISTANCE / 1.5],
    outputRange: [1, 0],
    extrapolate: 'clamp'
  });

  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: 'success' | 'info' | 'error' | 'warning';
  }>({
    visible: false,
    title: '',
    message: '',
    type: 'info'
  });

  const fetchData = async () => {
    try {
      const churchKey = activeChurch?.id || 'rhema';
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      lastHomeFocusRefreshAtRef.current = Date.now();

      // 1. Hydrate Home cards from local phone cache immediately on cold boot (0ms perceived load)
      if (!promise) {
        AsyncStorage.getItem('@cached_daily_promise').then(val => {
          if (val && !promise) {
            try {
              const cached = JSON.parse(val);
              if (cached.date === todayStr) {
                setPromise(cached);
                if (cached.imageUrl) setPromiseThumbnail(cached.imageUrl);
              } else {
                AsyncStorage.removeItem('@cached_daily_promise');
              }
            } catch (e) { }
          }
        }).catch(() => { });
      }

      if (cachedTodayEvents.length === 0) {
        readInstantCache<ScheduleEvent[]>(`home_today_events_${churchKey}_v1`).then(cached => {
          if (cached?.data && cachedTodayEvents.length === 0) {
            cachedTodayEvents = cached.data;
            setTodayEvents(cached.data);
          }
        }).catch(() => { });
      }

      if (cachedEvents.length === 0) {
        readInstantCache<ScheduleEvent[]>(`home_upcoming_events_${churchKey}_v1`).then(cached => {
          if (cached?.data && cachedEvents.length === 0) {
            cachedEvents = cached.data;
            setEvents(cached.data);
          }
        }).catch(() => { });
      }

      if (cachedLatestSermons.length === 0) {
        readInstantCache<Sermon[]>(`home_latest_sermons_${churchKey}_v1`).then(cached => {
          if (cached?.data?.length && cachedLatestSermons.length === 0) {
            cachedLatestSermons = cached.data;
            setLatestSermons(cached.data);
          }
        }).catch(() => { });
      }

      if (cachedTodayFourVerses.length === 0) {
        readInstantCache<{ date: string; verses: DailyVerse[] }>(`home_today_verses_${language}_v1`).then(cached => {
          if (cached?.data?.date === todayStr && cached.data.verses?.length && cachedTodayFourVerses.length === 0) {
            cachedTodayFourVerses = cached.data.verses;
            setTodayFourVerses(cached.data.verses);
          }
        }).catch(() => { });
      }

      // 2. Fetch Member Details non-blocking (reuse AuthContext member immediately to skip duplicate phone scans)
      const knownMemberId = authMember?.id || member?.id;
      if (knownMemberId) {
        FirestoreService.updateLastAppOpened(knownMemberId);
        FirestoreService.getPrayerRequests({
          contactId: knownMemberId,
          ownOnly: true,
          skipComments: true,
          limit: 20,
        }).then((prayers: any[]) => {
          if (prayers && prayers.length > 0) {
            cachedLatestPrayer = prayers[0];
            cachedPrayerCount = prayers.length;
            setLatestPrayer(cachedLatestPrayer);
            setPrayerCount(cachedPrayerCount);
          }
        }).catch(() => { });
      } else if (user?.phoneNumber) {
        FirestoreService.checkContactExists(user.phoneNumber).then((res: any) => {
          if (res?.exists && res?.member) {
            setMember(res.member);
            const mId = res.member.id;
            FirestoreService.updateLastAppOpened(mId);
            FirestoreService.getPrayerRequests({
              contactId: mId,
              ownOnly: true,
              skipComments: true,
              limit: 20,
            }).then((prayers: any[]) => {
              if (prayers && prayers.length > 0) {
                cachedLatestPrayer = prayers[0];
                cachedPrayerCount = prayers.length;
                setLatestPrayer(cachedLatestPrayer);
                setPrayerCount(cachedPrayerCount);
              }
            }).catch(() => { });
          }
        }).catch(() => { });
      }

      // 3. Fetch Daily Promise non-blocking
      FirestoreService.getDailyPromise().then((prom: any) => {
        if (prom) {
          cachedPromise = prom;
          setPromise(prom);
          AsyncStorage.setItem('@cached_daily_promise', JSON.stringify(prom)).catch(() => { });
          if (prom.imageUrl) {
            cachedPromiseThumbnail = prom.imageUrl;
            setPromiseThumbnail(prom.imageUrl);
          } else {
            cachedPromiseThumbnail = null;
            setPromiseThumbnail(null);
          }
        } else {
          cachedPromise = null;
          setPromise(null);
          AsyncStorage.removeItem('@cached_daily_promise').catch(() => { });
          cachedPromiseThumbnail = null;
          setPromiseThumbnail(null);
        }
      }).catch(() => { });

      // 3b. Fetch Today's 4 Verses for Carousel
      VerseNotificationService.getTodayVerses(true).then((verses: DailyVerse[]) => {
        if (verses && verses.length > 0) {
          cachedTodayFourVerses = verses;
          setTodayFourVerses(verses);
          writeInstantCache(`home_today_verses_${language}_v1`, {
            date: todayStr,
            verses,
          }).catch(() => { });
          if (language !== 'en') {
            VerseNotificationService.localizeVerses(verses, language as any).then(lv => {
              if (lv) {
                cachedTodayFourVerses = lv;
                setTodayFourVerses(lv);
                writeInstantCache(`home_today_verses_${language}_v1`, {
                  date: todayStr,
                  verses: lv,
                }).catch(() => { });
              }
            }).catch(() => { });
          }
        }
      }).catch(() => { });

      // 4. Fetch Today's Events non-blocking
      FirestoreService.getTodayEvents().then((ev: any) => {
        cachedTodayEvents = ev || [];
        setTodayEvents(cachedTodayEvents);
        writeInstantCache(`home_today_events_${churchKey}_v1`, cachedTodayEvents).catch(() => { });
      }).catch(() => { });

      // 5. Fetch Upcoming Events non-blocking
      FirestoreService.getUpcomingEvents(3).then((ev: any) => {
        cachedEvents = ev || [];
        setEvents(cachedEvents);
        writeInstantCache(`home_upcoming_events_${churchKey}_v1`, cachedEvents).catch(() => { });
      }).catch(() => { });

      // 6. Fetch Latest Sermons non-blocking
      FirestoreService.getLatestSermons(2).then((s: any) => {
        if (s && s.length > 0) {
          cachedLatestSermons = s;
          setLatestSermons(cachedLatestSermons);
          writeInstantCache(`home_latest_sermons_${churchKey}_v1`, cachedLatestSermons).catch(() => { });
        }
      }).catch(() => { });

    } catch (error) {
      console.error('Error fetching home data:', error);
    } finally {
      // Unblock UI immediately so skeletons/cached UI can render while background fetches run
      setLoading(false);
      setInitialFetchDone(true);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user, activeChurch?.id]);

  useEffect(() => {
    if (authMember) {
      setMember(authMember as AppMember);
    }
  }, [authMember]);

  // Listen for Live/Upcoming Google Meets
  useEffect(() => {
    if (!activeChurch?.id) return;
    const unsubscribe = firestore()
      .collection('Rhema Church')
      .doc(activeChurch.id)
      .collection('online_meetings')
      .where('status', 'in', ['upcoming', 'live'])
      .onSnapshot((snapshot) => {
        if (!snapshot.empty) {
          const meetings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          // Assuming the first returned is the active one, or sort by startTime
          setActiveMeeting(meetings[0]);
        } else {
          setActiveMeeting(null);
        }
      });
    return () => unsubscribe();
  }, [activeChurch?.id]);

  // Real-time listener for Today's Daily Promise so updates reflect immediately
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    FirestoreService.listenDailyPromise((freshPromise) => {
      if (freshPromise) {
        cachedPromise = freshPromise;
        setPromise(freshPromise);
        AsyncStorage.setItem('@cached_daily_promise', JSON.stringify(freshPromise));
        cachedPromiseThumbnail = freshPromise.imageUrl || null;
        setPromiseThumbnail(freshPromise.imageUrl || null);
      } else {
        cachedPromise = null;
        setPromise(null);
        AsyncStorage.removeItem('@cached_daily_promise');
        cachedPromiseThumbnail = null;
        setPromiseThumbnail(null);
      }
    }).then(unsub => {
      unsubscribe = unsub;
    }).catch(err => {
      console.warn('[HomeScreen] listenDailyPromise error:', err);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [activeChurch?.id]);

  // Real-time listener for Latest Sermons so updates reflect immediately
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    FirestoreService.listenLatestSermons((freshSermons) => {
      if (freshSermons && freshSermons.length > 0) {
        cachedLatestSermons = freshSermons;
        setLatestSermons(freshSermons);
      } else {
        cachedLatestSermons = [];
        setLatestSermons([]);
      }
    }, 2).then(unsub => {
      unsubscribe = unsub;
    }).catch(err => {
      console.warn('[HomeScreen] listenLatestSermons error:', err);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [activeChurch?.id]);

  // Check for Celebrations
  useEffect(() => {
    if (!member) return;

    const checkCelebrations = async () => {
      try {
        const today = new Date();
        const todayMonthDay = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        // Helper to check if a date string (YYYY-MM-DD) matches today's month and day
        const isToday = (dateString?: string) => {
          if (!dateString) return false;
          const parts = dateString.split('T')[0].split('-');
          if (parts.length >= 3) {
            return `${parts[1]}-${parts[2]}` === todayMonthDay;
          }
          return false;
        };

        const activeCelebrations: string[] = [];
        if (isToday((member as any).dob)) activeCelebrations.push('birthday');
        if (isToday((member as any).anniversaryDate)) activeCelebrations.push('wedding');
        if (isToday((member as any).baptismDate)) activeCelebrations.push('baptism');

        if (activeCelebrations.length > 0) {
          if (!(global as any).hasShownCelebration) {
            (global as any).hasShownCelebration = true;
            setTimeout(() => {
              navigation.navigate('Celebration', {
                celebrations: activeCelebrations,
                name: (member as any).name || (member as any).firstName || 'Member'
              });
            }, 2000);
          }
        }
      } catch (error) {
        console.error('Error checking celebrations:', error);
      }
    };

    // Only run if not guest
    if (!isGuest) {
      checkCelebrations();
    }
  }, [member, isGuest]);

  // Helper to restart verse carousel auto-scroll after touch or slide change
  const restartVerseTimer = (startIndex: number) => {
    clearInterval(verseAutoScrollTimer.current);
    const count = getUnifiedSlideCount();
    if (count <= 1) return;
    verseAutoScrollTimer.current = setInterval(() => {
      setCarouselSlide(prev => {
        const next = (prev + 1) % count;
        carouselScrollRef.current?.scrollTo({ x: next * screenWidth, animated: true });
        return next;
      });
    }, 7000);
  };

  // Listen to Firestore in real-time for immediate verse synchronization without duplicate cold-start queries
  useEffect(() => {
    let lastMetaSignature: string | null = null;
    // 1. Real-time Firestore listener for today's daily verses (initial data is fetched via fetchData)
    const todayIndices = VerseNotificationService.getIndicesForDate(new Date(), 5863, 'rhema');
    const unsubDailyVerses = firestore()
      .collection('daily_verses')
      .where('index', 'in', todayIndices)
      .onSnapshot(
        async (snapshot) => {
          if (!snapshot || snapshot.empty) return;
          try {
            const PERIODS = ['Morning', 'Afternoon', 'Evening', 'Night'];
            const docs = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as DailyVerse));

            // Map by index, sorting to ensure the latest updatedAt wins in case of duplicate index docs
            const map: Record<number, DailyVerse> = {};
            docs.forEach(d => {
              if (d.index !== undefined) {
                const existing = map[d.index];
                if (!existing) {
                  map[d.index] = d;
                } else {
                  const tExisting = existing.updatedAt?.toMillis ? existing.updatedAt.toMillis() : (existing.updatedAt || existing.createdAt || 0);
                  const tCurrent = d.updatedAt?.toMillis ? d.updatedAt.toMillis() : (d.updatedAt || d.createdAt || 0);
                  if (tCurrent >= tExisting) {
                    map[d.index] = d;
                  }
                }
              }
            });

            const freshList: DailyVerse[] = [];
            const nowDate = new Date();
            for (let i = 0; i < 4; i++) {
              const idx = todayIndices[i];
              if (map[idx]) {
                const v = { ...map[idx] };
                v.backgroundUrl = getVerseBackgroundUrl(v, PERIODS[i], idx, nowDate);
                freshList.push(v);
              }
            }

            if (freshList.length >= 4) {
              cachedTodayFourVersesDateStr = nowDate.toDateString();
              cachedTodayFourVerses = freshList;
              setTodayFourVerses(freshList);

              // Enrich today's 4 verses with fresh, verse-relevant Unsplash Search API images
              VerseNotificationService.enrichDayVersesWithUnsplash(freshList, nowDate)
                .then(enriched => {
                  if (enriched && enriched.length >= 4) {
                    cachedTodayFourVerses = [...enriched];
                    setTodayFourVerses([...enriched]);
                  }
                })
                .catch(() => { });

              // Synchronize todayVerse for current period
              const currentPeriod = getCurrentPeriod();
              const periodOrder: Record<string, number> = { Morning: 0, Afternoon: 1, Evening: 2, Night: 3 };
              const currentIdx = periodOrder[currentPeriod] ?? 0;
              const matchingVerse = freshList[currentIdx] || freshList[0];
              if (matchingVerse) {
                if (language !== 'en') {
                  VerseNotificationService.localizeVerse(matchingVerse, language as any).then(lv => {
                    setTodayVerse(lv);
                  }).catch(() => setTodayVerse(matchingVerse));
                } else {
                  setTodayVerse(matchingVerse);
                }
              }

              // Localize all 4 if language != 'en'
              if (language !== 'en') {
                VerseNotificationService.localizeVerses(freshList, language as any).then(lv => {
                  if (lv) {
                    cachedTodayFourVerses = lv;
                    setTodayFourVerses(lv);
                  }
                }).catch(() => { });
              }

              // Persist in local storage cache
              VerseNotificationService.updateCacheWithVerses(freshList);
            }
          } catch (e) {
            console.warn('[HomeScreen] Error processing real-time daily verses snapshot:', e);
          }
        },
        (err) => {
          console.warn('[HomeScreen] daily_verses snapshot listener error:', err);
        }
      );

    // 2. Listen to metadata changes (only invalidate & refetch if metadata genuinely changed after mount)
    const unsubMeta = firestore()
      .collection('daily_verses_meta')
      .doc('metadata')
      .onSnapshot(
        async (metaSnap) => {
          if (!metaSnap || !metaSnap.exists) return;
          try {
            const mData = metaSnap.data();
            if (mData?.scheduleStartDate) {
              (VerseNotificationService as any).cachedScheduleStartDate = mData.scheduleStartDate;
            }
            const nextSig = `${mData?.scheduleStartDate || ''}:${mData?.totalVerses || ''}:${mData?.lastUpdatedAt?.toMillis?.() || mData?.lastUpdatedAt || ''}`;
            if (lastMetaSignature === null) {
              lastMetaSignature = nextSig;
              if (mData?.totalVerses) {
                AsyncStorage.setItem('@rhema_verses_meta', String(mData.totalVerses)).catch(() => { });
              }
              return;
            }
            if (lastMetaSignature === nextSig) {
              return;
            }
            lastMetaSignature = nextSig;

            await VerseNotificationService.invalidateCache();
            const fresh = await VerseNotificationService.getTodayVerses(true);
            if (fresh && fresh.length >= 4) {
              cachedTodayFourVerses = fresh;
              setTodayFourVerses(fresh);
              if (language !== 'en') {
                const lv = await VerseNotificationService.localizeVerses(fresh, language as any);
                if (lv) {
                  cachedTodayFourVerses = lv;
                  setTodayFourVerses(lv);
                }
              }
            }
          } catch (_) { }
        },
        () => { }
      );

    return () => {
      unsubDailyVerses();
      unsubMeta();
    };
  }, [activeChurch?.id, language]);

  // Carousel auto-slide logic (supports progressive verses when ON, or church promise & thumbnail when OFF, plus service timings)
  useEffect(() => {
    if (useWeChristianDailyPromise) {
      if (visibleVerses.length === 0) return;

      // Determine initial slide based on current time
      const customOffset = (promise ? 1 : 0) + (promise && promiseThumbnail ? 1 : 0);
      const hour = currentTime.getHours();
      let periodIdx = 0; // Morning (12:00 AM - 11:59 AM)
      if (hour >= 12 && hour < 17) periodIdx = 1; // Afternoon (12:00 PM - 4:59 PM)
      else if (hour >= 17 && hour < 20) periodIdx = 2; // Evening (5:00 PM - 7:59 PM)
      else if (hour >= 20) periodIdx = 3; // Night (8:00 PM - 11:59 PM)

      const initialIndex = Math.min(customOffset + periodIdx, Math.max(0, getUnifiedSlideCount() - 1));
      setCarouselSlide(initialIndex);

      setTimeout(() => {
        carouselScrollRef.current?.scrollTo({ x: initialIndex * screenWidth, animated: false });
      }, 300);

      // Start auto-scroll for unlocked verses + service timings
      const totalOnSlides = getUnifiedSlideCount();
      clearInterval(verseAutoScrollTimer.current);
      if (totalOnSlides > 1) {
        verseAutoScrollTimer.current = setInterval(() => {
          setCarouselSlide(prev => {
            const next = (prev + 1) % totalOnSlides;
            carouselScrollRef.current?.scrollTo({ x: next * screenWidth, animated: true });
            return next;
          });
        }, 7000);
      }

      return () => clearInterval(verseAutoScrollTimer.current);
    } else {
      clearInterval(verseAutoScrollTimer.current);
      const totalOffSlides = 1 + (promiseThumbnail ? 1 : 0) + (hasServiceTimings ? 1 : 0);
      if (totalOffSlides <= 1) {
        setCarouselSlide(0);
        return;
      }
      setCarouselSlide(0);
      const interval = setInterval(() => {
        setCarouselSlide(prev => {
          const next = (prev + 1) % totalOffSlides;
          carouselScrollRef.current?.scrollTo({ x: next * screenWidth, animated: true });
          return next;
        });
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [useWeChristianDailyPromise, visibleVerses.length, promiseThumbnail, hasServiceTimings, screenWidth]);

  const goToSlide = (idx: number) => {
    setCarouselSlide(idx);
    carouselScrollRef.current?.scrollTo({ x: idx * screenWidth, animated: true });
    if (useWeChristianDailyPromise) {
      restartVerseTimer(idx);
    }
  };

  const handleShareDailyVerse = async (verse: DailyVerse, period: string) => {
    try {
      const loc = getLocalizedVerse(verse, language);
      const greeting = getPeriodGreeting(period, t);
      const churchName = activeChurch?.name || '';

      let message = `🕊️ ${greeting} · ${t('home.quickDailyVerse')}\n\n"${stripHtml(loc.primaryVerse)}"\n— ${loc.primaryReference || 'Scripture'}`;
      if (loc.secondaryVerse && loc.secondaryVerse !== loc.primaryVerse) {
        message += `\n\n"${stripHtml(loc.secondaryVerse)}"\n— ${loc.secondaryReference || 'Scripture'}`;
      }
      if (churchName) {
        message += `\n\n${churchName} 🙏`;
      }

      const theme = VERSE_THEMES[period] || VERSE_THEMES.Morning;
      setCaptureVerseConfig({ verse, period, theme });
      setIsSharingCard(true);

      setTimeout(async () => {
        try {
          if (captureVerseRef.current?.capture) {
            const uri = await captureVerseRef.current.capture();
            const isAvailable = await Sharing.isAvailableAsync();
            if (isAvailable) {
              await Sharing.shareAsync(uri, {
                mimeType: 'image/png',
                dialogTitle: `🕊️ ${greeting} · ${t('home.quickDailyVerse')} · ${churchName || 'Daily Verse'}`,
                UTI: 'public.png',
              });
            } else {
              await Share.share({ message });
            }
          } else {
            await Share.share({ message });
          }
        } catch (e) {
          console.error('Error capturing verse card for share:', e);
          await Share.share({ message });
        } finally {
          setIsSharingCard(false);
          setCaptureVerseConfig(null);
        }
      }, 1000);
    } catch (error) {
      console.error('Error sharing daily verse:', error);
      setIsSharingCard(false);
    }
  };

  const handleSaveDailyVerseCard = async (verse: DailyVerse, period: string) => {
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('gallery.alerts.permissionTitle') || 'Permission Needed', t('gallery.alerts.permissionMsg') || 'Please allow photo gallery permission to save the verse card.');
        return;
      }
      const theme = VERSE_THEMES[period] || VERSE_THEMES.Morning;
      setCaptureVerseConfig({ verse, period, theme });
      setIsSavingCard(true);

      setTimeout(async () => {
        try {
          if (captureVerseRef.current?.capture) {
            const uri = await captureVerseRef.current.capture();
            await MediaLibrary.saveToLibraryAsync(uri);
            const greeting = getPeriodGreeting(period, t);
            setAlertConfig({
              visible: true,
              title: t('gallery.toasts.savedSuccess') || 'Saved to Gallery!',
              message: `${greeting} · ${t('home.quickDailyVerse')}`,
              type: 'success'
            });
          }
        } catch (e) {
          console.error('Failed to capture verse card:', e);
          Alert.alert(t('common.error') || 'Error', t('gallery.alerts.downloadError') || 'Failed to save verse card image.');
        } finally {
          setIsSavingCard(false);
          setCaptureVerseConfig(null);
        }
      }, 1000);
    } catch (e) {
      console.error(e);
      setIsSavingCard(false);
    }
  };

  const handleOpenMembers = () => {
    if (!member) {
      Alert.alert('Sign In Required', 'Please complete your profile configuration first.');
      return;
    }
    // Removed the !member.accountId check to allow members to add family members using their own ID
    navigation.navigate('Members');
  };

  const handleSharePromise = async () => {
    if (!promise) return;
    setIsSharingCard(true);

    try {
      const verseEn = stripHtml(promise.verse || '');
      const verseTe = stripHtml(promise.verseTelugu || '');
      const churchName = (isImpersonating && impersonatedBranchName)
        ? impersonatedBranchName
        : (activeChurch?.name || (member as any)?.churchName || (authMember as any)?.churchName || '');

      const cleanYId = promise.youtubeId ? extractYoutubeId(promise.youtubeId) : '';
      const watchText = cleanYId ? `\n\nWatch Devotional: https://youtu.be/${cleanYId}` : '';
      const churchText = churchName ? `\n\n${churchName} 🙏` : ' 🙏';

      const message = `Today's Promise · ఈ రోజు వాగ్దానం\n\n"${verseEn}"\n— ${promise.verseReferenceEn || promise.verseReference || 'Scripture'}${verseTe ? `\n\n"${verseTe}"\n— ${promise.verseReferenceTe || 'వాగ్దానం'}` : ''}${watchText}${churchText}`;

      // Always copy full message text to clipboard as guaranteed backup
      try {
        await Clipboard.setStringAsync(message);
      } catch (_) { }

      // Candidate image: uploaded promise thumbnail / imageUrl / YouTube thumbnail
      const targetImageUrl = promise.imageUrl || promiseThumbnail || (cleanYId ? `https://img.youtube.com/vi/${cleanYId}/hqdefault.jpg` : null);

      let localFileUri: string | null = null;
      let mimeType = 'image/jpeg';

      if (targetImageUrl) {
        try {
          if (targetImageUrl.startsWith('file://') || targetImageUrl.startsWith('content://') || targetImageUrl.startsWith('data:')) {
            localFileUri = targetImageUrl;
          } else {
            const isPng = targetImageUrl.toLowerCase().includes('.png');
            mimeType = isPng ? 'image/png' : 'image/jpeg';
            const ext = isPng ? 'png' : 'jpg';
            const destination = `${FileSystem.cacheDirectory}todays_promise_share.${ext}`;
            const downloadRes = await FileSystem.downloadAsync(targetImageUrl, destination);
            localFileUri = downloadRes.uri;
          }
        } catch (dlErr) {
          console.warn('Could not download promise thumbnail, trying capture fallback:', dlErr);
        }
      }

      // If no remote thumbnail or download failed, capture Today's Promise card via ViewShot
      if (!localFileUri && capturePromiseRef.current?.capture) {
        try {
          const capturedUri = await capturePromiseRef.current.capture();
          localFileUri = capturedUri;
          mimeType = 'image/png';
        } catch (capErr) {
          console.warn('ViewShot promise card capture failed:', capErr);
        }
      }

      // Clear loading indicator before presenting share sheet to avoid overlay freezes
      setIsSharingCard(false);

      if (localFileUri) {
        let fileUri = localFileUri;
        if (!fileUri.startsWith('file://') && !fileUri.startsWith('content://') && !fileUri.startsWith('data:')) {
          fileUri = `file://${fileUri}`;
        }

        // Attempt 1: Native Share with image and caption attached (react-native-share)
        try {
          await RNShare.open({
            title: `Today's Promise · ${churchName || 'Daily Promise'}`,
            message,
            url: fileUri,
            type: mimeType,
            subject: `Today's Promise · ${churchName || 'Daily Promise'}`,
          });
          return;
        } catch (shareOpenErr: any) {
          const errMsg = shareOpenErr?.message || String(shareOpenErr);
          if (errMsg.includes('User did not share') || errMsg.includes('dismiss') || errMsg.includes('cancel') || shareOpenErr?.code === 'CANCELLED') {
            // User cancelled the share dialog
            return;
          }
          console.warn('RNShare.open failed, trying expo-sharing fallback:', shareOpenErr);
        }

        // Attempt 2: expo-sharing fallback with the image file
        try {
          const isSharingAvailable = await Sharing.isAvailableAsync();
          if (isSharingAvailable) {
            await Sharing.shareAsync(fileUri, {
              dialogTitle: `Today's Promise · ${churchName || 'Daily Promise'}`,
              mimeType,
              UTI: mimeType === 'image/png' ? 'public.png' : 'public.jpeg',
            });
            return;
          }
        } catch (expoShareErr: any) {
          console.warn('Expo sharing failed:', expoShareErr);
        }
      }

      // Attempt 3: Built-in text sharing fallback
      await Share.share({ message });
    } catch (error) {
      console.error('Error sharing promise:', error);
    } finally {
      setIsSharingCard(false);
    }
  };

  const onRefresh = async () => {
    (global as any).hasShownCelebration = false;
    setRefreshing(true);
    try {
      await VerseNotificationService.invalidateCache();
      VerseNotificationService.getTodayVerses(true).then((freshVerses) => {
        if (freshVerses && freshVerses.length >= 4) {
          cachedTodayFourVerses = freshVerses;
          setTodayFourVerses(freshVerses);
          if (language !== 'en') {
            VerseNotificationService.localizeVerses(freshVerses, language as any).then(lv => {
              if (lv) {
                cachedTodayFourVerses = lv;
                setTodayFourVerses(lv);
              }
            }).catch(() => { });
          }
        }
      }).catch(() => { });

      const curPeriod = getCurrentPeriod();
      VerseNotificationService.getVerseForDate(new Date(), curPeriod, true).then(v => {
        if (v) {
          if (language !== 'en') {
            VerseNotificationService.localizeVerse(v, language as any).then(lv => setTodayVerse(lv));
          } else {
            setTodayVerse(v);
          }
        }
      }).catch(() => { });
    } catch (_) { }
    fetchData();
  };

  const handleGuestProtectedNavigation = (screenName: string, params?: any) => {
    if (isGuest) {
      Alert.alert(
        'Sign In Required',
        'Please sign in to access this feature.',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Sign In', onPress: () => signOut() }
        ]
      );
    } else {
      navigation.navigate(screenName, params);
    }
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t('home.greetingMorning');
    if (hour < 17) return t('home.greetingAfternoon');
    if (hour < 21) return t('home.greetingEvening');
    return t('home.greetingNight');
  };

  const getTeluguDay = () => {
    const days = ['ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'];
    return days[new Date().getDay()];
  };

  const formatTime = (timeStr: string) => {
    if (!timeStr) return '--:--';
    try {
      const timePart = timeStr.includes('T') ? timeStr.split('T')[1].split('.')[0] : timeStr;
      const [hours, minutes] = timePart.split(':');
      const h = parseInt(hours);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const formattedHours = h % 12 || 12;
      return `${formattedHours}:${minutes} ${ampm}`;
    } catch (e) {
      return timeStr;
    }
  };

  const formatTeluguDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      const monthsTe = ['జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్', 'మే', 'జూన్', 'జూలై', 'ఆగస్టు', 'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్'];
      return `${monthsTe[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
    } catch (e) {
      return dateStr;
    }
  };

  const parseServiceDisplay = (name: string, explicitNote?: string) => {
    if (explicitNote && explicitNote.trim()) {
      return { title: name.trim(), note: explicitNote.trim() };
    }
    const match = (name || '').match(/^(.*?)\s*(\(.*?\))\s*$/);
    if (match) {
      return { title: match[1].trim(), note: match[2].trim() };
    }
    return { title: (name || '').trim(), note: null };
  };

  const renderServiceTimingsSlide = () => {
    const timings = activeChurch?.serviceTimings || [];
    if (timings.length === 0) return null;

    return (
      <View key="service-timings-slide" style={[styles.phSlide, { width: screenWidth }]}>
        <View
          style={[
            styles.phInner,
            styles.serviceSlideCleanInner,
            {
              backgroundColor: screenTheme.promiseCardBg,
              borderColor: screenTheme.promiseCardBorder,
              borderWidth: 1,
              shadowColor: screenTheme.isDark ? '#000' : '#0F172A',
              shadowOpacity: screenTheme.isDark ? 0.35 : 0.06,
              shadowRadius: 10,
              elevation: screenTheme.isDark ? 4 : 2,
              minHeight: 270,
            }
          ]}
        >
          {/* Centered Header */}
          <Text style={[styles.serviceSlideCleanTitle, { color: screenTheme.promiseLabel }]}>
            {t('home.churchServiceTimings') || 'CHURCH SERVICE TIMINGS'}
          </Text>
          <View style={[styles.serviceSlideCleanBar, { backgroundColor: screenTheme.promiseLine }]} />

          {/* Service Items List */}
          <ScrollView
            style={styles.serviceSlideCleanScroll}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            {timings.map((service, idx) => {
              if (!service.name && !service.startTime && !service.endTime) return null;
              const { title, note } = parseServiceDisplay(service.name, service.note);
              const timeDisplay = (service.startTime || service.endTime)
                ? `${service.startTime || ''}${service.startTime && service.endTime ? ' - ' : ''}${service.endTime || ''}`
                : '';

              return (
                <View
                  key={service.id || idx}
                  style={[
                    styles.serviceSlideCleanRow,
                    {
                      borderBottomColor: screenTheme.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
                      borderBottomWidth: idx < timings.length - 1 ? 1 : 0,
                      paddingBottom: 10
                    }
                  ]}
                >
                  <View style={styles.serviceSlideCleanLeft}>
                    <Text style={[styles.serviceSlideCleanName, { color: screenTheme.promiseVerseTe }]} numberOfLines={2}>
                      {title || `Service #${idx + 1}`}
                    </Text>
                    {note ? (
                      <Text style={[styles.serviceSlideCleanNote, { color: screenTheme.textMuted }]}>
                        {note}
                      </Text>
                    ) : null}
                  </View>

                  {timeDisplay ? (
                    <View style={{ backgroundColor: screenTheme.promiseBtnBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: screenTheme.promiseBtnBorder }}>
                      <Text style={[styles.serviceSlideCleanTime, { color: screenTheme.promiseRefPrimary }]}>
                        {timeDisplay}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    );
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: '#1a2d5a' }]}>
        <ActivityIndicator size="large" color="#FCD34D" />
        <Text style={styles.screenLoadingText}>{activeChurch?.name || 'Welcome'} — {activeChurch?.tagline || 'Connect & Grow'}</Text>
      </View>
    );
  }

  const todayMonthShort = currentTime.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const todayDateNum = currentTime.getDate();
  const todayWeekdayFull = currentTime.toLocaleDateString('en-US', { weekday: 'long' });
  const churchDisplayName = activeChurch?.name || 'Rhema Global Ministries';
  const churchInitials = churchDisplayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0]?.toUpperCase() || '')
    .join('') || 'RG';

  const currentUserName = isImpersonating
    ? 'Branch Admin'
    : ((`${member?.firstName || ''} ${member?.lastName || ''}`.trim()) || member?.name || user?.displayName || 'Beloved');

  const memberPhotoUrl = useMemo(() => {
    const m: any = member || authMember;
    if (m) {
      if (m.photoRemoved || m.profilePhoto === null) {
        return null;
      }
      return m.profilePhoto || m.photoURL || m.photoUrl || m.profileImageUrl || m.PhotoUrl || m.Photo || user?.photoURL || null;
    }
    return user?.photoURL || null;
  }, [member, authMember, user?.photoURL]);

  const tickerEvents = useMemo(() => {
    const parseEvDateLocal = (raw?: string | any): Date | null => {
      if (!raw) return null;
      if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
      if (typeof raw?.toDate === 'function') {
        const d = raw.toDate();
        return isNaN(d.getTime()) ? null : d;
      }
      const clean = String(raw).trim().split('T')[0];
      const parts = clean.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          return isNaN(d.getTime()) ? null : d;
        }
        if (parts[2].length === 4) {
          const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
          return isNaN(d.getTime()) ? null : d;
        }
      }
      const fallback = new Date(clean);
      return isNaN(fallback.getTime()) ? null : fallback;
    };

    const parseTimeEndMins = (ev: any): number | null => {
      let tStr = ev.endTime;
      if (!tStr && ev.time && /[-–]/.test(String(ev.time))) {
        const segs = String(ev.time).split(/[-–]/);
        tStr = segs[segs.length - 1]?.trim();
      }
      if (!tStr) return null;
      const upper = String(tStr).toUpperCase().trim();
      if (!upper.includes(':')) return null;
      const isPM = upper.includes('PM');
      const isAM = upper.includes('AM');
      const numeric = upper.replace(/AM|PM|\s+/g, '');
      const [hRaw, mRaw] = numeric.split(':');
      let h = parseInt(hRaw, 10);
      const m = parseInt(mRaw, 10) || 0;
      if (isNaN(h)) return null;
      if (isPM && h < 12) h += 12;
      if (isAM && h === 12) h = 0;
      return h * 60 + m;
    };

    const now = new Date();
    const todayMidnight = new Date(now);
    todayMidnight.setHours(0, 0, 0, 0);
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const combinedMap = new Map<string, any>();
    [...(todayEvents || []), ...(events || [])].forEach((ev: any) => {
      if (!ev) return;
      const key = ev.id || `${ev.title || ''}_${ev.date || ''}`;
      if (!combinedMap.has(key)) combinedMap.set(key, ev);
    });

    const activeAndUpcoming = Array.from(combinedMap.values())
      .filter((ev: any) => {
        const statusLower = String(ev.status || '').toLowerCase();
        if (statusLower === 'completed' || statusLower === 'cancelled' || statusLower === 'ended') {
          return false;
        }
        const startD = parseEvDateLocal(ev.date || ev.startDate || ev.eventDate);
        const endD = parseEvDateLocal(ev.endDate || ev.date || ev.startDate || ev.eventDate);
        if (!endD) return false;
        const endMidnight = new Date(endD);
        endMidnight.setHours(0, 0, 0, 0);
        if (endMidnight.getTime() < todayMidnight.getTime()) return false;
        if (endMidnight.getTime() === todayMidnight.getTime()) {
          const endMins = parseTimeEndMins(ev);
          if (endMins !== null && nowMins > endMins) return false;
        }
        return Boolean(startD || endD);
      })
      .sort((a: any, b: any) => {
        const aStart = parseEvDateLocal(a.date || a.startDate)?.getTime() || 0;
        const bStart = parseEvDateLocal(b.date || b.startDate)?.getTime() || 0;
        return aStart - bStart;
      });

    // If no active or upcoming events exist, display church service timings cleanly
    if (activeAndUpcoming.length === 0) {
      const timings = activeChurch?.serviceTimings || [];
      if (timings.length > 0) {
        return timings.map((st: any) => {
          const sEn = st.startTime ? formatEventTime(st.startTime, 'en') : '';
          const eEn = st.endTime ? formatEventTime(st.endTime, 'en') : '';
          const timeEn = sEn ? (eEn ? `${sEn} - ${eEn}` : sEn) : '10:00 AM';

          const sTe = st.startTime ? formatEventTime(st.startTime, 'te') : '';
          const eTe = st.endTime ? formatEventTime(st.endTime, 'te') : '';
          const timeTe = sTe ? (eTe ? `${sTe} - ${eTe}` : sTe) : timeEn;

          return {
            title: st.name || 'Church Service',
            titleTelugu: st.nameTelugu || getTeluguServiceTitle(st.name),
            dateLabel: (st.note || '').trim() || undefined,
            time: timeEn,
            timeTelugu: timeTe,
            isServiceTiming: true,
            categoryEn: 'CHURCH SERVICE TIMINGS',
            categoryTe: 'ఆరాధన సమయములు',
            raw: st,
          };
        });
      }
      return [
        {
          title: 'Morning Prayer',
          titleTelugu: 'ఉదయ కాల ప్రార్థన',
          time: '6:00 AM - 7:30 AM',
          timeTelugu: 'ఉదయం 6:00 - 7:30',
          isServiceTiming: true,
          categoryEn: 'CHURCH SERVICE TIMINGS',
          categoryTe: 'ఆరాధన సమయములు',
        },
        {
          title: 'Worship Service',
          titleTelugu: 'ఆరాధన కూడిక',
          time: '10:00 AM - 12:30 PM',
          timeTelugu: 'ఉదయం 10:00 - మధ్యాహ్నం 12:30',
          isServiceTiming: true,
          categoryEn: 'CHURCH SERVICE TIMINGS',
          categoryTe: 'ఆరాధన సమయములు',
        },
        {
          title: 'Evening Fellowship',
          titleTelugu: 'సాయంకాల సహవాసం',
          time: '6:30 PM - 8:30 PM',
          timeTelugu: 'సాయంత్రం 6:30 - రాత్రి 8:30',
          isServiceTiming: true,
          categoryEn: 'CHURCH SERVICE TIMINGS',
          categoryTe: 'ఆరాధన సమయములు',
        },
      ];
    }

    const fmtShortDate = (d: Date, includeYear = false) =>
      d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        ...(includeYear ? { year: 'numeric' } : {}),
      });

    return activeAndUpcoming.map((ev: any) => {
      const startD = parseEvDateLocal(ev.date || ev.startDate || ev.eventDate);
      const endD = parseEvDateLocal(ev.endDate || ev.date || ev.startDate || ev.eventDate);
      const startMid = startD ? new Date(startD.getFullYear(), startD.getMonth(), startD.getDate()) : null;
      const endMid = endD ? new Date(endD.getFullYear(), endD.getMonth(), endD.getDate()) : null;

      const isActiveOngoing = Boolean(
        startMid &&
        endMid &&
        todayMidnight.getTime() >= startMid.getTime() &&
        todayMidnight.getTime() <= endMid.getTime()
      );

      let dateLabel = '';
      if (startMid && endMid && startMid.getTime() !== endMid.getTime()) {
        const sameYear = startMid.getFullYear() === endMid.getFullYear();
        dateLabel = sameYear
          ? `${fmtShortDate(startMid)} – ${fmtShortDate(endMid, true)}`
          : `${fmtShortDate(startMid, true)} – ${fmtShortDate(endMid, true)}`;
      } else if (startMid) {
        dateLabel =
          startMid.getTime() === todayMidnight.getTime()
            ? `Today · ${fmtShortDate(startMid, true)}`
            : fmtShortDate(startMid, true);
      } else if (ev.date) {
        dateLabel = formatDateDisplay(ev.date);
      }

      const sEn = ev.startTime ? formatEventTime(ev.startTime, 'en') : '';
      const eEn = ev.endTime ? formatEventTime(ev.endTime, 'en') : '';
      const timeEn = sEn ? (eEn ? `${sEn} - ${eEn}` : sEn) : (ev.time || '');

      const sTe = ev.startTime ? formatEventTime(ev.startTime, 'te') : '';
      const eTe = ev.endTime ? formatEventTime(ev.endTime, 'te') : '';
      const timeTe = sTe ? (eTe ? `${sTe} - ${eTe}` : sTe) : timeEn;

      return {
        title: ev.title || 'Church Event',
        titleTelugu: ev.titleTelugu || ev.title,
        dateLabel,
        time: timeEn,
        timeTelugu: timeTe,
        isServiceTiming: false,
        categoryEn: isActiveOngoing ? 'ACTIVE EVENT' : 'UPCOMING EVENT',
        categoryTe: isActiveOngoing ? 'ప్రస్తుత కూడిక' : 'రాబోవు కూడిక',
        raw: ev,
      };
    });
  }, [todayEvents, events, activeChurch]);


  return (
    <View style={[styles.mainContainer, { backgroundColor: screenTheme.bg }]}>
      <StatusBar barStyle={screenTheme.barStyle} backgroundColor="transparent" translucent />
      <CustomAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onClose={() => setAlertConfig(prev => ({ ...prev, visible: false }))}
      />

      {/* ── Compact church bar: fades in once the hero scrolls away (church name + bell always reachable) ── */}
      <Animated.View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 10,
          backgroundColor: screenTheme.bg,
          paddingTop: heroTopInset - 6,
          paddingHorizontal: 16,
          paddingBottom: 10,
          flexDirection: 'row',
          alignItems: 'center',
          borderBottomWidth: 1,
          borderBottomColor: screenTheme.isDark ? 'rgba(232,196,110,0.45)' : 'rgba(0,0,0,0.08)',
          opacity: scrollY.interpolate({ inputRange: [heroHeight * 0.5, heroHeight * 0.78], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [{ translateY: scrollY.interpolate({ inputRange: [heroHeight * 0.5, heroHeight * 0.78], outputRange: [-8, 0], extrapolate: 'clamp' }) }],
        }}
      >
        <LinearGradient colors={C.foil} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 36, height: 36, borderRadius: 18, padding: 1.5 }}>
          <View style={{ flex: 1, borderRadius: 16.5, overflow: 'hidden', backgroundColor: '#15302c' }}>
            {activeChurch?.theme?.logoUrl ? (
              <Image source={{ uri: activeChurch.theme.logoUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: C.gold, fontSize: 13, fontWeight: '800', fontFamily: SERIF }}>{churchInitials}</Text>
              </View>
            )}
          </View>
        </LinearGradient>
        <Text
          style={{ flex: 1, marginLeft: 10, color: screenTheme.text, fontSize: 17, fontWeight: '700', fontFamily: SERIF, letterSpacing: 0.3 }}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {churchDisplayName}
        </Text>
        <TouchableOpacity
          style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: screenTheme.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9', borderWidth: 1, borderColor: screenTheme.isDark ? 'rgba(232,196,110,0.55)' : '#E2E8F0' }}
          onPress={() => navigation.navigate('Updates')}
          activeOpacity={0.75}
        >
          <Animated.View style={{ transform: [{ rotate: bellRotate }] }}>
            <Bell color={screenTheme.isDark ? C.gold : screenTheme.accent} size={18} strokeWidth={2} />
          </Animated.View>
          <View style={{ position: 'absolute', top: 7, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#F95738', borderWidth: 1.5, borderColor: screenTheme.bg }} />
        </TouchableOpacity>
      </Animated.View>

      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={{
          paddingTop: 0,
          paddingBottom: 0
        }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#E8C46E" colors={['#2D5750']} progressViewOffset={heroTopInset + 10} />
        }
      >
        {/* SCREEN CONTAINER: Fully matches selected theme */}
        <View style={{ backgroundColor: screenTheme.bg, minHeight: '100%' }}>
          {/* Over-scroll covers for pull-down & pull-up */}
          <View pointerEvents="none" style={{ position: 'absolute', top: -800, left: 0, right: 0, height: 800, backgroundColor: screenTheme.overscrollTop }} />
          <View pointerEvents="none" style={{ position: 'absolute', bottom: -800, left: 0, right: 0, height: 800, backgroundColor: screenTheme.overscrollBottom }} />
          {/* Continuous linear gradient covering the top section down to member name */}
          <LinearGradient
            colors={screenTheme.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: heroHeight > 0 ? heroHeight : (screenTheme.gradientHeight || 180),
            }}
            pointerEvents="none"
          />

          {/* UNIQUE PREMIUM CHURCH HERO & SIGNATURE GREETING CARD */}
          <PremiumHero
            userName={currentUserName}
            userPhotoUrl={memberPhotoUrl}
            bellRotate={bellRotate}
            onBellPress={() => navigation.navigate('Updates')}
            onProfilePress={() => {
              if (profileDrawer?.openDrawer) {
                profileDrawer.openDrawer();
              } else {
                navigation.navigate('Profile');
              }
            }}
            onSlideAction={(route) => {
              if (route === 'Sermons') {
                navigation.navigate('Sermons');
              } else if (route === 'Celebration') {
                handleGuestProtectedNavigation('LiveCelebrationsChat', { celebrations: liveCelebrations });
              } else {
                handleGuestProtectedNavigation(route);
              }
            }}
            topInset={heroTopInset}
            onHeight={(h) => setHeroHeight((prev) => (Math.abs(prev - h) > 1 ? h : prev))}
            theme={screenTheme}
          />

          {/* Upcoming Events Carousel Card: Full width edge-to-edge, flush with hero section */}
          <View style={{ width: '100%', paddingHorizontal: 0, marginTop: 0, marginBottom: 12 }}>
            <EventsTicker
              events={tickerEvents}
              theme={screenTheme}
              onSeeAll={() => navigation.navigate('Events')}
              onEventPress={(evItem) => {
                if (evItem?.raw && !evItem?.isServiceTiming) {
                  navigation.navigate('EventDetails', { event: evItem.raw });
                } else {
                  navigation.navigate('Events');
                }
              }}
            />
          </View>

          <View style={[styles.contentPad, { paddingTop: 4 }]}>
            {/* ── Daily Promise / Daily Verse Carousel ── */}
            <View style={styles.promiseHero}>
              {/* Slides */}
              <ScrollView
                ref={carouselScrollRef}
                horizontal
                pagingEnabled
                bounces={false}
                overScrollMode="never"
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onMomentumScrollEnd={(e) => {
                  const maxSlides = getUnifiedSlideCount();
                  const slide = Math.min(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / screenWidth)), maxSlides - 1);
                  setCarouselSlide(slide);
                  if (useWeChristianDailyPromise) {
                    restartVerseTimer(slide);
                  }
                }}
              >
                <>
                  {/* ── Slide: Church Custom Promise Card (if published) ── */}
                  {promise && (
                    <TouchableOpacity
                      activeOpacity={0.9}
                      style={[styles.phSlide, { width: screenWidth }]}
                      onPress={() => handleGuestProtectedNavigation('Promise')}
                    >
                      <View style={[
                        styles.vdCleanWhiteCard,
                        {
                          backgroundColor: screenTheme.promiseCardBg,
                          borderColor: screenTheme.promiseCardBorder,
                          borderWidth: 1,
                          shadowColor: screenTheme.isDark ? '#000' : '#0F172A',
                          shadowOpacity: screenTheme.isDark ? 0.35 : 0.06,
                          shadowRadius: 10,
                          elevation: screenTheme.isDark ? 4 : 2,
                        }
                      ]}>
                        <Text style={[styles.phLabel, { color: screenTheme.promiseLabel }]} maxFontSizeMultiplier={1.15}>
                          {t('home.todaysPromise') || "Today's Promise"}
                        </Text>

                        <View style={styles.vdVerseBlock}>

                          <View style={styles.vdVerseTextContainer}>
                            <Text style={[styles.vdTopRightQuote, { color: screenTheme.promiseQuote }]} pointerEvents="none">”</Text>
                            {promise?.verseTelugu ? (
                              <Text style={[styles.vdVerseTe, { color: screenTheme.promiseVerseTe }]} maxFontSizeMultiplier={1.15}>
                                {stripHtml(promise.verseTelugu)}
                              </Text>
                            ) : null}
                            <Text style={[styles.vdVerseEn, { color: screenTheme.promiseVerseEn }]} maxFontSizeMultiplier={1.15}>
                              {promise ? stripHtml(promise.verse) : ''}
                            </Text>
                            <View style={styles.vdReferenceRow}>
                              {promise?.verseReferenceTe ? (
                                <>
                                  <Text style={[styles.vdRefPrimary, { color: screenTheme.promiseRefPrimary }]} maxFontSizeMultiplier={1.15}>{promise.verseReferenceTe}</Text>
                                  <Text style={[styles.vdRefDivider, { color: screenTheme.promiseRefDivider }]} maxFontSizeMultiplier={1.15}>|</Text>
                                </>
                              ) : null}
                              <Text style={[styles.vdRefSecondary, { color: screenTheme.promiseRefSecondary }]} maxFontSizeMultiplier={1.15}>
                                {promise ? (promise.verseReferenceEn || promise.verseReference) : ''}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={styles.vdActions}>
                          <TouchableOpacity
                            style={[styles.vdShareBtn, { backgroundColor: screenTheme.promiseBtnBg, borderColor: screenTheme.promiseBtnBorder, borderWidth: 1 }]}
                            onPress={handleSharePromise}
                          >
                            <Share2 size={17} color={screenTheme.promiseBtnIcon} />
                            <Text style={[styles.vdShareBtnTxt, { color: screenTheme.promiseBtnText }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{t('common.share')}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.vdSaveBtn, { backgroundColor: screenTheme.promiseBtnBg, borderColor: screenTheme.promiseBtnBorder, borderWidth: 1 }]}
                            onPress={() => {
                              handleGuestProtectedNavigation('DailyVideo', {
                                youtubeId: promise?.youtubeId,
                                videoTitle: promise?.videoTitle || (promise?.verseReferenceEn ? `${promise.verseReferenceEn} Devotional` : undefined),
                                pastor: promise?.pastor
                              });
                            }}
                          >
                            <Play size={17} color={screenTheme.promiseBtnIcon} fill={screenTheme.promiseBtnIcon} />
                            <Text style={[styles.vdSaveBtnTxt, { color: screenTheme.promiseBtnText }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{t('common.watchVideo')}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  )}

                  {/* ── Slide: Church Custom Promise Thumbnail (if available) ── */}
                  {promise && promiseThumbnail && (
                    <View style={[styles.phSlide, styles.phThumbnailSlide, { width: screenWidth }]}>
                      <LinearGradient
                        colors={['transparent', 'transparent']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{ flex: 1, paddingTop: 16, borderRadius: 24, overflow: 'hidden' }}
                      >
                        <Text style={[styles.phLabel, { color: screenTheme.promiseLabel }]} maxFontSizeMultiplier={1.15}>{t('home.todaysPromise') || "Today's Promise"}</Text>
                        <Image
                          source={{ uri: promiseThumbnail }}
                          style={[styles.phThumbnailImg, { flex: 1 }]}
                          resizeMode="contain"
                        />
                        <View style={[styles.phActions, { paddingHorizontal: 16, paddingBottom: 14 }]}>
                          <TouchableOpacity style={[styles.phShareBtn, { backgroundColor: screenTheme.promiseBtnBg, borderColor: screenTheme.promiseBtnBorder, borderWidth: 1 }]} onPress={handleSharePromise}>
                            <Share2 size={18} color={screenTheme.promiseBtnIcon} />
                            <Text style={[styles.phBtnTxt, { color: screenTheme.promiseBtnText }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{t('common.share')}</Text>
                          </TouchableOpacity>
                        </View>
                      </LinearGradient>
                    </View>
                  )}

                  {visibleVerses.length > 0 ? (
                    visibleVerses.map((verse, idx) => {
                      const period = VERSE_PERIODS[idx] || getCurrentPeriod(currentTime);
                      const loc = getLocalizedVerse(verse, language);
                      const greeting = getPeriodGreeting(period, t);

                      return (
                        <TouchableOpacity
                          key={verse.id || idx}
                          activeOpacity={0.92}
                          style={[styles.vdSlide, { width: screenWidth }]}
                          onPress={() => navigation.navigate('VerseOfTheDay', { verseId: verse.id, period })}
                        >
                          <ImageBackground
                            source={{ uri: getVerseBackgroundUrl(verse, period, typeof verse.index === 'number' ? verse.index : idx, currentTime) }}
                            style={[
                              styles.vdCleanWhiteCard,
                              {
                                borderColor: screenTheme.promiseCardBorder,
                                borderWidth: 1,
                                overflow: 'hidden',
                                shadowColor: screenTheme.isDark ? '#000' : '#0F172A',
                                shadowOpacity: screenTheme.isDark ? 0.35 : 0.08,
                                shadowRadius: 10,
                                elevation: screenTheme.isDark ? 4 : 3,
                              }
                            ]}
                            imageStyle={{ borderRadius: 24 }}
                            resizeMode="cover"
                          >
                            <LinearGradient
                              colors={['rgba(15, 23, 42, 0.58)', 'rgba(15, 23, 42, 0.90)']}
                              style={[StyleSheet.absoluteFillObject, { borderRadius: 24 }]}
                            />

                            <View style={{
                              alignSelf: 'center',
                              backgroundColor: 'rgba(15, 23, 42, 0.55)',
                              borderWidth: 1,
                              borderColor: 'rgba(255, 255, 255, 0.22)',
                              paddingHorizontal: 14,
                              paddingVertical: 4,
                              borderRadius: 999,
                              marginBottom: 12,
                            }}>
                              <Text style={[styles.phLabel, { color: '#FDE68A', marginBottom: 0 }]} maxFontSizeMultiplier={1.15}>
                                {greeting}
                              </Text>
                            </View>

                            {/* Main Verse Block */}
                            <View style={styles.vdVerseBlock}>

                              <View style={styles.vdVerseTextContainer}>
                                <Text style={[styles.vdTopRightQuote, { color: 'rgba(255, 255, 255, 0.18)' }]} pointerEvents="none">”</Text>

                                {/* Primary localized verse (Telugu / Primary) */}
                                <Text
                                  style={[
                                    styles.vdVerseTe,
                                    {
                                      color: '#FFFFFF',
                                      textShadowColor: 'rgba(0, 0, 0, 0.65)',
                                      textShadowOffset: { width: 0, height: 1 },
                                      textShadowRadius: 3,
                                    },
                                    !loc.secondaryVerse && { fontSize: 17, lineHeight: 26 }
                                  ]}
                                  maxFontSizeMultiplier={1.15}
                                >
                                  {stripHtml(loc.primaryVerse)}
                                </Text>

                                {/* Secondary verse (English) if distinct */}
                                {loc.secondaryVerse && loc.secondaryVerse !== loc.primaryVerse ? (
                                  <Text
                                    style={[
                                      styles.vdVerseEn,
                                      {
                                        color: 'rgba(241, 245, 249, 0.95)',
                                        textShadowColor: 'rgba(0, 0, 0, 0.55)',
                                        textShadowOffset: { width: 0, height: 1 },
                                        textShadowRadius: 2,
                                      },
                                    ]}
                                    maxFontSizeMultiplier={1.15}
                                  >
                                    {stripHtml(loc.secondaryVerse)}
                                  </Text>
                                ) : null}

                                {/* Reference Line inside Scripture column */}
                                <View style={styles.vdReferenceRow}>
                                  <Text style={[styles.vdRefPrimary, { color: '#FCD34D' }]} maxFontSizeMultiplier={1.15}>
                                    {loc.primaryReference}
                                  </Text>
                                  {loc.secondaryReference && loc.secondaryReference !== loc.primaryReference ? (
                                    <>
                                      <Text style={[styles.vdRefDivider, { color: 'rgba(255, 255, 255, 0.45)' }]} maxFontSizeMultiplier={1.15}>|</Text>
                                      <Text style={[styles.vdRefSecondary, { color: '#E2E8F0' }]} maxFontSizeMultiplier={1.15}>
                                        {loc.secondaryReference}
                                      </Text>
                                    </>
                                  ) : null}
                                </View>
                              </View>
                            </View>

                            {/* Action Buttons */}
                            <View style={styles.vdActions}>
                              <TouchableOpacity
                                style={[styles.vdShareBtn, { backgroundColor: screenTheme.promiseBtnBg, borderColor: screenTheme.promiseBtnBorder, borderWidth: 1 }]}
                                onPress={() => handleShareDailyVerse(verse, period)}
                                activeOpacity={0.75}
                              >
                                <Share2 size={17} color={screenTheme.promiseBtnIcon} />
                                <Text style={[styles.vdShareBtnTxt, { color: screenTheme.promiseBtnText }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{t('common.share')}</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.vdSaveBtn, { backgroundColor: screenTheme.promiseBtnBg, borderColor: screenTheme.promiseBtnBorder, borderWidth: 1 }]}
                                onPress={() => handleSaveDailyVerseCard(verse, period)}
                                activeOpacity={0.75}
                              >
                                <Download size={17} color={screenTheme.promiseBtnIcon} />
                                <Text style={[styles.vdSaveBtnTxt, { color: screenTheme.promiseBtnText }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{t('common.saveCard')}</Text>
                              </TouchableOpacity>
                            </View>
                          </ImageBackground>
                        </TouchableOpacity>
                      );
                    })
                  ) : (
                    // Loading placeholder while 4 verses load
                    <View style={[styles.vdSlide, { width: screenWidth }]}>
                      <View style={[styles.vdCleanWhiteCard, {
                        backgroundColor: screenTheme.promiseCardBg,
                        borderColor: screenTheme.promiseCardBorder,
                        borderWidth: 1,
                        justifyContent: 'center',
                        alignItems: 'center',
                        minHeight: 270
                      }]}>
                        <ActivityIndicator size="small" color={screenTheme.accent} />
                        <Text style={{ color: screenTheme.textMuted, fontSize: 12, marginTop: 8 }}>{t('common.loading')}</Text>
                      </View>
                    </View>
                  )}

                  {/* Slide: Church Service Timings */}
                  {hasServiceTimings && renderServiceTimingsSlide()}
                </>
              </ScrollView>

              {/* Dot Indicators (Dynamically adapts to visible verse count, thumbnail, and service timings) */}
              {(() => {
                const totalDots = getUnifiedSlideCount();

                if (totalDots <= 1) return null;

                return (
                  <View style={styles.dotRow}>
                    {Array.from({ length: totalDots }).map((_, i) => (
                      <TouchableOpacity key={i} onPress={() => goToSlide(i)} style={styles.dotHit}>
                        <View style={[styles.dot, { backgroundColor: screenTheme.dotColor }, carouselSlide === i && [styles.dotActive, { backgroundColor: screenTheme.dotActiveColor }]]} />
                      </TouchableOpacity>
                    ))}
                  </View>
                );
              })()}
            </View>

            {/* Phase 8: Member Service Duty Alert Banner (Pending Action Required Only) */}
            {upcomingDuty && upcomingDuty.status === 'pending' && (
              <TouchableOpacity
                style={[
                  styles.memberDutyBanner,
                  styles.memberDutyBannerPending,
                ]}
                onPress={() => navigation.navigate('MyService', {
                  serviceId: upcomingDuty.serviceId,
                  initialTab: 'responsibilities',
                })}
                activeOpacity={0.88}
              >
                <View style={styles.memberDutyIconWrap}>
                  <AlertCircle size={22} color="#FFFFFF" />
                </View>

                <View style={{ flex: 1, paddingHorizontal: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.memberDutyTag}>ACTION REQUIRED</Text>
                    <Text style={styles.memberDutyDate}>
                      {formatDateMonthYear(upcomingDuty.date)}
                    </Text>
                  </View>
                  <Text style={styles.memberDutyTitle} numberOfLines={1}>
                    {upcomingDuty.roleTitle}
                  </Text>
                  <Text style={styles.memberDutySub} numberOfLines={1}>
                    {upcomingDuty.serviceTitle} · Tap to accept or decline
                  </Text>
                </View>

                <ChevronRight size={18} color="#FFFFFF" />
              </TouchableOpacity>
            )}

            {/* ── Editorial Bento-Grid Quick Access Section ── */}
            <View
              style={styles.bentoSectionWrapper}
              onLayout={(e) => {
                const y = Math.round(e.nativeEvent.layout.y);
                setQuickAccessY(prev => Math.abs(prev - y) > 10 ? y : prev);
              }}
            >
              {/* Header Row: "Quick Access" styled with church title typography */}
              <View style={styles.bentoHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text
                    style={[styles.bentoHeaderTitle, { color: screenTheme.text }]}
                    numberOfLines={1}
                  >
                    {t('home.quickAccess')}
                  </Text>
                </View>
                <Text style={[styles.bentoHeaderSubtitle, { color: screenTheme.textMuted }]}>Tap to explore</Text>
              </View>

              {quickActionsStyle === 'grid' ? (
                /* ── 4-in-a-Row 3D Icon Grid (User Selected Style) ── */
                <View style={styles.grid4Container}>
                  {Array.from({ length: Math.ceil(quickActionsGridItems.length / 4) }).map((_, rowIndex) => {
                    const rowItems = quickActionsGridItems.slice(rowIndex * 4, rowIndex * 4 + 4);
                    if (rowItems.length === 0) return null;
                    return (
                      <View
                        key={rowIndex}
                        style={[
                          styles.grid4Row,
                          rowItems.length < 4 && { justifyContent: 'flex-start', gap: '2.93%' }
                        ]}
                      >
                        {rowItems.map((item) => (
                          <TouchableOpacity
                            key={item.id}
                            style={styles.grid4Item}
                            activeOpacity={0.88}
                            onPress={item.onPress}
                          >
                            <View
                              style={[
                                styles.grid4Card,
                                {
                                  backgroundColor:
                                    appearance === 'pure_white'
                                      ? '#F5F5F5' // PhonePe soft neutral card background
                                      : appearance === 'warm_white'
                                        ? '#FFFFFF'
                                        : screenTheme.isDark
                                          ? '#121212'
                                          : '#F5F5F5',
                                  borderColor:
                                    appearance === 'pure_white'
                                      ? '#E9E9E9' // PhonePe hairline card border
                                      : appearance === 'warm_white'
                                        ? '#E2E8F0'
                                        : screenTheme.isDark
                                          ? '#27272A'
                                          : '#E9E9E9',
                                },
                              ]}
                            >
                              <Image
                                source={item.icon}
                                style={[
                                  styles.grid4Icon,
                                  item.id === 'gallery' && styles.grid4IconGallery,
                                  item.id === 'give' && screenTheme.isDark && {
                                    // Subtle brightness/glow enhancement for dark theme
                                    shadowColor: '#F59E0B',
                                    shadowOffset: { width: 0, height: 2 },
                                    shadowOpacity: 0.35,
                                    shadowRadius: 4,
                                  }
                                ]}
                                resizeMode="contain"
                              />
                              {item.id === 'myService' && upcomingDuty && upcomingDuty.status !== 'declined' && (
                                <View
                                  style={{
                                    position: 'absolute',
                                    top: 5,
                                    right: 5,
                                    width: 14,
                                    height: 14,
                                    borderRadius: 7,
                                    backgroundColor:
                                      upcomingDuty.status === 'pending' ? '#F59E0B' : '#10B981',
                                    borderWidth: 1.5,
                                    borderColor: screenTheme.isDark ? '#121212' : '#FFFFFF',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  {upcomingDuty.status === 'pending' ? (
                                    <AlertCircle size={8} color="#FFFFFF" strokeWidth={3} />
                                  ) : (
                                    <CheckCircle size={8} color="#FFFFFF" strokeWidth={3} />
                                  )}
                                </View>
                              )}
                              {item.id === 'youtube' && homeIsLive && homeLiveVideoId && (
                                <View
                                  style={{
                                    position: 'absolute',
                                    top: 5,
                                    right: 5,
                                    width: 10,
                                    height: 10,
                                    borderRadius: 5,
                                    backgroundColor: '#EF4444',
                                    borderWidth: 1.5,
                                    borderColor: screenTheme.isDark ? '#121212' : '#FFFFFF',
                                  }}
                                />
                              )}
                            </View>
                            <Text
                              style={[styles.grid4Label, { color: screenTheme.text }]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.8}
                            >
                              {item.title}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    );
                  })}
                  {/* Render inline live youtube player card removed per user request (users use dedicated YouTube Live screen) */}
                </View>
              ) : (
                /* ── Bento Grid: Asymmetric Floating Cards ── */
                <View>
                  {/* ── ROW 1: Sermons (Tall Card) + Stacked Daily Verse & Events (Right Column) ── */}
                  <View style={styles.bentoRow1}>
                    {/* Left Column: Sermons Card - PanResponder Swipeable & Auto-Scroll */}
                    <TouchableOpacity
                      {...sermonPanResponder.panHandlers}
                      style={styles.claySermonsTouch}
                      activeOpacity={0.88}
                      onPress={() => navigation.navigate('Sermons')}
                    >
                      <LinearGradient
                        colors={screenTheme.bentoSermonsGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.claySermonsCard, { borderColor: screenTheme.bentoSermonsBorder, borderWidth: 1 }]}
                      >
                        {/* 3D Retro Vintage Microphone for Sermons */}
                        <View
                          style={{ width: 46, height: 52, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Image
                            source={require('../../assets/retro_mic_3d.png')}
                            style={{ width: 34, height: 52 }}
                            resizeMode="contain"
                          />
                        </View>

                        {/* Bottom Text + Swipeable Slides & Indicator */}
                        <View
                          style={styles.claySermonsBottom}
                          onLayout={(e) => {
                            const w = e.nativeEvent.layout.width;
                            if (w > 0 && Math.abs(w - sermonCardWidth) > 1) {
                              setSermonCardWidth(w);
                            }
                          }}
                        >
                          {/* Swipeable Carousel */}
                          <ScrollView
                            ref={sermonScrollRef}
                            horizontal
                            pagingEnabled
                            scrollEnabled={false}
                            pointerEvents="none"
                            showsHorizontalScrollIndicator={false}
                            style={{ width: sermonCardWidth > 0 ? sermonCardWidth : '100%' }}
                          >
                            {/* Slide 1 */}
                            <View style={{ width: sermonCardWidth > 0 ? sermonCardWidth : 140, paddingRight: 4 }}>
                              <Text
                                style={[styles.claySermonsTitle, { color: screenTheme.bentoSermonsText }]}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.8}
                              >
                                {t('home.quickSermons')}
                              </Text>
                              <Text style={[styles.claySermonsSub, { color: screenTheme.bentoSermonsSub }]} numberOfLines={2}>
                                Watch & listen to transformative messages
                              </Text>
                            </View>

                            {/* Slide 2 */}
                            <View style={{ width: sermonCardWidth > 0 ? sermonCardWidth : 140, paddingRight: 4 }}>
                              <Text
                                style={[styles.claySermonsTitle, { color: screenTheme.bentoSermonsText }]}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.8}
                              >
                                Sermon Videos
                              </Text>
                              <Text style={[styles.claySermonsSub, { color: screenTheme.bentoSermonsSub }]} numberOfLines={2}>
                                Rhema Global Ministries sermon videos
                              </Text>
                            </View>

                            {/* Slide 3 */}
                            <View style={{ width: sermonCardWidth > 0 ? sermonCardWidth : 140, paddingRight: 4 }}>
                              <Text
                                style={[styles.claySermonsTitle, { color: screenTheme.bentoSermonsText }]}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.8}
                              >
                                Watch Online
                              </Text>
                              <Text style={[styles.claySermonsSub, { color: screenTheme.bentoSermonsSub }]} numberOfLines={2}>
                                Stream life-changing sermons anytime
                              </Text>
                            </View>
                          </ScrollView>

                          <View style={styles.claySermonsFooterRow}>
                            {/* Pill Dashes in Bottom Left (Active indicator corresponds to slide) */}
                            <View style={styles.claySermonsDashRow}>
                              <TouchableOpacity
                                activeOpacity={0.7}
                                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                                onPress={() => { setSermonSlide(0); sermonScrollRef.current?.scrollTo({ x: 0, animated: true }); }}
                              >
                                <View style={sermonSlide === 0 ? styles.claySermonsDashActive : styles.claySermonsDashInactive} />
                              </TouchableOpacity>
                              <TouchableOpacity
                                activeOpacity={0.7}
                                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                                onPress={() => { setSermonSlide(1); sermonScrollRef.current?.scrollTo({ x: sermonCardWidth, animated: true }); }}
                              >
                                <View style={sermonSlide === 1 ? styles.claySermonsDashActive : styles.claySermonsDashInactive} />
                              </TouchableOpacity>
                              <TouchableOpacity
                                activeOpacity={0.7}
                                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                                onPress={() => { setSermonSlide(2); sermonScrollRef.current?.scrollTo({ x: sermonCardWidth * 2, animated: true }); }}
                              >
                                <View style={sermonSlide === 2 ? styles.claySermonsDashActive : styles.claySermonsDashInactive} />
                              </TouchableOpacity>
                            </View>


                          </View>
                        </View>
                      </LinearGradient>
                    </TouchableOpacity>

                    {/* Right Column: Events (Top) + Songs (Bottom) */}
                    <View style={styles.bentoRow1RightCol}>
                      {/* Events Card */}
                      <TouchableOpacity
                        style={styles.clayEventsTouch}
                        activeOpacity={0.88}
                        onPress={() => navigation.navigate('Events')}
                      >
                        <LinearGradient
                          colors={screenTheme.bentoEventsGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[styles.clayEventsCard, { borderColor: screenTheme.bentoEventsBorder, borderWidth: 1 }]}
                        >
                          {/* 3D Spiral Calendar Icon */}
                          <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                            <Image
                              source={require('../../assets/3d_events.png')}
                              style={{ width: 38, height: 38 }}
                              resizeMode="contain"
                            />
                          </View>

                          <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 8, marginRight: 8 }}>
                            <Text
                              style={[styles.clayCardTitle, { color: screenTheme.bentoEventsText, fontSize: 14 }]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.85}
                            >
                              {t('home.quickEvents')}
                            </Text>
                            <Text
                              style={[styles.clayCardSub, { color: screenTheme.bentoEventsSub, fontSize: 11, marginTop: 2 }]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.8}
                            >
                              Church services
                            </Text>
                          </View>
                        </LinearGradient>
                      </TouchableOpacity>

                      {/* Songs Card */}
                      <TouchableOpacity
                        style={styles.clayDailyVerseTouch}
                        activeOpacity={0.88}
                        onPress={() => handleGuestProtectedNavigation('Songs')}
                      >
                        <LinearGradient
                          colors={screenTheme.bentoSongsGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[styles.clayDailyVerseCard, { borderColor: screenTheme.bentoSongsBorder, borderWidth: 1 }]}
                        >
                          {/* 3D Microphone with Music Notes */}
                          <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                            <Image
                              source={require('../../assets/3d_sermons.png')}
                              style={{ width: 38, height: 38 }}
                              resizeMode="contain"
                            />
                          </View>

                          <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 8, marginRight: 8 }}>
                            <Text
                              style={[styles.clayCardTitle, { color: screenTheme.bentoSongsText, fontSize: 14 }]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.85}
                            >
                              {t('home.quickSongs')}
                            </Text>
                            <Text
                              style={[styles.clayCardSub, { color: screenTheme.bentoSongsSub, fontSize: 11, marginTop: 2 }]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.8}
                            >
                              Worship songs
                            </Text>
                          </View>
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* ── ROW 2: Give / Tithe Banner (Clean, Exact Medallion + Hand with Heart) ── */}
                  <TouchableOpacity
                    style={styles.clayGiveTouch}
                    activeOpacity={0.88}
                    onPress={() => {
                      if (!activeChurch?.features?.hasGiving) {
                        setAlertConfig({
                          visible: true,
                          title: 'Coming Soon',
                          message: 'Online donations via the app are coming soon. Please contact the church administration for offline donation options.',
                          type: 'info'
                        });
                      } else {
                        handleGuestProtectedNavigation('Give');
                      }
                    }}
                  >
                    <LinearGradient
                      colors={screenTheme.bentoGiveGradient}
                      start={{ x: 0, y: 0.25 }}
                      end={{ x: 1, y: 0.75 }}
                      style={[styles.clayGiveCard, { borderColor: screenTheme.bentoGiveBorder, borderWidth: 1 }]}
                    >
                      {/* 3D Gold Coins behind the Give badge */}
                      <GiveCoins scrollY={scrollY} triggerY={quickAccessY} />

                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        {/* Circular Embossed Gold Medallion with Exact Hand + Heart */}
                        <LinearGradient
                          colors={['#FFF0B8', '#DDAE3A']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.clayGiveIconCircle}
                        >
                          <View style={styles.clayIconShine} pointerEvents="none" />
                          <Image source={require('../../assets/give_hand_heart.png')} style={{ width: 28, height: 28 }} resizeMode="contain" />
                        </LinearGradient>

                        <View style={{ flex: 1, justifyContent: 'center', marginLeft: 10, marginRight: 96 }}>
                          <Text
                            style={[styles.clayCardTitle, { color: screenTheme.bentoGiveText, fontSize: 16 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            {language === 'en' ? 'Give / Tithe' : t('home.quickGiving')}
                          </Text>
                          <Text style={[styles.clayCardSub, { color: screenTheme.bentoGiveSub, fontSize: 11, marginTop: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                            Sow a seed · Online giving
                          </Text>
                        </View>
                      </View>
                    </LinearGradient>
                  </TouchableOpacity>

                  {/* ── ROW 3: Daily Verse + Attendance ── */}
                  <View style={styles.bentoRow3}>
                    {/* Left: Daily Verse */}
                    <TouchableOpacity
                      style={styles.claySongsTouch}
                      activeOpacity={0.88}
                      onPress={() => {
                        if (todayVerse) {
                          navigation.navigate('VerseOfTheDay', { verseId: todayVerse.id, period: todayPeriod });
                        } else if (visibleVerses && visibleVerses.length > 0) {
                          navigation.navigate('VerseOfTheDay', { verseId: visibleVerses[0].id, period: VERSE_PERIODS[0] || 'Morning' });
                        } else {
                          handleGuestProtectedNavigation('Promise');
                        }
                      }}
                    >
                      <LinearGradient
                        colors={screenTheme.bentoVerseGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.claySongsCard, { borderColor: screenTheme.bentoVerseBorder, borderWidth: 1.2 }]}
                      >
                        {/* 3D Holy Bible Icon for Daily Verse */}
                        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                          <Image
                            source={require('../../assets/3d_daily_verse.png')}
                            style={{ width: 38, height: 38 }}
                            resizeMode="contain"
                          />
                        </View>

                        <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 8, marginRight: 8 }}>
                          <Text
                            style={[styles.clayCardTitle, { color: screenTheme.bentoVerseText, fontSize: 14.5, fontWeight: '800' }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.85}
                          >
                            {t('home.quickDailyVerse')}
                          </Text>
                        </View>
                      </LinearGradient>
                    </TouchableOpacity>

                    {/* Right: Attendance */}
                    <TouchableOpacity
                      style={styles.clayAttendanceTouch}
                      activeOpacity={0.88}
                      onPress={() => navigation.navigate('Attendance')}
                    >
                      <LinearGradient
                        colors={screenTheme.bentoAttendanceGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.clayAttendanceCard, { borderColor: screenTheme.bentoAttendanceBorder, borderWidth: 1 }]}
                      >
                        {/* 3D Attendance Checklist Clipboard Icon */}
                        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 0, marginRight: 2 }}>
                          <Image
                            source={require('../../assets/3d_attendance.png')}
                            style={{ width: 38, height: 38 }}
                            resizeMode="contain"
                          />
                        </View>

                        <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 8, marginRight: 8 }}>
                          <Text
                            style={[styles.clayCardTitle, { color: screenTheme.bentoAttendanceText, fontSize: 16, fontWeight: '900', letterSpacing: -0.3 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.85}
                          >
                            {t('nav.attendance') || 'Attendance'}
                          </Text>
                        </View>
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>

                  {/* ── ROW 4: 2-Column Cards (Sermon Notes & Bible Quiz) - Text Next to Icon ── */}
                  <View style={styles.bentoRow4}>
                    {/* Sermon Notes */}
                    <TouchableOpacity
                      style={styles.clayQuarterTouch}
                      activeOpacity={0.85}
                      onPress={() => handleGuestProtectedNavigation('MemberNotes')}
                    >
                      <LinearGradient
                        colors={screenTheme.bentoNotesGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.clayQuarterCard, { borderColor: screenTheme.bentoNotesBorder, borderWidth: 1.2 }]}
                      >
                        {/* 3D Notepad with Writing Pen Icon */}
                        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 2, marginRight: 2 }}>
                          <Image
                            source={require('../../assets/3d_sermon_notes.png')}
                            style={{ width: 36, height: 36 }}
                            resizeMode="contain"
                          />
                        </View>

                        {/* Text Next to Icon */}
                        <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 6, marginRight: 4 }}>
                          <Text
                            style={[styles.clayCardTitle, { color: screenTheme.bentoNotesText, fontSize: 14, fontWeight: '800' }]}
                            numberOfLines={2}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            {t('home.quickSermonNotes')}
                          </Text>
                        </View>
                      </LinearGradient>
                    </TouchableOpacity>

                    {/* Bible Quiz */}
                    <TouchableOpacity
                      style={styles.clayQuarterTouch}
                      activeOpacity={0.85}
                      onPress={() => navigation.navigate('BibleQuizHome')}
                    >
                      <LinearGradient
                        colors={screenTheme.bentoQuizGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.clayQuarterCard, { borderColor: screenTheme.bentoQuizBorder, borderWidth: 1.2 }]}
                      >
                        {/* 3D Golden Trophy Icon */}
                        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 2, marginRight: 2 }}>
                          <Image
                            source={require('../../assets/3d_bible_quiz.png')}
                            style={{ width: 38, height: 38 }}
                            resizeMode="contain"
                          />
                        </View>

                        {/* Text Next to Icon */}
                        <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 6, marginRight: 4 }}>
                          <Text
                            style={[styles.clayCardTitle, { color: screenTheme.bentoQuizText, fontSize: 14, fontWeight: '800' }]}
                            numberOfLines={2}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            {t('home.quickBibleQuiz') || 'Bible Quiz'}
                          </Text>
                        </View>
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>

                  {/* ── ROW 5: Church Gallery Banner (Long Card, same height as Give/Tithe card) ── */}
                  <TouchableOpacity
                    style={styles.clayGalleryTouch}
                    activeOpacity={0.88}
                    onPress={() => navigation.navigate('Gallery')}
                  >
                    <LinearGradient
                      colors={screenTheme.bentoGalleryGradient}
                      start={{ x: 0, y: 0.25 }}
                      end={{ x: 1, y: 0.75 }}
                      style={[styles.clayGalleryCard, { borderColor: screenTheme.bentoGalleryBorder, borderWidth: 1.2 }]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        {/* 3D Gallery Icon */}
                        <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                          <Image
                            source={require('../../assets/3d_gallery.png')}
                            style={{ width: 40, height: 40 }}
                            resizeMode="contain"
                          />
                        </View>

                        <View style={{ flex: 1, justifyContent: 'center', marginLeft: 10, marginRight: 6 }}>
                          <Text
                            style={[styles.clayCardTitle, { color: screenTheme.bentoGalleryText, fontSize: 15.5, fontWeight: '800' }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            {language === 'en' ? 'Church Gallery' : (t('home.gallery') || 'Church Gallery')}
                          </Text>
                          <Text
                            style={[styles.clayCardSub, { color: screenTheme.bentoGallerySub || 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 1.5 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            {language === 'en' ? 'Photos & memories' : (t('home.gallerySub') || 'Church memories')}
                          </Text>
                        </View>

                        {/* Right side: 2 columns animated marquee (one goes upwards, one goes downwards) */}
                        <GalleryMarqueeColumns gradient={screenTheme.bentoGalleryGradient} />
                      </View>
                    </LinearGradient>
                  </TouchableOpacity>

                  {/* ── LIVE YOUTUBE PLAYER DIRECTLY IN BENTO HOME SECTION REMOVED (DEDICATED YOUTUBE LIVE SCREEN USED) ── */}

                  {/* ── EXPANDABLE BENTO SECTION (Rows 6, 7 & 8) ── */}
                  {showAllBento && (
                    <>
                      {/* ── ROW 6: Left Column (Meetings & Members - Normal Cards, height same as Sermon Notes) + Right Column (Big YouTube Card) ── */}
                      <View
                        style={styles.bentoRow6}
                        onLayout={(e) => setOnlineMeetingsY(e.nativeEvent.layout.y)}
                      >
                        <View style={styles.bentoRow6LeftCol}>
                          {/* 1. Online Meetings */}
                          <TouchableOpacity
                            style={styles.clayMeetingsTouch}
                            activeOpacity={0.85}
                            onPress={() => navigation.navigate('OnlineMeetings')}
                          >
                            <LinearGradient
                              colors={screenTheme.bentoMeetingsGradient}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[styles.clayMeetingsCard, { borderColor: screenTheme.bentoMeetingsBorder, borderWidth: 1 }]}
                            >
                              {/* 3D Online Meetings Icon */}
                              <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                                <Image
                                  source={require('../../assets/3d_online_meetings.png')}
                                  style={{ width: 38, height: 38 }}
                                  resizeMode="contain"
                                />
                              </View>

                              <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 8, marginRight: 6 }}>
                                <Text
                                  style={[styles.clayCardTitle, { color: screenTheme.bentoMeetingsText, fontSize: 13.5, fontWeight: '800' }]}
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  minimumFontScale={0.8}
                                >
                                  {language === 'en' ? 'Online Meetings' : (t('home.onlineMeetings') || t('home.quickMeetings') || 'Online Meetings')}
                                </Text>
                                <Text
                                  style={[styles.clayCardSub, { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 2 }]}
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  minimumFontScale={0.8}
                                >
                                  Online calls
                                </Text>
                              </View>
                            </LinearGradient>
                          </TouchableOpacity>

                          {/* 2. Members */}
                          <TouchableOpacity
                            style={styles.clayMembersTouch}
                            activeOpacity={0.85}
                            onPress={handleOpenMembers}
                          >
                            <LinearGradient
                              colors={screenTheme.bentoMembersGradient}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[styles.clayMembersCard, { borderColor: screenTheme.bentoMembersBorder, borderWidth: 1.2 }]}
                            >
                              {/* 3D Members Community Icon */}
                              <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                                <Image
                                  source={require('../../assets/3d_members_family.png')}
                                  style={{ width: 38, height: 38 }}
                                  resizeMode="contain"
                                />
                              </View>

                              <View style={{ flex: 1, zIndex: 2, justifyContent: 'center', marginLeft: 8, marginRight: 6 }}>
                                <Text
                                  style={[styles.clayCardTitle, { color: screenTheme.bentoMembersText, fontSize: 14, fontWeight: '800' }]}
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  minimumFontScale={0.85}
                                >
                                  {t('home.quickMembers') || 'Members'}
                                </Text>
                                <Text
                                  style={[styles.clayCardSub, { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 2 }]}
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  minimumFontScale={0.8}
                                >
                                  Directory
                                </Text>
                              </View>
                            </LinearGradient>
                          </TouchableOpacity>
                        </View>

                        {/* Right Column: Big YouTube Card */}
                        <TouchableOpacity
                          style={styles.clayYoutubeBigTouch}
                          activeOpacity={0.88}
                          onPress={() => {
                            const yUrl = resolveRhemaYoutubeUrl(activeChurch?.socialLinks?.youtube);
                            navigation.navigate('YouTubeLive', {
                              channelUrl: yUrl,
                              streamsUrl: RHEMA_YOUTUBE_STREAMS_URL,
                            });
                          }}
                        >
                          <LinearGradient
                            colors={screenTheme.bentoYoutubeGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={[styles.clayYoutubeBigCard, { borderColor: screenTheme.bentoYoutubeBorder }]}
                          >
                            {/* Top: YouTube Icon + Live Badge */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                              <Image
                                source={require('../../assets/3d_youtube.png')}
                                style={{ width: 44, height: 38 }}
                                resizeMode="contain"
                              />
                              <View style={styles.bentoLiveBadgeWrap}>
                                <View style={styles.bentoLiveDot} />
                                <Text style={styles.bentoLiveTag}>LIVE</Text>
                              </View>
                            </View>

                            {/* Bottom: Title & Subtitle */}
                            <View style={{ marginTop: 'auto', paddingTop: 8 }}>
                              <Text
                                style={[styles.claySermonsTitle, { color: screenTheme.bentoYoutubeText }]}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.85}
                              >
                                YouTube
                              </Text>
                              <Text
                                style={[styles.claySermonsSub, { color: screenTheme.bentoYoutubeSub, marginTop: 2 }]}
                                numberOfLines={2}
                              >
                                Rhema Ministry Live
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 }}>
                                <Play size={11} color="#FFFFFF" fill="#FFFFFF" />
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>Watch in app</Text>
                              </View>
                            </View>
                          </LinearGradient>
                        </TouchableOpacity>
                      </View>

                      {/* ── ROW 7: Service Roster Banner Card (matches 4-in-a-Row Quick Access items) ── */}
                      <TouchableOpacity
                        style={styles.clayGalleryTouch}
                        activeOpacity={0.88}
                        onPress={() =>
                          navigation.navigate(
                            'MyService',
                            upcomingDuty && upcomingDuty.status !== 'declined'
                              ? {
                                serviceId: upcomingDuty.serviceId,
                                initialTab: upcomingDuty.status === 'pending' ? 'responsibilities' : 'roster',
                              }
                              : undefined
                          )
                        }
                      >
                        <LinearGradient
                          colors={screenTheme.bentoRosterGradient || ['#0F5A54', '#083733']}
                          start={{ x: 0, y: 0.25 }}
                          end={{ x: 1, y: 0.75 }}
                          style={[
                            styles.clayGalleryCard,
                            {
                              borderColor: screenTheme.bentoRosterBorder || '#14847B',
                              borderWidth: 1.2,
                              paddingRight: 14,
                              paddingVertical: upcomingDuty && upcomingDuty.status !== 'declined' ? 10 : 4,
                            },
                          ]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            {/* 3D Service Roster Stage Icon */}
                            <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                              <Image
                                source={require('../../assets/gallery_3d_stage.png')}
                                style={{ width: 40, height: 40 }}
                                resizeMode="contain"
                              />
                            </View>

                            <View style={{ flex: 1, justifyContent: 'center', marginLeft: 10, marginRight: 8 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                <Text
                                  style={[styles.clayCardTitle, { color: screenTheme.bentoRosterText || '#FFFFFF', fontSize: 15.5, fontWeight: '800' }]}
                                  numberOfLines={1}
                                >
                                  {t('nav.serviceRoster') === 'nav.serviceRoster' ? 'Service Roster' : t('nav.serviceRoster')}
                                </Text>

                                {upcomingDuty && upcomingDuty.status !== 'declined' && (
                                  <View
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 4,
                                      paddingHorizontal: 7,
                                      paddingVertical: 2,
                                      borderRadius: 999,
                                      backgroundColor:
                                        upcomingDuty.status === 'pending'
                                          ? 'rgba(245, 158, 11, 0.25)'
                                          : 'rgba(16, 185, 129, 0.24)',
                                      borderWidth: 1,
                                      borderColor:
                                        upcomingDuty.status === 'pending'
                                          ? 'rgba(252, 211, 77, 0.6)'
                                          : 'rgba(110, 231, 183, 0.55)',
                                    }}
                                  >
                                    {upcomingDuty.status === 'pending' ? (
                                      <AlertCircle size={10} color="#FCD34D" strokeWidth={2.5} />
                                    ) : (
                                      <CheckCircle size={10} color="#6EE7B7" strokeWidth={2.5} />
                                    )}
                                    <Text
                                      style={{
                                        fontSize: 9.5,
                                        fontWeight: '800',
                                        letterSpacing: 0.4,
                                        color: upcomingDuty.status === 'pending' ? '#FEF3C7' : '#D1FAE5',
                                      }}
                                    >
                                      {upcomingDuty.status === 'pending' ? 'ACTION NEEDED' : 'CONFIRMED'}
                                    </Text>
                                  </View>
                                )}
                              </View>

                              {upcomingDuty && upcomingDuty.status !== 'declined' ? (
                                <>
                                  <Text
                                    style={{
                                      color: screenTheme.bentoRosterText || '#FFFFFF',
                                      fontSize: 12.5,
                                      fontWeight: '700',
                                      marginTop: 3,
                                      opacity: 0.96,
                                    }}
                                    numberOfLines={1}
                                  >
                                    {upcomingDuty.roleTitle}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.clayCardSub,
                                      {
                                        color: screenTheme.bentoRosterSub || 'rgba(255,255,255,0.85)',
                                        fontSize: 11,
                                        marginTop: 1.5,
                                      },
                                    ]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.85}
                                  >
                                    {upcomingDuty.status === 'pending'
                                      ? `${formatDateMonthYear(upcomingDuty.date)} · Tap to respond`
                                      : `${formatDateMonthYear(upcomingDuty.date)}${upcomingDuty.callTime
                                        ? ` · Call ${formatTimeTo12Hour(upcomingDuty.callTime)}`
                                        : upcomingDuty.startTime
                                          ? ` · ${formatTimeTo12Hour(upcomingDuty.startTime)}`
                                          : ''
                                      }`}
                                  </Text>
                                </>
                              ) : (
                                <Text
                                  style={[styles.clayCardSub, { color: screenTheme.bentoRosterSub || 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 1.5 }]}
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  minimumFontScale={0.8}
                                >
                                  My duties, worship setlist & schedule
                                </Text>
                              )}
                            </View>

                            <View style={[styles.clayArrowCircleSm, { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
                              <ChevronRight size={15} color="#FFFFFF" strokeWidth={2.5} />
                            </View>
                          </View>
                        </LinearGradient>
                      </TouchableOpacity>

                      {/* ── ROW 8: Testimonies Banner Card (matches 4-in-a-Row Quick Access items) ── */}
                      <TouchableOpacity
                        style={[styles.clayGalleryTouch, { marginTop: 10 }]}
                        activeOpacity={0.88}
                        onPress={() => navigation.navigate('Testimonies')}
                      >
                        <LinearGradient
                          colors={screenTheme.isDark ? ['#3B0764', '#1E0338'] : ['#581C87', '#3B0764']}
                          start={{ x: 0, y: 0.25 }}
                          end={{ x: 1, y: 0.75 }}
                          style={[styles.clayGalleryCard, { borderColor: screenTheme.isDark ? '#6B21A8' : '#7E22CE', borderWidth: 1.2, paddingRight: 14 }]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            {/* 3D Testimonies Celebration Icon */}
                            <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                              <Image
                                source={require('../../assets/3d_party_popper.png')}
                                style={{ width: 40, height: 40 }}
                                resizeMode="contain"
                              />
                            </View>

                            <View style={{ flex: 1, justifyContent: 'center', marginLeft: 10, marginRight: 8 }}>
                              <Text
                                style={[styles.clayCardTitle, { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' }]}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.8}
                              >
                                {t('nav.testimonies') === 'nav.testimonies' ? 'Testimonies' : t('nav.testimonies')}
                              </Text>
                              <Text
                                style={[styles.clayCardSub, { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 1.5 }]}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.8}
                              >
                                Watch videos & read what God has done
                              </Text>
                            </View>

                            <View style={[styles.clayArrowCircleSm, { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
                              <ChevronRight size={15} color="#FFFFFF" strokeWidth={2.5} />
                            </View>
                          </View>
                        </LinearGradient>
                      </TouchableOpacity>
                    </>
                  )}

                  {/* ── Bento Show More / Show Less Toggle Button ── */}
                  <TouchableOpacity
                    style={[
                      styles.bentoShowMoreBtn,
                      {
                        backgroundColor: screenTheme.isDark ? '#1C1D22' : '#FFFFFF',
                        borderColor: screenTheme.isDark ? '#2E323B' : '#E2E8F0',
                      },
                    ]}
                    onPress={() => {
                      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                      setShowAllBento(prev => !prev);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.bentoShowMoreTxt,
                        { color: screenTheme.isDark ? '#F4F4F5' : '#1E293B' },
                      ]}
                    >
                      {showAllBento
                        ? (t('common.showLess') || 'Show Less')
                        : (t('common.showMore') || 'Show More')}
                    </Text>
                    {showAllBento ? (
                      <ChevronUp
                        size={15}
                        color={screenTheme.isDark ? '#94A3B8' : '#64748B'}
                        strokeWidth={2.4}
                      />
                    ) : (
                      <ChevronDown
                        size={15}
                        color={screenTheme.isDark ? '#94A3B8' : '#64748B'}
                        strokeWidth={2.4}
                      />
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* ─── Upcoming Events ─── */}
            <View style={styles.sectionHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Calendar size={16} color={'#E8C46E'} />
                <Text style={[styles.sectionHeaderTxt, { color: screenTheme.text }]}>{t('home.upcomingEvents')}</Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('Events')}>
                <Text style={[styles.sectionSeeAll, { color: screenTheme.seeAllColor }]}>{t('home.seeAll')}</Text>
              </TouchableOpacity>
            </View>

            <View style={[
              styles.eventBanner,
              {
                backgroundColor: screenTheme.isDark ? '#18181B' : '#FFFFFF',
                borderColor: (appearance === 'pure_white' || screenTheme.isDark) ? '#27272A' : '#E2E8F0',
                shadowOpacity: screenTheme.isDark ? 0.35 : 0.08,
              }
            ]}>
              <View style={styles.ebList}>
                {events.length > 0 ? (
                  events.map((item: any, index: number) => {
                    const ebTextColor = screenTheme.isDark ? '#FFFFFF' : '#0F172A';
                    const ebIconColor = screenTheme.isDark ? '#FFFFFF' : '#2563EB';

                    const formattedDate = (() => {
                      const dStr = new Date(item.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                      if (item.endDate && item.endDate !== item.date) {
                        const endStr = new Date(item.endDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                        return `${dStr} – ${endStr}`;
                      }
                      return dStr;
                    })();

                    const timeStr = (item.startTime && item.endTime)
                      ? `${formatTime(item.startTime)} – ${formatTime(item.endTime)}`
                      : (item.startTime ? formatTime(item.startTime) : null);

                    return (
                      <View key={`${item.id || 'evt'}-${index}`}>
                        <TouchableOpacity
                          style={styles.ebItem}
                          onPress={() => navigation.navigate('EventDetails', { event: item })}
                          activeOpacity={0.75}
                        >
                          {/* Event Thumbnail */}
                          <View style={styles.ebThumbnailContainer}>
                            <Image
                              source={{ uri: item.image || item.bannerUrl || 'https://images.unsplash.com/photo-1438232992991-995b7058bbb3?q=80&w=400' }}
                              style={styles.ebThumbnail}
                              resizeMode="cover"
                            />
                          </View>

                          {/* Event Info (All text in clean white, no badge boxes) */}
                          <View style={styles.ebInfo}>
                            <Text style={[styles.ebTitle, { color: ebTextColor }]} numberOfLines={2}>
                              {item.title}
                            </Text>

                            {/* Date Row */}
                            <View style={styles.ebDetailRow}>
                              <Calendar size={12} color={ebIconColor} strokeWidth={2.2} />
                              <Text style={[styles.ebDetailText, { color: ebTextColor }]} numberOfLines={1}>
                                {formattedDate}
                              </Text>
                            </View>

                            {/* Time Row */}
                            {timeStr ? (
                              <View style={styles.ebDetailRow}>
                                <Clock size={12} color={ebIconColor} strokeWidth={2.2} />
                                <Text style={[styles.ebDetailText, { color: ebTextColor }]} numberOfLines={1}>
                                  {timeStr}
                                </Text>
                              </View>
                            ) : null}

                            {/* Location Row */}
                            <View style={styles.ebDetailRow}>
                              <MapPin size={12} color={ebIconColor} strokeWidth={2.2} />
                              <Text style={[styles.ebDetailText, { color: ebTextColor }]} numberOfLines={1}>
                                {item.address || item.location || t('home.churchMainHall')}
                              </Text>
                            </View>
                          </View>

                          {/* Subtle Navigation Arrow */}

                        </TouchableOpacity>
                        {index < events.length - 1 && (
                          <View style={[styles.ebDivider, { backgroundColor: screenTheme.isDark ? '#27272A' : '#F1F5F9' }]} />
                        )}
                      </View>
                    );
                  })
                ) : (
                  <View style={styles.emptyEvents}>
                    <Calendar size={32} color={screenTheme.isDark ? '#64748B' : '#94a3b8'} />
                    <Text style={[styles.emptyEventsTxt, screenTheme.isDark && { color: '#FFFFFF' }]}>{t('events.noUpcomingEvents')}</Text>
                    <Text style={[styles.emptyEventsSub, screenTheme.isDark && { color: '#A1A1AA' }]}>{t('home.emptyEventsSub')}</Text>
                  </View>
                )}
              </View>
            </View>

            {/* ─── Latest Sermon ─── */}
            <View style={styles.sectionHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Mic size={16} color={'#E8C46E'} />
                <Text style={[styles.sectionHeaderTxt, { color: screenTheme.text }]}>{t('sermons.latestSermon') || 'Latest Sermon'}</Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('Sermons')}>
                <Text style={[styles.sectionSeeAll, { color: screenTheme.seeAllColor }]}>{t('home.seeAll')}</Text>
              </TouchableOpacity>
            </View>

            {(() => {
              const sermonCardWidth = Math.max(160, Math.floor((width - 44) / 2));
              const thumbHeight = Math.round(sermonCardWidth * 0.5625); // Exact 16:9 ratio
              const displayList: (Sermon & { isSample?: boolean; sampleType?: 'english' | 'telugu' })[] = (() => {
                if (latestSermons && latestSermons.length >= 2) {
                  return latestSermons.slice(0, 4);
                }
                if (latestSermons && latestSermons.length === 1) {
                  return [
                    latestSermons[0],
                    {
                      id: 'sample-telugu-sermon',
                      title: 'TELUGU SERVICE',
                      titleTelugu: 'తెలుగు సేవ',
                      pastor: 'Dr.Blessy',
                      date: '2026-10-17',
                      duration: '52 min',
                      youtubeId: '',
                      isSample: true,
                      sampleType: 'telugu'
                    } as any
                  ];
                }
                return [
                  {
                    id: 'sample-english-sermon',
                    title: 'ENGLISH SERVICE',
                    titleTelugu: 'ఇంగ్లీష్ సేవ',
                    pastor: 'Dr.Blessy',
                    date: '2026-10-24',
                    duration: '45 min',
                    youtubeId: '',
                    isSample: true,
                    sampleType: 'english'
                  } as any,
                  {
                    id: 'sample-telugu-sermon',
                    title: 'TELUGU SERVICE',
                    titleTelugu: 'తెలుగు సేవ',
                    pastor: 'Dr.Blessy',
                    date: '2026-10-17',
                    duration: '52 min',
                    youtubeId: '',
                    isSample: true,
                    sampleType: 'telugu'
                  } as any
                ];
              })();

              return (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.latestSermonsScrollContent}
                >
                  {displayList.map((sermon, idx) => {
                    const isTelugu = sermon.sampleType === 'telugu' ||
                      sermon.title?.toLowerCase().includes('telugu') ||
                      sermon.titleTelugu?.includes('తెలుగు') ||
                      (idx % 2 === 1 && !sermon.title?.toLowerCase().includes('english'));

                    // Golden uppercase header lines (used only when no thumbnail image exists)
                    let headerL1 = 'ENGLISH';
                    let headerL2 = 'SERVICE';
                    if (isTelugu) {
                      headerL1 = 'TELUGU';
                      headerL2 = 'SERVICE';
                    } else if (sermon.title && !sermon.isSample) {
                      const words = sermon.title.trim().toUpperCase().split(/\s+/);
                      if (words.length >= 2) {
                        headerL1 = words[0];
                        headerL2 = words.slice(1, 3).join(' ');
                      } else {
                        headerL1 = words[0] || 'SUNDAY';
                        headerL2 = 'SERVICE';
                      }
                    }

                    const durationBadge = (sermon.duration && formatSermonDuration(sermon.duration)) || (isTelugu ? '52 min' : '45 min');
                    const pastorName = sermon.pastor || 'Dr.Blessy';
                    const titleEn = sermon.titleEn || sermon.title || (isTelugu ? 'TELUGU SERVICE' : 'ENGLISH SERVICE');
                    const titleTe = sermon.titleTelugu || (sermon.isSample ? (isTelugu ? 'తెలుగు సేవ' : 'ఇంగ్లీష్ సేవ') : null);
                    const dateStr = sermon.date ? formatDateDisplay(sermon.date) : (isTelugu ? '17-10-2026' : '24-10-2026');

                    const yId = extractYoutubeId(sermon.youtubeId || '');
                    // Using mqdefault.jpg because it is 16:9 widescreen and NEVER has black letterbox bars at top/bottom
                    const thumbUri = sermon.thumbnailUrl || sermon.imageUrl || (yId && yId.length === 11 ? `https://img.youtube.com/vi/${yId}/mqdefault.jpg` : null);

                    return (
                      <TouchableOpacity
                        key={sermon.id || `sermon-${idx}`}
                        style={[
                          styles.latestSermonCard,
                          {
                            width: sermonCardWidth,
                            backgroundColor: screenTheme.isDark ? '#18181B' : '#FFFFFF',
                            borderColor: (appearance === 'pure_white' || screenTheme.isDark) ? '#27272A' : '#E2E8F0',
                          }
                        ]}
                        onPress={() => {
                          if (sermon && !sermon.isSample && sermon.youtubeId) {
                            navigation.navigate('SermonVideo', { sermonData: sermon });
                          } else {
                            navigation.navigate('Sermons');
                          }
                        }}
                        activeOpacity={0.88}
                      >
                        {/* ── Top Half: Artwork / YouTube Thumbnail (Exact 16:9, No Gaps, Edge-to-Edge) ── */}
                        <View style={[styles.latestSermonThumbContainer, { height: thumbHeight }]}>
                          {thumbUri ? (
                            <Image
                              source={{ uri: thumbUri }}
                              style={StyleSheet.absoluteFillObject}
                              resizeMode="cover"
                            />
                          ) : (
                            <LinearGradient
                              colors={isTelugu ? ['#132B25', '#101B22'] : ['#291827', '#17121F']}
                              style={StyleSheet.absoluteFillObject}
                            >
                              {/* Abstract silhouette shapes */}
                              <View style={[styles.sermonSilhouetteCircleBig, { backgroundColor: isTelugu ? '#2D4C43' : '#573730' }]} />
                              <View style={[styles.sermonSilhouettePeach1, { backgroundColor: '#E5A682' }]} />
                              <View style={[styles.sermonSilhouettePeach2, { backgroundColor: '#F3C9AB' }]} />
                              <View style={[styles.sermonSilhouetteShoulderLeft, { backgroundColor: isTelugu ? '#D99B26' : '#21396C' }]} />
                              <View style={[styles.sermonSilhouetteShoulderRight, { backgroundColor: isTelugu ? '#6E4194' : '#A84A3B' }]} />

                              {/* Bold Golden Header Title shown ONLY when there is no thumbnail image */}
                              <View style={styles.latestSermonGoldenHeader}>
                                <Text style={styles.latestSermonGoldenText} numberOfLines={1}>{headerL1}</Text>
                                <Text style={styles.latestSermonGoldenText} numberOfLines={1}>{headerL2}</Text>
                              </View>
                            </LinearGradient>
                          )}


                        </View>

                        {/* ── Bottom Half: Details & Metadata ── */}
                        <View style={styles.latestSermonInfoContainer}>
                          <Text
                            style={[styles.latestSermonTitleEn, { color: screenTheme.isDark ? '#F8FAFC' : '#0F172A' }]}
                            numberOfLines={1}
                          >
                            {titleEn}
                          </Text>
                          {titleTe ? (
                            <Text
                              style={[styles.latestSermonTitleTe, { color: screenTheme.isDark ? '#CBD5E1' : '#1E293B' }]}
                              numberOfLines={1}
                            >
                              {titleTe}
                            </Text>
                          ) : null}

                          {/* Speaker Row */}
                          <View style={styles.latestSermonMetaRow}>
                            <User size={14} color="#2563EB" strokeWidth={2.4} />
                            <Text
                              style={[styles.latestSermonPastorText, { color: screenTheme.isDark ? '#F1F5F9' : '#0F172A' }]}
                              numberOfLines={1}
                            >
                              {pastorName}
                            </Text>
                          </View>

                          {/* Date Row */}
                          <View style={styles.latestSermonMetaRow}>
                            <Calendar size={14} color="#2563EB" strokeWidth={2.4} />
                            <Text
                              style={[styles.latestSermonDateText, { color: screenTheme.isDark ? '#94A3B8' : '#64748B' }]}
                              numberOfLines={1}
                            >
                              {dateStr}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              );
            })()}

            <View style={{ height: 112 }} />
          </View>
        </View>
      </Animated.ScrollView>

      {liveCelebrations.length > 0 && (
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.floatingBtnContainer,
            { transform: [{ translateX: pan.x }, { translateY: pan.y }] }
          ]}
        >
          <Animated.View style={{ transform: [{ scale: waveAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() =>
                navigation.navigate('LiveCelebrationsChat', {
                  celebrations: liveCelebrations,
                  churchId: activeChurch?.id,
                })
              }
              style={styles.floatingBtn}
            >
              <Animated.Text style={[styles.floatingEmoji, { opacity: emojiAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
                {getEmoji()}
              </Animated.Text>
              <View style={styles.floatingIndicator} />
              {unreadLiveMsgs > 0 && (
                <View style={{ position: 'absolute', top: -5, right: -5, backgroundColor: '#ef4444', borderRadius: 10, minWidth: 20, height: 20, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 2 }}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>{unreadLiveMsgs}</Text>
                </View>
              )}
            </TouchableOpacity>
          </Animated.View>
          <Text style={styles.floatingLabel}>{t('home.liveCelebrations')}</Text>
        </Animated.View>
      )}

      {/* Hidden capture view for saving daily verse card */}
      {captureVerseConfig && (
        <View style={{ position: 'absolute', top: -10000, left: -10000 }}>
          <ViewShot ref={captureVerseRef} options={{ format: 'png', quality: 1 }}>
            <View style={{ width, height: width * 1.5, backgroundColor: '#0a1945' }} collapsable={false}>
              <Image
                source={{ uri: getVerseBackgroundUrl(captureVerseConfig.verse, captureVerseConfig.period, captureVerseConfig.verse?.index ?? 0, currentTime) }}
                style={StyleSheet.absoluteFillObject}
                resizeMode="cover"
              />
              <LinearGradient
                colors={['rgba(0,0,0,0.3)', 'rgba(0,0,0,0.88)']}
                style={StyleSheet.absoluteFillObject}
              />
              {(() => {
                const capLoc = getLocalizedVerse(captureVerseConfig.verse, language);
                const capGreeting = getPeriodGreeting(captureVerseConfig.period, t);
                const Icon = captureVerseConfig.theme.Icon;
                return (
                  <View style={{ flex: 1, padding: 26, justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: captureVerseConfig.theme.color, justifyContent: 'center', alignItems: 'center' }}>
                        <Icon color="#fff" size={26} />
                      </View>
                      <View>
                        <Text style={{ fontSize: 20, fontWeight: '900', color: captureVerseConfig.theme.color, letterSpacing: 1.2 }}>
                          {capGreeting.toUpperCase()}
                        </Text>
                        <Text style={{ fontSize: 13, color: '#fff', opacity: 0.8, fontWeight: '600', marginTop: 2 }}>
                          {new Date().toLocaleDateString(language === 'en' ? 'en-US' : 'en-IN', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                        </Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', marginVertical: 20 }}>
                      <View style={{ width: 4, borderRadius: 2, backgroundColor: captureVerseConfig.theme.color, marginRight: 16 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#ffffff', fontSize: 20, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', fontWeight: '700', lineHeight: 30, marginBottom: capLoc.secondaryVerse && capLoc.secondaryVerse !== capLoc.primaryVerse ? 14 : 0 }}>
                          "{stripHtml(capLoc.primaryVerse)}"
                        </Text>
                        {capLoc.secondaryVerse && capLoc.secondaryVerse !== capLoc.primaryVerse ? (
                          <Text style={{ color: '#ffffff', fontSize: 18, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', fontWeight: '600', fontStyle: 'italic', lineHeight: 28, opacity: 0.95 }}>
                            "{stripHtml(capLoc.secondaryVerse)}"
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={{ alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)', paddingTop: 16 }}>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: captureVerseConfig.theme.color, letterSpacing: 0.5 }}>
                        {capLoc.secondaryReference && capLoc.secondaryReference !== capLoc.primaryReference
                          ? `${capLoc.primaryReference}   —   ${capLoc.secondaryReference}`
                          : capLoc.primaryReference}
                      </Text>
                      {activeChurch?.name ? (
                        <Text style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)', marginTop: 8, fontWeight: '700', letterSpacing: 0.5 }}>
                          {activeChurch.name}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                );
              })()}
            </View>
          </ViewShot>
        </View>
      )}

      {/* Hidden capture view for Today's Promise fallback card */}
      {promise && (
        <View style={{ position: 'absolute', top: -10000, left: -10000 }}>
          <ViewShot ref={capturePromiseRef} options={{ format: 'png', quality: 1 }}>
            <View style={{ width, minHeight: width * 1.35, backgroundColor: '#0a1945' }} collapsable={false}>
              <LinearGradient
                colors={['#17357a', '#0a1945']}
                style={StyleSheet.absoluteFillObject}
              />
              {/* Decorative circles */}
              <View style={{ position: 'absolute', top: -40, right: -40, width: 180, height: 180, borderRadius: 90, borderWidth: 1.5, borderColor: 'rgba(203, 213, 225, 0.15)' }} />
              <View style={{ position: 'absolute', top: -10, right: -10, width: 120, height: 120, borderRadius: 60, borderWidth: 1.5, borderColor: 'rgba(203, 213, 225, 0.1)' }} />
              <View style={{ position: 'absolute', bottom: -50, left: -20, width: 160, height: 160, borderRadius: 80, borderWidth: 1.5, borderColor: 'rgba(203, 213, 225, 0.1)' }} />

              <View style={{ flex: 1, padding: 26, justifyContent: 'space-between' }}>
                <View>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#fbbf24', letterSpacing: 1.5 }}>
                    {t('home.todaysPromise')}
                  </Text>
                  <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', fontWeight: '600', marginTop: 4 }}>
                    {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                  </Text>
                </View>

                <View style={{ marginVertical: 20 }}>
                  <Text style={{ color: '#ffffff', fontSize: 19, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', fontWeight: '600', fontStyle: 'italic', lineHeight: 28 }}>
                    "{stripHtml(promise.verse || '')}"
                  </Text>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#fbbf24', marginTop: 6, textAlign: 'right' }}>
                    — {promise.verseReferenceEn || promise.verseReference || 'Scripture'}
                  </Text>

                  {promise.verseTelugu ? (
                    <>
                      <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.15)', marginVertical: 14 }} />
                      <Text style={{ color: '#ffffff', fontSize: 18, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', fontWeight: '600', lineHeight: 28 }}>
                        "{stripHtml(promise.verseTelugu)}"
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: '#fbbf24', marginTop: 6, textAlign: 'right' }}>
                        — {promise.verseReferenceTe || 'వాగ్దానం'}
                      </Text>
                    </>
                  ) : null}
                </View>

                <View style={{ alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)', paddingTop: 16 }}>
                  {((isImpersonating && impersonatedBranchName) ? impersonatedBranchName : (activeChurch?.name || (member as any)?.churchName || (authMember as any)?.churchName)) ? (
                    <Text style={{ fontSize: 15, color: '#ffffff', fontWeight: '800', letterSpacing: 0.5 }}>
                      {(isImpersonating && impersonatedBranchName) ? impersonatedBranchName : (activeChurch?.name || (member as any)?.churchName || (authMember as any)?.churchName)} 🙏
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          </ViewShot>
        </View>
      )}

      {/* Saving / Sharing Card Overlay Spinner */}
      {(isSavingCard || isSharingCard) && (
        <View style={StyleSheet.absoluteFillObject}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', zIndex: 99999 }}>
            <ActivityIndicator size="large" color="#ffffff" />
            <Text style={{ color: '#ffffff', marginTop: 14, fontWeight: '700', fontSize: 15 }}>
              {isSharingCard ? 'Preparing card to share...' : 'Saving card to gallery...'}
            </Text>
          </View>
        </View>
      )}



    </View>
  );
}

function GridItem({
  icon,
  label,
  color,
  gradient,
  onPress,
  isDark,
}: {
  icon: any;
  label: string;
  color: string;
  gradient?: readonly [string, string];
  onPress: () => void;
  isDark: boolean;
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.91,
      useNativeDriver: true,
      speed: 35,
      bounciness: 6,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 25,
      bounciness: 8,
    }).start();
  };

  const gradColors: readonly [string, string] = gradient || [color, color];

  return (
    <Pressable
      style={styles.iconItem}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      <Animated.View
        style={[
          styles.iconCardFrame,
          {
            shadowColor: color,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <LinearGradient
          colors={gradColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.iconBox}
        >
          {/* Specular Glass Highlight Circles */}
          <View style={styles.iconShineTop} pointerEvents="none" />
          <View style={styles.iconShineBottom} pointerEvents="none" />
          <View style={styles.iconInnerRing} pointerEvents="none" />
          {icon}
        </LinearGradient>
      </Animated.View>
      <Text
        style={[styles.iconLbl, { color: isDark ? '#e2e8f0' : '#1E293B' }]}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1.15}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// Brown Treasure Pot with Brown Handles, Gold Color Lines:
// Coins fall one-by-one from the top and visibly fill the pot across the edge of the pot mouth!
// Once the pot mouth is filled, the remaining coins hit the edge, overflow, and fall onto the ground.
const GoldCoinFace = ({ size = 15 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 30 30">
    <Defs>
      <SvgRadialGradient id="brownPotCoinGrad" cx="35%" cy="30%" rx="80%" ry="80%" fx="35%" fy="30%">
        <Stop offset="0" stopColor="#FFF9C7" />
        <Stop offset="0.35" stopColor="#FFD700" />
        <Stop offset="0.75" stopColor="#F5B800" />
        <Stop offset="1" stopColor="#A86E06" />
      </SvgRadialGradient>
    </Defs>
    {/* 3D Dark Gold Base Rim */}
    <Circle cx={15} cy={16.5} r={13} fill="#6E4403" />
    {/* Shiny Gold Coin Face */}
    <Circle cx={15} cy={14} r={13} fill="url(#brownPotCoinGrad)" stroke="#7D4E03" strokeWidth={1.2} />
    {/* Inner Decorative Milled Ring */}
    <Circle cx={15} cy={14} r={9.5} fill="none" stroke="#9A690B" strokeWidth={1} strokeDasharray="2.5,2" opacity={0.8} />
    {/* Currency Symbol ₹ */}
    <SvgText x={15} y={18.5} fontSize={12} fontWeight="bold" fill="#6B4102" textAnchor="middle">₹</SvgText>
    {/* Specular Glint */}
    <Ellipse cx={10} cy={8.5} rx={4.5} ry={2.2} fill="#FFFFFF" opacity={0.7} />
  </Svg>
);

const GiveCoins = ({ scrollY, triggerY }: { scrollY?: Animated.Value; triggerY?: number }) => {
  const t = useRef(new Animated.Value(0)).current;
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);
  const isPlaying = useRef(false);

  useEffect(() => {
    const startLoop = () => {
      if (isPlaying.current) return;
      isPlaying.current = true;
      t.setValue(0);
      loopRef.current = Animated.loop(
        Animated.timing(t, {
          toValue: 1,
          duration: 10800,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      loopRef.current.start();
    };

    const stopLoop = () => {
      if (!isPlaying.current) return;
      isPlaying.current = false;
      loopRef.current?.stop();
      t.setValue(0);
    };

    if (!scrollY || triggerY === undefined || triggerY <= 0) {
      // Fallback: start loop if no scroll trigger provided
      startLoop();
      return () => stopLoop();
    }

    const windowHeight = Dimensions.get('window').height;
    // Account for header & scroll offsets so it triggers when user scrolls to Quick Access
    const absoluteY = triggerY + 140;

    // Start loop if already in view
    startLoop();

    const listenerId = scrollY.addListener(({ value }) => {
      // It becomes visible when Quick Access scrolls into view
      const isVisible = (value + windowHeight >= absoluteY + 50) && (value <= absoluteY + 750);
      if (isVisible) {
        startLoop();
      } else {
        stopLoop();
      }
    });

    return () => {
      if (scrollY && listenerId) {
        try {
          scrollY.removeListener(listenerId);
        } catch (_) { }
      }
      stopLoop();
    };
  }, [scrollY, triggerY]);

  const seg = (pts: [number, number][]) => {
    // Ensure inputRange is strictly monotonically non-decreasing (prevents Invariant Violation from float precision)
    const input: number[] = [];
    const output: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      let x = pts[i][0];
      const y = pts[i][1];
      if (input.length > 0 && x <= input[input.length - 1]) {
        x = input[input.length - 1] + 0.0001;
      }
      input.push(x);
      output.push(y);
    }
    return t.interpolate({
      inputRange: input,
      outputRange: output,
    });
  };

  // Stage 1: Initial 4 coins slowly fall straight into the pot mouth and go inside to fill the belly
  const fillingCoins = [
    { start: 0.02, landT: 0.10, startX: 50, landX: 47, landY: 23 },
    { start: 0.11, landT: 0.19, startX: 54, landX: 52, landY: 21 },
    { start: 0.20, landT: 0.28, startX: 48, landX: 46, landY: 22 },
    { start: 0.29, landT: 0.37, startX: 52, landX: 50, landY: 20 },
  ].map((c, i) => (
    <Animated.View
      key={'fc' + i}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 14,
        height: 14,
        zIndex: 10 + i,
        opacity: seg([
          [0, 0],
          [c.start, 0],
          [c.start + 0.01, 1],
          [c.landT - 0.015, 1],
          [c.landT + 0.005, 0],
          [1, 0],
        ]),
        transform: [
          {
            translateX: seg([
              [0, c.startX],
              [c.start, c.startX],
              [c.landT, c.landX],
              [1, c.landX],
            ]),
          },
          {
            translateY: seg([
              [0, -18],
              [c.start, -18],
              [c.start + 0.03, 6],
              [c.landT, c.landY],
              [1, c.landY],
            ]),
          },
          {
            scaleX: seg([
              [0, 1],
              [c.start, 1],
              [c.start + 0.02, 0.4],
              [c.landT, 1],
              [1, 1],
            ]),
          },
          {
            scaleY: seg([
              [0, 1],
              [c.landT - 0.02, 1],
              [c.landT, 0.6],
              [1, 0.6],
            ]),
          },
        ],
      }}
    >
      <GoldCoinFace size={14} />
    </Animated.View>
  ));

  // Summit Coin: Drops and settles with a realistic bounce on top of the crest heap!
  const summitCoin = (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 14,
        height: 14,
        zIndex: 22,
        opacity: seg([
          [0, 0],
          [0.60, 0],
          [0.61, 1],
          [0.94, 1],
          [0.98, 0],
          [1, 0],
        ]),
        transform: [
          { translateX: 47 },
          {
            translateY: seg([
              [0, -18],
              [0.60, -18],
              [0.63, 4],
              [0.65, 12],
              [0.66, 10.5],
              [0.67, 12],
              [1, 12],
            ]),
          },
          {
            scaleX: seg([
              [0, 1],
              [0.60, 1],
              [0.63, 0.35],
              [0.66, 1],
              [1, 1],
            ]),
          },
          {
            scaleY: seg([
              [0, 1],
              [0.65, 1],
              [0.66, 0.65],
              [1, 0.65],
            ]),
          },
        ],
      }}
    >
      <GoldCoinFace size={14} />
    </Animated.View>
  );

  // Stage 2: Once the pot mouth is overflowing, subsequent coins tumble over the mouth heap and brown handles onto the ground!
  const overflowingGroundCoins = [
    // Bounces left past left brown handle into left ground pile
    { start: 0.68, hitT: 0.73, landT: 0.79, startX: 52, bounceX: 22, groundX: 12, groundY: 60, rot: '-22deg' },
    // Bounces right past right brown handle into right ground pile
    { start: 0.74, hitT: 0.79, landT: 0.85, startX: 52, bounceX: 82, groundX: 88, groundY: 60, rot: '24deg' },
    // Tumbles down center-front into front ground pile
    { start: 0.80, hitT: 0.85, landT: 0.91, startX: 52, bounceX: 42, groundX: 38, groundY: 65, rot: '-14deg' },
    // Tumbles down front-right into front ground scatter
    { start: 0.86, hitT: 0.91, landT: 0.96, startX: 52, bounceX: 64, groundX: 62, groundY: 66, rot: '12deg' },
  ].map((c, i) => (
    <Animated.View
      key={'ogc' + i}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 14,
        height: 14,
        zIndex: 25 + i,
        opacity: seg([
          [0, 0],
          [c.start, 0],
          [c.start + 0.01, 1],
          [0.94, 1],
          [0.98, 0],
          [1, 0],
        ]),
        transform: [
          {
            translateX: seg([
              [0, c.startX],
              [c.start, c.startX],
              [c.hitT, c.bounceX],
              [c.landT, c.groundX],
              [1, c.groundX],
            ]),
          },
          {
            translateY: seg([
              [0, -18],
              [c.start, -18],
              [c.hitT, 16],
              [c.hitT + 0.02, 30],
              [c.landT - 0.01, c.groundY - 5],
              [c.landT, c.groundY],
            ]),
          },
          {
            scaleX: seg([
              [0, 1],
              [c.start, 1],
              [c.hitT, 0.4],
              [c.hitT + 0.02, 1],
              [c.landT, 0.9],
              [1, 0.9],
            ]),
          },
          {
            scaleY: seg([
              [0, 1],
              [c.landT - 0.01, 1],
              [c.landT, 0.55],
              [1, 0.55],
            ]),
          },
          {
            rotate: c.rot,
          },
        ],
      }}
    >
      <GoldCoinFace size={14} />
    </Animated.View>
  ));

  // Stage 3: REAL GOLD COINS BED ON THE GROUND!
  const groundCoinsList = [
    // Left Ground Pile (stacked coin edges & tilted coins)
    { x: 10, y: 62, size: 14, scaleY: 0.48, rot: '0deg', z: 1 },
    { x: 10, y: 60.5, size: 14, scaleY: 0.48, rot: '0deg', z: 2 },
    { x: 10, y: 59, size: 14, scaleY: 0.48, rot: '0deg', z: 3 },
    { x: 14, y: 56, size: 14, scaleY: 0.55, rot: '-20deg', z: 5 },
    { x: 2, y: 64, size: 13, scaleY: 0.48, rot: '10deg', z: 2 },
    { x: 2, y: 62.5, size: 13, scaleY: 0.48, rot: '10deg', z: 3 },
    { x: 6, y: 69, size: 13, scaleY: 0.45, rot: '15deg', z: 4 },
    { x: 18, y: 70, size: 13, scaleY: 0.45, rot: '-12deg', z: 4 },
    { x: 26, y: 71, size: 13, scaleY: 0.45, rot: '6deg', z: 4 },

    // Right Ground Pile (stacked coin edges & tilted coins)
    { x: 80, y: 62, size: 14, scaleY: 0.48, rot: '0deg', z: 1 },
    { x: 80, y: 60.5, size: 14, scaleY: 0.48, rot: '0deg', z: 2 },
    { x: 80, y: 59, size: 14, scaleY: 0.48, rot: '0deg', z: 3 },
    { x: 76, y: 56, size: 14, scaleY: 0.55, rot: '22deg', z: 5 },
    { x: 90, y: 64, size: 13, scaleY: 0.48, rot: '-8deg', z: 2 },
    { x: 90, y: 62.5, size: 13, scaleY: 0.48, rot: '-8deg', z: 3 },
    { x: 94, y: 69, size: 13, scaleY: 0.45, rot: '-16deg', z: 4 },
    { x: 84, y: 70, size: 13, scaleY: 0.45, rot: '10deg', z: 4 },
    { x: 72, y: 71, size: 13, scaleY: 0.45, rot: '-5deg', z: 4 },

    // Front Center Overlapping Coins (exact match to reference image: large prominent tilted coins!)
    { x: 38, y: 63, size: 16, scaleY: 0.65, rot: '-26deg', z: 8 },
    { x: 52, y: 63, size: 16, scaleY: 0.65, rot: '28deg', z: 9 },
    { x: 45, y: 68, size: 15, scaleY: 0.50, rot: '-4deg', z: 10 },
    { x: 32, y: 72, size: 12, scaleY: 0.45, rot: '12deg', z: 6 },
    { x: 62, y: 72, size: 12, scaleY: 0.45, rot: '-10deg', z: 6 },
  ];

  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: 2, bottom: 2, width: 108, height: 78 }}>
      {/* 1. Ground Shadow under pot and surrounding coins */}
      <Svg width={108} height={20} viewBox="0 0 108 20" style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <Ellipse cx={54} cy={12} rx={50} ry={6} fill="#000000" opacity={0.6} />
      </Svg>

      {/* 2. Pot Opening Cavity (Dark inside mouth behind coins) */}
      <Svg width={80} height={56} viewBox="0 0 80 56" style={{ position: 'absolute', left: 14, bottom: 6 }}>
        <Ellipse cx={40} cy={8} rx={16} ry={4} fill="#120A02" />
      </Svg>

      {/* 3. Coins falling straight into the pot to fill the belly */}
      {fillingCoins}

      {/* 4. BROWN TREASURE POT WITH BROWN HANDLES & GOLD COLOR LINES */}
      <Svg width={80} height={56} viewBox="0 0 80 56" style={{ position: 'absolute', left: 14, bottom: 6 }}>
        <Defs>
          <SvgLinearGradient id="treasurePotBodyGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#1C1107" />
            <Stop offset="0.35" stopColor="#5C3F14" />
            <Stop offset="0.6" stopColor="#3C270A" />
            <Stop offset="1" stopColor="#140B03" />
          </SvgLinearGradient>
          <SvgLinearGradient id="handleBrownGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#2E1706" />
            <Stop offset="0.5" stopColor="#5C3B14" />
            <Stop offset="1" stopColor="#261203" />
          </SvgLinearGradient>
          <SvgLinearGradient id="treasurePotGoldLinesGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#B07A10" />
            <Stop offset="0.45" stopColor="#FFE680" />
            <Stop offset="1" stopColor="#B07A10" />
          </SvgLinearGradient>
        </Defs>

        {/* Brown Side Handles on Bulbous Pot Belly */}
        <Circle cx={8} cy={28} r={4.5} fill="none" stroke="url(#handleBrownGrad)" strokeWidth={2.6} />
        <Circle cx={72} cy={28} r={4.5} fill="none" stroke="url(#handleBrownGrad)" strokeWidth={2.6} />

        {/* Pot Body Silhouette (Flared mouth, slender neck, bulbous round pot belly, flat base) */}
        <Path
          d="M25 8 C25 12 28 14 28 16 C28 18 12 24 12 34 C12 46 24 52 40 52 C56 52 68 46 68 34 C68 24 52 18 52 16 C52 14 55 12 55 8 Z"
          fill="url(#treasurePotBodyGrad)"
          stroke="#E0B040"
          strokeWidth={0.8}
        />

        {/* Gold Color Lines: Horizontal Bands Across the Bulbous Pot Belly */}
        <Path d="M14 26 C24 31 56 31 66 26" fill="none" stroke="url(#treasurePotGoldLinesGrad)" strokeWidth={2.2} />
        <Path d="M14 40 C24 45 56 45 66 40" fill="none" stroke="url(#treasurePotGoldLinesGrad)" strokeWidth={1.6} />

        {/* Gold Color Line Around the Slender Pot Neck */}
        <Path d="M28 16 C34 19 46 19 52 16" fill="none" stroke="url(#treasurePotGoldLinesGrad)" strokeWidth={1.8} />

        {/* Flared Gold Top Mouth Rim */}
        <Ellipse cx={40} cy={8} rx={16} ry={4} fill="none" stroke="url(#treasurePotGoldLinesGrad)" strokeWidth={2.6} />
        <Path d="M24 8 C24 13 56 13 56 8" fill="none" stroke="url(#treasurePotGoldLinesGrad)" strokeWidth={2.2} strokeLinecap="round" />

        {/* Pot Surface Highlights */}
        <Path d="M18 24 C15 30 16 38 20 44" fill="none" stroke="#FFFFFF" strokeWidth={1.8} strokeLinecap="round" opacity={0.42} />

        {/* Gold Pedestal Feet */}
        <Ellipse cx={28} cy={52} rx={6} ry={1.8} fill="#E0B040" />
        <Ellipse cx={52} cy={52} rx={6} ry={1.8} fill="#E0B040" />
      </Svg>

      {/* 5. OVERFLOWING COIN HEAP AT POT MOUTH (Blooms and rises from pot mouth naturally as coins fill it!) */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 108,
          height: 78,
          zIndex: 18,
          opacity: seg([
            [0, 0],
            [0.37, 0],
            [0.42, 0.25],
            [0.48, 0.55],
            [0.54, 0.80],
            [0.60, 1.0],
            [0.94, 1],
            [0.98, 0],
            [1, 0],
          ]),
          transform: [
            {
              scale: seg([
                [0, 0.25],
                [0.37, 0.25],
                [0.42, 0.45],
                [0.48, 0.70],
                [0.54, 0.88],
                [0.60, 1.0],
                [1, 1.0],
              ]),
            },
            {
              translateY: seg([
                [0, 10],
                [0.37, 10],
                [0.42, 7.5],
                [0.48, 4.5],
                [0.54, 2],
                [0.60, 0],
                [1, 0],
              ]),
            },
          ],
        }}
      >
        <Svg width={108} height={78} viewBox="0 0 108 78">
          <Defs>
            <SvgRadialGradient id="moundCoinGold" cx="35%" cy="30%" rx="80%" ry="80%">
              <Stop offset="0" stopColor="#FFFAD2" />
              <Stop offset="0.3" stopColor="#FFD700" />
              <Stop offset="0.75" stopColor="#E6A800" />
              <Stop offset="1" stopColor="#8C5803" />
            </SvgRadialGradient>
          </Defs>

          {/* Layer 1: Base coins nestled across the mouth rim opening */}
          <Ellipse cx={54} cy={24} rx={14} ry={3.8} fill="url(#moundCoinGold)" stroke="#6E3F02" strokeWidth={0.8} />

          {/* Layer 2: Tilted coins forming the middle mound */}
          <G transform="rotate(-20, 46, 20)">
            <Ellipse cx={46} cy={20} rx={6.2} ry={4.2} fill="url(#moundCoinGold)" stroke="#6E3F02" strokeWidth={0.8} />
            <Ellipse cx={46} cy={20} rx={4.5} ry={2.8} fill="none" stroke="#9A690B" strokeWidth={0.5} strokeDasharray="1.5,1.2" opacity={0.7} />
            <Ellipse cx={44} cy={18.5} rx={2} ry={1.2} fill="#FFFFFF" opacity={0.75} />
          </G>

          <G transform="rotate(22, 62, 20)">
            <Ellipse cx={62} cy={20} rx={6.2} ry={4.2} fill="url(#moundCoinGold)" stroke="#6E3F02" strokeWidth={0.8} />
            <Ellipse cx={62} cy={20} rx={4.5} ry={2.8} fill="none" stroke="#9A690B" strokeWidth={0.5} strokeDasharray="1.5,1.2" opacity={0.7} />
            <Ellipse cx={60} cy={18.5} rx={2} ry={1.2} fill="#FFFFFF" opacity={0.75} />
          </G>

          <G transform="rotate(32, 49, 17)">
            <Ellipse cx={49} cy={17} rx={5.8} ry={3.8} fill="url(#moundCoinGold)" stroke="#6E3F02" strokeWidth={0.8} />
            <Ellipse cx={47.5} cy={15.5} rx={2} ry={1.2} fill="#FFFFFF" opacity={0.75} />
          </G>

          <G transform="rotate(-16, 59, 17)">
            <Ellipse cx={59} cy={17} rx={5.8} ry={3.8} fill="url(#moundCoinGold)" stroke="#6E3F02" strokeWidth={0.8} />
            <Ellipse cx={57.5} cy={15.5} rx={2} ry={1.2} fill="#FFFFFF" opacity={0.75} />
          </G>

          {/* Layer 3: Top crest/summit coins crowning the mound */}
          <G transform="rotate(6, 54, 15)">
            <Ellipse cx={54} cy={15} rx={6.2} ry={4.0} fill="url(#moundCoinGold)" stroke="#6E3F02" strokeWidth={0.8} />
            <Ellipse cx={54} cy={15} rx={4.4} ry={2.6} fill="none" stroke="#9A690B" strokeWidth={0.5} strokeDasharray="1.5,1.2" opacity={0.7} />
            <Ellipse cx={52} cy={13.5} rx={2.2} ry={1.2} fill="#FFFFFF" opacity={0.8} />
          </G>

          {/* Front lip overlapping coins (flowing over the front rim lip) */}
          <G transform="rotate(-8, 54, 23.5)">
            <Ellipse cx={54} cy={23.5} rx={6.8} ry={4.2} fill="url(#moundCoinGold)" stroke="#6E3F02" strokeWidth={0.8} />
            <Ellipse cx={54} cy={23.5} rx={4.8} ry={2.8} fill="none" stroke="#9A690B" strokeWidth={0.5} strokeDasharray="1.5,1.2" opacity={0.7} />
            <Ellipse cx={52} cy={22} rx={2.2} ry={1.2} fill="#FFFFFF" opacity={0.8} />
          </G>
        </Svg>
      </Animated.View>

      {/* 6. Summit Coin (Perched at top of heap, just like the reference image!) */}
      {summitCoin}

      {/* 7. REAL GOLD COINS BED ON GROUND (Visible when overflow begins, matching reference image!) */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 108,
          height: 78,
          zIndex: 20,
          opacity: seg([
            [0, 0],
            [0.72, 0],
            [0.78, 0.45],
            [0.84, 0.75],
            [0.90, 0.95],
            [0.94, 1],
            [0.98, 0],
            [1, 0],
          ]),
          transform: [
            {
              scale: seg([
                [0, 0.75],
                [0.72, 0.75],
                [0.78, 0.88],
                [0.86, 0.96],
                [0.92, 1.0],
                [1, 1.0],
              ]),
            },
          ],
        }}
      >
        {groundCoinsList.map((gc, idx) => (
          <View
            key={'gr-coin-' + idx}
            style={{
              position: 'absolute',
              left: gc.x,
              top: gc.y,
              zIndex: gc.z,
              transform: [{ scaleY: gc.scaleY }, { rotate: gc.rot }],
            }}
          >
            <GoldCoinFace size={gc.size} />
          </View>
        ))}
      </Animated.View>

      {/* 8. Dynamic overflowing coins splashing into ground piles */}
      {overflowingGroundCoins}
    </View>
  );
};

/* ───────────── church gallery animated 2-column marquee ───────────── */
const GALLERY_COL1_ICONS = [
  require('../../assets/gallery_3d_stage.png'),
  require('../../assets/gallery_3d_lantern.png'),
  require('../../assets/gallery_3d_fireworks.png'),
  require('../../assets/gallery_3d_cake.png'),
  require('../../assets/gallery_3d_church.png'),
];

const GALLERY_COL2_ICONS = [
  require('../../assets/gallery_3d_xmas_tree.png'),
  require('../../assets/gallery_3d_wedding_arch.png'),
  require('../../assets/gallery_3d_wedding_rings.png'),
  require('../../assets/gallery_3d_santa.png'),
  require('../../assets/gallery_3d_family.png'),
];

const GalleryMarqueeColumns = React.memo(({ gradient }: { gradient: readonly string[] }) => {
  const animUp = useRef(new Animated.Value(0)).current;
  const animDown = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loopUp = Animated.loop(
      Animated.timing(animUp, {
        toValue: 1,
        duration: 9000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const loopDown = Animated.loop(
      Animated.timing(animDown, {
        toValue: 1,
        duration: 10500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loopUp.start();
    loopDown.start();
    return () => {
      loopUp.stop();
      loopDown.stop();
    };
  }, [animUp, animDown]);

  const translateYUp = animUp.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -220],
  });

  const translateYDown = animDown.interpolate({
    inputRange: [0, 1],
    outputRange: [-220, 0],
  });

  return (
    <View style={styles.galleryMarqueeContainer} pointerEvents="none">
      {/* Column 1 (Scrolls Upwards - 5 Custom 3D Icons) */}
      <View style={styles.galleryMarqueeCol}>
        <Animated.View style={{ transform: [{ translateY: translateYUp }] }}>
          {[...GALLERY_COL1_ICONS, ...GALLERY_COL1_ICONS].map((src, idx) => (
            <View key={`g-up-${idx}`} style={styles.galleryThumbWrap}>
              <Image source={src} style={styles.galleryThumbImg} resizeMode="contain" />
            </View>
          ))}
        </Animated.View>
      </View>

      {/* Column 2 (Scrolls Downwards - 5 Custom 3D Icons) */}
      <View style={styles.galleryMarqueeCol}>
        <Animated.View style={{ transform: [{ translateY: translateYDown }] }}>
          {[...GALLERY_COL2_ICONS, ...GALLERY_COL2_ICONS].map((src, idx) => (
            <View key={`g-down-${idx}`} style={styles.galleryThumbWrap}>
              <Image source={src} style={styles.galleryThumbImg} resizeMode="contain" />
            </View>
          ))}
        </Animated.View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({

  floatingBtnContainer: {
    position: 'absolute',
    top: '45%', // middle of the right side
    right: 20,
    alignItems: 'center',
    zIndex: 999,
    elevation: 1000,
  },
  floatingBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(251, 191, 36, 0.5)', // Gold border
    shadowColor: '#fbbf24',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  floatingEmoji: {
    fontSize: 32,
  },
  floatingIndicator: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: '#0f172a',
  },
  floatingLabel: {
    color: '#d4af37',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    backgroundColor: '#1a2d5a',
    paddingHorizontal: 4,
    borderRadius: 4,
    overflow: 'hidden'
  },
  mainContainer: { flex: 1, backgroundColor: '#FAF7F2' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1a2d5a' },
  screenLoadingText: { color: '#FCD34D', marginTop: 15, fontSize: 14, fontWeight: '700' },

  scroll: { flex: 1 },
  contentPad: { paddingBottom: 160 },

  // ── Top Two Sections (Church Header Row + Light-Blue Greeting Card) ──
  topBgCurveBlue: {
    position: 'absolute',
    top: -45,
    right: 10,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(186, 230, 253, 0.5)',
  },
  topBgCurvePeach: {
    position: 'absolute',
    top: -15,
    right: -55,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(254, 215, 170, 0.48)',
  },
  rhemaTopIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    paddingHorizontal: 2,
    marginBottom: 12,
  },
  rhemaLogoCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    backgroundColor: '#0E48A8',
    shadowColor: '#082B7A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  rhemaLogoImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  rhemaLogoGradient: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rhemaLogoInitials: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    letterSpacing: 0.5,
  },
  rhemaCardTitle: {
    color: '#0B1938',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  rhemaCardSubtitle: {
    color: '#5A708E',
    fontSize: 13,
    fontWeight: '500',
    marginTop: 1,
  },
  rhemaBellButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0B1938',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  rhemaBellDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F95738',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  rhemaGreetingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 18,
    overflow: 'hidden',
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  greetingShapeMidCyan: {
    position: 'absolute',
    top: -40,
    right: 25,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(147, 197, 253, 0.45)',
  },
  greetingShapeRightSoftBlue: {
    position: 'absolute',
    top: -20,
    right: -45,
    width: 175,
    height: 175,
    borderRadius: 87.5,
    backgroundColor: 'rgba(186, 230, 253, 0.55)',
  },
  greetingShapeBottomBlueArc: {
    position: 'absolute',
    bottom: -95,
    right: 30,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(96, 165, 250, 0.42)',
  },
  greetingShapeBottomLeftPeach: {
    position: 'absolute',
    bottom: -65,
    left: -25,
    width: 170,
    height: 140,
    borderRadius: 80,
    backgroundColor: 'rgba(253, 186, 116, 0.35)',
  },
  rhemaGreetingLeft: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
    justifyContent: 'center',
    zIndex: 2,
  },
  rhemaGreetingRegular: {
    color: '#1E3A5F',
    fontSize: 19,
    fontWeight: '400',
    marginBottom: 3,
  },
  rhemaMemberName: {
    color: '#0B1938',
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 12,
    letterSpacing: 0.1,
  },
  rhemaBlessedPill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(186, 230, 253, 0.85)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 5,
  },
  rhemaBlessedStar: {
    color: '#0055D4',
    fontSize: 12,
    fontWeight: '800',
  },
  rhemaBlessedText: {
    color: '#0055D4',
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  rhemaWhiteDateCard: {
    width: 74,
    flexShrink: 0,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    shadowColor: '#0B1938',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
    zIndex: 2,
  },
  rhemaWhiteDateHeader: {
    width: '100%',
    backgroundColor: '#FFE4C4',
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rhemaWhiteDateBody: {
    width: '100%',
    paddingTop: 4,
    paddingBottom: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rhemaDateMonth: {
    color: '#EA580C',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  rhemaDateNumber: {
    color: '#0B1938',
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 31,
  },
  rhemaDateWeekday: {
    color: '#1E295B',
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },

  appHeader: {
    paddingTop: Platform.OS === 'ios' ? 60 : 45,
    paddingHorizontal: 20,
    paddingBottom: 30,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  particleLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  particle: {
    position: 'absolute',
    backgroundColor: '#FCD34D',
    borderRadius: 5,
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5, justifyContent: 'space-between', zIndex: 2 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, paddingRight: 10 },
  logoCircle: { width: 44, height: 44, backgroundColor: 'transparent', borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  logoImg: { width: 44, height: 44, borderRadius: 22 },
  titleCol: { marginLeft: 10, flex: 1, minWidth: 0 },
  hdTitle: { color: '#F3EAD9', fontSize: 18, fontWeight: '800', letterSpacing: 0.2 },
  hdSub: { color: '#aac4e8', fontSize: 10, marginTop: 1, fontWeight: '500' },

  headerRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, zIndex: 2, flexShrink: 0 },
  actionIconButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.08)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  notifBadge: { position: 'absolute', top: 8, right: 10, width: 6, height: 6, backgroundColor: '#ef4444', borderRadius: 3 },
  avatarWrapper: { width: 40, height: 40, borderRadius: 20, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4 },
  avatarImg: { width: 40, height: 40, borderRadius: 20 },
  avatarPlaceholder: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f59e0b', justifyContent: 'center', alignItems: 'center' },
  avatarLetter: { color: '#fff', fontWeight: '800', fontSize: 18 },

  goldDivider: { height: 1, marginVertical: 18, width: '100%', opacity: 0.7, zIndex: 2 },

  greetingSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', zIndex: 2 },
  greetingLeft: { flex: 1 },
  greetingText: { color: '#FCD34D', fontSize: 16, fontWeight: '400', fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', fontStyle: 'italic', marginBottom: 2, letterSpacing: 0.5, textShadowColor: 'rgba(252, 211, 77, 0.4)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 },
  userNameCream: { color: '#F3EAD9', fontSize: 16, fontWeight: '900', fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', letterSpacing: 0.5 },

  greetingRight: { alignItems: 'center', justifyContent: 'center', marginLeft: 15 },
  calendarBadgeWrap: { width: 66, height: 66, justifyContent: 'center', alignItems: 'center' },
  calendarTextOverlay: { position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingTop: 2 },
  calMonth: { color: '#F3EAD9', fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  calDay: { color: '#fff', fontSize: 26, fontWeight: '900', marginTop: -4 },
  calWeekday: { color: '#aac4e8', fontSize: 13, fontWeight: '600', marginTop: 8 },

  promiseHero: {
    marginHorizontal: 0,
    marginTop: 20,
    backgroundColor: 'transparent',
  },
  phSlide: {
    width: width,
    paddingHorizontal: 16,
  },
  phInner: {
    borderRadius: 24,
    padding: 24,
  },
  phThumbnailSlide: {
    backgroundColor: 'transparent',
    justifyContent: 'center',
  },
  phThumbnailImg: {
    width: '100%',
    borderRadius: 20,
  },
  // Dot indicators
  dotRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: 'transparent',
    gap: 8,
  },
  dotHit: { padding: 4 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  dotActive: {
    width: 22,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E8C46E',
  },

  // ── Clean "Our Service Timings" Carousel Slide Styles (No Yellow, Matches Image) ──
  serviceSlideCleanInner: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    justifyContent: 'flex-start',
    borderRadius: 20,
    overflow: 'hidden',
  },
  serviceSlideCleanTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  serviceSlideCleanBar: {
    width: 30,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#93C5FD',
    alignSelf: 'center',
    marginTop: 5,
    marginBottom: 14,
  },
  serviceSlideCleanScroll: {
    flex: 1,
  },
  serviceSlideCleanRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 12,
  },
  serviceSlideCleanLeft: {
    flex: 1,
    paddingRight: 8,
  },
  serviceSlideCleanName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
    lineHeight: 18,
  },
  serviceSlideCleanNote: {
    fontSize: 10.5,
    fontWeight: '400',
    color: '#93C5FD',
    marginTop: 2,
    lineHeight: 14,
  },
  serviceSlideCleanTime: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E2E8F0',
    textAlign: 'right',
    letterSpacing: 0.2,
    paddingTop: 1,
  },
  phLabel: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 16,
    textAlign: 'center',
  },
  phEn: { color: '#fff', fontSize: 15, fontWeight: '600', fontStyle: 'italic', lineHeight: 24, marginBottom: 4 },
  phRefEn: { color: '#FCD34D', fontSize: 12, fontWeight: '700', marginBottom: 15, textAlign: 'right' },
  phDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginBottom: 15 },
  phTe: { color: '#fff', fontSize: 16, fontStyle: 'italic', lineHeight: 26, marginBottom: 4 },
  phRefTe: { color: '#FCD34D', fontSize: 13, fontWeight: '700', marginBottom: 20, textAlign: 'right' },
  phActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  phShareBtn: { flex: 1, backgroundColor: '#E4EEEA', borderRadius: 14, paddingVertical: 12, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8 },
  phWatchBtn: { flex: 1, backgroundColor: '#E4EEEA', borderRadius: 14, paddingVertical: 12, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8 },
  phBtnTxt: { color: '#355B56', fontSize: 13, fontWeight: '700' },

  // Clean White Daily Verse Card Styles (Matching reference image)
  vdSlide: {
    width: width,
    paddingHorizontal: 16,
    backgroundColor: 'transparent',
  },
  vdCleanWhiteCard: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#527C78',
    padding: 18,
    minHeight: 285,
    justifyContent: 'space-between',
  },
  vdWatermarkCircle: {
    position: 'absolute',
    bottom: 35,
    right: -25,
    width: 125,
    height: 125,
    borderRadius: 62.5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  vdWatermarkBook: {
    position: 'absolute',
    bottom: 64,
    right: 14,
  },
  vdCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  vdIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E4EEEA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  vdTitleWrapper: {
    flex: 1,
  },
  vdPeriodTitleText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  vdPeriodSubtitleText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 13,
    fontWeight: '500',
    marginTop: 1,
  },
  vdMenuDotsBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  vdMenuDotsTxt: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 24,
  },
  vdVerseBlock: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  vdVerticalLine: {
    width: 3.5,
    borderRadius: 2,
    backgroundColor: '#93C5FD',
    marginRight: 14,
  },
  vdVerseTextContainer: {
    flex: 1,
    position: 'relative',
    paddingVertical: 2,
    paddingRight: 8,
  },
  vdTopRightQuote: {
    fontSize: 48,
    position: 'absolute',
    top: -12,
    right: 0,
    fontWeight: '900',
    color: 'rgba(255, 255, 255, 0.22)',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  vdVerseTe: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    lineHeight: 24,
    marginBottom: 8,
    paddingRight: 20,
  },
  vdVerseEn: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 14,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontWeight: '400',
    fontStyle: 'italic',
    lineHeight: 21,
    marginBottom: 10,
  },
  vdReferenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 2,
    gap: 8,
  },
  vdRefPrimary: {
    color: '#FCD34D',
    fontSize: 13.5,
    fontWeight: '700',
  },
  vdRefDivider: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 13.5,
    fontWeight: '600',
  },
  vdRefSecondary: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 13.5,
    fontWeight: '600',
  },
  vdActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  vdShareBtn: {
    flex: 1,
    backgroundColor: '#E4EEEA',
    borderRadius: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  vdSaveBtn: {
    flex: 1,
    backgroundColor: '#E4EEEA',
    borderRadius: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  vdShareBtnTxt: {
    color: '#355B56',
    fontSize: 14,
    fontWeight: '700',
  },
  vdSaveBtnTxt: {
    color: '#355B56',
    fontSize: 14,
    fontWeight: '700',
  },

  marqueeWrapper: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0f1e3d',
    borderWidth: 1,
    borderColor: 'rgba(252,211,77,0.2)',
  },
  marqueeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 5,
    backgroundColor: '#1a2d5a',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(252,211,77,0.25)',
    gap: 8,
  },
  marqueeTitleEmoji: { fontSize: 16 },
  marqueeTitleText: {
    color: '#FCD34D',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    flex: 1,
  },
  marqueeTicker: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    overflow: 'hidden',
  },
  marqueeTickerBadge: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginHorizontal: 10,
    borderRadius: 5,
  },
  marqueeTickerBadgeTxt: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  marqueeContent: { flex: 1, overflow: 'hidden' },
  marqueeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  marqueeEventDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FCD34D',
    marginRight: 8,
  },
  marqueeItemTitle: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  marqueeItemTitleTe: {
    color: '#FCD34D',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 2,
  },
  marqueeTimePill: {
    backgroundColor: 'rgba(252,211,77,0.15)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 10,
    borderWidth: 1,
    borderColor: 'rgba(252,211,77,0.4)',
  },
  marqueeItemTime: { color: '#FCD34D', fontSize: 12, fontWeight: '800' },
  marqueeItemLoc: {
    color: '#94a3b8',
    fontSize: 11.5,
    fontWeight: '500',
    marginLeft: 8,
  },
  marqueeSeparator: { color: 'rgba(252,211,77,0.35)', fontSize: 12, marginHorizontal: 4 },
  marqueeLangDivider: { color: 'rgba(255,255,255,0.25)', fontSize: 14, fontWeight: '300', marginHorizontal: 6 },
  marqueeEventDotTe: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FCD34D',
    marginRight: 8,
  },
  marqueeTimePillTe: {
    backgroundColor: 'rgba(252,211,77,0.15)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 10,
    borderWidth: 1,
    borderColor: 'rgba(252,211,77,0.4)',
  },
  marqueeItemTimeTe: { color: '#FCD34D', fontSize: 12, fontWeight: '800' },
  marqueeItemLocTe: { color: '#94a3b8', fontSize: 11.5, fontWeight: '500', marginLeft: 8 },

  // Section header (external to card)
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 16, marginTop: 12, marginBottom: 8 },
  sectionHeaderTxt: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  sectionSeeAll: { fontSize: 12, fontWeight: '700', color: '#E8C46E' },

  // Event Banner (clean card, no header band)
  eventBanner: { marginHorizontal: 16, marginBottom: 4, backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, borderWidth: 1, borderColor: '#f1f5f9' },
  ebHd: { backgroundColor: '#1a2d5a', paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ebHdLbl: { fontSize: 12, color: '#fff', fontWeight: '700' },
  ebSeeAll: { fontSize: 11, color: '#aac4e8', fontWeight: '600' },
  ebList: { padding: 0 },
  ebItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 12
  },
  ebThumbnailContainer: {
    width: 114,
    height: 64,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  ebThumbnail: {
    width: '100%',
    height: '100%',
  },
  ebInfo: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 4,
  },
  ebTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: 0.1,
    marginBottom: 4,
    lineHeight: 18,
  },
  ebDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3
  },
  ebDetailText: {
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1
  },
  ebArrowContainer: {
    paddingLeft: 4,
    opacity: 0.7,
  },
  ebDivider: {
    height: 1,
    marginHorizontal: 14
  },

  emptyEvents: { padding: 30, alignItems: 'center', justifyContent: 'center' },
  emptyEventsTxt: { color: '#1a2d5a', fontSize: 13, fontWeight: '700', marginTop: 12 },
  emptyEventsSub: { color: '#94a3b8', fontSize: 11, marginTop: 4 },

  // ── Phase 8: Member Service Duty Alert Banner Styles ──
  memberDutyBanner: {
    marginHorizontal: 12,
    marginTop: 10,
    marginBottom: 6,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
  },
  memberDutyBannerPending: {
    backgroundColor: '#D97706',
  },
  memberDutyBannerConfirmed: {
    backgroundColor: '#1E3A8A',
  },
  memberDutyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberDutyTag: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  memberDutyDate: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 10.5,
    fontWeight: '700',
  },
  memberDutyTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 1,
  },
  memberDutySub: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 11.5,
    marginTop: 2,
  },

  // ── Editorial Bento-Grid Quick Access Styles ──
  bentoSectionWrapper: {
    paddingHorizontal: 12,
    marginTop: 14,
    marginBottom: 16,
  },
  bentoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 3,
  },
  bentoHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0,
  },
  bentoHeaderSubtitle: {
    fontSize: 12.5,
    color: '#C9D9D3',
    fontWeight: '500',
  },
  bentoRow1: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'stretch',
  },
  bentoSermonsTouch: {
    flex: 0.94,
    borderRadius: 24,
    elevation: 4,
    shadowColor: '#092B26',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
  },
  bentoSermonsCard: {
    flex: 1,
    minHeight: 173,
    borderRadius: 24,
    padding: 12,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  bentoDarkInnerRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(248, 217, 139, 0.22)',
  },
  bentoGoldInnerRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 252, 240, 0.6)',
  },
  bento3DIconDark: {
    width: 42,
    height: 42,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopWidth: 1.2,
    borderTopColor: 'rgba(247, 220, 148, 0.45)',
    borderBottomWidth: 1.2,
    borderBottomColor: 'rgba(0, 0, 0, 0.55)',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(247, 220, 148, 0.2)',
    borderRightWidth: 1,
    borderRightColor: 'rgba(0, 0, 0, 0.35)',
    elevation: 4,
    shadowColor: '#200D02',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    overflow: 'hidden',
  },
  bento3DIconGold: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopWidth: 1.2,
    borderTopColor: 'rgba(255, 255, 255, 0.85)',
    borderBottomWidth: 1.2,
    borderBottomColor: 'rgba(163, 107, 26, 0.55)',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 255, 255, 0.45)',
    borderRightWidth: 1,
    borderRightColor: 'rgba(163, 107, 26, 0.35)',
    elevation: 4,
    shadowColor: '#3A1A06',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    overflow: 'hidden',
  },
  // Claymorphic & Glassmorphic Quick Access Card Styles
  clayIconBoxLg: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0, 0, 0, 0.24)',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    overflow: 'hidden',
  },
  clayIconBoxMd: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0, 0, 0, 0.24)',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3.5 },
    shadowOpacity: 0.28,
    shadowRadius: 4.5,
    overflow: 'hidden',
  },
  clayIconBoxSm: {
    width: 27,
    height: 27,
    borderRadius: 8.5,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0, 0, 0, 0.24)',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.26,
    shadowRadius: 3.5,
    overflow: 'hidden',
  },
  clayIconBoxRow4: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0, 0, 0, 0.24)',
    elevation: 4.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.27,
    shadowRadius: 4,
    overflow: 'hidden',
  },
  clayIconShine: {
    position: 'absolute',
    top: 3,
    left: 4,
    width: '46%',
    height: '30%',
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: 20,
    transform: [{ rotate: '-18deg' }],
  },
  clayArrowCircleLg: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
  },
  clayArrowCircleMd: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.1,
    shadowRadius: 2.5,
  },
  clayArrowCircleSm: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  clayArrowCircleXs: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  claySermonsTouch: {
    flex: 0.94,
    borderRadius: 24,
    elevation: 4,
    shadowColor: '#092B26',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
  },
  claySermonsCard: {
    flex: 1,
    minHeight: 144,
    borderRadius: 22,
    backgroundColor: '#0D3D34',
    padding: 10,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#527C78',
  },
  claySermonsBottom: {
    marginTop: 4,
  },
  claySermonsTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#FFFDF9',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    marginBottom: 2,
  },
  claySermonsSub: {
    fontSize: 10,
    lineHeight: 13.5,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
    marginBottom: 4,
  },
  claySermonsFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  claySermonsDashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
  },
  claySermonsDashActive: {
    width: 18,
    height: 2.5,
    borderRadius: 1.5,
    backgroundColor: '#FFFDF9',
  },
  claySermonsDashInactive: {
    width: 9,
    height: 2.5,
    borderRadius: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  bentoRow1RightCol: {
    flex: 1.06,
    justifyContent: 'space-between',
    gap: 8,
  },
  clayDailyVerseTouch: {
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#881337',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  clayDailyVerseCard: {
    minHeight: 70,
    borderRadius: 20,
    backgroundColor: 'transparent',
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#F43F5E',
  },
  clayEventsTouch: {
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#1F1710',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  clayEventsCard: {
    minHeight: 70,
    borderRadius: 20,
    backgroundColor: 'transparent',
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#7F6754',
  },
  clayCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  clayCardSub: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 1,
  },
  clayGiveTouch: {
    marginTop: 9,
    borderRadius: 22,
    elevation: 3,
    shadowColor: '#4A1D16',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 7,
  },
  clayGiveCard: {
    minHeight: 82,
    borderRadius: 22,
    backgroundColor: '#F6DFD3',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: '#B8902C',
  },
  clayGiveIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 245, 200, 0.85)',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(90, 60, 5, 0.55)',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
    overflow: 'hidden',
  },
  clayGiveDivider: {
    width: 1,
    height: 26,
    backgroundColor: 'rgba(70, 35, 10, 0.16)',
    marginHorizontal: 8,
  },
  clayGiveActionPill: {
    borderWidth: 1.3,
    borderColor: '#E8C25A',
    paddingHorizontal: 16,
    paddingVertical: 7.5,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
  },
  clayGiveActionTxt: {
    color: '#F6D56E',
    fontSize: 13,
    fontWeight: '700',
  },
  bentoRow3: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 9,
    alignItems: 'stretch',
  },
  clayAttendanceTouch: {
    flex: 1,
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#1A1D1D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  clayAttendanceCard: {
    minHeight: 70,
    borderRadius: 20,
    backgroundColor: '#343A3A',
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#4F5959',
  },
  clayYoutubeTouch: {
    flex: 1,
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#420F12',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  clayYoutubeCard: {
    minHeight: 70,
    borderRadius: 20,
    backgroundColor: '#101817',
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#243835',
  },
  bentoLiveBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  bentoLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EF4444',
  },
  bentoLiveTag: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFDF9',
    letterSpacing: 0.8,
  },
  claySongsTouch: {
    flex: 1,
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#0E1E45',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  claySongsCard: {
    minHeight: 70,
    borderRadius: 20,
    backgroundColor: 'transparent',
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#3B82F6',
  },
  bentoRow4: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 9,
  },
  clayQuarterTouch: {
    flex: 1,
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#1B1226',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  clayQuarterCard: {
    minHeight: 70,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
  },
  clayAccentBar: {
    width: 20,
    height: 2.5,
    borderRadius: 1.25,
    marginTop: 3,
  },
  clayQuarterBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bentoBottomPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 9,
  },
  bentoRow5: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 9,
    alignItems: 'stretch',
  },
  bentoRow5LeftCol: {
    flex: 1.06,
    justifyContent: 'space-between',
    gap: 7,
  },
  clayGalleryTouch: {
    marginTop: 9,
    borderRadius: 22,
    elevation: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 7,
  },
  clayGalleryCard: {
    minHeight: 82,
    borderRadius: 22,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.2,
  },
  galleryMarqueeContainer: {
    width: 84,
    height: 74,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
    marginRight: 2,
  },
  galleryMarqueeCol: {
    width: 38,
    height: 74,
    overflow: 'hidden',
  },
  galleryThumbWrap: {
    width: 38,
    height: 38,
    marginBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryThumbImg: {
    width: 36,
    height: 36,
  },
  bentoRow6: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 9,
    alignItems: 'stretch',
  },
  bentoRow6LeftCol: {
    flex: 1.06,
    justifyContent: 'space-between',
    gap: 8,
  },
  clayMeetingsTouch: {
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#074269',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  clayMeetingsCard: {
    minHeight: 70,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
  },
  clayMembersTouch: {
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#8F3805',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  clayMembersCard: {
    minHeight: 70,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
  },
  claySideTouch: {
    flex: 1,
    borderRadius: 18,
    elevation: 3,
    shadowColor: '#1F1710',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  claySideCard: {
    flex: 1,
    minHeight: 48,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
  },
  claySideIconWrap: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  claySideContent: {
    flex: 1,
    justifyContent: 'center',
  },
  clayYoutubeBigTouch: {
    flex: 0.94,
    borderRadius: 22,
    elevation: 4,
    shadowColor: '#380B0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  clayYoutubeBigCard: {
    flex: 1,
    minHeight: 148,
    borderRadius: 22,
    padding: 12,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1.5,
  },
  clayBottomTouch: {
    flex: 1,
    borderRadius: 18,
  },
  clayBottomPill: {
    minHeight: 62,
    borderRadius: 18,
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    elevation: 2.5,
    shadowColor: '#2A1A0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    borderWidth: 1,
  },
  bentoShowMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderRadius: 22,
    borderWidth: 1,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  bentoShowMoreTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  quickAccessHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 18,
    marginTop: 18,
    marginBottom: 16,
    gap: 12,
  },
  quickAccessTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickAccessAccentBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#355B56',
  },
  quickAccessHeaderLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(53, 91, 86, 0.14)',
  },
  secLbl: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0B1938',
    letterSpacing: 0.4,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    justifyContent: 'space-between',
  },
  iconItem: {
    width: '24%',
    alignItems: 'center',
    marginBottom: 18,
  },
  iconCardFrame: {
    padding: 3.5,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
    elevation: 6,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
  },
  iconBox: {
    width: 58,
    height: 58,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  iconShineTop: {
    position: 'absolute',
    top: -16,
    right: -16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  iconShineBottom: {
    position: 'absolute',
    bottom: -14,
    left: -14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  iconInnerRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  iconLbl: {
    fontSize: 11.5,
    color: '#1E293B',
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.1,
    lineHeight: 15,
    paddingHorizontal: 2,
  },
  quickActionPillWrapper: {
    flex: 1,
    borderRadius: 22,
    padding: 2.5,
    backgroundColor: '#FFFFFF',
    elevation: 5,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  quickActionPillGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19.5,
    overflow: 'hidden',
  },
  quickActionPillGlow: {
    position: 'absolute',
    top: -20,
    right: -15,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  quickActionPillIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  archMedallionOuter: {
    width: 58,
    height: 58,
    borderRadius: 29,
    padding: 3.5,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
    elevation: 4,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  archMedallionInner: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Sermon Card (clean card, no header band)
  sermonCard: { marginHorizontal: 16, marginBottom: 4, backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, borderWidth: 1, borderColor: '#f1f5f9' },
  scHd: { backgroundColor: '#1a2d5a', paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scHdLblRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  scHdLbl: { fontSize: 12, color: '#fff', fontWeight: '700' },
  scSee: { fontSize: 11, color: '#aac4e8', fontWeight: '600' },
  scBody: { padding: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 15 },
  scThumb: { width: 80, height: 50, backgroundColor: '#0f172a', borderRadius: 10, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  playIconOverlay: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.2)' },
  scInfo: { flex: 1 },
  scTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 2 },
  scTitleTe: { fontSize: 12, color: '#334155', marginBottom: 4 },
  scMeta: { fontSize: 10.5, color: '#64748b' },
  playBtnCircle: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: '#e2e8f0', justifyContent: 'center', alignItems: 'center' },

  // Prayer Card (clean card, no header band)
  prayerCard: { marginHorizontal: 16, marginBottom: 4, backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, borderWidth: 1, borderColor: '#f1f5f9' },
  pcHd: { backgroundColor: '#1a2d5a', paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pcHdLblRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  pcHdLbl: { fontSize: 12, color: '#fff', fontWeight: '700' },
  pcCount: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  pcBody: { padding: 16 },
  pcTextContainer: { backgroundColor: '#FAF7F2', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#f1f5f9', marginBottom: 15 },
  pcText: { fontSize: 13, color: '#334155', lineHeight: 22, fontStyle: 'italic' },
  pcFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  prayedBtn: { backgroundColor: '#eff6ff', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#bfdbfe' },
  prayedBtnTxt: { color: '#1a2d5a', fontSize: 12, fontWeight: '700' },
  pcSeeAll: { fontSize: 11.5, color: '#94a3b8', fontWeight: '600' },

  // Modal Styles for Household Members
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '90%',
    maxHeight: '80%',
    borderRadius: 24,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 15,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSubtitle: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600',
    marginTop: 1,
  },
  closeBtn: {
    padding: 8,
  },
  modalLoading: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalLoadingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  ebMetaText: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '500',
    lineHeight: 14
  },
  modalScroll: {
    padding: 20,
  },
  noFamily: {
    padding: 40,
    alignItems: 'center',
  },
  noFamilyText: {
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },
  contactCard: {
    paddingVertical: 16,
  },
  contactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contactAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1a2d5a',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  contactAvatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 15,
    fontWeight: '700',
  },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  roleBadgeText: {
    color: '#1e40af',
    fontSize: 10,
    fontWeight: '700',
  },
  contactDetails: {
    marginTop: 12,
    paddingLeft: 56,
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  cardDark: {
    backgroundColor: '#1F2937',
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  langModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  langModalBox: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    width: '100%',
    maxWidth: 360,
    padding: 20,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  langModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  langModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1a2d5a',
  },
  langModalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  langModalNative: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1e293b',
  },
  langModalName: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748b',
    marginTop: 2,
  },
  grid4Container: {
    marginTop: 14,
    marginBottom: 8,
  },
  grid4Row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  grid4Item: {
    width: '22.8%',
    alignItems: 'center',
  },
  grid4Card: {
    width: '100%',
    aspectRatio: 1.48,
    minHeight: 46,
    maxHeight: 54,
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  grid4Icon: {
    width: 38,
    height: 38,
  },
  grid4IconGallery: {
    width: 44,
    height: 44,
  },
  grid4Label: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.1,
  },

  /* ── Latest Sermon (Sample Image Design) ── */
  latestSermonSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 12,
  },
  latestSermonSectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  latestSermonSeeAll: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#2563EB',
  },
  latestSermonsScrollContent: {
    paddingHorizontal: 16,
    gap: 12,
    paddingBottom: 4,
  },
  latestSermonCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  latestSermonThumbContainer: {
    position: 'relative',
    overflow: 'hidden',
    padding: 10,
    justifyContent: 'space-between',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  latestSermonDurationPill: {
    backgroundColor: 'rgba(13, 25, 46, 0.85)',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 5,
  },
  latestSermonDurationPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  latestSermonGoldenHeader: {
    zIndex: 2,
  },
  sermonSilhouetteCircleBig: {
    position: 'absolute',
    top: -20,
    right: -20,
    width: 140,
    height: 140,
    borderRadius: 70,
    opacity: 0.35,
  },
  sermonSilhouettePeach1: {
    position: 'absolute',
    bottom: -15,
    left: 20,
    width: 80,
    height: 80,
    borderRadius: 40,
    opacity: 0.25,
  },
  sermonSilhouettePeach2: {
    position: 'absolute',
    top: 30,
    right: 40,
    width: 60,
    height: 60,
    borderRadius: 30,
    opacity: 0.2,
  },
  sermonSilhouetteShoulderLeft: {
    position: 'absolute',
    bottom: -30,
    left: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    opacity: 0.3,
  },
  sermonSilhouetteShoulderRight: {
    position: 'absolute',
    bottom: -20,
    right: -10,
    width: 90,
    height: 90,
    borderRadius: 45,
    opacity: 0.3,
  },
  latestSermonGoldenText: {
    color: '#F6BD38',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
    lineHeight: 19,
  },
  latestSermonTopControlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    zIndex: 2,
  },
  latestSermonPillBadge: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  latestSermonPillTop: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  latestSermonPillTopText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  latestSermonPillBottom: {
    backgroundColor: '#0D192E',
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  latestSermonPillBottomText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  latestSermonPlayBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0D192E',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    zIndex: 3,
  },
  latestSermonInfoContainer: {
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 14,
  },
  latestSermonTitleEn: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: 0.1,
    marginBottom: 2,
  },
  latestSermonTitleTe: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  latestSermonMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
  },
  latestSermonPastorText: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  latestSermonDateText: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  bentoRow6Horizontal: {
    flex: 1,
    flexDirection: 'row',
    gap: 9,
  },
  inlineLiveYoutubeOuter: {
    marginTop: 10,
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#380B0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  inlineLiveYoutubeCard: {
    padding: 12,
  },
  inlineLiveHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  inlineLiveHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineLiveChannelTxt: {
    fontSize: 11,
    fontWeight: '600',
  },
  inlineLiveTitleTxt: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 3,
  },
  inlineLiveExpandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  inlineLiveExpandTxt: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  inlineLivePlayerWrap: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  inlineLivePausedBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#09090B',
    gap: 8,
  },
  inlineLivePausedTxt: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
});