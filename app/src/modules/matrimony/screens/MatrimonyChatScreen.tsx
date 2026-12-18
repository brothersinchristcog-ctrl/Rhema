import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Camera,
  Check,
  CheckCheck,
  Copy,
  Flag,
  Lock,
  MoreVertical,
  Phone,
  Reply,
  Send,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react-native';
import { useAuth } from '../../../context/AuthContext';
import { FONT_STYLE_OPTIONS, useTheme } from '../../../context/ThemeContext';
import { e2eeService, E2EEStateSnapshot } from '../../../services/e2eeService';
import ChatEncryptionModal, { ChatEncryptionModalMode } from '../../../components/ChatEncryptionModal';
import MatrimonyCachedImage from '../components/MatrimonyCachedImage';
import MatrimonyReportModal from '../components/MatrimonyReportModal';
import { isMatrimonyInactiveError, matrimonyApi } from '../services/matrimonyApi';
import { getMatrimonyRoomId, matrimonyChatService } from '../services/matrimonyChatService';
import {
  MatrimonyChatMessage,
  MatrimonyChatMessageReply,
  MatrimonyChatPeer,
  MatrimonyPresenceState,
} from '../types/matrimony';

const WHATSAPP_GREEN = '#00A884';
const TICK_BLUE = '#38BDF8';
const CORAL_RED = '#E04B5A';
const CHAT_PAGE_SIZE = 50;
const CHAT_EMPTY_MEN_IMG = require('../../../../assets/matrimony_chat_empty_men.png');
const CHAT_EMPTY_WOMEN_IMG = require('../../../../assets/matrimony_chat_empty_women.png');

function isPeerMaleGender(peerGender?: string | null, viewerGender?: string | null): boolean {
  const pg = String(peerGender || '').trim().toLowerCase();
  if (pg === 'male' || pg === 'm' || pg.includes('groom') || pg.includes('man')) return true;
  if (pg === 'female' || pg === 'f' || pg.includes('bride') || pg.includes('woman')) return false;
  const vg = String(viewerGender || '').trim().toLowerCase();
  if (vg === 'female' || vg === 'f') return true;
  return false;
}

function formatCompactHeight(cm?: number | null): string | null {
  if (!cm || cm <= 0) return null;
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}"`;
}

function resolvePeerPronoun(gender?: string | null): string {
  const g = String(gender || '').trim().toLowerCase();
  if (g === 'female' || g === 'f' || g.includes('bride') || g.includes('woman')) return 'her';
  if (g === 'male' || g === 'm' || g.includes('groom') || g.includes('man')) return 'him';
  return 'them';
}

function formatTime12h(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const hours24 = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${minutes} ${period}`;
}

function formatMessageTime(ms: number): string {
  return formatTime12h(ms);
}

function formatDateHeader(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatLastSeen(presence: MatrimonyPresenceState | null): string {
  if (!presence) return 'Mutual Match';
  if (presence.online) return 'online';
  if (!presence.lastSeen) return 'Mutual Match';
  const d = new Date(presence.lastSeen);
  const now = new Date();
  const timeStr = formatTime12h(presence.lastSeen);
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) return `last seen today at ${timeStr}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return `last seen yesterday at ${timeStr}`;
  return `last seen ${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} at ${timeStr}`;
}

type TimelineItem =
  | { kind: 'date'; id: string; label: string }
  | { kind: 'msg'; id: string; msg: MatrimonyChatMessage };

