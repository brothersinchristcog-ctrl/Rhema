import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Switch,
  Platform,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import Svg, {
  Rect,
  Circle,
  Path,
  Ellipse,
  Polygon,
  G,
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
} from 'react-native-svg';
import {
  ArrowLeft,
  Camera,
  Image as ImageIcon,
  AlertTriangle,
  ShieldCheck,
  UserCheck,
  User,
  Star,
  Plus,
  Check,
  Calendar,
} from 'lucide-react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import * as ImagePicker from 'expo-image-picker';
import storage from '@react-native-firebase/storage';
import {
  calculateChildAge,
  getRecommendedClassTier,
  isChildEligibleForClass,
  AuthorizedGuardian,
  KidsClassRecord,
} from '../../../types/KidsMinistryTypes';
import { useAdminTheme } from '../../../utils/adminThemeHelper';
import KidsMinistryService from '../../../services/KidsMinistryService';

interface Props {
  visible: boolean;
  onClose: () => void;
  churchId: string;
  member: any;
  existingFamilyMembers?: any[];
  initialClasses?: KidsClassRecord[];
  onChildEnrolled?: () => void;
}

const COMMON_ALLERGIES = ['Peanuts', 'Dust / Asthma', 'Dairy', 'Eggs', 'Gluten', 'Penicillin'];
const EMPTY_FAMILY_ARRAY: any[] = [];

