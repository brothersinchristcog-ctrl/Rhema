import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Reanimated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Clipboard from 'expo-clipboard';
import * as Contacts from 'expo-contacts';
import { Audio, ResizeMode, Video } from 'expo-av';
import {
  ArrowLeft,
  BellOff,
  Check,
  CheckSquare,
  CornerUpRight,
  Download,
  Flag,
  Info,
  Lock,
  MoreVertical,
  Phone,
  Search,
  ShieldBan,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../../context/AuthContext';
import { useChurch } from '../../../context/ChurchContext';
import { RHEMA_CHURCH_ID } from '../../../constants/ChurchConfig';
import { e2eeService, E2EEStateSnapshot } from '../../../services/e2eeService';
import { roomKeyManager } from '../../../services/roomKeyManager';
import { getChatRtdb } from '../services/rtdbClient';
import ChatEncryptionModal, { ChatEncryptionModalMode } from '../../../components/ChatEncryptionModal';
import InAppDocumentViewerModal, {
  InAppDocumentViewerDoc,
} from '../../../components/InAppDocumentViewerModal';
import UnreadMessagesDivider from '../../../components/UnreadMessagesDivider';
import { resolveRtdbUnreadAnchor } from '../../../utils/chatUnreadHelper';
import { useVideoOrientationController } from '../../../utils/videoOrientation';
import { useChatTheme } from '../constants/useChatTheme';
import {
  makeRoomDetailsCacheKey,
  makeRoomMessagesCacheKey,
  rhemaChatService,
} from '../services/rhemaChatService';
import { rhemaDirectoryService } from '../services/rhemaDirectoryService';
import {
  getInstantMemory,
  readInstantCache,
  removeInstantCache,
  writeInstantCache,
} from '../../../utils/instantCache';
import { rhemaChatMediaService, PickedLocalAsset } from '../services/rhemaChatMediaService';
import {
  ChatBlockRecord,
  ChatMediaAttachment,
  ChatMessage,
  ChatMessageReply,
  ChatPresenceState,
  ChatRoomDetails,
  ChatTypingUser,
} from '../types/chat';
import AvatarWithStatus from '../components/AvatarWithStatus';
import MessageBubble, { formatTime12h } from '../components/MessageBubble';
import ChatComposerPill from '../components/ChatComposerPill';
import ChatWallpaperPattern from '../components/ChatWallpaperPattern';
import AttachmentSheet from '../components/AttachmentSheet';
import ReactionBarPopup from '../components/ReactionBarPopup';
import TypingIndicatorBubble from '../components/TypingIndicatorBubble';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

function formatLastSeenSubtitle(presence: ChatPresenceState | null): string {
  if (!presence) return 'Rhema Member';
  if (presence.online) return 'Online';
  if (!presence.lastSeen) return 'Offline';
  const d = new Date(presence.lastSeen);
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) return `last seen today at ${formatTime12h(presence.lastSeen)}`;
  return `last seen ${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`;
}

