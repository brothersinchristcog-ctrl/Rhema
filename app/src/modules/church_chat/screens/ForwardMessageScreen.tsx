import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, Search, Send, X } from 'lucide-react-native';
import { useAuth } from '../../../context/AuthContext';
import { useChurch } from '../../../context/ChurchContext';
import { RHEMA_CHURCH_ID } from '../../../constants/ChurchConfig';
import { useChatTheme } from '../constants/useChatTheme';
import { rhemaChatService } from '../services/rhemaChatService';
import { rhemaDirectoryService } from '../services/rhemaDirectoryService';
import { ChatInboxItem, ChatMessage, ChurchMemberContact } from '../types/chat';
import AvatarWithStatus from '../components/AvatarWithStatus';
import {
  getInstantMemory,
  makeScopedCacheKey,
  readInstantCache,
  writeInstantCache,
} from '../../../utils/instantCache';

type ForwardTarget =
  | { kind: 'room'; key: string; title: string; room: ChatInboxItem }
  | { kind: 'member'; key: string; title: string; member: ChurchMemberContact };

export default function ForwardMessageScreen({ navigation, route }: any) {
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
  const messagesToForward: ChatMessage[] = useMemo(() => {
    if (Array.isArray(route?.params?.messages) && route.params.messages.length > 0) {
      return [...route.params.messages]
        .filter((m: ChatMessage) => m && !m.deletedForEveryone && m.type !== 'system')
        .sort((a: ChatMessage, b: ChatMessage) => a.createdAt - b.createdAt);
    }
    const single: ChatMessage | undefined = route?.params?.message;
    if (single && !single.deletedForEveryone && single.type !== 'system') {
      return [single];
    }
    return [];
  }, [route?.params?.messages, route?.params?.message]);

  const inboxCacheKey = useMemo(
    () => makeScopedCacheKey('church_chat_inbox_v1', churchId, myUid),
    [churchId, myUid]
  );
  const membersCacheKey = useMemo(
    () => makeScopedCacheKey('church_chat_members_v1', churchId, myUid),
    [churchId, myUid]
  );

  const [inbox, setInbox] = useState<ChatInboxItem[]>(
    () => getInstantMemory<ChatInboxItem[]>(inboxCacheKey) || []
  );
  const [members, setMembers] = useState<ChurchMemberContact[]>(
    () => getInstantMemory<ChurchMemberContact[]>(membersCacheKey) || []
  );
  const [selectedTargets, setSelectedTargets] = useState<Record<string, ForwardTarget>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;
    if (!getInstantMemory<ChurchMemberContact[]>(membersCacheKey)) {
      readInstantCache<ChurchMemberContact[]>(membersCacheKey).then((cached) => {
        if (active && cached?.data) setMembers(cached.data);
      });
    }
    const unsub = rhemaChatService.subscribeInbox(churchId, myUid, (items) => {
      if (!active) return;
      setInbox(items);
      writeInstantCache(inboxCacheKey, items).catch(() => {});
    });
    rhemaDirectoryService
      .getChurchMembers(churchId, myUid)
      .then((list) => {
        if (!active) return;
        setMembers(list);
        writeInstantCache(membersCacheKey, list).catch(() => {});
      })
      .catch(() => {});
    return () => {
      active = false;
      unsub();
    };
  }, [churchId, myUid, inboxCacheKey, membersCacheKey]);

  const filteredInbox = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inbox
      .filter((it) => !it.isArchived)
      .filter((it) => (!q ? true : it.title.toLowerCase().includes(q)));
  }, [inbox, searchQuery]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const existingPeerUids = new Set(
      inbox.filter((it) => it.roomType === 'direct' && it.peerUid).map((it) => it.peerUid!)
    );
    return members
      .filter((m) => !existingPeerUids.has(m.uid))
      .filter((m) =>
        !q
          ? true
          : m.name.toLowerCase().includes(q) || (m.phone || '').toLowerCase().includes(q)
      );
  }, [members, inbox, searchQuery]);

  const toggleTarget = (target: ForwardTarget) => {
    setSelectedTargets((prev) => {
      const next = { ...prev };
      if (next[target.key]) delete next[target.key];
      else next[target.key] = target;
      return next;
    });
  };

  const handleForward = () => {
    const targets = Object.values(selectedTargets);
    if (messagesToForward.length === 0 || targets.length === 0) return;

    navigation.goBack();

    Promise.all(
      targets.map(async (target) => {
        if (target.kind === 'room') {
          const room = target.room;
          let participants = room.peerUid ? [myUid, room.peerUid] : [myUid];
          if (room.roomType === 'group') {
            const groupUids = await rhemaChatService.getRoomParticipantUids(churchId, room.roomId);
            if (groupUids.length > 0) participants = groupUids;
          }
          for (const msg of messagesToForward) {
            await rhemaChatService.sendMessage({
              churchId,
              roomId: room.roomId,
              roomType: room.roomType,
              roomTitle: room.title,
              roomAvatar: room.avatarUrl,
              category: room.category,
              participantUids: participants,
              senderUid: myUid,
              senderName: myName,
              senderAvatar: myPhoto,
              type: msg.type === 'system' ? 'text' : msg.type,
              text: msg.text,
              media: msg.media,
              forwarded: true,
            });
          }
        } else {
          const peer = target.member;
          const roomId = await rhemaChatService.ensureDirectRoom(
            churchId,
            { uid: myUid, name: myName, photoUrl: myPhoto },
            peer
          );
          for (const msg of messagesToForward) {
            await rhemaChatService.sendMessage({
              churchId,
              roomId,
              roomType: 'direct',
              roomTitle: peer.name,
              roomAvatar: peer.photoUrl,
              category: 'direct',
              participantUids: [myUid, peer.uid],
              senderUid: myUid,
              senderName: myName,
              senderAvatar: myPhoto,
              type: msg.type === 'system' ? 'text' : msg.type,
              text: msg.text,
              media: msg.media,
              forwarded: true,
            });
          }
        }
      })
    ).catch((err: any) => {
      if (err?.message === 'PIN_UNLOCK_REQUIRED') {
        Alert.alert(
          'Encrypted Chats Locked',
          'Please unlock your Chat Backup PIN from the Chats screen before forwarding messages.'
        );
      } else {
        Alert.alert('Forward Failed', err?.message || 'Unable to forward message.');
      }
    });
  };

  const selectedList = Object.values(selectedTargets);
  const selectedCount = selectedList.length;
  const topPad = Math.max(insets.top + 6, Platform.OS === 'ios' ? 50 : 32);
  const surfaceBg = palette.isDark ? '#111B21' : '#FFFFFF';
  const bottomBarBg = palette.isDark ? '#1F2C34' : '#F8FAFC';
  const borderCol = palette.isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0';
  const checkBorder = palette.isDark ? 'rgba(255,255,255,0.45)' : '#94A3B8';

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

        <View style={styles.headerCenter}>
          <Text
            style={[
              styles.title,
              { color: palette.text, fontFamily, fontSize: scaleFont(19) },
            ]}
          >
            Forward to...
          </Text>
          {selectedCount > 0 || messagesToForward.length > 1 ? (
            <Text style={[styles.subtitle, { color: palette.textSecondary, fontFamily }]}>
              {selectedCount > 0 && messagesToForward.length > 1
                ? `${selectedCount} selected · ${messagesToForward.length} messages`
                : selectedCount > 0
                ? `${selectedCount} selected`
                : `${messagesToForward.length} messages`}
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => {
            setSearchOpen((prev) => !prev);
            if (searchOpen) setSearchQuery('');
          }}
        >
          <Search size={20} color={palette.text} />
        </TouchableOpacity>
      </View>

      {searchOpen ? (
        <View style={[styles.searchWrap, { borderBottomColor: borderCol }]}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: palette.isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
              },
            ]}
          >
            <Search size={16} color={palette.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: palette.text, fontFamily }]}
              placeholder="Search name..."
              placeholderTextColor={palette.inputPlaceholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <X size={16} color={palette.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}

      <FlatList
        data={filteredInbox}
        keyExtractor={(it) => it.roomId}
        contentContainerStyle={{
          paddingBottom: selectedCount > 0 ? insets.bottom + 92 : insets.bottom + 24,
        }}
        ListHeaderComponent={
          filteredInbox.length > 0 ? (
            <Text style={[styles.section, { color: palette.textSecondary }]}>Recent chats</Text>
          ) : null
        }
        renderItem={({ item }) => {
          const key = `room_${item.roomId}`;
          const sel = Boolean(selectedTargets[key]);
          return (
            <TouchableOpacity
              style={styles.row}
              onPress={() =>
                toggleTarget({ kind: 'room', key, title: item.title, room: item })
              }
              activeOpacity={0.75}
            >
              <AvatarWithStatus
                uri={item.avatarUrl}
                name={item.title}
                size={46}
                isGroup={item.roomType === 'group'}
              />
              <View style={styles.rowInfo}>
                <Text style={[styles.rowName, { color: palette.text, fontFamily }]} numberOfLines={1}>
                  {item.title}
                </Text>
                {item.lastMessageText ? (
                  <Text
                    style={[styles.rowSub, { color: palette.textSecondary, fontFamily }]}
                    numberOfLines={1}
                  >
                    {item.lastMessageText}
                  </Text>
                ) : null}
              </View>
              <View
                style={[
                  styles.checkCircle,
                  {
                    borderColor: sel ? '#22C55E' : checkBorder,
                    backgroundColor: sel ? '#22C55E' : 'transparent',
                  },
                ]}
              >
                {sel ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
              </View>
            </TouchableOpacity>
          );
        }}
        ListFooterComponent={
          filteredMembers.length > 0 ? (
            <>
              <Text style={[styles.section, { color: palette.textSecondary, marginTop: 10 }]}>
                Church members
              </Text>
              {filteredMembers.map((m) => {
                const key = `member_${m.uid}`;
                const sel = Boolean(selectedTargets[key]);
                return (
                  <TouchableOpacity
                    key={m.uid}
                    style={styles.row}
                    onPress={() =>
                      toggleTarget({ kind: 'member', key, title: m.name, member: m })
                    }
                    activeOpacity={0.75}
                  >
                    <AvatarWithStatus uri={m.photoUrl} name={m.name} size={46} />
                    <View style={styles.rowInfo}>
                      <Text
                        style={[styles.rowName, { color: palette.text, fontFamily }]}
                        numberOfLines={1}
                      >
                        {m.name}
                      </Text>
                      <Text
                        style={[styles.rowSub, { color: palette.textSecondary, fontFamily }]}
                        numberOfLines={1}
                      >
                        {m.city || m.userType || 'Rhema Member'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.checkCircle,
                        {
                          borderColor: sel ? '#22C55E' : checkBorder,
                          backgroundColor: sel ? '#22C55E' : 'transparent',
                        },
                      ]}
                    >
                      {sel ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </>
          ) : null
        }
      />

      {/* Bottom Selected Recipients + Send Bar */}
      {selectedCount > 0 ? (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: bottomBarBg,
              borderTopColor: borderCol,
              paddingBottom: Math.max(insets.bottom + 10, 14),
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.selectedNamesScroll}
            contentContainerStyle={styles.selectedNamesContent}
          >
            <Text style={[styles.selectedNamesTxt, { color: palette.text, fontFamily }]}>
              {selectedList.map((t) => t.title).join(', ')}
            </Text>
          </ScrollView>
          <TouchableOpacity
            style={styles.bottomSendBtn}
            onPress={handleForward}
            activeOpacity={0.85}
          >
            <Send size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    marginLeft: 10,
  },
  title: {
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12.5,
    marginTop: 1,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 0,
  },
  section: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
  },
  rowName: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 13,
    marginTop: 2,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  selectedNamesScroll: {
    flex: 1,
  },
  selectedNamesContent: {
    alignItems: 'center',
    paddingRight: 8,
  },
  selectedNamesTxt: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  bottomSendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
