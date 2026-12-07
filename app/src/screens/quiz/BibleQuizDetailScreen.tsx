import React, { useEffect, useState, useCallback } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Award,
  CheckCircle,
  AlertCircle,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  ChevronRight,
  Check,
  Globe,
  Lock,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { BibleQuiz, QuizAttempt } from '../../types/Quiz';
import { QuizService } from '../../services/QuizService';
import { useAuth } from '../../context/AuthContext';
import { useChurch } from '../../context/ChurchContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdminTheme, createAdminThemedStyles } from '../../utils/adminThemeHelper';
import { useQuizLanguage } from '../../context/QuizLanguageContext';
import { getInstantMemory, makeScopedCacheKey, writeInstantCache } from '../../utils/instantCache';
import QuizLanguageModal from './QuizLanguageModal';
import { getQuizStrings } from '../../constants/BibleQuizTranslations';
import {
  getLocalizedDailyQuizTitle,
  getLocalizedDailyQuizDescription,
} from '../../constants/DailyQuizTranslations';
import {
  isQuizScheduledLocked,
  formatQuizTime,
  getQuizUnlockStatusText,
  sanitizeQuizDescription,
} from '../../utils/QuizScheduleUtils';
import QuizAlertModal from './QuizAlertModal';

export default function BibleQuizDetailScreen() {
  const { isDark: _adminIsDark, colors: adminColors, screenBg, cardSurface, secondarySurface, primaryText, secondaryText, borderColor: adminBorderColor, appFontFamily, barStyle, scaleFont } = useAdminTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();
  const { churchId: contextChurchId, activeChurch } = useChurch();
  const { isDark } = useTheme();
  const { quizLanguage, quizLanguageOption } = useQuizLanguage();
  const [langModalVisible, setLangModalVisible] = useState<boolean>(false);
  const [lockedAlertVisible, setLockedAlertVisible] = useState<boolean>(false);

  const passedQuiz: BibleQuiz | undefined = route?.params?.quiz;
  const targetQuizId: string | undefined =
    route?.params?.quizId ||
    route?.params?.id ||
    route?.params?.relatedId ||
    passedQuiz?.id;
  const targetChurchId: string | undefined =
    route?.params?.churchId ||
    passedQuiz?.churchId ||
    activeChurch?.id ||
    contextChurchId ||
    undefined;
  const detailCacheKey = targetQuizId
    ? makeScopedCacheKey('quiz_detail_v1', targetChurchId, user?.uid, `${targetQuizId}_${quizLanguage}`)
    : null;
  const initialDetailCache = detailCacheKey
    ? getInstantMemory<{ quiz: BibleQuiz; priorAttempt: QuizAttempt | null }>(detailCacheKey)
    : null;

  const [loadedQuiz, setLoadedQuiz] = useState<BibleQuiz | null>(passedQuiz || initialDetailCache?.quiz || null);
  const quiz = loadedQuiz || passedQuiz;
  const [priorAttempt, setPriorAttempt] = useState<QuizAttempt | null>(initialDetailCache?.priorAttempt || null);
  const [loading, setLoading] = useState<boolean>(!passedQuiz && !initialDetailCache?.quiz && Boolean(targetQuizId));
  const [notFound, setNotFound] = useState<boolean>(false);
  const [now, setNow] = useState<Date>(() => new Date());

  // Strict lock check: Locked until scheduledDate & scheduledTime arrives
  const isScheduledLocked = isQuizScheduledLocked(quiz, now);

  // Live timer runs ONLY when the quiz is actually locked waiting for its scheduled start time
  useEffect(() => {
    if (!isScheduledLocked) return;
    const timer = setInterval(() => {
      setNow(new Date());
    }, 5000);
    return () => clearInterval(timer);
  }, [isScheduledLocked]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      if (passedQuiz) {
        if (quizLanguage && quizLanguage !== 'en') {
          QuizService.localizeQuiz(passedQuiz, quizLanguage)
            .then(loc => {
              if (isMounted) {
                setLoadedQuiz(loc);
                setNotFound(false);
                setLoading(false);
              }
            })
            .catch(() => {
              if (isMounted) {
                setLoadedQuiz(passedQuiz);
                setNotFound(false);
                setLoading(false);
              }
            });
        } else {
          setLoadedQuiz(passedQuiz);
          setNotFound(false);
          setLoading(false);
        }
        if (user?.uid && targetQuizId) {
          QuizService.getUserQuizAttempt(user.uid, targetQuizId, targetChurchId || passedQuiz?.churchId)
            .then((attempt) => {
              if (isMounted) setPriorAttempt(attempt);
              if (detailCacheKey) {
                writeInstantCache(detailCacheKey, { quiz: passedQuiz, priorAttempt: attempt }).catch(() => { });
              }
            })
            .catch(() => { });
        }
      } else if (targetQuizId) {
        loadQuizDetail(0);
      }
      return () => { isMounted = false; };
    }, [targetQuizId, targetChurchId, user?.uid, quizLanguage, passedQuiz])
  );

  const loadQuizDetail = async (retryCount = 0) => {
    try {
      if (!targetQuizId) {
        if (!quiz && !passedQuiz) setNotFound(true);
        setLoading(false);
        return;
      }
      setNotFound(false);
      if (!quiz && !passedQuiz) setLoading(true);

      let q = await QuizService.getQuizById(targetQuizId, targetChurchId, quizLanguage);
      // Fallback: If not found with targetChurchId, attempt searching without church restriction
      if (!q) {
        q = await QuizService.getQuizById(targetQuizId, undefined, quizLanguage);
      }
      if (q && quizLanguage && quizLanguage !== 'en') {
        q = await QuizService.localizeQuiz(q, quizLanguage);
      }

      // If still not found and retryCount < 2, wait 500ms and retry (absorbs Firestore write sync latency on immediate notification click)
      if (!q && retryCount < 2) {
        await new Promise(resolve => setTimeout(resolve, 500));
        return loadQuizDetail(retryCount + 1);
      }

      if (q) {
        setLoadedQuiz(q);
        setNotFound(false);
        let attempt: QuizAttempt | null = null;
        if (user?.uid) {
          attempt = await QuizService.getUserQuizAttempt(user.uid, targetQuizId, targetChurchId || q?.churchId);
          setPriorAttempt(attempt);
        }
        if (detailCacheKey) {
          writeInstantCache(detailCacheKey, { quiz: q, priorAttempt: attempt }).catch(() => { });
        }
      } else if (!quiz && !passedQuiz) {
        setNotFound(true);
      }
    } catch (e) {
      console.error('[BibleQuizDetailScreen] Error loading quiz:', e);
      if (retryCount < 2) {
        await new Promise(resolve => setTimeout(resolve, 500));
        return loadQuizDetail(retryCount + 1);
      }
      if (!quiz && !passedQuiz) setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: screenBg }]}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={[styles.loadingTxt, { color: secondaryText }]}>
          Loading quiz details...
        </Text>
      </View>
    );
  }

  if (notFound || !quiz) {
    return (
      <View style={[styles.container, styles.center, { padding: 24, backgroundColor: screenBg }]}>
        <View style={styles.errorIconBox}>
          <AlertCircle size={36} color="#DC2626" />
        </View>
        <Text style={[styles.errorTitle, { color: primaryText }]}>
          Quiz Unavailable
        </Text>
        <Text style={[styles.errorSubtitle, { color: secondaryText }]}>
          This quiz could not be loaded or may have been removed.
        </Text>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          <TouchableOpacity
            style={[styles.errorBtn, { backgroundColor: '#2563eb', paddingHorizontal: 20 }]}
            onPress={() => {
              setNotFound(false);
              setLoading(true);
              loadQuizDetail();
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.errorBtnTxt}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.errorBtn}
            onPress={() => {
              if (navigation.canGoBack()) {
                navigation.goBack();
              } else {
                navigation.navigate('ChurchQuizzes');
              }
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.errorBtnTxt}>Back to Quizzes</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Difficulty style config (clean & modern, zero emojis)
  const isEasy = quiz.difficulty === 'easy';
  const isMedium = quiz.difficulty === 'medium';
  const diffColor = isEasy ? '#10b981' : isMedium ? '#f59e0b' : '#3b82f6';
  const diffLabel = quiz.difficulty ? quiz.difficulty.toUpperCase() : 'MEDIUM';

  const totalQuestionsCount = quiz.totalQuestions || quiz.questions?.length || 10;
  const marksPerQuestion = quiz.marksPerQuestion || 1;
  const passingScore = quiz.passPercentage || 70;
  const isTimed = quiz.timeLimitMinutes && quiz.timeLimitMinutes > 0;

  const handleStartQuiz = () => {
    if (isScheduledLocked) {
      setLockedAlertVisible(true);
      return;
    }
    navigation.navigate('BibleQuizPlayer', {
      quizId: quiz.id,
      churchId: quiz.churchId || targetChurchId,
      category: quiz.category,
      difficulty: quiz.difficulty,
      categoryTitle: quiz.title,
    });
  };

  const handleViewResults = () => {
    if (priorAttempt) {
      navigation.navigate('BibleQuizResult', { attempt: priorAttempt, quiz });
    }
  };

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

        <View style={styles.headerTitleWrap}>
          <Text
            style={[
              styles.headerTitleText,
              { color: isDark ? '#FFFFFF' : '#0F172A' },
            ]}
            numberOfLines={1}
          >
            Quiz Details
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
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 24) + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Hero Overview Card ─────────────────────────────────── */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: cardSurface,
              borderColor: adminBorderColor,
            },
          ]}
        >
          {/* Top Badge Row */}
          <View style={styles.badgeRow}>
            {Boolean(quiz.category) && (
              <View style={[styles.categoryBadge, isDark && { backgroundColor: '#1e293b' }]}>
                <Text style={[styles.categoryBadgeTxt, isDark && { color: '#cbd5e1' }]}>
                  {quiz.category}
                </Text>
              </View>
            )}
            <View style={[styles.diffBadge, { backgroundColor: `${diffColor}18` }]}>
              <Text style={[styles.diffBadgeTxt, { color: diffColor }]}>{diffLabel}</Text>
            </View>
            {quiz.language && quiz.language !== 'en' && (
              <View style={[styles.langBadge, isDark && { backgroundColor: '#1e293b' }]}>
                <Text style={styles.langBadgeTxt}>{quiz.language.toUpperCase()}</Text>
              </View>
            )}
            {Boolean(priorAttempt) && (
              <View style={styles.completedHeroBadge}>
                <CheckCircle size={11} color="#10b981" />
                <Text style={styles.completedHeroBadgeTxt}>Completed</Text>
              </View>
            )}
            {isScheduledLocked && (
              <View style={[styles.langBadge, { backgroundColor: '#DBEAFE' }]}>
                <Clock size={11} color="#2563eb" />
                <Text style={[styles.langBadgeTxt, { color: '#2563eb' }]}>SCHEDULED</Text>
              </View>
            )}
          </View>

          {/* Quiz Title */}
          {(() => {
            const isDaily = Boolean(quiz?.isDailyQuiz || quiz?.id?.startsWith('daily_') || quiz?.category?.toLowerCase() === 'daily quiz');
            const dStr = quiz?.dailyDate || quiz?.scheduledDate || (quiz?.id?.startsWith('daily_quiz_') ? quiz.id.replace('daily_quiz_', '') : '') || (quiz?.id?.startsWith('daily_') ? quiz.id.replace('daily_', '') : '');
            const titleTxt = isDaily && dStr
              ? getLocalizedDailyQuizTitle(dStr, quizLanguage)
              : (quiz?.translations?.[quizLanguage]?.title || quiz?.title || 'Bible Quiz');
            const descTxt = isDaily && dStr
              ? getLocalizedDailyQuizDescription(dStr, quizLanguage)
              : sanitizeQuizDescription(
                  quiz?.translations?.[quizLanguage]?.description || quiz?.description
                ) ||
                'Test and deepen your understanding of scripture with this curated Bible quiz. Study with prayer and devotion.';

            return (
              <>
                <Text style={[styles.quizTitle, { color: primaryText }]}>
                  {titleTxt}
                </Text>
                <Text style={[styles.quizDesc, { color: secondaryText }]}>
                  {descTxt}
                </Text>
              </>
            );
          })()}

          {/* Scripture Focus Pill if configured */}
          {Boolean(quiz.book) && (
            <View style={[styles.scriptureFocusRow, isDark && { backgroundColor: 'rgba(124, 58, 237, 0.15)', borderColor: 'rgba(124, 58, 237, 0.3)' }]}>
              <BookOpen size={15} color="#8b5cf6" />
              <Text style={styles.scriptureFocusTxt}>
                Focus: {quiz.book}{' '}
                {quiz.chapterStart
                  ? `Chapters ${quiz.chapterStart}${quiz.chapterEnd ? `–${quiz.chapterEnd}` : ''}`
                  : ''}
              </Text>
            </View>
          )}

          {/* Scheduled Availability Alert Box */}
          {isScheduledLocked && (
            <View style={styles.scheduledBannerBox}>
              <Clock size={16} color="#2563eb" />
              <Text style={styles.scheduledBannerTxt}>
                Scheduled Quiz: Automatically unlocks for congregation members on{' '}
                <Text style={{ fontWeight: '700' }}>{quiz.scheduledDate}</Text>
                {quiz.scheduledTime ? ` at ${formatQuizTime(quiz.scheduledTime, quiz.scheduledDate, now)}` : ''}.
              </Text>
            </View>
          )}
        </View>

        {/* ─── Celebratory Completion Summary (if taken) ──────────── */}
        {priorAttempt && (
          <View
            style={[
              styles.attemptCard,
              {
                backgroundColor: priorAttempt.passed
                  ? isDark
                    ? 'rgba(16, 185, 129, 0.12)'
                    : '#ecfdf5'
                  : isDark
                    ? 'rgba(245, 158, 11, 0.12)'
                    : '#fffbeb',
                borderColor: priorAttempt.passed
                  ? isDark
                    ? 'rgba(16, 185, 129, 0.3)'
                    : '#a7f3d0'
                  : isDark
                    ? 'rgba(245, 158, 11, 0.3)'
                    : '#fde68a',
              },
            ]}
          >
            <View style={styles.attemptTopRow}>
              <View
                style={[
                  styles.attemptIconBox,
                  { backgroundColor: priorAttempt.passed ? '#10b981' : '#f59e0b' },
                ]}
              >
                <Award size={18} color="#ffffff" />
              </View>

              <View style={styles.attemptInfoCol}>
                <View style={styles.attemptHeadingRow}>
                  <Text style={[styles.attemptTitle, { color: primaryText }]}>
                    Previous Score: {priorAttempt.score}/{priorAttempt.totalMarks} ({priorAttempt.percentage}%)
                  </Text>
                  <View
                    style={[
                      styles.passStatusPill,
                      { backgroundColor: priorAttempt.passed ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.passStatusTxt,
                        { color: priorAttempt.passed ? '#059669' : '#d97706' },
                      ]}
                    >
                      {priorAttempt.passed ? 'Passed' : 'Completed'}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.attemptSub, { color: secondaryText }]}>
                  {priorAttempt.passed
                    ? 'Excellent job! You successfully passed this quiz.'
                    : 'Quiz completed. Feel free to retry to improve your score!'}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.attemptResultAction,
                { borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#cbd5e1' },
              ]}
              onPress={handleViewResults}
              activeOpacity={0.8}
            >
              <Text style={[styles.attemptResultActionTxt, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                View Detailed Answers & Results
              </Text>
              <ChevronRight size={14} color={isDark ? '#93c5fd' : '#1d4ed8'} />
            </TouchableOpacity>
          </View>
        )}

        {/* ─── Quiz Specifications & Rules Card ───────────────────── */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeader, { color: primaryText }]}>
            Quiz Overview & Rules
          </Text>
        </View>

        <View
          style={[
            styles.specCard,
            {
              backgroundColor: cardSurface,
              borderColor: adminBorderColor,
            },
          ]}
        >
          {/* 2x2 Metric Grid */}
          <View style={styles.metricsGrid}>
            {/* Metric 1: Total Questions */}
            <View style={styles.metricItem}>
              <View style={[styles.metricIconWrap, { backgroundColor: isDark ? '#1e293b' : '#eff6ff' }]}>
                <HelpCircle size={18} color="#2563eb" />
              </View>
              <Text style={[styles.metricVal, { color: primaryText }]}>
                {totalQuestionsCount} Questions
              </Text>
              <Text style={[styles.metricLbl, { color: secondaryText }]}>
                Total Questions
              </Text>
            </View>

            {/* Metric 2: Time Limit */}
            <View style={styles.metricItem}>
              <View style={[styles.metricIconWrap, { backgroundColor: isDark ? '#1e293b' : '#fef3c7' }]}>
                <Clock size={18} color="#d97706" />
              </View>
              <Text style={[styles.metricVal, { color: primaryText }]}>
                {isTimed ? `${quiz.timeLimitMinutes} Mins` : 'Untimed'}
              </Text>
              <Text style={[styles.metricLbl, { color: secondaryText }]}>
                {isTimed ? 'Time Limit' : 'Self-Paced'}
              </Text>
            </View>

            {/* Metric 3: Passing Score */}
            <View style={styles.metricItem}>
              <View style={[styles.metricIconWrap, { backgroundColor: isDark ? '#1e293b' : '#ecfdf5' }]}>
                <CheckCircle size={18} color="#059669" />
              </View>
              <Text style={[styles.metricVal, { color: primaryText }]}>
                {passingScore}%
              </Text>
              <Text style={[styles.metricLbl, { color: secondaryText }]}>
                Passing Score
              </Text>
            </View>

            {/* Metric 4: Marks per Question */}
            <View style={styles.metricItem}>
              <View style={[styles.metricIconWrap, { backgroundColor: isDark ? '#1e293b' : '#f5f3ff' }]}>
                <Award size={18} color="#7c3aed" />
              </View>
              <Text style={[styles.metricVal, { color: primaryText }]}>
                {marksPerQuestion} pt each
              </Text>
              <Text style={[styles.metricLbl, { color: secondaryText }]}>
                Score Per Question
              </Text>
            </View>
          </View>

          {/* Divider */}
          <View style={[styles.specDivider, { backgroundColor: secondarySurface }]} />

          {/* Helpful Guidance Bullets */}
          <View style={styles.guidanceWrap}>
            <Text style={[styles.guidanceTitle, { color: primaryText }]}>
              Tips & Participation Guidelines
            </Text>

            <View style={styles.bulletItem}>
              <View style={styles.bulletDot}>
                <Check size={11} color="#2563eb" strokeWidth={3} />
              </View>
              <Text style={[styles.bulletTxt, { color: secondaryText }]}>
                Read each question and all 4 options thoroughly before submitting.
              </Text>
            </View>

            <View style={styles.bulletItem}>
              <View style={styles.bulletDot}>
                <Check size={11} color="#2563eb" strokeWidth={3} />
              </View>
              <Text style={[styles.bulletTxt, { color: secondaryText }]}>
                Full scripture references and biblical context are revealed upon quiz completion.
              </Text>
            </View>

            <View style={styles.bulletItem}>
              <View style={styles.bulletDot}>
                <Check size={11} color="#2563eb" strokeWidth={3} />
              </View>
              <Text style={[styles.bulletTxt, { color: secondaryText }]}>
                Your answers are saved automatically and recorded for church fellowship progress.
              </Text>
            </View>
          </View>
        </View>

        {/* ── Action Button(s) directly in screen below card ── */}
        <View style={styles.inlineActionContainer}>
          {priorAttempt ? (
            <View style={styles.dualActionRow}>
              {/* Secondary Action: View Results */}
              <TouchableOpacity
                style={[
                  styles.resultsSecondaryBtn,
                  {
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : '#cbd5e1',
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC',
                  },
                ]}
                onPress={handleViewResults}
                activeOpacity={0.85}
              >
                <Award size={16} color={isDark ? '#93c5fd' : '#2563eb'} />
                <Text style={[styles.resultsSecondaryBtnTxt, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                  View Results
                </Text>
              </TouchableOpacity>

              {/* Primary Action: Retry Quiz */}
              <TouchableOpacity
                style={[
                  styles.retryPrimaryBtn,
                  { backgroundColor: isDark ? '#FFFFFF' : '#000000' },
                ]}
                onPress={handleStartQuiz}
                activeOpacity={0.88}
              >
                <View style={styles.primaryGradientInner}>
                  <RotateCcw size={16} color={isDark ? '#000000' : '#FFFFFF'} />
                  <Text style={[styles.primaryActionTxt, { color: isDark ? '#000000' : '#FFFFFF' }]}>
                    Retry Quiz
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          ) : isScheduledLocked ? (
            <TouchableOpacity
              style={styles.startSingleBtn}
              onPress={() => setLockedAlertVisible(true)}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.primaryGradientInner,
                  { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#475569' },
                ]}
              >
                <Lock size={16} color="#ffffff" />
                <Text style={styles.primaryActionTxt}>
                  {getQuizUnlockStatusText(quiz?.scheduledDate, quiz?.scheduledTime, now)}
                </Text>
              </View>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.startSingleBtn,
                { backgroundColor: isDark ? '#FFFFFF' : '#000000' },
              ]}
              onPress={handleStartQuiz}
              activeOpacity={0.88}
            >
              <View style={styles.primaryGradientInner}>
                <Play size={16} color={isDark ? '#000000' : '#FFFFFF'} fill={isDark ? '#000000' : '#FFFFFF'} />
                <Text style={[styles.primaryActionTxt, { color: isDark ? '#000000' : '#FFFFFF' }]}>
                  Start Bible Quiz
                </Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      <QuizLanguageModal
        visible={langModalVisible}
        onClose={() => setLangModalVisible(false)}
      />

      <QuizAlertModal
        visible={lockedAlertVisible}
        type="locked"
        badgeText="QUIZ SCHEDULED"
        title="Quiz Scheduled"
        message={`This quiz will start at ${formatQuizTime(quiz?.scheduledTime, quiz?.scheduledDate, now)} on ${quiz?.scheduledDate}.\n\nIt is currently locked and will become accessible to play from ${formatQuizTime(quiz?.scheduledTime, quiz?.scheduledDate, now)} onwards.`}
        highlightText={`Unlocks on ${quiz?.scheduledDate} at ${formatQuizTime(quiz?.scheduledTime, quiz?.scheduledDate, now)}`}
        highlightIcon="lock"
        primaryBtnText="Understood"
        onPrimary={() => setLockedAlertVisible(false)}
        onClose={() => setLockedAlertVisible(false)}
      />
    </View>
  );
}

