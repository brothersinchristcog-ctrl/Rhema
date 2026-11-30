import React, { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  StatusBar,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Rect } from 'react-native-svg';
import {
  X,
  Search,
  BookOpen,
  Award,
  Calendar,
  Music,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Clock,
  Volume2,
  Play,
  HelpCircle,
} from 'lucide-react-native';
import {
  KidsBibleStory,
  KidsQuiz,
  KidsWorshipSong,
  KidsCurriculumLesson,
  KidsCurriculumConfig,
  resolveActiveCurriculumLesson,
  splitCurriculumLessons,
  getCurriculumWeekDate,
  formatCurriculumDateDisplay,
} from '../../../types/KidsMinistryTypes';
import { useTheme } from '../../../context/ThemeContext';
import { getFullStoryContent, estimateStoryReadTime } from './BibleStoryReaderContent';
import { estimateQuizMinutes } from '../../../services/KidsQuizDocumentService';
import { getSongCardColor, isColorLight } from '../../SongsScreen';
import { getSermonCardColor, POSTER as SERMON_POSTER_GRADIENTS } from '../../SermonsScreen';

const BIBLE_STORY_PASTELS = [
  { bg: '#C8F3DD', border: 'rgba(34, 197, 94, 0.28)' }, // Mint (Shapes)
  { bg: '#FCE6D0', border: 'rgba(249, 115, 22, 0.28)' }, // Warm peach/cream (Alphabet)
  { bg: '#C9EBFF', border: 'rgba(14, 165, 233, 0.28)' }, // Sky blue (Colors)
  { bg: '#FCDCD4', border: 'rgba(244, 63, 94, 0.28)' },  // Soft coral/pink (Animals)
  { bg: '#E7DEFE', border: 'rgba(139, 92, 246, 0.28)' }, // Lavender (Numbers)
];

