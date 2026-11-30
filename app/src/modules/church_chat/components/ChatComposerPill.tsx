import React from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Path, Rect } from 'react-native-svg';
import { Camera, Mic, Paperclip, Send, Trash2, X } from 'lucide-react-native';
import { ChatThemePalette } from '../constants/chatTheme';
import { ChatMessageReply } from '../types/chat';
import VoiceMessagePlayer from './VoiceMessagePlayer';

interface ChatComposerPillProps {
  text: string;
  onChangeText: (val: string) => void;
  onSendText: () => void;
  onPressCamera: () => void;
  onPressPlus: () => void;
  onStartRecording: () => void;
  onStopAndSendRecording: () => void;
  onStopToPreviewRecording?: () => void;
  onSendRecordedVoice?: () => void;
  onResumeRecording?: () => void;
  onCancelRecording: () => void;
  isRecording: boolean;
  recordingSeconds: number;
  voiceLevels?: number[];
  recordedVoice?: { uri: string; durationMs: number } | null;
  kbVisible?: boolean;
  uploading: boolean;
  replyTo: ChatMessageReply | null;
  onCancelReply: () => void;
  disabled?: boolean;
  disabledMessage?: string;
  bottomInset: number;
  palette: ChatThemePalette;
  fontFamily?: string;
  scaleFont: (s: number) => number;
}

