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
import Svg, { Path } from 'react-native-svg';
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
import TestimonyService from '../services/TestimonyService';
import { BibleService } from '../services/BibleService';
import { CachedImage } from '../components/CachedImage';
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
  const [cardWidth, setCardWidth] = useState(340);
  const [labelWidth, setLabelWidth] = useState(172);
  const selectedCatObj =
    categories.find((c) => c.label === category) || categories[0];

  const accentColor = isDark ? '#FFFFFF' : '#0F172A';
  const borderTone = isDark ? 'rgba(255, 255, 255, 0.42)' : 'rgba(15, 23, 42, 0.48)';
  const softInputBg = isDark ? '#18181B' : '#FFFFFF';
  const softInputBorder = isDark ? 'rgba(255, 255, 255, 0.22)' : '#CBD5E1';

  const totalW = Math.max(220, cardWidth);
  const sideW = Math.max(36, (totalW - labelWidth) / 2);
  const xLeftEnd = sideW;
  const xRightStart = totalW - sideW;
  const span = Math.max(24, xLeftEnd - 0.6);
  const lx = 0.6 + 0.30 * span;
  const ly = 26.5;

  // Left rising 3-scallop curve with curly loop between arch 1 & arch 2, matching reference image
  const leftWavePath = `M 0.6 46.0 L 0.6 34.0 C 0.6 25.5, ${(0.6 + 0.14 * span).toFixed(1)} 22.5, ${lx.toFixed(1)} ${ly.toFixed(1)} C ${(lx + 5.5).toFixed(1)} ${(ly + 2.0).toFixed(1)}, ${(lx + 3.5).toFixed(1)} ${(ly + 7.0).toFixed(1)}, ${(lx - 1.2).toFixed(1)} ${(ly + 6.5).toFixed(1)} C ${(lx - 5.2).toFixed(1)} ${(ly + 6.0).toFixed(1)}, ${(lx - 4.0).toFixed(1)} ${(ly - 0.5).toFixed(1)}, ${(lx + 2.0).toFixed(1)} ${(ly - 1.8).toFixed(1)} C ${(lx + 0.12 * span).toFixed(1)} 19.0, ${(0.6 + 0.50 * span).toFixed(1)} 17.5, ${(0.6 + 0.64 * span).toFixed(1)} 20.5 C ${(0.6 + 0.74 * span).toFixed(1)} 14.5, ${(0.6 + 0.88 * span).toFixed(1)} 12.5, ${xLeftEnd.toFixed(1)} 14.0`;

  // Exact mirror on the right side
  const rx = totalW - lx;
  const ry = ly;
  const rightWavePath = `M ${xRightStart.toFixed(1)} 14.0 C ${(totalW - 0.6 - 0.88 * span).toFixed(1)} 12.5, ${(totalW - 0.6 - 0.74 * span).toFixed(1)} 14.5, ${(totalW - 0.6 - 0.64 * span).toFixed(1)} 20.5 C ${(totalW - 0.6 - 0.50 * span).toFixed(1)} 17.5, ${(rx - 0.12 * span).toFixed(1)} 19.0, ${(rx - 2.0).toFixed(1)} ${(ry - 1.8).toFixed(1)} C ${(rx + 4.0).toFixed(1)} ${(ry - 0.5).toFixed(1)}, ${(rx + 5.2).toFixed(1)} ${(ry + 6.0).toFixed(1)}, ${(rx + 1.2).toFixed(1)} ${(ry + 6.5).toFixed(1)} C ${(rx - 3.5).toFixed(1)} ${(ry + 7.0).toFixed(1)}, ${(rx - 5.5).toFixed(1)} ${(ry + 2.0).toFixed(1)}, ${rx.toFixed(1)} ${ry.toFixed(1)} C ${(totalW - 0.6 - 0.14 * span).toFixed(1)} 22.5, ${(totalW - 0.6).toFixed(1)} 25.5, ${(totalW - 0.6).toFixed(1)} 34.0 L ${(totalW - 0.6).toFixed(1)} 46.0`;

  return (
    <View
      style={styles.composeCardOuter}
      onLayout={(e) => {
        const measured = Math.round(e.nativeEvent.layout.width);
        if (measured > 0 && Math.abs(measured - cardWidth) > 1) {
          setCardWidth(measured);
        }
      }}
    >
      {/* Top Ornamental Scalloped Curly Loop Lines */}
      <View pointerEvents="none" style={styles.composeTopSvgWrap}>
        <Svg width={totalW} height={46}>
          <Path
            d={leftWavePath}
            stroke={borderTone}
            strokeWidth={1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d={rightWavePath}
            stroke={borderTone}
            strokeWidth={1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </View>

      {/* Centered Cursive "Your prayer request" (no white mini card) */}
      <View pointerEvents="none" style={styles.composeTopLegendRow}>
        <Text
          onLayout={(e) => {
            const measured = Math.round(e.nativeEvent.layout.width);
            if (measured > 0 && Math.abs(measured - labelWidth) > 1) {
              setLabelWidth(measured);
            }
          }}
          style={[
            styles.composeLegendText,
            { color: isDark ? '#FFFFFF' : '#0F172A' },
          ]}
          numberOfLines={1}
        >
          Your prayer request
        </Text>
      </View>

      {/* U-Shape 1.2px Left, Right & Bottom Border (Sharp 90° bottom corners, lightish black) */}
      <View
        pointerEvents="none"
        style={[styles.composeUBottomBox, { borderColor: borderTone }]}
      />

      {/* Subtitle Below "Your prayer request" */}
      <View style={styles.composeSubWrap}>
        <Text
          style={[
            styles.composeSubText,
            { color: isDark ? '#D4D4D8' : '#475569' },
          ]}
        >
          Bring your needs before God. We will pray with you.
        </Text>
      </View>

      <View style={styles.composeHeader}>
        <Text style={[styles.dropdownFieldLabel, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
          {t('prayer.selectCategory')}
        </Text>
        <TouchableOpacity
          style={[
            styles.categoryDropdownTrigger,
            {
              backgroundColor: isDark ? '#18181B' : '#F8FAFC',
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
            <ChevronUp size={16} color={isDark ? '#A1A1AA' : '#475569'} />
          ) : (
            <ChevronDown size={16} color={isDark ? '#A1A1AA' : '#475569'} />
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
                  <Check size={16} color={accentColor} strokeWidth={2.5} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <View style={styles.composeBody}>
        <Text style={[styles.inputLabel, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
          {t('prayer.detailedRequest')}
        </Text>
        <TextInput
          style={[
            styles.composeInput,
            {
              backgroundColor: softInputBg,
              borderColor: softInputBorder,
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
                  ? accentColor
                  : isDark ? 'rgba(255, 255, 255, 0.4)' : '#94A3B8',
                backgroundColor: isPublic
                  ? accentColor
                  : 'transparent',
              },
            ]}
          >
            {isPublic && (
              <Check size={13} color={isDark ? '#000000' : '#FFFFFF'} strokeWidth={3} />
            )}
          </View>
          <View style={styles.publicCheckboxTextWrap}>
            <Text
              style={[styles.publicCheckboxLabel, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
            >
              Share on the church prayer wall
            </Text>
            <Text
              style={[styles.publicCheckboxSub, { color: isDark ? '#A1A1AA' : '#64748B' }]}
            >
              Members can pray with you
            </Text>
          </View>
        </TouchableOpacity>

        {/* Full-width pill Post to the Wall button (white/dark theme) */}
        <TouchableOpacity
          style={[
            styles.postWallBtn,
            { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' },
            isSubmitting && { opacity: 0.7 },
          ]}
          onPress={handleSubmit}
          disabled={isSubmitting}
          activeOpacity={0.86}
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
    </View>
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
  const [memberProfilesMap, setMemberProfilesMap] = useState<
    Record<string, { photoURL: string; name: string }>
  >({});
  const flatListRef = React.useRef<FlatList<PrayerRequest>>(null);

  useEffect(() => {
    loadStartupFonts().catch(() => {});
  }, []);

  useEffect(() => {
    if (!prayers || prayers.length === 0 || !churchId) return;
    const mIds = Array.from(
      new Set(
        prayers
          .flatMap((p) => [p.contactId, p.authorId, p.uid])
          .filter((id): id is string => Boolean(id && String(id).trim()))
      )
    );
    const phs = Array.from(
      new Set(
        prayers
          .map((p) => p.phone)
          .filter((ph): ph is string => Boolean(ph && String(ph).trim()))
      )
    );
    TestimonyService.getChurchMemberPhotos(churchId, mIds, phs)
      .then((map) => {
        if (map && Object.keys(map).length > 0) {
          setMemberProfilesMap((prev) => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
  }, [prayers, churchId]);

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
    const memberId = member?.id;
    if (!uid && !phone && !memberId) return;
    const alreadyPrayed = new Set<string>();
    list.forEach((p: any) => {
      if (
        (uid && p.prayedBy?.includes(uid)) ||
        (phone && p.prayedBy?.includes(phone)) ||
        (memberId && p.prayedBy?.includes(memberId))
      ) {
        alreadyPrayed.add(p.id);
      }
    });
    setPrayedSet(alreadyPrayed);
  };

  const hasItemBeenPrayed = (p: PrayerRequest) =>
    prayedSet.has(p.id) ||
    Boolean(user?.uid && p.prayedBy?.includes(user.uid)) ||
    Boolean(user?.phoneNumber && p.prayedBy?.includes(user.phoneNumber)) ||
    Boolean(member?.id && p.prayedBy?.includes(member.id));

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
    const submitterPhoto =
      (member as any)?.profilePhoto ||
      (member as any)?.photoURL ||
      (member as any)?.photoUrl ||
      (member as any)?.profileImageUrl ||
      (authMember as any)?.profilePhoto ||
      (authMember as any)?.photoURL ||
      (authMember as any)?.photoUrl ||
      user?.photoURL ||
      undefined;

    setIsSubmitting(true);
    try {
      await FirestoreService.submitPrayerRequest({
        name: submitterName,
        memberName: submitterName,
        authorName: submitterName,
        ...(submitterPhoto ? { memberPhotoUrl: submitterPhoto } : {}),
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
    const uid = user?.uid || user?.phoneNumber || member?.id || 'anon';
    const memberName = member?.name || user?.displayName || 'A Member';
    // Optimistic update
    setPrayedSet(prev => new Set([...prev, id]));
    setPrayers(prev => prev.map(p =>
      p.id === id
        ? {
            ...p,
            prayCount: (p.prayCount || 0) + 1,
            prayedBy: [...(p.prayedBy || []), uid],
            prayedByNames: [...(p.prayedByNames || []), memberName],
          }
        : p
    ));
    try {
      await FirestoreService.incrementPrayCount(id, uid, memberName);
    } catch (err) {
      // Rollback on failure
      setPrayedSet(prev => { const s = new Set(prev); s.delete(id); return s; });
      setPrayers(prev => prev.map(p =>
        p.id === id
          ? {
              ...p,
              prayCount: Math.max(0, (p.prayCount || 0) - 1),
              prayedBy: (p.prayedBy || []).filter(u => u !== uid),
              prayedByNames: (p.prayedByNames || []).filter(n => n !== memberName),
            }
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
    const hasPrayed = hasItemBeenPrayed(item);
    const isPublicTab = activeTab === 'public_requests';
    const isExpanded = expandedItems.has(item.id);
    const prayedNames: string[] = Array.isArray(item.prayedByNames) ? item.prayedByNames : [];
    const prayCount = item.prayCount || 0;

    const cleanItemPhone = (item.phone || '').replace(/\D/g, '').slice(-10);
    const matchedProfile =
      (item.contactId && memberProfilesMap[item.contactId]) ||
      (item.authorId && memberProfilesMap[item.authorId]) ||
      (item.uid && memberProfilesMap[item.uid]) ||
      (cleanItemPhone && memberProfilesMap[cleanItemPhone]) ||
      (item.phone && memberProfilesMap[item.phone]);
    const ownFallbackPhoto = isOwner
      ? (member as any)?.profilePhoto ||
        (member as any)?.photoURL ||
        (member as any)?.photoUrl ||
        (authMember as any)?.profilePhoto ||
        (authMember as any)?.photoURL ||
        user?.photoURL ||
        null
      : null;
    const memberPhoto =
      matchedProfile?.photoURL ||
      (item as any).memberPhotoUrl ||
      (item as any).profilePhoto ||
      (item as any).photoURL ||
      (item as any).photoUrl ||
      (item as any).avatar ||
      ownFallbackPhoto ||
      null;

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
              backgroundColor: isDark ? '#141418' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : '#E2E8F0',
            },
          ]}
        >
          {/* Header: Profile Image (or fallback initial) + Name / Time · Category */}
          <View style={styles.editorialCardHeader}>
            <View
              style={[
                styles.editorialAvatar,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#F1F5F9' },
              ]}
            >
              {memberPhoto ? (
                <CachedImage source={{ uri: memberPhoto }} style={styles.editorialAvatarImg} />
              ) : (
                <Text
                  style={[
                    styles.editorialAvatarText,
                    { color: isDark ? '#FFFFFF' : '#0F172A' },
                  ]}
                >
                  {initial}
                </Text>
              )}
            </View>
            <View style={styles.editorialHeaderInfo}>
              <Text
                style={[styles.editorialName, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
                numberOfLines={1}
              >
                {item.name}
              </Text>
              <Text
                style={[styles.editorialTime, { color: isDark ? '#A1A1AA' : '#64748B' }]}
              >
                {getTimeAgo(item.createdAt)}
                {item.category ? ` · ${getPrayerCategoryLabel(item.category, t)}` : ''}
              </Text>
            </View>
          </View>

          {/* Editorial Serif Prayer Text */}
          <Text
            style={[
              styles.editorialPrayerText,
              { color: isDark ? '#F4F4F5' : '#0F172A' },
            ]}
          >
            {item.text}
          </Text>

          {/* Attached Bible Verse */}
          {(item.bibleVerse || item.verseReference) ? (
            <View
              style={[
                styles.verseCalloutBox,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <BookOpen size={14} color={isDark ? '#E4E4E7' : '#0F172A'} />
                <Text style={{ fontSize: 13, fontWeight: '800', color: isDark ? '#FFFFFF' : '#0F172A', flexShrink: 1 }} numberOfLines={1}>
                  {item.bibleVerse || item.verseReference}
                </Text>
              </View>
              {item.verseText ? (
                <Text style={{ fontSize: 12.5, fontStyle: 'italic', color: isDark ? '#D4D4D8' : '#475569', lineHeight: 18 }}>
                  "{BibleService.cleanVerseText(item.verseText)}"
                </Text>
              ) : null}
              {item.verseTextTe && BibleService.cleanVerseText(item.verseTextTe) !== BibleService.cleanVerseText(item.verseText || '') ? (
                <Text style={{ fontSize: 11.5, fontStyle: 'italic', color: isDark ? '#A1A1AA' : '#64748B', marginTop: 3, lineHeight: 16 }}>
                  "{BibleService.cleanVerseText(item.verseTextTe)}"
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* Footer: People Praying Count (tappable to expand) + "I prayed" Pill */}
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
                  borderColor: isDark ? '#FFFFFF' : '#0F172A',
                  backgroundColor: hasPrayed
                    ? isDark ? '#FFFFFF' : '#0F172A'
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
                      : isDark ? '#FFFFFF' : '#0F172A',
                  },
                ]}
              >
                {hasPrayed ? 'Prayed ✓' : 'Pray Now'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Dropdown: Members Praying List */}
          {isExpanded && prayedNames.length > 0 && (
            <View style={[styles.prayingNamesBox, { marginTop: 12 }]}>
              <Text style={[styles.prayingNamesHeader, { color: colors.textSecondary }]}>{t('prayer.membersPraying')}</Text>
              {prayedNames.map((name, idx) => (
                <View key={idx} style={styles.prayingNameRow}>
                  <View style={[styles.prayingNameDot, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }]} />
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
            backgroundColor: isDark ? '#141418' : '#FFFFFF',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : '#E2E8F0',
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
                  : isDark ? 'rgba(255, 255, 255, 0.10)' : '#F1F5F9',
              },
            ]}
          >
            {memberPhoto ? (
              <CachedImage source={{ uri: memberPhoto }} style={styles.editorialAvatarImg} />
            ) : (
              <Text
                style={[
                  styles.editorialAvatarText,
                  {
                    color: item.isAnswered
                      ? isDark ? '#4ADE80' : '#15803D'
                      : isDark ? '#FFFFFF' : '#0F172A',
                  },
                ]}
              >
                {initial}
              </Text>
            )}
          </View>
          <View style={styles.editorialHeaderInfo}>
            <Text
              style={[styles.editorialName, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            <Text
              style={[styles.editorialTime, { color: isDark ? '#A1A1AA' : '#64748B' }]}
            >
              {getTimeAgo(item.createdAt)}
              {item.category ? ` · ${getPrayerCategoryLabel(item.category, t)}` : ''}
              {' · '}
              <Text
                style={{
                  color: item.isAnswered
                    ? isDark ? '#4ADE80' : '#15803D'
                    : isDark ? '#A1A1AA' : '#64748B',
                  fontWeight: '600',
                }}
              >
                {item.isAnswered ? t('prayer.answered') : 'Submitted'}
              </Text>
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
            { color: isDark ? '#F4F4F5' : '#0F172A' },
          ]}
        >
          {item.text}
        </Text>

        {/* Attached Bible Verse */}
        {(item.bibleVerse || item.verseReference) ? (
          <View
            style={[
              styles.verseCalloutBox,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
                marginTop: 4,
                marginBottom: 8,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <BookOpen size={14} color={isDark ? '#E4E4E7' : '#0F172A'} />
              <Text style={{ fontSize: 13, fontWeight: '800', color: isDark ? '#FFFFFF' : '#0F172A', flexShrink: 1 }} numberOfLines={1}>
                {item.bibleVerse || item.verseReference}
              </Text>
            </View>
            {item.verseText ? (
              <Text style={{ fontSize: 13, fontStyle: 'italic', color: isDark ? '#D4D4D8' : '#475569', lineHeight: 18 }}>
                "{BibleService.cleanVerseText(item.verseText)}"
              </Text>
            ) : null}
            {item.verseTextTe && BibleService.cleanVerseText(item.verseTextTe) !== BibleService.cleanVerseText(item.verseText || '') ? (
              <Text style={{ fontSize: 12, fontStyle: 'italic', color: isDark ? '#A1A1AA' : '#64748B', marginTop: 4, lineHeight: 17 }}>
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
                              ? 'rgba(255, 255, 255, 0.10)'
                              : '#F1F5F9',
                            borderWidth: 1,
                            borderColor: isDark
                              ? 'rgba(255, 255, 255, 0.18)'
                              : '#CBD5E1',
                          },
                        ]
                      : [
                          styles.chatBubbleLeft,
                          {
                            backgroundColor: isDark ? '#27272A' : '#F8FAFC',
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
                            ? isDark ? '#FFFFFF' : '#0F172A'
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
                            color: isDark ? '#71717A' : '#94A3B8',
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
                    backgroundColor: isDark ? '#18181B' : '#F8FAFC',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                    color: colors.text,
                  },
                ]}
                placeholder={item.isAnswered ? 'Write a thank you or comment...' : 'Awaiting Admin response...'}
                placeholderTextColor={isDark ? '#71717A' : '#64748B'}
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
                      : isDark ? '#27272A' : '#E2E8F0',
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
                        : isDark ? '#71717A' : '#94A3B8'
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

  const allPrayersBadgeCount = prayers.filter(
    (p) => p.isPublic && p.isAnswered && !p.isClosed && !hasItemBeenPrayed(p)
  ).length;
  const myPrayersList = prayers.filter(
    (p) => p.contactId === member?.id || p.authorId === member?.id
  );
  const publicPrayersList = prayers.filter((p) => {
    if (!(p.isPublic && p.isAnswered && !p.isClosed)) return false;
    if (allPrayersCategory === 'All') return true;
    return (p.category || '').trim().toLowerCase() === allPrayersCategory.trim().toLowerCase();
  });
  const screenBg = isDark ? '#000000' : '#FFFFFF';

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={screenBg}
      />

      {/* ── Screen Header: Back, Centered Title, 3-Dots Menu ── */}
      <View
        style={[
          styles.headerRow,
          {
            paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 44 : 28) + 6,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: isDark ? '#27272A' : '#E2E8F0',
          },
        ]}
      >
        <TouchableOpacity
          style={styles.headerIconBtn}
          onPress={handleBackPress}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.8}
        >
          <ArrowLeft size={22} color={isDark ? '#FFFFFF' : '#0F172A'} strokeWidth={2.4} />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={[styles.headerTitleText, { color: isDark ? '#FFFFFF' : '#0F172A' }]} numberOfLines={1}>
            {t('prayer.title')}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.headerIconBtn}
          onPress={() => setMenuVisible(true)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.8}
        >
          <MoreVertical size={21} color={isDark ? '#FFFFFF' : '#0F172A'} strokeWidth={2.3} />
          {allPrayersBadgeCount > 0 && (
            <View
              style={[
                styles.threeDotCountBadge,
                {
                  backgroundColor: isDark ? '#FFFFFF' : '#0F172A',
                  borderColor: screenBg,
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
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <FlatList
          ref={flatListRef}
          style={{ flex: 1, backgroundColor: screenBg }}
          data={activeTab === 'my_requests' ? myPrayersList : publicPrayersList}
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={isDark ? '#FFFFFF' : '#0F172A'}
            />
          }
          ListHeaderComponent={
            <View>
              {/* All Prayers View Header + Horizontal Category Filter Pills */}
              {activeTab === 'public_requests' && (
                <View>
                  <View style={styles.allPrayersHeadingWrap}>
                    <Text
                      style={[
                        styles.shareHeadingSub,
                        { color: isDark ? '#A1A1AA' : '#64748B', marginTop: 0 },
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
                                ? isDark ? '#FFFFFF' : '#0F172A'
                                : isDark ? '#18181B' : '#FFFFFF',
                              borderColor: isSelected
                                ? isDark ? '#FFFFFF' : '#0F172A'
                                : isDark ? '#27272A' : '#CBD5E1',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.allPrayersCatPillTxt,
                              {
                                color: isSelected
                                  ? isDark ? '#000000' : '#FFFFFF'
                                  : isDark ? '#E4E4E7' : '#0F172A',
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

              {/* Curved U-Border Compose Form */}
              {activeTab === 'my_requests' && (
                <>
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

                  {myPrayersList.length > 0 && (
                    <View style={styles.mySectionHeaderRow}>
                      <Text style={[styles.mySectionHeaderTxt, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                        Your Prayer Requests
                      </Text>
                      <View
                        style={[
                          styles.mySectionCountPill,
                          { backgroundColor: isDark ? '#27272A' : '#F1F5F9' },
                        ]}
                      >
                        <Text style={[styles.mySectionCountTxt, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                          {myPrayersList.length}
                        </Text>
                      </View>
                    </View>
                  )}
                </>
              )}
            </View>
          }
          ListEmptyComponent={
            shouldShowTabSpinner({ loading, hasData: prayers.length > 0, refreshing }) ? (
              <View style={styles.emptyState}>
                <ActivityIndicator size="large" color={isDark ? '#FFFFFF' : '#0F172A'} />
                <Text style={[styles.loadingText, { color: isDark ? '#E4E4E7' : '#334155' }]}>{t('prayer.connecting')}</Text>
              </View>
            ) : (
              <View style={styles.emptyState}>
                <MessageCircle size={46} color={isDark ? '#71717A' : '#94A3B8'} />
                <Text style={[styles.emptyTitle, { color: isDark ? '#E4E4E7' : '#0F172A' }]}>{t('prayer.noPrayers')}</Text>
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
            <TouchableOpacity
              style={styles.dropdownMenuItem}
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
                Church Prayer Wall
              </Text>
              {allPrayersBadgeCount > 0 && (
                <View
                  style={[
                    styles.dropdownCountPill,
                    {
                      backgroundColor: isDark ? '#FFFFFF' : '#0F172A',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dropdownCountTxt,
                      { color: isDark ? '#000000' : '#FFFFFF' },
                    ]}
                  >
                    {allPrayersBadgeCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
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
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#3B3E5B', marginTop: 15, fontWeight: '600' },

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 10,
    zIndex: 10,
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  headerTitleText: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  headerSubtitleText: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'center',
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
    paddingTop: 10,
    paddingBottom: 14,
  },
  shareHeadingTitle: {
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontSize: 26,
    lineHeight: 33,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  shareHeadingSub: {
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 4,
  },
  mySectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginTop: 6,
    marginBottom: 12,
  },
  mySectionHeaderTxt: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  mySectionCountPill: {
    minWidth: 26,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mySectionCountTxt: {
    fontSize: 11.5,
    fontWeight: '800',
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

  // Compose Card (Top scalloped curly loop lines connecting to cursive "Your prayer request", sharp 90° U-shape bottom)
  composeCardOuter: {
    position: 'relative',
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 18,
    paddingTop: 32,
    paddingBottom: 4,
  },
  composeTopSvgWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 46,
    zIndex: 1,
  },
  composeTopLegendRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  composeLegendText: {
    fontFamily: 'DancingScript_700Bold',
    fontStyle: 'normal',
    fontWeight: 'normal',
    fontSize: 22,
    lineHeight: 28,
    paddingHorizontal: 10,
    backgroundColor: 'transparent',
  },
  composeUBottomBox: {
    position: 'absolute',
    top: 46,
    left: 0,
    right: 0,
    bottom: 0,
    borderLeftWidth: 1.2,
    borderRightWidth: 1.2,
    borderBottomWidth: 1.2,
    borderTopWidth: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  composeSubWrap: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 20,
  },
  composeSubText: {
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontStyle: 'italic',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  composeHeader: {
    backgroundColor: 'transparent',
    paddingTop: 8,
    paddingBottom: 8,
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
    marginTop: 4,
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
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 18,
    marginBottom: 18,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 2,
  },
  publicCheckboxTextWrap: {
    flex: 1,
  },
  publicCheckboxLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  publicCheckboxSub: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    marginTop: 2,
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
    marginTop: 10,
    marginBottom: 10,
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  tabBtnActive: {
    shadowColor: '#4C1D95',
    shadowOpacity: 0.10,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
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

  // Editorial Prayer Card
  allPrayersHeadingWrap: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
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
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  allPrayersCatPillTxt: {
    fontSize: 13,
  },
  editorialCard: {
    borderRadius: 20,
    padding: 18,
    marginHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  verseCalloutBox: {
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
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
    overflow: 'hidden',
    flexShrink: 0,
  },
  editorialAvatarImg: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