function buildStoryCardCutoutPath(w: number, h: number = 108) {
  const r = 20; // outer corner radius
  const btnSize = 38;
  const btnOffset = 6;
  const cx = w - btnOffset - btnSize / 2;
  const cy = h - btnOffset - btnSize / 2;
  const R = 27; // radius of concave notch
  const rf = 10; // radius of tangent fillet

  const dx = (w - rf) - cx;
  const dy = Math.sqrt((R + rf) * (R + rf) - dx * dx);
  const fy1 = cy - dy; // right edge fillet start

  const dy_bot = (h - rf) - cy;
  const dx_bot = Math.sqrt((R + rf) * (R + rf) - dy_bot * dy_bot);
  const fx2 = cx - dx_bot; // bottom edge fillet end

  // Tangent point 1 (fillet 1 meets notch arc)
  const t1x = (cx * rf + (w - rf) * R) / (R + rf);
  const t1y = (cy * rf + fy1 * R) / (R + rf);

  // Tangent point 2 (notch arc meets fillet 2)
  const t2x = (cx * rf + fx2 * R) / (R + rf);
  const t2y = (cy * rf + (h - rf) * R) / (R + rf);

  return [
    `M ${r} 0`,
    `L ${w - r} 0`,
    `A ${r} ${r} 0 0 1 ${w} ${r}`,
    `L ${w} ${fy1.toFixed(1)}`,
    `A ${rf} ${rf} 0 0 1 ${t1x.toFixed(1)} ${t1y.toFixed(1)}`,
    `A ${R} ${R} 0 0 0 ${t2x.toFixed(1)} ${t2y.toFixed(1)}`,
    `A ${rf} ${rf} 0 0 1 ${fx2.toFixed(1)} ${h}`,
    `L ${r} ${h}`,
    `A ${r} ${r} 0 0 1 0 ${h - r}`,
    `L 0 ${r}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    'Z'
  ].join(' ');
}


function buildCutoutCurveOnlyPath(w: number, h: number = 108) {
  const btnSize = 38;
  const btnOffset = 6;
  const cx = w - btnOffset - btnSize / 2;
  const cy = h - btnOffset - btnSize / 2;
  const R = 27;
  const rf = 10;

  const dx = (w - rf) - cx;
  const dy = Math.sqrt((R + rf) * (R + rf) - dx * dx);
  const fy1 = cy - dy;

  const dy_bot = (h - rf) - cy;
  const dx_bot = Math.sqrt((R + rf) * (R + rf) - dy_bot * dy_bot);
  const fx2 = cx - dx_bot;

  const t1x = (cx * rf + (w - rf) * R) / (R + rf);
  const t1y = (cy * rf + fy1 * R) / (R + rf);

  const t2x = (cx * rf + fx2 * R) / (R + rf);
  const t2y = (cy * rf + (h - rf) * R) / (R + rf);

  return `M ${w} ${fy1.toFixed(1)} A ${rf} ${rf} 0 0 1 ${t1x.toFixed(1)} ${t1y.toFixed(1)} A ${R} ${R} 0 0 0 ${t2x.toFixed(1)} ${t2y.toFixed(1)} A ${rf} ${rf} 0 0 1 ${fx2.toFixed(1)} ${h}`;
}

export type KidsExploreCategory = 'stories' | 'quizzes' | 'lessons' | 'songs';

interface Props {
  visible: boolean;
  category: KidsExploreCategory | null;
  stories: KidsBibleStory[];
  quizzes: KidsQuiz[];
  songs: KidsWorshipSong[];
  curriculum: KidsCurriculumLesson[];
  curriculumConfig: KidsCurriculumConfig | null;
  loadingLessons?: boolean;
  onSelectStory: (story: KidsBibleStory) => void;
  onSelectQuiz: (quiz: KidsQuiz) => void;
  onSelectSong: (song: KidsWorshipSong) => void;
  onSelectLesson: (lesson: KidsCurriculumLesson, scheduledDate: string | null) => void;
  onClose: () => void;
}

export default function KidsExploreCategoryModal({
  visible,
  category,
  stories,
  quizzes,
  songs,
  curriculum,
  curriculumConfig,
  loadingLessons = false,
  onSelectStory,
  onSelectQuiz,
  onSelectSong,
  onSelectLesson,
  onClose,
}: Props) {
  const { isDark, colors: themeColors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const storyCardWidth = Math.max(280, windowWidth - 32);
  const [searchQuery, setSearchQuery] = useState('');
  const [openingLessonId, setOpeningLessonId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setSearchQuery('');
      setOpeningLessonId(null);
    }
  }, [visible, category]);

  const activeInfo = useMemo(
    () => resolveActiveCurriculumLesson({ config: curriculumConfig, lessons: curriculum }),
    [curriculumConfig, curriculum]
  );

  const visibleLessons = useMemo(() => {
    const { fiftyTwoWeekLessons, customLessons } = splitCurriculumLessons(curriculum);
    return activeInfo.mode === 'custom' ? customLessons : fiftyTwoWeekLessons;
  }, [curriculum, activeInfo.mode]);

  if (!category) return null;

  const screenBg = isDark ? '#0B0F19' : (themeColors.background || '#FDF9F6');
  const cardBg = isDark ? '#18181B' : (themeColors.surface || '#FFFFFF');
  const innerBg = isDark ? '#09090B' : '#F1F5F9';
  const border = isDark ? '#27272A' : (themeColors.border || '#E2E8F0');
  const textPrimary = isDark ? '#FFFFFF' : (themeColors.text || '#0F172A');
  const textSecondary = isDark ? '#9CA3AF' : (themeColors.textSecondary || '#64748B');
  const goldAccent = isDark ? '#FBBF24' : '#D97706';
  const goldBg = isDark ? 'rgba(251, 191, 36, 0.15)' : '#FEF3C7';
  const barStyle = isDark ? 'light-content' : 'dark-content';
  const placeholderColor = isDark ? '#6B7280' : '#94A3B8';

  const headerMeta: Record<KidsExploreCategory, { title: string; subtitle: string }> = {
    stories: {
      title: 'Bible Stories',
      subtitle: `${stories.length} stories · Latest uploads first`,
    },
    quizzes: {
      title: 'Kids Quizzes',
      subtitle: `${quizzes.length} interactive Bible quizzes`,
    },
    lessons: {
      title: 'Weekly Lessons',
      subtitle:
        activeInfo.mode === 'custom'
          ? `${visibleLessons.length} custom weekly Sunday lessons`
          : `${visibleLessons.length} weekly bilingual guides`,
    },
    songs: {
      title: 'Action Songs',
      subtitle: `${songs.length} worship videos & lyrics`,
    },
  };

  const term = searchQuery.trim().toLowerCase();

  const filteredStories = stories.filter(s =>
    !term
      ? true
      : s.title.toLowerCase().includes(term) ||
        (s.titleTelugu || '').toLowerCase().includes(term) ||
        (s.scriptureRef || '').toLowerCase().includes(term)
  );

  const filteredQuizzes = quizzes.filter(q =>
    !term
      ? true
      : q.title.toLowerCase().includes(term) ||
        (q.titleTelugu || '').toLowerCase().includes(term) ||
        (q.scriptureRef || '').toLowerCase().includes(term)
  );

  const filteredLessons = visibleLessons.filter(l =>
    !term
      ? true
      : l.title.toLowerCase().includes(term) ||
        (l.titleTelugu || '').toLowerCase().includes(term) ||
        (l.scriptureRef || '').toLowerCase().includes(term)
  );

  const filteredSongs = songs.filter(song =>
    !term
      ? true
      : song.title.toLowerCase().includes(term) ||
        (song.titleTelugu || '').toLowerCase().includes(term)
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={[styles.container, { backgroundColor: screenBg }]} edges={['top', 'bottom']}>
          <StatusBar barStyle={barStyle} backgroundColor={screenBg} />

          {/* Header */}
          <View style={[styles.headerRow, { borderBottomColor: 'transparent' }]}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.backBtnBare}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <ArrowLeft size={22} color={textPrimary} strokeWidth={2.4} />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={[styles.headerTitle, { color: textPrimary }]} numberOfLines={1}>
                {headerMeta[category].title}
              </Text>
            </View>
            <View style={{ width: 36 }} />
          </View>

          {/* Search */}
          <View style={[styles.searchBox, { backgroundColor: cardBg, borderColor: border }]}>
            <Search size={16} color={textSecondary} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: textPrimary }]}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={`Search ${headerMeta[category].title.toLowerCase()}...`}
              placeholderTextColor={placeholderColor}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <X size={16} color={textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          {/* Category List */}
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            {/* ONLY BIBLE STORIES */}
            {category === 'stories' &&
              (filteredStories.length === 0 ? (
                <EmptyCategory icon={<BookOpen size={30} color={textSecondary} />} title="No Bible Stories Yet" textPrimary={textPrimary} textSecondary={textSecondary} cardBg={cardBg} border={border} />
              ) : (
                filteredStories.map((s, idx) => {
                  const fullBody = getFullStoryContent(s);
                  const readTimeLabel = s.readTime || estimateStoryReadTime(fullBody);
                  const pastel = BIBLE_STORY_PASTELS[idx % BIBLE_STORY_PASTELS.length];
                  const cardH = 108;
                  const cardW = storyCardWidth;
                  const bgPath = buildStoryCardCutoutPath(cardW, cardH);
                  const curveShadowPath = buildCutoutCurveOnlyPath(cardW, cardH);

                  return (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.pastelStoryCardContainer, { width: cardW }]}
                      onPress={() => onSelectStory(s)}
                      activeOpacity={0.88}
                    >
                      {/* SVG Card Surface with Inward Scooped Bottom-Right Corner, Pure White Backing & Shadow */}
                      <Svg
                        width={cardW}
                        height={cardH}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                      >
                        {/* Pure white backing for the corner cutout */}
                        <Rect width={cardW} height={cardH} rx={20} fill="#FFFFFF" />

                        {/* Curved drop shadow along the scooped edge */}
                        <Path
                          d={curveShadowPath}
                          stroke="rgba(15, 23, 42, 0.08)"
                          strokeWidth="6"
                          fill="none"
                        />
                        <Path
                          d={curveShadowPath}
                          stroke="rgba(15, 23, 42, 0.12)"
                          strokeWidth="2.5"
                          fill="none"
                        />

                        {/* Pastel Card Surface */}
                        <Path d={bgPath} fill={pastel.bg} />

                        {/* Subtle inner stroke on curve for crisp depth */}
                        <Path
                          d={curveShadowPath}
                          stroke="rgba(15, 23, 42, 0.07)"
                          strokeWidth="1.5"
                          fill="none"
                        />
                        {/* Looping curved doodle lines like reference image */}
                        <Path
                          d={`M ${cardW - 110} 50 C ${cardW - 110} 18, ${cardW - 14} 18, ${cardW - 14} 50 C ${cardW - 14} 82, ${cardW - 110} 82, ${cardW - 110} 50`}
                          stroke="rgba(255, 255, 255, 0.65)"
                          strokeWidth="1.8"
                          fill="none"
                        />
                        <Path
                          d={`M ${cardW - 95} 56 C ${cardW - 95} 28, ${cardW - 25} 28, ${cardW - 25} 56 C ${cardW - 25} 80, ${cardW - 95} 80, ${cardW - 95} 56`}
                          stroke="rgba(255, 255, 255, 0.45)"
                          strokeWidth="1.8"
                          fill="none"
                        />
                      </Svg>

                      {/* Top Row: Square Thumbnail (Left) + Text & Time Pill (Center) */}
                      <View style={styles.pastelStoryTopRow}>
                        <View style={styles.pastelStoryThumbSquare}>
                          {s.coverImageUrl ? (
                            <Image
                              source={{ uri: s.coverImageUrl }}
                              style={styles.thumbImg}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.storyFallbackHero}>
                              <Text style={{ fontSize: 26 }}>{s.coverEmoji || '📖'}</Text>
                            </View>
                          )}
                        </View>

                        <View style={styles.pastelStoryInfoCol}>
                          <Text style={styles.pastelStoryEyebrow} numberOfLines={1}>
                            {s.scriptureRef || 'Bible Story'}
                          </Text>
                          <Text style={styles.pastelStoryTitle} numberOfLines={1}>
                            {s.title}
                          </Text>
                          <View style={styles.pastelTimeChip}>
                            <Clock size={10} color="#0F172A" strokeWidth={2.5} />
                            <Text style={styles.pastelTimeText}>
                              {readTimeLabel}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Bottom Row: Story {idx + 1} on Left + Space for Scooped Button on Right */}
                      <View style={styles.pastelStoryBottomRow}>
                        <Text style={styles.pastelStoryFooterTag} numberOfLines={1}>
                          <Text style={{ fontWeight: '800', fontSize: 14, color: '#0F172A' }}>Story {idx + 1}</Text>
                          <Text style={{ fontWeight: '600', fontSize: 11.5, color: '#475569', opacity: 0.85 }}> · Read Story</Text>
                        </Text>
                      </View>

                      {/* Black Circular Action Button Nestled Exactly Inside the Bottom-Right Curve */}
                      <View style={styles.pastelActionCircleNest}>
                        <ArrowUpRight size={18} color="#FFFFFF" strokeWidth={2.6} />
                      </View>
                    </TouchableOpacity>
                  );
                })
              ))}

            {category === 'quizzes' &&
              (filteredQuizzes.length === 0 ? (
                <EmptyCategory icon={<Award size={30} color={textSecondary} />} title="No Kids Quizzes Yet" textPrimary={textPrimary} textSecondary={textSecondary} cardBg={cardBg} border={border} />
              ) : (
                filteredQuizzes.map((q, idx) => {
                  const qCount = q.questions?.length || 0;
                  const estMins = estimateQuizMinutes(q);
                  const pastel = BIBLE_STORY_PASTELS[idx % BIBLE_STORY_PASTELS.length];
                  const cardW = storyCardWidth;

                  return (
                    <TouchableOpacity
                      key={q.id}
                      style={[
                        styles.quizChallengeCard,
                        {
                          backgroundColor: pastel.bg,
                          width: cardW,
                        },
                      ]}
                      onPress={() => onSelectQuiz(q)}
                      activeOpacity={0.88}
                    >
                      {/* Looping Curved Doodle Lines in Background */}
                      <Svg width={cardW} height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
                        <Path
                          d={`M ${cardW - 120} 46 C ${cardW - 120} 14, ${cardW - 10} 14, ${cardW - 10} 46 C ${cardW - 10} 82, ${cardW - 120} 82, ${cardW - 120} 46`}
                          stroke="rgba(255, 255, 255, 0.65)"
                          strokeWidth="1.8"
                          fill="none"
                        />
                        <Path
                          d={`M ${cardW - 105} 52 C ${cardW - 105} 24, ${cardW - 24} 24, ${cardW - 24} 52 C ${cardW - 24} 78, ${cardW - 105} 78, ${cardW - 105} 52`}
                          stroke="rgba(255, 255, 255, 0.45)"
                          strokeWidth="1.8"
                          fill="none"
                        />
                      </Svg>

                      <View style={styles.quizCardInner}>
                        {/* Top Header Row Above Image Box: Bible Reference (Normal Text) on Left + Star Points Badge on Right */}
                        <View style={styles.quizCardHeaderRow}>
                          <Text style={styles.quizScriptureTextNormal} numberOfLines={1}>
                            {q.scriptureRef || 'Bible Quiz'}
                          </Text>

                          <View style={styles.quizStarMiniPill}>
                            <Text style={styles.quizStarMiniText}>
                              ★ +{q.pointsReward || qCount * 10 || 50}
                            </Text>
                          </View>
                        </View>

                        {/* Content Row: Image Box (Left) + Details (Right) */}
                        <View style={styles.quizBodyRow}>
                          {/* Compact Rounded Square Thumbnail on Crisp White Base */}
                          <View style={styles.quizThumbSquare}>
                            {q.thumbnailUrl ? (
                              <Image
                                source={{ uri: q.thumbnailUrl }}
                                style={styles.thumbImg}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={styles.quizFallbackHero}>
                                <Text style={{ fontSize: 28 }}>{q.coverEmoji || '🏆'}</Text>
                              </View>
                            )}
                          </View>

                          {/* Content column */}
                          <View style={styles.quizInfoCol}>
                            {/* Quiz Title */}
                            <Text style={styles.quizCardTitle} numberOfLines={2}>
                              {q.title}
                            </Text>

                            {q.titleTelugu && q.titleTelugu.trim() !== q.title.trim() ? (
                              <Text style={styles.quizCardSubTe} numberOfLines={1}>
                                {q.titleTelugu}
                              </Text>
                            ) : null}

                            {/* Bottom Row: Metrics & Start Button */}
                            <View style={styles.quizBottomRow}>
                              <View style={styles.quizMetricsWrap}>
                                <View style={styles.quizMetricChip}>
                                  <HelpCircle size={10.5} color="#0F172A" strokeWidth={2.4} />
                                  <Text style={styles.quizMetricText}>
                                    {qCount} {qCount === 1 ? 'Q' : 'Qs'}
                                  </Text>
                                </View>
                                <View style={styles.quizMetricChip}>
                                  <Clock size={10} color="#0F172A" strokeWidth={2.4} />
                                  <Text style={styles.quizMetricText}>
                                    ~{estMins}m
                                  </Text>
                                </View>
                              </View>

                              <View style={styles.startQuizCta}>
                                <Play size={10} color="#FFFFFF" fill="#FFFFFF" />
                                <Text style={styles.startQuizCtaText}>Start Quiz</Text>
                              </View>
                            </View>
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              ))}

            {/* ONLY WEEKLY LESSONS (Songs Color Palette) */}
            {category === 'lessons' &&
              (loadingLessons && curriculum.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border, paddingVertical: 44 }]}>
                  <ActivityIndicator size="large" color={goldAccent} />
                  <Text style={[styles.emptyTitle, { color: textPrimary, marginTop: 12 }]}>
                    Loading Weekly Lessons...
                  </Text>
                  <Text style={[styles.emptySub, { color: textSecondary }]}>
                    Preparing your Sunday School bilingual study guide
                  </Text>
                </View>
              ) : filteredLessons.length === 0 ? (
                <EmptyCategory icon={<Calendar size={30} color={textSecondary} />} title="No Weekly Lessons Yet" textPrimary={textPrimary} textSecondary={textSecondary} cardBg={cardBg} border={border} />
              ) : (
                filteredLessons.map((lesson, idx) => {
                  const isActive = activeInfo.lesson?.id === lesson.id;
                  const isOpeningThis = openingLessonId === lesson.id;
                  const lessonDate =
                    lesson.type === 'custom'
                      ? lesson.scheduledDate || null
                      : curriculumConfig?.officialLaunchDate
                      ? getCurriculumWeekDate(curriculumConfig.officialLaunchDate, lesson.weekNumber || idx + 1)
                      : null;

                  const baseIndex = visibleLessons.findIndex(item => item.id === lesson.id);
                  const colorIndex = baseIndex >= 0 ? baseIndex : idx;
                  const pastel = BIBLE_STORY_PASTELS[colorIndex % BIBLE_STORY_PASTELS.length];
                  const cardH = 138;
                  const cardW = storyCardWidth;
                  const bgPath = buildStoryCardCutoutPath(cardW, cardH);
                  const curveShadowPath = buildCutoutCurveOnlyPath(cardW, cardH);

                  const weekLabel = lesson.type === 'custom'
                    ? lessonDate
                      ? formatCurriculumDateDisplay(lessonDate)
                      : `Lesson ${idx + 1}`
                    : `Week ${lesson.weekNumber || idx + 1}`;

                  return (
                    <TouchableOpacity
                      key={lesson.id}
                      style={[styles.pastelStoryCardContainer, { width: cardW, height: cardH }]}
                      onPress={() => {
                        if (openingLessonId) return;
                        setOpeningLessonId(lesson.id);
                        setTimeout(() => {
                          onSelectLesson(lesson, lessonDate);
                          setOpeningLessonId(null);
                        }, 90);
                      }}
                      disabled={!!openingLessonId}
                      activeOpacity={0.88}
                    >
                      {/* SVG Card Surface with scooped bottom-right corner */}
                      <Svg
                        width={cardW}
                        height={cardH}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                      >
                        {/* White backing for the corner cutout */}
                        <Rect width={cardW} height={cardH} rx={20} fill="#FFFFFF" />

                        {/* Curved drop shadow */}
                        <Path
                          d={curveShadowPath}
                          stroke="rgba(15, 23, 42, 0.08)"
                          strokeWidth="6"
                          fill="none"
                        />
                        <Path
                          d={curveShadowPath}
                          stroke="rgba(15, 23, 42, 0.12)"
                          strokeWidth="2.5"
                          fill="none"
                        />

                        {/* Pastel Card Surface */}
                        <Path d={bgPath} fill={pastel.bg} />

                        {/* Subtle inner stroke */}
                        <Path
                          d={curveShadowPath}
                          stroke="rgba(15, 23, 42, 0.07)"
                          strokeWidth="1.5"
                          fill="none"
                        />
                        {/* White doodle loops */}
                        <Path
                          d={`M ${cardW - 110} 55 C ${cardW - 110} 20, ${cardW - 14} 20, ${cardW - 14} 55 C ${cardW - 14} 90, ${cardW - 110} 90, ${cardW - 110} 55`}
                          stroke="rgba(255, 255, 255, 0.65)"
                          strokeWidth="1.8"
                          fill="none"
                        />
                        <Path
                          d={`M ${cardW - 95} 60 C ${cardW - 95} 30, ${cardW - 25} 30, ${cardW - 25} 60 C ${cardW - 25} 86, ${cardW - 95} 86, ${cardW - 95} 60`}
                          stroke="rgba(255, 255, 255, 0.45)"
                          strokeWidth="1.8"
                          fill="none"
                        />
                      </Svg>

                      {/* Header Row: Week label above icon box */}
                      <View style={styles.quizCardHeaderRow}>
                        <Text style={styles.lessonWeekHighlightText}>
                          {weekLabel}
                        </Text>
                        {isActive && (
                          <View style={styles.lessonActivePill}>
                            <Text style={styles.lessonActivePillText}>ACTIVE</Text>
                          </View>
                        )}
                      </View>

                      {/* Body Row: Thumbnail + Info */}
                      <View style={styles.pastelStoryTopRow}>
                        <View style={styles.pastelStoryThumbSquare}>
                          {lesson.coverImageUrl ? (
                            <Image
                              source={{ uri: lesson.coverImageUrl }}
                              style={styles.thumbImg}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.storyFallbackHero}>
                              <Text style={{ fontSize: 26 }}>{lesson.coverEmoji || '📖'}</Text>
                            </View>
                          )}
                        </View>

                        <View style={styles.pastelStoryInfoCol}>
                          <Text style={styles.pastelStoryTitle} numberOfLines={2}>
                            {lesson.title}
                          </Text>
                          {lesson.scriptureRef ? (
                            <View style={styles.pastelTimeChip}>
                              <BookOpen size={10} color="#0F172A" strokeWidth={2.5} />
                              <Text style={styles.pastelTimeText}>
                                {lesson.scriptureRef}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      {/* Bottom Row: Lesson count */}
                      <View style={styles.pastelStoryBottomRow}>
                        <Text style={styles.pastelStoryFooterTag} numberOfLines={1}>
                          <Text style={{ fontWeight: '800', fontSize: 14, color: '#0F172A' }}>
                            {lesson.weekNumber || idx + 1}
                          </Text>
                          <Text style={{ fontWeight: '600', fontSize: 11.5, color: '#475569', opacity: 0.85 }}>/Lesson</Text>
                        </Text>
                      </View>

                      {/* Black Circular Action Button in bottom-right curve */}
                      <View style={styles.pastelActionCircleNest}>
                        {isOpeningThis ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <ArrowUpRight size={18} color="#FFFFFF" strokeWidth={2.6} />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              ))}

            {/* ONLY ACTION SONGS (Exact Sermons Screen Folder-Tab Card Design) */}
            {category === 'songs' &&
              (filteredSongs.length === 0 ? (
                <EmptyCategory icon={<Music size={30} color={textSecondary} />} title="No Action Songs Yet" textPrimary={textPrimary} textSecondary={textSecondary} cardBg={cardBg} border={border} />
              ) : (
                filteredSongs.map((song, idx) => {
                  const baseIdx = songs.findIndex(item => item.id === song.id);
                  const colorIdx = baseIdx >= 0 ? baseIdx : idx;
                  const cardColor = getSermonCardColor(colorIdx).color;
                  const isLight = isColorLight(cardColor);

                  const titleColor = isLight ? '#0F172A' : '#FFFFFF';
                  const subColor = isLight ? '#334155' : 'rgba(255, 255, 255, 0.82)';
                  const iconPillBg = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.18)';
                  const dividerColor = isDark ? 'rgba(255, 255, 255, 0.25)' : '#94A3B8';
                  const metaColor = isDark ? 'rgba(255, 255, 255, 0.75)' : '#64748B';

                  const tabCategoryLabel =
                    song.category === 'action_dance'
                      ? 'Action Dance'
                      : song.category === 'praise'
                      ? 'Kids Praise'
                      : song.category === 'hymn'
                      ? 'Kids Hymn'
                      : 'Action Song';

                  const subtitleText = song.audioUrl
                    ? 'Worship Audio & Lyrics'
                    : song.youtubeVideoId
                    ? 'Worship Video & Lyrics'
                    : 'Worship & Lyrics';

                  const idHash = Math.abs(
                    (song.id || song.title || '')
                      .split('')
                      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
                  );
                  const posterColors = SERMON_POSTER_GRADIENTS[idHash % SERMON_POSTER_GRADIENTS.length];
                  let thumbUri =
                    song.thumbnailUrl ||
                    (song.youtubeVideoId
                      ? `https://img.youtube.com/vi/${song.youtubeVideoId}/mqdefault.jpg`
                      : '');
                  if (thumbUri && thumbUri.includes('hqdefault.jpg')) {
                    thumbUri = thumbUri.replace('hqdefault.jpg', 'mqdefault.jpg');
                  }

                  return (
                    <View key={song.id} style={styles.sermonItem}>
                      <TouchableOpacity
                        style={{ flex: 1, minWidth: 0 }}
                        onPress={() => onSelectSong(song)}
                        activeOpacity={0.86}
                      >
                        <View style={styles.sermonTabRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-end', flex: 1 }}>
                            <View style={[styles.sermonTab, { backgroundColor: cardColor }]}>
                              <Text numberOfLines={1} style={[styles.sermonTabTxt, { color: titleColor }]}>
                                {tabCategoryLabel}
                              </Text>
                            </View>
                            {/* Inverted corner connecting tab to card body seamlessly */}
                            <Svg width={16} height={16} style={{ marginLeft: -0.5 }}>
                              <Path d="M0 0L0 16L16 16A16 16 0 0 1 0 0Z" fill={cardColor} />
                            </Svg>

                            <View style={styles.sermonDurTag}>
                              <Clock size={13} color={metaColor} />
                              <Text style={[styles.sermonDurTxt, { color: metaColor }]}>
                                {song.duration || '3:00'}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={[styles.sermonCard, { backgroundColor: cardColor }]}>
                          <View style={styles.sermonR1}>
                            <View style={styles.sermonTh}>
                              <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: '#0F172A' }]}>
                                {thumbUri ? (
                                  <Image
                                    source={{ uri: thumbUri }}
                                    style={[StyleSheet.absoluteFill, { borderRadius: 8 }]}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <LinearGradient
                                    colors={posterColors}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={[
                                      StyleSheet.absoluteFill,
                                      { padding: 5, justifyContent: 'center' },
                                    ]}
                                  >
                                    <Text
                                      numberOfLines={2}
                                      style={{
                                        color: '#ffd34d',
                                        fontWeight: '800',
                                        fontSize: 8,
                                        lineHeight: 10,
                                      }}
                                    >
                                      {song.title}
                                    </Text>
                                  </LinearGradient>
                                )}
                              </View>
                              <View style={styles.sermonPlayDot}>
                                <View style={styles.sermonPlayTriangle} />
                              </View>
                            </View>

                            <View style={{ flex: 1, minWidth: 0, paddingLeft: 4 }}>
                              <Text numberOfLines={1} style={[styles.sermonTi, { color: titleColor }]}>
                                {song.title}
                              </Text>
                              {song.titleTelugu ? (
                                <Text numberOfLines={1} style={[styles.sermonTe, { color: titleColor, opacity: 0.9 }]}>
                                  {song.titleTelugu}
                                </Text>
                              ) : null}
                              <Text numberOfLines={1} style={[styles.sermonSp, { color: subColor }]}>
                                {subtitleText}
                              </Text>
                              <Text numberOfLines={1} style={[styles.sermonVs, { color: subColor, opacity: 0.95 }]}>
                                {song.coverEmoji || '🎵'} Bilingual Lyrics
                              </Text>
                            </View>

                            <View style={[styles.sermonMn, { backgroundColor: iconPillBg }]}>
                              <Volume2 size={14} color={titleColor} />
                            </View>
                          </View>
                        </View>
                      </TouchableOpacity>

                      {/* Dashed divider between song cards */}
                      <View style={styles.sermonCardDivider}>
                        <Svg width="100%" height={2}>
                          <Path
                            d="M 0,1 L 1200,1"
                            stroke={dividerColor}
                            strokeWidth={1.5}
                            strokeDasharray="6, 5"
                          />
                        </Svg>
                      </View>
                    </View>
                  );
                })
              ))}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function EmptyCategory({
  icon,
  title,
  textPrimary,
  textSecondary,
  cardBg,
  border,
}: {
  icon: React.ReactNode;
  title: string;
  textPrimary: string;
  textSecondary: string;
  cardBg: string;
  border: string;
}) {
  return (
    <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
      {icon}
      <Text style={[styles.emptyTitle, { color: textPrimary }]}>{title}</Text>
      <Text style={[styles.emptySub, { color: textSecondary }]}>Check back soon for updated Kids Ministry material.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnBare: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    padding: 0,
  },
  scroll: {
    padding: 16,
    gap: 10,
    paddingBottom: 32,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    gap: 12,
  },
  lightShadow: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  thumbBox: {
    width: 50,
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  storyDecorRingA: {
    position: 'absolute',
    right: -18,
    bottom: -28,
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1.5,
  },
  storyDecorRingB: {
    position: 'absolute',
    right: 18,
    bottom: -44,
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1.5,
  },
  pastelStoryCardContainer: {
    height: 108,
    borderRadius: 20,
    position: 'relative',
    marginBottom: 16,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  pastelStoryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pastelStoryThumbSquare: {
    width: 52,
    height: 52,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1.5,
    overflow: 'hidden',
    flexShrink: 0,
  },
  storyFallbackHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  pastelStoryInfoCol: {
    flex: 1,
    justifyContent: 'center',
    gap: 1.5,
    paddingRight: 10,
  },
  pastelStoryEyebrow: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
    letterSpacing: 0.15,
  },
  pastelStoryTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 18,
  },
  pastelTimeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3.5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    marginTop: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  pastelTimeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0F172A',
  },
  pastelStoryBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 56,
  },
  pastelStoryFooterTag: {
    fontSize: 13,
  },
  pastelActionCircleNest: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 3,
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  itemSubTe: {
    fontSize: 12,
    marginTop: 2,
  },
  itemMeta: {
    fontSize: 11,
    marginTop: 3,
  },
  actionPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  actionPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  playCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonWeekHighlightText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.3,
  },
  lessonActivePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#059669',
    marginLeft: 6,
  },
  lessonActivePillText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
    color: '#FFFFFF',
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 32,
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
  },
  quizChallengeCard: {
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  quizCardInner: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
  },
  quizCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quizScriptureTextNormal: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    letterSpacing: 0.15,
  },
  quizBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  quizThumbSquare: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1.5,
    overflow: 'hidden',
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quizFallbackHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  quizInfoCol: {
    flex: 1,
    justifyContent: 'center',
    gap: 3,
  },
  quizStarMiniPill: {
    paddingHorizontal: 7.5,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
    flexShrink: 0,
    alignSelf: 'flex-start',
  },
  quizStarMiniText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#B45309',
  },
  quizCardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 18.5,
  },
  quizCardSubTe: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
    marginTop: -1,
  },
  quizBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  quizMetricsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  quizMetricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  quizMetricText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0F172A',
  },
  startQuizCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  startQuizCtaText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  // ── EXACT SERMONS SCREEN FOLDER-TAB DESIGN FOR ACTION SONGS ──
  sermonItem: {
    paddingVertical: 8,
  },
  sermonTabRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  sermonTab: {
    paddingTop: 8,
    paddingBottom: 7,
    paddingHorizontal: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  sermonTabTxt: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  sermonDurTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 8,
    paddingBottom: 6,
  },
  sermonDurTxt: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  sermonCard: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    padding: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  sermonR1: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sermonTh: {
    width: 94,
    height: 64,
    borderRadius: 8,
    overflow: 'hidden',
  },
  sermonPlayDot: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -12,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sermonPlayTriangle: {
    marginLeft: 2,
    borderLeftWidth: 24 * 0.38,
    borderTopWidth: 24 * 0.23,
    borderBottomWidth: 24 * 0.23,
    borderLeftColor: '#FFFFFF',
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  sermonTi: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sermonTe: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 1,
  },
  sermonSp: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  sermonVs: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  sermonMn: {
    alignSelf: 'center',
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sermonCardDivider: {
    marginTop: 18,
    width: '100%',
    height: 2,
    overflow: 'hidden',
  },
});