export default function RhemaChatRoomScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { user, member } = useAuth();
  const { activeChurch } = useChurch();
  const { palette, fontFamily, scaleFont } = useChatTheme();

  const churchId = activeChurch?.id || RHEMA_CHURCH_ID;
  const myUid = user?.uid || '';
  const myName =
    member?.name ||
    `${member?.firstName || ''} ${member?.lastName || ''}`.trim() ||
    user?.displayName ||
    'Rhema Member';
  const myPhoto = (member as any)?.profilePhoto || (member as any)?.photoUrl || null;

  const roomId: string = route?.params?.roomId || '';
  const initialRoomType: 'direct' | 'group' =
    route?.params?.roomType === 'group' ? 'group' : 'direct';
  const initialTitle: string = route?.params?.title || 'Chat';
  const initialAvatar: string | null = route?.params?.avatarUrl || null;
  const peerUid: string | undefined = route?.params?.peerUid;
  const [peerPhone, setPeerPhone] = useState<string>(route?.params?.peerPhone || '');

  useEffect(() => {
    if (route?.params?.openSearch) {
      setInChatSearchOpen(true);
      navigation.setParams({ openSearch: undefined });
    }
  }, [route?.params?.openSearch, navigation]);

  const roomMsgsCacheKey = useMemo(
    () => makeRoomMessagesCacheKey(churchId, myUid, roomId),
    [churchId, myUid, roomId]
  );
  const roomDetailsCacheKey = useMemo(
    () => makeRoomDetailsCacheKey(churchId, myUid, roomId),
    [churchId, myUid, roomId]
  );

  const [roomDetails, setRoomDetails] = useState<ChatRoomDetails | null>(
    () => getInstantMemory<ChatRoomDetails>(roomDetailsCacheKey) || null
  );
  const [messages, setMessages] = useState<ChatMessage[]>(
    () => getInstantMemory<ChatMessage[]>(roomMsgsCacheKey) || []
  );
  const hasLiveMessagesRef = useRef(false);
  const hasLiveDetailsRef = useRef(false);
  const [pendingMessages, setPendingMessages] = useState<ChatMessage[]>([]);
  const cancelledPendingIdsRef = useRef<Set<string>>(new Set());
  const [msgLimit, setMsgLimit] = useState(80);
  const [presence, setPresence] = useState<ChatPresenceState | null>(null);
  const [typingUsers, setTypingUsers] = useState<ChatTypingUser[]>([]);
  const [blockedMap, setBlockedMap] = useState<Record<string, ChatBlockRecord>>({});
  const [blockedByPeer, setBlockedByPeer] = useState(false);

  const [inputText, setInputText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessageReply | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);
  const [attachmentSheetOpen, setAttachmentSheetOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);

  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Recording state
  const recordingRef = useRef<Audio.Recording | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceLevels, setVoiceLevels] = useState<number[]>(() => Array(64).fill(0));
  const [recordedVoice, setRecordedVoice] = useState<{ uri: string; durationMs: number } | null>(null);
  const [kbVisible, setKbVisible] = useState(false);

  // Media preview modals
  const [previewPhotoIndex, setPreviewPhotoIndex] = useState<number | null>(null);
  const [previewHeaderVisible, setPreviewHeaderVisible] = useState(true);
  const [saveToastVisible, setSaveToastVisible] = useState(false);
  const saveToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [videoModal, setVideoModal] = useState<ChatMediaAttachment | null>(null);
  const {
    windowWidth: chatWinWidth,
    windowHeight: chatWinHeight,
    isLandscape: isChatVideoLandscape,
    handleNativeFullscreenUpdate: handleChatVideoFullscreenUpdate,
    toggleOrientation: toggleChatVideoOrientation,
  } = useVideoOrientationController(
    Boolean(videoModal),
    `modal:ChatVideo:${roomId || 'room'}`,
    { theaterInLandscape: true }
  );
  const [docModal, setDocModal] = useState<InAppDocumentViewerDoc | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reactionSheetMsg, setReactionSheetMsg] = useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState('Inappropriate content');
  const [reportDetails, setReportDetails] = useState('');
  const [e2eeState, setE2eeState] = useState<E2EEStateSnapshot>(() => e2eeService.getState());
  const [e2eeModalMode, setE2eeModalMode] = useState<ChatEncryptionModalMode | null>(null);
  const [floatingDateLabel, setFloatingDateLabel] = useState<string | null>(null);
  const isUserScrollingRef = useRef(false);
  const hideFloatingDateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setE2eeState(e2eeService.getState());
    const unsub = e2eeService.subscribeState(setE2eeState);
    return () => unsub();
  }, []);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentAtRef = useRef<number>(0);
  const isTypingActiveRef = useRef<boolean>(false);
  const syncedStaleInboxRef = useRef<boolean>(false);
  const didInitialReadRef = useRef<boolean>(false);

  const [unreadDividerMsgId, setUnreadDividerMsgId] = useState<string | null>(null);
  const unreadDividerMsgIdRef = useRef<string | null>(null);
  const userInteractedRef = useRef<boolean>(false);
  const isNearBottomRef = useRef<boolean>(true);
  const didInitialScrollRef = useRef<boolean>(false);
  const hasScrolledToUnreadRef = useRef<boolean>(false);
  const lastScrolledUnreadIdRef = useRef<string | null>(null);
  const pendingScrollToEndRef = useRef<boolean>(false);
  const prevMsgCountRef = useRef<number>(0);
  const pendingUnreadMarkIdsRef = useRef<string[]>([]);

  const roomType = roomDetails?.meta?.type || initialRoomType;
  const isGroup = roomType === 'group';
  const roomTitle = isGroup
    ? roomDetails?.meta?.name || initialTitle
    : initialTitle;
  const roomAvatar = isGroup
    ? roomDetails?.meta?.avatarUrl ?? initialAvatar
    : initialAvatar;
  const participantUids = useMemo(() => {
    const keys = Object.keys(roomDetails?.participants || {}).filter(
      (u) => roomDetails?.participants?.[u]
    );
    if (keys.length === 0 && !isGroup && peerUid) {
      return [myUid, peerUid];
    }
    return keys;
  }, [roomDetails?.participants, isGroup, peerUid, myUid]);

  const amGroupAdmin = Boolean(roomDetails?.admins?.[myUid]);
  const onlyAdminsCanSend = Boolean(isGroup && roomDetails?.meta?.onlyAdminsCanSend);
  const iBlockedPeer = Boolean(!isGroup && peerUid && blockedMap[peerUid]);

  useEffect(() => {
    if (!myUid || !roomId) return;
    let active = true;
    hasLiveDetailsRef.current = false;

    const memDetails = getInstantMemory<ChatRoomDetails>(roomDetailsCacheKey);
    if (memDetails) {
      setRoomDetails(memDetails);
    } else {
      readInstantCache<ChatRoomDetails>(roomDetailsCacheKey).then((cached) => {
        if (active && !hasLiveDetailsRef.current && cached?.data) {
          setRoomDetails(cached.data);
        }
      });
    }

    rhemaChatService.startPresenceTracking(churchId, myUid, roomId);
    rhemaChatService.setActiveRoom(churchId, myUid, roomId);

    const unsubDetails = rhemaChatService.subscribeRoomDetails(churchId, roomId, (details) => {
      hasLiveDetailsRef.current = true;
      setRoomDetails(details);
      if (details) {
        writeInstantCache(roomDetailsCacheKey, details).catch(() => {});
      }
    });
    const unsubTyping = rhemaChatService.subscribeTyping(churchId, roomId, myUid, setTypingUsers);
    const unsubBlocks = rhemaDirectoryService.subscribeBlockedUsers(
      churchId,
      myUid,
      setBlockedMap
    );

    let unsubPeerPresence: (() => void) | undefined;
    if (!isGroup && peerUid) {
      unsubPeerPresence = rhemaChatService.subscribePresence(churchId, peerUid, setPresence);
      rhemaDirectoryService.isBlockedByPeer(churchId, myUid, peerUid).then(setBlockedByPeer);
      if (!peerPhone) {
        rhemaDirectoryService.getMemberByUid(churchId, peerUid).then((m) => {
          if (m?.phone) setPeerPhone(m.phone);
        });
      }
    }

    return () => {
      active = false;
      unsubDetails();
      unsubTyping();
      unsubBlocks();
      if (unsubPeerPresence) unsubPeerPresence();
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      isTypingActiveRef.current = false;
      rhemaChatService.setTyping(churchId, roomId, myUid, myName, false);
      rhemaChatService.setActiveRoom(churchId, myUid, null);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, [churchId, roomId, myUid, myName, isGroup, peerUid]);

  // Reset unread/scroll/room state when opening a different room or switching user.
  useEffect(() => {
    setRoomDetails(getInstantMemory<ChatRoomDetails>(roomDetailsCacheKey) || null);
    setMessages(getInstantMemory<ChatMessage[]>(roomMsgsCacheKey) || []);
    setPendingMessages([]);
    setMsgLimit(80);
    setPresence(null);
    setTypingUsers([]);
    setPeerPhone(route?.params?.peerPhone || '');
    unreadDividerMsgIdRef.current = null;
    setUnreadDividerMsgId(null);
    userInteractedRef.current = false;
    isNearBottomRef.current = true;
    didInitialScrollRef.current = false;
    hasScrolledToUnreadRef.current = false;
    lastScrolledUnreadIdRef.current = null;
    pendingScrollToEndRef.current = false;
    prevMsgCountRef.current = 0;
    pendingUnreadMarkIdsRef.current = [];
  }, [churchId, roomId, myUid, roomDetailsCacheKey, roomMsgsCacheKey]);

  useEffect(() => {
    if (!myUid || !roomId) return;
    let active = true;
    hasLiveMessagesRef.current = false;
    syncedStaleInboxRef.current = false;
    didInitialReadRef.current = false;

    const memMsgs = getInstantMemory<ChatMessage[]>(roomMsgsCacheKey);
    if (memMsgs) {
      setMessages(memMsgs);
    } else {
      readInstantCache<ChatMessage[]>(roomMsgsCacheKey).then((cached) => {
        if (active && !hasLiveMessagesRef.current && cached?.data) {
          setMessages(cached.data);
        }
      });
    }

    const unsubMsgs = rhemaChatService.subscribeRoomMessages(
      churchId,
      roomId,
      myUid,
      msgLimit,
      (list) => {
        hasLiveMessagesRef.current = true;
        const persistedIds = new Set(list.map((m) => m.id));
        const nextAnchorId = resolveRtdbUnreadAnchor({
          currentAnchorId: unreadDividerMsgIdRef.current,
          messages: list,
          myUid,
          userInteracted: userInteractedRef.current,
          isNearBottom: isNearBottomRef.current,
        });
        if (nextAnchorId !== unreadDividerMsgIdRef.current) {
          unreadDividerMsgIdRef.current = nextAnchorId;
          setUnreadDividerMsgId(nextAnchorId);
          // Allow scrolling to newly captured unread anchor if user hasn't manually scrolled yet
          if (nextAnchorId && !userInteractedRef.current) {
            hasScrolledToUnreadRef.current = false;
          }
        }

        const prevCount = prevMsgCountRef.current;
        prevMsgCountRef.current = list.length;
        if (
          didInitialScrollRef.current &&
          list.length > prevCount &&
          isNearBottomRef.current &&
          !nextAnchorId
        ) {
          pendingScrollToEndRef.current = true;
        }

        setMessages(list);
        setPendingMessages((prev) =>
          prev.length > 0 ? prev.filter((p) => !persistedIds.has(p.id)) : prev
        );
        if (!syncedStaleInboxRef.current && list.length < msgLimit) {
          syncedStaleInboxRef.current = true;
          rhemaChatService.syncStaleInboxPreview(churchId, roomId, myUid, list).catch(() => {});
        }
        const unreadIncoming = list
          .filter((m) => m.senderUid !== myUid && m.type !== 'system' && !m.readBy?.[myUid])
          .map((m) => m.id);

        if (userInteractedRef.current && !isNearBottomRef.current && unreadIncoming.length > 0) {
          // User is scrolled up reading older messages: keep incoming IDs queued until they scroll down
          pendingUnreadMarkIdsRef.current = unreadIncoming;
        } else if (unreadIncoming.length > 0 || !didInitialReadRef.current) {
          didInitialReadRef.current = true;
          pendingUnreadMarkIdsRef.current = [];
          const inferredPeer =
            peerUid ||
            (!isGroup && roomId.startsWith('dm_')
              ? roomId
                  .slice(3)
                  .split('_')
                  .find((u) => u && u !== myUid)
              : undefined);
          rhemaChatService.markRoomRead(
            churchId,
            roomId,
            myUid,
            !isGroup,
            inferredPeer,
            unreadIncoming
          );
        }
      }
    );
    return () => {
      active = false;
      unsubMsgs();
    };
  }, [churchId, roomId, myUid, msgLimit, isGroup, peerUid, roomMsgsCacheKey]);

  const isSearchActive = inChatSearch.trim().length > 0;
  const isSearchActiveRef = useRef(false);
  isSearchActiveRef.current = isSearchActive;

  const scrollToBottom = (animated = true) => {
    if (isSearchActiveRef.current) return;
    listRef.current?.scrollToOffset({ offset: 0, animated });
  };

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setKbVisible(true);
      isNearBottomRef.current = true;
      setTimeout(() => scrollToBottom(true), 100);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKbVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!inChatSearch && typingUsers.length > 0 && isNearBottomRef.current) {
      setTimeout(() => scrollToBottom(true), 80);
    }
  }, [typingUsers.length, inChatSearch]);

  // Pre-warm room encryption key in background when room opens so first Send is instant
  useEffect(() => {
    if (!myUid || !roomId || e2eeState.status !== 'ready' || participantUids.length === 0) return;
    const db = getChatRtdb();
    roomKeyManager
      .getOrCreateRoomSendKey(
        { scope: 'church', rtdb: db, churchId, roomId },
        myUid,
        participantUids
      )
      .catch(() => {});
  }, [churchId, roomId, myUid, e2eeState.status, participantUids]);

  const combinedMessages = useMemo(() => {
    if (pendingMessages.length === 0) return messages;
    const liveIds = new Set(messages.map((m) => m.id));
    const extras = pendingMessages.filter((pm) => !liveIds.has(pm.id));
    return extras.length > 0 ? [...messages, ...extras] : messages;
  }, [messages, pendingMessages]);

  const displayedMessages = useMemo(() => {
    const q = inChatSearch.trim().toLowerCase();
    if (!q) return combinedMessages;
    return combinedMessages.filter((m) => m.text.toLowerCase().includes(q));
  }, [combinedMessages, inChatSearch]);

  const invertedMessages = useMemo(
    () => [...displayedMessages].reverse(),
    [displayedMessages]
  );
  const listData = isSearchActive ? displayedMessages : invertedMessages;

  const scrollToLatest = (animated = true) => {
    scrollToBottom(animated);
  };

  const scrollToMessageIndex = (index: number, animated = true) => {
    if (index < 0 || !listRef.current) return;
    try {
      listRef.current.scrollToIndex({
        index,
        animated,
        viewPosition: 0.5,
      });
    } catch {
      // Handled by onScrollToIndexFailed
    }
  };

  const clearTypingState = () => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingActiveRef.current) {
      isTypingActiveRef.current = false;
      rhemaChatService.setTyping(churchId, roomId, myUid, myName, false);
    }
  };

  const handleTextChange = (val: string) => {
    setInputText(val);
    if (!myUid || !roomId) return;
    if (val.trim().length > 0) {
      const now = Date.now();
      if (!isTypingActiveRef.current || now - lastTypingSentAtRef.current > 1200) {
        isTypingActiveRef.current = true;
        lastTypingSentAtRef.current = now;
        rhemaChatService.setTyping(churchId, roomId, myUid, myName, true);
      }
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        isTypingActiveRef.current = false;
        rhemaChatService.setTyping(churchId, roomId, myUid, myName, false);
      }, 2500);
    } else {
      clearTypingState();
    }
  };

  const guardCanSend = (): boolean => {
    if (iBlockedPeer) {
      Alert.alert('Blocked Contact', 'Unblock this member to send messages.');
      return false;
    }
    if (blockedByPeer) {
      Alert.alert('Unavailable', 'You cannot message this member right now.');
      return false;
    }
    if (onlyAdminsCanSend && !amGroupAdmin) {
      Alert.alert('Admins Only', 'Only Group Admins can send messages in this group.');
      return false;
    }
    return true;
  };

  const handleSendText = async () => {
    const clean = inputText.trim();
    if (!clean || !guardCanSend()) return;
    const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nowMs = Date.now();
    const currentReply = replyTo;

    setInputText('');
    setReplyTo(null);
    clearTypingState();
    unreadDividerMsgIdRef.current = null;
    setUnreadDividerMsgId(null);
    isNearBottomRef.current = true;
    pendingScrollToEndRef.current = true;

    const optimisticMsg: ChatMessage = {
      id: msgId,
      senderUid: myUid,
      senderName: myName,
      senderAvatar: myPhoto,
      type: 'text',
      text: clean,
      encrypted: true,
      replyTo: currentReply || undefined,
      reactions: {},
      deliveredTo: {},
      readBy: { [myUid]: nowMs },
      createdAt: nowMs,
    };
    setPendingMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => scrollToBottom(true), 40);

    try {
      await rhemaChatService.sendMessage({
        churchId,
        roomId,
        roomType,
        roomTitle,
        roomAvatar,
        category: roomDetails?.meta?.category || (isGroup ? 'group' : 'direct'),
        participantUids,
        senderUid: myUid,
        senderName: myName,
        senderAvatar: myPhoto,
        peerOnline: !isGroup && Boolean(presence?.online),
        type: 'text',
        text: clean,
        replyTo: currentReply,
        msgId,
      });
    } catch (err: any) {
      setPendingMessages((prev) => prev.filter((p) => p.id !== msgId));
      setInputText(clean);
      setReplyTo(currentReply);
      if (err?.message === 'PIN_UNLOCK_REQUIRED') {
        setE2eeModalMode('unlock_backup');
        return;
      }
      Alert.alert('Send Failed', err?.message || 'Could not send message.');
    }
  };

  const sendMediaAssets = async (
    assets: PickedLocalAsset[],
    msgType: 'image' | 'image_group' | 'video' | 'audio' | 'document',
    caption = ''
  ) => {
    if (assets.length === 0 || !guardCanSend()) return;
    const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const currentReply = replyTo;
    setReplyTo(null);

    const localMedia: ChatMediaAttachment[] = assets.map((a) => ({
      url: a.uri,
      mimeType: a.mimeType,
      fileName: a.fileName,
      sizeBytes: a.sizeBytes,
      durationMs: a.durationMs,
      width: a.width,
      height: a.height,
    }));

    const optimisticMsg: ChatMessage = {
      id: msgId,
      senderUid: myUid,
      senderName: myName,
      senderAvatar: myPhoto,
      type: msgType,
      text: caption,
      media: localMedia,
      replyTo: currentReply || undefined,
      createdAt: Date.now(),
      deliveredTo: {},
      readBy: { [myUid]: Date.now() },
    };

    setPendingMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => scrollToBottom(true), 40);

    try {
      const uploaded = await Promise.all(
        assets.map((a) => rhemaChatMediaService.uploadAttachment(churchId, roomId, msgId, a))
      );
      if (cancelledPendingIdsRef.current.has(msgId)) {
        cancelledPendingIdsRef.current.delete(msgId);
        setPendingMessages((prev) => prev.filter((p) => p.id !== msgId));
        return;
      }
      await rhemaChatService.sendMessage({
        churchId,
        roomId,
        roomType,
        roomTitle,
        roomAvatar,
        category: roomDetails?.meta?.category || (isGroup ? 'group' : 'direct'),
        participantUids,
        senderUid: myUid,
        senderName: myName,
        senderAvatar: myPhoto,
        peerOnline: !isGroup && Boolean(presence?.online),
        type: msgType,
        text: caption,
        media: uploaded,
        replyTo: currentReply,
        msgId,
      });
      unreadDividerMsgIdRef.current = null;
      setUnreadDividerMsgId(null);
      isNearBottomRef.current = true;
      setTimeout(() => scrollToLatest(true), 100);
    } catch (err: any) {
      setPendingMessages((prev) => prev.filter((p) => p.id !== msgId));
      if (err?.message === 'PIN_UNLOCK_REQUIRED') {
        setE2eeModalMode('unlock_backup');
        return;
      }
      Alert.alert('Upload Failed', err?.message || 'Unable to upload attachment.');
    }
  };

  const handlePickPhotos = async () => {
    const assets = await rhemaChatMediaService.pickImages(true);
    if (assets.length === 0) return;
    await sendMediaAssets(assets, assets.length > 1 ? 'image_group' : 'image');
  };

  const handlePickVideo = async () => {
    const asset = await rhemaChatMediaService.pickVideo();
    if (!asset) return;
    await sendMediaAssets([asset], 'video');
  };

  const handleTakePhoto = async () => {
    const asset = await rhemaChatMediaService.capturePhotoOrVideo('photo');
    if (!asset) return;
    await sendMediaAssets([asset], 'image');
  };

  const handlePickDocument = async () => {
    const asset = await rhemaChatMediaService.pickDocument();
    if (!asset) return;
    await sendMediaAssets([asset], 'document');
  };

  const handlePickContact = async () => {
    if (!guardCanSend()) return;
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Allow contacts access to share a contact.');
        return;
      }
      const picked = await Contacts.presentContactPickerAsync();
      if (!picked) return;
      const contactName = picked.name || `${picked.firstName || ''} ${picked.lastName || ''}`.trim() || 'Shared Contact';
      const phone = picked.phoneNumbers?.[0]?.number || '';
      const email = picked.emails?.[0]?.email || '';
      const lines = [`Contact: ${contactName}`];
      if (phone) lines.push(`Phone: ${phone}`);
      if (email) lines.push(`Email: ${email}`);

      await rhemaChatService.sendMessage({
        churchId,
        roomId,
        roomType,
        roomTitle,
        roomAvatar,
        category: roomDetails?.meta?.category || (isGroup ? 'group' : 'direct'),
        participantUids,
        senderUid: myUid,
        senderName: myName,
        senderAvatar: myPhoto,
        peerOnline: !isGroup && Boolean(presence?.online),
        type: 'text',
        text: lines.join('\n'),
        replyTo,
      });
      setReplyTo(null);
      setTimeout(() => scrollToBottom(true), 80);
    } catch (err: any) {
      if (err?.message === 'PIN_UNLOCK_REQUIRED') {
        setE2eeModalMode('unlock_backup');
        return;
      }
      Alert.alert('Contact Error', err?.message || 'Unable to share contact.');
    }
  };

  const handleStartRecording = async () => {
    if (!guardCanSend() || isRecording) return;
    const rec = await rhemaChatMediaService.startVoiceRecording();
    if (!rec) return;
    recordingRef.current = rec;
    setRecordingSeconds(0);
    setVoiceLevels(Array(64).fill(0));
    setIsRecording(true);
    rec.setOnRecordingStatusUpdate((st) => {
      if (!st.isRecording) return;
      if (typeof st.metering === 'number') {
        const db = st.metering;
        const norm = db <= -42 ? 0 : Math.min(1, Math.pow((db + 42) / 36, 1.1));
        setVoiceLevels((prev) => [...prev.slice(1), norm]);
      }
    });
    recordingTimerRef.current = setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
  };

  const handleStopAndSendRecording = async () => {
    if (!recordingRef.current) return;
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const target = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);
    setRecordingSeconds(0);
    const res = await rhemaChatMediaService.stopVoiceRecording(target);
    if (!res || res.durationMs < 500) return;
    void sendMediaAssets(
      [
        {
          uri: res.uri,
          fileName: `voice_${Date.now()}.m4a`,
          mimeType: 'audio/mp4',
          durationMs: res.durationMs,
        },
      ],
      'audio'
    );
  };

  const handleStopToPreviewRecording = async () => {
    if (!recordingRef.current) return;
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const target = recordingRef.current;
    recordingRef.current = null;
    const res = await rhemaChatMediaService.stopVoiceRecording(target);
    if (!res || res.durationMs < 500) {
      setIsRecording(false);
      return;
    }
    setRecordedVoice({ uri: res.uri, durationMs: res.durationMs });
    setIsRecording(false);
  };

  const handleSendRecordedVoice = async () => {
    if (!recordedVoice) return;
    const voice = recordedVoice;
    setRecordedVoice(null);
    setRecordingSeconds(0);
    void sendMediaAssets(
      [
        {
          uri: voice.uri,
          fileName: `voice_${Date.now()}.m4a`,
          mimeType: 'audio/mp4',
          durationMs: voice.durationMs,
        },
      ],
      'audio'
    );
  };

  const handleResumeRecording = async () => {
    setRecordedVoice(null);
    await handleStartRecording();
  };

  const handleCancelRecording = async () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    setRecordedVoice(null);
    if (recordingRef.current) {
      await rhemaChatMediaService.stopVoiceRecording(recordingRef.current);
      recordingRef.current = null;
    }
  };

  const handleReplyFromMessage = (m: ChatMessage) => {
    const snippet =
      m.text ||
      (m.type === 'image' || m.type === 'image_group'
        ? '📷 Photo'
        : m.type === 'video'
        ? '🎥 Video'
        : m.type === 'audio'
        ? '🎤 Voice message'
        : m.type === 'document'
        ? `📄 ${m.media?.[0]?.fileName || 'Document'}`
        : '');
    setReplyTo({
      msgId: m.id,
      senderUid: m.senderUid,
      senderName: m.senderUid === myUid ? 'You' : m.senderName,
      type: m.type,
      snippet,
    });
  };

  const openInfoScreen = () => {
    if (isGroup) {
      navigation.navigate('GroupInfo', { roomId });
    } else if (peerUid) {
      navigation.navigate('ContactInfo', {
        roomId,
        peerUid,
        peerName: roomTitle,
        peerAvatar: roomAvatar,
        peerPhone,
      });
    }
  };

  const handleDialPeer = () => {
    if (!peerPhone) {
      Alert.alert('No Phone Number', 'This member has not shared a phone number.');
      return;
    }
    Linking.openURL(`tel:${peerPhone}`).catch(() => {
      Alert.alert('Dialer Error', 'Could not open the phone dialer.');
    });
  };

  const headerSubtitle = useMemo(() => {
    if (typingUsers.length > 0) {
      return isGroup
        ? `${typingUsers[0].name.split(/\s+/)[0]} is typing...`
        : 'typing...';
    }
    if (isGroup) {
      return `${participantUids.length} participant${participantUids.length === 1 ? '' : 's'}`;
    }
    return formatLastSeenSubtitle(presence);
  }, [typingUsers, isGroup, participantUids.length, presence]);

  const selectableMessages = useMemo(
    () => displayedMessages.filter((m) => m.type !== 'system'),
    [displayedMessages]
  );

  const roomPhotoItems = useMemo(() => {
    const list: {
      id: string;
      url: string;
      senderName: string;
      createdAt: number;
      sourceMsg: ChatMessage;
    }[] = [];
    combinedMessages.forEach((m) => {
      if (m.deletedForEveryone || !m.media?.length) return;
      if (m.type === 'image' || m.type === 'image_group') {
        const senderLabel = m.senderUid === myUid ? 'You' : m.senderName || roomTitle;
        m.media.forEach((att, idx) => {
          list.push({
            id: `${m.id}_${idx}`,
            url: att.url,
            senderName: senderLabel,
            createdAt: m.createdAt,
            sourceMsg: m,
          });
        });
      }
    });
    return list;
  }, [combinedMessages, myUid, roomTitle]);

  const activePreviewPhoto =
    previewPhotoIndex !== null ? roomPhotoItems[previewPhotoIndex] || null : null;

  const formatPreviewDate = (ms: number): string => {
    if (!ms) return '';
    const d = new Date(ms);
    const datePart = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    const h24 = d.getHours();
    const min = String(d.getMinutes()).padStart(2, '0');
    const period = h24 >= 12 ? 'pm' : 'am';
    return `${datePart}, ${h24 % 12 || 12}:${min} ${period}`;
  };

  const getDayKey = (ms: number): string => {
    const d = new Date(ms || Date.now());
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  };

  const formatChatDateBadge = (ms: number): string => {
    const d = new Date(ms || Date.now());
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMsgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startOfToday - startOfMsgDay) / (24 * 60 * 60 * 1000));
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 20 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (!isUserScrollingRef.current || !viewableItems?.length) return;
    const topEntry = isSearchActiveRef.current
      ? viewableItems[0]
      : viewableItems[viewableItems.length - 1];
    const topMsg = topEntry?.item as ChatMessage | undefined;
    if (topMsg?.createdAt) {
      setFloatingDateLabel(formatChatDateBadge(topMsg.createdAt));
    }
  }).current;

  const scheduleHideFloatingDate = () => {
    if (hideFloatingDateTimerRef.current) {
      clearTimeout(hideFloatingDateTimerRef.current);
    }
    hideFloatingDateTimerRef.current = setTimeout(() => {
      isUserScrollingRef.current = false;
      setFloatingDateLabel(null);
    }, 1100);
  };

  const enterSelectionMode = (initialMsgId?: string) => {
    setSelectionMode(true);
    setSelectedIds(initialMsgId ? [initialMsgId] : []);
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const toggleSelectMessage = (msg: ChatMessage) => {
    if (msg.type === 'system') return;
    setSelectedIds((prev) =>
      prev.includes(msg.id) ? prev.filter((id) => id !== msg.id) : [...prev, msg.id]
    );
  };

  const runBulkDelete = async (mode: 'me' | 'everyone', targets: ChatMessage[]) => {
    const ids = targets.map((m) => m.id);
    ids.forEach((id) => cancelledPendingIdsRef.current.add(id));
    setPendingMessages((prev) => prev.filter((p) => !ids.includes(p.id)));
    exitSelectionMode();
    try {
      const persistedIds = ids.filter((id) => messages.some((m) => m.id === id));
      if (persistedIds.length === 0) return;
      if (mode === 'everyone') {
        const latestRoomMsgId = messages[messages.length - 1]?.id;
        await rhemaChatService.deleteMessagesForEveryone(
          churchId,
          roomId,
          persistedIds,
          participantUids,
          latestRoomMsgId
        );
      } else {
        await rhemaChatService.deleteMessagesForMe(churchId, roomId, myUid, persistedIds);
      }
    } catch (err: any) {
      Alert.alert('Delete Failed', err?.message || 'Could not delete selected messages.');
    }
  };

  const forwardableSelected = useMemo(
    () =>
      combinedMessages.filter(
        (m) => selectedIds.includes(m.id) && !m.deletedForEveryone && m.type !== 'system'
      ),
    [combinedMessages, selectedIds]
  );

  const handleForwardSelected = () => {
    if (forwardableSelected.length === 0) return;
    const sorted = [...forwardableSelected].sort((a, b) => a.createdAt - b.createdAt);
    exitSelectionMode();
    navigation.navigate('ForwardMessage', { messages: sorted });
  };

  const handleDeleteSelected = () => {
    const targets = combinedMessages.filter((m) => selectedIds.includes(m.id));
    if (targets.length === 0) return;
    const count = targets.length;
    const allCanDeleteForEveryone = targets.every(
      (m) => !m.deletedForEveryone && (m.senderUid === myUid || (isGroup && amGroupAdmin))
    );

    if (allCanDeleteForEveryone) {
      Alert.alert(
        `Delete ${count} message${count === 1 ? '' : 's'}?`,
        'Choose how to delete the selected messages.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete for Me', onPress: () => runBulkDelete('me', targets) },
          {
            text: 'Delete for Everyone',
            style: 'destructive',
            onPress: () => runBulkDelete('everyone', targets),
          },
        ]
      );
    } else {
      Alert.alert(
        `Delete ${count} message${count === 1 ? '' : 's'}?`,
        'Selected messages will be removed from your view.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete for Me',
            style: 'destructive',
            onPress: () => runBulkDelete('me', targets),
          },
        ]
      );
    }
  };

  const topPad = Math.max(insets.top + 6, Platform.OS === 'ios' ? 50 : 32);
  const closedBottomPad = Math.max(insets.bottom + 8, Platform.OS === 'ios' ? 20 : 12);
  const animatedKeyboard = useAnimatedKeyboard({
    isStatusBarTranslucentAndroid: true,
    isNavigationBarTranslucentAndroid: true,
  });

  const androidKeyboardAvoidStyle = useAnimatedStyle(() => {
    if (Platform.OS !== 'android') return {};
    const kbHeight = Math.max(0, animatedKeyboard.height.value);
    const extraBottom = kbHeight > 0 ? Math.max(0, kbHeight + 8 - closedBottomPad) : 0;
    return {
      paddingBottom: extraBottom,
    };
  }, [closedBottomPad]);

  return (
    <View style={styles.root}>
      <ChatWallpaperPattern isDark={palette.isDark} />
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />

      {/* Floating Glass Header */}
      <BlurView
        intensity={45}
        tint={palette.blurTint}
        style={[
          styles.header,
          {
            paddingTop: topPad,
            backgroundColor: palette.glassBg,
            borderBottomColor: palette.glassBorder,
          },
        ]}
      >
        {selectionMode ? (
          <>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={exitSelectionMode}
              activeOpacity={0.8}
            >
              <X size={20} color={palette.text} />
            </TouchableOpacity>

            <Text
              style={[
                styles.headerTitle,
                { flex: 1, marginLeft: 8, color: palette.text, fontFamily, fontSize: scaleFont(16.5) },
              ]}
              numberOfLines={1}
            >
              {selectedIds.length} selected
            </Text>

            <View style={styles.headerRight}>
              <TouchableOpacity
                style={[
                  styles.selectAllPill,
                  { backgroundColor: palette.incomingBubbleBg, borderColor: palette.glassBorder },
                ]}
                onPress={() => {
                  const allIds = selectableMessages.map((m) => m.id);
                  if (allIds.length > 0 && selectedIds.length === allIds.length) {
                    setSelectedIds([]);
                  } else {
                    setSelectedIds(allIds);
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700', fontFamily }}>
                  {selectableMessages.length > 0 &&
                  selectedIds.length === selectableMessages.length
                    ? 'Deselect All'
                    : 'Select All'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.circleAction,
                  {
                    backgroundColor:
                      forwardableSelected.length > 0
                        ? `${palette.accent}22`
                        : palette.incomingBubbleBg,
                    borderColor:
                      forwardableSelected.length > 0 ? palette.accent : palette.glassBorder,
                    opacity: forwardableSelected.length > 0 ? 1 : 0.45,
                  },
                ]}
                disabled={forwardableSelected.length === 0}
                onPress={handleForwardSelected}
                activeOpacity={0.8}
              >
                <CornerUpRight
                  size={16}
                  color={forwardableSelected.length > 0 ? palette.accent : palette.text}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.circleAction,
                  {
                    backgroundColor:
                      selectedIds.length > 0 ? `${palette.danger}22` : palette.incomingBubbleBg,
                    borderColor: selectedIds.length > 0 ? palette.danger : palette.glassBorder,
                    opacity: selectedIds.length > 0 ? 1 : 0.45,
                  },
                ]}
                disabled={selectedIds.length === 0}
                onPress={handleDeleteSelected}
                activeOpacity={0.8}
              >
                <Trash2 size={16} color={selectedIds.length > 0 ? palette.danger : palette.text} />
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.8}
            >
              <ArrowLeft size={20} color={palette.text} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.headerProfile} onPress={openInfoScreen} activeOpacity={0.8}>
              <AvatarWithStatus
                uri={roomAvatar}
                name={roomTitle}
                size={40}
                online={!isGroup && presence?.online === true}
                isGroup={isGroup}
                dotColor={palette.onlineDot}
                dotBorderColor={palette.bg}
              />
              <View style={styles.headerTextCol}>
                <Text
                  style={[
                    styles.headerTitle,
                    { color: palette.text, fontFamily, fontSize: scaleFont(16) },
                  ]}
                  numberOfLines={1}
                >
                  {roomTitle}
                </Text>
                <Text
                  style={[
                    styles.headerSub,
                    {
                      color:
                        typingUsers.length > 0 || presence?.online
                          ? palette.timestampGreen
                          : palette.textSecondary,
                      fontFamily,
                      fontSize: scaleFont(12),
                    },
                  ]}
                  numberOfLines={1}
                >
                  {headerSubtitle}
                </Text>
              </View>
            </TouchableOpacity>

            {/* Right Header Actions:
                1-to-1: Phone (tel:) + More
                Group:  Participants + More */}
            <View style={styles.headerRight}>
              {!isGroup ? (
                <TouchableOpacity
                  style={styles.plainHeaderBtn}
                  onPress={handleDialPeer}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                >
                  <Phone size={19} color={palette.text} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.circleAction,
                    { backgroundColor: palette.incomingBubbleBg, borderColor: palette.glassBorder },
                  ]}
                  onPress={openInfoScreen}
                  activeOpacity={0.8}
                >
                  <Users size={16} color={palette.text} />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.circleAction,
                  { backgroundColor: palette.incomingBubbleBg, borderColor: palette.glassBorder },
                ]}
                onPress={() => setHeaderMenuOpen(true)}
                activeOpacity={0.8}
              >
                <MoreVertical size={16} color={palette.text} />
              </TouchableOpacity>
            </View>
          </>
        )}
      </BlurView>

      {inChatSearchOpen ? (
        <View
          style={[
            styles.inChatSearchBar,
            { backgroundColor: palette.surface, borderBottomColor: palette.glassBorder },
          ]}
        >
          <Search size={16} color={palette.textSecondary} />
          <TextInput
            style={[styles.inChatSearchInput, { color: palette.text, fontFamily }]}
            placeholder="Search messages in this chat..."
            placeholderTextColor={palette.inputPlaceholder}
            value={inChatSearch}
            onChangeText={setInChatSearch}
            autoFocus
          />
          <TouchableOpacity
            onPress={() => {
              setInChatSearch('');
              setInChatSearchOpen(false);
            }}
          >
            <X size={16} color={palette.textSecondary} />
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={{ flex: 1, overflow: 'hidden' }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          enabled={Platform.OS === 'ios'}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
        <Reanimated.View
          style={[
            { flex: 1 },
            Platform.OS === 'android' && androidKeyboardAvoidStyle,
          ]}
        >
        {floatingDateLabel ? (
          <View pointerEvents="none" style={styles.floatingDateOverlay}>
            <View
              style={[
                styles.dateBadgePill,
                {
                  backgroundColor: palette.isDark ? '#1F2C34' : '#FFFFFF',
                  borderColor: palette.isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                },
              ]}
            >
              <Text style={[styles.dateBadgeTxt, { color: palette.textSecondary, fontFamily }]}>
                {floatingDateLabel}
              </Text>
            </View>
          </View>
        ) : null}
        <FlatList
          ref={listRef}
          data={listData}
          inverted={!isSearchActive}
          keyExtractor={(item) => item.id}
          initialNumToRender={20}
          maxToRenderPerBatch={15}
          windowSize={11}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            !isSearchActive && { flexGrow: 1, justifyContent: 'flex-end' },
          ]}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          scrollEventThrottle={100}
          onScrollBeginDrag={() => {
            userInteractedRef.current = true;
            isUserScrollingRef.current = true;
            if (hideFloatingDateTimerRef.current) {
              clearTimeout(hideFloatingDateTimerRef.current);
            }
          }}
          onScroll={(e) => {
            const { contentOffset } = e.nativeEvent;
            const nearBottom = contentOffset.y <= 120;
            isNearBottomRef.current = nearBottom;
            if (nearBottom && pendingUnreadMarkIdsRef.current.length > 0) {
              const idsToMark = pendingUnreadMarkIdsRef.current;
              pendingUnreadMarkIdsRef.current = [];
              const inferredPeer =
                peerUid ||
                (!isGroup && roomId.startsWith('dm_')
                  ? roomId
                      .slice(3)
                      .split('_')
                      .find((u) => u && u !== myUid)
                  : undefined);
              rhemaChatService.markRoomRead(
                churchId,
                roomId,
                myUid,
                !isGroup,
                inferredPeer,
                idsToMark
              );
            }
          }}
          onScrollToIndexFailed={(info) => {
            const approxOffset = Math.max(0, info.averageItemLength * info.index - 48);
            listRef.current?.scrollToOffset({ offset: approxOffset, animated: false });
            setTimeout(() => {
              if (listRef.current && info.index < listData.length) {
                listRef.current.scrollToIndex({
                  index: info.index,
                  animated: true,
                  viewPosition: 0.5,
                });
              }
            }, 90);
          }}
          onContentSizeChange={() => {
            if (isSearchActive || listData.length === 0) return;

            if (!didInitialScrollRef.current) {
              didInitialScrollRef.current = true;
              scrollToLatest(false);
            } else if (pendingScrollToEndRef.current && isNearBottomRef.current) {
              pendingScrollToEndRef.current = false;
              scrollToLatest(true);
            }
          }}
          onScrollEndDrag={scheduleHideFloatingDate}
          onMomentumScrollEnd={scheduleHideFloatingDate}
          ListHeaderComponent={
            !isSearchActive ? (
              <TypingIndicatorBubble
                typingUsers={typingUsers}
                isGroup={isGroup}
                roomAvatar={roomAvatar}
                palette={palette}
                fontFamily={fontFamily}
                scaleFont={scaleFont}
              />
            ) : undefined
          }
          ListFooterComponent={
            <View>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() =>
                  setE2eeModalMode(
                    e2eeState.status === 'needs_pin_unlock' ? 'unlock_backup' : 'manage'
                  )
                }
                style={{
                  alignSelf: 'center',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: palette.glassBg,
                  borderColor: palette.glassBorder,
                  borderWidth: 1,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 12,
                  marginBottom: 10,
                }}
              >
                <Lock size={12} color={palette.accent} />
                <Text
                  style={{
                    color: palette.textSecondary,
                    fontSize: scaleFont(11.5),
                    fontFamily,
                    textAlign: 'center',
                  }}
                >
                  {e2eeState.status === 'needs_pin_unlock'
                    ? 'Encrypted · Tap to unlock with Backup PIN'
                    : 'Messages are end-to-end encrypted'}
                </Text>
              </TouchableOpacity>
              {messages.length >= msgLimit ? (
                <TouchableOpacity
                  style={[styles.loadMoreBtn, { borderColor: palette.glassBorder }]}
                  onPress={() => setMsgLimit((n) => n + 80)}
                >
                  <Text style={[styles.loadMoreTxt, { color: palette.accent }]}>
                    Load earlier messages
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => {
            const prev = !isSearchActive
              ? index < listData.length - 1
                ? listData[index + 1]
                : null
              : index > 0
              ? listData[index - 1]
              : null;
            const next = !isSearchActive
              ? index > 0
                ? listData[index - 1]
                : null
              : index < listData.length - 1
              ? listData[index + 1]
              : null;
            const isMine = item.senderUid === myUid;

            const showUnreadDivider = !isSearchActive && item.id === unreadDividerMsgId;
            const samePrevSender =
              !showUnreadDivider &&
              prev &&
              prev.type !== 'system' &&
              prev.senderUid === item.senderUid;
            const sameNextSender =
              next && next.type !== 'system' && next.senderUid === item.senderUid;

            const timeGapBig =
              !prev || Math.abs(item.createdAt - prev.createdAt) > 2 * 60 * 1000;
            const showDateSeparator =
              !prev || getDayKey(prev.createdAt) !== getDayKey(item.createdAt);

            return (
              <View>
                {showDateSeparator ? (
                  <View style={styles.dateBadgeWrap}>
                    <View
                      style={[
                        styles.dateBadgePill,
                        {
                          backgroundColor: palette.isDark ? '#1F2C34' : '#FFFFFF',
                          borderColor: palette.isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dateBadgeTxt,
                          { color: palette.textSecondary, fontFamily },
                        ]}
                      >
                        {formatChatDateBadge(item.createdAt)}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {showUnreadDivider ? (
                  <UnreadMessagesDivider
                    label="Unread Messages"
                    lineColor={palette.glassBorder}
                    pillBgColor={palette.systemPillBg}
                    pillBorderColor={palette.glassBorder}
                    textColor={palette.accent}
                    fontFamily={fontFamily}
                    fontSize={scaleFont(11.5)}
                  />
                ) : null}
                <MessageBubble
                  message={item}
                  isMine={isMine}
                  isGroup={isGroup}
                  showSenderName={!samePrevSender || timeGapBig}
                  showAvatar={!isMine && (!sameNextSender || !next)}
                  showTimestampHeader={showUnreadDivider || !samePrevSender || timeGapBig}
                  myUid={myUid}
                  otherParticipantCount={Math.max(1, participantUids.length - 1)}
                  readWatermarks={roomDetails?.readWatermarks}
                  palette={palette}
                  fontFamily={fontFamily}
                  scaleFont={scaleFont}
                  selectionMode={selectionMode}
                  isSelected={selectedIds.includes(item.id)}
                  onToggleSelect={toggleSelectMessage}
                  onLongPress={(msg) => {
                    if (selectionMode) {
                      toggleSelectMessage(msg);
                    } else {
                      setSelectedMsg(msg);
                    }
                  }}
                  onSwipeReply={handleReplyFromMessage}
                  onPressReplyQuote={(targetId) => {
                    const idx = listData.findIndex((m) => m.id === targetId);
                    if (idx >= 0) {
                      scrollToMessageIndex(idx, true);
                    }
                  }}
                  onToggleReaction={(m, emoji, reacted) =>
                    rhemaChatService.toggleReaction(churchId, roomId, m.id, myUid, emoji, reacted)
                  }
                  onPressReactions={setReactionSheetMsg}
                  onOpenGallery={(media, idx) => {
                    const targetId = `${item.id}_${idx}`;
                    let found = roomPhotoItems.findIndex((p) => p.id === targetId);
                    if (found < 0 && media[idx]?.url) {
                      found = roomPhotoItems.findIndex((p) => p.url === media[idx].url);
                    }
                    setPreviewHeaderVisible(true);
                    setPreviewPhotoIndex(found >= 0 ? found : 0);
                  }}
                  onOpenVideo={setVideoModal}
                  onOpenDocument={(doc) =>
                    setDocModal({
                      url: doc.url,
                      name: doc.fileName || 'Document',
                      mimeType: doc.mimeType,
                    })
                  }
                  onForward={(msg) => navigation.navigate('ForwardMessage', { message: msg })}
                />
              </View>
            );
          }}
        />

        {iBlockedPeer ? (
          <TouchableOpacity
            style={[
              styles.blockedBanner,
              { backgroundColor: palette.surface, borderColor: palette.glassBorder },
            ]}
            onPress={() =>
              peerUid && rhemaDirectoryService.unblockMember(churchId, myUid, peerUid)
            }
          >
            <Text style={{ color: palette.textSecondary, fontSize: 13 }}>
              You blocked {roomTitle}. Tap to unblock.
            </Text>
          </TouchableOpacity>
        ) : null}

        {selectionMode ? (
          <View
            style={[
              styles.selectBottomBar,
              {
                paddingBottom: Math.max(insets.bottom + 10, 14),
                backgroundColor: palette.glassStrong,
                borderTopColor: palette.glassBorder,
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.selectForwardBtn,
                {
                  backgroundColor: '#1DAA61',
                  opacity: forwardableSelected.length > 0 ? 1 : 0.45,
                },
              ]}
              disabled={forwardableSelected.length === 0}
              onPress={handleForwardSelected}
              activeOpacity={0.85}
            >
              <CornerUpRight size={16} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontFamily }}>
                Forward ({forwardableSelected.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.selectDeleteBtn,
                {
                  backgroundColor: palette.danger,
                  opacity: selectedIds.length > 0 ? 1 : 0.45,
                },
              ]}
              disabled={selectedIds.length === 0}
              onPress={handleDeleteSelected}
              activeOpacity={0.85}
            >
              <Trash2 size={16} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontFamily }}>
                Delete ({selectedIds.length})
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ChatComposerPill
            text={inputText}
            onChangeText={handleTextChange}
            onSendText={handleSendText}
            onPressCamera={handleTakePhoto}
            onPressPlus={() => setAttachmentSheetOpen(true)}
            onStartRecording={handleStartRecording}
            onStopAndSendRecording={handleStopAndSendRecording}
            onStopToPreviewRecording={handleStopToPreviewRecording}
            onSendRecordedVoice={handleSendRecordedVoice}
            onResumeRecording={handleResumeRecording}
            onCancelRecording={handleCancelRecording}
            isRecording={isRecording}
            recordingSeconds={recordingSeconds}
            voiceLevels={voiceLevels}
            recordedVoice={recordedVoice}
            kbVisible={kbVisible}
            uploading={uploading}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            disabled={onlyAdminsCanSend && !amGroupAdmin}
            disabledMessage="Only Group Admins can send messages in this group"
            bottomInset={insets.bottom}
            palette={palette}
            fontFamily={fontFamily}
            scaleFont={scaleFont}
          />
        )}
        </Reanimated.View>
        </KeyboardAvoidingView>
      </View>

      {/* Attachment Sheet */}
      <AttachmentSheet
        visible={attachmentSheetOpen}
        onClose={() => setAttachmentSheetOpen(false)}
        onPickPhotos={handlePickPhotos}
        onPickVideo={handlePickVideo}
        onPickDocument={handlePickDocument}
        onPickContact={handlePickContact}
        palette={palette}
        fontFamily={fontFamily}
      />

      {/* Message Long-Press Popup */}
      <ReactionBarPopup
        message={selectedMsg}
        myUid={myUid}
        canDeleteForEveryone={Boolean(
          selectedMsg && (selectedMsg.senderUid === myUid || (isGroup && amGroupAdmin))
        )}
        onClose={() => setSelectedMsg(null)}
        onReact={(emoji, reacted) => {
          if (selectedMsg) {
            rhemaChatService.toggleReaction(
              churchId,
              roomId,
              selectedMsg.id,
              myUid,
              emoji,
              reacted
            );
          }
        }}
        onReply={() => {
          if (selectedMsg) handleReplyFromMessage(selectedMsg);
        }}
        onForward={() => {
          if (selectedMsg) {
            navigation.navigate('ForwardMessage', { message: selectedMsg });
          }
        }}
        onCopy={async () => {
          if (selectedMsg?.text) {
            await Clipboard.setStringAsync(selectedMsg.text);
          }
        }}
        onSelectMultiple={() => {
          if (selectedMsg) {
            enterSelectionMode(selectedMsg.id);
          }
        }}
        onDeleteForMe={() => {
          if (selectedMsg) {
            cancelledPendingIdsRef.current.add(selectedMsg.id);
            setPendingMessages((prev) => prev.filter((p) => p.id !== selectedMsg.id));
            if (messages.some((m) => m.id === selectedMsg.id)) {
              rhemaChatService.deleteMessageForMe(churchId, roomId, selectedMsg.id, myUid);
            }
          }
        }}
        onDeleteForEveryone={() => {
          if (selectedMsg) {
            cancelledPendingIdsRef.current.add(selectedMsg.id);
            setPendingMessages((prev) => prev.filter((p) => p.id !== selectedMsg.id));
            if (messages.some((m) => m.id === selectedMsg.id)) {
              const latestId = messages[messages.length - 1]?.id;
              rhemaChatService.deleteMessageForEveryone(
                churchId,
                roomId,
                selectedMsg.id,
                participantUids,
                latestId === selectedMsg.id
              );
            }
          }
        }}
        palette={palette}
        fontFamily={fontFamily}
      />

      {/* Header Overflow Menu */}
      <Modal
        visible={headerMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHeaderMenuOpen(false)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setHeaderMenuOpen(false)}>
          <View
            style={[
              styles.menuCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.glassBorder,
                marginTop: topPad + 54,
              },
            ]}
          >
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                openInfoScreen();
              }}
            >
              <Info size={18} color={palette.text} />
              <Text style={[styles.menuTxt, { color: palette.text, fontFamily }]}>
                {isGroup ? 'Group Info & Admins' : 'Member Info'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                setInChatSearchOpen(true);
              }}
            >
              <Search size={18} color={palette.text} />
              <Text style={[styles.menuTxt, { color: palette.text, fontFamily }]}>
                Search
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                enterSelectionMode();
              }}
            >
              <CheckSquare size={18} color={palette.text} />
              <Text style={[styles.menuTxt, { color: palette.text, fontFamily }]}>
                Select Messages
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                setE2eeModalMode(
                  e2eeState.status === 'needs_pin_unlock' ? 'unlock_backup' : 'manage'
                );
              }}
            >
              <Lock size={18} color={palette.accent} />
              <Text style={[styles.menuTxt, { color: palette.text, fontFamily }]}>
                Chat Encryption & PIN
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                rhemaChatService.setInboxFlag(churchId, myUid, roomId, { isMuted: true });
                Alert.alert('Muted', 'Notifications muted for this chat.');
              }}
            >
              <BellOff size={18} color={palette.text} />
              <Text style={[styles.menuTxt, { color: palette.text, fontFamily }]}>
                Mute Chat
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                Alert.alert('Clear Chat', 'Clear all messages from your view?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear',
                    style: 'destructive',
                    onPress: () => {
                      setMessages([]);
                      writeInstantCache(roomMsgsCacheKey, []).catch(() => {});
                      rhemaChatService.clearChatForMe(
                        churchId,
                        roomId,
                        myUid,
                        messages.map((m) => m.id)
                      );
                    },
                  },
                ]);
              }}
            >
              <Trash2 size={18} color={palette.text} />
              <Text style={[styles.menuTxt, { color: palette.text, fontFamily }]}>
                Clear Chat
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                Alert.alert(
                  'Delete Chat',
                  `Delete this conversation with ${roomTitle} from your Chats list?`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete Chat',
                      style: 'destructive',
                      onPress: async () => {
                        try {
                          removeInstantCache(roomMsgsCacheKey).catch(() => {});
                          await rhemaChatService.deleteChatForMe(
                            churchId,
                            roomId,
                            myUid,
                            messages.length < msgLimit ? messages.map((m) => m.id) : undefined
                          );
                          navigation.goBack();
                        } catch (err: any) {
                          Alert.alert('Delete Failed', err?.message || 'Could not delete chat.');
                        }
                      },
                    },
                  ]
                );
              }}
            >
              <Trash2 size={18} color={palette.danger} />
              <Text style={[styles.menuTxt, { color: palette.danger, fontFamily }]}>
                Delete Chat
              </Text>
            </TouchableOpacity>

            {!isGroup && peerUid ? (
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  setHeaderMenuOpen(false);
                  if (iBlockedPeer) {
                    rhemaDirectoryService.unblockMember(churchId, myUid, peerUid);
                  } else {
                    Alert.alert('Block Member', `Block ${roomTitle}?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Block',
                        style: 'destructive',
                        onPress: () =>
                          rhemaDirectoryService.blockMember(churchId, myUid, {
                            uid: peerUid,
                            name: roomTitle,
                            photoUrl: roomAvatar,
                          }),
                      },
                    ]);
                  }
                }}
              >
                <ShieldBan size={18} color={palette.danger} />
                <Text style={[styles.menuTxt, { color: palette.danger, fontFamily }]}>
                  {iBlockedPeer ? 'Unblock Member' : 'Block Member'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                setReportModalOpen(true);
              }}
            >
              <Flag size={18} color={palette.danger} />
              <Text style={[styles.menuTxt, { color: palette.danger, fontFamily }]}>
                Report
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* Photo Lightbox (WhatsApp-style with sender, date, forward & tap-to-toggle header) */}
      <Modal
        visible={previewPhotoIndex !== null && roomPhotoItems.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewPhotoIndex(null)}
      >
        <View style={styles.lightbox}>
          {previewHeaderVisible && activePreviewPhoto ? (
            <View style={[styles.lightboxTopBar, { paddingTop: topPad }]}>
              <TouchableOpacity
                onPress={() => setPreviewPhotoIndex(null)}
                style={styles.lightboxIconBtn}
              >
                <ArrowLeft size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.lightboxSender} numberOfLines={1}>
                  {activePreviewPhoto.senderName}
                </Text>
                <Text style={styles.lightboxDate} numberOfLines={1}>
                  {formatPreviewDate(activePreviewPhoto.createdAt)}
                </Text>
              </View>
              <TouchableOpacity
                onPress={async () => {
                  const ok = await rhemaChatMediaService.saveImageToGallery(activePreviewPhoto.url);
                  if (ok) {
                    if (saveToastTimerRef.current) clearTimeout(saveToastTimerRef.current);
                    setSaveToastVisible(true);
                    saveToastTimerRef.current = setTimeout(() => setSaveToastVisible(false), 2200);
                  }
                }}
                style={styles.lightboxIconBtn}
              >
                <Download size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const msg = activePreviewPhoto.sourceMsg;
                  setPreviewPhotoIndex(null);
                  navigation.navigate('ForwardMessage', { message: msg });
                }}
                style={[styles.lightboxIconBtn, { marginLeft: 6 }]}
              >
                <CornerUpRight size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : null}

          {previewPhotoIndex !== null ? (
            <FlatList
              data={roomPhotoItems}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={previewPhotoIndex}
              getItemLayout={(_, idx) => ({
                length: SCREEN_WIDTH,
                offset: SCREEN_WIDTH * idx,
                index: idx,
              })}
              onMomentumScrollEnd={(e) => {
                const nextIdx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
                if (nextIdx >= 0 && nextIdx < roomPhotoItems.length) {
                  setPreviewPhotoIndex(nextIdx);
                }
              }}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.lightboxSlide}
                  onPress={() => setPreviewHeaderVisible((v) => !v)}
                >
                  <Image
                    source={{ uri: item.url }}
                    style={styles.lightboxImg}
                    resizeMode="contain"
                  />
                </Pressable>
              )}
            />
          ) : null}

          {saveToastVisible ? (
            <View
              pointerEvents="none"
              style={[styles.saveToastPill, { bottom: Math.max(insets.bottom + 28, 42) }]}
            >
              <View style={styles.saveToastIcon}>
                <Check size={13} color="#FFFFFF" strokeWidth={3} />
              </View>
              <Text style={styles.saveToastTxt}>Image saved to gallery</Text>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Video Player Modal */}
      <Modal
        visible={Boolean(videoModal)}
        transparent
        animationType="fade"
        supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={() => setVideoModal(null)}
      >
        <View style={styles.lightbox}>
          <TouchableOpacity
            style={[styles.lightboxClose, { top: isChatVideoLandscape ? 16 : topPad }]}
            onPress={() => setVideoModal(null)}
          >
            <X size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.lightboxClose, { top: isChatVideoLandscape ? 16 : topPad, right: 72 }]}
            onPress={toggleChatVideoOrientation}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
              {isChatVideoLandscape ? '9:16' : '16:9'}
            </Text>
          </TouchableOpacity>
          {videoModal ? (
            <Video
              source={{ uri: videoModal.url }}
              style={{
                width: chatWinWidth,
                height: isChatVideoLandscape ? chatWinHeight : chatWinHeight * 0.72,
              }}
              useNativeControls
              resizeMode={ResizeMode.CONTAIN}
              shouldPlay
              onFullscreenUpdate={handleChatVideoFullscreenUpdate}
            />
          ) : null}
        </View>
      </Modal>

      {/* Reaction Details Bottom Sheet (tap reaction pill to view/remove) */}
      <Modal
        visible={Boolean(reactionSheetMsg)}
        transparent
        animationType="slide"
        onRequestClose={() => setReactionSheetMsg(null)}
      >
        <View style={styles.reactionBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setReactionSheetMsg(null)} />
          <View
            style={[
              styles.reactionSheet,
              {
                backgroundColor: palette.surface,
                borderColor: palette.glassBorder,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
              {(() => {
                if (!reactionSheetMsg) return null;
                const entries = Object.entries(reactionSheetMsg.reactions || {})
                  .map(([emoji, users]) => {
                    const uids = Object.keys(users || {}).filter((u) => users[u]);
                    return { emoji, uids };
                  })
                  .filter((e) => e.uids.length > 0);
                const totalCount = entries.reduce((sum, e) => sum + e.uids.length, 0);
                const reactors = entries.flatMap((e) =>
                  e.uids.map((uid) => {
                    const senderMsg = uid !== myUid ? messages.find((m) => m.senderUid === uid) : undefined;
                    return {
                      uid,
                      emoji: e.emoji,
                      isMe: uid === myUid,
                      name:
                        uid === myUid
                          ? 'You'
                          : senderMsg?.senderName ||
                            (uid === peerUid ? roomTitle : 'Rhema Member'),
                      photoUrl:
                        uid === myUid
                          ? myPhoto
                          : senderMsg?.senderAvatar ||
                            (uid === peerUid ? roomAvatar : null),
                    };
                  })
                );

                return (
                  <>
                    <Text style={[styles.reactionSheetTitle, { color: palette.text, fontFamily }]}>
                      {totalCount} {totalCount === 1 ? 'reaction' : 'reactions'}
                    </Text>

                    <View style={styles.reactionSheetTabs}>
                      {entries.map((e) => {
                        const mine = e.uids.includes(myUid);
                        return (
                          <View
                            key={e.emoji}
                            style={[
                              styles.reactionSheetTabPill,
                              {
                                backgroundColor: mine
                                  ? palette.isDark
                                    ? 'rgba(22,163,74,0.28)'
                                    : '#DCFCE7'
                                  : palette.isDark
                                  ? 'rgba(255,255,255,0.08)'
                                  : '#F1F5F9',
                                borderColor: mine ? '#22C55E' : palette.glassBorder,
                              },
                            ]}
                          >
                            <Text style={{ fontSize: 15 }}>{e.emoji}</Text>
                            <Text
                              style={[
                                styles.reactionSheetTabCount,
                                { color: palette.text, fontFamily },
                              ]}
                            >
                              {e.uids.length}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    <View style={[styles.reactionSheetDivider, { backgroundColor: palette.glassBorder }]} />

                    {reactors.map((r) => (
                      <TouchableOpacity
                        key={`${r.uid}_${r.emoji}`}
                        style={styles.reactionUserRow}
                        disabled={!r.isMe}
                        onPress={() => {
                          if (!r.isMe) return;
                          const target = reactionSheetMsg;
                          setReactionSheetMsg(null);
                          rhemaChatService.toggleReaction(
                            churchId,
                            roomId,
                            target.id,
                            myUid,
                            r.emoji,
                            true
                          );
                        }}
                        activeOpacity={0.75}
                      >
                        <AvatarWithStatus
                          uri={r.photoUrl}
                          name={r.name}
                          size={42}
                        />
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text
                            style={[styles.reactionUserName, { color: palette.text, fontFamily }]}
                          >
                            {r.name}
                          </Text>
                          {r.isMe ? (
                            <Text
                              style={[
                                styles.reactionUserSub,
                                { color: palette.textSecondary, fontFamily },
                              ]}
                            >
                              Click to remove
                            </Text>
                          ) : null}
                        </View>
                        <Text style={{ fontSize: 22 }}>{r.emoji}</Text>
                      </TouchableOpacity>
                    ))}
                  </>
                );
              })()}
          </View>
        </View>
      </Modal>

      {/* Reuse Existing Document Viewer */}
      <InAppDocumentViewerModal
        visible={Boolean(docModal)}
        doc={docModal}
        onClose={() => setDocModal(null)}
      />

      {/* Report Modal */}
      <Modal
        visible={reportModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setReportModalOpen(false)}
      >
        <Pressable style={styles.reportOverlay} onPress={() => setReportModalOpen(false)}>
          <Pressable
            style={[
              styles.reportCard,
              { backgroundColor: palette.surface, borderColor: palette.glassBorder },
            ]}
          >
            <Text style={[styles.reportTitle, { color: palette.text, fontFamily }]}>
              Report to Church Admins
            </Text>
            {['Inappropriate content', 'Harassment or spam', 'Impersonation', 'Other'].map(
              (r) => (
                <TouchableOpacity
                  key={r}
                  style={[
                    styles.reasonChip,
                    {
                      borderColor: reportReason === r ? palette.accent : palette.glassBorder,
                      backgroundColor:
                        reportReason === r ? `${palette.accent}20` : 'transparent',
                    },
                  ]}
                  onPress={() => setReportReason(r)}
                >
                  <Text style={{ color: palette.text, fontWeight: '600' }}>{r}</Text>
                </TouchableOpacity>
              )
            )}
            <TextInput
              style={[
                styles.reportInput,
                {
                  color: palette.text,
                  borderColor: palette.glassBorder,
                  backgroundColor: palette.inputBg,
                },
              ]}
              placeholder="Optional details..."
              placeholderTextColor={palette.inputPlaceholder}
              value={reportDetails}
              onChangeText={setReportDetails}
              multiline
            />
            <View style={styles.reportActions}>
              <TouchableOpacity
                style={styles.reportCancel}
                onPress={() => setReportModalOpen(false)}
              >
                <Text style={{ color: palette.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.reportSubmit, { backgroundColor: palette.danger }]}
                onPress={async () => {
                  await rhemaDirectoryService.submitReport(churchId, myUid, myName, {
                    reportedUid: peerUid,
                    reportedName: roomTitle,
                    roomId,
                    reason: reportReason,
                    details: reportDetails,
                  });
                  setReportModalOpen(false);
                  setReportDetails('');
                  Alert.alert('Report Submitted', 'Church administrators will review this.');
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Submit Report</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <ChatEncryptionModal
        visible={Boolean(e2eeModalMode)}
        uid={myUid}
        mode={e2eeModalMode || 'manage'}
        isDark={palette.isDark}
        accentColor={palette.accent}
        onClose={() => setE2eeModalMode(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  dateBadgeWrap: {
    alignItems: 'center',
    marginVertical: 8,
  },
  floatingDateOverlay: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 15,
  },
  dateBadgePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  dateBadgeTxt: {
    fontSize: 12,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    zIndex: 20,
  },
  backBtn: {
    padding: 6,
    marginRight: 2,
  },
  headerProfile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  headerTextCol: {
    flex: 1,
    marginLeft: 10,
  },
  headerTitle: {
    fontWeight: '700',
  },
  headerSub: {
    fontWeight: '500',
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  plainHeaderBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleAction: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectAllPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  selectForwardBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  selectDeleteBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  inChatSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 10,
  },
  inChatSearchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 4,
  },
  listContent: {
    paddingTop: 10,
    paddingBottom: 16,
  },
  loadMoreBtn: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  loadMoreTxt: {
    fontSize: 12,
    fontWeight: '600',
  },
  blockedBanner: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'flex-end',
    paddingRight: 12,
  },
  menuCard: {
    width: 220,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuTxt: {
    fontSize: 14,
    fontWeight: '600',
  },
  lightbox: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightboxTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  lightboxIconBtn: {
    padding: 6,
  },
  lightboxSender: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  lightboxDate: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    marginTop: 1,
  },
  saveToastPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    zIndex: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 6,
  },
  saveToastIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveToastTxt: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '600',
  },
  lightboxClose: {
    position: 'absolute',
    right: 20,
    zIndex: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxSlide: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightboxImg: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.82,
  },
  reportOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  reportCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  reportTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  reasonChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  reportInput: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    minHeight: 74,
    textAlignVertical: 'top',
  },
  reportActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 4,
  },
  reportCancel: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  reportSubmit: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  reactionBackdrop: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
  },
  reactionSheet: {
    width: '100%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 18,
  },
  reactionSheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  reactionSheetTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 18,
    marginBottom: 14,
  },
  reactionSheetTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
  },
  reactionSheetTabCount: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  reactionSheetDivider: {
    height: 1,
    width: '100%',
    marginBottom: 8,
  },
  reactionUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  reactionUserName: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  reactionUserSub: {
    fontSize: 12.5,
    marginTop: 1,
  },
});
