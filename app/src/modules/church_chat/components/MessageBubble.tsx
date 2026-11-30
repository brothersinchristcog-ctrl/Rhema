import React, { useRef } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Ban,
  Check,
  CornerUpRight,
  FileText,
  Play,
  Video as VideoIcon,
} from 'lucide-react-native';
import { ChatThemePalette } from '../constants/chatTheme';
import { ChatMediaAttachment, ChatMessage } from '../types/chat';
import ChatDeliveryTicks, { DeliveryTickStatus } from './ChatDeliveryTicks';
import FannedPhotoStack from './FannedPhotoStack';
import VoiceMessagePlayer from './VoiceMessagePlayer';

export function formatTime12h(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const h24 = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  return `${h24 % 12 || 12}:${min}${period}`;
}

interface MessageBubbleProps {
  message: ChatMessage;
  isMine: boolean;
  isGroup: boolean;
  showSenderName: boolean;
  showAvatar: boolean;
  showTimestampHeader: boolean;
  myUid: string;
  otherParticipantCount: number;
  readWatermarks?: Record<string, number>;
  palette: ChatThemePalette;
  fontFamily?: string;
  scaleFont: (s: number) => number;
  onLongPress: (msg: ChatMessage) => void;
  onSwipeReply: (msg: ChatMessage) => void;
  onPressReplyQuote: (msgId: string) => void;
  onToggleReaction: (msg: ChatMessage, emoji: string, reacted: boolean) => void;
  onPressReactions?: (msg: ChatMessage) => void;
  onOpenGallery: (media: ChatMediaAttachment[], index: number) => void;
  onOpenVideo: (attachment: ChatMediaAttachment) => void;
  onOpenDocument: (attachment: ChatMediaAttachment) => void;
  onForward?: (msg: ChatMessage) => void;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (msg: ChatMessage) => void;
}