function buildDefaultGuardians(member: any, existingFamilyMembers: any[] = []): AuthorizedGuardian[] {
  if (!member) return [];
  const parentName = member.name || `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'Parent';
  const list: AuthorizedGuardian[] = [
    {
      id: member.id || 'p1',
      name: parentName,
      relationship: 'Father',
      phone: member.phone || '',
      isPrimaryContact: true,
      canPickup: true,
    },
  ];
  const familyList = existingFamilyMembers || EMPTY_FAMILY_ARRAY;
  const spouse = familyList.find(
    (c: any) =>
      c.relation === 'Wife' ||
      c.relation === 'Mother' ||
      c.Relation === 'Wife' ||
      c.Relation === 'Mother'
  );
  if (spouse) {
    const spouseName = `${spouse.FirstName || spouse.firstName || ''} ${spouse.LastName || spouse.lastName || ''}`.trim() || spouse.Name;
    list.push({
      id: spouse.id || spouse.Id || 'p2',
      name: spouseName || 'Mother',
      relationship: 'Mother',
      phone: spouse.Phone || spouse.phone || '',
      isPrimaryContact: false,
      canPickup: true,
    });
  }
  return list;
}

function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return 'DD-MM-YYYY';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [year, month, day] = dateStr.split('-');
    return `${day}-${month}-${year}`;
  }
  return dateStr;
}

export default function EnrollChildModal({
  visible,
  onClose,
  churchId,
  member,
  existingFamilyMembers = EMPTY_FAMILY_ARRAY,
  initialClasses,
  onChildEnrolled,
}: Props) {
  const {
    isDark,
    screenBg,
    cardSurface,
    secondarySurface,
    primaryText,
    secondaryText,
    borderColor,
    barStyle,
  } = useAdminTheme();
  const { width: windowWidth } = useWindowDimensions();
  const amberAccent = isDark ? '#FBBF24' : '#D97706';
  const coralAccent = '#FB7142';
  const navyAccent = isDark ? '#FFFFFF' : '#1E1B4B';
  const navyAccentText = isDark ? '#0F172A' : '#FFFFFF';
  const primaryActionBg = isDark ? '#FFFFFF' : '#1E1B4B';
  const primaryActionText = isDark ? '#000000' : '#FFFFFF';
  const softFieldBg = isDark ? secondarySurface : '#F4F5FA';
  const [submitting, setSubmitting] = useState(false);
  const [selectedPhotoUri, setSelectedPhotoUri] = useState<string | null>(null);
  const [selectedFamilyIndex, setSelectedFamilyIndex] = useState<number | null>(null);

  // Form State
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState(''); // YYYY-MM-DD (user selects or auto-fills from household)
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [allergiesList, setAllergiesList] = useState<string[]>([]);
  const [customAllergy, setCustomAllergy] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');

  // Guardians State - pure state initialization, ZERO useEffect calls
  const [guardians, setGuardians] = useState<AuthorizedGuardian[]>(() =>
    buildDefaultGuardians(member, existingFamilyMembers)
  );

  const [newGuardianName, setNewGuardianName] = useState('');
  const [newGuardianRelation, setNewGuardianRelation] = useState('Mother');
  const [newGuardianPhone, setNewGuardianPhone] = useState('');
  const [showAddGuardian, setShowAddGuardian] = useState(false);

  // Step 4: Release Consent State (default safe: false)
  const [canLeaveClassIndependently, setCanLeaveClassIndependently] = useState(false);
  const [canLeavePremisesIndependently, setCanLeavePremisesIndependently] = useState(false);
  const [teacherInstructions, setTeacherInstructions] = useState('');

  // Derived age & class recommendation + eligible classrooms (reuse parent-loaded classes to avoid duplicate listener)
  const [availableClasses, setAvailableClasses] = useState<KidsClassRecord[]>(() => initialClasses || []);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);

  useEffect(() => {
    if (initialClasses && initialClasses.length > 0) {
      setAvailableClasses(initialClasses);
      return;
    }
    if (!visible || !churchId) return;
    const unsub = KidsMinistryService.subscribeToClasses(churchId, list => {
      setAvailableClasses(list);
    });
    return () => unsub();
  }, [visible, churchId, initialClasses]);

  const calculatedAge = calculateChildAge(dob);
  const recommendedTier = getRecommendedClassTier(calculatedAge);
  const eligibleClasses = availableClasses.filter(cls => isChildEligibleForClass(calculatedAge, cls));
  const selectedClassObj =
    eligibleClasses.find(c => c.id === selectedClassId) ||
    eligibleClasses.find(c => c.tier === recommendedTier.tier) ||
    eligibleClasses[0] ||
    null;

  // Photo Picker (Gallery & Camera)
  const handlePickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.6,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedPhotoUri(result.assets[0].uri);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not select photo');
    }
  };

  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera Permission', 'Please allow camera access to take a child photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.6,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedPhotoUri(result.assets[0].uri);
      }
    } catch (e: any) {
      Alert.alert('Camera Error', e.message || 'Could not capture photo');
    }
  };

  const promptPhotoSource = () => {
    Alert.alert('Child Profile Picture', 'Choose a photo source:', [
      { text: 'Upload from Gallery', onPress: handlePickPhoto },
      { text: 'Take Photo using Camera', onPress: handleTakePhoto },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const toggleAllergy = (allergy: string) => {
    if (allergiesList.includes(allergy)) {
      setAllergiesList(allergiesList.filter(a => a !== allergy));
    } else {
      setAllergiesList([...allergiesList, allergy]);
    }
  };

  const addCustomAllergy = () => {
    if (customAllergy.trim() && !allergiesList.includes(customAllergy.trim())) {
      setAllergiesList([...allergiesList, customAllergy.trim()]);
      setCustomAllergy('');
    }
  };

  const handleAddGuardian = () => {
    if (!newGuardianName.trim() || !newGuardianPhone.trim()) {
      Alert.alert('Missing Info', 'Please enter guardian name and phone number');
      return;
    }
    const g: AuthorizedGuardian = {
      id: `g_${Date.now()}`,
      name: newGuardianName.trim(),
      relationship: newGuardianRelation as any,
      phone: newGuardianPhone.trim(),
      isPrimaryContact: false,
      canPickup: true,
    };
    setGuardians(prev => [...prev, g]);
    setNewGuardianName('');
    setNewGuardianPhone('');
    setShowAddGuardian(false);
  };

  const handleSubmit = async () => {
    if (!firstName.trim()) {
      Alert.alert('Missing Field', 'Please enter child first name');
      return;
    }
    if (!dob || (!dob.match(/^\d{4}-\d{2}-\d{2}$/) && !dob.match(/^\d{2}-\d{2}-\d{4}$/))) {
      Alert.alert('Invalid Date', 'Please select child date of birth');
      return;
    }

    try {
      setSubmitting(true);

      let photoUrl = '';
      if (selectedPhotoUri) {
        if (selectedPhotoUri.startsWith('http://') || selectedPhotoUri.startsWith('https://')) {
          photoUrl = selectedPhotoUri;
        } else {
          const ext = selectedPhotoUri.split('.').pop() || 'jpg';
          const storageRef = storage().ref(
            `churches/${churchId}/children/${Date.now()}_child.${ext}`
          );
          await storageRef.putFile(selectedPhotoUri);
          photoUrl = await storageRef.getDownloadURL();
        }
      }

      const parentName =
        member.name || `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'Parent';

      const targetClassName = selectedClassObj?.name || recommendedTier.displayName;
      const targetTier = selectedClassObj?.tier || recommendedTier.tier;

      await KidsMinistryService.registerChild(churchId, {
        familyId: member.accountId || member.id || 'default_family',
        parentMemberId: member.id || '',
        parentName,
        parentPhone: member.phone || '',
        parentEmail: member.email || '',
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        dob,
        gender,
        photoUrl,
        assignedClassId: selectedClassObj?.id,
        assignedClassName: targetClassName,
        assignedTier: targetTier,
        allergiesList,
        medicalNotes,
        bloodGroup,
        guardians,
        notes: teacherInstructions.trim(),
        consentPermissions: {
          canLeaveClassroomIndependently: canLeaveClassIndependently,
          canLeavePremisesIndependently: canLeavePremisesIndependently,
          teacherInstructions: teacherInstructions.trim(),
          status: 'confirmed',
          updatedAt: new Date().toISOString(),
          updatedByMemberId: member.id || '',
          updatedByName: parentName,
        },
        parentConsentStatus: 'confirmed',
        parentConsentConfirmed: true,
        emergencyContact: {
          name: guardians[0]?.name || parentName,
          phone: guardians[0]?.phone || member.phone || '',
          relationship: guardians[0]?.relationship || 'Father',
        },
      });

      Alert.alert(
        'Child Enrolled! 🎉',
        `${firstName} is registered for ${targetClassName}! Sunday School custody pass is now active.`,
        [
          {
            text: 'OK',
            onPress: () => {
              if (onChildEnrolled) onChildEnrolled();
              onClose();
            },
          },
        ]
      );
    } catch (err: any) {
      console.error('Error registering child:', err);
      Alert.alert('Registration Failed', err.message || 'Could not enroll child');
    } finally {
      setSubmitting(false);
    }
  };

  // Pre-fill from existing family member if tapped
  const handleSelectExistingContact = (contact: any) => {
    const rawName = (`${contact.FirstName || contact.firstName || ''} ${contact.LastName || contact.lastName || ''}`.trim()) || contact.Name || '';
    const parts = rawName.split(' ');
    setFirstName(parts[0] || '');
    setLastName(parts.slice(1).join(' ') || '');
    if (contact.dob) setDob(contact.dob);
    const existingPhoto = contact.profilePhoto || contact.photoUrl;
    if (existingPhoto) setSelectedPhotoUri(existingPhoto);
    if (contact.gender) {
      const g = contact.gender.toLowerCase();
      if (g === 'female' || contact.relation === 'Daughter' || contact.Relation === 'Daughter') setGender('female');
      else setGender('male');
    } else if (contact.relation === 'Daughter' || contact.Relation === 'Daughter') {
      setGender('female');
    }
  };

  const familyChildren = existingFamilyMembers.filter((c: any) =>
    ['Son', 'Daughter', 'Child', 'Grandson', 'Granddaughter'].includes(
      c.relation || c.Relation || ''
    )
  );

  const heroBgColor = isDark ? '#1E293B' : '#C8E7FD';
  const sheetBg = isDark ? screenBg : '#FFFFFF';

  const ageGroupDisplay = selectedClassObj
    ? selectedClassObj.tier === 'mixed'
      ? 'All'
      : `${selectedClassObj.ageRange.min}–${selectedClassObj.ageRange.max}`
    : recommendedTier.ageRange.replace(/[^0-9–-]/g, '') || '6–8';

  const roomDisplay = selectedClassObj
    ? (selectedClassObj.roomNumber || '201').replace(/^Room\s*/i, '')
    : (recommendedTier.roomDefault || '201').replace(/^Room\s*/i, '');

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" transparent={false} onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={[styles.container, { backgroundColor: heroBgColor, paddingTop: 0 }]} edges={['top', 'bottom']}>
          <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={heroBgColor} />

          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
            style={{ backgroundColor: sheetBg }}
            contentContainerStyle={styles.scrollRoot}
          >
            {/* ── ILLUSTRATED HERO BANNER ── */}
            <View style={[styles.heroIllustrationWrap, { backgroundColor: isDark ? '#0F172A' : '#C8E7FD', width: windowWidth }]}>
              <Svg width={windowWidth} height={272} viewBox="0 0 390 272" preserveAspectRatio="xMidYMax meet" style={StyleSheet.absoluteFill} pointerEvents="none">
                <Defs>
                  <SvgLinearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={isDark ? '#1E293B' : '#BDE1FC'} />
                    <Stop offset="1" stopColor={isDark ? '#0F172A' : '#E2F2FE'} />
                  </SvgLinearGradient>
                </Defs>
                <Rect width="390" height="272" fill="url(#skyGrad)" />

                {/* Sun + Halo */}
                <Circle cx="336" cy="36" r="40" fill="rgba(253, 224, 71, 0.35)" />
                <Circle cx="336" cy="36" r="27" fill="#FCD34D" />

                {/* Clouds */}
                <Path d="M 118 40 Q 118 26 132 26 Q 140 14 155 18 Q 168 16 172 28 Q 182 30 180 40 Z" fill="rgba(255,255,255,0.92)" />
                <Path d="M 288 86 Q 288 76 298 76 Q 305 68 316 72 Q 326 72 328 82 Q 334 84 332 86 Z" fill="rgba(255,255,255,0.85)" />

                {/* Birds */}
                <Path d="M 200 32 Q 204 26 208 32 Q 212 26 216 32" stroke="#1E3A8A" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                <Path d="M 214 23 Q 217 18 220 23 Q 223 18 226 23" stroke="#1E3A8A" strokeWidth="1.4" fill="none" strokeLinecap="round" />

                {/* Back Rolling Hill */}
                <Path d="M 0 198 Q 110 164 230 190 Q 315 206 390 180 L 390 272 L 0 272 Z" fill="#86EFAC" />

                {/* Church on Right */}
                <G transform="translate(226, 62)">
                  {/* Cross */}
                  <Rect x="44" y="0" width="4" height="22" rx="1.5" fill="#FACC15" />
                  <Rect x="38" y="6" width="16" height="4" rx="1.5" fill="#FACC15" />
                  {/* Steeple Roof */}
                  <Polygon points="46,19 29,48 63,48" fill="#EA580C" />
                  {/* Tower */}
                  <Rect x="32" y="48" width="28" height="40" fill="#FFFBEB" />
                  <Circle cx="46" cy="64" r="5" fill="#1E1B4B" />
                  {/* Main Roof & Side Wings */}
                  <Polygon points="46,66 12,92 80,92" fill="#EA580C" />
                  <Rect x="16" y="92" width="60" height="44" fill="#FFFBEB" />
                  <Polygon points="0,104 16,96 16,104" fill="#EA580C" />
                  <Rect x="2" y="104" width="14" height="32" fill="#FEF3C7" />
                  <Polygon points="92,104 76,96 76,104" fill="#EA580C" />
                  <Rect x="76" y="104" width="14" height="32" fill="#FEF3C7" />
                  {/* Door & Windows */}
                  <Path d="M 38 136 L 38 118 A 8 8 0 0 1 54 118 L 54 136 Z" fill="#1E1B4B" />
                  <Path d="M 22 124 L 22 114 A 4 4 0 0 1 30 114 L 30 124 Z" fill="#FDBA74" />
                  <Path d="M 62 124 L 62 114 A 4 4 0 0 1 70 114 L 70 124 Z" fill="#FDBA74" />
                </G>

                {/* Tree on Left (below title block) */}
                <G transform="translate(14, 138)">
                  <Rect x="24" y="42" width="10" height="34" rx="3" fill="#92400E" />
                  <Circle cx="29" cy="28" r="22" fill="#22C55E" />
                  <Circle cx="15" cy="38" r="15" fill="#16A34A" />
                  <Circle cx="43" cy="38" r="15" fill="#4ADE80" />
                </G>

                {/* Front Green Hill */}
                <Path d="M 0 212 Q 95 194 195 210 Q 295 226 390 198 L 390 272 L 0 272 Z" fill="#4ADE80" />

                {/* 4 Full-Body Happy Kids standing on the hill */}
                {/* Kid 1 (Orange shirt + blue shorts) */}
                <G transform="translate(82, 160)">
                  <Rect x="9" y="50" width="6" height="14" rx="3" fill="#1E3A8A" />
                  <Rect x="19" y="50" width="6" height="14" rx="3" fill="#1E3A8A" />
                  <Rect x="6" y="27" width="22" height="26" rx="8" fill="#FB923C" />
                  <Circle cx="17" cy="15" r="12" fill="#FDBA74" />
                  <Path d="M 5 14 A 12 12 0 0 1 29 14 Q 23 7 17 9 Q 11 7 5 14 Z" fill="#431407" />
                  <Circle cx="13" cy="15" r="1.4" fill="#1E1B4B" />
                  <Circle cx="21" cy="15" r="1.4" fill="#1E1B4B" />
                  <Path d="M 13 20 Q 17 23 21 20" stroke="#1E1B4B" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                </G>
                {/* Kid 2 (Blue shirt + dark pants) */}
                <G transform="translate(120, 158)">
                  <Rect x="9" y="52" width="6" height="14" rx="3" fill="#1E293B" />
                  <Rect x="19" y="52" width="6" height="14" rx="3" fill="#1E293B" />
                  <Rect x="6" y="27" width="22" height="28" rx="8" fill="#3B82F6" />
                  <Circle cx="17" cy="15" r="12" fill="#D97706" />
                  <Path d="M 5 13 A 12 12 0 0 1 29 13 Z" fill="#1E1B4B" />
                  <Circle cx="13" cy="15" r="1.4" fill="#1E1B4B" />
                  <Circle cx="21" cy="15" r="1.4" fill="#1E1B4B" />
                  <Path d="M 13 20 Q 17 23 21 20" stroke="#1E1B4B" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                </G>
                {/* Kid 3 (Yellow shirt + brown pants) */}
                <G transform="translate(158, 160)">
                  <Rect x="9" y="50" width="6" height="14" rx="3" fill="#334155" />
                  <Rect x="19" y="50" width="6" height="14" rx="3" fill="#334155" />
                  <Rect x="6" y="27" width="22" height="26" rx="8" fill="#FACC15" />
                  <Circle cx="17" cy="15" r="12" fill="#92400E" />
                  <Path d="M 5 13 A 12 12 0 0 1 29 13 Z" fill="#18181B" />
                  <Circle cx="13" cy="15" r="1.4" fill="#FFFFFF" />
                  <Circle cx="21" cy="15" r="1.4" fill="#FFFFFF" />
                  <Path d="M 13 20 Q 17 23 21 20" stroke="#FFFFFF" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                </G>
                {/* Kid 4 (Pink dress/shirt) */}
                <G transform="translate(196, 162)">
                  <Rect x="9" y="50" width="5.5" height="13" rx="2.5" fill="#FDE68A" />
                  <Rect x="19.5" y="50" width="5.5" height="13" rx="2.5" fill="#FDE68A" />
                  <Path d="M 7 27 L 27 27 L 31 51 L 3 51 Z" fill="#EC4899" />
                  <Circle cx="17" cy="15" r="12" fill="#FDE68A" />
                  <Path d="M 5 13 A 12 12 0 0 1 29 13 Q 23 6 17 8 Q 11 6 5 13 Z" fill="#F59E0B" />
                  <Circle cx="13" cy="15" r="1.4" fill="#1E1B4B" />
                  <Circle cx="21" cy="15" r="1.4" fill="#1E1B4B" />
                  <Path d="M 13 20 Q 17 23 21 20" stroke="#1E1B4B" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                </G>
              </Svg>

              {/* Top-left Back Arrow Button */}
              <TouchableOpacity
                onPress={onClose}
                style={[
                  styles.heroBackBtn,
                  { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.88)' : '#FFFFFF' },
                ]}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                activeOpacity={0.85}
              >
                <ArrowLeft size={20} color={isDark ? '#FFFFFF' : '#1E1B4B'} strokeWidth={2.5} />
              </TouchableOpacity>

              {/* Hero Title & Subtitle */}
              <View style={styles.heroTitleBlock}>
                <Text style={[styles.heroTitleBig, { color: isDark ? '#F8FAFC' : '#1E1B4B' }]}>
                  Enroll in{'\n'}Sunday School
                </Text>
                <Text style={[styles.heroSubtitleSmall, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                  Child profile & safeguarding setup
                </Text>
              </View>
            </View>

            {/* ── WHITE ROUNDED FORM SHEET ── */}
            <View style={[styles.formSheet, { backgroundColor: sheetBg }]}>
              {/* Horizontal Child Photo Row */}
              <View style={styles.photoRowContainer}>
                <TouchableOpacity
                  style={styles.avatarWrap}
                  onPress={promptPhotoSource}
                  activeOpacity={0.86}
                >
                  <View
                    style={[
                      styles.avatarCircle,
                      {
                        backgroundColor: softFieldBg,
                        borderColor: isDark ? borderColor : '#CBD5E1',
                      },
                    ]}
                  >
                    {selectedPhotoUri ? (
                      <Image source={{ uri: selectedPhotoUri }} style={styles.avatarImg} />
                    ) : (
                      <User size={34} color={isDark ? '#94A3B8' : '#94A3B8'} strokeWidth={1.6} />
                    )}
                  </View>
                  <View style={styles.avatarCamBadge}>
                    <Camera size={13} color="#FFFFFF" strokeWidth={2.4} />
                  </View>
                </TouchableOpacity>

                <View style={styles.photoInfoCol}>
                  <Text style={[styles.photoTitle, { color: primaryText }]}>Child photo</Text>
                  <Text style={[styles.photoHintText, { color: secondaryText }]}>
                    Synced with Household Card & Face Check-In
                  </Text>
                  <View style={styles.photoBtnsRow}>
                    <TouchableOpacity
                      style={[styles.photoActionPill, { backgroundColor: isDark ? secondarySurface : '#FFFFFF', borderColor }]}
                      onPress={handlePickPhoto}
                      activeOpacity={0.8}
                    >
                      <ImageIcon size={14} color={primaryText} />
                      <Text style={[styles.photoActionText, { color: primaryText }]}>Gallery</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.photoActionPill, { backgroundColor: isDark ? secondarySurface : '#FFFFFF', borderColor }]}
                      onPress={handleTakePhoto}
                      activeOpacity={0.8}
                    >
                      <Camera size={14} color={primaryText} />
                      <Text style={[styles.photoActionText, { color: primaryText }]}>Camera</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              {/* Quick Pre-fill from Existing Household if any exist */}
              {familyChildren.length > 0 && (
                <View style={styles.householdBlock}>
                  <Text style={styles.householdEyebrow}>FOUND IN YOUR HOUSEHOLD</Text>
                  <Text style={[styles.householdSub, { color: secondaryText }]}>
                    Tap a child to fill in their details
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.householdCardsRow}
                  >
                    {familyChildren.map((c: any, idx: number) => {
                      const cName = c.FirstName || c.firstName || c.Name || 'Child';
                      const cRel = c.relation || c.Relation || 'Child';
                      const initial = cName.charAt(0).toUpperCase();
                      const isPicked = selectedFamilyIndex === idx;
                      return (
                        <TouchableOpacity
                          key={idx}
                          style={[
                            styles.householdCard,
                            {
                              backgroundColor: isPicked
                                ? isDark ? 'rgba(251, 113, 66, 0.14)' : '#FFF7F2'
                                : isDark ? cardSurface : '#FFFFFF',
                              borderColor: isPicked ? coralAccent : borderColor,
                            },
                          ]}
                          onPress={() => {
                            setSelectedFamilyIndex(idx);
                            handleSelectExistingContact(c);
                          }}
                          activeOpacity={0.84}
                        >
                          <View
                            style={[
                              styles.householdAvatarCircle,
                              {
                                backgroundColor: isPicked
                                  ? coralAccent
                                  : isDark ? secondarySurface : '#E8EAF6',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.householdAvatarInitial,
                                { color: isPicked ? '#FFFFFF' : primaryText },
                              ]}
                            >
                              {initial}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.householdCardName, { color: primaryText }]} numberOfLines={1}>
                              {cName}
                            </Text>
                            <Text style={[styles.householdCardRel, { color: secondaryText }]} numberOfLines={1}>
                              {cRel}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {/* ── SECTION 1: CHILD IDENTITY ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderWithBar}>
                  <View style={styles.orangeVerticalBar} />
                  <Text style={[styles.sectionHeaderTitle, { color: primaryText }]}>Child identity</Text>
                </View>

                <View style={styles.rowTwo}>
                  <View style={[styles.softInputBox, { backgroundColor: softFieldBg }]}>
                    <Text style={[styles.softInputLabel, { color: secondaryText }]}>First name *</Text>
                    <TextInput
                      style={[styles.softInputValue, { color: primaryText }]}
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="e.g. John"
                      placeholderTextColor={secondaryText}
                    />
                  </View>
                  <View style={[styles.softInputBox, { backgroundColor: softFieldBg }]}>
                    <Text style={[styles.softInputLabel, { color: secondaryText }]}>Last name</Text>
                    <TextInput
                      style={[styles.softInputValue, { color: primaryText }]}
                      value={lastName}
                      onChangeText={setLastName}
                      placeholder="e.g. Raj"
                      placeholderTextColor={secondaryText}
                    />
                  </View>
                </View>

                <View style={styles.rowTwo}>
                  <TouchableOpacity
                    style={[styles.softDobBox, { backgroundColor: softFieldBg }]}
                    onPress={() => setShowDatePicker(true)}
                    activeOpacity={0.8}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.softInputLabel, { color: secondaryText }]}>Date of birth</Text>
                      <Text style={[styles.softDobValue, { color: primaryText }]} numberOfLines={1}>
                        {formatDisplayDate(dob)}
                      </Text>
                    </View>
                    <Calendar size={18} color={coralAccent} />
                  </TouchableOpacity>

                  <View style={[styles.genderSegmentWrap, { backgroundColor: softFieldBg }]}>
                    <TouchableOpacity
                      style={[
                        styles.genderSegmentBtn,
                        gender === 'male' && { backgroundColor: navyAccent },
                      ]}
                      onPress={() => setGender('male')}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={[
                          styles.genderSegmentText,
                          { color: gender === 'male' ? navyAccentText : secondaryText },
                        ]}
                      >
                        Boy
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.genderSegmentBtn,
                        gender === 'female' && { backgroundColor: navyAccent },
                      ]}
                      onPress={() => setGender('female')}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={[
                          styles.genderSegmentText,
                          { color: gender === 'female' ? navyAccentText : secondaryText },
                        ]}
                      >
                        Girl
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              {/* ── SECTION 2: SUNDAY SCHOOL CLASS (TICKET CARD) ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderWithBar}>
                  <View style={styles.orangeVerticalBar} />
                  <Text style={[styles.sectionHeaderTitle, { color: primaryText }]}>Sunday school class</Text>
                </View>

                <View
                  style={[
                    styles.classTicketCard,
                    { backgroundColor: isDark ? cardSurface : '#FFF4EC' },
                  ]}
                >
                  {/* Top Row */}
                  <View style={styles.classTicketTopRow}>
                    <View style={styles.classStarCircle}>
                      <Star size={20} color="#1E1B4B" fill="#1E1B4B" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.classTicketEyebrow, { color: secondaryText }]}>
                        {selectedClassObj ? 'Selected class' : 'Recommended class'}
                      </Text>
                      <Text style={[styles.classTicketName, { color: primaryText }]} numberOfLines={1}>
                        {selectedClassObj?.name || recommendedTier.displayName}
                      </Text>
                    </View>
                    <ShieldCheck size={24} color="#15803D" fill="#15803D" stroke="#FFFFFF" strokeWidth={2} />
                  </View>

                  {/* Ticket Dashed Divider with side notches */}
                  <View style={styles.ticketDividerRow}>
                    <View style={[styles.ticketNotchLeft, { backgroundColor: sheetBg }]} />
                    <View style={styles.ticketDashedLine} />
                    <View style={[styles.ticketNotchRight, { backgroundColor: sheetBg }]} />
                  </View>

                  {/* 3-Column Metrics */}
                  <View style={styles.ticketStatsRow}>
                    <View style={styles.ticketStatCol}>
                      <Text style={[styles.ticketStatVal, { color: primaryText }]}>{ageGroupDisplay}</Text>
                      <Text style={[styles.ticketStatLabel, { color: secondaryText }]}>Age group</Text>
                    </View>
                    <View style={styles.ticketStatCol}>
                      <Text style={[styles.ticketStatVal, { color: primaryText }]} numberOfLines={1}>{roomDisplay}</Text>
                      <Text style={[styles.ticketStatLabel, { color: secondaryText }]}>Room</Text>
                    </View>
                    <View style={styles.ticketStatCol}>
                      <Text style={[styles.ticketStatVal, { color: primaryText }]}>
                        {dob ? `${calculatedAge} yrs` : '—'}
                      </Text>
                      <Text style={[styles.ticketStatLabel, { color: secondaryText }]} numberOfLines={1}>
                        {firstName.trim() ? `${firstName.trim()}'s age` : "Child's age"}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.ticketFooterNote, { color: secondaryText }]}>
                    {eligibleClasses.length > 1
                      ? 'Tap a classroom below to choose (Mixed Age Group accepts all ages).'
                      : 'Auto-grouped by age so your child is in the right class and curriculum.'}
                  </Text>
                </View>

                {eligibleClasses.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingTop: 2 }}
                  >
                    {eligibleClasses.map(cls => {
                      const isSel = selectedClassObj?.id === cls.id;
                      return (
                        <TouchableOpacity
                          key={cls.id}
                          style={[
                            styles.prefillChip,
                            { backgroundColor: softFieldBg, borderColor },
                            isSel && { backgroundColor: navyAccent, borderColor: navyAccent },
                          ]}
                          onPress={() => setSelectedClassId(cls.id)}
                        >
                          <Text
                            style={[
                              styles.prefillChipText,
                              { color: primaryText },
                              isSel && { color: navyAccentText, fontWeight: '800' },
                            ]}
                          >
                            {cls.name} {cls.tier === 'mixed' ? '· Mixed (All Ages)' : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </View>

              {/* ── SECTION 3: MEDICAL & ALLERGY ALERTS ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderBetween}>
                  <View style={styles.sectionHeaderWithBar}>
                    <View style={styles.orangeVerticalBar} />
                    <Text style={[styles.sectionHeaderTitle, { color: primaryText }]}>Medical & allergy alerts</Text>
                  </View>
                  <AlertTriangle size={16} color="#EF4444" />
                </View>
                <Text style={[styles.helpText, { color: secondaryText }]}>
                  Informs teachers to safeguard your child during snacks & playtime (optional).
                </Text>

                {/* Allergy Chips */}
                <View style={styles.chipsWrap}>
                  {COMMON_ALLERGIES.map(allergy => {
                    const isSelected = allergiesList.includes(allergy);
                    return (
                      <TouchableOpacity
                        key={allergy}
                        style={[
                          styles.allergyChip,
                          { backgroundColor: softFieldBg, borderColor: isSelected ? '#EF4444' : 'transparent' },
                          isSelected && styles.allergyChipActive,
                        ]}
                        onPress={() => toggleAllergy(allergy)}
                      >
                        <Text
                          style={[
                            styles.allergyChipText,
                            { color: secondaryText },
                            isSelected && { color: isDark ? '#FCA5A5' : '#DC2626', fontWeight: '700' },
                          ]}
                        >
                          {isSelected ? '✓ ' : ''}{allergy}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Custom Allergy input */}
                <View style={styles.customAllergyRow}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, backgroundColor: softFieldBg, borderColor: 'transparent', color: primaryText }]}
                    value={customAllergy}
                    onChangeText={setCustomAllergy}
                    placeholder="Other allergy / medication..."
                    placeholderTextColor={secondaryText}
                  />
                  <TouchableOpacity
                    style={[styles.addChipBtn, { backgroundColor: primaryActionBg }]}
                    onPress={addCustomAllergy}
                  >
                    <Plus size={16} color={primaryActionText} />
                  </TouchableOpacity>
                </View>

                <View style={[styles.softInputBox, { backgroundColor: softFieldBg }]}>
                  <Text style={[styles.softInputLabel, { color: secondaryText }]}>Medical notes / inhaler details (optional)</Text>
                  <TextInput
                    style={[styles.softInputValue, { color: primaryText, minHeight: 42 }]}
                    value={medicalNotes}
                    onChangeText={setMedicalNotes}
                    placeholder="e.g. Carries inhaler in bag / Asthmatic"
                    placeholderTextColor={secondaryText}
                    multiline
                  />
                </View>
              </View>

              {/* ── SECTION 4: AUTHORIZED PICKUP PERSONS ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderWithBar}>
                  <View style={styles.orangeVerticalBar} />
                  <Text style={[styles.sectionHeaderTitle, { color: primaryText }]}>Authorized pickup persons</Text>
                </View>
                <Text style={[styles.helpText, { color: secondaryText }]}>
                  Child will only be released to these verified individuals:
                </Text>

                {guardians.map((g, idx) => (
                  <View key={idx} style={[styles.guardianRow, { backgroundColor: softFieldBg, borderColor: 'transparent' }]}>
                    <View style={styles.guardianAvatar}>
                      <UserCheck size={17} color="#10B981" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.guardianName, { color: primaryText }]}>{g.name} ({g.relationship})</Text>
                      <Text style={[styles.guardianPhone, { color: secondaryText }]}>{g.phone || 'Phone on file'}</Text>
                    </View>
                    <View style={styles.authorizedBadge}>
                      <Text style={styles.authorizedBadgeText}>Authorized</Text>
                    </View>
                  </View>
                ))}

                {!showAddGuardian ? (
                  <TouchableOpacity style={styles.addGuardianBtn} onPress={() => setShowAddGuardian(true)}>
                    <Plus size={16} color={coralAccent} />
                    <Text style={[styles.addGuardianBtnText, { color: coralAccent }]}>
                      Add Another Pickup Relative (Grandparent, Uncle)
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View style={[styles.addGuardianBox, { backgroundColor: softFieldBg, borderColor }]}>
                    <Text style={[styles.inputLabel, { color: secondaryText }]}>Relative Name</Text>
                    <TextInput
                      style={[styles.textInput, { backgroundColor: cardSurface, borderColor, color: primaryText }]}
                      value={newGuardianName}
                      onChangeText={setNewGuardianName}
                      placeholder="e.g. Grandfather David"
                      placeholderTextColor={secondaryText}
                    />
                    <View style={styles.rowTwo}>
                      <View style={styles.halfInput}>
                        <Text style={[styles.inputLabel, { color: secondaryText }]}>Relationship</Text>
                        <TextInput
                          style={[styles.textInput, { backgroundColor: cardSurface, borderColor, color: primaryText }]}
                          value={newGuardianRelation}
                          onChangeText={setNewGuardianRelation}
                          placeholder="e.g. Grandfather"
                          placeholderTextColor={secondaryText}
                        />
                      </View>
                      <View style={styles.halfInput}>
                        <Text style={[styles.inputLabel, { color: secondaryText }]}>Phone Number</Text>
                        <TextInput
                          style={[styles.textInput, { backgroundColor: cardSurface, borderColor, color: primaryText }]}
                          value={newGuardianPhone}
                          onChangeText={setNewGuardianPhone}
                          placeholder="+91..."
                          placeholderTextColor={secondaryText}
                          keyboardType="phone-pad"
                        />
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                      <TouchableOpacity
                        style={[styles.saveGuardianBtn, { backgroundColor: primaryActionBg }]}
                        onPress={handleAddGuardian}
                      >
                        <Text style={[styles.saveGuardianBtnText, { color: primaryActionText }]}>Save Relative</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.cancelGuardianBtn, { backgroundColor: cardSurface, borderWidth: 1, borderColor }]}
                        onPress={() => setShowAddGuardian(false)}
                      >
                        <Text style={[styles.cancelGuardianBtnText, { color: primaryText }]}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>

              {/* ── SECTION 5: RELEASE CONSENT & TEACHER INSTRUCTIONS ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderWithBar}>
                  <View style={styles.orangeVerticalBar} />
                  <Text style={[styles.sectionHeaderTitle, { color: primaryText }]}>Release consent & instructions</Text>
                </View>
                <Text style={[styles.helpText, { color: secondaryText }]}>
                  Teachers follow these permissions before releasing your child:
                </Text>

                <View style={[styles.guardianRow, { backgroundColor: softFieldBg, borderColor: 'transparent' }]}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.guardianName, { color: primaryText }]}>
                      Leave classroom independently
                    </Text>
                    <Text style={[styles.guardianPhone, { color: secondaryText }]}>
                      Keep OFF if pickup person must meet teacher
                    </Text>
                  </View>
                  <Switch
                    value={canLeaveClassIndependently}
                    onValueChange={setCanLeaveClassIndependently}
                    trackColor={{ false: '#CBD5E1', true: '#10B981' }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View style={[styles.guardianRow, { backgroundColor: softFieldBg, borderColor: 'transparent' }]}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.guardianName, { color: primaryText }]}>
                      Leave church premises independently
                    </Text>
                    <Text style={[styles.guardianPhone, { color: secondaryText }]}>
                      Keep OFF so only approved guardians can pick up
                    </Text>
                  </View>
                  <Switch
                    value={canLeavePremisesIndependently}
                    onValueChange={setCanLeavePremisesIndependently}
                    trackColor={{ false: '#CBD5E1', true: '#F59E0B' }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View style={[styles.softInputBox, { backgroundColor: softFieldBg }]}>
                  <Text style={[styles.softInputLabel, { color: secondaryText }]}>
                    Instructions for teachers (optional)
                  </Text>
                  <TextInput
                    style={[styles.softInputValue, { color: primaryText, minHeight: 46 }]}
                    value={teacherInstructions}
                    onChangeText={setTeacherInstructions}
                    placeholder="e.g. Please hand over only to Father or Grandmother"
                    placeholderTextColor={secondaryText}
                    multiline
                  />
                </View>
              </View>

              {/* Submit Action */}
              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  { backgroundColor: primaryActionBg, shadowColor: '#000000' },
                  submitting && { opacity: 0.7 },
                ]}
                onPress={handleSubmit}
                disabled={submitting}
                activeOpacity={0.88}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={primaryActionText} />
                ) : (
                  <>
                    <Text style={[styles.submitBtnText, { color: primaryActionText }]}>
                      Complete Registration & Activate Pass
                    </Text>
                    <Check size={18} color={primaryActionText} strokeWidth={3} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>

          <DateTimePickerModal
            isVisible={showDatePicker}
            mode="date"
            maximumDate={new Date()}
            date={dob && !isNaN(Date.parse(dob)) ? new Date(dob) : new Date(2018, 4, 15)}
            onConfirm={(selectedDate) => {
              setShowDatePicker(false);
              const year = selectedDate.getFullYear();
              const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
              const day = String(selectedDate.getDate()).padStart(2, '0');
              setDob(`${year}-${month}-${day}`);
            }}
            onCancel={() => setShowDatePicker(false)}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollRoot: {
    flexGrow: 1,
  },
  heroIllustrationWrap: {
    height: 272,
    position: 'relative',
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  heroBackBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  heroTitleBlock: {
    marginTop: 14,
  },
  heroTitleBig: {
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 29,
    letterSpacing: -0.4,
  },
  heroSubtitleSmall: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 5,
  },
  formSheet: {
    marginTop: -24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 46,
    gap: 20,
  },
  photoRowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarWrap: {
    position: 'relative',
    width: 82,
    height: 82,
  },
  avatarCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarCamBadge: {
    position: 'absolute',
    right: -2,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FB7142',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  photoInfoCol: {
    flex: 1,
    gap: 4,
  },
  photoTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  photoHintText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  photoBtnsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  photoActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  photoActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  householdBlock: {
    gap: 4,
  },
  householdEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#C26D2D',
  },
  householdSub: {
    fontSize: 12,
    marginBottom: 8,
  },
  householdCardsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingRight: 8,
  },
  householdCard: {
    minWidth: 152,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1.2,
  },
  householdAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  householdAvatarInitial: {
    fontSize: 15,
    fontWeight: '800',
  },
  householdCardName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  householdCardRel: {
    fontSize: 11.5,
    marginTop: 1,
  },
  sectionBlock: {
    gap: 12,
  },
  sectionHeaderWithBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeaderBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orangeVerticalBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#FB7142',
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  softInputBox: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  softInputLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  softInputValue: {
    fontSize: 14.5,
    fontWeight: '700',
    padding: 0,
    margin: 0,
  },
  softDobBox: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  softDobValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  genderSegmentWrap: {
    flex: 1,
    borderRadius: 16,
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  genderSegmentBtn: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderSegmentText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  classTicketCard: {
    borderRadius: 22,
    padding: 16,
    position: 'relative',
    overflow: 'hidden',
  },
  classTicketTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  classStarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FB7142',
    alignItems: 'center',
    justifyContent: 'center',
  },
  classTicketEyebrow: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  classTicketName: {
    fontSize: 17.5,
    fontWeight: '900',
    marginTop: 1,
  },
  ticketDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
    marginHorizontal: -16,
  },
  ticketNotchLeft: {
    width: 10,
    height: 18,
    borderTopRightRadius: 9,
    borderBottomRightRadius: 9,
  },
  ticketNotchRight: {
    width: 10,
    height: 18,
    borderTopLeftRadius: 9,
    borderBottomLeftRadius: 9,
  },
  ticketDashedLine: {
    flex: 1,
    height: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(251, 113, 66, 0.28)',
    marginHorizontal: 6,
  },
  ticketStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 2,
  },
  ticketStatCol: {
    alignItems: 'center',
    flex: 1,
  },
  ticketStatVal: {
    fontSize: 15,
    fontWeight: '800',
  },
  ticketStatLabel: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
  },
  ticketFooterNote: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 12,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarPlaceholder: {
    alignItems: 'center',
    gap: 4,
  },
  avatarText: {
    color: '#FBBF24',
    fontSize: 10,
    fontWeight: '700',
  },
  photoHint: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 6,
  },
  sectionCard: {
    backgroundColor: '#18181B',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 12,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontWeight: '700',
    color: '#FBBF24',
    letterSpacing: 1.5,
  },
  helpText: {
    fontSize: 11,
    color: '#9CA3AF',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  prefillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#27272A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3F3F46',
  },
  prefillChipText: {
    color: '#E4E4E7',
    fontSize: 11,
    fontWeight: '600',
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 12,
  },
  halfInput: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 11,
    color: '#9CA3AF',
    marginBottom: 6,
    fontWeight: '500',
  },
  textInput: {
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 13,
  },
  datePickerBtn: {
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  datePickerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  genderRow: {
    flexDirection: 'row',
    gap: 8,
  },
  genderBtn: {
    flex: 1,
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  genderBtnActive: {
    borderColor: '#FBBF24',
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
  },
  genderBtnText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '600',
  },
  genderBtnTextActive: {
    color: '#FBBF24',
    fontWeight: '700',
  },
  tierPreviewCard: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  tierInfo: {
    flex: 1,
  },
  tierLabel: {
    fontSize: 10,
    color: '#A7F3D0',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  tierName: {
    fontSize: 15,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
  },
  tierAge: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
  tierExplainer: {
    fontSize: 10,
    color: '#6EE7B7',
    marginTop: 4,
    fontStyle: 'italic',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  allergyChip: {
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  allergyChipActive: {
    borderColor: '#EF4444',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  allergyChipText: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '600',
  },
  allergyChipTextActive: {
    color: '#FCA5A5',
    fontWeight: '700',
  },
  customAllergyRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  addChipBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guardianRow: {
    backgroundColor: '#09090B',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#27272A',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  guardianAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guardianName: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  guardianPhone: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  authorizedBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  authorizedBadgeText: {
    color: '#10B981',
    fontSize: 10,
    fontWeight: '700',
  },
  addGuardianBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  addGuardianBtnText: {
    color: '#FBBF24',
    fontSize: 12,
    fontWeight: '600',
  },
  addGuardianBox: {
    backgroundColor: '#09090B',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3F3F46',
    gap: 8,
  },
  saveGuardianBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveGuardianBtnText: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '700',
  },
  cancelGuardianBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#27272A',
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelGuardianBtnText: {
    color: '#D4D4D8',
    fontSize: 11,
  },
  submitBtn: {
    height: 52,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  submitBtnText: {
    color: '#000000',
    fontSize: 14,
    fontWeight: '800',
  },
});
