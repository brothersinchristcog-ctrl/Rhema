import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
} from 'react-native';
import {
  ArrowLeft,
  BookOpen,
  Globe,
  ChevronRight,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { QuizDifficulty } from '../../types/Quiz';
import { QUIZ_CATEGORIES } from '../../constants/BibleQuizCategories';
import { useQuizLanguage } from '../../context/QuizLanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdminTheme, createAdminThemedStyles } from '../../utils/adminThemeHelper';
import { getQuizStrings } from '../../constants/BibleQuizTranslations';
import { CachedImage } from '../../components/CachedImage';
import QuizLanguageModal from './QuizLanguageModal';

export default function BibleQuizLevelsScreen() {
  const { isDark: _adminIsDark, colors: adminColors, screenBg, cardSurface, secondarySurface, primaryText, secondaryText, borderColor: adminBorderColor, appFontFamily, barStyle, scaleFont } = useAdminTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { quizLanguage } = useQuizLanguage();
  const { isDark } = useTheme();

  const category: string = route?.params?.category || 'Family';
  const categoryTitleParam: string = route?.params?.categoryTitle || category;
  const routeImage: string = route?.params?.categoryImage || '';
  const categoryObj = QUIZ_CATEGORIES.find(
    (c) => c.id.toLowerCase() === category.toLowerCase() || c.name.toLowerCase() === category.toLowerCase()
  );
  const categoryImage: string = routeImage || categoryObj?.imageUrl || 'https://images.unsplash.com/photo-1511895426328-dc8714191300?w=800';

  const [langModalVisible, setLangModalVisible] = useState<boolean>(false);

  const ui = getQuizStrings(quizLanguage);
  const categoryDisplayName = ui.categories[category] || categoryTitleParam;

  // Navigate to the new Stages screen passing category + chosen difficulty
  const handleSelectDifficulty = (diff: QuizDifficulty) => {
    navigation.navigate('BibleQuizStages', {
      category,
      difficulty: diff,
      categoryTitle: categoryDisplayName,
      categoryImage,
    });
  };

  const difficulties: { key: QuizDifficulty; name: string; sub: string }[] = [
    { key: 'easy',   name: ui.easy,   sub: quizLanguage === 'te' ? 'ప్రారంభం'  : 'Beginner'     },
    { key: 'medium', name: ui.medium, sub: quizLanguage === 'te' ? 'మధ్యస్థం' : 'Intermediate' },
    { key: 'hard',   name: ui.hard,   sub: quizLanguage === 'te' ? 'ఉన్నతం'   : 'Advanced'     },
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
                    styles.heroLevelsBadge,
                    {
                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.heroLevelsBadgeTxt,
                      { color: secondaryText },
                    ]}
                  >
                    {quizLanguage === 'te' ? '30 స్థాయిలు' : '30 Levels'}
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
              ? 'మీ స్థాయిని ఎంచుకుని విశ్వాసంలో ముందుకు సాగండి.'
              : 'Choose your difficulty level and grow in Scripture knowledge.'}
          </Text>
        </View>

        {/* Section Label */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: primaryText }]}>
            {ui.selectDifficulty}
          </Text>
        </View>

        {/* Vertical Difficulty Cards — tap to navigate */}
        <View style={styles.difficultyList}>
          {difficulties.map((diff, idx) => {
            const accentGradient: [string, string, string] =
              diff.key === 'easy'
                ? ['#1d4ed8', '#2563eb', '#3b82f6']
                : diff.key === 'medium'
                ? ['#b45309', '#d97706', '#f59e0b']
                : ['#064e3b', '#065f46', '#10b981'];

            return (
              <TouchableOpacity
                key={diff.key}
                style={[
                  styles.diffRowCard,
                  {
                    marginBottom: idx < difficulties.length - 1 ? 12 : 0,
                    shadowColor: accentGradient[1],
                    shadowOffset: { width: 0, height: 5 },
                    shadowOpacity: 0.4,
                    shadowRadius: 10,
                    elevation: 5,
                  },
                ]}
                onPress={() => handleSelectDifficulty(diff.key)}
                activeOpacity={0.82}
              >
                <LinearGradient
                  colors={accentGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.diffRowInner}
                >
                  {/* Left accent bar */}
                  <View style={[styles.diffRowAccentBar, { backgroundColor: 'rgba(255,255,255,0.35)' }]} />

                  <View style={styles.diffRowContent}>
                    <Text style={styles.diffRowTitle}>{diff.name}</Text>
                    <Text style={styles.diffRowSub}>{diff.sub}</Text>
                  </View>

                  <View style={styles.diffRowRight}>
                    <View style={styles.levelsTag}>
                      <Text style={styles.levelsTagTxt}>
                        {quizLanguage === 'te' ? '30 స్థాయిలు' : '30 Levels'}
                      </Text>
                    </View>
                    <ChevronRight size={20} color="rgba(255,255,255,0.85)" />
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <QuizLanguageModal
        visible={langModalVisible}
        onClose={() => setLangModalVisible(false)}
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
  heroLevelsBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  heroLevelsBadgeTxt: {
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
    lineHeight: 20,
  },
  sectionHeaderRow: {
    marginHorizontal: 16,
    marginTop: 22,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  difficultyList: {
    marginHorizontal: 16,
  },
  diffRowCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  diffRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 14,
    minHeight: 72,
  },
  diffRowAccentBar: {
    width: 4,
    height: 38,
    borderRadius: 2,
    marginRight: 14,
  },
  diffRowContent: {
    flex: 1,
  },
  diffRowTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 3,
  },
  diffRowSub: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.85)',
  },
  diffRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  levelsTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  levelsTagTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
  },
}));