export default function ChatComposerPill({
  text,
  onChangeText,
  onSendText,
  onPressCamera,
  onPressPlus,
  onStartRecording,
  onStopAndSendRecording,
  onStopToPreviewRecording,
  onSendRecordedVoice,
  onResumeRecording,
  onCancelRecording,
  isRecording,
  recordingSeconds,
  voiceLevels,
  recordedVoice,
  kbVisible = false,
  replyTo,
  onCancelReply,
  disabled = false,
  disabledMessage,
  bottomInset,
  palette,
  fontFamily,
  scaleFont,
}: ChatComposerPillProps) {
  const hasText = text.trim().length > 0;
  const effectiveBottomInset = Platform.OS === 'ios' && kbVisible ? 0 : bottomInset;
  const bottomPad = Math.max(
    effectiveBottomInset + 8,
    Platform.OS === 'ios' ? (kbVisible ? 8 : 20) : 12
  );
  const [waveWidth, setWaveWidth] = React.useState(0);

  const cameraAnim = React.useRef(new Animated.Value(hasText ? 0 : 1)).current;

  React.useEffect(() => {
    Animated.timing(cameraAnim, {
      toValue: hasText ? 0 : 1,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [hasText, cameraAnim]);

  const cameraAnimStyle = {
    width: cameraAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 34] }),
    opacity: cameraAnim,
    transform: [
      {
        scale: cameraAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
      },
    ],
    overflow: 'hidden' as const,
  };

  if (disabled) {
    return (
      <View style={[styles.container, { paddingBottom: bottomPad }]}>
        <View
          style={[
            styles.disabledBar,
            { backgroundColor: palette.glassBg, borderColor: palette.glassBorder },
          ]}
        >
          <Text style={[styles.disabledText, { color: palette.textSecondary, fontFamily }]}>
            {disabledMessage || 'Only Group Admins can send messages'}
          </Text>
        </View>
      </View>
    );
  }

  const mm = String(Math.floor(recordingSeconds / 60)).padStart(1, '0');
  const ss = String(recordingSeconds % 60).padStart(2, '0');

  if (isRecording || recordedVoice) {
    const barCount = waveWidth > 0 ? Math.max(34, Math.floor((waveWidth + 3) / 5.4)) : 48;
    const rawLevels = voiceLevels && voiceLevels.length > 0 ? voiceLevels : [];
    const padLen = Math.max(0, barCount - rawLevels.length);
    const displayLevels =
      padLen > 0
        ? [...Array(padLen).fill(0), ...rawLevels]
        : rawLevels.slice(rawLevels.length - barCount);
    const waveColor = palette.isDark ? '#AEBAC1' : '#54656F';

    return (
      <View
        style={[
          styles.voiceSheet,
          {
            backgroundColor: palette.isDark ? '#1F2C34' : '#FFFFFF',
            paddingBottom: bottomPad,
          },
        ]}
      >
        {isRecording ? (
          <View style={styles.voiceTopRow}>
            <Text style={[styles.voiceTimerText, { color: palette.text, fontFamily }]}>
              {mm}:{ss}
            </Text>
            <View
              style={styles.voiceWaveWrap}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0 && Math.abs(w - waveWidth) > 2) {
                  setWaveWidth(w);
                }
              }}
            >
              <View style={styles.voiceDotsRow}>
                {displayLevels.map((lvl, idx) => {
                  const clamped = Math.max(0, Math.min(1, lvl));
                  const barHeight =
                    clamped <= 0.06 ? 2.8 : Math.round(3.5 + clamped * 25.5);
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.voiceDot,
                        {
                          height: barHeight,
                          backgroundColor: waveColor,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            </View>
          </View>
        ) : recordedVoice ? (
          <View style={styles.voicePreviewRow}>
            <VoiceMessagePlayer
              uri={recordedVoice.uri}
              durationMs={recordedVoice.durationMs}
              textColor={palette.text}
              accentColor="#1DAA61"
              mutedColor={palette.textSecondary}
            />
          </View>
        ) : null}

        <View style={styles.voiceControlsRow}>
          <TouchableOpacity
            onPress={onCancelRecording}
            style={[
              styles.voiceTrashBtn,
              { backgroundColor: palette.isDark ? 'rgba(239,68,68,0.18)' : '#FDE8EC' },
            ]}
            activeOpacity={0.8}
          >
            <Trash2 size={21} color="#D92D4C" />
          </TouchableOpacity>

          {isRecording ? (
            <TouchableOpacity
              onPress={onStopToPreviewRecording || onStopAndSendRecording}
              style={[
                styles.voiceCenterPill,
                {
                  backgroundColor: palette.isDark
                    ? 'rgba(255,255,255,0.09)'
                    : '#F3F4F6',
                },
              ]}
              activeOpacity={0.82}
            >
              <Svg width={15} height={17} viewBox="0 0 15 17" fill="none">
                <Rect
                  x={1.2}
                  y={1.2}
                  width={4.4}
                  height={14.6}
                  rx={1.2}
                  stroke={palette.text}
                  strokeWidth={2}
                />
                <Rect
                  x={9.4}
                  y={1.2}
                  width={4.4}
                  height={14.6}
                  rx={1.2}
                  stroke={palette.text}
                  strokeWidth={2}
                />
              </Svg>
              <Text style={[styles.voiceCenterTxt, { color: palette.text, fontFamily }]}>
                Pause
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={onResumeRecording || onStartRecording}
              style={[
                styles.voiceCenterPill,
                {
                  backgroundColor: palette.isDark
                    ? 'rgba(255,255,255,0.09)'
                    : '#F3F4F6',
                },
              ]}
              activeOpacity={0.82}
            >
              <Mic size={19} color="#D92D4C" />
              <Text style={[styles.voiceCenterTxt, { color: palette.text, fontFamily }]}>
                Resume
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={isRecording ? onStopAndSendRecording : onSendRecordedVoice}
            style={styles.voiceSendBtn}
            activeOpacity={0.85}
          >
            <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
              <Path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" fill="#FFFFFF" />
            </Svg>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      {replyTo ? (
        <View
          style={[
            styles.replyBanner,
            {
              backgroundColor: palette.glassStrong,
              borderColor: palette.glassBorder,
              borderLeftColor: palette.accent,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.replyBannerName, { color: palette.accent }]} numberOfLines={1}>
              Replying to {replyTo.senderName}
            </Text>
            <Text
              style={[styles.replyBannerSnippet, { color: palette.textSecondary }]}
              numberOfLines={1}
            >
              {replyTo.snippet}
            </Text>
          </View>
          <TouchableOpacity onPress={onCancelReply} style={styles.replyCloseBtn}>
            <X size={16} color={palette.textSecondary} />
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.row}>
        {/* Left Floating Pill */}
        <View
          style={[
            styles.inputPill,
            {
              backgroundColor: palette.isDark ? 'rgba(28, 32, 38, 0.92)' : '#FFFFFF',
              borderColor: palette.isDark
                ? 'rgba(255, 255, 255, 0.28)'
                : 'rgba(15, 23, 42, 0.2)',
            },
          ]}
        >
          <BlurView intensity={40} tint={palette.blurTint} style={styles.pillBlur}>
            <TextInput
              style={[
                styles.input,
                {
                  color: palette.text,
                  fontFamily,
                  fontSize: scaleFont(15),
                },
              ]}
              placeholder="Type here"
              placeholderTextColor={palette.inputPlaceholder}
              value={text}
              onChangeText={onChangeText}
              multiline
              maxLength={4000}
            />

            <TouchableOpacity
              onPress={onPressPlus}
              style={styles.iconBtn}
              activeOpacity={0.75}
            >
              <Paperclip size={19} color={palette.textSecondary} />
            </TouchableOpacity>

            <Animated.View style={cameraAnimStyle}>
              <TouchableOpacity
                onPress={onPressCamera}
                style={styles.iconBtn}
                activeOpacity={0.75}
                disabled={hasText}
              >
                <Camera size={20} color={palette.textSecondary} />
              </TouchableOpacity>
            </Animated.View>
          </BlurView>
        </View>

        {/* Right Detached Circular Mic / Send Button */}
        {hasText ? (
          <TouchableOpacity
            style={[
              styles.plusCircle,
              {
                backgroundColor: palette.accent,
                borderColor: palette.accent,
              },
            ]}
            onPress={onSendText}
            activeOpacity={0.85}
          >
            <View style={styles.plusBlur}>
              <Send size={19} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.plusCircle,
              {
                backgroundColor: palette.accent,
                borderColor: palette.accent,
              },
            ]}
            onPress={onStartRecording}
            activeOpacity={0.85}
          >
            <View style={styles.plusBlur}>
              <Mic size={21} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 3.5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  replyBannerName: {
    fontSize: 12,
    fontWeight: '700',
  },
  replyBannerSnippet: {
    fontSize: 12.5,
    marginTop: 1,
  },
  replyCloseBtn: {
    padding: 4,
    marginLeft: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  inputPill: {
    flex: 1,
    minHeight: 50,
    maxHeight: 120,
    borderRadius: 25,
    borderWidth: 1.4,
    overflow: 'hidden',
  },
  pillBlur: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 5,
    minHeight: 50,
  },
  input: {
    flex: 1,
    maxHeight: 100,
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    overflow: 'hidden',
  },
  plusBlur: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBar: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  disabledText: {
    fontSize: 13,
    fontWeight: '500',
  },
  voiceSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 6,
  },
  voiceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 2,
    height: 32,
  },
  voiceTimerText: {
    fontSize: 19,
    fontWeight: '500',
    minWidth: 46,
  },
  voiceWaveWrap: {
    flex: 1,
    marginLeft: 10,
    height: 32,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  voiceDotsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  voiceDot: {
    width: 2.5,
    borderRadius: 1.5,
  },
  voicePreviewRow: {
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  voiceControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  voiceTrashBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceCenterPill: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  voiceCenterTxt: {
    fontSize: 16,
    fontWeight: '600',
  },
  voiceSendBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#1DAA61',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
