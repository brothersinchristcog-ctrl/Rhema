import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  Platform,
} from 'react-native';
import {
  ArrowLeft,
  Lock,
  Check,
  Play,
  Star,
  Award,
  Globe,
  Sparkles,
  Crown,
  BookOpen,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { QuizDifficulty, MemberCategoryProgress } from '../../types/Quiz';
import { BibleQuizBank } from '../../services/BibleQuizBank';
import { QUIZ_CATEGORIES } from '../../constants/BibleQuizCategories';
import { useAuth } from '../../context/AuthContext';
import { useChurch } from '../../context/ChurchContext';
import { useQuizLanguage } from '../../context/QuizLanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdminTheme, createAdminThemedStyles } from '../../utils/adminThemeHelper';
import { getQuizStrings } from '../../constants/BibleQuizTranslations';
import { CachedImage } from '../../components/CachedImage';
import QuizLanguageModal from './QuizLanguageModal';
import QuizAlertModal from './QuizAlertModal';

export default function BibleQuizStagesScreen() {
  const { isDark: _adminIsDark, colors: adminColors, screenBg, cardSurface, secondarySurface, primaryText, secondaryText, borderColor: adminBorderColor, appFontFamily, barStyle, scaleFont } = useAdminTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();
  const { activeChurch } = useChurch();
  const { quizLanguage } = useQuizLanguage();
  const { isDark } = useTheme();

  const category: string = route?.params?.category || 'Family';
  const categoryTitleParam: string = route?.params?.categoryTitle || category;
  const routeImage: string = route?.params?.categoryImage || '';
  const categoryObj = QUIZ_CATEGORIES.find(
    (c) => c.id.toLowerCase() === category.toLowerCase() || c.name.toLowerCase() === category.toLowerCase()
  );
  const categoryImage: string = routeImage || categoryObj?.imageUrl || 'https://images.unsplash.com/photo-1511895426328-dc8714191300?w=800';
  const difficulty: QuizDifficulty = route?.params?.difficulty || 'easy';

  const [progress, setProgress] = useState<MemberCategoryProgress | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [langModalVisible, setLangModalVisible] = useState<boolean>(false);
  const [lockedModal, setLockedModal] = useState<{
    visible: boolean;
    levelNumber: number;
  }>({
    visible: false,
    levelNumber: 1,
  });

  const totalLevels = 30;
  const ui = getQuizStrings(quizLanguage);
  const categoryDisplayName = ui.categories[category] || categoryTitleParam;

  // Difficulty display config
  const difficultyConfig = {
    easy:   { label: ui.easy,   color: '#3b82f6', gradientColors: ['#1d4ed8', '#3b82f6'] as [string, string] },
    medium: { label: ui.medium, color: '#f59e0b', gradientColors: ['#b45309', '#f59e0b'] as [string, string] },
    hard:   { label: ui.hard,   color: '#10b981', gradientColors: ['#064e3b', '#10b981'] as [string, string] },
  };
  const diffCfg = difficultyConfig[difficulty];

  const loadProgress = async () => {
    try {
      if (!progress) setLoading(true);
      const data = await BibleQuizBank.getMemberCategoryProgress(
        user?.uid || 'guest',
        category,
        difficulty,
        activeChurch?.id
      );
      setProgress(data);
    } catch (e) {
      console.warn('Error loading level progress:', e);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadProgress();
    }, [category, difficulty, user?.uid, activeChurch?.id])
  );

  const handleSelectLevel = (lvlNum: number) => {
    const isUnlocked = BibleQuizBank.isLevelUnlocked(lvlNum, progress);
    if (!isUnlocked) {
      setLockedModal({ visible: true, levelNumber: lvlNum });
      return;
    }
    navigation.navigate('BibleQuizPlayer', {
      category,
      difficulty,
      level: lvlNum,
      categoryTitle: categoryDisplayName,
    });
  };

  const unlockedLevel = progress?.unlockedLevel || 1;
  const completedCount = Object.keys(progress?.completedLevels || {}).length;
  const completionPercent = Math.round((completedCount / totalLevels) * 100);

  const stages = [
    {
      id: 'foundation',
      title: ui.stage1,
      subTitle: quizLanguage === 'te' ? 'ప్రాథమిక వాక్య సత్యాలు' : 'Scripture Foundations',
      range: '01 - 10',
      start: 1,
      end: 10,
      icon: BookOpen,
    },
    {
      id: 'growth',
      title: ui.stage2,
      subTitle: quizLanguage === 'te' ? 'ఆత్మీయ జ్ఞానాభివృద్ధి' : 'Spiritual Growth',
      range: '11 - 20',
      start: 11,
      end: 20,
      icon: Sparkles,
    },
    {
      id: 'mastery',
      title: ui.stage3,
      subTitle: quizLanguage === 'te' ? 'పరిపూర్ణ లేఖన సాధన' : 'Scripture Mastery',
      range: '21 - 30',
      start: 21,
      end: 30,
      icon: Crown,
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={screenBg} />

      {/* ── Screen Header: Circular Back, Centered Title, Language Selector ── */}
      <View
        style={[
          styles.headerRow,
          {
            paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 44 : 28) + 8,
            backgroundColor: isDark ? '#000000' : '#FFFFFF',
            borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#CBD5E1',
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.circularBtn,
            {
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#E2E8F0',
            },
          ]}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.8}
        >
          <ArrowLeft size={20} color={isDark ? '#FFFFFF' : '#000000'} strokeWidth={2.4} />
        </TouchableOpacity>

        <View style={styles.headerTitleWrap} pointerEvents="none">
          <Text
            style={[
              styles.headerTitleText,
              { color: isDark ? '#FFFFFF' : '#0F172A' },
            ]}
            numberOfLines={1}
          >
            {categoryDisplayName}
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.circularBtn,
            {
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#E2E8F0',
            },
          ]}
          onPress={() => setLangModalVisible(true)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.8}
        >
          <Globe size={18} color={isDark ? '#FFFFFF' : '#000000'} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 24 }}
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Hero Section ─────────────────────────────────────── */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: cardSurface,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : adminBorderColor,
            },
          ]}
        >
          <View style={styles.heroTopRow}>
            <View
              style={[
                styles.heroThumbWrap,
                {
                  backgroundColor: secondarySurface,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : adminBorderColor,
                },
              ]}
            >
              <CachedImage
                source={{
                  uri: categoryImage || 'https://images.unsplash.com/photo-1511895426328-dc8714191300?w=800',
                }}
                style={styles.heroThumbImg}
                resizeMode="cover"
              />
            </View>

            <View style={styles.heroHeaderContent}>
              <View style={styles.heroBadgeRow}>
                <View
                  style={[
                    styles.heroPillQuiz,
                    {
                      backgroundColor: isDark ? 'rgba(56, 189, 248, 0.14)' : '#EFF6FF',
                      borderColor: isDark ? 'rgba(56, 189, 248, 0.3)' : '#BFDBFE',
                    },
                  ]}
                >
                  <BookOpen size={11} color={isDark ? '#38BDF8' : '#2563EB'} />
                  <Text
                    style={[
                      styles.heroPillQuizTxt,
                      { color: isDark ? '#38BDF8' : '#2563EB' },
                    ]}
                  >
                    {ui.quizTitle.toUpperCase()}
                  </Text>
                </View>

                <View
                  style={[
                    styles.heroDiffBadge,
                    { backgroundColor: `${diffCfg.color}18` },
                  ]}
                >
                  <Text style={[styles.heroDiffTxt, { color: diffCfg.color }]}>
                    {diffCfg.label.toUpperCase()}
                  </Text>
                </View>

                <View
                  style={[
                    styles.heroPillTrophy,
                    {
                      backgroundColor: isDark ? 'rgba(251, 191, 36, 0.14)' : '#FEF3C7',
                      borderColor: isDark ? 'rgba(251, 191, 36, 0.3)' : '#FDE68A',
                    },
                  ]}
                >
                  <Award size={11} color={isDark ? '#FBBF24' : '#B45309'} />
                  <Text
                    style={[
                      styles.heroPillTrophyTxt,
                      { color: isDark ? '#FBBF24' : '#B45309' },
                    ]}
                  >
                    {completionPercent}% {ui.completed}
                  </Text>
                </View>
              </View>

              <Text style={[styles.heroTitle, { color: primaryText }]} numberOfLines={2}>
                {categoryDisplayName}
              </Text>
            </View>
          </View>

          <Text style={[styles.heroSub, { color: secondaryText }]}>
            {quizLanguage === 'te'
              ? '30 స్థాయిల ద్వారా దేవుని వాక్యాన్ని ధ్యానిస్తూ ముందుకు సాగండి.'
              : 'Journey through 30 levels of faith & Scripture knowledge.'}
          </Text>

          {/* Progress bar */}
          <View
            style={[
              styles.heroProgressTrack,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#E2E8F0',
              },
            ]}
          >
            <LinearGradient
              colors={diffCfg.gradientColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.heroProgressFill, { width: `${Math.max(4, completionPercent)}%` }]}
            />
          </View>
          <View style={styles.heroProgressMetaRow}>
            <Text style={[styles.heroProgressTxt, { color: primaryText }]}>
              {ui.level} {unlockedLevel} / {totalLevels}
            </Text>
            <Text style={[styles.heroProgressSubTxt, { color: secondaryText }]}>
              {completedCount}/{totalLevels} {ui.passed}
            </Text>
          </View>
        </View>

        {/* Stage section label */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: primaryText }]}>
            {quizLanguage === 'te' ? 'దశలు ఎంచుకోండి' : 'Select Stage'}
          </Text>
          <View style={[styles.totalBadge, { backgroundColor: secondarySurface }]}>
            <Text style={[styles.totalBadgeTxt, { color: secondaryText }]}>
              {completedCount}/{totalLevels} {ui.done}
            </Text>
          </View>
        </View>

        {/* Loading or Stages Grid */}
        {loading && !progress ? (
          <View style={styles.centerLoading}>
            <ActivityIndicator size="large" color={diffCfg.color} />
            <Text style={[styles.loadingTxt, { color: secondaryText }]}>
              {quizLanguage === 'te' ? 'స్థాయిలు లోడ్ అవుతున్నాయి...' : 'Loading levels...'}
            </Text>
          </View>
        ) : (
          <View style={styles.stagesWrap}>
            {stages.map((stage, stageIdx) => {
              const stageLevels = Array.from(
                { length: stage.end - stage.start + 1 },
                (_, i) => stage.start + i
              );
              const stageCompletedCount = stageLevels.filter(
                (lNum) => Boolean(progress?.completedLevels?.[lNum])
              ).length;
              const stageAllDone = stageCompletedCount === stageLevels.length;
              const stagePercent = Math.round((stageCompletedCount / stageLevels.length) * 100);
              const StageIcon = stage.icon;

              // The next playable level in this stage (first unlocked level that is not completed)
              const stageActiveLevel = stageLevels.find(
                (lNum) => BibleQuizBank.isLevelUnlocked(lNum, progress) && !progress?.completedLevels?.[lNum]
              );

              // Per-stage accent styling
              const stageAccent = stageIdx === 0
                ? {
                    glow: '#3b82f6',
                    glowSub: '#60a5fa',
                    gradient: ['#1e40af', '#2563eb', '#3b82f6'] as [string, string, string],
                    headerTint: isDark ? 'rgba(37, 99, 235, 0.14)' : 'rgba(37, 99, 235, 0.08)',
                  }
                : stageIdx === 1
                ? {
                    glow: '#10b981',
                    glowSub: '#34d399',
                    gradient: ['#065f46', '#059669', '#10b981'] as [string, string, string],
                    headerTint: isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.08)',
                  }
                : {
                    glow: '#f59e0b',
                    glowSub: '#fbbf24',
                    gradient: ['#854d0e', '#d97706', '#f59e0b'] as [string, string, string],
                    headerTint: isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.08)',
                  };

              return (
                <View
                  key={stage.id}
                  style={[
                    styles.stageCard,
                    {
                      backgroundColor: cardSurface,
                      borderColor: stageAllDone
                        ? (isDark ? 'rgba(16, 185, 129, 0.5)' : '#10b981')
                        : (isDark ? stageAccent.glow + '40' : stageAccent.glow + '55'),
                    },
                  ]}
                >
                  {/* Stage Card Header — Refined & Cohesive */}
                  <View
                    style={[
                      styles.stageHeaderClean,
                      { backgroundColor: stageAccent.headerTint },
                    ]}
                  >
                    {/* Left: Stage Icon Squircle */}
                    <LinearGradient
                      colors={stageAccent.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.stageIconSquircle}
                    >
                      <StageIcon size={18} color="#ffffff" />
                    </LinearGradient>

                    {/* Center: Stage Info */}
                    <View style={styles.stageInfoCol}>
                      <Text style={[styles.stageTagMini, { color: stageAccent.glowSub }]}>
                        STAGE {String(stageIdx + 1).padStart(2, '0')}
                      </Text>
                      <Text style={[styles.stageTitleTxt, { color: primaryText }]} numberOfLines={1}>
                        {stage.title}
                      </Text>
                      <Text style={[styles.stageSubTxt, { color: secondaryText }]} numberOfLines={1}>
                        {`${stage.subTitle} · ${stage.range}`}
                      </Text>
                    </View>

                    {/* Right: Progress Badge */}
                    <View
                      style={[
                        styles.stageStatusBadge,
                        stageAllDone
                          ? { backgroundColor: 'rgba(16, 185, 129, 0.18)', borderColor: '#10b981' }
                          : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9', borderColor: stageAccent.glow + '40' },
                      ]}
                    >
                      {stageAllDone ? (
                        <Check size={11} color="#10b981" strokeWidth={3} />
                      ) : null}
                      <Text
                        style={[
                          styles.stageStatusBadgeTxt,
                          {
                            color: stageAllDone
                              ? '#10b981'
                              : (primaryText),
                          },
                        ]}
                      >
                        {stageAllDone
                          ? (quizLanguage === 'te' ? 'పూర్తయింది' : 'Completed')
                          : `${stageCompletedCount}/${stageLevels.length}`}
                      </Text>
                    </View>
                  </View>

                  {/* Slim Glowing Progress Divider */}
                  <View style={[styles.stageProgressDivider, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#e2e8f0' }]}>
                    <View
                      style={[
                        styles.stageProgressDividerFill,
                        {
                          width: `${Math.max(stagePercent > 0 ? 5 : 0, stagePercent)}%`,
                          backgroundColor: stageAllDone ? '#10b981' : stageAccent.glow,
                        },
                      ]}
                    />
                  </View>

                  {/* Card Body: 5x2 Levels Grid */}
                  <View style={styles.stageBody}>
                    <View style={styles.levelsGrid}>
                      {stageLevels.map((levelNum) => {
                        const isUnlocked = BibleQuizBank.isLevelUnlocked(levelNum, progress);
                        const completedData = progress?.completedLevels?.[levelNum];
                        const isCompleted = Boolean(completedData);
                        const isCurrent = isUnlocked && !isCompleted && levelNum === stageActiveLevel;
                        const paddedNum = levelNum < 10 ? `0${levelNum}` : `${levelNum}`;

                        return (
                          <TouchableOpacity
                            key={levelNum}
                            style={[
                              styles.levelCard,
                              isCompleted && [
                                styles.levelCardCompleted,
                                {
                                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5',
                                  borderColor: isDark ? 'rgba(16, 185, 129, 0.45)' : '#10B981',
                                },
                              ],
                              isCurrent && [
                                styles.levelCardCurrent,
                                {
                                  backgroundColor: isDark
                                    ? `${stageAccent.glow}26`
                                    : `${stageAccent.glow}18`,
                                  borderColor: stageAccent.glow,
                                  shadowColor: stageAccent.glow,
                                },
                              ],
                              !isUnlocked && [
                                styles.levelCardLocked,
                                {
                                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
                                  borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : '#e2e8f0',
                                },
                              ],
                            ]}
                            onPress={() => handleSelectLevel(levelNum)}
                            activeOpacity={isUnlocked ? 0.75 : 0.85}
                          >
                            {isCompleted ? (
                              <View style={styles.levelCardInner}>
                                <View style={styles.completedBadgeWrap}>
                                  <Check size={10} color="#10B981" strokeWidth={3} />
                                </View>
                                <Text style={[styles.levelNumTxt, { color: isDark ? '#34d399' : '#059669' }]}>
                                  {paddedNum}
                                </Text>
                                <View style={styles.starRow}>
                                  {Array.from({ length: completedData?.stars || 1 }).map((_, sIdx) => (
                                    <Star key={sIdx} size={6} color="#fbbf24" fill="#fbbf24" />
                                  ))}
                                </View>
                              </View>
                            ) : isCurrent ? (
                              <View style={styles.levelCardInner}>
                                <View style={[styles.currentPlayIconCircle, { backgroundColor: stageAccent.glow }]}>
                                  <Play size={9} color="#ffffff" fill="#ffffff" style={{ marginLeft: 1 }} />
                                </View>
                                <Text style={[styles.levelNumTxt, { color: stageAccent.glow, fontWeight: '900' }]}>
                                  {paddedNum}
                                </Text>
                                <View style={[styles.playBadgePill, { backgroundColor: stageAccent.glow }]}>
                                  <Text style={styles.playBadgeTxt}>{ui.play}</Text>
                                </View>
                              </View>
                            ) : (
                              <View style={styles.levelCardInner}>
                                <Lock size={12} color={isDark ? '#475569' : '#94a3b8'} strokeWidth={2.2} />
                                <Text style={[styles.lockedNumTxt, { color: isDark ? '#475569' : '#94a3b8' }]}>
                                  {paddedNum}
                                </Text>
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Language Modal */}
      <QuizLanguageModal
        visible={langModalVisible}
        onClose={() => setLangModalVisible(false)}
      />

      {/* Level Locked Alert */}
      <QuizAlertModal
        visible={lockedModal.visible}
        type="locked"
        badgeText={ui.locked.toUpperCase()}
        title={`${ui.level} ${lockedModal.levelNumber} ${ui.locked}`}
        message={ui.levelLockedMsg(lockedModal.levelNumber - 1, lockedModal.levelNumber)}
        highlightText={ui.passRequirement}
        highlightIcon="star"
        primaryBtnText="OK"
        onPrimary={() => setLockedModal((prev) => ({ ...prev, visible: false }))}
        onClose={() => setLockedModal((prev) => ({ ...prev, visible: false }))}
      />
    </View>
  );
}

const styles = createAdminThemedStyles(StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1.5,
    zIndex: 10,
  },
  circularBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  headerTitleText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  scrollArea: {
    flex: 1,
  },
  heroCard: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  heroThumbWrap: {
    width: 56,
    height: 56,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    marginRight: 14,
  },
  heroThumbImg: {
    width: '100%',
    height: '100%',
  },
  heroHeaderContent: {
    flex: 1,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  heroPillQuiz: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 7,
    borderWidth: 0.5,
  },
  heroPillQuizTxt: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroDiffBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  heroDiffTxt: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  heroPillTrophy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 7,
    borderWidth: 0.5,
  },
  heroPillTrophyTxt: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
  },
  heroSub: {
    fontSize: 13.5,
    marginBottom: 14,
    lineHeight: 20,
  },
  heroProgressTrack: {
    height: 6,
    borderRadius: 3,
    width: '100%',
    overflow: 'hidden',
    marginBottom: 8,
  },
  heroProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  heroProgressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroProgressTxt: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroProgressSubTxt: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  totalBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  totalBadgeTxt: {
    fontSize: 11,
    fontWeight: '600',
  },
  centerLoading: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingTxt: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
  },
  stagesWrap: {
    marginHorizontal: 16,
    gap: 16,
  },
  stageCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
  stageHeaderClean: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  stageIconSquircle: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  stageInfoCol: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  stageTagMini: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 1,
  },
  stageTitleTxt: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  stageSubTxt: {
    fontSize: 11,
    marginTop: 2,
  },
  stageStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  stageStatusBadgeTxt: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  stageProgressDivider: {
    height: 3,
    width: '100%',
    overflow: 'hidden',
  },
  stageProgressDividerFill: {
    height: '100%',
  },
  stageBody: {
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  levelsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  levelCard: {
    width: '18%',
    height: 62,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelCardCompleted: {
    borderWidth: 1.5,
  },
  levelCardCurrent: {
    borderWidth: 2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 4,
  },
  levelCardLocked: {
    borderWidth: 1,
  },
  levelCardInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  completedBadgeWrap: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#d1fae5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  currentPlayIconCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  levelNumTxt: {
    fontSize: 12,
    fontWeight: '800',
  },
  starRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  playBadgePill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
    marginTop: 2,
  },
  playBadgeTxt: {
    fontSize: 7,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  lockedNumTxt: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
}));
