import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import firestore from '@react-native-firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Droplets,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Info,
  User,
  Phone,
  Send,
  History,
  Sparkles,
  Award,
  ChevronDown,
  ChevronUp,
  Plus,
  Users,
  MessageSquare,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useChurch } from '../context/ChurchContext';
import { useTheme } from '../context/ThemeContext';
import FirestoreService, { BaptismRequest } from '../services/FirestoreService';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { formatDateDisplay, formatDateTimeDisplay, formatDatesInText } from '../utils/DateUtils';
import { CustomAlert } from '../components/CustomAlert';
import {
  makeScopedCacheKey,
  getInstantMemory,
  readInstantCache,
  writeInstantCache,
} from '../utils/instantCache';

interface FamilyCandidate {
  id: string;
  name: string;
  relation: string;
  phone?: string;
  dob?: string;
  gender?: 'Male' | 'Female';
  address?: string;
  isSelf?: boolean;
}

type BaptismTab = 'apply' | 'my_requests';

/** Formats a Date object using local calendar fields to avoid UTC timezone shifts. */
const formatLocalYMD = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function BaptismRequestScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const { user, member: authMember } = useAuth();
  const { activeChurch } = useChurch();
  const { colors, isDark } = useTheme();

  const routeRequestId: string | undefined = route?.params?.requestId;

  const cacheKey = React.useMemo(
    () => makeScopedCacheKey('baptism_requests_v1', activeChurch?.id, user?.uid || authMember?.id),
    [activeChurch?.id, user?.uid, authMember?.id]
  );
  const initialCache = React.useMemo(
    () => getInstantMemory<{ requests: BaptismRequest[]; familyMembers: FamilyCandidate[] }>(cacheKey),
    [cacheKey]
  );

  const [requests, setRequests] = useState<BaptismRequest[]>(initialCache?.requests || []);
  const [familyMembers, setFamilyMembers] = useState<FamilyCandidate[]>(initialCache?.familyMembers || []);
  const [selectedCandidate, setSelectedCandidate] = useState<FamilyCandidate | null>(
    initialCache?.familyMembers?.[0] || null
  );
  const [isOtherSelected, setIsOtherSelected] = useState(false);

  const [activeTab, setActiveTab] = useState<BaptismTab>(
    routeRequestId || (initialCache?.requests && initialCache.requests.length > 0) ? 'my_requests' : 'apply'
  );
  const hasUserSwitchedTab = useRef(false);

  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(
    routeRequestId || initialCache?.requests?.[0]?.id || null
  );

  // Form State
  const [memberName, setMemberName] = useState(
    authMember?.name || `${authMember?.firstName || ''} ${authMember?.lastName || ''}`.trim() || user?.displayName || ''
  );
  const churchName = activeChurch?.name || 'Rhema Church';

  const [memberPhone, setMemberPhone] = useState(
    authMember?.phone || user?.phoneNumber || ''
  );
  const [dob, setDob] = useState(authMember?.dob || '');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  const [address, setAddress] = useState(
    authMember?.mailingStreet || authMember?.city || authMember?.village || authMember?.mailingCity || ''
  );
  const [previousBaptism, setPreviousBaptism] = useState<'No' | 'Yes'>('No');
  const [reason, setReason] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');

  // Date Pickers
  const [isDobPickerVisible, setDobPickerVisible] = useState(false);
  const [isPreferredDatePickerVisible, setPreferredDatePickerVisible] = useState(false);

  // Alert State
  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: 'success' | 'info' | 'error' | 'warning' | 'confirm';
    onConfirm?: () => void;
  }>({ visible: false, title: '', message: '', type: 'info' });

  // Member View Theme Tokens (matching PrayerWallScreen, VolunteerScreen, TestimoniesScreen)
  const screenBg = colors.background || (isDark ? '#000000' : '#F2EAE0');
  const cardBg = colors.surface || (isDark ? '#121212' : '#FFFFFF');
  const subtleBg = isDark ? '#1C1C20' : '#F8FAFC';
  const borderColor = colors.border || (isDark ? '#27272A' : '#E2E8F0');
  const headerDividerColor = isDark ? '#2E2E2E' : '#CBD5E1';
  const primaryText = colors.text || (isDark ? '#FFFFFF' : '#0F172A');
  const secondaryText = colors.textSecondary || (isDark ? '#A1A1AA' : '#64748B');
  const accentColor = colors.accent || (isDark ? '#38BDF8' : '#2563EB');
  const accentSoftBg = isDark ? 'rgba(56, 189, 248, 0.14)' : '#EFF6FF';
  const accentBorder = isDark ? 'rgba(56, 189, 248, 0.35)' : '#BFDBFE';
  const primaryBtnBg = isDark ? '#FFFFFF' : '#0F172A';
  const primaryBtnText = isDark ? '#000000' : '#FFFFFF';
  const tabTrackBg = isDark ? '#18181B' : '#F1F5F9';

  const calculateAgeFromDob = (dobInput: any): string => {
    if (!dobInput) return '';
    try {
      const dobString = String(dobInput).trim();
      const parts = dobString.split(/[-/]/);
      let birth: Date;
      if (parts.length === 3 && parts[2].length === 4) {
        birth = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
      } else if (parts.length === 3 && parts[0].length === 4) {
        birth = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      } else {
        birth = new Date(dobString);
      }
      if (isNaN(birth.getTime())) return '';
      const today = new Date();
      let calculatedAge = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
        calculatedAge--;
      }
      return calculatedAge > 0 ? String(calculatedAge) : '0';
    } catch {
      return '';
    }
  };

  useEffect(() => {
    if (dob) {
      const computed = calculateAgeFromDob(dob);
      if (computed) setAge(computed);
    }
  }, [dob]);

  useEffect(() => {
    if (routeRequestId) {
      setActiveTab('my_requests');
      setExpandedRequestId(routeRequestId);
    }
  }, [routeRequestId]);

  // Fetch Requests for this Member / Family
  const fetchMyRequests = async (): Promise<BaptismRequest[]> => {
    if (!activeChurch?.id) return [];

    try {
      const mId = authMember?.id || user?.uid || '';
      const phone = authMember?.phone || user?.phoneNumber || '';
      const list = await FirestoreService.getMemberBaptismRequests(activeChurch.id, mId, phone);
      setRequests(list);
      if (list.length > 0) {
        setExpandedRequestId(prev => prev || routeRequestId || list[0].id);
        if (!hasUserSwitchedTab.current) {
          setActiveTab('my_requests');
        }
      }
      return list;
    } catch (err) {
      console.error('Error fetching baptism requests:', err);
      return [];
    }
  };

  // Fetch Family / Household Members
  const fetchFamilyMembers = async (currentRequests: BaptismRequest[] = requests): Promise<FamilyCandidate[]> => {
    if (!activeChurch?.id) return [];

    const selfCandidate: FamilyCandidate = {
      id: authMember?.id || user?.uid || 'self',
      name: authMember?.name || `${authMember?.firstName || ''} ${authMember?.lastName || ''}`.trim() || user?.displayName || 'Self',
      relation: 'Self',
      phone: authMember?.phone || user?.phoneNumber || '',
      dob: authMember?.dob || '',
      gender: (authMember as any)?.gender === 'Female' ? 'Female' : 'Male',
      address: authMember?.mailingStreet || authMember?.city || authMember?.village || authMember?.mailingCity || '',
      isSelf: true,
    };

    const candidates: FamilyCandidate[] = [selfCandidate];

    try {
      const churchId = activeChurch.id;
      const targetAccountId = authMember?.accountId || authMember?.id;
      const relatedDocs: any[] = [];
      const memberQueries: Promise<any>[] = [];

      if (targetAccountId) {
        memberQueries.push(
          firestore()
            .collection('Rhema Church')
            .doc(churchId)
            .collection('members')
            .where('accountId', '==', targetAccountId)
            .get()
            .catch(() => null)
        );
      }

      if (authMember?.id && authMember.id !== targetAccountId) {
        memberQueries.push(
          firestore()
            .collection('Rhema Church')
            .doc(churchId)
            .collection('members')
            .where('accountId', '==', authMember.id)
            .get()
            .catch(() => null)
        );
      }

      const snaps = memberQueries.length > 0 ? await Promise.all(memberQueries) : [];
      snaps.forEach((snap) => {
        if (snap && !snap.empty) {
          snap.forEach((d: any) => {
            if (!relatedDocs.some(r => r.id === d.id)) {
              relatedDocs.push({ id: d.id, ...d.data() });
            }
          });
        }
      });

      relatedDocs.forEach(d => {
        if (d.id === authMember?.id || d.id === user?.uid) return;

        const candidateName = (
          `${d.firstName || ''} ${d.lastName || ''}`.trim() ||
          d.name ||
          d.Name ||
          'Family Member'
        );

        if (!candidates.some(c => c.id === d.id || c.name.toLowerCase() === candidateName.toLowerCase())) {
          candidates.push({
            id: d.id,
            name: candidateName,
            relation: d.relation || d.Relation || (d.isKidMember ? 'Child' : 'Family Member'),
            phone: d.phone || d.Phone || d.mobile || selfCandidate.phone,
            dob: d.dob || d.birthdate || d.dateOfBirth || '',
            gender: d.gender === 'Female' || d.Gender === 'Female' ? 'Female' : 'Male',
            address: d.address || d.mailingStreet || d.city || selfCandidate.address,
            isSelf: false,
          });
        }
      });

      currentRequests.forEach(r => {
        const isSelfCandidate =
          (r.memberId === selfCandidate.id || r.memberId === user?.uid) &&
          (!r.memberName || r.memberName.trim().toLowerCase() === selfCandidate.name.trim().toLowerCase());

        if (isSelfCandidate) return;

        if (r.memberName && !candidates.some(c => c.id === r.id || c.name.trim().toLowerCase() === r.memberName.trim().toLowerCase())) {
          candidates.push({
            id: r.id || `fam_${r.memberId || 'req'}_${r.memberName.trim().toLowerCase().replace(/\s+/g, '_')}`,
            name: r.memberName,
            relation: 'Family Member',
            phone: r.memberPhone || selfCandidate.phone,
            dob: r.dob || '',
            gender: r.gender === 'Female' ? 'Female' : 'Male',
            address: r.address || selfCandidate.address,
            isSelf: false,
          });
        }
      });
    } catch (e) {
      console.warn('Error fetching family candidates:', e);
    }

    setFamilyMembers(candidates);

    if (!selectedCandidate && candidates.length > 0 && !isOtherSelected) {
      const initial = candidates[0];
      setSelectedCandidate(initial);
      setMemberName(initial.name);
      setMemberPhone(initial.phone || '');
      setDob(initial.dob || '');
      setGender(initial.gender || 'Male');
      setAddress(initial.address || '');
    }
    return candidates;
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      const mem = getInstantMemory<{ requests: BaptismRequest[]; familyMembers: FamilyCandidate[] }>(cacheKey);
      if (mem) {
        setRequests(mem.requests || []);
        setFamilyMembers(mem.familyMembers || []);
        setLoading(false);
      } else {
        readInstantCache<{ requests: BaptismRequest[]; familyMembers: FamilyCandidate[] }>(cacheKey).then((cached) => {
          if (!active || !cached?.data) return;
          setRequests(cached.data.requests || []);
          setFamilyMembers(cached.data.familyMembers || []);
          if (!selectedCandidate && cached.data.familyMembers?.[0]) {
            setSelectedCandidate(cached.data.familyMembers[0]);
          }
          if (cached.data.requests?.length) {
            setExpandedRequestId(prev => prev || routeRequestId || cached.data.requests[0].id);
            if (!hasUserSwitchedTab.current) {
              setActiveTab('my_requests');
            }
          }
          setLoading(false);
        });
      }

      const reqList = await fetchMyRequests();
      const nextFamily = await fetchFamilyMembers(reqList);
      if (active) {
        writeInstantCache(cacheKey, { requests: reqList, familyMembers: nextFamily });
        setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [activeChurch?.id, user?.uid, cacheKey]);

  const handleRefresh = async () => {
    setRefreshing(true);
    const reqList = await fetchMyRequests();
    await fetchFamilyMembers(reqList);
    setRefreshing(false);
  };

  const handleSwitchTab = (tab: BaptismTab) => {
    hasUserSwitchedTab.current = true;
    setActiveTab(tab);
  };

  const handleStartNewApplication = () => {
    hasUserSwitchedTab.current = true;
    const unsubmittedCandidate = familyMembers.find(cand => !getCandidateRequest(cand));
    if (unsubmittedCandidate) {
      handleSelectCandidate(unsubmittedCandidate);
    } else if (familyMembers.length > 0 && requests.length > 0) {
      handleSelectOther();
    }
    setActiveTab('apply');
  };

  const handleSelectCandidate = (candidate: FamilyCandidate) => {
    setIsOtherSelected(false);
    setSelectedCandidate(candidate);
    setMemberName(candidate.name);
    setMemberPhone(candidate.phone || authMember?.phone || user?.phoneNumber || '');
    setDob(candidate.dob || '');
    setGender(candidate.gender || 'Male');
    setAddress(candidate.address || authMember?.mailingStreet || authMember?.city || authMember?.village || '');
    setReason('');
    setPreferredDate('');
    setAdditionalNotes('');
  };

  const handleSelectOther = () => {
    setIsOtherSelected(true);
    setSelectedCandidate(null);
    setMemberName('');
    setMemberPhone(authMember?.phone || user?.phoneNumber || '');
    setDob('');
    setAge('');
    setGender('Male');
    setAddress(authMember?.mailingStreet || authMember?.city || authMember?.village || '');
    setReason('');
    setPreferredDate('');
    setAdditionalNotes('');
  };

  const getCandidateRequest = (
    candidate: FamilyCandidate | null,
    reqList: BaptismRequest[] = requests
  ): BaptismRequest | undefined => {
    if (!candidate) return undefined;
    const cleanCandName = candidate.name.trim().toLowerCase();
    return reqList.find(r => {
      const reqName = (r.memberName || '').trim().toLowerCase();
      const matchName = reqName === cleanCandName;
      const matchId = Boolean(candidate.id && r.memberId === candidate.id);
      return matchName || matchId;
    });
  };

  const currentCandidateRequest = isOtherSelected ? undefined : getCandidateRequest(selectedCandidate);

  const getRelationForRequest = (req: BaptismRequest): string => {
    const cleanReqName = (req.memberName || '').trim().toLowerCase();
    const matched = familyMembers.find(
      c => c.id === req.memberId || c.name.trim().toLowerCase() === cleanReqName
    );
    return matched?.relation || (matched?.isSelf ? 'Self' : 'Family');
  };

  const handleSubmitRequest = async () => {
    if (!memberName.trim()) {
      setAlertConfig({
        visible: true,
        title: 'Candidate Name Required',
        message: 'Please enter or select the member name for baptism.',
        type: 'warning',
      });
      return;
    }

    if (currentCandidateRequest) {
      setAlertConfig({
        visible: true,
        title: 'Request Already Submitted',
        message: `A baptism request for ${memberName} has already been submitted and is on file.`,
        type: 'info',
      });
      return;
    }

    if (!reason.trim()) {
      setAlertConfig({
        visible: true,
        title: 'Reason Required',
        message: 'Please provide the reason why baptism is desired.',
        type: 'warning',
      });
      return;
    }

    if (!preferredDate) {
      setAlertConfig({
        visible: true,
        title: 'Preferred Date Required',
        message: 'Please select your preferred baptism date.',
        type: 'warning',
      });
      return;
    }

    doSubmit();
  };

  const doSubmit = async () => {
    if (!activeChurch?.id) {
      setAlertConfig({
        visible: true,
        title: 'No Church Selected',
        message: 'Please ensure you are connected to a valid church.',
        type: 'error',
      });
      return;
    }

    setSubmitting(true);
    try {
      const targetMemberId = !isOtherSelected && selectedCandidate?.id
        ? selectedCandidate.id
        : (authMember?.id || user?.uid || 'family_member');

      const res = await FirestoreService.createBaptismRequest(activeChurch.id, {
        memberId: targetMemberId,
        memberName: memberName.trim(),
        memberPhone: memberPhone || authMember?.phone || user?.phoneNumber || 'No Phone',
        churchName,
        dob: dob || '',
        age: age || '',
        gender: gender || 'Male',
        address: address || '',
        previousBaptism: previousBaptism === 'Yes',
        reason: reason.trim(),
        preferredDate: preferredDate || '',
        additionalNotes: additionalNotes.trim(),
      });

      if (res.success) {
        const submittedName = memberName.trim();
        setAlertConfig({
          visible: true,
          title: 'Request Submitted!',
          message: `The baptism request for ${submittedName} has been submitted to pastoral leadership. You will be notified once reviewed.`,
          type: 'success',
          onConfirm: async () => {
            setReason('');
            setAdditionalNotes('');
            setPreferredDate('');
            const updated = await fetchMyRequests();
            await fetchFamilyMembers(updated);
            hasUserSwitchedTab.current = true;
            if (updated.length > 0) {
              setExpandedRequestId(updated[0].id);
            }
            setActiveTab('my_requests');
          },
        });
      } else {
        setAlertConfig({
          visible: true,
          title: 'Submission Failed',
          message: res.error || 'Could not submit your request. Please try again.',
          type: 'error',
        });
      }
    } catch (err: any) {
      setAlertConfig({
        visible: true,
        title: 'Error',
        message: err.message || 'Something went wrong.',
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return {
          bg: isDark ? 'rgba(34, 197, 94, 0.14)' : '#DCFCE7',
          border: isDark ? 'rgba(34, 197, 94, 0.35)' : '#86EFAC',
          text: isDark ? '#4ADE80' : '#15803D',
          label: 'Approved',
          icon: CheckCircle2,
          desc: 'Congratulations! This baptism request has been approved. Please review the confirmed schedule below.',
        };
      case 'completed':
        return {
          bg: isDark ? 'rgba(129, 140, 248, 0.16)' : '#EEF2FF',
          border: isDark ? 'rgba(129, 140, 248, 0.38)' : '#C7D2FE',
          text: isDark ? '#A5B4FC' : '#4338CA',
          label: 'Completed',
          icon: Award,
          desc: 'Praise the Lord! This baptism is completed. May God richly bless their Christian walk!',
        };
      case 'under_review':
        return {
          bg: isDark ? 'rgba(59, 130, 246, 0.14)' : '#EFF6FF',
          border: isDark ? 'rgba(59, 130, 246, 0.35)' : '#BFDBFE',
          text: isDark ? '#93C5FD' : '#1D4ED8',
          label: 'Under Review',
          icon: AlertCircle,
          desc: 'This baptism request is currently being reviewed by the pastoral leadership team.',
        };
      case 'rejected':
        return {
          bg: isDark ? 'rgba(239, 68, 68, 0.14)' : '#FEE2E2',
          border: isDark ? 'rgba(239, 68, 68, 0.35)' : '#FCA5A5',
          text: isDark ? '#FCA5A5' : '#B91C1C',
          label: 'Declined',
          icon: XCircle,
          desc: 'This baptism request has been declined. Please review any pastoral remarks below or consult church leadership.',
        };
      case 'pending':
      default:
        return {
          bg: isDark ? 'rgba(245, 158, 11, 0.14)' : '#FEF3C7',
          border: isDark ? 'rgba(245, 158, 11, 0.35)' : '#FDE68A',
          text: isDark ? '#FBBF24' : '#B45309',
          label: 'Pending',
          icon: Clock,
          desc: 'This baptism request has been received and is waiting for pastoral review.',
        };
    }
  };

  const renderRequestCard = (req: BaptismRequest) => {
    const badge = getStatusBadge(req.status);
    const BadgeIcon = badge.icon;
    const isExpanded = requests.length === 1 || expandedRequestId === req.id;
    const relation = getRelationForRequest(req);

    return (
      <View
        key={req.id}
        style={[
          styles.requestCard,
          { backgroundColor: cardBg, borderColor },
        ]}
      >
        {/* Header Row - Tap to expand/collapse when multiple requests exist */}
        <TouchableOpacity
          activeOpacity={requests.length > 1 ? 0.75 : 1}
          disabled={requests.length === 1}
          onPress={() => setExpandedRequestId(prev => (prev === req.id ? null : req.id))}
          style={styles.candidateHeaderCard}
        >
          <View style={[styles.candidateAvatar, { backgroundColor: accentSoftBg, borderColor: accentBorder }]}>
            <Text style={[styles.candidateAvatarTxt, { color: accentColor }]}>
              {(req.memberName || 'C')[0].toUpperCase()}
            </Text>
          </View>

          <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
            <Text style={[styles.candidateNameTxt, { color: primaryText }]} numberOfLines={1}>
              {req.memberName}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, flexWrap: 'wrap', gap: 6 }}>
              <View style={[styles.relationBadge, { backgroundColor: subtleBg, borderColor }]}>
                <Text style={[styles.relationBadgeTxt, { color: secondaryText }]}>{relation}</Text>
              </View>
              {req.memberPhone ? (
                <Text style={[styles.candidatePhoneTxt, { color: secondaryText }]} numberOfLines={1}>
                  {req.memberPhone}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
              <BadgeIcon size={12} color={badge.text} style={{ marginRight: 4 }} />
              <Text style={[styles.statusBadgeTxt, { color: badge.text }]}>{badge.label}</Text>
            </View>
            {requests.length > 1 && (
              isExpanded ? (
                <ChevronUp size={16} color={secondaryText} />
              ) : (
                <ChevronDown size={16} color={secondaryText} />
              )
            )}
          </View>
        </TouchableOpacity>

        {/* Submission Date Bar */}
        <View style={[styles.submissionDateBar, { borderBottomColor: isExpanded ? borderColor : 'transparent', paddingBottom: isExpanded ? 12 : 0, marginBottom: isExpanded ? 12 : 0 }]}>
          <Clock size={12} color={secondaryText} style={{ marginRight: 6 }} />
          <Text style={[styles.submissionDateTxt, { color: secondaryText }]}>
            Submitted:{' '}
            <Text style={{ fontWeight: '700', color: primaryText }}>
              {formatDateTimeDisplay(req.createdAt)}
            </Text>
          </Text>
        </View>

        {isExpanded && (
          <View>
            {/* Status Description Banner */}
            <View
              style={[
                styles.statusBanner,
                { backgroundColor: badge.bg, borderColor: badge.border, borderLeftColor: badge.text },
              ]}
            >
              <BadgeIcon size={18} color={badge.text} style={{ marginRight: 10, marginTop: 1 }} />
              <Text style={[styles.statusBannerTxt, { color: badge.text }]}>{badge.desc}</Text>
            </View>

            {/* Confirmed Schedule Banner */}
            {(req.status === 'approved' || req.status === 'completed') &&
              (req.confirmedDate || req.confirmedLocation) && (
                <View
                  style={[
                    styles.confirmedScheduleBox,
                    {
                      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.10)' : '#ECFDF5',
                      borderColor: isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7F3D0',
                    },
                  ]}
                >
                  <View style={styles.confirmedHeaderRow}>
                    <Sparkles size={15} color={isDark ? '#34D399' : '#047857'} style={{ marginRight: 6 }} />
                    <Text style={[styles.confirmedTitle, { color: isDark ? '#34D399' : '#047857' }]}>
                      CONFIRMED BAPTISM SCHEDULE
                    </Text>
                  </View>

                  <View style={styles.scheduleGrid}>
                    <View
                      style={[
                        styles.scheduleItem,
                        { borderBottomColor: isDark ? 'rgba(16, 185, 129, 0.22)' : '#D1FAE5' },
                      ]}
                    >
                      <View
                        style={[
                          styles.scheduleIconWrap,
                          { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5' },
                        ]}
                      >
                        <Calendar size={15} color={isDark ? '#34D399' : '#065F46'} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.scheduleItemLabel, { color: isDark ? '#6EE7B7' : '#059669' }]}>
                          BAPTISM DATE
                        </Text>
                        <Text style={[styles.scheduleItemVal, { color: isDark ? '#ECFDF5' : '#064E3B' }]}>
                          {formatDateDisplay(req.confirmedDate)}
                        </Text>
                      </View>
                    </View>

                    {req.confirmedTime ? (
                      <View
                        style={[
                          styles.scheduleItem,
                          { borderBottomColor: isDark ? 'rgba(16, 185, 129, 0.22)' : '#D1FAE5' },
                        ]}
                      >
                        <View
                          style={[
                            styles.scheduleIconWrap,
                            { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5' },
                          ]}
                        >
                          <Clock size={15} color={isDark ? '#34D399' : '#065F46'} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.scheduleItemLabel, { color: isDark ? '#6EE7B7' : '#059669' }]}>
                            TIME
                          </Text>
                          <Text style={[styles.scheduleItemVal, { color: isDark ? '#ECFDF5' : '#064E3B' }]}>
                            {req.confirmedTime}
                          </Text>
                        </View>
                      </View>
                    ) : null}

                    {req.confirmedLocation ? (
                      <View style={[styles.scheduleItem, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                        <View
                          style={[
                            styles.scheduleIconWrap,
                            { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5' },
                          ]}
                        >
                          <MapPin size={15} color={isDark ? '#34D399' : '#065F46'} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.scheduleItemLabel, { color: isDark ? '#6EE7B7' : '#059669' }]}>
                            VENUE
                          </Text>
                          <Text style={[styles.scheduleItemVal, { color: isDark ? '#ECFDF5' : '#064E3B' }]}>
                            {req.confirmedLocation}
                          </Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                </View>
              )}

            {/* Pastoral Remarks */}
            {req.adminRemarks ? (
              <View
                style={[
                  styles.adminRemarkBox,
                  {
                    backgroundColor: isDark ? 'rgba(59, 130, 246, 0.12)' : '#EFF6FF',
                    borderColor: isDark ? 'rgba(59, 130, 246, 0.3)' : '#BFDBFE',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <Info size={14} color={isDark ? '#93C5FD' : '#1E40AF'} style={{ marginRight: 6 }} />
                  <Text style={[styles.adminRemarkTitle, { color: isDark ? '#93C5FD' : '#1E40AF' }]}>
                    Pastoral Remarks / Guidance
                  </Text>
                </View>
                <Text style={[styles.adminRemarkTxt, { color: isDark ? '#DBEAFE' : '#1E3A8A' }]}>
                  {req.adminRemarks}
                </Text>
              </View>
            ) : null}

            {/* Summary Metric Tiles */}
            <View style={styles.metricGrid}>
              <View style={[styles.metricCard, { backgroundColor: subtleBg, borderColor }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <Calendar size={12} color={secondaryText} style={{ marginRight: 5 }} />
                  <Text style={[styles.metricLabel, { color: secondaryText }]}>PREFERRED DATE</Text>
                </View>
                <Text style={[styles.metricVal, { color: primaryText }]}>
                  {formatDateDisplay(req.preferredDate) || 'Flexible'}
                </Text>
              </View>

              <View style={[styles.metricCard, { backgroundColor: subtleBg, borderColor }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <Droplets size={12} color={secondaryText} style={{ marginRight: 5 }} />
                  <Text style={[styles.metricLabel, { color: secondaryText }]}>PREVIOUS BAPTISM</Text>
                </View>
                <Text style={[styles.metricVal, { color: primaryText }]}>
                  {req.previousBaptism ? 'Yes (Earlier)' : 'No (First Time)'}
                </Text>
              </View>
            </View>

            {/* Reason */}
            {req.reason ? (
              <View style={[styles.reasonCard, { backgroundColor: subtleBg, borderColor }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <MessageSquare size={13} color={accentColor} style={{ marginRight: 6 }} />
                  <Text style={[styles.reasonCardTitle, { color: secondaryText }]}>REASON FOR BAPTISM</Text>
                </View>
                <Text style={[styles.reasonCardText, { color: primaryText }]}>"{req.reason}"</Text>
              </View>
            ) : null}

            {req.additionalNotes ? (
              <View style={[styles.reasonCard, { backgroundColor: subtleBg, borderColor, marginTop: 8 }]}>
                <Text style={[styles.reasonCardTitle, { color: secondaryText, marginBottom: 4 }]}>ADDITIONAL NOTES</Text>
                <Text style={[styles.reasonCardText, { color: primaryText }]}>{req.additionalNotes}</Text>
              </View>
            ) : null}

            {/* Candidate Details */}
            <View style={[styles.candidateDetailsCard, { backgroundColor: subtleBg, borderColor }]}>
              <Text style={[styles.cardSectionTitle, { color: secondaryText }]}>CANDIDATE DETAILS</Text>

              <View style={[styles.detailRow, { borderBottomColor: borderColor }]}>
                <User size={14} color={secondaryText} style={styles.detailRowIcon} />
                <Text style={[styles.detailRowLabel, { color: secondaryText }]}>Name</Text>
                <Text style={[styles.detailRowVal, { color: primaryText }]}>{req.memberName}</Text>
              </View>

              <View style={[styles.detailRow, { borderBottomColor: borderColor }]}>
                <Phone size={14} color={secondaryText} style={styles.detailRowIcon} />
                <Text style={[styles.detailRowLabel, { color: secondaryText }]}>Phone</Text>
                <Text style={[styles.detailRowVal, { color: primaryText }]}>{req.memberPhone}</Text>
              </View>

              {req.gender ? (
                <View style={[styles.detailRow, { borderBottomColor: borderColor }]}>
                  <User size={14} color={secondaryText} style={styles.detailRowIcon} />
                  <Text style={[styles.detailRowLabel, { color: secondaryText }]}>Gender</Text>
                  <Text style={[styles.detailRowVal, { color: primaryText }]}>{req.gender}</Text>
                </View>
              ) : null}

              {req.age ? (
                <View style={[styles.detailRow, { borderBottomColor: borderColor }]}>
                  <User size={14} color={secondaryText} style={styles.detailRowIcon} />
                  <Text style={[styles.detailRowLabel, { color: secondaryText }]}>Age</Text>
                  <Text style={[styles.detailRowVal, { color: primaryText }]}>{req.age} yrs</Text>
                </View>
              ) : null}

              {req.dob ? (
                <View style={[styles.detailRow, { borderBottomColor: borderColor }]}>
                  <Calendar size={14} color={secondaryText} style={styles.detailRowIcon} />
                  <Text style={[styles.detailRowLabel, { color: secondaryText }]}>DOB</Text>
                  <Text style={[styles.detailRowVal, { color: primaryText }]}>{formatDateDisplay(req.dob)}</Text>
                </View>
              ) : null}

              {req.address ? (
                <View style={[styles.detailRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                  <MapPin size={14} color={secondaryText} style={styles.detailRowIcon} />
                  <Text style={[styles.detailRowLabel, { color: secondaryText }]}>Address</Text>
                  <Text style={[styles.detailRowVal, { color: primaryText, flex: 1 }]}>{req.address}</Text>
                </View>
              ) : null}
            </View>

            {/* Status History Timeline */}
            {req.history && req.history.length > 0 && (
              <View style={[styles.timelineContainer, { borderTopColor: borderColor }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
                  <History size={15} color={accentColor} style={{ marginRight: 6 }} />
                  <Text style={[styles.timelineHeaderTitle, { color: primaryText }]}>STATUS HISTORY</Text>
                </View>

                <View style={styles.timelineList}>
                  {req.history.map((h, hIdx) => {
                    const isLast = hIdx === (req.history?.length || 0) - 1;
                    const hBadge = getStatusBadge(h.status || 'pending');
                    const HIcon = hBadge.icon;

                    return (
                      <View key={hIdx} style={styles.timelineRow}>
                        <View style={styles.timelineTrack}>
                          <View style={[styles.timelineNode, { backgroundColor: hBadge.bg, borderColor: hBadge.border }]}>
                            <HIcon size={12} color={hBadge.text} />
                          </View>
                          {!isLast && <View style={[styles.timelineConnector, { backgroundColor: borderColor }]} />}
                        </View>

                        <View style={[styles.timelineBody, isLast && { paddingBottom: 4 }]}>
                          <View style={[styles.timelineBadge, { backgroundColor: hBadge.bg, borderColor: hBadge.border }]}>
                            <Text style={[styles.timelineBadgeTxt, { color: hBadge.text }]}>
                              {h.status?.toUpperCase().replace('_', ' ')}
                            </Text>
                          </View>
                          <Text style={[styles.timelineNoteTxt, { color: primaryText }]}>
                            {formatDatesInText(h.note || 'Status updated')}
                          </Text>
                          <View style={styles.timelineDateRow}>
                            <Clock size={11} color={secondaryText} style={{ marginRight: 4 }} />
                            <Text style={[styles.timelineDateTxt, { color: secondaryText }]}>
                              {formatDateTimeDisplay(h.timestamp)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      <StatusBar
        barStyle={colors.barStyle || (isDark ? 'light-content' : 'dark-content')}
        backgroundColor={screenBg}
      />

      {/* Standardized Member View Header */}
      <View
        style={[
          styles.headerRow,
          {
            paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 44 : 28) + 8,
            borderBottomColor: headerDividerColor,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.circularBackBtn, { backgroundColor: cardBg, borderColor }]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={20} color={primaryText} strokeWidth={2.4} />
        </TouchableOpacity>
        <Text style={[styles.headerTitleText, { color: primaryText }]}>Baptism</Text>
        <View style={{ width: 44 }} />
      </View>

      {/* Segmented Pill Tab Bar (matching PrayerWallScreen & VolunteerScreen) */}
      <View style={[styles.tabsContainer, { backgroundColor: tabTrackBg, borderColor }]}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'apply' && { backgroundColor: primaryBtnBg }]}
          onPress={() => handleSwitchTab('apply')}
          activeOpacity={0.8}
        >
          <Droplets
            size={15}
            color={activeTab === 'apply' ? primaryBtnText : secondaryText}
            strokeWidth={2.2}
          />
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'apply' ? primaryBtnText : secondaryText },
            ]}
          >
            Apply
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'my_requests' && { backgroundColor: primaryBtnBg }]}
          onPress={() => handleSwitchTab('my_requests')}
          activeOpacity={0.8}
        >
          <History
            size={15}
            color={activeTab === 'my_requests' ? primaryBtnText : secondaryText}
            strokeWidth={2.2}
          />
          <Text
            style={[
              styles.tabText,
              { color: activeTab === 'my_requests' ? primaryBtnText : secondaryText },
            ]}
          >
            My Requests{requests.length > 0 ? ` (${requests.length})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Content */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={accentColor}
            colors={[accentColor]}
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color={accentColor} />
            <Text style={[styles.loadingText, { color: secondaryText }]}>Loading baptism details...</Text>
          </View>
        ) : activeTab === 'my_requests' ? (
          <View>
            {requests.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor }]}>
                <View style={[styles.emptyIconCircle, { backgroundColor: accentSoftBg, borderColor: accentBorder }]}>
                  <Droplets size={30} color={accentColor} />
                </View>
                <Text style={[styles.emptyTitle, { color: primaryText }]}>No Baptism Requests Yet</Text>
                <Text style={[styles.emptyDesc, { color: secondaryText }]}>
                  Submit a baptism application for yourself or a family member to begin pastoral scheduling.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryCtaBtn, { backgroundColor: primaryBtnBg }]}
                  onPress={handleStartNewApplication}
                  activeOpacity={0.85}
                >
                  <Plus size={16} color={primaryBtnText} strokeWidth={2.4} style={{ marginRight: 6 }} />
                  <Text style={[styles.primaryCtaBtnTxt, { color: primaryBtnText }]}>Apply for Baptism</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                {/* Summary Header Bar */}
                <View style={styles.requestsTopBar}>
                  <Text style={[styles.sectionHeader, { color: secondaryText, marginBottom: 0 }]}>
                    {requests.length} SUBMITTED {requests.length === 1 ? 'REQUEST' : 'REQUESTS'}
                  </Text>
                  <TouchableOpacity
                    style={[styles.smallActionBtn, { backgroundColor: cardBg, borderColor }]}
                    onPress={handleStartNewApplication}
                    activeOpacity={0.8}
                  >
                    <Plus size={14} color={accentColor} strokeWidth={2.4} />
                    <Text style={[styles.smallActionBtnTxt, { color: accentColor }]}>New Request</Text>
                  </TouchableOpacity>
                </View>

                {requests.map(req => renderRequestCard(req))}

                {/* Pastoral Help Notice */}
                <View style={[styles.helpCard, { backgroundColor: cardBg, borderColor }]}>
                  <Info size={16} color={accentColor} style={{ marginRight: 10, marginTop: 1 }} />
                  <Text style={[styles.helpCardText, { color: secondaryText }]}>
                    To update your schedule or ask questions about a baptism request, please reach out to the church pastoral office.
                  </Text>
                </View>
              </View>
            )}
          </View>
        ) : (
          <View>
            {/* Intro Scripture Banner */}
            <View
              style={[
                styles.formIntroCard,
                { backgroundColor: cardBg, borderColor, borderLeftColor: accentColor },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <View style={[styles.introIconWrap, { backgroundColor: accentSoftBg, borderColor: accentBorder }]}>
                  <Droplets size={18} color={accentColor} />
                </View>
                <Text style={[styles.formIntroTitle, { color: primaryText }]}>Water Baptism Application</Text>
              </View>
              <Text style={[styles.formIntroText, { color: secondaryText }]}>
                Baptism is an essential biblical step of faith and obedience, identifying with Christ's death, burial, and resurrection (Romans 6:4).
              </Text>
            </View>

            {/* Family / Candidate Selector */}
            <View style={styles.candidateSelectorContainer}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                <Users size={15} color={accentColor} style={{ marginRight: 6 }} />
                <Text style={[styles.candidateSectionLabel, { color: secondaryText }]}>
                  SELECT CANDIDATE / FAMILY MEMBER
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.candidateChipsScroll}
              >
                {familyMembers.map((cand, idx) => {
                  const req = getCandidateRequest(cand);
                  const isSelected = !isOtherSelected && selectedCandidate?.id === cand.id;
                  const statusBadge = req ? getStatusBadge(req.status) : null;

                  return (
                    <TouchableOpacity
                      key={cand.id ? `${cand.id}_${idx}` : `cand_${idx}`}
                      activeOpacity={0.75}
                      style={[
                        styles.candidateChip,
                        {
                          backgroundColor: isSelected ? accentSoftBg : cardBg,
                          borderColor: isSelected ? accentColor : borderColor,
                        },
                      ]}
                      onPress={() => handleSelectCandidate(cand)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <User size={14} color={isSelected ? accentColor : secondaryText} style={{ marginRight: 6 }} />
                        <Text
                          style={[
                            styles.candidateChipName,
                            { color: isSelected ? primaryText : primaryText },
                          ]}
                          numberOfLines={1}
                        >
                          {cand.name}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 5 }}>
                        <Text style={[styles.candidateChipRelation, { color: isSelected ? accentColor : secondaryText }]}>
                          {cand.relation || (cand.isSelf ? 'Self' : 'Family')}
                        </Text>
                        {req && statusBadge && (
                          <View style={[styles.chipMiniBadge, { backgroundColor: statusBadge.bg, borderColor: statusBadge.border }]}>
                            <Text style={[styles.chipMiniBadgeTxt, { color: statusBadge.text }]}>
                              {statusBadge.label}
                            </Text>
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}

                <TouchableOpacity
                  activeOpacity={0.75}
                  style={[
                    styles.candidateChip,
                    styles.candidateChipOther,
                    {
                      backgroundColor: isOtherSelected ? accentSoftBg : cardBg,
                      borderColor: isOtherSelected ? accentColor : borderColor,
                    },
                  ]}
                  onPress={handleSelectOther}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Plus size={14} color={isOtherSelected ? accentColor : secondaryText} style={{ marginRight: 6 }} />
                    <Text style={[styles.candidateChipName, { color: primaryText }]}>
                      Other Member / Kid
                    </Text>
                  </View>
                  <Text style={[styles.candidateChipRelation, { color: isOtherSelected ? accentColor : secondaryText, marginTop: 5 }]}>
                    Add New Candidate
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>

            {/* Selected candidate already has a request -> clean redirect card to My Requests */}
            {currentCandidateRequest ? (
              (() => {
                const badge = getStatusBadge(currentCandidateRequest.status);
                const BadgeIcon = badge.icon;
                return (
                  <View style={[styles.alreadySubmittedCard, { backgroundColor: cardBg, borderColor }]}>
                    <View style={styles.alreadyTopRow}>
                      <View style={[styles.candidateAvatar, { backgroundColor: accentSoftBg, borderColor: accentBorder }]}>
                        <Text style={[styles.candidateAvatarTxt, { color: accentColor }]}>
                          {(currentCandidateRequest.memberName || 'C')[0].toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={[styles.alreadyTitle, { color: primaryText }]} numberOfLines={1}>
                          {currentCandidateRequest.memberName}
                        </Text>
                        <Text style={[styles.alreadySub, { color: secondaryText }]}>
                          Submitted {formatDateTimeDisplay(currentCandidateRequest.createdAt)}
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                        <BadgeIcon size={12} color={badge.text} style={{ marginRight: 4 }} />
                        <Text style={[styles.statusBadgeTxt, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.statusBanner,
                        { backgroundColor: badge.bg, borderColor: badge.border, borderLeftColor: badge.text, marginTop: 14 },
                      ]}
                    >
                      <BadgeIcon size={18} color={badge.text} style={{ marginRight: 10, marginTop: 1 }} />
                      <Text style={[styles.statusBannerTxt, { color: badge.text }]}>{badge.desc}</Text>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                      <TouchableOpacity
                        style={[styles.primaryCtaBtn, { backgroundColor: primaryBtnBg, flex: 1 }]}
                        onPress={() => {
                          setExpandedRequestId(currentCandidateRequest.id);
                          handleSwitchTab('my_requests');
                        }}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.primaryCtaBtnTxt, { color: primaryBtnText }]}>View Request Status</Text>
                        <ArrowRight size={16} color={primaryBtnText} style={{ marginLeft: 6 }} />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.secondaryCtaBtn, { backgroundColor: subtleBg, borderColor }]}
                        onPress={handleSelectOther}
                        activeOpacity={0.8}
                      >
                        <Plus size={15} color={primaryText} style={{ marginRight: 4 }} />
                        <Text style={[styles.secondaryCtaBtnTxt, { color: primaryText }]}>Other</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })()
            ) : (
              /* Application Form inside themed surface card */
              <View style={[styles.formCard, { backgroundColor: cardBg, borderColor }]}>
                <Text style={[styles.formCardHeading, { color: primaryText }]}>
                  {isOtherSelected ? 'New Family / Kid Candidate' : `Application for ${memberName || 'Candidate'}`}
                </Text>
                <Text style={[styles.formCardSub, { color: secondaryText }]}>
                  Complete the details below so the pastoral team can schedule preparation & baptism.
                </Text>

                {/* Member Name */}
                <View style={styles.formGroup}>
                  <Text style={[styles.label, { color: primaryText }]}>Member / Candidate Name *</Text>
                  <View style={[styles.inputBox, { backgroundColor: subtleBg, borderColor }]}>
                    <User size={16} color={secondaryText} style={{ marginRight: 8 }} />
                    <TextInput
                      style={[styles.inputText, { color: primaryText }]}
                      value={memberName}
                      onChangeText={setMemberName}
                      placeholder="Enter candidate full name"
                      placeholderTextColor={secondaryText}
                    />
                  </View>
                </View>

                {/* Mobile Number */}
                <View style={styles.formGroup}>
                  <Text style={[styles.label, { color: primaryText }]}>Contact Phone Number</Text>
                  <View style={[styles.inputBox, { backgroundColor: subtleBg, borderColor }]}>
                    <Phone size={16} color={secondaryText} style={{ marginRight: 8 }} />
                    <TextInput
                      style={[styles.inputText, { color: primaryText }]}
                      value={memberPhone}
                      onChangeText={setMemberPhone}
                      keyboardType="phone-pad"
                      placeholder="Contact mobile number"
                      placeholderTextColor={secondaryText}
                    />
                  </View>
                </View>

                {/* DOB & Age */}
                <View style={styles.twoColRow}>
                  <View style={[styles.formGroup, { flex: 1.4, marginRight: 10 }]}>
                    <Text style={[styles.label, { color: primaryText }]}>Date of Birth</Text>
                    <TouchableOpacity
                      style={[styles.inputBox, { backgroundColor: subtleBg, borderColor, justifyContent: 'space-between' }]}
                      onPress={() => setDobPickerVisible(true)}
                      activeOpacity={0.8}
                    >
                      <Text style={{ fontSize: 14, color: dob ? primaryText : secondaryText, fontWeight: dob ? '600' : '400' }}>
                        {dob ? formatDateDisplay(dob) : 'Select DOB'}
                      </Text>
                      <Calendar size={16} color={secondaryText} />
                    </TouchableOpacity>
                  </View>

                  <View style={[styles.formGroup, { flex: 0.8 }]}>
                    <Text style={[styles.label, { color: primaryText }]}>Age (Yrs)</Text>
                    <View style={[styles.inputBox, { backgroundColor: subtleBg, borderColor }]}>
                      <TextInput
                        style={[styles.inputText, { color: primaryText, textAlign: 'center' }]}
                        value={age}
                        onChangeText={setAge}
                        keyboardType="numeric"
                        placeholder="Age"
                        placeholderTextColor={secondaryText}
                      />
                    </View>
                  </View>
                </View>

                {/* Gender */}
                <View style={styles.formGroup}>
                  <Text style={[styles.label, { color: primaryText }]}>Gender</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {(['Male', 'Female'] as const).map(g => {
                      const active = gender === g;
                      return (
                        <TouchableOpacity
                          key={g}
                          activeOpacity={0.8}
                          style={[
                            styles.choiceChip,
                            {
                              backgroundColor: active ? accentSoftBg : subtleBg,
                              borderColor: active ? accentColor : borderColor,
                            },
                          ]}
                          onPress={() => setGender(g)}
                        >
                          <Text
                            style={[
                              styles.choiceChipTxt,
                              { color: active ? accentColor : secondaryText, fontWeight: active ? '800' : '600' },
                            ]}
                          >
                            {g}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Address */}
                <View style={styles.formGroup}>
                  <Text style={[styles.label, { color: primaryText }]}>Address / Village / City</Text>
                  <View style={[styles.inputBox, { backgroundColor: subtleBg, borderColor }]}>
                    <MapPin size={16} color={secondaryText} style={{ marginRight: 8 }} />
                    <TextInput
                      style={[styles.inputText, { color: primaryText }]}
                      value={address}
                      onChangeText={setAddress}
                      placeholder="Enter street, village or city"
                      placeholderTextColor={secondaryText}
                    />
                  </View>
                </View>

                {/* Previous Baptism Status */}
                <View style={styles.formGroup}>
                  <Text style={[styles.label, { color: primaryText }]}>Have you been baptized before?</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {(
                      [
                        { value: 'No', label: 'No (First Time)' },
                        { value: 'Yes', label: 'Yes (Earlier)' },
                      ] as const
                    ).map(opt => {
                      const active = previousBaptism === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          activeOpacity={0.8}
                          style={[
                            styles.choiceChip,
                            {
                              backgroundColor: active ? accentSoftBg : subtleBg,
                              borderColor: active ? accentColor : borderColor,
                            },
                          ]}
                          onPress={() => setPreviousBaptism(opt.value)}
                        >
                          <Text
                            style={[
                              styles.choiceChipTxt,
                              { color: active ? accentColor : secondaryText, fontWeight: active ? '800' : '600' },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Reason for Baptism */}
                <View style={styles.formGroup}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={[styles.label, { color: primaryText, marginBottom: 0 }]}>Reason for Baptism *</Text>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: accentColor }}>Required</Text>
                  </View>
                  <TextInput
                    style={[styles.textAreaInput, { backgroundColor: subtleBg, borderColor, color: primaryText }]}
                    value={reason}
                    onChangeText={setReason}
                    placeholder="Share your faith in Jesus Christ and why baptism is desired..."
                    placeholderTextColor={secondaryText}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                  />
                </View>

                {/* Preferred Baptism Date */}
                <View style={styles.formGroup}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={[styles.label, { color: primaryText, marginBottom: 0 }]}>Preferred Baptism Date *</Text>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: accentColor }}>Required</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.inputBox, { backgroundColor: subtleBg, borderColor, justifyContent: 'space-between' }]}
                    onPress={() => setPreferredDatePickerVisible(true)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        color: preferredDate ? primaryText : secondaryText,
                        fontWeight: preferredDate ? '600' : '400',
                      }}
                    >
                      {preferredDate ? formatDateDisplay(preferredDate) : 'Select preferred date'}
                    </Text>
                    <Calendar size={17} color={accentColor} />
                  </TouchableOpacity>
                </View>

                {/* Additional Notes */}
                <View style={styles.formGroup}>
                  <Text style={[styles.label, { color: primaryText }]}>Additional Notes / Prayer Needs (Optional)</Text>
                  <TextInput
                    style={[styles.textAreaInput, { backgroundColor: subtleBg, borderColor, color: primaryText, minHeight: 84 }]}
                    value={additionalNotes}
                    onChangeText={setAdditionalNotes}
                    placeholder="Any health considerations, questions, or prayer requests..."
                    placeholderTextColor={secondaryText}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                  />
                </View>

                {/* Submit Button */}
                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    { backgroundColor: primaryBtnBg },
                    submitting && { opacity: 0.7 },
                  ]}
                  onPress={handleSubmitRequest}
                  disabled={submitting}
                  activeOpacity={0.85}
                >
                  {submitting ? (
                    <ActivityIndicator color={primaryBtnText} size="small" />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Send size={17} color={primaryBtnText} style={{ marginRight: 8 }} />
                      <Text style={[styles.submitBtnTxt, { color: primaryBtnText }]}>
                        Submit Baptism Request
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* DOB Date Picker */}
      <DateTimePickerModal
        isVisible={isDobPickerVisible}
        mode="date"
        maximumDate={new Date()}
        onConfirm={date => {
          setDob(formatLocalYMD(date));
          setDobPickerVisible(false);
        }}
        onCancel={() => setDobPickerVisible(false)}
      />

      {/* Preferred Date Picker */}
      <DateTimePickerModal
        isVisible={isPreferredDatePickerVisible}
        mode="date"
        minimumDate={new Date()}
        onConfirm={date => {
          setPreferredDate(formatLocalYMD(date));
          setPreferredDatePickerVisible(false);
        }}
        onCancel={() => setPreferredDatePickerVisible(false)}
      />

      {/* Custom Alert Modal */}
      <CustomAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type === 'confirm' ? 'info' : alertConfig.type}
        buttons={[
          {
            text: 'OK',
            onPress: () => {
              setAlertConfig(prev => ({ ...prev, visible: false }));
              if (alertConfig.onConfirm) alertConfig.onConfirm();
            },
          },
        ]}
      />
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
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1.2,
  },
  circularBackBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  tabsContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  tabText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  loadingState: {
    paddingVertical: 70,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    marginTop: 12,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 22,
  },
  primaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryCtaBtnTxt: {
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryCtaBtnTxt: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  requestsTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 10,
  },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  smallActionBtnTxt: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  formIntroCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderLeftWidth: 4,
  },
  introIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  formIntroTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  formIntroText: {
    fontSize: 13,
    lineHeight: 19,
  },
  candidateSelectorContainer: {
    marginBottom: 18,
  },
  candidateSectionLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  candidateChipsScroll: {
    paddingRight: 8,
    gap: 10,
  },
  candidateChip: {
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1.2,
    minWidth: 135,
  },
  candidateChipOther: {
    borderStyle: 'dashed',
  },
  candidateChipName: {
    fontSize: 13.5,
    fontWeight: '700',
    maxWidth: 140,
  },
  candidateChipRelation: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  chipMiniBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipMiniBadgeTxt: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  alreadySubmittedCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  alreadyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  alreadyTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  alreadySub: {
    fontSize: 12,
    marginTop: 2,
  },
  requestCard: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
  },
  candidateHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  candidateAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  candidateAvatarTxt: {
    fontSize: 17,
    fontWeight: '800',
  },
  candidateNameTxt: {
    fontSize: 16,
    fontWeight: '800',
  },
  relationBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  relationBadgeTxt: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  candidatePhoneTxt: {
    fontSize: 12,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
  },
  submissionDateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  submissionDateTxt: {
    fontSize: 12,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderLeftWidth: 4,
    marginBottom: 14,
  },
  statusBannerTxt: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  confirmedScheduleBox: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
  },
  confirmedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  confirmedTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  scheduleGrid: {
    gap: 10,
  },
  scheduleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  scheduleIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  scheduleItemLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  scheduleItemVal: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 1,
  },
  adminRemarkBox: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
  },
  adminRemarkTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  adminRemarkTxt: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  metricGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  metricCard: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  metricVal: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  reasonCard: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
  },
  reasonCardTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  reasonCardText: {
    fontSize: 13,
    lineHeight: 19,
    fontStyle: 'italic',
  },
  candidateDetailsCard: {
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
  },
  cardSectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  detailRowIcon: {
    marginRight: 8,
  },
  detailRowLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    width: 68,
  },
  detailRowVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  timelineContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  timelineHeaderTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  timelineList: {
    paddingLeft: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  timelineTrack: {
    alignItems: 'center',
    width: 26,
    marginRight: 12,
  },
  timelineNode: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineConnector: {
    width: 2,
    flex: 1,
    minHeight: 28,
    marginVertical: 4,
  },
  timelineBody: {
    flex: 1,
    paddingBottom: 16,
  },
  timelineBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    marginBottom: 4,
  },
  timelineBadgeTxt: {
    fontSize: 10,
    fontWeight: '800',
  },
  timelineNoteTxt: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  timelineDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  timelineDateTxt: {
    fontSize: 11,
    fontWeight: '500',
  },
  helpCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    marginTop: 4,
  },
  helpCardText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  formCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  formCardHeading: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  formCardSub: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 18,
  },
  formGroup: {
    marginBottom: 14,
  },
  twoColRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 48,
  },
  inputText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  textAreaInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '500',
    minHeight: 104,
  },
  choiceChip: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  choiceChipTxt: {
    fontSize: 13,
  },
  submitBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  submitBtnTxt: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
