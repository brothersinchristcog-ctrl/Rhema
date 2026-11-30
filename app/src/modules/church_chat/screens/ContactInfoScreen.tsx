import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Archive,
  ArrowLeft,
  BellOff,
  Check,
  CornerUpRight,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Image as ImageIcon,
  Link as LinkIcon,
  Phone,
  Play,
  Search,
  ShieldBan,
  Video as VideoIcon,
} from 'lucide-react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
import { useAuth } from '../../../context/AuthContext';
import { useChurch } from '../../../context/ChurchContext';
import { RHEMA_CHURCH_ID } from '../../../constants/ChurchConfig';
import InAppDocumentViewerModal, {
  InAppDocumentViewerDoc,
} from '../../../components/InAppDocumentViewerModal';
import { useChatTheme } from '../constants/useChatTheme';
import { rhemaChatService } from '../services/rhemaChatService';
import { rhemaDirectoryService } from '../services/rhemaDirectoryService';
import { rhemaChatMediaService } from '../services/rhemaChatMediaService';
import {
  ChatBlockRecord,
  ChatMediaAttachment,
  ChatMessage,
  ChurchMemberContact,
} from '../types/chat';
import AvatarWithStatus from '../components/AvatarWithStatus';

interface MediaGalleryItem {
  id: string;
  url: string;
  fileName?: string;
  mimeType?: string;
  type: 'photo' | 'video' | 'doc' | 'link';
  createdAt: number;
  senderName: string;
  isMine: boolean;
  durationMs?: number;
  sourceMsg: ChatMessage;
}

type MediaTab = 'photo' | 'video' | 'doc' | 'link';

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

function chunkIntoRows<T>(arr: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    rows.push(arr.slice(i, i + size));
  }
  return rows;
}