const MessageBubble = React.memo(function MessageBubble({
  message,
  isMine,
  isGroup,
  showSenderName,
  myUid,
  otherParticipantCount,
  readWatermarks,
  palette,
  fontFamily,
  scaleFont,
  onLongPress,
  onSwipeReply,
  onPressReplyQuote,
  onToggleReaction,
  onPressReactions,
  onOpenGallery,
  onOpenVideo,
  onOpenDocument,
  onForward,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
}: MessageBubbleProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const triggeredReply = useRef(false);
  const selectionModeRef = useRef(selectionMode);
  selectionModeRef.current = selectionMode;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        !selectionModeRef.current &&
        message.type !== 'system' &&
        !message.deletedForEveryone &&
        Math.abs(g.dx) > 14 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderMove: (_, g) => {
        if (g.dx > 0) {
          const clamped = Math.min(g.dx, 64);
          translateX.setValue(clamped);
          if (clamped >= 48 && !triggeredReply.current) {
            triggeredReply.current = true;
          }
        }
      },
      onPanResponderRelease: () => {
        if (triggeredReply.current) {
          triggeredReply.current = false;
          onSwipeReply(message);
        }
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 6,
        }).start();
      },
      onPanResponderTerminate: () => {
        triggeredReply.current = false;
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  // System event pill
  if (message.type === 'system') {
    return (
      <View style={styles.systemWrap}>
        <View style={[styles.systemPill, { backgroundColor: palette.systemPillBg }]}>
          <Text
            style={[
              styles.systemText,
              { color: palette.systemPillText, fontFamily, fontSize: scaleFont(11.5) },
            ]}
          >
            {message.text}
          </Text>
        </View>
      </View>
    );
  }

  const deliveredCount = Object.keys(message.deliveredTo || {}).filter((u) => u !== myUid).length;
  const readerUids = new Set(Object.keys(message.readBy || {}).filter((u) => u !== myUid));
  if (readWatermarks && message.createdAt) {
    Object.entries(readWatermarks).forEach(([uid, wm]) => {
      if (uid !== myUid && typeof wm === 'number' && wm >= message.createdAt) {
        readerUids.add(uid);
      }
    });
  }
  const readCount = readerUids.size;
  const isRead = otherParticipantCount > 0 && readCount >= (isGroup ? 1 : otherParticipantCount);
  const isDelivered = isRead || deliveredCount > 0;
  const tickStatus: DeliveryTickStatus = isRead ? 'read' : isDelivered ? 'delivered' : 'sent';

  const reactionEntries = Object.entries(message.reactions || {})
    .map(([emoji, users]) => {
      const uids = Object.keys(users || {}).filter((u) => users[u]);
      return { emoji, count: uids.length, reactedByMe: Boolean(users?.[myUid]) };
    })
    .filter((r) => r.count > 0);

  const isMultiPhoto =
    (message.type === 'image' || message.type === 'image_group') &&
    (message.media?.length || 0) >= 2;
  const isSinglePhoto =
    (message.type === 'image' || message.type === 'image_group') &&
    (message.media?.length || 0) === 1;
  const videoMedia = message.type === 'video' ? message.media?.[0] : undefined;
  const audioMedia = message.type === 'audio' ? message.media?.[0] : undefined;
  const docMedia = message.type === 'document' ? message.media?.[0] : undefined;

  const isMediaBubble =
    !message.deletedForEveryone &&
    (isSinglePhoto || isMultiPhoto || Boolean(videoMedia));
  const hasOverlayMeta = isMediaBubble && !isMultiPhoto && !message.text;

  const formatVideoLen = (ms?: number) => {
    if (!ms || ms <= 0) return '';
    const total = Math.floor(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const bubbleBg = isMine ? palette.outgoingBubbleBg : palette.incomingBubbleBg;
  const bubbleBorder = isMine ? palette.outgoingBubbleBorder : palette.incomingBubbleBorder;
  const textColor = isMine ? palette.outgoingText : palette.incomingText;
  const secondaryOnBubble = isMine
    ? palette.isDark
      ? 'rgba(255, 255, 255, 0.72)'
      : '#475569'
    : palette.textSecondary;
  const canInlineMeta =
    !message.deletedForEveryone &&
    Boolean(message.text) &&
    !isSinglePhoto &&
    !videoMedia &&
    !audioMedia &&
    !docMedia;

  const rowHighlightBg =
    selectionMode && isSelected
      ? palette.isDark
        ? 'rgba(56, 189, 248, 0.14)'
        : 'rgba(37, 99, 235, 0.08)'
      : 'transparent';

  const rowInner = (
    <Animated.View
      {...panResponder.panHandlers}
      pointerEvents={selectionMode ? 'none' : 'auto'}
      style={[
        styles.row,
        isMine ? styles.rowMine : styles.rowTheirs,
        selectionMode && { flex: 1 },
        { transform: [{ translateX }] },
      ]}
    >
      <View style={[styles.bubbleCol, isMine ? styles.alignEnd : styles.alignStart]}>
        <View style={styles.mediaRowWithForward}>
          {isMediaBubble && isMine && !selectionMode && onForward ? (
            <TouchableOpacity
              style={[
                styles.quickForwardBtn,
                {
                  backgroundColor: palette.isDark
                    ? 'rgba(255,255,255,0.14)'
                    : 'rgba(15,23,42,0.12)',
                  marginRight: 10,
                },
              ]}
              onPress={() => onForward(message)}
              activeOpacity={0.75}
            >
              <CornerUpRight size={16} color={palette.isDark ? '#FFFFFF' : '#475569'} />
            </TouchableOpacity>
          ) : null}

          <View style={{ position: 'relative' }}>
          <View
            pointerEvents="none"
            style={[
              styles.bubbleTail,
              isMine
                ? {
                    right: -6,
                    borderTopColor: bubbleBg,
                    borderRightWidth: 7,
                    borderRightColor: 'transparent',
                  }
                : {
                    left: -6,
                    borderTopColor: bubbleBg,
                    borderLeftWidth: 7,
                    borderLeftColor: 'transparent',
                  },
            ]}
          />
          <TouchableOpacity
            activeOpacity={0.86}
            onLongPress={() => onLongPress(message)}
            style={[
              styles.bubble,
              isMediaBubble && styles.mediaBubble,
              {
                backgroundColor: bubbleBg,
                borderColor: bubbleBorder,
                borderTopRightRadius: isMine ? 0 : 14,
                borderTopLeftRadius: !isMine ? 0 : 14,
                borderBottomRightRadius: 14,
                borderBottomLeftRadius: 14,
              },
            ]}
          >
            {message.forwarded && !message.deletedForEveryone ? (
              <View style={[styles.forwardedRow, isMediaBubble && { paddingHorizontal: 6, paddingTop: 2 }]}>
                <CornerUpRight size={11} color={secondaryOnBubble} />
                <Text style={[styles.forwardedText, { color: secondaryOnBubble, fontFamily }]}>
                  Forwarded
                </Text>
              </View>
            ) : null}

            {isGroup && showSenderName && !isMine && !message.deletedForEveryone ? (
              <Text
                style={[
                  styles.senderLabel,
                  isMediaBubble && { paddingHorizontal: 6 },
                  { color: secondaryOnBubble, fontFamily, fontSize: scaleFont(11.5) },
                ]}
                numberOfLines={1}
              >
                {message.senderName}
              </Text>
            ) : null}

            {/* Reply Preview Quote */}
            {message.replyTo && !message.deletedForEveryone ? (
              <TouchableOpacity
                style={[
                  styles.replyBox,
                  {
                    borderLeftColor: palette.accent,
                    backgroundColor: isMine
                      ? palette.isDark
                        ? 'rgba(0,0,0,0.22)'
                        : 'rgba(0,0,0,0.05)'
                      : palette.isDark
                      ? 'rgba(0,0,0,0.28)'
                      : 'rgba(15,23,42,0.06)',
                  },
                ]}
                onPress={() => onPressReplyQuote(message.replyTo!.msgId)}
                activeOpacity={0.8}
              >
                <Text style={[styles.replySender, { color: palette.accent }]} numberOfLines={1}>
                  {message.replyTo.senderName}
                </Text>
                <Text style={[styles.replySnippet, { color: secondaryOnBubble }]} numberOfLines={1}>
                  {message.replyTo.snippet}
                </Text>
              </TouchableOpacity>
            ) : null}

            {message.deletedForEveryone ? (
              <View style={styles.deletedRow}>
                <Ban size={13} color={secondaryOnBubble} style={{ marginRight: 6 }} />
                <Text
                  style={[
                    styles.deletedText,
                    { color: secondaryOnBubble, fontFamily, fontSize: scaleFont(13.5) },
                  ]}
                >
                  This message was deleted
                </Text>
              </View>
            ) : (
              <>
                {(isSinglePhoto || isMultiPhoto) && message.media ? (
                  <View style={{ position: 'relative' }}>
                    <FannedPhotoStack
                      media={message.media}
                      borderColor={palette.glassBorder}
                      onPressPhoto={(idx) => onOpenGallery(message.media!, idx)}
                      onLongPress={() => onLongPress(message)}
                    />
                    {hasOverlayMeta ? (
                      <View style={styles.mediaOverlayMeta}>
                        <Text style={styles.mediaOverlayTime}>
                          {formatTime12h(message.createdAt)}
                        </Text>
                        {isMine ? (
                          <View style={{ marginLeft: 3 }}>
                            <ChatDeliveryTicks status={tickStatus} onOverlay size={11} />
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {videoMedia ? (
                  <TouchableOpacity
                    style={styles.videoCard}
                    onPress={() => onOpenVideo(videoMedia)}
                    onLongPress={() => onLongPress(message)}
                    activeOpacity={0.88}
                  >
                    <View style={styles.videoPlayOverlay}>
                      <Play size={24} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 2 }} />
                    </View>
                    <View style={styles.videoBottomBar}>
                      <View style={styles.videoDurationPill}>
                        <VideoIcon size={12} color="#FFFFFF" />
                        {videoMedia.durationMs ? (
                          <Text style={styles.videoDurationTxt}>
                            {formatVideoLen(videoMedia.durationMs)}
                          </Text>
                        ) : null}
                      </View>
                      {hasOverlayMeta ? (
                        <View style={styles.videoMetaRight}>
                          <Text style={styles.mediaOverlayTime}>
                            {formatTime12h(message.createdAt)}
                          </Text>
                          {isMine ? (
                            <View style={{ marginLeft: 3 }}>
                              <ChatDeliveryTicks status={tickStatus} onOverlay size={11} />
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                ) : null}

                {audioMedia ? (
                  <VoiceMessagePlayer
                    uri={audioMedia.url}
                    durationMs={audioMedia.durationMs}
                    textColor={textColor}
                    accentColor={palette.accent}
                    mutedColor={secondaryOnBubble}
                    onLongPress={() => onLongPress(message)}
                  />
                ) : null}

                {docMedia ? (
                  <TouchableOpacity
                    style={[
                      styles.docCard,
                      {
                        backgroundColor: isMine
                          ? palette.isDark
                            ? 'rgba(0,0,0,0.22)'
                            : 'rgba(0,0,0,0.05)'
                          : palette.isDark
                          ? 'rgba(0,0,0,0.26)'
                          : 'rgba(15,23,42,0.06)',
                      },
                    ]}
                    onPress={() => onOpenDocument(docMedia)}
                    onLongPress={() => onLongPress(message)}
                    delayLongPress={280}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.docIconWrap, { backgroundColor: palette.accent }]}>
                      <FileText size={16} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.docTitle, { color: textColor, fontFamily }]}
                        numberOfLines={1}
                      >
                        {docMedia.fileName || 'Document'}
                      </Text>
                      <Text style={[styles.docSub, { color: secondaryOnBubble }]}>
                        Tap to view document
                      </Text>
                    </View>
                  </TouchableOpacity>
                ) : null}

                {canInlineMeta ? (
                  <View style={styles.inlineTextWrap}>
                    <Text
                      style={[
                        styles.msgText,
                        { color: textColor, fontFamily, fontSize: scaleFont(14.5) },
                      ]}
                    >
                      {message.text}
                      {isMine
                        ? '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0'
                        : '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0'}
                    </Text>
                    <View style={styles.metaRowAbs}>
                      <Text style={[styles.metaTime, { color: secondaryOnBubble }]}>
                        {formatTime12h(message.createdAt)}
                      </Text>
                      {isMine ? (
                        <View style={{ marginLeft: 3 }}>
                          <ChatDeliveryTicks
                            status={tickStatus}
                            isDark={palette.isDark}
                            size={11}
                          />
                        </View>
                      ) : null}
                    </View>
                  </View>
                ) : message.text ? (
                  <Text
                    style={[
                      styles.msgText,
                      isMediaBubble && { paddingHorizontal: 7, paddingTop: 4 },
                      { color: textColor, fontFamily, fontSize: scaleFont(14.5) },
                    ]}
                  >
                    {message.text}
                  </Text>
                ) : null}
              </>
            )}

            {/* Meta Row: timestamp + delivery/read ticks (when not inline or overlaid on media) */}
            {!canInlineMeta && !hasOverlayMeta ? (
              <View style={[styles.metaRow, isMediaBubble && { paddingHorizontal: 6, paddingTop: 3, paddingBottom: 1 }]}>
                <Text style={[styles.metaTime, { color: secondaryOnBubble }]}>
                  {formatTime12h(message.createdAt)}
                </Text>
                {isMine && !message.deletedForEveryone ? (
                  <View style={{ marginLeft: 3 }}>
                    <ChatDeliveryTicks
                      status={tickStatus}
                      isDark={palette.isDark}
                      size={11}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

          {isMediaBubble && !isMine && !selectionMode && onForward ? (
            <TouchableOpacity
              style={[
                styles.quickForwardBtn,
                {
                  backgroundColor: palette.isDark
                    ? 'rgba(255,255,255,0.14)'
                    : 'rgba(15,23,42,0.12)',
                  marginLeft: 10,
                },
              ]}
              onPress={() => onForward(message)}
              activeOpacity={0.75}
            >
              <CornerUpRight size={16} color={palette.isDark ? '#FFFFFF' : '#475569'} />
            </TouchableOpacity>
          ) : null}
        </View>

          {/* Compact WhatsApp-style Overlapping Reaction Pill */}
          {reactionEntries.length > 0 && !message.deletedForEveryone ? (
            <TouchableOpacity
              style={[
                styles.reactionBadgePill,
                {
                  backgroundColor: palette.isDark ? '#1F2C34' : '#FFFFFF',
                  borderColor: palette.isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0',
                  marginRight: isMine ? 8 : 0,
                  marginLeft: !isMine ? 8 : 0,
                },
              ]}
              onPress={() => {
                if (onPressReactions) {
                  onPressReactions(message);
                } else {
                  const first = reactionEntries[0];
                  onToggleReaction(message, first.emoji, first.reactedByMe);
                }
              }}
              activeOpacity={0.85}
            >
              {reactionEntries.slice(0, 3).map((r) => (
                <Text key={r.emoji} style={styles.reactionEmoji}>
                  {r.emoji}
                </Text>
              ))}
              {reactionEntries.reduce((sum, r) => sum + r.count, 0) > 1 ? (
                <Text
                  style={[
                    styles.reactionCount,
                    { color: palette.textSecondary, fontFamily },
                  ]}
                >
                  {reactionEntries.reduce((sum, r) => sum + r.count, 0)}
                </Text>
              ) : null}
            </TouchableOpacity>
          ) : null}
        </View>
      </Animated.View>
  );

  return (
    <View style={[styles.block, { backgroundColor: rowHighlightBg }]}>
      {selectionMode ? (
        <TouchableOpacity
          style={styles.selectRow}
          onPress={() => onToggleSelect?.(message)}
          onLongPress={() => onToggleSelect?.(message)}
          activeOpacity={0.75}
        >
          <View
            style={[
              styles.selectCircle,
              {
                borderColor: isSelected ? palette.accent : palette.textSecondary,
                backgroundColor: isSelected ? palette.accent : 'transparent',
              },
            ]}
          >
            {isSelected ? <Check size={13} color="#FFFFFF" strokeWidth={3} /> : null}
          </View>
          {rowInner}
        </TouchableOpacity>
      ) : (
        rowInner
      )}
    </View>
  );
});

export default MessageBubble;

const styles = StyleSheet.create({
  block: {
    marginVertical: 2,
    paddingHorizontal: 14,
  },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  greenTimestamp: {
    fontWeight: '600',
    marginLeft: 38,
    marginTop: 10,
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  rowMine: {
    justifyContent: 'flex-end',
  },
  rowTheirs: {
    justifyContent: 'flex-start',
  },
  avatarCol: {
    width: 32,
    marginRight: 6,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bubbleCol: {
    maxWidth: '84%',
  },
  mediaRowWithForward: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quickForwardBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alignEnd: {
    alignItems: 'flex-end',
  },
  alignStart: {
    alignItems: 'flex-start',
  },
  bubble: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingTop: 5,
    paddingBottom: 4,
  },
  mediaBubble: {
    paddingHorizontal: 3,
    paddingTop: 3,
    paddingBottom: 3,
  },
  mediaOverlayMeta: {
    position: 'absolute',
    right: 6,
    bottom: 5,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  mediaOverlayTime: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  bubbleTail: {
    position: 'absolute',
    top: 0,
    width: 0,
    height: 0,
    borderTopWidth: 8,
    zIndex: 1,
  },
  fannedContainer: {
    alignItems: 'center',
  },
  captionBubble: {
    marginTop: 6,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  senderLabel: {
    fontWeight: '600',
    marginBottom: 3,
  },
  forwardedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  forwardedText: {
    fontSize: 10.5,
    fontStyle: 'italic',
  },
  replyBox: {
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 6,
  },
  replySender: {
    fontSize: 11,
    fontWeight: '700',
  },
  replySnippet: {
    fontSize: 12,
    marginTop: 1,
  },
  inlineTextWrap: {
    position: 'relative',
  },
  msgText: {
    lineHeight: 19,
  },
  deletedRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deletedText: {
    fontStyle: 'italic',
  },
  metaRowAbs: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 1,
  },
  metaTime: {
    fontSize: 10,
    fontWeight: '500',
  },
  reactionBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -10,
    marginBottom: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 13,
    borderWidth: 1,
    gap: 3,
    zIndex: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 3,
  },
  reactionEmoji: {
    fontSize: 13,
  },
  reactionCount: {
    fontSize: 11.5,
    fontWeight: '600',
    marginLeft: 2,
  },
  videoCard: {
    width: 244,
    height: 240,
    borderRadius: 11,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  videoPlayOverlay: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(0,0,0,0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBottomBar: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  videoDurationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  videoDurationTxt: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  videoMetaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    gap: 10,
    minWidth: 204,
    marginBottom: 4,
  },
  docIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  docSub: {
    fontSize: 11,
    marginTop: 1,
  },
  systemWrap: {
    alignItems: 'center',
    marginVertical: 8,
    paddingHorizontal: 20,
  },
  systemPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  systemText: {
    textAlign: 'center',
    fontWeight: '500',
  },
});
