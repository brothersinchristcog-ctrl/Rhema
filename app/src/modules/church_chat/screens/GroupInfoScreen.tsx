import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  BellOff,
  Camera,
  Check,
  ChevronRight,
  CornerUpRight,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Headphones,
  Image as ImageIcon,
  Link as LinkIcon,
  LogOut,
  Play,
  Search,
  UserPlus,
  Video as VideoIcon,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../../context/AuthContext';
import { useChurch } from '../../../context/ChurchContext';
import { RHEMA_CHURCH_ID } from '../../../constants/ChurchConfig';
import InAppDocumentViewerModal, {
  InAppDocumentViewerDoc,
} from '../../../components/InAppDocumentViewerModal';
import { useChatTheme } from '../constants/useChatTheme';
import { rhemaChatService } from '../services/rhemaChatService';
import { rhemaDirectoryService } from '../services/rhemaDirectoryService';
import { rhemaGroupService } from '../services/rhemaGroupService';
import { rhemaChatMediaService } from '../services/rhemaChatMediaService';
import {
  ChatMediaAttachment,
  ChatMessage,
  ChatRoomDetails,
  ChurchMemberContact,
} from '../types/chat';
import AvatarWithStatus from '../components/AvatarWithStatus';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type MediaTab = 'photo' | 'video' | 'doc' | 'link';

interface MediaGalleryItem {
  id: string;
  url: string;
  fileName?: string;
  mimeType?: string;
  type: MediaTab;
  createdAt: number;
  senderName: string;
  durationMs?: number;
  sourceMsg: ChatMessage;
}

function formatMonthHeader(ms: number): string {
  if (!ms) return 'RECENT';
  return new Date(ms).toLocaleDateString('en-US', { month: 'long' }).toUpperCase();
}

function formatViewerDate(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const datePart = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const h24 = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const period = h24 >= 12 ? 'pm' : 'am';
  return `${datePart}, ${h24 % 12 || 12}:${min} ${period}`;
}

function formatAudioDuration(ms?: number): string {
  if (!ms || ms <= 0) return '0:00';
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function chunkIntoRows<T>(arr: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    rows.push(arr.slice(i, i + size));
  }
  return rows;
}

