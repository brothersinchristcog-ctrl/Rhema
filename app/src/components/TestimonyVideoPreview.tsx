import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import { LinearGradient } from 'expo-linear-gradient';
import { Play, Video as VideoIcon } from 'lucide-react-native';
import TestimonyService from '../services/TestimonyService';

const formatDurationBadge = (ms?: number | null): string => {
  if (!ms || ms <= 0) return '';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

interface TestimonyVideoPreviewProps {
  videoStoragePath: string;
  durationMs?: number | null;
  isActive?: boolean;
  accentColor?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  onUrlResolved?: (url: string) => void;
}

export default function TestimonyVideoPreview({
  videoStoragePath,
  durationMs,
  isActive = true,
  accentColor = '#c0392b',
  compact = false,
  style,
  onUrlResolved,
}: TestimonyVideoPreviewProps) {
  const videoRef = useRef<Video | null>(null);
  const pausedAfterFirstFrameRef = useRef<boolean>(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(() =>
    TestimonyService.getCachedSignedMediaUrl(videoStoragePath)
  );
  const [resolvingUrl, setResolvingUrl] = useState<boolean>(() => !videoUrl);
  const [videoReady, setVideoReady] = useState<boolean>(false);
  const [videoFailed, setVideoFailed] = useState<boolean>(false);
  const [previewPlaying, setPreviewPlaying] = useState<boolean>(true);
  const [loadedDurationMs, setLoadedDurationMs] = useState<number | null>(
    durationMs ?? null
  );

  useEffect(() => {
    setLoadedDurationMs(durationMs ?? null);
  }, [durationMs]);

  useEffect(() => {
    if (!isActive) {
      pausedAfterFirstFrameRef.current = false;
      setVideoReady(false);
      setPreviewPlaying(false);
      videoRef.current?.unloadAsync().catch(() => {});
    } else if (!pausedAfterFirstFrameRef.current) {
      setVideoFailed(false);
      setPreviewPlaying(true);
    }
  }, [isActive]);

  useEffect(() => {
    return () => {
      videoRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const cached = TestimonyService.getCachedSignedMediaUrl(videoStoragePath);
    if (cached) {
      setVideoUrl(cached);
      setResolvingUrl(false);
      onUrlResolved?.(cached);
      return;
    }

    setResolvingUrl(true);
    setVideoReady(false);
    setVideoFailed(false);

    TestimonyService.getSignedMediaUrl(videoStoragePath)
      .then((url) => {
        if (!mounted) return;
        setVideoUrl(url);
        setResolvingUrl(false);
        if (url) {
          onUrlResolved?.(url);
        } else {
          setVideoFailed(true);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setResolvingUrl(false);
        setVideoFailed(true);
      });

    return () => {
      mounted = false;
    };
  }, [videoStoragePath]);

  const freezeOnFirstFrame = () => {
    if (pausedAfterFirstFrameRef.current) return;
    pausedAfterFirstFrameRef.current = true;
    setVideoReady(true);
    setVideoFailed(false);
    setPreviewPlaying(false);
    videoRef.current?.pauseAsync().catch(() => {});
  };

  const handleLoad = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return;
    setVideoFailed(false);
    if (
      !loadedDurationMs &&
      typeof status.durationMillis === 'number' &&
      status.durationMillis > 0
    ) {
      setLoadedDurationMs(status.durationMillis);
    }
  };

  const handlePlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return;
    if (
      !loadedDurationMs &&
      typeof status.durationMillis === 'number' &&
      status.durationMillis > 0
    ) {
      setLoadedDurationMs(status.durationMillis);
    }
    if (!pausedAfterFirstFrameRef.current && (status.positionMillis > 0 || status.isPlaying)) {
      freezeOnFirstFrame();
    }
  };

  const formattedDuration = formatDurationBadge(loadedDurationMs);

  return (
    <View style={[styles.container, style]} pointerEvents="none">
      {/* Fallback / Loading Neutral Dark Backdrop */}
      <LinearGradient
        colors={['#111111', '#18181B', '#09090B']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {!videoReady && (
        <View style={styles.backdropWatermark}>
          <VideoIcon size={compact ? 22 : 34} color="rgba(255,255,255,0.16)" />
        </View>
      )}

      {/* Actual Video Frame Preview (stays mounted across scroll to preserve painted frame) */}
      {isActive && videoUrl && !videoFailed ? (
        <Video
          ref={videoRef}
          key={videoUrl}
          source={{ uri: videoUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode={ResizeMode.COVER}
          shouldPlay={previewPlaying}
          isMuted={true}
          volume={0}
          useNativeControls={false}
          progressUpdateIntervalMillis={120}
          onLoad={handleLoad}
          onReadyForDisplay={freezeOnFirstFrame}
          onPlaybackStatusUpdate={handlePlaybackStatusUpdate}
          onError={() => {
            setVideoFailed(true);
            setVideoReady(false);
            setPreviewPlaying(false);
          }}
        />
      ) : null}

      {/* Bottom Scrim for Contrast */}
      <LinearGradient
        colors={['rgba(0,0,0,0.08)', 'rgba(0,0,0,0.0)', 'rgba(0,0,0,0.58)']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Centered YouTube-Style Play Button */}
      <View
        style={[
          styles.playCircle,
          compact ? styles.playCircleCompact : null,
          { borderColor: 'rgba(255,255,255,0.4)' },
        ]}
      >
        {resolvingUrl && isActive ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Play
            size={compact ? 16 : 24}
            color="#FFFFFF"
            fill="#FFFFFF"
            style={{ marginLeft: compact ? 2 : 3 }}
          />
        )}
      </View>

      {/* Bottom-Right YouTube-Style Duration / Video Badge */}
      <View style={[styles.durationBadge, compact && styles.durationBadgeCompact]}>
        <View style={[styles.liveDot, { backgroundColor: accentColor }]} />
        <Text style={[styles.durationText, compact && styles.durationTextCompact]}>
          {formattedDuration || 'VIDEO'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#0A0A0A',
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdropWatermark: {
    position: 'absolute',
    top: 14,
    left: 14,
    opacity: 0.7,
  },
  hiddenVideo: {
    opacity: 0,
  },
  playCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(15, 23, 42, 0.76)',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 5,
  },
  playCircleCompact: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  durationBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  durationBadgeCompact: {
    right: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  durationText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  durationTextCompact: {
    fontSize: 10,
  },
});