const styles = createAdminThemedStyles(StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingTxt: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '600',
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
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  headerCenterTitleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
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
  scrollArea: {
    flex: 1,
  },

  // ── Hero Card ─────────────────────────────────────────────────────────────
  heroCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  categoryBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  categoryBadgeTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  diffBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  diffBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  langBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  langBadgeTxt: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
  },
  completedHeroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 7,
    borderWidth: 0.5,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  completedHeroBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
  },
  quizTitle: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 27,
    marginBottom: 6,
  },
  quizDesc: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  scriptureFocusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f3ff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 8,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#ede9fe',
  },
  scriptureFocusTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7c3aed',
  },

  // ── Completion / Attempt Summary ───────────────────────────────────────────
  attemptCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  attemptTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  attemptIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  attemptInfoCol: {
    flex: 1,
  },
  attemptHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  attemptTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
    marginRight: 8,
  },
  passStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  passStatusTxt: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  attemptSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  attemptResultAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 0.5,
  },
  attemptResultActionTxt: {
    fontSize: 12,
    fontWeight: '700',
  },

  // ── Quiz Specifications & Rules ───────────────────────────────────────────
  sectionHeaderRow: {
    marginBottom: 10,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  specCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricItem: {
    width: '47.5%',
    padding: 10,
  },
  metricIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  metricVal: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 2,
  },
  metricLbl: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  specDivider: {
    height: 1,
    marginVertical: 14,
  },
  guidanceWrap: {
    paddingHorizontal: 4,
  },
  guidanceTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 10,
  },
  bulletItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
    gap: 8,
  },
  bulletDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  bulletTxt: {
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },

  // ── Bottom Action Bar ──────────────────────────────────────────────────────
  inlineActionContainer: {
    marginTop: 20,
    width: '100%',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
  dualActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  resultsSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  resultsSecondaryBtnTxt: {
    fontSize: 14,
    fontWeight: '700',
  },
  retryPrimaryBtn: {
    flex: 1.2,
    borderRadius: 14,
    overflow: 'hidden',
  },
  startSingleBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  primaryGradientInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  primaryActionTxt: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.2,
  },

  // ── Error State ────────────────────────────────────────────────────────────
  errorIconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  errorSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
    maxWidth: 280,
  },
  errorBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    backgroundColor: '#2563eb',
    borderRadius: 12,
  },
  errorBtnTxt: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E4EEEA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    zIndex: 10,
  },
  langPillTxt: {
    color: '#355B56',
    fontSize: 12,
    fontWeight: '700',
  },
  scheduledBannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 12,
    marginTop: 12,
  },
  scheduledBannerTxt: {
    flex: 1,
    fontSize: 12.5,
    color: '#1E40AF',
    lineHeight: 17,
  },
  scheduledLockedBar: {
    borderRadius: 14,
    overflow: 'hidden',
  },
}));