export default function ContactInfoScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const { user, member } = useAuth();
  const { activeChurch } = useChurch();
  const { palette, fontFamily, scaleFont } = useChatTheme();

  const churchId = activeChurch?.id || RHEMA_CHURCH_ID;
  const myUid = user?.uid || '';
  const myName = member?.name || 'Rhema Member';

  const roomId: string = route?.params?.roomId || '';
  const peerUid: string = route?.params?.peerUid || '';
  const initialName: string = route?.params?.peerName || 'Rhema Member';
  const initialAvatar: string | null = route?.params?.peerAvatar || null;
  const initialPhone: string = route?.params?.peerPhone || '';

  const [peer, setPeer] = useState<ChurchMemberContact | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [isArchived, setIsArchived] = useState(false);
  const [blockedMap, setBlockedMap] = useState<Record<string, ChatBlockRecord>>({});
  const [allMediaOpen, setAllMediaOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState<MediaTab>('photo');
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [previewHeaderVisible, setPreviewHeaderVisible] = useState(true);
  const [saveToastVisible, setSaveToastVisible] = useState(false);
  const saveToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [docModal, setDocModal] = useState<InAppDocumentViewerDoc | null>(null);

  useEffect(() => {
    rhemaDirectoryService.getMemberByUid(churchId, peerUid).then(setPeer);
    const unsubMsgs = roomId
      ? rhemaChatService.subscribeRoomMessages(churchId, roomId, myUid, 150, (msgs) => {
          setMessages(msgs);
        })
      : () => {};
    const unsubInbox = rhemaChatService.subscribeInbox(churchId, myUid, (items) => {
      const found = items.find((i) => i.roomId === roomId);
      setIsMuted(Boolean(found?.isMuted));
      setIsArchived(Boolean(found?.isArchived));
    });
    const unsubBlocks = rhemaDirectoryService.subscribeBlockedUsers(
      churchId,
      myUid,
      setBlockedMap
    );

    return () => {
      unsubMsgs();
      unsubInbox();
      unsubBlocks();
    };
  }, [churchId, myUid, peerUid, roomId]);

  const { sharedMedia, allGalleryItems } = useMemo(() => {
    const stripItems: { attachment: ChatMediaAttachment; type: ChatMessage['type']; id: string; msg: ChatMessage }[] = [];
    const gallery: MediaGalleryItem[] = [];
    const urlRegex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;

    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.deletedForEveryone) continue;
      const isMine = m.senderUid === myUid;
      const senderLabel = isMine ? 'You' : m.senderName || initialName;

      if (m.media?.length && (m.type === 'image' || m.type === 'image_group' || m.type === 'video' || m.type === 'document')) {
        m.media.forEach((att, idx) => {
          stripItems.push({ attachment: att, type: m.type, id: `${m.id}_${idx}`, msg: m });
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
            isMine,
            durationMs: att.durationMs,
            sourceMsg: m,
          });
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
              isMine,
              sourceMsg: m,
            });
          });
        }
      }
    }
    return { sharedMedia: stripItems, allGalleryItems: gallery };
  }, [messages, myUid, initialName]);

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

  const displayName = peer?.name || initialName;
  const displayAvatar = peer?.photoUrl || initialAvatar;
  const displayPhone = peer?.phone || initialPhone;
  const isBlocked = Boolean(blockedMap[peerUid]);
  const topPad = Math.max(insets.top + 6, Platform.OS === 'ios' ? 50 : 32);

  const surfaceBg = palette.isDark ? '#111B21' : '#FFFFFF';
  const dividerColor = palette.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9';
  const actionCircleBg = palette.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9';

  const handleVoiceCall = () => {
    if (!displayPhone) {
      Alert.alert('No Phone Number', 'This member has not shared a phone number.');
      return;
    }
    Linking.openURL(`tel:${displayPhone}`).catch(() => {
      Alert.alert('Dialer Error', 'Could not open the phone dialer.');
    });
  };

  const handleSearchInChat = () => {
    navigation.navigate('RhemaChatRoom', {
      roomId,
      roomType: 'direct',
      title: displayName,
      avatarUrl: displayAvatar,
      peerUid,
      peerPhone: displayPhone,
      openSearch: true,
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: surfaceBg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />

      {/* Top Back Bar */}
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ArrowLeft size={22} color={palette.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 36 }}
      >
        {/* Centered Profile Header (WhatsApp style) */}
        <View style={styles.profileSection}>
          <AvatarWithStatus
            uri={displayAvatar}
            name={displayName}
            size={112}
            dotBorderColor={surfaceBg}
          />
          <Text
            style={[styles.name, { color: palette.text, fontFamily, fontSize: scaleFont(23) }]}
          >
            {displayName}
          </Text>
          <Text style={[styles.phoneTxt, { color: palette.textSecondary, fontFamily }]}>
            {displayPhone || peer?.userType || 'Rhema Member'}
          </Text>

          {/* Voice & Search Action Circles (no Video Call icon) */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.actionItem}
              onPress={handleVoiceCall}
              activeOpacity={0.78}
            >
              <View style={[styles.actionCircle, { backgroundColor: actionCircleBg }]}>
                <Phone size={20} color={palette.text} />
              </View>
              <Text style={[styles.actionLabel, { color: palette.text, fontFamily }]}>
                Voice
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionItem}
              onPress={handleSearchInChat}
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

        <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />

        {/* Media, links and docs */}
        <View style={styles.mediaSection}>
          <TouchableOpacity
            style={styles.mediaHeader}
            onPress={() => setAllMediaOpen(true)}
            activeOpacity={0.7}
          >
            <View style={styles.mediaHeaderLeft}>
              <ImageIcon size={18} color={palette.textSecondary} />
              <Text style={[styles.mediaTitle, { color: palette.text, fontFamily }]}>
                Media, links and docs
              </Text>
            </View>
            <Text style={[styles.mediaCount, { color: palette.textSecondary, fontFamily }]}>
              {allGalleryItems.length}
            </Text>
          </TouchableOpacity>

          {sharedMedia.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.mediaStrip}
            >
              {sharedMedia.slice(0, 20).map((item) => {
                const isImage = item.type === 'image' || item.type === 'image_group';
                const isVideo = item.type === 'video';
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.mediaThumbBox, { backgroundColor: actionCircleBg }]}
                    onPress={() => {
                      if (isImage && item.attachment.url) {
                        openPhotoPreviewById(item.id);
                      } else if (item.type === 'document' && item.attachment.url) {
                        setDocModal({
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
                    ) : isVideo ? (
                      <View style={styles.mediaDocTile}>
                        <VideoIcon size={24} color={palette.textSecondary} />
                        <Text
                          style={[styles.mediaDocLabel, { color: palette.textSecondary }]}
                          numberOfLines={1}
                        >
                          Video
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.mediaDocTile}>
                        <FileText size={24} color={palette.accent} />
                        <Text
                          style={[styles.mediaDocLabel, { color: palette.textSecondary }]}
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
            <Text style={[styles.noMediaTxt, { color: palette.textMuted, fontFamily }]}>
              No shared media yet
            </Text>
          )}
        </View>

        <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />

        {/* Preferences */}
        <View style={styles.listSection}>
          <View style={styles.listRow}>
            <View style={styles.rowLeft}>
              <BellOff size={19} color={palette.textSecondary} />
              <Text style={[styles.rowTxt, { color: palette.text, fontFamily }]}>
                Mute Notifications
              </Text>
            </View>
            <Switch
              value={isMuted}
              onValueChange={(v) =>
                rhemaChatService.setInboxFlag(churchId, myUid, roomId, { isMuted: v })
              }
              trackColor={{ false: '#CBD5E1', true: palette.accent }}
            />
          </View>

          <View style={styles.listRow}>
            <View style={styles.rowLeft}>
              <Archive size={19} color={palette.textSecondary} />
              <Text style={[styles.rowTxt, { color: palette.text, fontFamily }]}>
                Archive Conversation
              </Text>
            </View>
            <Switch
              value={isArchived}
              onValueChange={(v) =>
                rhemaChatService.setInboxFlag(churchId, myUid, roomId, { isArchived: v })
              }
              trackColor={{ false: '#CBD5E1', true: palette.accent }}
            />
          </View>
        </View>

        <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />

        {/* Block & Report */}
        <View style={styles.listSection}>
          <TouchableOpacity
            style={styles.actionListRow}
            onPress={() => {
              if (isBlocked) {
                rhemaDirectoryService.unblockMember(churchId, myUid, peerUid);
              } else {
                Alert.alert('Block Member', `Block ${displayName}?`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Block',
                    style: 'destructive',
                    onPress: () =>
                      rhemaDirectoryService.blockMember(churchId, myUid, {
                        uid: peerUid,
                        name: displayName,
                        photoUrl: displayAvatar,
                      }),
                  },
                ]);
              }
            }}
          >
            <ShieldBan size={19} color={palette.danger} />
            <Text style={[styles.actionTxt, { color: palette.danger, fontFamily }]}>
              {isBlocked ? `Unblock ${displayName}` : `Block ${displayName}`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionListRow}
            onPress={async () => {
              await rhemaDirectoryService.submitReport(churchId, myUid, myName, {
                reportedUid: peerUid,
                reportedName: displayName,
                roomId,
                reason: 'Reported from Contact Info',
              });
              Alert.alert('Reported', 'This report has been sent to Rhema Church Administrators.');
            }}
          >
            <Flag size={19} color={palette.danger} />
            <Text style={[styles.actionTxt, { color: palette.danger, fontFamily }]}>
              Report Member to Church Admin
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
        <View style={[styles.allMediaRoot, { backgroundColor: palette.isDark ? '#111B21' : '#FFFFFF' }]}>
          <View style={[styles.allMediaHeader, { paddingTop: topPad }]}>
            <TouchableOpacity
              onPress={() => setAllMediaOpen(false)}
              style={styles.backBtn}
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
                        : palette.isDark
                        ? 'rgba(255,255,255,0.06)'
                        : '#F1F5F9',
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
                  No {mediaTab === 'photo' ? 'photos' : mediaTab === 'video' ? 'videos' : mediaTab === 'doc' ? 'documents' : 'links'} shared yet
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
                          <Image source={{ uri: media.url }} style={styles.gridImg} resizeMode="cover" />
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
                      setDocModal({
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
                    <Text style={[styles.docLinkTitle, { color: palette.text, fontFamily }]} numberOfLines={1}>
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

      {/* Fullscreen Swipeable Image Preview */}
      <Modal
        visible={previewIndex !== null && photoGalleryItems.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewIndex(null)}
      >
        <View style={styles.previewOverlay}>
          {previewHeaderVisible && activePreviewItem ? (
            <View style={[styles.previewTopBar, { paddingTop: topPad }]}>
              <TouchableOpacity onPress={() => setPreviewIndex(null)} style={styles.backBtn}>
                <ArrowLeft size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.previewSender} numberOfLines={1}>
                  {activePreviewItem.senderName || displayName}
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
                style={styles.backBtn}
              >
                <Download size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const targetMsg = activePreviewItem.sourceMsg;
                  setPreviewIndex(null);
                  setAllMediaOpen(false);
                  navigation.navigate('ForwardMessage', { message: targetMsg });
                }}
                style={[styles.backBtn, { marginLeft: 6 }]}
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
        visible={Boolean(docModal)}
        doc={docModal}
        onClose={() => setDocModal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    padding: 6,
  },
  profileSection: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 22,
  },
  name: {
    fontWeight: '700',
    marginTop: 12,
  },
  phoneTxt: {
    fontSize: 15,
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
    marginTop: 20,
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
  mediaSection: {
    paddingVertical: 16,
  },
  mediaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  mediaHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mediaTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  mediaCount: {
    fontSize: 14,
    fontWeight: '500',
  },
  mediaStrip: {
    paddingHorizontal: 18,
    gap: 8,
  },
  mediaThumbBox: {
    width: 92,
    height: 92,
    borderRadius: 10,
    overflow: 'hidden',
  },
  mediaThumbImg: {
    width: '100%',
    height: '100%',
  },
  mediaDocTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 4,
  },
  mediaDocLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  noMediaTxt: {
    paddingHorizontal: 18,
    fontSize: 13,
  },
  listSection: {
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowTxt: {
    fontSize: 15,
    fontWeight: '500',
  },
  actionListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
  },
  actionTxt: {
    fontSize: 15,
    fontWeight: '600',
  },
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
  previewSender: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  previewDate: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    marginTop: 1,
  },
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
  allMediaRoot: {
    flex: 1,
  },
  allMediaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 12,
  },
  allMediaTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  tabsScroll: {
    maxHeight: 46,
    marginBottom: 6,
  },
  tabsRow: {
    paddingHorizontal: 14,
    gap: 8,
    alignItems: 'center',
  },
  mediaTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  mediaTabLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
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
  gridCell: {
    width: '33%',
    aspectRatio: 1,
    overflow: 'hidden',
  },
  gridImg: {
    width: '100%',
    height: '100%',
  },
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
  docLinkTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  docLinkDate: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyTabBox: {
    paddingTop: 80,
    alignItems: 'center',
  },
  emptyTabTxt: {
    fontSize: 14,
  },
});