export default function GroupInfoScreen({ navigation, route }: any) {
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
    'Member';
  const myPhoto = (member as any)?.profilePhoto || (member as any)?.photoUrl || null;
  const roomId: string = route?.params?.roomId || '';

  const [room, setRoom] = useState<ChatRoomDetails | null>(null);
  const [directory, setDirectory] = useState<ChurchMemberContact[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isMuted, setIsMuted] = useState(false);

  const [showCompactHeader, setShowCompactHeader] = useState(false);
  const [memberSearchOpen, setMemberSearchOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAvatarUri, setEditAvatarUri] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addSelection, setAddSelection] = useState<Record<string, boolean>>({});
  const [selectedParticipant, setSelectedParticipant] = useState<ChurchMemberContact | null>(null);

  const [allMediaOpen, setAllMediaOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState<MediaTab>('photo');
  const [docViewer, setDocViewer] = useState<InAppDocumentViewerDoc | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [previewHeaderVisible, setPreviewHeaderVisible] = useState(true);
  const [saveToastVisible, setSaveToastVisible] = useState(false);
  const saveToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubRoom = rhemaChatService.subscribeRoomDetails(churchId, roomId, (details) => {
      setRoom(details);
      if (details) {
        setEditName(details.meta.name);
        setEditDesc(details.meta.description || '');
        setEditAvatarUri(details.meta.avatarUrl || null);
      }
    });
    const unsubInbox = rhemaChatService.subscribeInbox(churchId, myUid, (items) => {
      const found = items.find((i) => i.roomId === roomId);
      setIsMuted(Boolean(found?.isMuted));
    });
    const unsubMsgs = rhemaChatService.subscribeRoomMessages(
      churchId,
      roomId,
      myUid,
      150,
      setMessages
    );
    rhemaDirectoryService.getChurchMembers(churchId).then(setDirectory);

    return () => {
      unsubRoom();
      unsubInbox();
      unsubMsgs();
    };
  }, [churchId, roomId, myUid]);

  const participantUids = useMemo(
    () => Object.keys(room?.participants || {}).filter((u) => room?.participants?.[u]),
    [room?.participants]
  );
  const adminUids = useMemo(
    () => Object.keys(room?.admins || {}).filter((u) => room?.admins?.[u]),
    [room?.admins]
  );

  const amAdmin = Boolean(room?.admins?.[myUid]);
  const canEditInfo = amAdmin || room?.meta?.onlyAdminsCanEditInfo === false;
  const canAddMembers = amAdmin || room?.meta?.onlyAdminsCanAddMembers === false;

  const participantContacts = useMemo(() => {
    const map = new Map(directory.map((m) => [m.uid, m]));
    return participantUids
      .map((uid) => {
        if (uid === myUid) {
          return {
            uid,
            name: 'You',
            photoUrl: myPhoto,
            userType: member?.userType || 'Member',
            isAdmin: Boolean(room?.admins?.[uid]),
          } as ChurchMemberContact;
        }
        return (
          map.get(uid) || {
            uid,
            name: 'Rhema Member',
            photoUrl: null,
            userType: 'Member',
            isAdmin: false,
          }
        );
      })
      .sort((a, b) => {
        if (a.uid === myUid) return -1;
        if (b.uid === myUid) return 1;
        const aAdm = room?.admins?.[a.uid] ? 1 : 0;
        const bAdm = room?.admins?.[b.uid] ? 1 : 0;
        if (aAdm !== bAdm) return bAdm - aAdm;
        return a.name.localeCompare(b.name);
      });
  }, [participantUids, directory, myUid, myPhoto, member?.userType, room?.admins]);

  const filteredParticipants = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return participantContacts;
    return participantContacts.filter((p) => p.name.toLowerCase().includes(q));
  }, [participantContacts, memberSearch]);

  const nonMemberContacts = useMemo(
    () => directory.filter((m) => !room?.participants?.[m.uid]),
    [directory, room?.participants]
  );

  const { stripItems, allGalleryItems } = useMemo(() => {
    const strip: {
      id: string;
      attachment: ChatMediaAttachment;
      msgType: ChatMessage['type'];
      msg: ChatMessage;
    }[] = [];
    const gallery: MediaGalleryItem[] = [];
    const urlRegex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;

    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.deletedForEveryone) continue;
      const isMine = m.senderUid === myUid;
      const senderLabel = isMine ? 'You' : m.senderName || 'Rhema Member';

      if (
        m.media?.length &&
        (m.type === 'image' ||
          m.type === 'image_group' ||
          m.type === 'video' ||
          m.type === 'audio' ||
          m.type === 'document')
      ) {
        m.media.forEach((att, idx) => {
          strip.push({ id: `${m.id}_${idx}`, attachment: att, msgType: m.type, msg: m });
          if (m.type !== 'audio') {
            const itemType: MediaTab =
              m.type === 'video' ? 'video' : m.type === 'document' ? 'doc' : 'photo';
            gallery.push({
              id: `${m.id}_${idx}`,
              url: att.url,
              fileName: att.fileName,
              mimeType: att.mimeType,
              type: itemType,
              createdAt: m.createdAt,
              senderName: senderLabel,
              durationMs: att.durationMs,
              sourceMsg: m,
            });
          }
        });
      }

      if (m.text) {
        const matches = m.text.match(urlRegex);
        if (matches) {
          matches.forEach((url, idx) => {
            gallery.push({
              id: `${m.id}_link_${idx}`,
              url,
              fileName: url,
              type: 'link',
              createdAt: m.createdAt,
              senderName: senderLabel,
              sourceMsg: m,
            });
          });
        }
      }
    }
    return { stripItems: strip, allGalleryItems: gallery };
  }, [messages, myUid]);

  const activeMediaSections = useMemo(() => {
    const filtered = allGalleryItems.filter((item) => item.type === mediaTab);
    const groups = new Map<string, MediaGalleryItem[]>();
    filtered.forEach((item) => {
      const month = formatMonthHeader(item.createdAt);
      const list = groups.get(month) || [];
      list.push(item);
      groups.set(month, list);
    });
    return Array.from(groups.entries()).map(([title, items]) => ({
      title,
      data:
        mediaTab === 'photo' || mediaTab === 'video'
          ? chunkIntoRows(items, 3).map((row, idx) => ({ key: `${title}_${idx}`, row }))
          : items.map((item) => ({ key: item.id, row: [item] })),
    }));
  }, [allGalleryItems, mediaTab]);

  const photoGalleryItems = useMemo(
    () => allGalleryItems.filter((item) => item.type === 'photo'),
    [allGalleryItems]
  );

  const openPhotoPreviewById = (id: string) => {
    const idx = photoGalleryItems.findIndex((p) => p.id === id);
    setPreviewHeaderVisible(true);
    setPreviewIndex(idx >= 0 ? idx : 0);
  };

  const activePreviewItem =
    previewIndex !== null ? photoGalleryItems[previewIndex] || null : null;

  const handleOpenMemberChat = async (peer: ChurchMemberContact) => {
    if (!myUid || peer.uid === myUid) return;
    try {
      const directRoomId = await rhemaChatService.ensureDirectRoom(
        churchId,
        { uid: myUid, name: myName, photoUrl: myPhoto },
        peer
      );
      navigation.navigate('RhemaChatRoom', {
        roomId: directRoomId,
        roomType: 'direct',
        title: peer.name,
        avatarUrl: peer.photoUrl,
        peerUid: peer.uid,
        peerPhone: peer.phone || '',
      });
    } catch (err: any) {
      Alert.alert('Chat Error', err?.message || 'Unable to open chat with member.');
    }
  };

  const handleSaveInfo = async () => {
    if (!editName.trim() || !room) return;
    setSavingInfo(true);
    try {
      let avatarUrl = editAvatarUri;
      if (editAvatarUri && !editAvatarUri.startsWith('http')) {
        avatarUrl = await rhemaChatMediaService.uploadGroupAvatar(
          churchId,
          roomId,
          editAvatarUri
        );
      }
      await rhemaGroupService.updateGroupInfo({
        churchId,
        roomId,
        actorUid: myUid,
        actorName: myName,
        name: editName.trim(),
        description: editDesc.trim(),
        avatarUrl,
        category: room.meta.category,
        participantUids,
      });
      setEditModalOpen(false);
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update group details.');
    } finally {
      setSavingInfo(false);
    }
  };

  const handleAddSelectedMembers = async () => {
    if (!room) return;
    const toAdd = nonMemberContacts
      .filter((m) => addSelection[m.uid])
      .map((m) => ({ uid: m.uid, name: m.name }));
    if (toAdd.length === 0) return;
    try {
      await rhemaGroupService.addMembers({
        churchId,
        roomId,
        actorUid: myUid,
        actorName: myName,
        roomTitle: room.meta.name,
        roomAvatar: room.meta.avatarUrl,
        category: room.meta.category,
        existingParticipantUids: participantUids,
        newMembers: toAdd,
      });
      setAddSelection({});
      setAddModalOpen(false);
    } catch (err: any) {
      Alert.alert('Add Failed', err?.message || 'Unable to add members.');
    }
  };

  const handleLeaveGroup = () => {
    if (!room) return;
    Alert.alert('Leave Group', `Are you sure you want to leave "${room.meta.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          try {
            await rhemaGroupService.leaveGroup({
              churchId,
              roomId,
              myUid,
              myName,
              roomTitle: room.meta.name,
              roomAvatar: room.meta.avatarUrl,
              category: room.meta.category,
              existingParticipantUids: participantUids,
              existingAdminUids: adminUids,
            });
            navigation.popToTop();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Could not leave group.');
          }
        },
      },
    ]);
  };

  const topPad = Math.max(insets.top + 6, Platform.OS === 'ios' ? 50 : 32);
  const surfaceBg = palette.isDark ? '#111B21' : '#FFFFFF';
  const dividerColor = palette.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9';
  const actionCircleBg = palette.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9';

  if (!room) {
    return (
      <View style={[styles.center, { backgroundColor: surfaceBg }]}>
        <ActivityIndicator size="large" color={palette.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: surfaceBg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />

      {/* Top Header */}
      <View style={[styles.header, { paddingTop: topPad }]}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ArrowLeft size={22} color={palette.text} />
        </TouchableOpacity>
        {showCompactHeader ? (
          <View style={styles.compactTitleWrap}>
            <AvatarWithStatus
              uri={room.meta.avatarUrl}
              name={room.meta.name}
              size={30}
              isGroup
            />
            <Text
              style={[styles.compactTitle, { color: palette.text, fontFamily }]}
              numberOfLines={1}
            >
              {room.meta.name}
            </Text>
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {canEditInfo ? (
          <TouchableOpacity style={styles.iconBtn} onPress={() => setEditModalOpen(true)}>
            <Edit3 size={19} color={palette.text} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Scrollable Stacked Sections */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => {
          setShowCompactHeader(e.nativeEvent.contentOffset.y > 190);
        }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        {/* 0: Centered Group Profile Header */}
        <View style={styles.profileSection}>
          <AvatarWithStatus
            uri={room.meta.avatarUrl}
            name={room.meta.name}
            size={112}
            isGroup
            dotBorderColor={surfaceBg}
          />
          <Text
            style={[
              styles.groupName,
              { color: palette.text, fontFamily, fontSize: scaleFont(23) },
            ]}
          >
            {room.meta.name}
          </Text>
          <Text style={[styles.groupMeta, { color: palette.textSecondary, fontFamily }]}>
            {room.meta.category === 'team' ? 'Ministry Team' : 'Group'} · {participantUids.length}{' '}
            members
          </Text>
          {room.meta.description ? (
            <Text style={[styles.groupDesc, { color: palette.textSecondary, fontFamily }]}>
              {room.meta.description}
            </Text>
          ) : canEditInfo ? (
            <TouchableOpacity onPress={() => setEditModalOpen(true)} activeOpacity={0.7}>
              <Text style={[styles.addDescLink, { fontFamily }]}>Add group description</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.actionItem}
              onPress={() =>
                navigation.navigate('RhemaChatRoom', {
                  roomId,
                  roomType: 'group',
                  title: room.meta.name,
                  avatarUrl: room.meta.avatarUrl,
                  openSearch: true,
                })
              }
              activeOpacity={0.78}
            >
              <View style={[styles.actionCircle, { backgroundColor: actionCircleBg }]}>
                <Search size={20} color={palette.text} />
              </View>
              <Text style={[styles.actionLabel, { color: palette.text, fontFamily }]}>
                Search
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Divider */}
        <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />

        {/* Section 1 — Members */}
        <View style={styles.sectionBlock}>
          <Text style={[styles.sideHeading, { color: palette.text, fontFamily }]}>
            Members
          </Text>
          <View style={styles.membersHeader}>
            <Text style={[styles.membersCount, { color: palette.textSecondary, fontFamily }]}>
              {participantContacts.length} members
            </Text>
            <View style={styles.membersHeaderActions}>
              {canAddMembers ? (
                <TouchableOpacity onPress={() => setAddModalOpen(true)} style={styles.smallIconBtn}>
                  <UserPlus size={19} color={palette.textSecondary} />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => {
                  setMemberSearchOpen((v) => !v);
                  if (memberSearchOpen) setMemberSearch('');
                }}
                style={styles.smallIconBtn}
              >
                <Search size={19} color={palette.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {memberSearchOpen ? (
            <View style={styles.memberSearchWrap}>
              <TextInput
                style={[
                  styles.memberSearchInput,
                  { backgroundColor: actionCircleBg, color: palette.text, fontFamily },
                ]}
                placeholder="Search members..."
                placeholderTextColor={palette.inputPlaceholder}
                value={memberSearch}
                onChangeText={setMemberSearch}
                autoFocus
              />
            </View>
          ) : null}

          {filteredParticipants.map((p) => {
            const isGroupAdmin = Boolean(room.admins?.[p.uid]);
            const isMe = p.uid === myUid;
            return (
              <TouchableOpacity
                key={p.uid}
                style={styles.partRow}
                onPress={() => {
                  if (!isMe) handleOpenMemberChat(p);
                }}
                onLongPress={() => {
                  if (!isMe && amAdmin) setSelectedParticipant(p);
                }}
                activeOpacity={isMe ? 1 : 0.75}
              >
                <AvatarWithStatus
                  uri={p.photoUrl}
                  name={p.name}
                  size={46}
                  dotBorderColor={surfaceBg}
                />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.partName, { color: palette.text, fontFamily }]}>
                    {p.name}
                  </Text>
                  <Text
                    style={[styles.partSub, { color: palette.textSecondary, fontFamily }]}
                    numberOfLines={1}
                  >
                    {p.city || p.userType || 'Rhema Member'}
                  </Text>
                </View>
                {isGroupAdmin ? (
                  <View
                    style={[
                      styles.adminPill,
                      {
                        backgroundColor: palette.isDark
                          ? 'rgba(22,163,74,0.22)'
                          : '#DCFCE7',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.adminPillTxt,
                        { color: palette.isDark ? '#4ADE80' : '#15803D' },
                      ]}
                    >
                      Group Admin
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />

        {/* Section 2 — Media */}
        <View style={styles.mediaSection}>
          <Text style={[styles.sideHeading, { color: palette.text, fontFamily, marginBottom: 6 }]}>
            Media
          </Text>
          <TouchableOpacity
            style={styles.mediaHeader}
            onPress={() => setAllMediaOpen(true)}
            activeOpacity={0.7}
          >
            <Text style={[styles.mediaTitle, { color: palette.textSecondary, fontFamily }]}>
              Media, links and docs
            </Text>
            <View style={styles.mediaHeaderRight}>
              <Text style={[styles.mediaCount, { color: palette.textSecondary, fontFamily }]}>
                {allGalleryItems.length}
              </Text>
              <ChevronRight size={17} color={palette.textSecondary} />
            </View>
          </TouchableOpacity>

          {stripItems.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.mediaStrip}
            >
              {stripItems.slice(0, 20).map((item) => {
                const isImage = item.msgType === 'image' || item.msgType === 'image_group';
                const isAudio = item.msgType === 'audio';
                const isVideo = item.msgType === 'video';
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.mediaThumbBox, { backgroundColor: actionCircleBg }]}
                    onPress={() => {
                      if (isImage && item.attachment.url) {
                        openPhotoPreviewById(item.id);
                      } else if (item.msgType === 'document' && item.attachment.url) {
                        setDocViewer({
                          url: item.attachment.url,
                          name: item.attachment.fileName || 'Document',
                          mimeType: item.attachment.mimeType,
                        });
                      } else if (item.attachment.url) {
                        Linking.openURL(item.attachment.url).catch(() => {});
                      }
                    }}
                    activeOpacity={0.85}
                  >
                    {isImage ? (
                      <Image
                        source={{ uri: item.attachment.url }}
                        style={styles.mediaThumbImg}
                        resizeMode="cover"
                      />
                    ) : isAudio ? (
                      <View style={styles.audioThumbTile}>
                        <Headphones size={34} color="#FFFFFF" />
                        <Text style={styles.audioThumbDur}>
                          {formatAudioDuration(item.attachment.durationMs)}
                        </Text>
                      </View>
                    ) : isVideo ? (
                      <View style={styles.videoThumbTile}>
                        <Play size={24} color="#FFFFFF" fill="#FFFFFF" />
                      </View>
                    ) : (
                      <View style={styles.docThumbTile}>
                        <FileText size={24} color={palette.accent} />
                        <Text
                          style={[styles.docThumbLabel, { color: palette.textSecondary }]}
                          numberOfLines={1}
                        >
                          {item.attachment.fileName || 'Doc'}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : (
            <Text style={[styles.emptyTxt, { color: palette.textMuted }]}>
              No shared media yet
            </Text>
          )}
        </View>

        <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />

        {/* Section 3 — Settings (only original settings: Mute, Admin Permissions, Leave Group) */}
        <View style={styles.sectionBlock}>
          <Text style={[styles.sideHeading, { color: palette.text, fontFamily }]}>
            Settings
          </Text>

          <View style={styles.settingRow}>
            <View style={styles.switchLeft}>
              <BellOff size={19} color={palette.textSecondary} />
              <Text style={[styles.rowTxt, { color: palette.text, fontFamily }]}>
                Mute Notifications
              </Text>
            </View>
            <Switch
              value={isMuted}
              onValueChange={(val) =>
                rhemaChatService.setInboxFlag(churchId, myUid, roomId, { isMuted: val })
              }
              trackColor={{ false: '#CBD5E1', true: palette.accent }}
            />
          </View>

          {amAdmin ? (
            <View style={[styles.permSection, { borderTopColor: dividerColor }]}>
              <Text style={[styles.sectionLabel, { color: palette.textSecondary }]}>
                GROUP PERMISSIONS (ADMIN)
              </Text>

              <View style={styles.permRow}>
                <Text style={[styles.permTxt, { color: palette.text, fontFamily }]}>
                  Only Admins Can Send Messages
                </Text>
                <Switch
                  value={room.meta.onlyAdminsCanSend}
                  onValueChange={(v) =>
                    rhemaGroupService.updateGroupPermissions({
                      churchId,
                      roomId,
                      actorUid: myUid,
                      actorName: myName,
                      roomTitle: room.meta.name,
                      roomAvatar: room.meta.avatarUrl,
                      category: room.meta.category,
                      participantUids,
                      onlyAdminsCanSend: v,
                      onlyAdminsCanEditInfo: room.meta.onlyAdminsCanEditInfo,
                      onlyAdminsCanAddMembers: room.meta.onlyAdminsCanAddMembers,
                    })
                  }
                  trackColor={{ false: '#CBD5E1', true: palette.accent }}
                />
              </View>

              <View style={styles.permRow}>
                <Text style={[styles.permTxt, { color: palette.text, fontFamily }]}>
                  Only Admins Can Edit Group Info
                </Text>
                <Switch
                  value={room.meta.onlyAdminsCanEditInfo}
                  onValueChange={(v) =>
                    rhemaGroupService.updateGroupPermissions({
                      churchId,
                      roomId,
                      actorUid: myUid,
                      actorName: myName,
                      roomTitle: room.meta.name,
                      roomAvatar: room.meta.avatarUrl,
                      category: room.meta.category,
                      participantUids,
                      onlyAdminsCanSend: room.meta.onlyAdminsCanSend,
                      onlyAdminsCanEditInfo: v,
                      onlyAdminsCanAddMembers: room.meta.onlyAdminsCanAddMembers,
                    })
                  }
                  trackColor={{ false: '#CBD5E1', true: palette.accent }}
                />
              </View>

              <View style={styles.permRow}>
                <Text style={[styles.permTxt, { color: palette.text, fontFamily }]}>
                  Only Admins Can Add Members
                </Text>
                <Switch
                  value={room.meta.onlyAdminsCanAddMembers}
                  onValueChange={(v) =>
                    rhemaGroupService.updateGroupPermissions({
                      churchId,
                      roomId,
                      actorUid: myUid,
                      actorName: myName,
                      roomTitle: room.meta.name,
                      roomAvatar: room.meta.avatarUrl,
                      category: room.meta.category,
                      participantUids,
                      onlyAdminsCanSend: room.meta.onlyAdminsCanSend,
                      onlyAdminsCanEditInfo: room.meta.onlyAdminsCanEditInfo,
                      onlyAdminsCanAddMembers: v,
                    })
                  }
                  trackColor={{ false: '#CBD5E1', true: palette.accent }}
                />
              </View>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.leaveRow, { borderTopColor: dividerColor }]}
            onPress={handleLeaveGroup}
            activeOpacity={0.75}
          >
            <LogOut size={19} color={palette.danger} />
            <Text style={[styles.leaveTxt, { color: palette.danger, fontFamily }]}>
              Leave Group
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* All Media Modal (Photos, Videos, Docs, Links) */}
      <Modal
        visible={allMediaOpen}
        animationType="slide"
        onRequestClose={() => setAllMediaOpen(false)}
      >
        <View style={[styles.allMediaRoot, { backgroundColor: surfaceBg }]}>
          <View style={[styles.allMediaHeader, { paddingTop: topPad }]}>
            <TouchableOpacity
              onPress={() => setAllMediaOpen(false)}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <ArrowLeft size={22} color={palette.text} />
            </TouchableOpacity>
            <Text style={[styles.allMediaTitle, { color: palette.text, fontFamily }]}>
              All media
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabsScroll}
            contentContainerStyle={styles.tabsRow}
          >
            {(
              [
                { key: 'photo', label: 'Photos', Icon: ImageIcon },
                { key: 'video', label: 'Videos', Icon: VideoIcon },
                { key: 'doc', label: 'Docs', Icon: FileText },
                { key: 'link', label: 'Links', Icon: LinkIcon },
              ] as { key: MediaTab; label: string; Icon: any }[]
            ).map((tab) => {
              const active = mediaTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.mediaTabPill,
                    {
                      backgroundColor: active
                        ? palette.isDark
                          ? 'rgba(22, 163, 74, 0.28)'
                          : '#DCFCE7'
                        : actionCircleBg,
                      borderColor: active
                        ? '#16A34A'
                        : palette.isDark
                        ? 'rgba(255,255,255,0.12)'
                        : '#E2E8F0',
                    },
                  ]}
                  onPress={() => setMediaTab(tab.key)}
                  activeOpacity={0.8}
                >
                  <tab.Icon
                    size={15}
                    color={active ? (palette.isDark ? '#4ADE80' : '#15803D') : palette.textSecondary}
                  />
                  <Text
                    style={[
                      styles.mediaTabLabel,
                      {
                        color: active ? (palette.isDark ? '#4ADE80' : '#15803D') : palette.text,
                        fontFamily,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <SectionList
            sections={activeMediaSections}
            keyExtractor={(item) => item.key}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            ListEmptyComponent={
              <View style={styles.emptyTabBox}>
                <Text style={[styles.emptyTabTxt, { color: palette.textMuted, fontFamily }]}>
                  No{' '}
                  {mediaTab === 'photo'
                    ? 'photos'
                    : mediaTab === 'video'
                    ? 'videos'
                    : mediaTab === 'doc'
                    ? 'documents'
                    : 'links'}{' '}
                  shared yet
                </Text>
              </View>
            }
            renderSectionHeader={({ section }) => (
              <Text style={[styles.monthHeader, { color: palette.textSecondary, fontFamily }]}>
                {section.title}
              </Text>
            )}
            renderItem={({ item }) => {
              if (mediaTab === 'photo' || mediaTab === 'video') {
                return (
                  <View style={styles.gridRow}>
                    {item.row.map((media) => (
                      <TouchableOpacity
                        key={media.id}
                        style={[styles.gridCell, { backgroundColor: actionCircleBg }]}
                        onPress={() => {
                          if (media.type === 'photo') {
                            openPhotoPreviewById(media.id);
                          } else {
                            Linking.openURL(media.url).catch(() => {});
                          }
                        }}
                        activeOpacity={0.85}
                      >
                        {media.type === 'photo' ? (
                          <Image
                            source={{ uri: media.url }}
                            style={styles.gridImg}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={styles.gridVideoPlaceholder}>
                            <Play size={22} color="#FFFFFF" fill="#FFFFFF" />
                          </View>
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                );
              }

              const single = item.row[0];
              return (
                <TouchableOpacity
                  style={[styles.docLinkRow, { borderBottomColor: dividerColor }]}
                  onPress={() => {
                    if (single.type === 'doc') {
                      setAllMediaOpen(false);
                      setDocViewer({
                        url: single.url,
                        name: single.fileName || 'Document',
                        mimeType: single.mimeType,
                      });
                    } else {
                      Linking.openURL(single.url).catch(() => {});
                    }
                  }}
                  activeOpacity={0.75}
                >
                  <View style={[styles.docLinkIcon, { backgroundColor: actionCircleBg }]}>
                    {single.type === 'doc' ? (
                      <FileText size={18} color={palette.accent} />
                    ) : (
                      <ExternalLink size={18} color={palette.accent} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.docLinkTitle, { color: palette.text, fontFamily }]}
                      numberOfLines={1}
                    >
                      {single.fileName || single.url}
                    </Text>
                    <Text style={[styles.docLinkDate, { color: palette.textSecondary }]}>
                      {formatViewerDate(single.createdAt)}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </Modal>

      {/* Edit Group Info Modal */}
      <Modal
        visible={editModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setEditModalOpen(false)}>
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: palette.surface, borderColor: palette.glassBorder },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.text, fontFamily }]}>
              Edit Group Details
            </Text>
            <TouchableOpacity
              style={styles.editAvatarBtn}
              onPress={async () => {
                const picked = await rhemaChatMediaService.pickImages(false);
                if (picked[0]?.uri) setEditAvatarUri(picked[0].uri);
              }}
            >
              <AvatarWithStatus
                uri={editAvatarUri}
                name={editName}
                size={68}
                isGroup
                dotBorderColor={palette.surface}
              />
              <View style={[styles.camBadge, { backgroundColor: palette.accent }]}>
                <Camera size={13} color="#FFFFFF" />
              </View>
            </TouchableOpacity>

            <TextInput
              style={[
                styles.modalInput,
                {
                  color: palette.text,
                  borderColor: palette.glassBorder,
                  backgroundColor: palette.inputBg,
                },
              ]}
              placeholder="Group name"
              placeholderTextColor={palette.inputPlaceholder}
              value={editName}
              onChangeText={setEditName}
            />
            <TextInput
              style={[
                styles.modalInput,
                {
                  color: palette.text,
                  borderColor: palette.glassBorder,
                  backgroundColor: palette.inputBg,
                  minHeight: 72,
                  textAlignVertical: 'top',
                },
              ]}
              placeholder="Group description"
              placeholderTextColor={palette.inputPlaceholder}
              value={editDesc}
              onChangeText={setEditDesc}
              multiline
            />

            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setEditModalOpen(false)} style={styles.cancelBtn}>
                <Text style={{ color: palette.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: palette.accent }]}
                onPress={handleSaveInfo}
                disabled={savingInfo}
              >
                {savingInfo ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add Members Modal */}
      <Modal
        visible={addModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAddModalOpen(false)}
      >
        <View style={styles.addModalRoot}>
          <View
            style={[
              styles.addModalSheet,
              { backgroundColor: palette.surface, borderColor: palette.glassBorder },
            ]}
          >
            <View style={styles.addHeader}>
              <Text style={[styles.modalTitle, { color: palette.text, marginBottom: 0 }]}>
                Add Rhema Members
              </Text>
              <TouchableOpacity onPress={() => setAddModalOpen(false)}>
                <X size={20} color={palette.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }}>
              {nonMemberContacts.length === 0 ? (
                <Text style={{ color: palette.textMuted, paddingVertical: 20 }}>
                  All active Rhema members are already in this group.
                </Text>
              ) : (
                nonMemberContacts.map((m) => {
                  const sel = Boolean(addSelection[m.uid]);
                  return (
                    <TouchableOpacity
                      key={m.uid}
                      style={styles.partRow}
                      onPress={() =>
                        setAddSelection((prev) => ({ ...prev, [m.uid]: !prev[m.uid] }))
                      }
                    >
                      <AvatarWithStatus uri={m.photoUrl} name={m.name} size={40} />
                      <Text
                        style={{ color: palette.text, flex: 1, marginLeft: 12, fontWeight: '600' }}
                      >
                        {m.name}
                      </Text>
                      <View
                        style={[
                          styles.checkBox,
                          {
                            borderColor: sel ? palette.accent : palette.glassBorder,
                            backgroundColor: sel ? palette.accent : 'transparent',
                          },
                        ]}
                      >
                        {sel ? <Check size={13} color="#FFFFFF" strokeWidth={3} /> : null}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              style={[
                styles.saveBtn,
                { backgroundColor: palette.accent, marginTop: 12, alignItems: 'center' },
              ]}
              onPress={handleAddSelectedMembers}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Add Selected Members</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Participant Admin Action Modal (long-press) */}
      <Modal
        visible={Boolean(selectedParticipant)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedParticipant(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedParticipant(null)}>
          {selectedParticipant ? (
            <View
              style={[
                styles.modalCard,
                { backgroundColor: palette.surface, borderColor: palette.glassBorder },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text, fontFamily }]}>
                {selectedParticipant.name}
              </Text>

              <TouchableOpacity
                style={styles.actionItemRow}
                onPress={() => {
                  const isTargetAdmin = Boolean(room.admins?.[selectedParticipant.uid]);
                  const p = selectedParticipant;
                  setSelectedParticipant(null);
                  rhemaGroupService.setMemberAdminRole({
                    churchId,
                    roomId,
                    actorUid: myUid,
                    actorName: myName,
                    roomTitle: room.meta.name,
                    roomAvatar: room.meta.avatarUrl,
                    category: room.meta.category,
                    participantUids,
                    existingAdminUids: adminUids,
                    targetUid: p.uid,
                    targetName: p.name,
                    makeAdmin: !isTargetAdmin,
                  });
                }}
              >
                <Text style={{ color: palette.text, fontSize: 15, fontWeight: '600' }}>
                  {room.admins?.[selectedParticipant.uid]
                    ? 'Dismiss as Group Admin'
                    : 'Make Group Admin'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionItemRow}
                onPress={() => {
                  const p = selectedParticipant;
                  setSelectedParticipant(null);
                  Alert.alert('Remove Member', `Remove ${p.name} from this group?`, [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Remove',
                      style: 'destructive',
                      onPress: () =>
                        rhemaGroupService.removeMember({
                          churchId,
                          roomId,
                          actorUid: myUid,
                          actorName: myName,
                          roomTitle: room.meta.name,
                          roomAvatar: room.meta.avatarUrl,
                          category: room.meta.category,
                          existingParticipantUids: participantUids,
                          existingAdminUids: adminUids,
                          targetUid: p.uid,
                          targetName: p.name,
                        }),
                    },
                  ]);
                }}
              >
                <Text style={{ color: palette.danger, fontSize: 15, fontWeight: '600' }}>
                  Remove from Group
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </Pressable>
      </Modal>

      {/* Fullscreen Swipeable Photo Preview (tap image to toggle top header) */}
      <Modal
        visible={previewIndex !== null && photoGalleryItems.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewIndex(null)}
      >
        <View style={styles.previewOverlay}>
          {previewHeaderVisible && activePreviewItem ? (
            <View style={[styles.previewTopBar, { paddingTop: topPad }]}>
              <TouchableOpacity onPress={() => setPreviewIndex(null)} style={styles.iconBtn}>
                <ArrowLeft size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.previewSender} numberOfLines={1}>
                  {activePreviewItem.senderName}
                </Text>
                <Text style={styles.previewDate} numberOfLines={1}>
                  {formatViewerDate(activePreviewItem.createdAt)}
                </Text>
              </View>
              <TouchableOpacity
                onPress={async () => {
                  const ok = await rhemaChatMediaService.saveImageToGallery(activePreviewItem.url);
                  if (ok) {
                    if (saveToastTimerRef.current) clearTimeout(saveToastTimerRef.current);
                    setSaveToastVisible(true);
                    saveToastTimerRef.current = setTimeout(() => setSaveToastVisible(false), 2200);
                  }
                }}
                style={styles.iconBtn}
              >
                <Download size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const msg = activePreviewItem.sourceMsg;
                  setPreviewIndex(null);
                  setAllMediaOpen(false);
                  navigation.navigate('ForwardMessage', { message: msg });
                }}
                style={[styles.iconBtn, { marginLeft: 6 }]}
              >
                <CornerUpRight size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : null}

          {previewIndex !== null ? (
            <FlatList
              data={photoGalleryItems}
              keyExtractor={(item) => item.id}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={previewIndex}
              getItemLayout={(_, index) => ({
                length: SCREEN_WIDTH,
                offset: SCREEN_WIDTH * index,
                index,
              })}
              onMomentumScrollEnd={(e) => {
                const nextIdx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
                if (nextIdx >= 0 && nextIdx < photoGalleryItems.length) {
                  setPreviewIndex(nextIdx);
                }
              }}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.previewSlide}
                  onPress={() => setPreviewHeaderVisible((v) => !v)}
                >
                  <Image source={{ uri: item.url }} style={styles.previewImg} resizeMode="contain" />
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

      <InAppDocumentViewerModal
        visible={Boolean(docViewer)}
        doc={docViewer}
        onClose={() => setDocViewer(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  iconBtn: {
    padding: 6,
  },
  compactTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginLeft: 8,
  },
  compactTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  profileSection: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
  },
  groupName: { fontWeight: '700', marginTop: 12, textAlign: 'center' },
  groupMeta: { fontSize: 14.5, marginTop: 4 },
  groupDesc: { fontSize: 13.5, textAlign: 'center', marginTop: 8, lineHeight: 19 },
  addDescLink: {
    color: '#16A34A',
    fontSize: 14.5,
    fontWeight: '600',
    marginTop: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  actionItem: {
    alignItems: 'center',
    gap: 6,
  },
  actionCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  sectionDivider: {
    height: 8,
    width: '100%',
  },
  sideHeading: {
    fontSize: 16,
    fontWeight: '700',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 4,
  },
  sectionBlock: {
    paddingTop: 8,
    paddingBottom: 8,
  },
  membersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  membersCount: {
    fontSize: 14,
    fontWeight: '500',
  },
  membersHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  smallIconBtn: {
    padding: 4,
  },
  memberSearchWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  memberSearchInput: {
    borderRadius: 18,
    paddingHorizontal: 14,
    height: 38,
    fontSize: 14,
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  partName: { fontSize: 15.5, fontWeight: '600' },
  partSub: { fontSize: 13, marginTop: 2 },
  adminPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  adminPillTxt: { fontSize: 11.5, fontWeight: '600' },
  mediaSection: {
    paddingVertical: 14,
  },
  mediaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  mediaTitle: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  mediaHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mediaCount: {
    fontSize: 14,
    fontWeight: '500',
  },
  mediaStrip: {
    paddingHorizontal: 18,
    gap: 6,
  },
  mediaThumbBox: {
    width: 96,
    height: 96,
    borderRadius: 6,
    overflow: 'hidden',
  },
  mediaThumbImg: {
    width: '100%',
    height: '100%',
  },
  audioThumbTile: {
    flex: 1,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  audioThumbDur: {
    position: 'absolute',
    right: 6,
    bottom: 5,
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  videoThumbTile: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docThumbTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 4,
  },
  docThumbLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyTxt: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  settingsHeading: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 4,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  switchLeft: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowTxt: { fontSize: 15.5, fontWeight: '500' },
  permSection: {
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  permTxt: { fontSize: 14.5, fontWeight: '500', flex: 1, paddingRight: 10 },
  leaveRow: {
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginTop: 6,
  },
  leaveTxt: { fontSize: 15.5, fontWeight: '700' },
  allMediaRoot: { flex: 1 },
  allMediaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 12,
  },
  allMediaTitle: { fontSize: 20, fontWeight: '700' },
  tabsScroll: { maxHeight: 46, marginBottom: 6 },
  tabsRow: { paddingHorizontal: 14, gap: 8, alignItems: 'center' },
  mediaTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  mediaTabLabel: { fontSize: 13.5, fontWeight: '600' },
  monthHeader: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 8,
  },
  gridRow: {
    flexDirection: 'row',
    paddingHorizontal: 2,
    gap: 2,
    marginBottom: 2,
  },
  gridCell: { width: '33%', aspectRatio: 1, overflow: 'hidden' },
  gridImg: { width: '100%', height: '100%' },
  gridVideoPlaceholder: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  docLinkIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docLinkTitle: { fontSize: 14.5, fontWeight: '600' },
  docLinkDate: { fontSize: 12, marginTop: 2 },
  emptyTabBox: { paddingTop: 80, alignItems: 'center' },
  emptyTabTxt: { fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', marginBottom: 14 },
  editAvatarBtn: { alignSelf: 'center', position: 'relative', marginBottom: 16 },
  camBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
    marginBottom: 12,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 4,
  },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  saveBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  addModalRoot: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  addModalSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    padding: 20,
  },
  addHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionItemRow: { paddingVertical: 12 },
  previewOverlay: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  previewSender: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  previewDate: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 1 },
  previewSlide: {
    width: SCREEN_WIDTH,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewImg: {
    width: '100%',
    height: '82%',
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
});
