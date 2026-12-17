import React, { useState, useEffect, useContext, useMemo, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Platform,
  StatusBar,
  ActivityIndicator,
  ImageBackground,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Font from 'expo-font';
import Svg, { Path } from 'react-native-svg';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  Clock,
} from 'lucide-react-native';
import { AdminTabContext } from '../../context/AdminTabContext';
import { useChurch } from '../../context/ChurchContext';
import { getInstantMemory, loadWithInstantCache, makeScopedCacheKey } from '../../utils/instantCache';

import FirestoreService from '../../services/FirestoreService';
import { useAdminTheme, createAdminThemedStyles } from '../../utils/adminThemeHelper';

const { width } = Dimensions.get('window');
const PROMISE_TODAY_BG = require('../../../assets/promise_today_bg.jpg');

export default function AdminPromiseCalendar() {
  const {
    isDark,
    screenBg,
    primaryText,
    secondaryText,
    barStyle,
  } = useAdminTheme();
  const { setActiveTab, setTabByName, setEditingData } = useContext(AdminTabContext);
  const { activeChurch } = useChurch();

  const initialNow = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(initialNow.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialNow.getMonth()); // 0-indexed

  const calendarCacheKey = useMemo(() => {
    return makeScopedCacheKey(
      `admin_promise_calendar_${viewYear}_${viewMonth + 1}_v1`,
      activeChurch?.id || 'default',
      'admin'
    );
  }, [activeChurch?.id, viewYear, viewMonth]);

  const initialCachedPromises = useMemo(
    () => getInstantMemory<any[]>(calendarCacheKey),
    [calendarCacheKey]
  );

  const [loading, setLoading] = useState(!initialCachedPromises);
  const [promises, setPromises] = useState<any[]>(() => initialCachedPromises || []);
  const [yearFontLoaded, setYearFontLoaded] = useState(false);
  const [actualTodayPromise, setActualTodayPromise] = useState<any | null>(() => {
    const t = new Date();
    const tKey = makeScopedCacheKey(`admin_promise_calendar_${t.getFullYear()}_${t.getMonth() + 1}_v1`, activeChurch?.id || 'default', 'admin');
    const tMem = getInstantMemory<any[]>(tKey);
    if (!Array.isArray(tMem)) return null;
    const tStr = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    return tMem.find((p) => p?.date === tStr) || null;
  });
  const mountedRef = useRef(true);

  useEffect(() => {
    let active = true;
    Font.loadAsync({
      Sacramento: require('../../../assets/fonts/Sacramento-Regular.ttf'),
    })
      .then(() => {
        if (active) setYearFontLoaded(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    fetchCalendarData();
    return () => {
      mountedRef.current = false;
    };
  }, [calendarCacheKey]);

  const fetchCalendarData = async () => {
    const mem = getInstantMemory<any[]>(calendarCacheKey);
    if (mem) {
      setPromises(mem);
      setLoading(false);
    } else if (promises.length === 0) {
      setLoading(true);
    }
    try {
      await loadWithInstantCache<any[]>(
        calendarCacheKey,
        () => FirestoreService.getCalendarData(viewYear, viewMonth + 1),
        (data) => {
          if (!mountedRef.current) return;
          setPromises(data);
          setLoading(false);
        },
        { ttlMs: 10 * 60 * 1000, freshSkipMs: 0 }
      );
    } catch (err) {
      console.error(err);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const promiseByDate = useMemo(() => {
    const map = new Map<string, any>();
    for (let i = 0; i < promises.length; i++) {
      const p = promises[i];
      if (p?.date) map.set(p.date, p);
    }
    return map;
  }, [promises]);

  const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const year = viewYear;
  const month = viewMonth;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const now = new Date();
  const isCurrentMonthYear = now.getFullYear() === year && now.getMonth() === month;
  const todayDate = isCurrentMonthYear ? now.getDate() : -1;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayPromise = (isCurrentMonthYear ? promiseByDate.get(todayStr) : null) || actualTodayPromise;

  useEffect(() => {
    if (isCurrentMonthYear) {
      setActualTodayPromise(promiseByDate.get(todayStr) || null);
    }
  }, [isCurrentMonthYear, promiseByDate, todayStr]);

  const leadingDays = Array.from({ length: firstDay }, (_, i) => prevMonthDays - firstDay + 1 + i);
  const totalGridCells = firstDay + daysInMonth;
  const trailingCount = totalGridCells % 7 === 0 ? 0 : 7 - (totalGridCells % 7);
  const trailingDays = Array.from({ length: trailingCount }, (_, i) => i + 1);

  const getMonthName = (m: number) => {
    return new Date(2000, m).toLocaleString('en-US', { month: 'long' });
  };

  const openPromiseEditor = (payload: any) => {
    setEditingData(payload);
    if (setTabByName) {
      setTabByName('New Promise');
    } else {
      setActiveTab(3);
    }
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const surfaceBg = isDark ? '#0B0C0E' : '#F4F5F7';
  const cardBg = isDark ? '#15171A' : '#FFFFFF';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.06)';
  const subtlePillBg = isDark ? '#23262B' : '#F1F2F4';
  const selectedPillBg = isDark ? '#FFFFFF' : '#0B0B0D';
  const selectedPillText = isDark ? '#0B0B0D' : '#FFFFFF';

  return (
    <View style={[styles.container, { backgroundColor: surfaceBg || screenBg }]}>
      <StatusBar barStyle={barStyle} backgroundColor={cardBg} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ── Top On-Screen Header (Left Back Arrow + Centered Cursive Swash Year + Month Nav) ── */}
        <View style={styles.topHeaderSection}>
          <View style={styles.topHeaderMainRow}>
            <TouchableOpacity
              onPress={() => setActiveTab(0)}
              style={styles.backArrowBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <ArrowLeft size={22} color={primaryText} strokeWidth={2.3} />
            </TouchableOpacity>

            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Svg width={44} height={16} viewBox="0 0 44 16">
                <Path
                  d="M 2 12 C 14 4, 30 13, 42 7"
                  stroke={isDark ? '#FFFFFF' : '#000000'}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
              <Text
                {...({ fixedFontSize: true, allowFontScaling: false } as any)}
                numberOfLines={1}
                style={[
                  styles.yearHeroText,
                  {
                    color: isDark ? '#FFFFFF' : '#000000',
                    fontFamily: yearFontLoaded
                      ? 'Sacramento'
                      : Platform.OS === 'ios'
                      ? 'Snell Roundhand'
                      : 'serif',
                    fontWeight: 'normal',
                    fontStyle: yearFontLoaded ? 'normal' : 'italic',
                  },
                ]}
              >
                {`  ${year}  `}
              </Text>
              <Svg width={44} height={16} viewBox="0 0 44 16">
                <Path
                  d="M 2 9 C 14 3, 30 14, 42 5"
                  stroke={isDark ? '#FFFFFF' : '#000000'}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
            </View>

            <View style={{ width: 40 }} />
          </View>

          <View style={styles.monthBarRow}>
            <TouchableOpacity
              onPress={handlePrevMonth}
              style={[
                styles.miniNavBtn,
                {
                  backgroundColor: isDark ? '#FFFFFF' : '#000000',
                  borderColor: isDark ? '#FFFFFF' : '#000000',
                },
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.75}
            >
              <ChevronLeft size={18} color={isDark ? '#000000' : '#FFFFFF'} strokeWidth={2.4} />
            </TouchableOpacity>

            <Text style={[styles.monthHeroText, { color: primaryText }]} numberOfLines={1}>
              {getMonthName(month)}
            </Text>

            <TouchableOpacity
              onPress={handleNextMonth}
              style={[
                styles.miniNavBtn,
                {
                  backgroundColor: isDark ? '#FFFFFF' : '#000000',
                  borderColor: isDark ? '#FFFFFF' : '#000000',
                },
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.75}
            >
              <ChevronRight size={18} color={isDark ? '#000000' : '#FFFFFF'} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Floating Calendar Grid Card (Gradient Mist Background) ── */}
        <LinearGradient
          colors={
            isDark
              ? ['#192438', '#151822', '#26211C']
              : ['#D8E9F8', '#EEF3F7', '#F5EAD8']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.calSurfaceCard,
            {
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(148, 163, 184, 0.35)',
              overflow: 'hidden',
            },
          ]}
        >
          <View style={styles.calSubRow}>
            <Text style={[styles.calMonthLabel, { color: primaryText }]}>
              {getMonthName(month)} {year}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {loading && (
                <ActivityIndicator size="small" color={isDark ? '#FFFFFF' : '#0F172A'} />
              )}
              <Text style={[styles.calMonthSub, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                Tap any date to edit
              </Text>
            </View>
          </View>

          {/* Weekday Strip inside Dates Card */}
          <View
            style={[
              styles.weekdayRow,
              { borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.08)' },
            ]}
          >
            {weekDays.map((d) => (
              <View key={d} style={styles.weekdayCell}>
                <Text style={[styles.weekdayTxt, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  {d}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.calGrid}>
            {/* Leading days from previous month */}
            {leadingDays.map((prevDay, idx) => (
              <View key={`prev-${year}-${month}-${idx}`} style={styles.dayCell}>
                <View style={styles.dayInnerCircle}>
                  <Text style={[styles.overflowDayNum, { color: isDark ? '#64748B' : '#94A3B8' }]}>
                    {prevDay}
                  </Text>
                </View>
              </View>
            ))}

            {/* Current Month Days */}
            {days.map((day) => {
              const isToday = day === todayDate;
              const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const promise = promiseByDate.get(dStr);

              const isMissing = !promise;
              const isDraft = promise?.status === 'Draft';
              const isPublished = promise?.status === 'Published';
              const isScheduled = promise?.status === 'Scheduled';

              return (
                <TouchableOpacity
                  key={`${year}-${month}-${day}`}
                  style={styles.dayCell}
                  onPress={() => openPromiseEditor(promise || { date: dStr })}
                  activeOpacity={0.75}
                >
                  <View
                    style={[
                      styles.dayInnerCircle,
                      isToday && {
                        backgroundColor: selectedPillBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumTxt,
                        { color: isDark ? '#F4F4F5' : '#18181B' },
                        isToday && { color: selectedPillText, fontWeight: '800' },
                      ]}
                    >
                      {day}
                    </Text>

                    {/* Circular status icon badge under date */}
                    <View style={styles.statusIconWrap}>
                      {isToday ? (
                        <View
                          style={[
                            styles.statusDotBadge,
                            {
                              backgroundColor: isMissing
                                ? '#F59E0B'
                                : isDraft
                                ? '#F59E0B'
                                : '#22C55E',
                            },
                          ]}
                        >
                          {isMissing ? (
                            <Plus size={8} color="#FFFFFF" strokeWidth={3} />
                          ) : (
                            <Check size={8} color="#FFFFFF" strokeWidth={3} />
                          )}
                        </View>
                      ) : isPublished || isScheduled ? (
                        <View style={[styles.statusDotBadge, { backgroundColor: '#22C55E' }]}>
                          <Check size={8} color="#FFFFFF" strokeWidth={3} />
                        </View>
                      ) : isDraft ? (
                        <View style={[styles.statusDotBadge, { backgroundColor: '#F59E0B' }]}>
                          <Clock size={7.5} color="#FFFFFF" strokeWidth={2.8} />
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.statusRingMissing,
                            { borderColor: isDark ? '#FB7185' : '#F43F5E' },
                          ]}
                        />
                      )}
                    </View>

                    <Text
                      style={[
                        styles.dayStatusLabel,
                        isToday
                          ? { color: isDark ? '#18181B' : '#E4E4E7', fontWeight: '800' }
                          : isPublished || isScheduled
                          ? { color: isDark ? '#4ADE80' : '#16A34A' }
                          : isDraft
                          ? { color: isDark ? '#FBBF24' : '#D97706' }
                          : { color: isDark ? '#FB7185' : '#E11D48' },
                      ]}
                      numberOfLines={1}
                    >
                      {isToday ? 'Today' : isMissing ? 'Missing' : isDraft ? 'Draft' : 'OK'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}

            {/* Trailing days from next month */}
            {trailingDays.map((nextDay, idx) => (
              <View key={`next-${year}-${month}-${idx}`} style={styles.dayCell}>
                <View style={styles.dayInnerCircle}>
                  <Text style={[styles.overflowDayNum, { color: isDark ? '#64748B' : '#94A3B8' }]}>
                    {nextDay}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </LinearGradient>

        {/* ── Today Showcase Card with Scenic Background Image ── */}
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => openPromiseEditor(todayPromise || { date: todayStr })}
          style={[
            styles.todayShowcaseWrap,
            { borderColor: cardBorder },
          ]}
        >
          <ImageBackground
            source={PROMISE_TODAY_BG}
            resizeMode="cover"
            imageStyle={styles.todayShowcaseImg}
            style={styles.todayShowcaseGrad}
          >
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.18)', 'rgba(255, 255, 255, 0.0)', 'rgba(255, 255, 255, 0.0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 0.65, y: 0.5 }}
              style={StyleSheet.absoluteFillObject}
            />

            <View style={{ zIndex: 2 }}>
              <Text style={[styles.todayEyebrow, { color: '#1E293B' }]}>
                Today
              </Text>
              <Text style={[styles.todayHeroMetric, { color: '#0F172A' }]} numberOfLines={1}>
                {todayPromise?.verseReference || todayPromise?.reference || (todayPromise ? 'Scheduled' : 'Pending')}
              </Text>
              <Text style={[styles.todayDateSub, { color: '#1E293B' }]}>
                {now.getDate()} {getMonthName(now.getMonth())} · {todayPromise?.status || 'Missing'}
              </Text>
            </View>
          </ImageBackground>
        </TouchableOpacity>

        {/* ── Legend Row (Preserving Published, Draft, Missing, Today) ── */}
        <View
          style={[
            styles.legendStrip,
            {
              backgroundColor: cardBg,
              borderColor: cardBorder,
            },
          ]}
        >
          <LegendItem
            dotBg="#22C55E"
            label="Published"
            textColor={isDark ? '#E4E4E7' : '#334155'}
          />
          <LegendItem
            dotBg="#F59E0B"
            label="Draft"
            textColor={isDark ? '#E4E4E7' : '#334155'}
          />
          <LegendItem
            dotBg="#F43F5E"
            ringOnly
            label="Missing"
            textColor={isDark ? '#E4E4E7' : '#334155'}
          />
          <LegendItem
            dotBg={selectedPillBg}
            label="Today"
            textColor={isDark ? '#E4E4E7' : '#334155'}
          />
        </View>

        {/* ── Soft Mist Bottom Action Bar (Matches Bottom Pill Bar in Image) ── */}
        <LinearGradient
          colors={
            isDark
              ? ['rgba(30, 41, 59, 0.75)', 'rgba(24, 24, 27, 0.92)', 'rgba(41, 37, 36, 0.80)']
              : ['rgba(186, 214, 237, 0.65)', 'rgba(226, 232, 240, 0.60)', 'rgba(243, 232, 206, 0.75)']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.bottomMistBar, { borderColor: cardBorder }]}
        >
          <TouchableOpacity
            onPress={() => setActiveTab(0)}
            style={[
              styles.bottomCircleBtn,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.72)' },
            ]}
            activeOpacity={0.75}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <ChevronLeft size={18} color={primaryText} strokeWidth={2.2} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => openPromiseEditor(todayPromise || { date: todayStr })}
            activeOpacity={0.75}
            style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}
          >
            <Text style={[styles.bottomBarTitle, { color: isDark ? '#E4E4E7' : '#334155' }]} numberOfLines={1}>
              {todayPromise ? 'Edit Today Promise' : 'Schedule Promise'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => openPromiseEditor(todayPromise || { date: todayStr })}
            style={[
              styles.bottomCircleBtn,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(218, 214, 198, 0.80)' },
            ]}
            activeOpacity={0.75}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Plus size={18} color={primaryText} strokeWidth={2.2} />
          </TouchableOpacity>
        </LinearGradient>

        <View style={{ height: 28 }} />
      </ScrollView>
    </View>
  );
}

function LegendItem({
  dotBg,
  ringOnly,
  label,
  textColor,
}: {
  dotBg: string;
  ringOnly?: boolean;
  label: string;
  textColor: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.legendDot,
          ringOnly
            ? { borderWidth: 1.8, borderColor: dotBg, backgroundColor: 'transparent' }
            : { backgroundColor: dotBg },
        ]}
      />
      <Text style={[styles.legendTxt, { color: textColor }]}>{label}</Text>
    </View>
  );
}

const styles = createAdminThemedStyles(StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F5F7',
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 40,
    gap: 10,
  },

  // ── Top On-Screen Header ──────────────────────────────────────────────────
  topHeaderSection: {
    paddingHorizontal: 6,
    paddingTop: 4,
    paddingBottom: 4,
  },
  topHeaderMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  yearHeroText: {
    fontSize: 42,
    fontWeight: 'normal',
    lineHeight: 52,
    textAlign: 'center',
  },
  monthBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginTop: 6,
    paddingHorizontal: 2,
  },
  monthHeroText: {
    minWidth: 108,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  miniNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrowBtn: {
    width: 40,
    height: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingBottom: 8,
    marginBottom: 6,
    borderBottomWidth: 1,
  },
  weekdayCell: {
    width: '14.285%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayTxt: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  // ── Main Calendar Grid Card ───────────────────────────────────────────────
  calSurfaceCard: {
    borderRadius: 28,
    paddingHorizontal: 10,
    paddingTop: 14,
    paddingBottom: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  calSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  calMonthLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  calMonthSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  dayInnerCircle: {
    width: 38,
    minHeight: 54,
    borderRadius: 19,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
  overflowDayNum: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  dayNumTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 16,
  },
  statusIconWrap: {
    marginTop: 2,
    height: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDotBadge: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRingMissing: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  dayStatusLabel: {
    fontSize: 7,
    lineHeight: 9,
    fontWeight: '700',
    marginTop: 1,
    letterSpacing: 0.1,
  },

  // ── Atmospheric Today Showcase Card ───────────────────────────────────────
  todayShowcaseWrap: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  todayShowcaseGrad: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    minHeight: 112,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  todayShowcaseImg: {
    borderRadius: 24,
  },
  todayEyebrow: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  todayHeroMetric: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  todayDateSub: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 4,
  },

  // ── Legend Strip ──────────────────────────────────────────────────────────
  legendStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendTxt: {
    fontSize: 11.5,
    fontWeight: '600',
  },

  // ── Bottom Mist Action Bar ────────────────────────────────────────────────
  bottomMistBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
  },
  bottomCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBarTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
}));
