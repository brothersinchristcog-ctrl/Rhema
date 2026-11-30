import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Audio, AVPlaybackStatus } from 'expo-av';
import { Pause, Play } from 'lucide-react-native';

interface VoiceMessagePlayerProps {
  uri: string;
  durationMs?: number;
  textColor: string;
  accentColor: string;
  mutedColor: string;
  onLongPress?: () => void;
}

const WAVE_BARS = [0.35, 0.7, 0.45, 0.9, 0.6, 0.85, 0.4, 0.75, 0.95, 0.5, 0.65, 0.8, 0.4, 0.6, 0.35];

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export default function VoiceMessagePlayer({
  uri,
  durationMs = 0,
  textColor,
  accentColor,
  mutedColor,
  onLongPress,
}: VoiceMessagePlayerProps) {
  const soundRef = useRef<Audio.Sound | null>(null);
  const preloadPromiseRef = useRef<Promise<Audio.Sound | null> | null>(null);
  const mountedRef = useRef(true);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [totalMs, setTotalMs] = useState(durationMs);

  const onPlaybackStatus = useCallback((st: AVPlaybackStatus) => {
    if (!mountedRef.current || !st.isLoaded) return;
    setPositionMs(st.positionMillis || 0);
    if (st.durationMillis) setTotalMs(st.durationMillis);
    if (st.didJustFinish) {
      setPlaying(false);
      setPositionMs(0);
    }
  }, []);

  const loadSound = useCallback(
    async (shouldPlay: boolean): Promise<Audio.Sound | null> => {
      if (!uri) return null;
      if (soundRef.current) return soundRef.current;
      if (preloadPromiseRef.current) {
        const existing = await preloadPromiseRef.current;
        if (existing && shouldPlay) {
          await existing.playAsync().catch(() => {});
        }
        return existing;
      }

      const promise = (async () => {
        try {
          await Audio.setAudioModeAsync({
            allowsRecordingIOS: false,
            playsInSilentModeIOS: true,
          });
          const { sound } = await Audio.Sound.createAsync(
            { uri },
            { shouldPlay },
            onPlaybackStatus
          );
          if (!mountedRef.current) {
            sound.unloadAsync().catch(() => {});
            return null;
          }
          soundRef.current = sound;
          return sound;
        } catch {
          return null;
        } finally {
          preloadPromiseRef.current = null;
        }
      })();

      preloadPromiseRef.current = promise;
      return promise;
    },
    [uri, onPlaybackStatus]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (uri) {
      loadSound(false);
    }
    return () => {
      mountedRef.current = false;
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
      preloadPromiseRef.current = null;
    };
  }, [uri, loadSound]);

  const togglePlay = async () => {
    if (!uri) return;
    try {
      if (soundRef.current) {
        const status = await soundRef.current.getStatusAsync();
        if (status.isLoaded) {
          if (status.isPlaying) {
            setPlaying(false);
            await soundRef.current.pauseAsync();
          } else {
            if (status.positionMillis >= (status.durationMillis || totalMs || 1) - 150) {
              await soundRef.current.setPositionAsync(0);
            }
            setPlaying(true);
            await soundRef.current.playAsync();
          }
          return;
        }
      }

      setLoading(true);
      const sound = await loadSound(true);
      if (sound && mountedRef.current) {
        setPlaying(true);
      }
    } catch {
      if (mountedRef.current) setPlaying(false);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const progressRatio = totalMs > 0 ? Math.min(1, positionMs / totalMs) : 0;
  const activeBars = Math.round(progressRatio * WAVE_BARS.length);

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={togglePlay}
      onLongPress={onLongPress}
      delayLongPress={280}
      activeOpacity={0.75}
    >
      <View style={[styles.playBtn, { backgroundColor: accentColor }]}>
        {loading ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : playing ? (
          <Pause size={14} color="#FFFFFF" fill="#FFFFFF" />
        ) : (
          <Play size={14} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 2 }} />
        )}
      </View>

      <View style={styles.barsRow}>
        {WAVE_BARS.map((h, i) => (
          <View
            key={i}
            style={[
              styles.bar,
              {
                height: Math.round(5 + h * 13),
                backgroundColor: i <= activeBars && playing ? accentColor : mutedColor,
                opacity: i <= activeBars ? 1 : 0.48,
              },
            ]}
          />
        ))}
      </View>

      <Text style={[styles.duration, { color: textColor }]}>
        {formatDuration(playing ? positionMs : totalMs)}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 198,
    height: 32,
  },
  playBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  barsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 20,
  },
  bar: {
    width: 2.5,
    borderRadius: 2,
  },
  duration: {
    fontSize: 10.5,
    fontWeight: '600',
    marginLeft: 8,
    opacity: 0.8,
  },
});
