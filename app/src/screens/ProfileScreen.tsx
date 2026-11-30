import React, { useEffect, useState, useRef } from 'react';
import { 
  SafeAreaView,
  StyleSheet, 
  View, 
  Text, 
  TouchableOpacity, 
  ScrollView, 
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Platform,
  Dimensions,
  Modal,
  TextInput,
  Alert,
  Image,
  ImageBackground,
  Switch,
  Share,
  Animated,
  KeyboardAvoidingView,
  Easing,
  InteractionManager,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CachedImage } from '../components/CachedImage';
import MotherTonguePickerModal from '../modules/matrimony/components/MotherTonguePickerModal';
import { 
  ArrowLeft,
  Calendar,
  Camera,
  Palette,
  ChevronRight, 
  ChevronUp,
  ChevronDown,
  Pencil,
  LogOut, 
  User, 
  Bell, 
  Moon, 
  Heart, 
  CreditCard,
  Droplets,
  Globe,
  Check,
  X,
  CheckCircle2,
  HelpCircle,
  MapPin,
  Crown,
  Award,
  Briefcase,
  Shield,
  HeartHandshake,
  Sun,
  Sparkles,
  Search,
  Info,
  Phone,
  UserCheck
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import FirestoreService, { AppMember } from '../services/FirestoreService';
import { useChurch } from '../context/ChurchContext';
import { RHEMA_CHURCH_ID } from '../constants/ChurchConfig';
import SecurityService from '../services/SecurityService';
import * as ImagePicker from 'expo-image-picker';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Lock } from 'lucide-react-native';
import storage from '@react-native-firebase/storage';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { formatDateDisplay } from '../utils/DateUtils';
import { CHURCH_SKILL_CATEGORIES, ALL_PREDEFINED_SKILLS } from '../constants/churchSkills';
import { SafeAreaProvider, SafeAreaView as ModalSafeAreaView, initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import MemberLocationService from '../services/MemberLocationService';
import LocationService from '../services/LocationService';

const { width } = Dimensions.get('window');

// Helper to parse multiple skills from string or array
const parseSkillsList = (val: any): string[] => {
  if (Array.isArray(val)) return val.filter(Boolean);
  if (typeof val === 'string' && val.trim()) {
    return val.split(',').map((s: string) => s.trim()).filter(Boolean);
  }
  return [];
};

export default function ProfileScreen({
  navigation,
  isDrawer = false,
  onCloseDrawer,
}: {
  navigation?: any;
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
}) {
  const { user, signOut, member: authMember, setViewMode, setMember: setGlobalMember, isPlatformSuperAdmin } = useAuth();
  const { activeChurch, isImpersonating, impersonatedBranchName, stopImpersonation } = useChurch();
  const { isDark, toggleTheme, colors, currentThemeOption } = useTheme();
  const { language, setLanguage, languages, currentLanguageOption, t } = useLanguage();
  const insets = useSafeAreaInsets();

  const navigateFromProfile = (screenName: string, params?: any) => {
    if (isDrawer && onCloseDrawer) {
      onCloseDrawer();
      setTimeout(() => {
        try {
          navigation?.navigate?.(screenName, params);
        } catch (_) {}
      }, 120);
    } else {
      try {
        navigation?.navigate?.(screenName, params);
      } catch (_) {}
    }
  };
  
  const [member, setMember] = useState<AppMember | null>(authMember as AppMember | null);
  const [loading, setLoading] = useState(!authMember);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [isLanguageModalVisible, setIsLanguageModalVisible] = useState(false);
  const [isNotifyModalVisible, setIsNotifyModalVisible] = useState(false);
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string | null>(null);
  
  // Notification States
  const [dailyPromiseNotify, setDailyPromiseNotify] = useState(true);
  const [newSermonNotify, setNewSermonNotify] = useState(true);
  const [eventReminderNotify, setEventReminderNotify] = useState(true);
  const [prayerNotify, setPrayerNotify] = useState(false);
  // Skill Picker States
  const [skillPickerVisible, setSkillPickerVisible] = useState(false);
  const [activeSkillField, setActiveSkillField] = useState<'primarySkill' | 'secondarySkill' | null>(null);
  const [skillSearchText, setSkillSearchText] = useState('');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>('all');
  const [customSkillInput, setCustomSkillInput] = useState('');

  // Home Location Modal States
  const [isLocationModalVisible, setIsLocationModalVisible] = useState(false);
  const [homeCoords, setHomeCoords] = useState<{ latitude: number; longitude: number } | null>(
    authMember?.latitude && authMember?.longitude ? { latitude: authMember.latitude, longitude: authMember.longitude } : null
  );
  const [homeLandmark, setHomeLandmark] = useState<string>((authMember as any)?.landmark || '');
  const [homeAddressText, setHomeAddressText] = useState<string>((authMember as any)?.completeAddress || '');
  const [locationConsent, setLocationConsent] = useState<boolean>((authMember as any)?.locationSharingConsent ?? true);
  const [savingLocation, setSavingLocation] = useState(false);
  const [fetchingGPS, setFetchingGPS] = useState(false);

  useEffect(() => {
    if (member) {
      if (member.latitude && member.longitude) {
        setHomeCoords({ latitude: member.latitude, longitude: member.longitude });
      }
      if ((member as any).landmark) setHomeLandmark((member as any).landmark);
      if ((member as any).completeAddress) setHomeAddressText((member as any).completeAddress);
      if (typeof (member as any).locationSharingConsent === 'boolean') {
        setLocationConsent((member as any).locationSharingConsent);
      }
    }
  }, [member]);

  const resolveInitialNames = (mem: any) => {
    const rawName = (mem?.name || mem?.displayName || mem?.fullName || '').trim();
    const parts = rawName ? rawName.split(/\s+/) : [];
    const first = mem?.firstName?.trim() || parts[0] || '';
    const last = mem?.lastName?.trim() || (parts.length > 1 ? parts.slice(1).join(' ') : '');
    return { first, last };
  };

  const initialNames = resolveInitialNames(authMember);
  const [editForm, setEditForm] = useState({
    firstName: initialNames.first,
    lastName: initialNames.last,
    email: authMember?.email || '',
    city: authMember?.city || authMember?.village || authMember?.mailingCity || '',
    mailingStreet: authMember?.mailingStreet || '',
    mailingState: authMember?.mailingState || '',
    dob: authMember?.dob || '',
    motherTongue: authMember?.motherTongue || '',
    baptismDate: authMember?.baptismDate || '',
    anniversaryDate: authMember?.anniversaryDate || '',
    primarySkill: authMember?.primarySkill || '',
    secondarySkill: authMember?.secondarySkill || ''
  });
  const [updating, setUpdating] = useState(false);
  const [isMotherTonguePickerVisible, setMotherTonguePickerVisible] = useState(false);

  // Collapsible background image card state & animation (COLLAPSED BY DEFAULT)
  const [isBannerExpanded, setIsBannerExpanded] = useState(false);
  const bannerAnim = useRef(new Animated.Value(0)).current; // 0 = collapsed by default

  const toggleBanner = () => {
    const nextState = !isBannerExpanded;
    setIsBannerExpanded(nextState);
    Animated.timing(bannerAnim, {
      toValue: nextState ? 1 : 0,
      duration: 350,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  // Animated 3-card profile photo banner (Boy card in center + two girl cards reveal slightly after 1.5s)
  const fanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let animTimer: any;
    if (isEditModalVisible && !localPhotoUrl) {
      fanAnim.setValue(0);

      // Wait 1.5 seconds after entering screen before gently revealing behind cards
      animTimer = setTimeout(() => {
        Animated.spring(fanAnim, {
          toValue: 1,
          friction: 7,
          tension: 32,
          useNativeDriver: true,
        }).start();
      }, 1500);
    } else {
      fanAnim.setValue(0);
    }

    return () => {
      if (animTimer) clearTimeout(animTimer);
    };
  }, [isEditModalVisible, localPhotoUrl]);

  const isSuperOrAdmin =
    isPlatformSuperAdmin ||
    String(member?.userType || '').toUpperCase().includes('ADMIN') ||
    String(member?.userType || '').toUpperCase().includes('SUPER') ||
    Boolean((member as any)?.isSuperAdmin);

  useEffect(() => {
    if (!isSuperOrAdmin) return;
    const churchId = activeChurch?.id || RHEMA_CHURCH_ID;
    const unsub = FirestoreService.subscribeToPendingRegistrationsCount(churchId, (cnt) => {
      setPendingApprovalsCount(cnt);
    });
    return () => {
      if (unsub) unsub();
    };
  }, [isSuperOrAdmin, activeChurch?.id]);
  const [isDatePickerVisible, setDatePickerVisibility] = useState(false);
  const [activeDateField, setActiveDateField] = useState<'dob' | 'baptismDate' | 'anniversaryDate' | null>(null);

  const filteredSkillList = React.useMemo(() => {
    let list: string[] = [];
    if (selectedCategoryTab === 'all') {
      list = ALL_PREDEFINED_SKILLS;
    } else {
      const cat = CHURCH_SKILL_CATEGORIES.find(c => c.id === selectedCategoryTab);
      list = cat ? cat.skills : ALL_PREDEFINED_SKILLS;
    }

    if (skillSearchText.trim()) {
      const query = skillSearchText.trim().toLowerCase();
      return ALL_PREDEFINED_SKILLS.filter(s => s.toLowerCase().includes(query));
    }
    return list;
  }, [selectedCategoryTab, skillSearchText]);

  const handleConfirmDate = (date: Date) => {
    const formattedDate = date.toISOString().split('T')[0];
    if (activeDateField === 'dob') setEditForm({ ...editForm, dob: formattedDate });
    if (activeDateField === 'baptismDate') setEditForm({ ...editForm, baptismDate: formattedDate });
    if (activeDateField === 'anniversaryDate') setEditForm({ ...editForm, anniversaryDate: formattedDate });
    setDatePickerVisibility(false);
  };
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  
  // Custom Alert Modals
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [infoModalVisible, setInfoModalVisible] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{title: string, message: string, onConfirm: () => Promise<void>, isDestructive?: boolean}>({ title: '', message: '', onConfirm: async () => {}, isDestructive: false });

  const fetchProfileData = async () => {
    try {
      const searchPhone = user?.phoneNumber || (member as AppMember)?.phone || (member as any)?.phoneNumber;
      if (searchPhone) {
        const contactCheck = await FirestoreService.checkContactExists(searchPhone);
        if (contactCheck?.exists && contactCheck.member) {
          setMember(contactCheck.member);
          if (setGlobalMember) {
            setGlobalMember(contactCheck.member);
          }
          const memNames = resolveInitialNames(contactCheck.member);
          setEditForm({
            firstName: memNames.first,
            lastName: memNames.last,
            email: contactCheck.member.email || '',
            city: contactCheck.member.city || contactCheck.member.village || contactCheck.member.mailingCity || '',
            mailingStreet: contactCheck.member.mailingStreet || '',
            mailingState: contactCheck.member.mailingState || '',
            dob: contactCheck.member.dob || '',
            motherTongue: contactCheck.member.motherTongue || '',
            baptismDate: contactCheck.member.baptismDate || '',
            anniversaryDate: contactCheck.member.anniversaryDate || '',
            primarySkill: contactCheck.member.primarySkill || '',
            secondarySkill: contactCheck.member.secondarySkill || ''
          });
        }
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleSaveHomeLocation = async () => {
    if (!homeCoords) {
      Alert.alert('Place Map Pin', 'Please tap on the map or use Current GPS to select your home location.');
      return;
    }
    const churchId = activeChurch?.id || member?.churchId || RHEMA_CHURCH_ID;
    const memberId = member?.id || (member as any)?.uid || user?.uid;
    if (!memberId) {
      Alert.alert('Error', 'Member ID not found. Please re-login.');
      return;
    }

    setSavingLocation(true);
    try {
      await MemberLocationService.saveConfirmedHomeLocation(churchId, memberId, {
        latitude: homeCoords.latitude,
        longitude: homeCoords.longitude,
        completeAddress: homeAddressText.trim(),
        landmark: homeLandmark.trim(),
        locationSharingConsent: locationConsent,
      });

      // Update in-memory member state
      setMember((prev: any) => ({
        ...prev,
        latitude: homeCoords.latitude,
        longitude: homeCoords.longitude,
        completeAddress: homeAddressText.trim(),
        landmark: homeLandmark.trim(),
        locationSharingConsent: locationConsent,
        locationAccuracy: 'verified_home',
      }));

      Alert.alert(
        'Home Location Saved!',
        'Your exact home location has been verified. Pastors and Care Cell leaders can now navigate to your home for pastoral visits.'
      );
      setIsLocationModalVisible(false);
    } catch (err: any) {
      console.error('Error saving home location:', err);
      Alert.alert('Error', err.message || 'Failed to save home location.');
    } finally {
      setSavingLocation(false);
    }
  };

  const handleRevokeHomeLocation = async () => {
    Alert.alert(
      'Revoke Exact Location Sharing',
      'Are you sure you want to remove your exact home coordinates? Pastors will only see your approximate village/city center for care cells.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            const churchId = activeChurch?.id || member?.churchId || RHEMA_CHURCH_ID;
            const memberId = member?.id || (member as any)?.uid || user?.uid;
            if (!memberId) return;
            setSavingLocation(true);
            try {
              await MemberLocationService.revokeHomeLocationConsent(churchId, memberId);
              setMember((prev: any) => ({
                ...prev,
                locationSharingConsent: false,
                locationAccuracy: 'village_approximate',
              }));
              setLocationConsent(false);
              Alert.alert('Location Sharing Revoked', 'Your exact home coordinates are no longer shared.');
              setIsLocationModalVisible(false);
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to revoke location.');
            } finally {
              setSavingLocation(false);
            }
          },
        },
      ]
    );
  };

  const handleUseCurrentGPS = async () => {
    setFetchingGPS(true);
    try {
      const res = await LocationService.getCurrentLocation();
      if (res.success && res.coords) {
        setHomeCoords({
          latitude: res.coords.latitude,
          longitude: res.coords.longitude,
        });
        Alert.alert('GPS Location Set', 'Map pin moved to your current device GPS coordinates.');
      } else {
        Alert.alert('Location Error', res.error || 'Could not determine GPS coordinates.');
      }
    } catch (err: any) {
      Alert.alert('GPS Error', err.message || 'Failed to get GPS location.');
    } finally {
      setFetchingGPS(false);
    }
  };

  const handleUpdateProfile = async () => {
    if (!member) return;
    const combinedName = `${editForm.firstName || ''} ${editForm.lastName || ''}`.trim();
    const existingName = ((member as any)?.name || (member as any)?.displayName || '').trim();
    const finalName = combinedName || existingName;

    if (!finalName) {
      Alert.alert('Name Required', 'Please enter your first name and last name to save your profile.');
      return;
    }

    const nameParts = finalName.split(/\s+/);
    const resolvedFirstName = editForm.firstName?.trim() || nameParts[0] || '';
    const resolvedLastName = editForm.lastName?.trim() || (nameParts.length > 1 ? nameParts.slice(1).join(' ') : '');

    setUpdating(true);
    try {
      const updatedDetails = {
        ...editForm,
        firstName: resolvedFirstName,
        lastName: resolvedLastName,
        mailingCity: editForm.city, // Keep synced for any legacy UI
        name: finalName,
        displayName: finalName
      };
      await FirestoreService.updateMemberProfile(member.churchId || activeChurch?.id || '', member.id, updatedDetails);
      if (user) {
        await user.updateProfile({ displayName: updatedDetails.name });
      }
      setIsEditModalVisible(false);
      setSuccessMessage('Your personal details (Name, Email, and Address) have been updated directly in your church record.');
      setTimeout(() => setSuccessModalVisible(true), 300);
      fetchProfileData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to update profile');
    } finally {
      setUpdating(false);
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const selectedUri = result.assets[0].uri;
      
      setConfirmConfig({
        title: 'Confirm Photo',
        message: 'Do you want to set this cropped image as your profile photo?',
        isDestructive: false,
        onConfirm: async () => {
          try {
            setUpdating(true);
            if (user) {
              // Upload to Firebase Storage
              const reference = storage().ref(`profile_photos/${user.uid}/profile_${Date.now()}.jpg`);
              await reference.putFile(selectedUri);
              const downloadUrl = await reference.getDownloadURL();

              setLocalPhotoUrl(downloadUrl);
              
              await user.updateProfile({
                photoURL: downloadUrl
              });
              
              // Sync the photo URL to the Firestore member document so admins can see it
              if (member && (member.churchId || activeChurch?.id)) {
                await FirestoreService.updateMemberProfile(member.churchId || activeChurch?.id || '', member.id, {
                  profilePhoto: downloadUrl,
                  photoRemoved: false
                });
              }

              setConfirmModalVisible(false);
              setSuccessMessage(t('profile.photoUpdatedSuccess'));
              setTimeout(() => setSuccessModalVisible(true), 300);
            }
          } catch (error: any) {
            Alert.alert(t('common.error'), t('common.error') + ': ' + error.message);
          } finally {
            setUpdating(false);
          }
        }
      });
      setConfirmModalVisible(true);
    }
  };

  const handleRemovePhoto = async () => {
    setConfirmConfig({
      title: t('profile.removePhotoConfirmTitle'),
      message: t('profile.removePhotoConfirmMsg'),
      isDestructive: true,
      onConfirm: async () => {
        try {
          setUpdating(true);
          if (user) {
            setLocalPhotoUrl(null);
            await user.updateProfile({
              photoURL: null as any
            });

            // Sync the removal to the Firestore member document
            if (member && (member.churchId || activeChurch?.id)) {
              await FirestoreService.updateMemberProfile(member.churchId || activeChurch?.id || '', member.id, {
                profilePhoto: null,
                photoURL: null,
                photoUrl: null,
                profileImageUrl: null,
                PhotoUrl: null,
                Photo: null,
                photoRemoved: true
              });
            }

            setConfirmModalVisible(false);
            setSuccessMessage(t('profile.photoRemovedSuccess'));
            setTimeout(() => setSuccessModalVisible(true), 300);
          }
        } catch (error: any) {
          Alert.alert('Error', 'Failed to remove photo: ' + error.message);
        } finally {
          setUpdating(false);
        }
      }
    });
    setConfirmModalVisible(true);
  };

    useEffect(() => {
      const task = InteractionManager.runAfterInteractions(() => {
        fetchProfileData();
        checkBiometrics();
      });
      return () => task.cancel();
    }, [user]);

    useEffect(() => {
      const m: any = member;
      let dbPhoto = null;
      if (m) {
        if (m.photoRemoved || m.profilePhoto === null) {
          dbPhoto = null;
        } else {
          dbPhoto = m.profilePhoto || m.photoURL || m.photoUrl || m.profileImageUrl || m.PhotoUrl || m.Photo;
        }
      }
      
      if (member) {
        setLocalPhotoUrl(dbPhoto || null);
      } else {
        setLocalPhotoUrl(user?.photoURL || null);
      }
    }, [user, member]);

  const checkBiometrics = async () => {
    const available = await SecurityService.isBiometricAvailable();
    const enabled = await SecurityService.isBiometricEnabled();
    setBiometricAvailable(available);
    setBiometricEnabled(enabled);
  };

  const toggleBiometrics = async (val: boolean) => {
    if (val) {
      const success = await SecurityService.authenticate(activeChurch?.name);
      if (success) {
        await SecurityService.setBiometricPreference(true);
        setBiometricEnabled(true);
      } else {
        setBiometricEnabled(false);
      }
    } else {
      await SecurityService.setBiometricPreference(false);
      setBiometricEnabled(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfileData();
  };

  const getInitials = (name: string) => {
    if (!name) return '??';
    const parts = name.split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name[0].toUpperCase();
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color="#FCD34D" />
      </View>
    );
  }

  const displayMemberName =
    (member?.name && member.name.trim()) ||
    ((member as any)?.displayName && (member as any).displayName.trim()) ||
    (member?.firstName ? `${member.firstName} ${member.lastName || ''}`.trim() : user?.displayName || 'Beloved Member');
  const displayMemberPhoneOrEmail =
    (member as any)?.phone || user?.phoneNumber || (member as any)?.email || '';
  const drawerPatternStroke = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(148, 163, 184, 0.16)';
  const drawerDividerColor = isDark ? 'rgba(255, 255, 255, 0.1)' : '#E5E7EB';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {!isDrawer && (
        <StatusBar 
          barStyle={isBannerExpanded ? "light-content" : (isDark ? "light-content" : "dark-content")} 
          translucent 
          backgroundColor="transparent" 
        />
      )}

      {isImpersonating ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          {isDrawer && onCloseDrawer && (
            <TouchableOpacity
              onPress={onCloseDrawer}
              style={{ position: 'absolute', top: insets.top + 12, left: 16, padding: 6 }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ArrowLeft size={22} color={colors.text} />
            </TouchableOpacity>
          )}
          <Shield size={64} color="#1a2d5a" style={{ marginBottom: 20 }} />
          <Text style={{ fontSize: 24, fontWeight: '800', color: '#1a2d5a', textAlign: 'center', marginBottom: 12 }}>
            Admin View
          </Text>
          <Text style={{ fontSize: 16, color: '#64748b', textAlign: 'center', marginBottom: 30, lineHeight: 24 }}>
            You are currently viewing {impersonatedBranchName} as an administrator. Your personal profile is not active in this view.
          </Text>
          <TouchableOpacity 
            style={{ backgroundColor: '#1a2d5a', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12 }}
            onPress={() => {
              if (isDrawer && onCloseDrawer) onCloseDrawer();
              stopImpersonation();
            }}
          >
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Return to Main Church</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView 
            showsVerticalScrollIndicator={false} 
            contentContainerStyle={isDrawer ? { paddingBottom: Math.max(insets.bottom + 28, 36) } : styles.scrollContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={isDark ? "#FFFFFF" : "#1a2d5a"} />}
            bounces={true}
          >
          {isDrawer ? (
            /* ── Compact Side-Drawer Header (matches reference drawer layout) ── */
            <View
              style={[
                styles.drawerHeaderSection,
                {
                  paddingTop: insets.top + 12,
                  borderBottomColor: drawerDividerColor,
                  backgroundColor: isDark ? colors.surface : '#FFFFFF',
                },
              ]}
            >
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <Svg width="100%" height="100%">
                  <Defs>
                    <Pattern
                      id="profileDrawerDiamondGrid"
                      width="24"
                      height="36"
                      patternUnits="userSpaceOnUse"
                    >
                      <Path
                        d="M12 2 L22 18 L12 34 L2 18 Z"
                        fill="none"
                        stroke={drawerPatternStroke}
                        strokeWidth="1"
                      />
                    </Pattern>
                  </Defs>
                  <Rect width="100%" height="100%" fill="url(#profileDrawerDiamondGrid)" />
                </Svg>
              </View>

              <TouchableOpacity
                style={styles.drawerBackBtn}
                onPress={onCloseDrawer}
                activeOpacity={0.75}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <ArrowLeft size={22} color={colors.text} />
              </TouchableOpacity>

              <View style={styles.drawerProfileRow}>
                <TouchableOpacity
                  style={styles.drawerAvatarWrap}
                  onPress={pickImage}
                  activeOpacity={0.85}
                >
                  {localPhotoUrl ? (
                    <CachedImage source={{ uri: localPhotoUrl }} style={styles.drawerAvatar} resizeMode="cover" />
                  ) : (
                    <View style={[styles.drawerAvatar, { backgroundColor: colors.accent || '#2563EB', justifyContent: 'center', alignItems: 'center' }]}>
                      <Text style={styles.drawerAvatarInitial}>{getInitials(displayMemberName)}</Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.drawerCameraBadge,
                      {
                        backgroundColor: isDark ? colors.background : '#FFFFFF',
                        borderColor: drawerDividerColor,
                      },
                    ]}
                  >
                    <Camera size={12} color={colors.text} />
                  </View>
                </TouchableOpacity>

                <View style={styles.drawerProfileTextCol}>
                  <Text style={[styles.drawerProfileName, { color: colors.text }]} numberOfLines={2}>
                    {displayMemberName}
                  </Text>
                  {displayMemberPhoneOrEmail ? (
                    <Text style={[styles.drawerProfileSub, { color: colors.textSecondary }]} numberOfLines={1}>
                      {displayMemberPhoneOrEmail}
                    </Text>
                  ) : null}
                  <Text style={[styles.drawerProfileSub, { color: colors.textSecondary }]} numberOfLines={1}>
                    {activeChurch?.name || 'Church Member'}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <>
              {/* ── Top Cover Banner Container (Collapsible) ── */}
              <View style={[styles.headerContainer, { backgroundColor: colors.background }]}>
                {/* Collapsible Background Image (Original clean style, no blur, no blue tint) */}
                <Animated.View
                  style={[
                    styles.collapsibleBanner,
                    {
                      height: bannerAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, 310],
                      }),
                      opacity: bannerAnim.interpolate({
                        inputRange: [0, 0.2, 1],
                        outputRange: [0, 0.4, 1],
                      }),
                    },
                  ]}
                >
                  {localPhotoUrl ? (
                    <View style={StyleSheet.absoluteFillObject}>
                      {/* Clean, unblurred original photo */}
                      <CachedImage
                        source={{ uri: localPhotoUrl }}
                        style={styles.bannerImgFullTop}
                        resizeMode="cover"
                      />
                      {/* Clean subtle dark gradient overlay (preserves natural photo colors, no blue tint) */}
                      <LinearGradient
                        colors={[
                          'rgba(0, 0, 0, 0.12)',
                          'rgba(0, 0, 0, 0.58)',
                        ]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0, y: 1 }}
                        style={StyleSheet.absoluteFillObject}
                      />
                    </View>
                  ) : (
                    <LinearGradient
                      colors={colors.headerGradient || (isDark ? ['#18181B', '#000000'] : ['#1E293B', '#0F172A'])}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFillObject}
                    />
                  )}
                </Animated.View>
              </View>

              {/* ── Circular Profile Avatar Overlapping & Member Name ── */}
              <Animated.View 
                style={[
                  styles.avatarAndNameSection, 
                  { 
                    backgroundColor: colors.background,
                    marginTop: bannerAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [Platform.OS === 'ios' ? 95 : 82, -52],
                    }),
                  }
                ]}
              >
                {/* Avatar Circle with Pencil Badge on Circle Line */}
                <View style={styles.avatarWrapper}>
                  <TouchableOpacity
                    style={[
                      styles.avatarOverlapCircle,
                      {
                        borderColor: isDark ? colors.surface : '#FFFFFF',
                        backgroundColor: isDark ? '#27272A' : '#E2E8F0',
                      }
                    ]}
                    onPress={pickImage}
                    activeOpacity={0.9}
                  >
                    {localPhotoUrl ? (
                      <CachedImage source={{ uri: localPhotoUrl }} style={styles.avatarOverlapImg} resizeMode="cover" />
                    ) : (
                      <View style={[styles.avatarFallbackCircle, { backgroundColor: colors.accent || '#2563EB' }]}>
                        <User size={46} color="#FFFFFF" strokeWidth={1.8} />
                      </View>
                    )}
                  </TouchableOpacity>

                  {/* Pencil icon badge directly on the avatar circle line */}
                  <TouchableOpacity
                    style={[
                      styles.avatarPencilBadge,
                      {
                        backgroundColor: colors.accent || '#2563EB',
                        borderColor: isDark ? colors.surface : '#FFFFFF',
                      }
                    ]}
                    onPress={pickImage}
                    activeOpacity={0.85}
                  >
                    <Pencil size={13} color="#FFFFFF" strokeWidth={2.5} />
                  </TouchableOpacity>
                </View>

                {/* Member Name */}
                <Text style={[styles.profileNameText, { color: colors.text }]}>
                  {displayMemberName}
                </Text>

                {/* Member Code / ID Badge */}
                {member?.memberCode ? (
                  <View style={[
                    styles.memberCodeBadge,
                    {
                      backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#EFF6FF',
                      borderColor: isDark ? 'rgba(59, 130, 246, 0.35)' : '#BFDBFE',
                    }
                  ]}>
                    <View style={[styles.memberCodeDot, { backgroundColor: isDark ? '#60A5FA' : '#2563EB' }]} />
                    <Text style={[styles.memberCodeLabel, { color: isDark ? '#93C5FD' : '#1D4ED8' }]}>
                      MEMBER ID: <Text style={{ fontWeight: '800' }}>{member.memberCode}</Text>
                    </Text>
                  </View>
                ) : null}
              </Animated.View>
            </>
          )}

          {/* ── All Buttons / Options Card ── */}
          <View 
            style={[
              styles.buttonsCard, 
              { 
                backgroundColor: colors.background,
              }
            ]}
          >
        {/* ── Account Section (Instagram-Style Flat, Borderless) ── */}
        <View style={styles.igSection}>
          <Text style={[styles.igSectionHeader, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
            {t('profile.accountSection') || 'Account'}
          </Text>

          {isSuperOrAdmin && (
            <>
              <MenuItem 
                icon={<Shield size={22} color={colors.text} strokeWidth={1.8} />} 
                title={t('profile.adminDashboard')} 
                sub={t('profile.adminDashboardSub')} 
                onPress={() => {
                  setViewMode('admin');
                  navigateFromProfile('AdminRoot');
                }}
                textColor={colors.text}
                subColor={colors.textSecondary}
              />
              <MenuItem 
                icon={<UserCheck size={22} color="#10B981" strokeWidth={1.8} />} 
                title="Registration Approvals" 
                sub={
                  pendingApprovalsCount > 0
                    ? `${pendingApprovalsCount} new registration request${pendingApprovalsCount > 1 ? 's' : ''} awaiting review`
                    : "Review and approve new member sign-ups"
                }
                badge={pendingApprovalsCount > 0 ? `${pendingApprovalsCount}` : undefined}
                badgeColor="#EF4444"
                onPress={() => navigateFromProfile('AdminRegistrationApprovals')}
                textColor={colors.text}
                subColor={colors.textSecondary}
              />
            </>
          )}
          <MenuItem 
            icon={<User size={22} color={colors.text} strokeWidth={1.8} />} 
            title={t('profile.myProfile')} 
            sub={t('profile.myProfileSub')} 
            onPress={() => setIsEditModalVisible(true)}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<CreditCard size={22} color={colors.text} strokeWidth={1.8} />} 
            title={t('profile.givingHistory')} 
            sub={t('profile.givingHistorySub')} 
            onPress={() => navigateFromProfile('GivingHistory')}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<Droplets size={22} color={colors.text} strokeWidth={1.8} />} 
            title="Baptism" 
            sub="Submit request & track approval status" 
            onPress={() => navigateFromProfile('BaptismRequest')}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<Briefcase size={22} color={colors.text} strokeWidth={1.8} />} 
            title="Job Circle & Calling" 
            sub="Church recruitment, staff roles & ministry calling" 
            onPress={() => navigation.navigate('JobCircle')}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<HeartHandshake size={22} color={colors.text} strokeWidth={1.8} />} 
            title="Church Volunteering" 
            sub="Apply to serve & view volunteer assignments" 
            onPress={() => navigateFromProfile('Volunteer')}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<MapPin size={22} color={colors.text} strokeWidth={1.8} />} 
            title="My Home Location" 
            sub={member?.locationSharingConsent ? "Location verified for pastoral care visits" : "Set map pin for Care Cell visits"} 
            badge={member?.locationSharingConsent ? "Verified" : undefined}
            badgeColor="#10B981"
            onPress={() => setIsLocationModalVisible(true)}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
        </View>

        {/* Gray Divider Band between sections (Instagram style) */}
        <View style={[styles.igSectionDividerBand, { backgroundColor: isDark ? '#141416' : '#F1F5F9' }]} />

        {/* ── Church Info Section ── */}
        <View style={styles.igSection}>
          <Text style={[styles.igSectionHeader, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
            {t('profile.churchSection') || 'CHURCH'}
          </Text>

          <MenuItem 
            icon={<Heart size={22} color={colors.text} strokeWidth={1.8} />} 
            title="Care Cells" 
            sub="My fellowship group and house visits" 
            onPress={() => navigateFromProfile('CareCell')} 
            textColor={colors.text} 
            subColor={colors.textSecondary} 
          />
          <MenuItem 
            icon={<Sparkles size={22} color={colors.text} strokeWidth={1.8} />} 
            title="Rhema Kids" 
            sub="Sunday School, child custody & Bible LMS" 
            onPress={() => navigation.navigate('KidsMinistry')} 
            textColor={colors.text} 
            subColor={colors.textSecondary} 
          />
          <MenuItem 
            icon={<Info size={22} color={colors.text} strokeWidth={1.8} />} 
            title={t('home.aboutUs') || t('profile.aboutChurch') || 'About Us'} 
            sub={t('home.aboutUsSub') || 'Our mission'} 
            onPress={() => navigateFromProfile('AboutUs')}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<Phone size={22} color={colors.text} strokeWidth={1.8} />} 
            title={t('home.contactUs') || t('profile.contactUs') || 'Contact Us'} 
            sub={t('home.contactUsSub') || 'Get in touch'} 
            onPress={() => navigateFromProfile('ContactUs')}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
        </View>

        {/* Gray Divider Band between sections (Instagram style) */}
        <View style={[styles.igSectionDividerBand, { backgroundColor: isDark ? '#141416' : '#F1F5F9' }]} />

        {/* ── Settings Section ── */}
        <View style={styles.igSection}>
          <Text style={[styles.igSectionHeader, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
            {t('profile.settingsSection') || 'Settings'}
          </Text>

          <MenuItem 
            icon={<Bell size={22} color={colors.text} strokeWidth={1.8} />} 
            title={t('profile.notifications')} 
            sub={t('profile.notificationsSub')} 
            onPress={() => {
              setIsLanguageModalVisible(false);
              setIsNotifyModalVisible(true);
            }}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<Globe size={22} color={colors.text} strokeWidth={1.8} />} 
            title={t('profile.language')} 
            value={`${currentLanguageOption.nativeName} (${currentLanguageOption.name})`} 
            onPress={() => {
              setIsNotifyModalVisible(false);
              setIsLanguageModalVisible(true);
            }}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
          <MenuItem 
            icon={<Palette size={22} color={colors.text} strokeWidth={1.8} />} 
            title="Appearance" 
            value={currentThemeOption?.name || 'Warm white'} 
            onPress={() => navigateFromProfile('Appearance')}
            textColor={colors.text}
            subColor={colors.textSecondary}
          />
        </View>

        {/* Gray Divider Band between sections */}
        {biometricAvailable && (
          <>
            <View style={[styles.igSectionDividerBand, { backgroundColor: isDark ? '#141416' : '#F1F5F9' }]} />

            {/* ── Security Section ── */}
            <View style={styles.igSection}>
              <Text style={[styles.igSectionHeader, { color: isDark ? '#A1A1AA' : '#64748B' }]}>
                {t('profile.securitySection') || 'Security'}
              </Text>

              <View style={styles.igRow}>
                <View style={styles.igIconWrap}>
                  <Lock size={22} color={colors.text} strokeWidth={1.8} />
                </View>
                <View style={styles.igContentWrap}>
                  <Text style={[styles.igTitle, { color: colors.text }]}>{t('profile.biometricLock')}</Text>
                  <Text style={[styles.igSub, { color: colors.textSecondary }]}>{t('profile.biometricSub')}</Text>
                </View>
                <Switch 
                  value={biometricEnabled} 
                  onValueChange={toggleBiometrics}
                  trackColor={{ false: isDark ? '#3F3F46' : '#E2E8F0', true: colors.accent || '#10B981' }}
                  thumbColor={Platform.OS === 'android' ? (biometricEnabled ? '#FFFFFF' : '#F4F3F4') : undefined}
                />
              </View>
            </View>
          </>
        )}

        {/* Gray Divider Band between sections */}
        <View style={[styles.igSectionDividerBand, { backgroundColor: isDark ? '#141416' : '#F1F5F9' }]} />

        {/* ── Sign Out Button ── */}
        <TouchableOpacity 
          style={[
            styles.signOutBtn,
            {
              backgroundColor: isDark ? '#18181B' : '#F8FAFC',
              borderColor: isDark ? '#27272A' : '#E2E8F0',
            }
          ]}
          onPress={() => {
            if (isDrawer && onCloseDrawer) onCloseDrawer();
            signOut();
          }}
          activeOpacity={0.8}
        >
          <LogOut size={18} color="#EF4444" style={{ marginRight: 8 }} />
          <Text style={{ color: '#EF4444', fontSize: 15, fontWeight: '700' }}>{t('profile.signOut')}</Text>
        </TouchableOpacity>

        <Text style={styles.versionTxt}>
          {t('profile.version')} {Constants.expoConfig?.version || '1.0.6'}
        </Text>
        </View>
      </ScrollView>

      {!isDrawer && (
      /* ── Floating Top Bar: Always fixed on top of screen & ScrollView (Never occluded!) ── */
      <View style={styles.floatingTopBar} pointerEvents="box-none">
        <View style={{ flex: 1 }} />

        <View style={styles.topBarRightButtons} pointerEvents="box-none">
          {/* Drop Down / Collapse Arrow Button */}
          <TouchableOpacity
            style={[
              styles.topBarBtn,
              {
                backgroundColor: isBannerExpanded 
                  ? 'rgba(0, 0, 0, 0.45)' 
                  : (isDark ? 'rgba(39, 39, 42, 0.95)' : '#FFFFFF'),
                borderWidth: 1.5,
                borderColor: isBannerExpanded 
                  ? 'rgba(255, 255, 255, 0.35)' 
                  : (isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 0, 0, 0.12)'),
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: isBannerExpanded ? 0.3 : 0.15,
                shadowRadius: 4,
                elevation: 6,
              }
            ]}
            onPress={toggleBanner}
            activeOpacity={0.75}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {isBannerExpanded ? (
              <ChevronUp size={22} color="#FFFFFF" strokeWidth={2.4} />
            ) : (
              <ChevronDown size={22} color={colors.text} strokeWidth={2.4} />
            )}
          </TouchableOpacity>

          {/* Palette / Theme Appearance Button */}
          <TouchableOpacity
            style={[
              styles.topBarBtn,
              {
                backgroundColor: isBannerExpanded 
                  ? 'rgba(0, 0, 0, 0.45)' 
                  : (isDark ? 'rgba(39, 39, 42, 0.95)' : '#FFFFFF'),
                borderWidth: 1.5,
                borderColor: isBannerExpanded 
                  ? 'rgba(255, 255, 255, 0.35)' 
                  : (isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 0, 0, 0.12)'),
                marginLeft: 10,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: isBannerExpanded ? 0.3 : 0.15,
                shadowRadius: 4,
                elevation: 6,
              }
            ]}
            onPress={() => navigation.navigate('Appearance')}
            activeOpacity={0.75}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Palette size={18} color={isBannerExpanded ? "#FFFFFF" : colors.text} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>
      )}

      {/* ── My Home Location Modal (Care Cell & Pastoral Visits) ── */}
      {isLocationModalVisible ? (
      <Modal
        visible={isLocationModalVisible}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setIsLocationModalVisible(false)}
      >
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <ModalSafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={['top', 'bottom']}>
            <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.surface} />
            <View style={{ flex: 1, backgroundColor: colors.background }}>

          {/* Modal Header */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.surface,
          }}>
            <TouchableOpacity 
              onPress={() => setIsLocationModalVisible(false)}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: isDark ? '#27272A' : '#F1F5F9',
              }}
              activeOpacity={0.7}
            >
              <ArrowLeft size={20} color={colors.text} />
            </TouchableOpacity>

            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>My Home Location</Text>
              <Text style={{ fontSize: 11, color: colors.textSecondary }}>Care Cell & Pastoral Visits</Text>
            </View>

            <View style={{ width: 38 }} />
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            {/* Info Notice Box */}
            <View style={{
              backgroundColor: isDark ? 'rgba(59, 130, 246, 0.12)' : '#EFF6FF',
              borderRadius: 12,
              padding: 14,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(59, 130, 246, 0.25)' : '#BFDBFE',
              marginBottom: 16,
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <MapPin size={18} color={isDark ? '#60A5FA' : '#2563EB'} style={{ marginRight: 8 }} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: isDark ? '#93C5FD' : '#1E40AF' }}>
                  Pastoral Visit Pin
                </Text>
              </View>
              <Text style={{ fontSize: 12.5, lineHeight: 18, color: isDark ? '#E2E8F0' : '#1E293B' }}>
                Your church profile shows your village/city as{' '}
                <Text style={{ fontWeight: '700' }}>
                  {member?.village || member?.city || member?.mailingCity || 'Not specified'}
                </Text>
                . Setting your home pin helps pastors and Care Cell leaders visit your home easily without getting lost.
              </Text>
            </View>

            {/* Interactive Google Map Box */}
            <View style={{
              borderRadius: 14,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              marginBottom: 14,
            }}>
              <MapView
                provider={PROVIDER_GOOGLE}
                style={{ width: '100%', height: 260 }}
                initialRegion={{
                  latitude: homeCoords?.latitude || member?.latitude || 15.4989,
                  longitude: homeCoords?.longitude || member?.longitude || 78.4836,
                  latitudeDelta: 0.015,
                  longitudeDelta: 0.015,
                }}
                onPress={(e) => {
                  const coords = e.nativeEvent.coordinate;
                  setHomeCoords({ latitude: coords.latitude, longitude: coords.longitude });
                }}
              >
                {homeCoords && (
                  <Marker
                    coordinate={homeCoords}
                    draggable
                    onDragEnd={(e) => {
                      const coords = e.nativeEvent.coordinate;
                      setHomeCoords({ latitude: coords.latitude, longitude: coords.longitude });
                    }}
                    title="My Residence"
                    description="Drag or tap to adjust exact pin"
                    pinColor="#2563EB"
                  />
                )}
              </MapView>

              {/* Pin notice footer */}
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 12,
                paddingVertical: 10,
                backgroundColor: isDark ? '#18181B' : '#F8FAFC',
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}>
                <Text style={{ fontSize: 11.5, color: colors.textSecondary, flex: 1, marginRight: 8 }}>
                  💡 Tap anywhere on the map or drag the blue pin to adjust.
                </Text>
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: isDark ? '#27272A' : '#EEF2FF',
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#C7D2FE',
                  }}
                  onPress={handleUseCurrentGPS}
                  disabled={fetchingGPS}
                >
                  {fetchingGPS ? (
                    <ActivityIndicator size="small" color="#2563EB" style={{ marginRight: 4 }} />
                  ) : (
                    <MapPin size={12} color="#2563EB" style={{ marginRight: 4 }} />
                  )}
                  <Text style={{ fontSize: 11, fontWeight: '700', color: isDark ? '#93C5FD' : '#2563EB' }}>
                    {fetchingGPS ? 'Locating...' : 'Use Current GPS'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Coordinates display */}
            {homeCoords && (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 10,
                borderRadius: 8,
                backgroundColor: isDark ? '#1C1917' : '#F8FAFC',
                marginBottom: 14,
                borderWidth: 1,
                borderColor: colors.border,
              }}>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                  Coordinates: {homeCoords.latitude.toFixed(6)}, {homeCoords.longitude.toFixed(6)}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <CheckCircle2 size={12} color="#10B981" style={{ marginRight: 4 }} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#10B981' }}>Pin Ready</Text>
                </View>
              </View>
            )}

            {/* Landmark Input */}
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text, marginBottom: 6 }}>
              Nearby Landmark or Directions (Optional)
            </Text>
            <TextInput
              style={{
                backgroundColor: colors.surface,
                color: colors.text,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 13.5,
                marginBottom: 14,
              }}
              placeholder="e.g. Opposite Rama temple, blue gate, 2nd house"
              placeholderTextColor={colors.textSecondary}
              value={homeLandmark}
              onChangeText={setHomeLandmark}
            />

            {/* Residential Address Input */}
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text, marginBottom: 6 }}>
              House / Street Address (Optional)
            </Text>
            <TextInput
              style={{
                backgroundColor: colors.surface,
                color: colors.text,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 13.5,
                marginBottom: 16,
              }}
              placeholder="e.g. Door No. 4/12B, Main Bazaar Street"
              placeholderTextColor={colors.textSecondary}
              value={homeAddressText}
              onChangeText={setHomeAddressText}
            />

            {/* Location Sharing Consent Switch */}
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 14,
              borderRadius: 12,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              marginBottom: 20,
            }}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text, marginBottom: 2 }}>
                  Share with Care Cell & Pastors
                </Text>
                <Text style={{ fontSize: 11.5, color: colors.textSecondary, lineHeight: 16 }}>
                  Allows pastors and your Care Cell leader to view this pin for scheduled pastoral visits.
                </Text>
              </View>
              <Switch
                value={locationConsent}
                onValueChange={setLocationConsent}
                trackColor={{ false: '#94A3B8', true: '#2563EB' }}
                thumbColor="#FFFFFF"
              />
            </View>

            {/* Action Buttons */}
            <TouchableOpacity
              style={{
                backgroundColor: '#2563EB',
                paddingVertical: 14,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                marginBottom: 12,
              }}
              onPress={handleSaveHomeLocation}
              disabled={savingLocation}
              activeOpacity={0.8}
            >
              {savingLocation ? (
                <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
              ) : (
                <Check size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              )}
              <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
                {savingLocation ? 'Saving Location...' : 'Save Verified Home Location'}
              </Text>
            </TouchableOpacity>

            {(member?.latitude || (member as any)?.locationData?.latitude) && (
              <TouchableOpacity
                style={{
                  paddingVertical: 12,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(239, 68, 68, 0.4)' : '#FCA5A5',
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#FEF2F2',
                }}
                onPress={handleRevokeHomeLocation}
                disabled={savingLocation}
                activeOpacity={0.8}
              >
                <Text style={{ color: '#EF4444', fontSize: 13, fontWeight: '700' }}>
                  Revoke Exact Location Sharing
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>
            </View>
          </ModalSafeAreaView>
        </SafeAreaProvider>
      </Modal>
      ) : null}

      {/* ── Edit Profile Screen (Full Screen, Theme-Styled) ── */}
      {isEditModalVisible ? (
      <Modal
        visible={isEditModalVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setIsEditModalVisible(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <StatusBar 
            barStyle={isDark ? "light-content" : "dark-content"} 
            backgroundColor={colors.background} 
          />

          {/* Full Screen Header */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ? StatusBar.currentHeight + 14 : 42) : 16,
            paddingBottom: 14,
            backgroundColor: colors.background,
          }}>
            <TouchableOpacity 
              onPress={() => setIsEditModalVisible(false)}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: isDark ? '#18181B' : '#E2E8F0',
              }}
              activeOpacity={0.7}
            >
              <ArrowLeft size={22} color={colors.text} />
            </TouchableOpacity>

            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.text, textAlign: 'center', flex: 1, marginHorizontal: 8 }}>
              {t('profile.editProfile') || 'My Profile'}
            </Text>

            {/* Balancer to guarantee exact horizontal centering */}
            <View style={{ width: 40 }} />
          </View>

          {/* Form Content */}
          <ScrollView 
            showsVerticalScrollIndicator={false} 
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 60 }}
            style={{ flex: 1, backgroundColor: colors.background }}
          >
            {/* ── Profile Image Section: Circular Avatar ── */}
            {localPhotoUrl ? (
              <View style={{ alignItems: 'center', marginBottom: 24, marginTop: 10 }}>
                {/* Circular User Avatar */}
                <View style={{ width: 130, height: 130, position: 'relative' }}>
                  <TouchableOpacity 
                    activeOpacity={0.9} 
                    onPress={pickImage}
                    style={{
                      width: 130,
                      height: 130,
                      borderRadius: 65,
                      overflow: 'hidden',
                      backgroundColor: isDark ? '#18181B' : '#FFFFFF',
                      borderWidth: 3.5,
                      borderColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E'),
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 4 },
                      shadowOpacity: isDark ? 0.3 : 0.15,
                      shadowRadius: 8,
                      elevation: 6,
                    }}
                  >
                    <CachedImage 
                      source={{ uri: localPhotoUrl }} 
                      style={{ width: '100%', height: '100%', borderRadius: 65 }} 
                      resizeMode="cover" 
                    />
                  </TouchableOpacity>

                  {/* Camera Badge on Circle Border */}
                  <TouchableOpacity
                    onPress={pickImage}
                    activeOpacity={0.85}
                    style={{
                      position: 'absolute',
                      bottom: 2,
                      right: 2,
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E'),
                      justifyContent: 'center',
                      alignItems: 'center',
                      borderWidth: 2.5,
                      borderColor: isDark ? colors.background : '#FFFFFF',
                      elevation: 4,
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.25,
                      shadowRadius: 3,
                    }}
                  >
                    <Camera size={17} color="#FFFFFF" strokeWidth={2.2} />
                  </TouchableOpacity>
                </View>

                {/* Action Buttons for user image */}
                <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
                  <TouchableOpacity 
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: isDark ? '#27272A' : '#F1F5F9',
                      paddingHorizontal: 16,
                      paddingVertical: 9,
                      borderRadius: 20,
                      gap: 6,
                    }} 
                    onPress={pickImage}
                    activeOpacity={0.7}
                  >
                    <Camera size={15} color={colors.text} strokeWidth={2} />
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                      {(t('profile.changePhoto') && t('profile.changePhoto') !== 'profile.changePhoto') ? t('profile.changePhoto') : 'Change Photo'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity 
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: isDark ? 'rgba(239,68,68,0.15)' : '#FEF2F2',
                      paddingHorizontal: 16,
                      paddingVertical: 9,
                      borderRadius: 20,
                      borderWidth: 1,
                      borderColor: 'rgba(239,68,68,0.25)',
                      gap: 6,
                    }} 
                    onPress={handleRemovePhoto}
                    activeOpacity={0.7}
                  >
                    <X size={15} color="#EF4444" strokeWidth={2.2} />
                    <Text style={{ color: '#EF4444', fontSize: 13, fontWeight: '700' }}>
                      {(t('profile.removePhoto') && t('profile.removePhoto') !== 'profile.removePhoto') ? t('profile.removePhoto') : 'Remove'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ alignItems: 'center', marginBottom: 24, marginTop: 10 }}>
                {/* Circular Placeholder Avatar */}
                <View style={{ width: 130, height: 130, position: 'relative' }}>
                  <TouchableOpacity 
                    activeOpacity={0.9} 
                    onPress={pickImage}
                    style={{
                      width: 130,
                      height: 130,
                      borderRadius: 65,
                      overflow: 'hidden',
                      backgroundColor: isDark ? '#27272A' : '#E2E8F0',
                      borderWidth: 3.5,
                      borderColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E'),
                      justifyContent: 'center',
                      alignItems: 'center',
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 4 },
                      shadowOpacity: isDark ? 0.3 : 0.15,
                      shadowRadius: 8,
                      elevation: 6,
                    }}
                  >
                    <User size={56} color={colors.accent || (isDark ? '#38BDF8' : '#0F766E')} strokeWidth={1.8} />
                  </TouchableOpacity>

                  {/* Camera Badge on Circle Border */}
                  <TouchableOpacity
                    onPress={pickImage}
                    activeOpacity={0.85}
                    style={{
                      position: 'absolute',
                      bottom: 2,
                      right: 2,
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E'),
                      justifyContent: 'center',
                      alignItems: 'center',
                      borderWidth: 2.5,
                      borderColor: isDark ? colors.background : '#FFFFFF',
                      elevation: 4,
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.25,
                      shadowRadius: 3,
                    }}
                  >
                    <Camera size={17} color="#FFFFFF" strokeWidth={2.2} />
                  </TouchableOpacity>
                </View>

                {/* Below cards: Display text matching user reference */}
                <Text style={{
                  fontSize: 24,
                  fontWeight: '800',
                  color: colors.text,
                  textAlign: 'center',
                  marginTop: 12,
                  letterSpacing: -0.3,
                }}>
                  Your profile
                </Text>

                <Text style={{
                  fontSize: 14.5,
                  lineHeight: 21,
                  color: colors.textSecondary,
                  textAlign: 'center',
                  marginTop: 6,
                  paddingHorizontal: 20,
                }}>
                  {'Add your photo and keep your details up to\ndate so your church family can reach you.'}
                </Text>

                {/* Choose Photo Button */}
                <TouchableOpacity 
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E'),
                    paddingVertical: 12,
                    paddingHorizontal: 24,
                    borderRadius: 25,
                    marginTop: 14,
                    gap: 8,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 3 },
                    shadowOpacity: 0.15,
                    shadowRadius: 6,
                    elevation: 3,
                  }}
                  onPress={pickImage}
                  activeOpacity={0.8}
                >
                  <Camera size={17} color="#FFFFFF" strokeWidth={2.2} />
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                    {(t('profile.uploadPhoto') && t('profile.uploadPhoto') !== 'profile.uploadPhoto') ? t('profile.uploadPhoto') : 'Choose Photo'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.firstName')}</Text>
              <TextInput 
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                value={editForm.firstName}
                onChangeText={(t) => setEditForm({...editForm, firstName: t})}
                placeholder={t('profile.firstName')}
                placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.lastName')}</Text>
              <TextInput 
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                value={editForm.lastName}
                onChangeText={(t) => setEditForm({...editForm, lastName: t})}
                placeholder={t('profile.lastName')}
                placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.email')}</Text>
              <TextInput 
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                value={editForm.email}
                onChangeText={(t) => setEditForm({...editForm, email: t})}
                placeholder={t('profile.email')}
                placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
                keyboardType="email-address"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.birthday')}</Text>
              <TouchableOpacity 
                style={[styles.input, { justifyContent: 'center', backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => {
                  setActiveDateField('dob');
                  setDatePickerVisibility(true);
                }}
              >
                <Text style={{ fontSize: 15, color: editForm.dob ? colors.text : (isDark ? '#71717A' : '#94a3b8') }}>
                  {editForm.dob ? formatDateDisplay(editForm.dob) : t('profile.selectDate')}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Mother Tongue</Text>
              <TouchableOpacity
                style={[
                  styles.input,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => setMotherTonguePickerVisible(true)}
              >
                <Text
                  style={{
                    fontSize: 15,
                    color: editForm.motherTongue ? colors.text : (isDark ? '#71717A' : '#94a3b8'),
                    flex: 1,
                  }}
                >
                  {editForm.motherTongue || 'Select Mother Tongue'}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {editForm.motherTongue ? (
                    <TouchableOpacity
                      onPress={() => setEditForm({ ...editForm, motherTongue: '' })}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <X size={16} color={colors.textSecondary} />
                    </TouchableOpacity>
                  ) : null}
                  <ChevronDown size={18} color={colors.textSecondary} />
                </View>
              </TouchableOpacity>
            </View>

            <MotherTonguePickerModal
              visible={isMotherTonguePickerVisible}
              selectedValue={editForm.motherTongue}
              onSelect={(val) => setEditForm({ ...editForm, motherTongue: val })}
              onClose={() => setMotherTonguePickerVisible(false)}
            />

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.baptismDate')}</Text>
              <TouchableOpacity 
                style={[styles.input, { justifyContent: 'center', backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => {
                  setActiveDateField('baptismDate');
                  setDatePickerVisibility(true);
                }}
              >
                <Text style={{ fontSize: 15, color: editForm.baptismDate ? colors.text : (isDark ? '#71717A' : '#94a3b8') }}>
                  {editForm.baptismDate ? formatDateDisplay(editForm.baptismDate) : t('profile.selectDate')}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.weddingAnniversaryDate')}</Text>
              <TouchableOpacity 
                style={[styles.input, { justifyContent: 'center', backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => {
                  setActiveDateField('anniversaryDate');
                  setDatePickerVisibility(true);
                }}
              >
                <Text style={{ fontSize: 15, color: editForm.anniversaryDate ? colors.text : (isDark ? '#71717A' : '#94a3b8') }}>
                  {editForm.anniversaryDate ? formatDateDisplay(editForm.anniversaryDate) : t('profile.selectDate')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Primary Skill */}
            <View style={styles.inputGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Primary Skill</Text>
                {editForm.primarySkill ? (
                  <TouchableOpacity onPress={() => setEditForm({ ...editForm, primarySkill: '' })}>
                    <Text style={{ fontSize: 11, color: '#dc2626', fontWeight: '600' }}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <TouchableOpacity 
                style={[styles.input, { justifyContent: 'space-between', flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => {
                  setActiveSkillField('primarySkill');
                  setSkillSearchText('');
                  setSelectedCategoryTab('all');
                  setCustomSkillInput('');
                  setSkillPickerVisible(true);
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8, flexWrap: 'wrap', gap: 4 }}>
                  <Award size={16} color={editForm.primarySkill ? (colors.accent || '#0F766E') : (isDark ? '#71717A' : '#94a3b8')} style={{ marginRight: 4 }} />
                  {parseSkillsList(editForm.primarySkill).length > 0 ? (
                    parseSkillsList(editForm.primarySkill).map((sk, idx) => (
                      <View key={idx} style={{ backgroundColor: isDark ? 'rgba(56, 189, 248, 0.15)' : '#F0FDF4', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: isDark ? 'rgba(56, 189, 248, 0.3)' : '#BBF7D0' }}>
                        <Text style={{ fontSize: 12, color: isDark ? '#38BDF8' : '#166534', fontWeight: '700' }}>{sk}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={{ fontSize: 15, color: isDark ? '#71717A' : '#94a3b8' }}>Select Primary Skills</Text>
                  )}
                </View>
                <ChevronRight size={18} color={isDark ? '#71717A' : '#94a3b8'} />
              </TouchableOpacity>
            </View>

            {/* Secondary Skill */}
            <View style={styles.inputGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Secondary Skill</Text>
                {editForm.secondarySkill ? (
                  <TouchableOpacity onPress={() => setEditForm({ ...editForm, secondarySkill: '' })}>
                    <Text style={{ fontSize: 11, color: '#dc2626', fontWeight: '600' }}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <TouchableOpacity 
                style={[styles.input, { justifyContent: 'space-between', flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => {
                  setActiveSkillField('secondarySkill');
                  setSkillSearchText('');
                  setSelectedCategoryTab('all');
                  setCustomSkillInput('');
                  setSkillPickerVisible(true);
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8, flexWrap: 'wrap', gap: 4 }}>
                  <Sparkles size={16} color={editForm.secondarySkill ? (colors.accent || '#4338CA') : (isDark ? '#71717A' : '#94a3b8')} style={{ marginRight: 4 }} />
                  {parseSkillsList(editForm.secondarySkill).length > 0 ? (
                    parseSkillsList(editForm.secondarySkill).map((sk, idx) => (
                      <View key={idx} style={{ backgroundColor: isDark ? 'rgba(192, 132, 252, 0.15)' : '#F5F3FF', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: isDark ? 'rgba(192, 132, 252, 0.3)' : '#DDD6FE' }}>
                        <Text style={{ fontSize: 12, color: isDark ? '#C084FC' : '#4338ca', fontWeight: '700' }}>{sk}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={{ fontSize: 15, color: isDark ? '#71717A' : '#94a3b8' }}>Select Secondary Skills</Text>
                  )}
                </View>
                <ChevronRight size={18} color={isDark ? '#71717A' : '#94a3b8'} />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.phoneManagedByAuth')}</Text>
              <TextInput 
                style={[styles.input, { backgroundColor: isDark ? '#18181B' : '#f1f5f9', borderColor: colors.border, color: colors.textSecondary }]}
                value={user?.phoneNumber || ''}
                editable={false}
              />
            </View>

            <View style={styles.inputRow}>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.city')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                  value={editForm.city}
                  onChangeText={(t) => setEditForm({...editForm, city: t})}
                  placeholder={t('profile.city')}
                  placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
                />
              </View>
              <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.state')}</Text>
                <TextInput 
                  style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                  value={editForm.mailingState}
                  onChangeText={(t) => setEditForm({...editForm, mailingState: t})}
                  placeholder={t('profile.state')}
                  placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('profile.streetAddress')}</Text>
              <TextInput 
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                value={editForm.mailingStreet}
                onChangeText={(t) => setEditForm({...editForm, mailingStreet: t})}
                placeholder={t('profile.streetAddress')}
                placeholderTextColor={isDark ? '#71717A' : '#94A3B8'}
                multiline
              />
            </View>

            <TouchableOpacity 
              style={[styles.saveBtn, { backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E') }, updating && { opacity: 0.7 }]} 
              onPress={handleUpdateProfile}
              disabled={updating}
            >
              {updating ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>{t('profile.updateProfileBtn')}</Text>
              )}
            </TouchableOpacity>
            
            <View style={{ height: 60 }} />
          </ScrollView>

          <DateTimePickerModal
            isVisible={isDatePickerVisible}
            mode="date"
            onConfirm={handleConfirmDate}
            onCancel={() => setDatePickerVisibility(false)}
            date={
              activeDateField && editForm[activeDateField] 
              ? new Date(editForm[activeDateField]) 
              : new Date()
            }
            maximumDate={new Date()}
          />

          {/* Skill Picker Modal */}
          <Modal
            visible={skillPickerVisible}
            transparent
            animationType="slide"
            onRequestClose={() => setSkillPickerVisible(false)}
          >
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}
            >
              <View style={{ width: '100%', backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, height: skillSearchText.trim().length > 0 ? '90%' : '82%' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {activeSkillField === 'primarySkill' ? (
                      <Award size={20} color={colors.accent || (isDark ? '#38BDF8' : '#0F766E')} style={{ marginRight: 8 }} />
                    ) : (
                      <Sparkles size={20} color={colors.accent || (isDark ? '#C084FC' : '#4338CA')} style={{ marginRight: 8 }} />
                    )}
                    <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>
                      {activeSkillField === 'primarySkill' ? 'Select Primary Skill' : 'Select Secondary Skill'}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setSkillPickerVisible(false)} style={{ backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#1a2d5a'), paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14 }}>
                    <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>Done</Text>
                  </TouchableOpacity>
                </View>

                {/* Category Tabs - hide when searching to give full height to search results */}
                {!skillSearchText.trim() && (
                  <View style={{ paddingVertical: 10, paddingHorizontal: 16 }}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                      <TouchableOpacity
                        style={[
                          styles.catTab,
                          { backgroundColor: isDark ? '#1F1F23' : '#f1f5f9' },
                          selectedCategoryTab === 'all' && { backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E') }
                        ]}
                        onPress={() => setSelectedCategoryTab('all')}
                      >
                        <Text style={[styles.catTabTxt, { color: selectedCategoryTab === 'all' ? '#FFFFFF' : colors.textSecondary }]}>All Skills</Text>
                      </TouchableOpacity>
                      {CHURCH_SKILL_CATEGORIES.map(cat => (
                        <TouchableOpacity
                          key={cat.id}
                          style={[
                            styles.catTab,
                            { backgroundColor: isDark ? '#1F1F23' : '#f1f5f9' },
                            selectedCategoryTab === cat.id && { backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E') }
                          ]}
                          onPress={() => setSelectedCategoryTab(cat.id)}
                        >
                          <Text style={[styles.catTabTxt, { color: selectedCategoryTab === cat.id ? '#FFFFFF' : colors.textSecondary }]}>{cat.name}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}

                {/* Search Input */}
                <View style={{ paddingHorizontal: 16, marginTop: skillSearchText.trim() ? 8 : 0, marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: isDark ? '#18181B' : '#f1f5f9', borderRadius: 10, paddingHorizontal: 12, height: 40, borderWidth: 1, borderColor: colors.border }}>
                    <Search size={16} color={isDark ? '#71717A' : '#94a3b8'} style={{ marginRight: 8 }} />
                    <TextInput
                      placeholder="Search skill..."
                      placeholderTextColor={isDark ? '#71717A' : '#94a3b8'}
                      value={skillSearchText}
                      onChangeText={setSkillSearchText}
                      style={{ flex: 1, fontSize: 13, color: colors.text }}
                    />
                    {skillSearchText ? (
                      <TouchableOpacity onPress={() => setSkillSearchText('')}>
                        <X size={14} color={isDark ? '#71717A' : '#94a3b8'} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                {/* Skills List */}
                <ScrollView style={{ paddingHorizontal: 16, flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={true} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
                  {filteredSkillList.map((skill) => {
                    const currentSelected = activeSkillField ? parseSkillsList(editForm[activeSkillField]) : [];
                    const isSelected = currentSelected.includes(skill);
                    return (
                      <TouchableOpacity
                        key={skill}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingVertical: 12,
                          paddingHorizontal: 12,
                          borderBottomWidth: 1,
                          borderBottomColor: colors.border,
                          backgroundColor: isSelected ? (isDark ? '#27272A' : '#eff6ff') : 'transparent',
                          borderRadius: 8
                        }}
                        onPress={() => {
                          if (activeSkillField) {
                            const exists = currentSelected.includes(skill);
                            const updated = exists
                              ? currentSelected.filter(s => s !== skill)
                              : [...currentSelected, skill];
                            setEditForm(prev => ({ ...prev, [activeSkillField]: updated.join(', ') }));
                          }
                        }}
                      >
                        <Text style={{ fontSize: 14, fontWeight: isSelected ? '700' : '500', color: isSelected ? (colors.accent || (isDark ? '#38BDF8' : '#1a2d5a')) : colors.text }}>
                          {skill}
                        </Text>
                        {isSelected && <Check size={18} color={colors.accent || (isDark ? '#38BDF8' : '#1a2d5a')} />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Custom Skill Input & Apply Button (Moved up safely above device navigation buttons) */}
                <View style={{ 
                  paddingHorizontal: 16, 
                  paddingTop: 12, 
                  paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 36 : 24) + 12, 
                  borderTopWidth: 1, 
                  borderTopColor: colors.border, 
                  backgroundColor: colors.surface 
                }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginBottom: 8, textTransform: 'uppercase' }}>
                    Or Add Custom Skill
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <TextInput
                      style={{ 
                        flex: 1, 
                        borderWidth: 1, 
                        borderColor: colors.border, 
                        borderRadius: 12, 
                        paddingHorizontal: 14, 
                        height: 44, 
                        color: colors.text, 
                        backgroundColor: isDark ? '#18181B' : '#FFFFFF', 
                        fontSize: 13 
                      }}
                      placeholder="Type custom skill..."
                      placeholderTextColor={isDark ? '#71717A' : '#94a3b8'}
                      value={customSkillInput}
                      onChangeText={setCustomSkillInput}
                    />
                    <TouchableOpacity
                      style={{ 
                        backgroundColor: colors.accent || (isDark ? '#38BDF8' : '#0F766E'), 
                        paddingHorizontal: 18, 
                        height: 44,
                        borderRadius: 12, 
                        justifyContent: 'center', 
                        alignItems: 'center' 
                      }}
                      onPress={() => {
                        if (customSkillInput.trim() && activeSkillField) {
                          const trimmed = customSkillInput.trim();
                          const current = parseSkillsList(editForm[activeSkillField]);
                          if (!current.includes(trimmed)) {
                            setEditForm(prev => ({ ...prev, [activeSkillField]: [...current, trimmed].join(', ') }));
                          }
                          setCustomSkillInput('');
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Apply</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </KeyboardAvoidingView>
          </Modal>
        </SafeAreaView>
      </Modal>
      ) : null}

      {/* ── Language Selection Modal ── */}
      {isLanguageModalVisible ? (
      <Modal
        visible={isLanguageModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLanguageModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom + 24, 36) }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('profile.selectLanguage')}</Text>
              <TouchableOpacity onPress={() => setIsLanguageModalVisible(false)}>
                <X size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false} bounces={false}>
              <View style={styles.langList}>
                {languages.map((lang) => (
                  <TouchableOpacity 
                    key={lang.code}
                    style={[
                      styles.langItem,
                      { backgroundColor: isDark ? '#18181B' : '#f8fafc', borderColor: colors.border },
                      language === lang.code && { backgroundColor: isDark ? '#27272A' : '#eff6ff', borderColor: colors.accent || '#0F766E' }
                    ]}
                    onPress={() => {
                      setLanguage(lang.code);
                      setTimeout(() => setIsLanguageModalVisible(false), 200);
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={[
                        { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
                        language === lang.code
                          ? { backgroundColor: colors.accent || '#0F766E' }
                          : { backgroundColor: isDark ? '#27272A' : '#f1f5f9' }
                      ]}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: language === lang.code ? '#fff' : colors.textSecondary }}>
                          {lang.nativeName.charAt(0)}
                        </Text>
                      </View>
                      <View>
                        <Text style={[
                          styles.langName,
                          { color: colors.text },
                          language === lang.code && { color: colors.accent || '#0F766E' }
                        ]}>{lang.nativeName}</Text>
                        <Text style={[styles.langNative, { color: colors.textSecondary }]}>{lang.name}</Text>
                      </View>
                    </View>
                    {language === lang.code && (
                      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent || '#0F766E', justifyContent: 'center', alignItems: 'center' }}>
                        <Check size={14} color="#fff" />
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* ── Notification Preferences Modal ── */}
      {isNotifyModalVisible ? (
      <Modal
        visible={isNotifyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsNotifyModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.bottomSheetContent, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom + 24, 36) }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('profile.notifications')}</Text>
              <TouchableOpacity onPress={() => setIsNotifyModalVisible(false)}>
                <X size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.notifyList}>
              <View style={styles.notifyItem}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.notifyName, { color: colors.text }]}>{t('profile.dailyPromiseNotif')}</Text>
                  <Text style={[styles.notifyDesc, { color: colors.textSecondary }]}>{t('profile.dailyPromiseNotifDesc')}</Text>
                </View>
                <Switch 
                  value={dailyPromiseNotify} 
                  onValueChange={setDailyPromiseNotify}
                  trackColor={{ false: isDark ? '#3F3F46' : '#e2e8f0', true: colors.accent || '#0F766E' }}
                />
              </View>

              <View style={styles.notifyItem}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.notifyName, { color: colors.text }]}>{t('profile.newSermonsNotif')}</Text>
                  <Text style={[styles.notifyDesc, { color: colors.textSecondary }]}>{t('profile.newSermonsNotifDesc')}</Text>
                </View>
                <Switch 
                  value={newSermonNotify} 
                  onValueChange={setNewSermonNotify}
                  trackColor={{ false: isDark ? '#3F3F46' : '#e2e8f0', true: colors.accent || '#0F766E' }}
                />
              </View>

              <View style={styles.notifyItem}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.notifyName, { color: colors.text }]}>{t('profile.eventsNotif')}</Text>
                  <Text style={[styles.notifyDesc, { color: colors.textSecondary }]}>{t('profile.eventsNotifDesc')}</Text>
                </View>
                <Switch 
                  value={eventReminderNotify} 
                  onValueChange={setEventReminderNotify}
                  trackColor={{ false: isDark ? '#3F3F46' : '#e2e8f0', true: colors.accent || '#0F766E' }}
                />
              </View>

              <View style={styles.notifyItem}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.notifyName, { color: colors.text }]}>{t('profile.prayerNotif')}</Text>
                  <Text style={[styles.notifyDesc, { color: colors.textSecondary }]}>{t('profile.prayerNotifDesc')}</Text>
                </View>
                <Switch 
                  value={prayerNotify} 
                  onValueChange={setPrayerNotify}
                  trackColor={{ false: isDark ? '#3F3F46' : '#e2e8f0', true: colors.accent || '#0F766E' }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* Success Modal */}
      {successModalVisible ? (
      <Modal visible={successModalVisible} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 32, width: '100%', alignItems: 'center', elevation: 10, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 20 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <CheckCircle2 size={32} color="#16a34a" />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '700', color: '#1e293b', marginBottom: 8 }}>{t('profile.successTitle')}</Text>
            <Text style={{ fontSize: 15, color: '#64748b', textAlign: 'center', marginBottom: 24, lineHeight: 22 }}>
              {successMessage}
            </Text>
            <TouchableOpacity 
              style={{ backgroundColor: '#1a2d5a', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 24, width: '100%', alignItems: 'center' }}
              onPress={() => setSuccessModalVisible(false)}
            >
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{t('common.ok')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* Info / Coming Soon Modal */}
      {infoModalVisible ? (
      <Modal visible={infoModalVisible} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 32, width: '100%', alignItems: 'center', elevation: 10, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 20 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <HelpCircle size={32} color="#0284c7" />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '700', color: '#1e293b', marginBottom: 8 }}>Coming Soon!</Text>
            <Text style={{ fontSize: 15, color: '#64748b', textAlign: 'center', marginBottom: 24, lineHeight: 22 }}>
              {infoMessage}
            </Text>
            <TouchableOpacity 
              style={{ backgroundColor: '#0284c7', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 24, width: '100%', alignItems: 'center' }}
              onPress={() => setInfoModalVisible(false)}
            >
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{t('common.ok')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      ) : null}

      {/* Confirm Modal */}
      {confirmModalVisible ? (
      <Modal visible={confirmModalVisible} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 32, width: '100%', alignItems: 'center', elevation: 10, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 20 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: confirmConfig.isDestructive ? '#fee2e2' : '#e0e7ff', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <HelpCircle size={32} color={confirmConfig.isDestructive ? '#ef4444' : '#4f46e5'} />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '700', color: '#1e293b', marginBottom: 8 }}>{confirmConfig.title}</Text>
            <Text style={{ fontSize: 15, color: '#64748b', textAlign: 'center', marginBottom: 28, lineHeight: 22 }}>
              {confirmConfig.message}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, width: '100%' }}>
              <TouchableOpacity 
                style={{ flex: 1, backgroundColor: '#f1f5f9', paddingVertical: 14, borderRadius: 24, alignItems: 'center' }}
                onPress={() => setConfirmModalVisible(false)}
                disabled={updating}
              >
                <Text style={{ color: '#64748b', fontSize: 15, fontWeight: '700' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={{ flex: 1, backgroundColor: confirmConfig.isDestructive ? '#ef4444' : '#1a2d5a', paddingVertical: 14, borderRadius: 24, alignItems: 'center' }}
                onPress={() => confirmConfig.onConfirm()}
                disabled={updating}
              >
                {updating ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{confirmConfig.isDestructive ? t('common.delete') : t('common.confirm')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      ) : null}
      </>
      )}
    </View>
  );
}

function MenuItem({ icon, title, sub, value, badge, badgeColor, onPress, textColor, subColor }: any) {
  return (
    <TouchableOpacity 
      style={styles.igRow} 
      onPress={onPress}
      activeOpacity={0.65}
    >
      <View style={styles.igIconWrap}>
        {icon}
      </View>
      <View style={styles.igContentWrap}>
        <Text style={[styles.igTitle, { color: textColor || '#0F172A' }]}>{title}</Text>
        {sub ? <Text style={[styles.igSub, { color: subColor || '#64748B' }]}>{sub}</Text> : null}
      </View>
      {badge ? (
        <View style={[styles.menuBadgePill, { backgroundColor: badgeColor || '#EF4444' }]}>
          <Text style={styles.menuBadgePillTxt}>{badge}</Text>
        </View>
      ) : null}
      {value ? (
        <Text style={[styles.igValue, { color: subColor || '#64748B' }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      <ChevronRight size={18} color={subColor || '#94A3B8'} strokeWidth={1.8} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Side Drawer Header (matches reference drawer layout)
  drawerHeaderSection: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    position: 'relative',
    overflow: 'hidden',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  drawerBackBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingRight: 8,
    marginBottom: 14,
  },
  drawerProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  drawerAvatarWrap: {
    width: 76,
    height: 76,
    position: 'relative',
  },
  drawerAvatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
  },
  drawerAvatarInitial: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
  },
  drawerCameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  drawerProfileTextCol: {
    flex: 1,
    gap: 3,
  },
  drawerProfileName: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 22,
  },
  drawerProfileSub: {
    fontSize: 13,
    fontWeight: '500',
  },

  // Top Cover Banner (Collapsible with Background Image)
  headerContainer: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  collapsibleBanner: {
    width: '100%',
    overflow: 'hidden',
  },
  bannerImgFullTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  floatingTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : (StatusBar.currentHeight ? StatusBar.currentHeight + 8 : 40),
  },
  persistentTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : (StatusBar.currentHeight ? StatusBar.currentHeight + 8 : 40),
  },
  topBarRightButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topBarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarAndNameSection: {
    alignItems: 'center',
    width: '100%',
    paddingBottom: 16,
  },
  avatarWrapper: {
    width: 104,
    height: 104,
    position: 'relative',
  },
  avatarOverlapCircle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 4,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarOverlapImg: {
    width: '100%',
    height: '100%',
    borderRadius: 50,
  },
  avatarFallbackCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarPencilBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2.5,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  profileNameText: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 12,
    letterSpacing: 0.3,
  },
  memberCodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
  },
  memberCodeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  memberCodeLabel: {
    fontSize: 11,
    letterSpacing: 0.5,
    fontWeight: '600',
  },

  // All Buttons Card
  buttonsCard: {
    marginTop: 4,
    paddingTop: 8,
    paddingBottom: 24,
    overflow: 'hidden',
  },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, alignItems: 'center', alignSelf: 'stretch' },
  themeToggle: { backgroundColor: 'rgba(255,255,255,0.15)', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  themeToggleText: { color: '#fff', fontSize: 10, fontWeight: '800' },

  avatarContainer: { alignItems: 'center', marginTop: 0 },
  avatarCircle: { 
    width: 90, height: 90, borderRadius: 45, backgroundColor: '#c0392b', 
    justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#e0c88a'
  },
  avatarImg: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: '#e0c88a' },
  avatarText: { color: '#fff', fontSize: 32, fontWeight: '800' },
  verifiedBadge: { 
    position: 'absolute', 
    bottom: 0, 
    right: -5, 
    backgroundColor: '#FCD34D', 
    width: 24, 
    height: 24, 
    borderRadius: 12, 
    justifyContent: 'center', 
    alignItems: 'center', 
    borderWidth: 2, 
    borderColor: '#1a2d5a',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 3
  },

  userInfo: { alignItems: 'center', marginTop: 15 },
  userName: { fontSize: 20, fontWeight: '800', color: '#fff' },
  userSub: { fontSize: 12, color: '#aac4e8', marginTop: 4 },
  
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15 },
  badge: { backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  badgeActive: { backgroundColor: 'rgba(252,211,77,0.2)' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 20,
    width: '100%'
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  statIconContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8
  },
  statTextCol: {
    justifyContent: 'center',
    flex: 1
  },
  statLabel: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 2
  },
  statValue: {
    color: '#cbd5e1',
    fontSize: 9,
    fontWeight: '500'
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginHorizontal: 10
  },

  scrollContent: { paddingBottom: 150 },

  // Menu List - Instagram Style (Flat, Borderless, Group Divider Bands)
  sectionLabel: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 0.8, marginHorizontal: 25, marginTop: 25, marginBottom: 12 },
  igSection: {
    paddingVertical: 6,
  },
  igSectionHeader: {
    fontSize: 13.5,
    fontWeight: '700',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
    letterSpacing: -0.1,
  },
  igSectionDividerBand: {
    height: 8,
    width: '100%',
  },
  igRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  igIconWrap: {
    width: 26,
    height: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  igContentWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  igTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  igSub: {
    fontSize: 12,
    marginTop: 2,
    letterSpacing: -0.1,
  },
  igValue: {
    fontSize: 14,
    marginRight: 8,
    fontWeight: '400',
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 100,
    alignSelf: 'center',
    marginTop: 32,
    marginBottom: 20,
    borderWidth: 1,
  },

  // Modal
  modalOverlay: { 
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)', 
    justifyContent: 'flex-end', 
    zIndex: 1000 
  },
  modalContent: { 
    backgroundColor: '#fff', 
    borderTopLeftRadius: 30, 
    borderTopRightRadius: 30, 
    height: '85%',
    padding: 24, 
    zIndex: 1001,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 10
  },
  bottomSheetContent: {
    backgroundColor: '#fff', 
    borderTopLeftRadius: 30, 
    borderTopRightRadius: 30, 
    padding: 24, 
    paddingBottom: 120, // Keep this high to clear the tab bar
    zIndex: 1001,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 10
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#1a2d5a' },
  closeText: { color: '#ef4444', fontWeight: '700' },
  modalScroll: { flex: 1 },
  
  photoEditSection: { alignItems: 'center', marginBottom: 30, backgroundColor: '#f8fafc', padding: 20, borderRadius: 20, borderStyle: 'dashed', borderWidth: 1, borderColor: '#cbd5e1' },
  modalAvatarCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#c0392b', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  modalAvatarImg: { width: 80, height: 80, borderRadius: 40 },
  modalAvatarText: { color: '#fff', fontSize: 28, fontWeight: '800' },
  changePhotoBtn: { backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d5a' },
  changePhotoText: { color: '#1a2d5a', fontSize: 12, fontWeight: '700' },
  removePhotoBtn: { backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#ef4444' },
  removePhotoText: { color: '#ef4444', fontSize: 12, fontWeight: '700' },

  inputGroup: { marginBottom: 20 },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 8, marginLeft: 4 },
  input: { 
    backgroundColor: '#f8fafc', 
    borderWidth: 1.5, 
    borderColor: '#e2e8f0', 
    borderRadius: 15, 
    padding: 15, 
    fontSize: 15, 
    color: '#1e293b' 
  },
  saveBtn: { 
    backgroundColor: '#1a2d5a', 
    padding: 18, 
    borderRadius: 15, 
    alignItems: 'center', 
    marginTop: 10,
    marginBottom: 40,
    elevation: 4,
    shadowColor: '#1a2d5a',
    shadowOpacity: 0.3,
    shadowRadius: 10
  },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  versionTxt: { textAlign: 'center', fontSize: 11, color: '#cbd5e1', marginTop: 40 },

  // Language Modal
  langList: { gap: 6 },
  langItem: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingVertical: 10,
    paddingHorizontal: 14, 
    borderRadius: 12, 
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0'
  },
  langItemActive: { 
    backgroundColor: '#eff6ff', 
    borderColor: '#1a2d5a' 
  },
  langName: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  langTextActive: { color: '#1a2d5a' },
  langNative: { fontSize: 11, color: '#64748b', marginTop: 1 },

  // Notification Modal
  notifyList: { gap: 16 },
  notifyItem: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingVertical: 8 
  },
  notifyName: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  notifyDesc: { fontSize: 12, color: '#64748b', marginTop: 2 },

  catTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
  },
  catTabActive: {
    backgroundColor: '#1a2d5a',
  },
  catTabTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  catTabTxtActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  menuBadgePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginRight: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBadgePillTxt: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
});