export default function MatrimonyChatScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors, isDark, fontStyle, scaleFont } = useTheme();
  const fontFamily = FONT_STYLE_OPTIONS.find((f) => f.id === fontStyle)?.family;

  const myUid = user?.uid || '';
  const initialPeer: MatrimonyChatPeer | undefined = route?.params?.peer;
  const targetUid: string = initialPeer?.uid || route?.params?.targetUid || '';
  const initialRoomId: string =
    route?.params?.roomId || (myUid && targetUid ? getMatrimonyRoomId(myUid, targetUid) : '');

  const [roomId, setRoomId] = useState(initialRoomId);
  const [peer, setPeer] = useState<MatrimonyChatPeer | null>(initialPeer || null);
  const [selfInfo, setSelfInfo] = useState<{
    uid: string;
    displayName: string;
    signedProfilePhoto: string | null;
  }>(
    route?.params?.self || {
      uid: myUid,
      displayName: 'Me',
      signedProfilePhoto: null,
    }
  );

  const [roomReady, setRoomReady] = useState(Boolean(initialRoomId && initialPeer));
  const [isMutualMatch, setIsMutualMatch] = useState<boolean>(
    route?.params?.isMutualMatch !== false
  );
  const [canMessage, setCanMessage] = useState<boolean>(() => {
    const cachedMem =
      matrimonyApi.getCachedRegistration()?.profile?.membership ||
      matrimonyApi.getCachedStatus()?.profile?.membership;
    if (!cachedMem) return false;
    return (
      cachedMem.status === 'active' &&
      cachedMem.tier !== 'free' &&
      (!cachedMem.validUntilMs || cachedMem.validUntilMs > Date.now())
    );
  });
  const [roomError, setRoomError] = useState<string | null>(null);
  const [messages, setMessages] = useState<MatrimonyChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<MatrimonyChatMessage[]>([]);
  const [optimisticMessages, setOptimisticMessages] = useState<MatrimonyChatMessage[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [presence, setPresence] = useState<MatrimonyPresenceState | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);

  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [replyTo, setReplyTo] = useState<MatrimonyChatMessageReply | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<MatrimonyChatMessage | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [e2eeState, setE2eeState] = useState<E2EEStateSnapshot>(() => e2eeService.getState());
  const [e2eeModalMode, setE2eeModalMode] = useState<ChatEncryptionModalMode | null>(null);
  const [showPaywallCard, setShowPaywallCard] = useState(false);
  const [iosKbVisible, setIosKbVisible] = useState(false);
  const [composerHeight, setComposerHeight] = useState(() => Math.max(insets.bottom + 8, 12) + 54);

  useEffect(() => {
    setE2eeState(e2eeService.getState());
    const unsub = e2eeService.subscribeState(setE2eeState);
    return () => unsub();
  }, []);

  const listRef = useRef<FlatList<TimelineItem>>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRoomSyncAtRef = useRef<number>(0);
  const olderCheckedOnceRef = useRef<boolean>(false);
  const loadingOlderRef = useRef<boolean>(false);
  const lastNewestMsgIdRef = useRef<string | null>(null);
  const sendTapGuardRef = useRef<number>(0);
  const animatedKeyboard = useAnimatedKeyboard();

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      if (Platform.OS === 'ios') setIosKbVisible(true);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      if (Platform.OS === 'ios') setIosKbVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const syncChatRoom = useCallback(async () => {
    if (!myUid || !targetUid) return;
    try {
      const res = await matrimonyApi.ensureChatRoom(targetUid);
      lastRoomSyncAtRef.current = Date.now();
      setRoomId(res.roomId);
      setPeer((prev) => ({
        ...(prev || {}),
        ...res.peer,
        heightCm: res.peer?.heightCm ?? prev?.heightCm ?? null,
        occupation: res.peer?.occupation || prev?.occupation || null,
        gender: res.peer?.gender || prev?.gender || null,
        isVerified: res.peer?.isVerified ?? prev?.isVerified ?? true,
      }));
      if (res.self) setSelfInfo(res.self);
      const nextCanMessage = res.canMessage !== false;
      setCanMessage(nextCanMessage);
      setIsMutualMatch(true);
      if (nextCanMessage) setShowPaywallCard(false);
      setRoomReady(true);
      setRoomError(null);
    } catch (err: any) {
      if (isMatrimonyInactiveError(err)) {
        navigation.reset({ index: 0, routes: [{ name: 'MatrimonyStatus' }] });
        return;
      }
      const msg = String(err?.message || '');
      if (
        err?.code === 'failed-precondition' ||
        msg.toLowerCase().includes('mutual interest')
      ) {
        setIsMutualMatch(false);
        setRoomReady(true);
        setRoomError(null);
        return;
      }
      setRoomError(msg || 'Unable to open chat room.');
    }
  }, [myUid, targetUid, navigation]);

  useEffect(() => {
    syncChatRoom();
  }, [syncChatRoom]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      if (roomReady && !roomError && Date.now() - lastRoomSyncAtRef.current < 15000) {
        return;
      }
      syncChatRoom();
    });
    return unsub;
  }, [navigation, syncChatRoom, roomReady, roomError]);

  useEffect(() => {
    olderCheckedOnceRef.current = false;
    setOlderMessages([]);
    setOptimisticMessages([]);
    setHasMoreOlder(false);
    lastNewestMsgIdRef.current = null;
  }, [roomId]);

  useEffect(() => {
    if (!myUid || !roomId || !targetUid || !roomReady || !isMutualMatch) return;
    matrimonyChatService.startPresenceTracking(myUid, roomId);
    matrimonyChatService.setActiveChatRoom(myUid, roomId);

    const unsubMsgs = matrimonyChatService.subscribeRoomMessages(
      roomId,
      myUid,
      (list) => {
        setMessages(list);
        if (!olderCheckedOnceRef.current) {
          olderCheckedOnceRef.current = true;
          if (list.length >= CHAT_PAGE_SIZE) {
            setHasMoreOlder(true);
          }
        }
        const unreadIds = list
          .filter((m) => m.senderUid === targetUid && !m.readBy?.[myUid])
          .map((m) => m.id);
        matrimonyChatService.markRoomRead(roomId, myUid, targetUid, unreadIds);
      },
      CHAT_PAGE_SIZE
    );
    const unsubPresence = matrimonyChatService.subscribePresence(targetUid, setPresence);
    const unsubTyping = matrimonyChatService.subscribeTyping(roomId, targetUid, setPeerTyping);
    const unsubBlocked = matrimonyChatService.subscribeRoomBlocked(roomId, (isBlocked) => {
      if (isBlocked) {
        setRoomError('Chat is unavailable for this profile.');
      }
    });

    return () => {
      unsubMsgs();
      unsubPresence();
      unsubTyping();
      unsubBlocked();
      matrimonyChatService.setTyping(roomId, myUid, false);
      matrimonyChatService.setActiveChatRoom(myUid, null);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [myUid, roomId, targetUid, roomReady, isMutualMatch]);

  const mergedMessages = useMemo(() => {
    const byId = new Map<string, MatrimonyChatMessage>();
    olderMessages.forEach((m) => byId.set(m.id, m));
    messages.forEach((m) => byId.set(m.id, m));
    optimisticMessages.forEach((opt) => {
      const alreadySynced = messages.some(
        (live) =>
          live.senderUid === opt.senderUid &&
          live.text === opt.text &&
          Math.abs(live.createdAt - opt.createdAt) < 15000
      );
      if (!alreadySynced && !byId.has(opt.id)) {
        byId.set(opt.id, opt);
      }
    });
    return Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
  }, [olderMessages, messages, optimisticMessages]);

  const handleLoadOlderMessages = useCallback(async () => {
    if (!roomId || !myUid || loadingOlderRef.current || !hasMoreOlder) return;
    const earliest = mergedMessages[0];
    if (!earliest?.createdAt) {
      setHasMoreOlder(false);
      return;
    }
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const res = await matrimonyChatService.fetchOlderRoomMessages(
        roomId,
        myUid,
        earliest.createdAt,
        40
      );
      if (res.messages.length > 0) {
        setOlderMessages((prev) => {
          const existing = new Set(prev.map((m) => m.id));
          const additions = res.messages.filter((m) => !existing.has(m.id));
          return [...additions, ...prev];
        });
      }
      setHasMoreOlder(res.hasMore && res.messages.length > 0);
    } catch (err) {
      console.warn('fetchOlderRoomMessages warning:', err);
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [roomId, myUid, hasMoreOlder, mergedMessages]);

  const timeline = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [];
    let lastDate = '';
    mergedMessages.forEach((m) => {
      const label = formatDateHeader(m.createdAt);
      if (label !== lastDate) {
        items.push({ kind: 'date', id: `date-${label}-${m.createdAt}`, label });
        lastDate = label;
      }
      items.push({ kind: 'msg', id: m.id, msg: m });
    });
    return items;
  }, [mergedMessages]);

  useEffect(() => {
    const newestMsg = mergedMessages[mergedMessages.length - 1];
    if (!newestMsg) return;
    if (lastNewestMsgIdRef.current !== newestMsg.id) {
      const shouldAnimate = Boolean(lastNewestMsgIdRef.current);
      lastNewestMsgIdRef.current = newestMsg.id;
      setTimeout(() => listRef.current?.scrollToEnd({ animated: shouldAnimate }), 60);
    }
  }, [mergedMessages]);

  const revealPaywallCard = useCallback(() => {
    setInputText('');
    Keyboard.dismiss();
    setShowPaywallCard(true);
  }, []);

  const handleTextChange = (txt: string) => {
    if (!canMessage) {
      if (txt.length > 0) {
        revealPaywallCard();
      }
      return;
    }
    setInputText(txt);
    if (!roomId || !myUid) return;
    const active = txt.trim().length > 0;
    matrimonyChatService.setTyping(roomId, myUid, active);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (active) {
      typingTimerRef.current = setTimeout(() => {
        matrimonyChatService.setTyping(roomId, myUid, false);
      }, 2400);
    }
  };

  const handleSendText = async (overrideText?: string) => {
    if (!canMessage) {
      revealPaywallCard();
      return;
    }
    const textToSend = (overrideText ?? inputText).trim();
    const now = Date.now();
    if (!textToSend || !roomId || !myUid || !peer) return;
    if (now - sendTapGuardRef.current < 220) return;
    sendTapGuardRef.current = now;

    if (!overrideText) setInputText('');
    const activeReply = replyTo;
    setReplyTo(null);

    const tempId = `opt_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const optMsg: MatrimonyChatMessage = {
      id: tempId,
      senderUid: myUid,
      text: textToSend,
      type: 'text',
      replyTo: activeReply,
      createdAt: now,
      deliveredBy: {},
      readBy: {},
      deletedForEveryone: false,
      deletedFor: {},
    };
    setOptimisticMessages((prev) => [...prev, optMsg]);
    matrimonyChatService.setTyping(roomId, myUid, false);

    try {
      await matrimonyChatService.sendMessage({
        roomId,
        myUid,
        peerUid: peer.uid,
        myName: selfInfo.displayName,
        myPhoto: selfInfo.signedProfilePhoto,
        peerName: peer.displayName,
        peerPhoto: peer.signedProfilePhoto,
        text: textToSend,
        type: 'text',
        replyTo: activeReply,
        peerOnline: presence?.online === true,
      });
      setTimeout(() => {
        setOptimisticMessages((prev) => prev.filter((m) => m.id !== tempId));
      }, 2500);
    } catch (err: any) {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (!overrideText) {
        setInputText((cur) => cur || textToSend);
      }
      setReplyTo(activeReply);
      if (err?.message === 'PIN_UNLOCK_REQUIRED') {
        setE2eeModalMode('unlock_backup');
        return;
      }
      Alert.alert('Message Not Sent', err?.message || 'Unable to deliver message right now.');
    }
  };

  const handlePickAndSendImage = async () => {
    if (!canMessage) {
      revealPaywallCard();
      return;
    }
    if (!roomId || !myUid || !peer || uploadingImage) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access to share images.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        allowsEditing: false,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;

      const asset = res.assets[0];
      setUploadingImage(true);
      const imageUrl = await matrimonyApi.uploadChatImage(
        asset.uri,
        asset.mimeType || 'image/jpeg'
      );
      await matrimonyChatService.sendMessage({
        roomId,
        myUid,
        peerUid: peer.uid,
        myName: selfInfo.displayName,
        myPhoto: selfInfo.signedProfilePhoto,
        peerName: peer.displayName,
        peerPhoto: peer.signedProfilePhoto,
        text: inputText.trim(),
        type: 'image',
        imageUrl,
        replyTo,
        peerOnline: presence?.online === true,
      });
      setInputText('');
      setReplyTo(null);
    } catch (err: any) {
      if (err?.message === 'PIN_UNLOCK_REQUIRED') {
        setE2eeModalMode('unlock_backup');
        return;
      }
      Alert.alert('Upload Failed', err?.message || 'Unable to send image right now.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleOpenPeerProfile = async () => {
    if (!peer) return;
    setHeaderMenuOpen(false);
    // 1. Check warm client caches first for 0ms navigation
    const cachedMatches = matrimonyApi.getCachedMatches()?.matches || [];
    const cachedMatchIdx = cachedMatches.findIndex((m) => m.uid === peer.uid);
    if (cachedMatchIdx >= 0) {
      navigation.navigate('MatrimonyMatchDetail', {
        matches: cachedMatches,
        initialIndex: cachedMatchIdx,
        tabTitle: 'Mutual Match',
      });
      return;
    }
    const cachedHub = matrimonyApi.getCachedInterestsHub();
    if (cachedHub) {
      const cachedCombined = [...(cachedHub.received || []), ...(cachedHub.sent || [])].map(
        (e) => e.candidate
      );
      const hubIdx = cachedCombined.findIndex((c) => c.uid === peer.uid);
      if (hubIdx >= 0) {
        navigation.navigate('MatrimonyMatchDetail', {
          matches: cachedCombined,
          initialIndex: hubIdx,
          tabTitle: 'Mutual Match',
        });
        return;
      }
    }
    // 2. Fall back to bounded server lookup if neither cache contains this peer
    try {
      const hub = await matrimonyApi.getInterestsHub();
      const combined = [...(hub.received || []), ...(hub.sent || [])].map((e) => e.candidate);
      const idx = combined.findIndex((c) => c.uid === peer.uid);
      if (idx >= 0) {
        navigation.navigate('MatrimonyMatchDetail', {
          matches: combined,
          initialIndex: idx,
          tabTitle: 'Mutual Match',
        });
        return;
      }
    } catch {
      // Fall through to bounded matches lookup
    }
    try {
      const res = await matrimonyApi.getMatches({
        tab: 'all',
        matchBasis: 'all_filters',
        limit: 40,
      });
      const foundIdx = (res.matches || []).findIndex((m) => m.uid === peer.uid);
      if (foundIdx >= 0) {
        navigation.navigate('MatrimonyMatchDetail', {
          matches: res.matches,
          initialIndex: foundIdx,
          tabTitle: 'Mutual Match',
        });
        return;
      }
    } catch {
      // Ignore fallback error
    }
    Alert.alert('Profile', `${peer.displayName} (${peer.profileCode})`);
  };

  const handleCallPeer = () => {
    if (peer?.contactPhone) {
      Linking.openURL(`tel:${peer.contactPhone}`).catch(() => {
        Alert.alert('Call Failed', 'Could not open phone dialer.');
      });
      return;
    }
    if (!canMessage) {
      Alert.alert(
        'Paid Membership Required',
        'Become a paid member to unlock verified phone calling and direct messaging.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Pay Now', onPress: () => navigation.navigate('MatrimonyUpgrade') },
        ]
      );
      return;
    }
    Alert.alert('Phone Unavailable', 'Phone number is not listed or unlocked on this profile.');
  };

  const handleBlockPeer = () => {
    if (!peer) return;
    Alert.alert(
      'Block Profile',
      `Are you sure you want to block ${peer.displayName}? They will no longer appear in your matches or be able to contact you.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await matrimonyApi.dismissMatch(peer.uid, 'blocked', {
                uid: peer.uid,
                displayName: peer.displayName,
                profileCode: peer.profileCode,
                age: peer.age ?? null,
                heightCm: peer.heightCm ?? null,
                occupation: peer.occupation || '',
                city: peer.city || '',
                signedProfilePhoto: peer.signedProfilePhoto || null,
              });
              navigation.goBack();
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Could not block this profile.');
            }
          },
        },
      ]
    );
  };

  const canvasBg = isDark ? colors.bg : '#FFFFFF';
  const myBubbleBg = isDark ? '#27272A' : '#18181B';
  const peerBubbleBg = isDark ? colors.surface : '#F4F4F5';
  const headerSurface = isDark ? colors.surface : '#FFFFFF';
  const inputSurface = isDark ? '#1C1C1E' : '#FFFFFF';
  const pillSurface = isDark ? colors.surface : '#F4F4F5';
  const dividerColor = isDark ? colors.border : '#E5E7EB';

  const peerSummaryLine = useMemo(() => {
    if (!peer) return '';
    return [
      peer.age ? `${peer.age} Yrs` : null,
      formatCompactHeight(peer.heightCm),
      peer.occupation || null,
      peer.city || null,
    ]
      .filter(Boolean)
      .join('  •  ');
  }, [peer]);
  const peerPronoun = resolvePeerPronoun(peer?.gender);

  const statusSubtitle = peerTyping ? 'typing...' : formatLastSeen(presence);
  const closedBottomPadding = Math.max(insets.bottom + 8, 12);
  const androidComposerStyle = useAnimatedStyle(() => {
    const lift = Math.max(0, animatedKeyboard.height.value + 8 - closedBottomPadding);
    return {
      transform: [{ translateY: -lift }],
    };
  }, [closedBottomPadding]);
  const androidListWrapStyle = useAnimatedStyle(() => {
    const lift = Math.max(0, animatedKeyboard.height.value + 8 - closedBottomPadding);
    return {
      marginBottom: composerHeight + lift,
    };
  }, [closedBottomPadding, composerHeight]);

  const renderTimelineItem = ({ item }: { item: TimelineItem }) => {
    if (item.kind === 'date') {
      return (
        <View style={styles.datePillWrap}>
          <View
            style={[
              styles.datePill,
              {
                backgroundColor: pillSurface,
                borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
                borderColor: dividerColor,
              },
            ]}
          >
            <Text style={[styles.datePillText, { color: colors.textSecondary, fontFamily }]}>
              {item.label}
            </Text>
          </View>
        </View>
      );
    }

    const m = item.msg;
    const isMe = m.senderUid === myUid;
    const isRead = Boolean(peer && m.readBy?.[peer.uid]);
    const isDelivered = Boolean(isRead || (peer && m.deliveredBy?.[peer.uid]));

    return (
      <View style={[styles.bubbleRow, isMe ? styles.bubbleRowRight : styles.bubbleRowLeft]}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => setSelectedMsg(m)}
          delayLongPress={260}
          style={[
            styles.bubble,
            isMe ? styles.bubbleMine : styles.bubblePeer,
            {
              backgroundColor: isMe ? myBubbleBg : peerBubbleBg,
              borderWidth: !isMe && isDark ? StyleSheet.hairlineWidth : 0,
              borderColor: dividerColor,
            },
          ]}
        >
          {m.deletedForEveryone ? (
            <Text
              style={[
                styles.deletedText,
                {
                  color: isDark ? '#A1A1AA' : isMe ? 'rgba(255,255,255,0.75)' : '#6B7280',
                  fontFamily,
                },
              ]}
            >
              🚫 This message was deleted
            </Text>
          ) : (
            <>
              {m.replyTo ? (
                <View
                  style={[
                    styles.replyQuoteBox,
                    {
                      backgroundColor: isDark
                        ? 'rgba(0,0,0,0.28)'
                        : isMe
                        ? 'rgba(255,255,255,0.12)'
                        : 'rgba(0,0,0,0.05)',
                      borderLeftColor:
                        m.replyTo.senderUid === myUid
                          ? isDark || isMe
                            ? '#FFFFFF'
                            : '#18181B'
                          : '#8B5CF6',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.replyQuoteName,
                      {
                        color:
                          m.replyTo.senderUid === myUid
                            ? isDark || isMe
                              ? '#FFFFFF'
                              : '#18181B'
                            : '#8B5CF6',
                        fontFamily,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {m.replyTo.senderUid === myUid ? 'You' : peer?.displayName || 'Match'}
                  </Text>
                  <Text
                    style={[
                      styles.replyQuoteText,
                      {
                        color: isDark ? '#D4D4D8' : isMe ? 'rgba(255,255,255,0.82)' : '#52525B',
                        fontFamily,
                      },
                    ]}
                    numberOfLines={2}
                  >
                    {m.replyTo.text || '📷 Photo'}
                  </Text>
                </View>
              ) : null}

              {m.type === 'image' && m.imageUrl ? (
                <TouchableOpacity
                  activeOpacity={0.92}
                  onPress={() => setPreviewImageUrl(m.imageUrl || null)}
                  style={styles.bubbleImageWrap}
                >
                  <MatrimonyCachedImage
                    uri={m.imageUrl}
                    recyclingKey={m.id}
                    style={styles.bubbleImage}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ) : null}

              {m.text ? (
                <Text
                  style={[
                    styles.msgText,
                    {
                      color: isDark || isMe ? '#FFFFFF' : '#111827',
                      fontFamily,
                      fontSize: scaleFont(15),
                    },
                  ]}
                >
                  {m.text}
                </Text>
              ) : null}
            </>
          )}

          <View style={styles.msgMetaRow}>
            <Text
              style={[
                styles.msgTime,
                {
                  color: isDark
                    ? 'rgba(255,255,255,0.65)'
                    : isMe
                    ? 'rgba(255,255,255,0.72)'
                    : '#6B7280',
                  fontFamily,
                },
              ]}
            >
              {formatMessageTime(m.createdAt)}
            </Text>
            {isMe && !m.deletedForEveryone && (
              isRead ? (
                <CheckCheck size={15} color={TICK_BLUE} strokeWidth={2.3} />
              ) : isDelivered ? (
                <CheckCheck
                  size={15}
                  color={
                    isDark
                      ? 'rgba(255,255,255,0.65)'
                      : isMe
                      ? 'rgba(255,255,255,0.72)'
                      : '#6B7280'
                  }
                  strokeWidth={2.1}
                />
              ) : (
                <Check
                  size={14}
                  color={
                    isDark
                      ? 'rgba(255,255,255,0.65)'
                      : isMe
                      ? 'rgba(255,255,255,0.72)'
                      : '#6B7280'
                  }
                  strokeWidth={2.1}
                />
              )
            )}
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: headerSurface }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={headerSurface} />

      {/* WhatsApp-Style Chat Header */}
      <View
        style={[
          styles.chatHeader,
          { backgroundColor: headerSurface, borderBottomColor: dividerColor },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.peerHeaderBtn}
          activeOpacity={0.8}
          onPress={handleOpenPeerProfile}
        >
          <View style={styles.headerAvatarBox}>
            {peer?.signedProfilePhoto ? (
              <MatrimonyCachedImage
                uri={peer.signedProfilePhoto}
                recyclingKey={peer.uid}
                style={styles.headerAvatarImg}
                resizeMode="cover"
              />
            ) : (
              <View
                style={[
                  styles.headerAvatarPlaceholder,
                  { backgroundColor: isDark ? '#27272A' : '#E5E7EB' },
                ]}
              >
                <User size={19} color={isDark ? '#A1A1AA' : '#6B7280'} />
              </View>
            )}
            {presence?.online && <View style={[styles.headerOnlineDot, { borderColor: headerSurface }]} />}
          </View>

          <View style={{ flex: 1 }}>
            <Text style={[styles.headerName, { color: colors.text, fontFamily }]} numberOfLines={1}>
              {peer?.displayName || 'Matrimony Chat'}
            </Text>
            <Text
              style={[
                styles.headerStatus,
                {
                  color:
                    peerTyping || presence?.online ? WHATSAPP_GREEN : colors.textSecondary,
                  fontWeight: peerTyping ? '700' : '500',
                  fontFamily,
                },
              ]}
              numberOfLines={1}
            >
              {statusSubtitle}
            </Text>
            {peer?.isVerified !== false && peer ? (
              <View style={styles.headerVerifiedRow}>
                <BadgeCheck size={13} color="#2563EB" />
                <Text style={[styles.headerVerifiedText, { fontFamily }]}>ID Verified</Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={handleCallPeer}
            style={styles.headerIconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Phone
              size={19}
              color={
                peer?.contactPhone
                  ? colors.text
                  : !canMessage
                  ? isDark
                    ? '#52525B'
                    : '#D4D4D8'
                  : colors.text
              }
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setHeaderMenuOpen(true)}
            style={styles.headerIconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MoreVertical
              size={20}
              color={!canMessage ? (isDark ? '#A1A1AA' : '#9CA3AF') : colors.text}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Chat Canvas & Responsive Keyboard Layout */}
      <View style={[styles.canvas, { backgroundColor: canvasBg, overflow: 'hidden' }]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          enabled={Platform.OS === 'ios'}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
        <Animated.View style={[{ flex: 1 }, Platform.OS === 'android' && androidListWrapStyle]}>
        {roomError ? (
          <View style={styles.centerBox}>
            <Text style={[styles.errorText, { color: colors.text, fontFamily }]}>{roomError}</Text>
            <TouchableOpacity
              style={[
                styles.retryBtn,
                { backgroundColor: isDark ? '#FFFFFF' : '#18181B' },
              ]}
              onPress={() => navigation.goBack()}
            >
              <Text
                style={[
                  styles.retryBtnText,
                  { color: isDark ? '#000000' : '#FFFFFF' },
                ]}
              >
                Go Back
              </Text>
            </TouchableOpacity>
          </View>
        ) : !roomReady ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={isDark ? '#FFFFFF' : '#18181B'} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={timeline}
            keyExtractor={(item) => item.id}
            renderItem={renderTimelineItem}
            initialNumToRender={16}
            maxToRenderPerBatch={12}
            windowSize={7}
            updateCellsBatchingPeriod={50}
            removeClippedSubviews={Platform.OS === 'android'}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <>
                {hasMoreOlder && isMutualMatch ? (
                  <View style={{ alignItems: 'center', marginBottom: 10 }}>
                    <TouchableOpacity
                      onPress={handleLoadOlderMessages}
                      disabled={loadingOlder}
                      activeOpacity={0.8}
                      style={[
                        styles.datePill,
                        {
                          backgroundColor: pillSurface,
                          borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
                          borderColor: dividerColor,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        },
                      ]}
                    >
                      {loadingOlder ? (
                        <ActivityIndicator size="small" color={isDark ? '#FFFFFF' : '#18181B'} />
                      ) : null}
                      <Text
                        style={[
                          styles.datePillText,
                          { color: colors.text, fontFamily },
                        ]}
                      >
                        {loadingOlder ? 'Loading earlier messages...' : 'Load earlier messages'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                {canMessage ? (
                  <View style={styles.privacyBannerWrap}>
                    <TouchableOpacity
                      activeOpacity={0.82}
                      onPress={() =>
                        setE2eeModalMode(
                          e2eeState.status === 'needs_pin_unlock' ? 'unlock_backup' : 'manage'
                        )
                      }
                      style={[
                        styles.privacyBanner,
                        {
                          backgroundColor: isDark ? colors.surface : '#FFF3CD',
                          borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
                          borderColor: dividerColor,
                        },
                      ]}
                    >
                      <Lock size={12} color={isDark ? '#FBBF24' : '#856404'} />
                      <Text
                        style={[
                          styles.privacyBannerText,
                          { color: isDark ? '#FDE68A' : '#856404', fontFamily },
                        ]}
                      >
                        {e2eeState.status === 'needs_pin_unlock'
                          ? 'End-to-end encrypted chat is locked. Tap here to enter Backup PIN.'
                          : 'Messages in this Rhema Matrimony mutual match chat are end-to-end encrypted.'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : timeline.length > 0 ? (
                  <View style={styles.privacyBannerWrap}>
                    <View
                      style={[
                        styles.privacyBanner,
                        {
                          backgroundColor: isDark ? colors.surface : '#FFF3CD',
                          borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
                          borderColor: dividerColor,
                        },
                      ]}
                    >
                      <Lock size={12} color={isDark ? '#FBBF24' : '#856404'} />
                      <Text
                        style={[
                          styles.privacyBannerText,
                          { color: isDark ? '#FDE68A' : '#856404', fontFamily },
                        ]}
                      >
                        Read-only chat history · Pay now to continue this conversation.
                      </Text>
                    </View>
                  </View>
                ) : null}
              </>
            }
            ListEmptyComponent={
              !canMessage || !isMutualMatch ? (
                <View style={styles.lockedEmptyBox}>
                  <Image
                    source={
                      isPeerMaleGender(
                        peer?.gender,
                        matrimonyApi.getCachedRegistration()?.profile?.gender ||
                          matrimonyApi.getCachedStatus()?.profile?.gender ||
                          matrimonyApi.getCachedMatches()?.viewerGender
                      )
                        ? CHAT_EMPTY_MEN_IMG
                        : CHAT_EMPTY_WOMEN_IMG
                    }
                    style={styles.lockedEmptyIllustrationImg}
                    resizeMode="contain"
                  />
                  <Text
                    style={[
                      styles.lockedEmptySub,
                      { color: colors.textSecondary, fontFamily, fontSize: scaleFont(14.5) },
                    ]}
                  >
                    {!canMessage
                      ? 'There is no chat between you two'
                      : `Mutual interest pending with ${peer?.displayName || 'this member'}`}
                  </Text>
                  <Text
                    style={[
                      styles.lockedEmptyTitle,
                      { color: colors.text, fontFamily, fontSize: scaleFont(16.5) },
                    ]}
                  >
                    {!canMessage
                      ? `Initiate conversation to know more\nabout ${peerPronoun}`
                      : 'Personalised messaging opens once\nyour interest is accepted'}
                  </Text>
                </View>
              ) : (
                <View style={styles.emptyChatBox}>
                  <Text style={[styles.emptyChatTitle, { color: colors.text, fontFamily }]}>
                    Start a respectful conversation 🙏
                  </Text>
                  <Text style={[styles.emptyChatSub, { color: colors.textSecondary, fontFamily }]}>
                    Tap a greeting below or type your own message.
                  </Text>
                  <View style={styles.starterChipsWrap}>
                    {[
                      'Praise the Lord! 🙏',
                      'Hi! Happy to connect with you 😊',
                      'Would love to know more about your family & faith.',
                    ].map((phrase) => (
                      <TouchableOpacity
                        key={phrase}
                        style={[
                          styles.starterChip,
                          {
                            backgroundColor: pillSurface,
                            borderWidth: StyleSheet.hairlineWidth,
                            borderColor: dividerColor,
                          },
                        ]}
                        onPress={() => handleSendText(phrase)}
                      >
                        <Text style={[styles.starterChipText, { color: colors.text, fontFamily }]}>
                          {phrase}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )
            }
          />
        )}
        </Animated.View>

        {/* GPU-Translated Composer Dock (prevents layout flicker/blinking on Android IME transition) */}
        <Animated.View
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (h > 0 && Math.abs(h - composerHeight) > 1) {
              setComposerHeight(h);
            }
          }}
          style={[
            Platform.OS === 'android' ? styles.composerDockAndroid : undefined,
            { backgroundColor: canvasBg },
            Platform.OS === 'android' && androidComposerStyle,
          ]}
        >
        {/* Quoted Reply Preview Bar */}
        {replyTo && (
          <View
            style={[
              styles.replyPreviewBar,
              {
                backgroundColor: headerSurface,
                borderTopColor: dividerColor,
              },
            ]}
          >
            <View
              style={[
                styles.replyBarAccent,
                {
                  backgroundColor:
                    replyTo.senderUid === myUid
                      ? isDark
                        ? '#FFFFFF'
                        : '#18181B'
                      : '#8B5CF6',
                },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.replyQuoteName,
                  {
                    color: replyTo.senderUid === myUid ? colors.text : '#8B5CF6',
                    fontFamily,
                  },
                ]}
              >
                {replyTo.senderUid === myUid ? 'You' : peer?.displayName || 'Match'}
              </Text>
              <Text
                style={[styles.replyQuoteText, { color: colors.textSecondary, fontFamily }]}
                numberOfLines={1}
              >
                {replyTo.text || '📷 Photo'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setReplyTo(null)} style={{ padding: 4 }}>
              <X size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        )}

        {/* Sticky Input Composer (or Paid Member Paywall Card once a free/expired member tries to message) */}
        {!canMessage && roomReady && showPaywallCard ? (
          <View
            style={[
              styles.paywallCard,
              {
                backgroundColor: headerSurface,
                borderTopColor: dividerColor,
                paddingBottom: Math.max(insets.bottom + 12, 18),
              },
            ]}
          >
            <Text
              style={[
                styles.paywallHeading,
                { color: colors.text, fontFamily, fontSize: scaleFont(16) },
              ]}
            >
              Become a paid member to communicate further
            </Text>

            <View style={styles.paywallProfileRow}>
              <View
                style={[
                  styles.paywallAvatarRing,
                  { borderColor: isDark ? '#22C55E' : '#16A34A' },
                ]}
              >
                {peer?.signedProfilePhoto ? (
                  <Image
                    source={{ uri: peer.signedProfilePhoto }}
                    style={styles.paywallAvatarImg}
                    resizeMode="cover"
                  />
                ) : (
                  <View
                    style={[
                      styles.paywallAvatarPlaceholder,
                      { backgroundColor: isDark ? '#27272A' : '#E5E7EB' },
                    ]}
                  >
                    <User size={24} color={isDark ? '#A1A1AA' : '#6B7280'} />
                  </View>
                )}
              </View>

              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.paywallPeerName,
                    { color: colors.text, fontFamily, fontSize: scaleFont(15.5) },
                  ]}
                  numberOfLines={1}
                >
                  {peer?.displayName || 'Rhema Match'}
                </Text>
                {peerSummaryLine ? (
                  <Text
                    style={[
                      styles.paywallPeerMeta,
                      { color: colors.textSecondary, fontFamily, fontSize: scaleFont(12.5) },
                    ]}
                    numberOfLines={2}
                  >
                    {peerSummaryLine}
                  </Text>
                ) : peer?.profileCode ? (
                  <Text
                    style={[
                      styles.paywallPeerMeta,
                      { color: colors.textSecondary, fontFamily, fontSize: scaleFont(12.5) },
                    ]}
                    numberOfLines={1}
                  >
                    {peer.profileCode}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={[styles.paywallDivider, { backgroundColor: dividerColor }]} />

            <TouchableOpacity
              onPress={() => navigation.navigate('MatrimonyUpgrade')}
              activeOpacity={0.88}
              style={styles.payNowBtn}
            >
              <Text style={[styles.payNowBtnText, { fontFamily, fontSize: scaleFont(14) }]}>
                Pay Now
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
        <View
          style={[
            styles.composerRow,
            !canMessage && {
              backgroundColor: headerSurface,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: dividerColor,
              paddingTop: 10,
            },
            {
              paddingBottom:
                Platform.OS === 'ios'
                  ? iosKbVisible
                    ? 8
                    : closedBottomPadding
                  : closedBottomPadding,
            },
          ]}
        >
          <View
            style={[
              canMessage ? styles.inputPill : styles.lockedInputBox,
              {
                backgroundColor: inputSurface,
                borderColor: dividerColor,
                borderWidth: 1,
              },
            ]}
          >
            <TextInput
              value={inputText}
              onChangeText={handleTextChange}
              placeholder="Message"
              placeholderTextColor={colors.textSecondary}
              multiline={canMessage}
              maxLength={1500}
              style={[styles.textInput, { color: colors.text, fontFamily }]}
            />
            {canMessage ? (
              <TouchableOpacity
                onPress={handlePickAndSendImage}
                disabled={uploadingImage}
                style={styles.attachBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {uploadingImage ? (
                  <ActivityIndicator size="small" color={isDark ? '#FFFFFF' : '#18181B'} />
                ) : (
                  <Camera size={20} color={colors.textSecondary} />
                )}
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={[
              styles.sendCircleBtn,
              {
                backgroundColor: !canMessage
                  ? CORAL_RED
                  : inputText.trim().length > 0
                  ? isDark
                    ? '#FFFFFF'
                    : '#18181B'
                  : isDark
                  ? '#27272A'
                  : '#E4E4E7',
              },
            ]}
            disabled={canMessage ? !inputText.trim() || !roomReady : !roomReady}
            activeOpacity={0.85}
            onPress={() => handleSendText()}
          >
            <Send
              size={19}
              color={
                !canMessage
                  ? '#FFFFFF'
                  : inputText.trim().length > 0
                  ? isDark
                    ? '#000000'
                    : '#FFFFFF'
                  : isDark
                  ? '#71717A'
                  : '#A1A1AA'
              }
            />
          </TouchableOpacity>
        </View>
        )}
        </Animated.View>
        </KeyboardAvoidingView>
      </View>

      {/* Message Long-Press Action Modal */}
      <Modal
        visible={selectedMsg !== null}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setSelectedMsg(null)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setSelectedMsg(null)}
          />
          {selectedMsg ? (
            <View
              style={[
                styles.msgSheetCard,
                {
                  backgroundColor: headerSurface,
                  paddingBottom: Math.max(insets.bottom + 14, 22),
                },
              ]}
            >
              {!selectedMsg.deletedForEveryone && (
                <TouchableOpacity
                  style={styles.msgSheetBtn}
                  onPress={() => {
                    setReplyTo({
                      id: selectedMsg.id,
                      senderUid: selectedMsg.senderUid,
                      text: selectedMsg.text || (selectedMsg.type === 'image' ? '📷 Photo' : ''),
                    });
                    setSelectedMsg(null);
                  }}
                >
                  <Reply size={19} color={colors.text} />
                  <Text style={[styles.msgSheetBtnText, { color: colors.text, fontFamily }]}>
                    Reply
                  </Text>
                </TouchableOpacity>
              )}

              {Boolean(selectedMsg.text) && !selectedMsg.deletedForEveryone && (
                <TouchableOpacity
                  style={styles.msgSheetBtn}
                  onPress={async () => {
                    await Clipboard.setStringAsync(selectedMsg.text);
                    setSelectedMsg(null);
                  }}
                >
                  <Copy size={19} color={colors.text} />
                  <Text style={[styles.msgSheetBtnText, { color: colors.text, fontFamily }]}>
                    Copy Text
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.msgSheetBtn}
                onPress={() => {
                  const msg = selectedMsg;
                  setSelectedMsg(null);
                  matrimonyChatService.deleteMessageForMe(roomId, msg.id, myUid).catch(() => {});
                }}
              >
                <Trash2 size={19} color={colors.textSecondary} />
                <Text style={[styles.msgSheetBtnText, { color: colors.text, fontFamily }]}>
                  Delete for me
                </Text>
              </TouchableOpacity>

              {selectedMsg.senderUid === myUid && !selectedMsg.deletedForEveryone && (
                <TouchableOpacity
                  style={styles.msgSheetBtn}
                  onPress={() => {
                    const msg = selectedMsg;
                    setSelectedMsg(null);
                    const isLatest = messages[messages.length - 1]?.id === msg.id;
                    matrimonyChatService
                      .deleteMessageForEveryone(roomId, myUid, targetUid, msg.id, isLatest)
                      .catch(() => {});
                  }}
                >
                  <Trash2 size={19} color="#DC2626" />
                  <Text style={[styles.msgSheetBtnText, { color: '#DC2626', fontFamily }]}>
                    Delete for everyone
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Header Overflow Menu */}
      <Modal
        visible={headerMenuOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setHeaderMenuOpen(false)}
      >
        <TouchableOpacity
          style={styles.headerMenuBackdrop}
          activeOpacity={1}
          onPress={() => setHeaderMenuOpen(false)}
        >
          <View
            style={[
              styles.headerMenuCard,
              {
                top: insets.top + 54,
                backgroundColor: headerSurface,
                borderColor: dividerColor,
              },
            ]}
          >
            <TouchableOpacity
              style={[styles.headerMenuItem, { borderBottomColor: dividerColor }]}
              activeOpacity={0.75}
              onPress={handleOpenPeerProfile}
            >
              <User size={18} color={colors.textSecondary} />
              <Text style={[styles.headerMenuItemText, { color: colors.text, fontFamily }]}>
                View Profile
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.headerMenuItem, { borderBottomColor: dividerColor }]}
              activeOpacity={0.75}
              onPress={() => {
                setHeaderMenuOpen(false);
                setTimeout(
                  () =>
                    setE2eeModalMode(
                      e2eeState.status === 'needs_pin_unlock' ? 'unlock_backup' : 'manage'
                    ),
                  120
                );
              }}
            >
              <Lock size={18} color={colors.textSecondary} />
              <Text style={[styles.headerMenuItemText, { color: colors.text, fontFamily }]}>
                Chat Encryption &amp; PIN
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.headerMenuItem, { borderBottomColor: dividerColor }]}
              activeOpacity={0.75}
              onPress={() => {
                setHeaderMenuOpen(false);
                setTimeout(() => handleBlockPeer(), 140);
              }}
            >
              <Ban size={18} color={colors.textSecondary} />
              <Text style={[styles.headerMenuItemText, { color: colors.text, fontFamily }]}>
                Block
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.headerMenuItem, { borderBottomColor: dividerColor }]}
              activeOpacity={0.75}
              onPress={() => {
                setHeaderMenuOpen(false);
                setTimeout(() => setReportModalOpen(true), 120);
              }}
            >
              <Flag size={18} color={colors.textSecondary} />
              <Text style={[styles.headerMenuItemText, { color: colors.text, fontFamily }]}>
                Report Profile
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.headerMenuItem, { borderBottomColor: dividerColor }]}
              activeOpacity={0.75}
              onPress={() => {
                setHeaderMenuOpen(false);
                Alert.alert('Clear Chat', 'Clear messages in this chat for your device?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear',
                    style: 'destructive',
                    onPress: () => {
                      matrimonyChatService
                        .clearChatForMe(
                          roomId,
                          myUid,
                          messages.map((m) => m.id)
                        )
                        .catch(() => {});
                    },
                  },
                ]);
              }}
            >
              <Trash2 size={18} color={colors.textSecondary} />
              <Text style={[styles.headerMenuItemText, { color: colors.text, fontFamily }]}>
                Clear Chat
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.headerMenuItem, { borderBottomWidth: 0 }]}
              activeOpacity={0.75}
              onPress={() => {
                setHeaderMenuOpen(false);
                Alert.alert(
                  'Delete Chat',
                  `Delete this chat with ${peer?.displayName || 'this member'}? Messages will be cleared on your device and hidden from Messages. You can still find them again via search or your matches.`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: async () => {
                        try {
                          await matrimonyChatService.deleteChatForMe(
                            roomId,
                            myUid,
                            targetUid,
                            messages.map((m) => m.id)
                          );
                          navigation.goBack();
                        } catch {
                          Alert.alert('Error', 'Unable to delete chat right now.');
                        }
                      },
                    },
                  ]
                );
              }}
            >
              <XCircle size={18} color={colors.textSecondary} />
              <Text style={[styles.headerMenuItemText, { color: colors.text, fontFamily }]}>
                Delete Chat
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Fullscreen Image Preview */}
      <Modal
        visible={previewImageUrl !== null}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <View style={styles.imgLightbox}>
          <TouchableOpacity
            onPress={() => setPreviewImageUrl(null)}
            style={[styles.imgCloseBtn, { top: Math.max(insets.top + 12, 24) }]}
          >
            <X size={24} color="#FFFFFF" />
          </TouchableOpacity>
          {previewImageUrl ? (
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.imgFull}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>

      {peer ? (
        <MatrimonyReportModal
          visible={reportModalOpen}
          targetUid={peer.uid}
          targetName={peer.displayName}
          targetCode={peer.profileCode}
          source="chat"
          onClose={() => setReportModalOpen(false)}
          onReported={(hidden) => {
            if (hidden) {
              navigation.goBack();
            }
          }}
        />
      ) : null}

      <ChatEncryptionModal
        visible={Boolean(e2eeModalMode)}
        uid={myUid}
        mode={e2eeModalMode || 'manage'}
        isDark={isDark}
        accentColor={WHATSAPP_GREEN}
        onClose={() => setE2eeModalMode(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  backBtn: { padding: 4 },
  peerHeaderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatarBox: {
    width: 40,
    height: 40,
    position: 'relative',
  },
  headerAvatarImg: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  headerAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerOnlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
  },
  headerName: {
    fontSize: 16,
    fontWeight: '800',
  },
  headerStatus: {
    fontSize: 12,
    marginTop: 1,
  },
  headerVerifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  headerVerifiedText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563EB',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    padding: 6,
  },
  canvas: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexGrow: 1,
  },
  privacyBannerWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    maxWidth: '92%',
  },
  privacyBannerText: {
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
  datePillWrap: {
    alignItems: 'center',
    marginVertical: 8,
  },
  datePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
  },
  datePillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bubbleRow: {
    marginVertical: 3,
    flexDirection: 'row',
  },
  bubbleRowRight: {
    justifyContent: 'flex-end',
  },
  bubbleRowLeft: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    minWidth: 82,
    paddingHorizontal: 11,
    paddingTop: 7,
    paddingBottom: 6,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  bubbleMine: {
    borderTopRightRadius: 4,
  },
  bubblePeer: {
    borderTopLeftRadius: 4,
  },
  replyQuoteBox: {
    borderLeftWidth: 3.5,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 5,
  },
  replyQuoteName: {
    fontSize: 12,
    fontWeight: '800',
  },
  replyQuoteText: {
    fontSize: 12.5,
    marginTop: 1,
  },
  bubbleImageWrap: {
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 4,
  },
  bubbleImage: {
    width: 220,
    height: 220,
    borderRadius: 10,
  },
  msgText: {
    lineHeight: 21,
  },
  deletedText: {
    fontSize: 13.5,
    fontStyle: 'italic',
  },
  msgMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 2,
  },
  msgTime: {
    fontSize: 10.5,
  },
  emptyChatBox: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 16,
    gap: 8,
  },
  emptyChatTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptyChatSub: {
    fontSize: 13,
    textAlign: 'center',
  },
  starterChipsWrap: {
    marginTop: 10,
    gap: 8,
    alignItems: 'center',
  },
  starterChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  starterChipText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  lockedEmptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 28,
    gap: 10,
  },
  lockedEmptyIllustrationImg: {
    width: 196,
    height: 196,
    marginBottom: 6,
  },
  lockedEmptySub: {
    fontWeight: '500',
    textAlign: 'center',
  },
  lockedEmptyTitle: {
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 24,
  },
  paywallCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 6,
  },
  paywallHeading: {
    fontWeight: '800',
    lineHeight: 22,
    marginBottom: 14,
  },
  paywallProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  paywallAvatarRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paywallAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 29,
  },
  paywallAvatarPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paywallPeerName: {
    fontWeight: '800',
    marginBottom: 3,
  },
  paywallPeerMeta: {
    fontWeight: '500',
    lineHeight: 18,
  },
  paywallDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 14,
  },
  payNowBtn: {
    backgroundColor: CORAL_RED,
    borderRadius: 22,
    paddingVertical: 10,
    paddingHorizontal: 24,
    alignSelf: 'flex-start',
    minWidth: 148,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: CORAL_RED,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  payNowBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  lockedInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 46,
  },
  replyPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  replyBarAccent: {
    width: 4,
    height: '100%',
    minHeight: 32,
    borderRadius: 2,
  },
  composerDockAndroid: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 5,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingTop: 8,
    gap: 8,
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 46,
    maxHeight: 120,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  textInput: {
    flex: 1,
    fontSize: 15.5,
    lineHeight: 20,
    paddingTop: 2,
    paddingBottom: 2,
    textAlignVertical: 'center',
    maxHeight: 96,
  },
  attachBtn: {
    paddingLeft: 10,
    paddingVertical: 2,
  },
  sendCircleBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  errorText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: WHATSAPP_GREEN,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  headerMenuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  headerMenuCard: {
    position: 'absolute',
    right: 12,
    width: 228,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 10,
  },
  headerMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerMenuItemText: {
    fontSize: 15,
    fontWeight: '600',
  },
  msgSheetCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 4,
  },
  msgSheetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
  },
  msgSheetBtnText: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  imgLightbox: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imgCloseBtn: {
    position: 'absolute',
    right: 18,
    zIndex: 10,
    padding: 8,
  },
  imgFull: {
    width: '100%',
    height: '85%',
  },
});
