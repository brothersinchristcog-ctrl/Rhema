import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
  StatusBar,
  Share,
  Pressable,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import {
  ArrowLeft,
  RotateCcw,
  FileText,
  Image as ImageIcon,
  Eye,
  Lock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Sparkles,
  User,
  Calendar,
  X,
  Minimize2,
  Maximize2,
  Play,
  Pause,
  RotateCw,
  Share2,
  BookOpen,
  ChevronRight,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { RHEMA_CHURCH_ID } from '../constants/ChurchConfig';
import TestimonyService, { MemberSummary } from '../services/TestimonyService';
import { CachedImage } from '../components/CachedImage';
import InAppDocumentViewerModal, {
  InAppDocumentViewerDoc,
} from '../components/InAppDocumentViewerModal';
import { Testimony, TestimonyAttachment, TestimonyStatus } from '../types/testimony';
import { useVideoOrientationController } from '../utils/videoOrientation';

const formatDate = (ts: any): string => {
  if (!ts) return '';
  try {
    const date =
      typeof ts.toDate === 'function'
        ? ts.toDate()
        : typeof ts.seconds === 'number'
          ? new Date(ts.seconds * 1000)
          : new Date(ts);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
};

const formatFileSize = (bytes?: number | null): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatVideoTime = (ms?: number | null): string => {
  if (!ms || ms <= 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

export default function TestimonyDetailScreen({ route, navigation }: any) {
  const {
    testimonyId,
    churchId: routeChurchId,
    preloadedTestimony,
    preloadedVideoUrl,
  } = route.params || {};
  const { colors, isDark } = useTheme();
  const { user, member, isPlatformSuperAdmin } = useAuth();
  const insets = useSafeAreaInsets();

  const activeChurchId =
    routeChurchId || member?.churchId || member?.primaryChurchId || RHEMA_CHURCH_ID;

  // Reusable theme tokens consistent with all other Member View tabs
  const themeBg = colors.background || (isDark ? '#121212' : '#FAF7F2');
  const cardBg = colors.surface || (isDark ? '#1E1E1E' : '#FFFFFF');
  const subtleBg = isDark ? '#27272A' : '#F8FAFC';
  const borderColor = colors.border || (isDark ? '#2E2E32' : '#E2E8F0');
  const accentColor = colors.accent || '#c0392b';
  const primaryTextColor = colors.text || (isDark ? '#F4F4F5' : '#111827');
  const secondaryTextColor = colors.textSecondary || (isDark ? '#A1A1AA' : '#64748B');

  const isUserAdmin = Boolean(
    isPlatformSuperAdmin ||
      String(member?.userType || '').toLowerCase().includes('admin') ||
      String(member?.userType || '').toLowerCase().includes('pastor') ||
      String(member?.userType || '').toLowerCase().includes('super')
  );

  const initialTestimony = (() => {
    const candidate = preloadedTestimony as Testimony | undefined;
    if (!candidate || candidate.testimonyId !== testimonyId) return null;
    const isOwner = Boolean(user?.uid && candidate.memberId === user.uid);
    const isPublicPublished =
      candidate.privacy === 'Public' && candidate.status === 'Published';
    if (isOwner || isUserAdmin || isPublicPublished) {
      return candidate;
    }
    return null;
  })();

  const [loading, setLoading] = useState(!initialTestimony);
  const [testimony, setTestimony] = useState<Testimony | null>(initialTestimony);
  const [memberInfo, setMemberInfo] = useState<MemberSummary | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  // Video Player state
  const videoRef = useRef<Video | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(() => {
    if (preloadedVideoUrl) return preloadedVideoUrl;
    if (initialTestimony?.videoStoragePath) {
      return TestimonyService.getCachedSignedMediaUrl(initialTestimony.videoStoragePath);
    }
    return null;
  });
  const [videoLoading, setVideoLoading] = useState<boolean>(() =>
    Boolean(initialTestimony?.videoStoragePath && !preloadedVideoUrl && !TestimonyService.getCachedSignedMediaUrl(initialTestimony.videoStoragePath))
  );
  const [videoError, setVideoError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [positionMs, setPositionMs] = useState<number>(0);
  const [durationMs, setDurationMs] = useState<number>(initialTestimony?.videoDurationMs || 0);
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);
  const [seekFeedback, setSeekFeedback] = useState<{ side: 'left' | 'right'; seconds: number } | null>(null);
  const [progressBarWidth, setProgressBarWidth] = useState<number>(0);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' | 'center' }>({ time: 0, side: 'center' });
  const singleTapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideControlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekFeedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFocused = useIsFocused();
  const hasVideo = Boolean(testimony?.videoStoragePath);
  const {
    windowWidth,
    windowHeight,
    isLandscape: isVideoLandscape,
    handleNativeFullscreenUpdate,
    toggleOrientation: toggleVideoOrientation,
  } = useVideoOrientationController(
    isFocused && Boolean(videoUrl),
    `screen:TestimonyDetail:${String(testimonyId || 'default')}`,
    { theaterInLandscape: true, horizontalPadding: 0, maxPortraitWidth: 900 }
  );

  const isLandscapeTheater = isVideoLandscape && hasVideo && Boolean(videoUrl);
  const portraitVideoHeight = Math.min(
    Math.round((windowWidth * 9) / 16),
    Math.max(210, Math.round(windowHeight * 0.42))
  );

  // Attachments state
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const [previewImageUri, setPreviewImageUri] = useState<string | null>(null);
  const [openingAttachmentPath, setOpeningAttachmentPath] = useState<string | null>(null);
  const [viewerDoc, setViewerDoc] = useState<InAppDocumentViewerDoc | null>(null);
  const [showProfileCardModal, setShowProfileCardModal] = useState(false);
  const [showDocumentsModal, setShowDocumentsModal] = useState(false);
  const lastResolvedVideoPathRef = useRef<string | null>(
    videoUrl && initialTestimony?.videoStoragePath ? initialTestimony.videoStoragePath : null
  );
  const lastResolvedAttKeyRef = useRef<string>('');
  const lastResolvedMemberKeyRef = useRef<string>('');

  // Pause video automatically when navigating away or opening overlays
  useEffect(() => {
    if (!isFocused && videoRef.current) {
      videoRef.current.pauseAsync().catch(() => {});
    }
  }, [isFocused]);

  useEffect(() => {
    return () => {
      if (singleTapTimeoutRef.current) clearTimeout(singleTapTimeoutRef.current);
      if (hideControlsTimeoutRef.current) clearTimeout(hideControlsTimeoutRef.current);
      if (seekFeedbackTimeoutRef.current) clearTimeout(seekFeedbackTimeoutRef.current);
    };
  }, []);

  const scheduleHideControls = () => {
    if (hideControlsTimeoutRef.current) clearTimeout(hideControlsTimeoutRef.current);
    hideControlsTimeoutRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  };

  const handleTogglePlayPause = async () => {
    if (!videoRef.current) return;
    try {
      const status = await videoRef.current.getStatusAsync();
      if (!status.isLoaded) return;
      if (status.isPlaying) {
        await videoRef.current.pauseAsync();
        setIsPlaying(false);
        setControlsVisible(true);
        if (hideControlsTimeoutRef.current) clearTimeout(hideControlsTimeoutRef.current);
      } else {
        if (status.durationMillis && status.positionMillis >= status.durationMillis - 200) {
          await videoRef.current.setPositionAsync(0);
        }
        await videoRef.current.playAsync();
        setIsPlaying(true);
        scheduleHideControls();
      }
    } catch {}
  };

  const handleSeekByDelta = async (deltaMs: number, side: 'left' | 'right') => {
    if (!videoRef.current) return;
    try {
      const status = await videoRef.current.getStatusAsync();
      const cur = status.isLoaded ? status.positionMillis || 0 : positionMs;
      const dur = status.isLoaded && status.durationMillis ? status.durationMillis : durationMs;
      const target = Math.max(0, dur > 0 ? Math.min(dur, cur + deltaMs) : cur + deltaMs);
      await videoRef.current.setPositionAsync(target);
      setPositionMs(target);
    } catch {}

    setSeekFeedback((prev) =>
      prev && prev.side === side
        ? { side, seconds: prev.seconds + 5 }
        : { side, seconds: 5 }
    );
    if (seekFeedbackTimeoutRef.current) clearTimeout(seekFeedbackTimeoutRef.current);
    seekFeedbackTimeoutRef.current = setTimeout(() => {
      setSeekFeedback(null);
    }, 650);
  };

  const handleVideoSurfacePress = (e: any) => {
    const tapX = e?.nativeEvent?.locationX ?? windowWidth / 2;
    const now = Date.now();
    const side: 'left' | 'right' | 'center' =
      tapX < windowWidth * 0.42 ? 'left' : tapX > windowWidth * 0.58 ? 'right' : 'center';

    if (
      side !== 'center' &&
      lastTapRef.current.side === side &&
      now - lastTapRef.current.time < 300
    ) {
      if (singleTapTimeoutRef.current) {
        clearTimeout(singleTapTimeoutRef.current);
        singleTapTimeoutRef.current = null;
      }
      lastTapRef.current = { time: now, side };
      handleSeekByDelta(side === 'right' ? 5000 : -5000, side);
      return;
    }

    lastTapRef.current = { time: now, side };
    if (singleTapTimeoutRef.current) clearTimeout(singleTapTimeoutRef.current);
    singleTapTimeoutRef.current = setTimeout(() => {
      setControlsVisible((prev) => {
        const next = !prev;
        if (next && isPlaying) {
          scheduleHideControls();
        } else if (hideControlsTimeoutRef.current) {
          clearTimeout(hideControlsTimeoutRef.current);
        }
        return next;
      });
    }, 240);
  };

  const handleProgressBarPress = async (e: any) => {
    if (!videoRef.current || durationMs <= 0 || progressBarWidth <= 0) return;
    const tapX = Math.max(0, Math.min(progressBarWidth, e?.nativeEvent?.locationX ?? 0));
    const targetMs = Math.round((tapX / progressBarWidth) * durationMs);
    try {
      await videoRef.current.setPositionAsync(targetMs);
      setPositionMs(targetMs);
      if (isPlaying) scheduleHideControls();
    } catch {}
  };

  useEffect(() => {
    if (!testimonyId) {
      setLoading(false);
      setAccessDenied(true);
      return;
    }

    if (!initialTestimony) {
      setLoading(true);
    }

    const unsubscribe = TestimonyService.subscribeToTestimonyById(
      activeChurchId,
      testimonyId,
      async (item) => {
        if (!item) {
          setTestimony(null);
          setAccessDenied(true);
          setLoading(false);
          return;
        }

        const isOwner = Boolean(user?.uid && item.memberId === user.uid);
        const isPublicPublished =
          item.privacy === 'Public' && item.status === 'Published';

        // Strict access enforcement: only owner, church admin, or published public testimony
        if (!isOwner && !isUserAdmin && !isPublicPublished) {
          setTestimony(null);
          setVideoUrl(null);
          setAttachmentUrls({});
          setAccessDenied(true);
          setLoading(false);
          return;
        }

        setAccessDenied(false);
        setTestimony(item);
        setLoading(false);

        // Resolve member profile once per member key
        const mKey = `${item.churchId || activeChurchId}_${item.memberId}_${item.memberPhotoUrl || ''}`;
        if (lastResolvedMemberKeyRef.current !== mKey) {
          lastResolvedMemberKeyRef.current = mKey;
          TestimonyService.getMemberSummary(
            item.churchId || activeChurchId,
            item.memberId,
            item.memberName,
            item.memberPhotoUrl,
            item.memberPhone
          )
            .then((summary) => setMemberInfo(summary))
            .catch(() => {});
        }

        // Resolve video URL only if storage path changed
        if (item.videoStoragePath) {
          if (lastResolvedVideoPathRef.current !== item.videoStoragePath) {
            lastResolvedVideoPathRef.current = item.videoStoragePath;
            const cached = TestimonyService.getCachedSignedMediaUrl(item.videoStoragePath);
            if (cached) {
              setVideoUrl(cached);
              setVideoError(null);
              setVideoLoading(false);
            } else {
              setVideoLoading(true);
              setVideoError(null);
              const signedUrl = await TestimonyService.getSignedMediaUrl(item.videoStoragePath);
              if (signedUrl) {
                setVideoUrl(signedUrl);
              } else {
                setVideoError('Unable to load video stream. Please tap Retry.');
              }
              setVideoLoading(false);
            }
          }
        } else {
          lastResolvedVideoPathRef.current = null;
          setVideoUrl(null);
          setVideoLoading(false);
        }

        // Resolve attachment URLs only if attachment list changed
        if (item.attachmentStoragePaths && item.attachmentStoragePaths.length > 0) {
          const attKey = item.attachmentStoragePaths.map((a) => a.path).join('|');
          if (lastResolvedAttKeyRef.current !== attKey) {
            lastResolvedAttKeyRef.current = attKey;
            const resolvedMap: Record<string, string> = {};
            await Promise.all(
              item.attachmentStoragePaths.map(async (att) => {
                const url = await TestimonyService.getSignedMediaUrl(att.path);
                if (url) resolvedMap[att.path] = url;
              })
            );
            setAttachmentUrls(resolvedMap);
          }
        }
      },
      () => {
        setAccessDenied(true);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [testimonyId, activeChurchId, user?.uid, isUserAdmin]);

  const handleRetryVideo = async () => {
    if (!testimony?.videoStoragePath) return;
    setVideoLoading(true);
    setVideoError(null);
    const signedUrl = await TestimonyService.getSignedMediaUrl(testimony.videoStoragePath);
    if (signedUrl) {
      setVideoUrl(signedUrl);
      if (videoRef.current) {
        try {
          await videoRef.current.loadAsync({ uri: signedUrl }, { shouldPlay: true });
        } catch {
          // Handled by onError callback
        }
      }
    } else {
      setVideoError('Could not load video file. Please check your connection and try again.');
    }
    setVideoLoading(false);
  };

  const handlePlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) {
      if ('error' in status && status.error) {
        setVideoError('Playback error occurred while streaming this video.');
      }
      return;
    }
    setIsPlaying(status.isPlaying);
    setPositionMs(status.positionMillis || 0);
    if (status.durationMillis && status.durationMillis > 0) {
      setDurationMs(status.durationMillis);
    }
    if (status.didJustFinish) {
      setIsPlaying(false);
      setControlsVisible(true);
    }
  };

  const handleOpenAttachment = async (att: TestimonyAttachment) => {
    try {
      setOpeningAttachmentPath(att.path);
      const url =
        attachmentUrls[att.path] || (await TestimonyService.getSignedMediaUrl(att.path));
      if (!url) {
        Alert.alert('Unavailable', 'Could not load this attachment. Please try again.');
        return;
      }

      setViewerDoc({
        url,
        name: att.name || 'Testimony Attachment',
        mimeType: att.mimeType,
      });
    } catch (err: any) {
      console.warn('Could not open attachment:', err);
      Alert.alert('Error', 'Failed to open attachment: ' + (err?.message || 'Unknown error'));
    } finally {
      setOpeningAttachmentPath(null);
    }
  };

  const handleShareTestimony = async () => {
    if (!testimony) return;
    const author = memberInfo?.name || testimony.memberName || 'Church Member';
    const parts = [
      `✨ ${testimony.title}`,
      `Shared by ${author}`,
      testimony.category ? `Category: ${testimony.category}` : '',
      testimony.description?.trim() || '',
      testimony.writtenContent?.trim() &&
      testimony.writtenContent.trim() !== testimony.description?.trim()
        ? testimony.writtenContent.trim()
        : '',
    ].filter(Boolean);

    try {
      await Share.share({
        message: parts.join('\n\n'),
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const getStatusBadgeStyle = (status: TestimonyStatus) => {
    switch (status) {
      case 'Published':
        return {
          bg: isDark ? 'rgba(16, 185, 129, 0.15)' : '#DCFCE7',
          text: isDark ? '#34D399' : '#15803D',
          border: isDark ? 'rgba(16, 185, 129, 0.3)' : '#BBF7D0',
          icon: CheckCircle2,
        };
      case 'Approved':
        return {
          bg: isDark ? 'rgba(59, 130, 246, 0.15)' : '#DBEAFE',
          text: isDark ? '#60A5FA' : '#1D4ED8',
          border: isDark ? 'rgba(59, 130, 246, 0.3)' : '#BFDBFE',
          icon: CheckCircle2,
        };
      case 'Pending Review':
        return {
          bg: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7',
          text: isDark ? '#FBBF24' : '#B45309',
          border: isDark ? 'rgba(245, 158, 11, 0.3)' : '#FDE68A',
          icon: AlertCircle,
        };
      case 'Rejected':
        return {
          bg: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEE2E2',
          text: isDark ? '#F87171' : '#B91C1C',
          border: isDark ? 'rgba(239, 68, 68, 0.3)' : '#FECACA',
          icon: XCircle,
        };
      case 'Private':
      default:
        return {
          bg: isDark ? 'rgba(148, 163, 184, 0.15)' : '#F1F5F9',
          text: isDark ? '#E2E8F0' : '#475569',
          border: isDark ? 'rgba(148, 163, 184, 0.3)' : '#CBD5E1',
          icon: Lock,
        };
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeBg }]} edges={['top']}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={themeBg} />
        <View style={[styles.headerRow, { borderBottomColor: isDark ? '#2E2E2E' : '#CBD5E1' }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.circularBackBtn}
            activeOpacity={0.8}
          >
            <ArrowLeft size={20} color={primaryTextColor} strokeWidth={2.4} />
          </TouchableOpacity>
          <Text style={[styles.headerTitleText, { color: primaryTextColor }]}>Testimony</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={accentColor} />
          <Text style={[styles.loadingTxt, { color: secondaryTextColor }]}>
            Loading testimony...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (accessDenied || !testimony) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeBg }]} edges={['top']}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={themeBg} />
        <View style={[styles.headerRow, { borderBottomColor: isDark ? '#2E2E2E' : '#CBD5E1' }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.circularBackBtn}
            activeOpacity={0.8}
          >
            <ArrowLeft size={20} color={primaryTextColor} strokeWidth={2.4} />
          </TouchableOpacity>
          <Text style={[styles.headerTitleText, { color: primaryTextColor }]}>Testimony</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.centerLoading}>
          <View
            style={[
              styles.unavailableIconWrap,
              { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEE2E2', borderColor },
            ]}
          >
            <Lock size={36} color="#DC2626" />
          </View>
          <Text style={[styles.unavailableTitle, { color: primaryTextColor }]}>
            Testimony Unavailable
          </Text>
          <Text style={[styles.unavailableSubtitle, { color: secondaryTextColor }]}>
            This testimony may have been unpublished, removed, or set to Private by the member.
          </Text>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={[styles.primaryActionBtn, { backgroundColor: accentColor }]}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryActionBtnTxt}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const displayName = memberInfo?.name || testimony.memberName || 'Church Member';
  const displayPhoto = memberInfo?.photoURL || testimony.memberPhotoUrl || null;
  const isOwner = Boolean(user?.uid && testimony.memberId === user.uid);
  const statusBadge = getStatusBadgeStyle(testimony.status);
  const StatusIcon = statusBadge.icon;
  const canSharePublic = testimony.privacy === 'Public' && testimony.status === 'Published';

  const rawDescription = (testimony.description || '').trim();
  const trimmedDescription = /^(video testimony|testimony)$/i.test(rawDescription)
    ? ''
    : rawDescription;
  const trimmedWritten = (testimony.writtenContent || '').trim();
  const showDescriptionSection =
    Boolean(trimmedDescription) && trimmedDescription !== trimmedWritten;
  const showWrittenSection = Boolean(trimmedWritten);

  const primaryDate = formatDate(testimony.publishedAt || testimony.createdAt);
  const submittedDate = formatDate(testimony.createdAt);
  const showSeparateSubmittedDate =
    Boolean(testimony.publishedAt) && Boolean(submittedDate) && submittedDate !== primaryDate;

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: isLandscapeTheater ? '#000000' : themeBg },
      ]}
      edges={isLandscapeTheater ? [] : ['top']}
    >
      <StatusBar
        hidden={isLandscapeTheater}
        barStyle={isDark || isLandscapeTheater ? 'light-content' : 'dark-content'}
        backgroundColor={isLandscapeTheater ? '#000000' : themeBg}
      />

      {/* ── Top Screen Header (Hidden in Landscape Theater) ── */}
      {!isLandscapeTheater ? (
        <View style={[styles.headerRow, { borderBottomColor: isDark ? '#2E2E2E' : '#CBD5E1' }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.circularBackBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.8}
          >
            <ArrowLeft size={20} color={primaryTextColor} strokeWidth={2.4} />
          </TouchableOpacity>

          <Text style={[styles.headerTitleText, { color: primaryTextColor }]} numberOfLines={1}>
            {hasVideo ? 'Video Testimony' : 'Testimony Details'}
          </Text>

          <View style={styles.headerRightActions}>
            {canSharePublic ? (
              <TouchableOpacity
                onPress={handleShareTestimony}
                style={[styles.headerIconBtn, { backgroundColor: cardBg, borderColor }]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.8}
              >
                <Share2 size={16} color={primaryTextColor} />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 38 }} />
            )}
          </View>
        </View>
      ) : null}

      {/* ── PINNED VIDEO PLAYER AT VERY TOP (YouTube Watch Layout) ── */}
      {hasVideo ? (
        <View
          style={
            isLandscapeTheater
              ? { width: windowWidth, height: windowHeight, backgroundColor: '#000000' }
              : styles.topVideoSection
          }
        >
          <View
            style={[
              styles.topVideoPlayerBox,
              isLandscapeTheater
                ? { width: windowWidth, height: windowHeight }
                : { width: windowWidth, height: portraitVideoHeight },
            ]}
          >
            {videoLoading ? (
              <View style={styles.videoStateOverlay}>
                <ActivityIndicator size="large" color="#FFFFFF" />
                <Text style={styles.videoStateText}>Loading video stream...</Text>
              </View>
            ) : videoError ? (
              <View style={styles.videoStateOverlay}>
                <AlertCircle size={30} color="#EF4444" />
                <Text style={styles.videoErrorText}>{videoError}</Text>
                <TouchableOpacity
                  style={[styles.retryBtn, { backgroundColor: accentColor }]}
                  onPress={handleRetryVideo}
                >
                  <RotateCcw size={14} color="#FFFFFF" />
                  <Text style={styles.retryBtnText}>Retry Video</Text>
                </TouchableOpacity>
              </View>
            ) : videoUrl ? (
              <>
                <Video
                  ref={videoRef}
                  source={{ uri: videoUrl }}
                  style={styles.videoPlayer}
                  useNativeControls={false}
                  resizeMode={ResizeMode.CONTAIN}
                  shouldPlay={true}
                  progressUpdateIntervalMillis={250}
                  onFullscreenUpdate={handleNativeFullscreenUpdate}
                  onPlaybackStatusUpdate={handlePlaybackStatusUpdate}
                  onError={() =>
                    setVideoError('Unable to play this video format on your device. Please tap Retry.')
                  }
                />

                {/* Touch Layer: Single tap toggles controls; Double-tap left (-5s) / right (+5s) */}
                <Pressable
                  style={StyleSheet.absoluteFill}
                  onPress={handleVideoSurfacePress}
                />

                {/* YouTube-Style Double-Tap Seek Feedback Indicator */}
                {seekFeedback ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.ytSeekBadge,
                      seekFeedback.side === 'left'
                        ? styles.ytSeekBadgeLeft
                        : styles.ytSeekBadgeRight,
                    ]}
                  >
                    {seekFeedback.side === 'left' ? (
                      <RotateCcw size={20} color="#FFFFFF" strokeWidth={2.4} />
                    ) : (
                      <RotateCw size={20} color="#FFFFFF" strokeWidth={2.4} />
                    )}
                    <Text style={styles.ytSeekBadgeTxt}>
                      {seekFeedback.side === 'left'
                        ? `-${seekFeedback.seconds}s`
                        : `+${seekFeedback.seconds}s`}
                    </Text>
                  </View>
                ) : null}

                {/* Clean YouTube-Style Controls Overlay (Only Play/Pause in center — no Prev/Next) */}
                {(controlsVisible || !isPlaying) ? (
                  <View pointerEvents="box-none" style={styles.ytControlsOverlay}>
                    <TouchableOpacity
                      style={styles.ytCenterPlayBtn}
                      onPress={handleTogglePlayPause}
                      activeOpacity={0.82}
                      hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                    >
                      {isPlaying ? (
                        <Pause size={28} color="#FFFFFF" fill="#FFFFFF" />
                      ) : (
                        <Play size={28} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
                      )}
                    </TouchableOpacity>

                    {/* Bottom Time + Seek Bar + Fullscreen */}
                    <LinearGradient
                      colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']}
                      style={styles.ytBottomControlsBar}
                    >
                      <View style={styles.ytBottomMetaRow}>
                        <Text style={styles.ytTimeLabel}>
                          {formatVideoTime(positionMs)} / {formatVideoTime(durationMs)}
                        </Text>
                        <TouchableOpacity
                          onPress={toggleVideoOrientation}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          activeOpacity={0.8}
                        >
                          {isLandscapeTheater ? (
                            <Minimize2 size={18} color="#FFFFFF" />
                          ) : (
                            <Maximize2 size={18} color="#FFFFFF" />
                          )}
                        </TouchableOpacity>
                      </View>

                      <Pressable
                        style={styles.ytProgressHitArea}
                        onLayout={(e) => setProgressBarWidth(e.nativeEvent.layout.width)}
                        onPress={handleProgressBarPress}
                      >
                        <View style={styles.ytProgressTrack}>
                          <View
                            style={[
                              styles.ytProgressFill,
                              {
                                width:
                                  durationMs > 0
                                    ? `${Math.min(100, Math.max(0, (positionMs / durationMs) * 100))}%`
                                    : '0%',
                              },
                            ]}
                          />
                        </View>
                      </Pressable>
                    </LinearGradient>
                  </View>
                ) : null}
              </>
            ) : null}

            {isLandscapeTheater ? (
              <View
                pointerEvents="box-none"
                style={[
                  styles.landscapeOverlayBar,
                  {
                    top: Math.max(insets.top, 12),
                    left: Math.max(insets.left, 16),
                    right: Math.max(insets.right, 16),
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.landscapePillBtn}
                  onPress={() => navigation.goBack()}
                  activeOpacity={0.8}
                >
                  <ArrowLeft size={18} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.landscapePillBtn}
                  onPress={toggleVideoOrientation}
                  activeOpacity={0.8}
                >
                  <Minimize2 size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* ── DETAILS SECTION BELOW VIDEO (YouTube Watch Layout, Every Text Preserved) ── */}
      {!isLandscapeTheater ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Title, Clean Date/Category Line & YouTube-Style Description */}
          <View style={styles.titleBlock}>
            <Text style={[styles.testimonyTitle, { color: primaryTextColor }]} selectable>
              {testimony.title}
            </Text>

            <View style={styles.cleanMetaLine}>
              <View style={styles.inlineMetaChip}>
                <Calendar size={12.5} color={secondaryTextColor} />
                <Text style={[styles.metaDateText, { color: secondaryTextColor }]}>
                  {primaryDate || 'Recently'}
                </Text>
              </View>

              {testimony.category ? (
                <>
                  <Text style={[styles.cleanMetaDot, { color: secondaryTextColor }]}>•</Text>
                  <Text style={[styles.cleanMetaAccent, { color: accentColor }]}>
                    {testimony.category}
                  </Text>
                </>
              ) : null}
            </View>

            {showDescriptionSection ? (
              <View
                style={[
                  styles.ytDescriptionBox,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F1F5F9',
                    borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0',
                  },
                ]}
              >
                <Text style={[styles.ytDescriptionText, { color: primaryTextColor }]} selectable>
                  {trimmedDescription}
                </Text>
              </View>
            ) : null}
          </View>

          {/* 2. YouTube Action Row: Profile Circle + Document Pill (in Subscribe slot) + Share */}
          <View style={styles.ytActionRow}>
            <TouchableOpacity
              onPress={() => setShowProfileCardModal(true)}
              activeOpacity={0.82}
              style={styles.ytProfileBtnWrap}
            >
              <View
                style={[
                  styles.ytProfileRing,
                  {
                    borderColor: isDark
                      ? 'rgba(255,255,255,0.22)'
                      : 'rgba(192,57,43,0.28)',
                  },
                ]}
              >
                {displayPhoto ? (
                  <CachedImage source={{ uri: displayPhoto }} style={styles.avatarImg} />
                ) : (
                  <LinearGradient
                    colors={[accentColor, isDark ? '#7F1D1D' : '#991B1B']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.avatarGradientFallback}
                  >
                    <User size={18} color="#FFFFFF" strokeWidth={2.2} />
                  </LinearGradient>
                )}
              </View>
            </TouchableOpacity>

            {testimony.attachmentStoragePaths &&
            testimony.attachmentStoragePaths.length > 0 ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  const atts = testimony.attachmentStoragePaths;
                  if (atts.length === 1) {
                    handleOpenAttachment(atts[0]);
                  } else {
                    setShowDocumentsModal(true);
                  }
                }}
                disabled={Boolean(openingAttachmentPath)}
                style={[
                  styles.ytSubscribeDocPill,
                  {
                    backgroundColor: isDark ? '#F4F4F5' : '#0F172A',
                  },
                ]}
              >
                {openingAttachmentPath ? (
                  <ActivityIndicator
                    size="small"
                    color={isDark ? '#0F172A' : '#FFFFFF'}
                  />
                ) : (
                  <>
                    <FileText
                      size={14}
                      color={isDark ? '#0F172A' : '#FFFFFF'}
                      strokeWidth={2.2}
                    />
                    <Text
                      style={[
                        styles.ytSubscribeDocPillText,
                        { color: isDark ? '#0F172A' : '#FFFFFF' },
                      ]}
                    >
                      {testimony.attachmentStoragePaths.length === 1
                        ? 'Document'
                        : `Documents (${testimony.attachmentStoragePaths.length})`}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => setShowProfileCardModal(true)}
                activeOpacity={0.8}
                style={{ flex: 1 }}
              >
                <Text
                  style={[styles.ytChannelNameInline, { color: primaryTextColor }]}
                  numberOfLines={1}
                >
                  {displayName}
                </Text>
              </TouchableOpacity>
            )}

            <View style={styles.ytActionRowRight}>
              {canSharePublic ? (
                <TouchableOpacity
                  onPress={handleShareTestimony}
                  activeOpacity={0.82}
                  style={[
                    styles.ytIconActionPill,
                    {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
                      borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                    },
                  ]}
                >
                  <Share2 size={15} color={primaryTextColor} />
                  <Text style={[styles.ytIconActionPillText, { color: primaryTextColor }]}>
                    Share
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* 3. Full Written Testimony Card (Full Text, Zero Truncation) */}
          {showWrittenSection ? (
            <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
              <View style={styles.sectionHeaderRow}>
                <View
                  style={[
                    styles.sectionIconTile,
                    { backgroundColor: isDark ? 'rgba(248, 113, 113, 0.14)' : 'rgba(192, 57, 43, 0.1)' },
                  ]}
                >
                  <BookOpen size={15} color={accentColor} />
                </View>
                <Text style={[styles.sectionHeaderTitle, { color: primaryTextColor }]}>
                  Written Testimony
                </Text>
              </View>
              <Text style={[styles.writtenBodyText, { color: primaryTextColor }]} selectable>
                {trimmedWritten}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      {/* ── BLURRED PROFILE / MEMBER INFO MODAL (Opens on Profile Circle Tap) ── */}
      <Modal
        visible={showProfileCardModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowProfileCardModal(false)}
      >
        <View style={styles.blurModalRoot}>
          <BlurView
            intensity={isDark ? 45 : 65}
            tint={isDark ? 'dark' : 'light'}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark
                  ? 'rgba(0, 0, 0, 0.45)'
                  : 'rgba(15, 23, 42, 0.28)',
              },
            ]}
          />
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setShowProfileCardModal(false)}
          />

          <View
            style={[
              styles.blurPopupCard,
              { backgroundColor: cardBg, borderColor },
            ]}
          >
            <TouchableOpacity
              onPress={() => setShowProfileCardModal(false)}
              style={[
                styles.popupCloseBtn,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
                },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.8}
            >
              <X size={18} color={primaryTextColor} />
            </TouchableOpacity>

            <View style={styles.popupAvatarCenter}>
              <View
                style={[
                  styles.popupAvatarRing,
                  {
                    borderColor: isDark
                      ? 'rgba(255,255,255,0.18)'
                      : 'rgba(192,57,43,0.28)',
                  },
                ]}
              >
                {displayPhoto ? (
                  <CachedImage source={{ uri: displayPhoto }} style={styles.popupAvatarImg} />
                ) : (
                  <LinearGradient
                    colors={[accentColor, isDark ? '#7F1D1D' : '#991B1B']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.popupAvatarGradientFallback}
                  >
                    <User size={28} color="#FFFFFF" strokeWidth={2.2} />
                  </LinearGradient>
                )}
              </View>

              <Text style={[styles.popupMemberName, { color: primaryTextColor }]} selectable>
                {displayName}
              </Text>
              <Text style={[styles.popupMemberRole, { color: secondaryTextColor }]}>
                {memberInfo?.role || 'Rhema Member'}
              </Text>
            </View>

            <View
              style={[
                styles.popupInfoTable,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F8FAFC',
                  borderColor,
                },
              ]}
            >
              <View style={styles.popupInfoRow}>
                <Calendar size={14} color={secondaryTextColor} />
                <Text style={[styles.popupInfoLabel, { color: secondaryTextColor }]}>
                  {testimony.publishedAt ? 'Published' : 'Shared Date'}
                </Text>
                <Text style={[styles.popupInfoValue, { color: primaryTextColor }]}>
                  {primaryDate || 'Recently'}
                </Text>
              </View>

              {showSeparateSubmittedDate ? (
                <View style={[styles.popupInfoRow, styles.popupInfoRowBorder, { borderTopColor: borderColor }]}>
                  <Calendar size={14} color={secondaryTextColor} />
                  <Text style={[styles.popupInfoLabel, { color: secondaryTextColor }]}>
                    Submitted
                  </Text>
                  <Text style={[styles.popupInfoValue, { color: primaryTextColor }]}>
                    {submittedDate}
                  </Text>
                </View>
              ) : null}

              {testimony.category ? (
                <View style={[styles.popupInfoRow, styles.popupInfoRowBorder, { borderTopColor: borderColor }]}>
                  <Sparkles size={14} color={accentColor} />
                  <Text style={[styles.popupInfoLabel, { color: secondaryTextColor }]}>
                    Category
                  </Text>
                  <Text style={[styles.popupInfoValue, { color: primaryTextColor }]}>
                    {testimony.category}
                  </Text>
                </View>
              ) : null}

              {testimony.reviewedByName ? (
                <View style={[styles.popupInfoRow, styles.popupInfoRowBorder, { borderTopColor: borderColor }]}>
                  <CheckCircle2 size={14} color={isDark ? '#34D399' : '#15803D'} />
                  <Text style={[styles.popupInfoLabel, { color: secondaryTextColor }]}>
                    Reviewed By
                  </Text>
                  <Text style={[styles.popupInfoValue, { color: primaryTextColor }]}>
                    {testimony.reviewedByName}
                    {testimony.reviewedAt ? ` • ${formatDate(testimony.reviewedAt)}` : ''}
                  </Text>
                </View>
              ) : null}

              {(isOwner || isUserAdmin) ? (
                <View style={[styles.popupInfoRow, styles.popupInfoRowBorder, { borderTopColor: borderColor }]}>
                  <StatusIcon size={14} color={statusBadge.text} />
                  <Text style={[styles.popupInfoLabel, { color: secondaryTextColor }]}>
                    Status
                  </Text>
                  <Text style={[styles.popupInfoValue, { color: statusBadge.text }]}>
                    {testimony.status} ({testimony.privacy})
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Rejection Note Alert */}
            {(isOwner || isUserAdmin) &&
              testimony.status === 'Rejected' &&
              testimony.rejectionReason && (
                <View
                  style={[
                    styles.rejectionBox,
                    {
                      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEE2E2',
                      borderColor: isDark ? 'rgba(239, 68, 68, 0.3)' : '#FECACA',
                    },
                  ]}
                >
                  <AlertCircle size={15} color="#DC2626" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rejectionTitle}>Admin Review Note</Text>
                    <Text style={styles.rejectionReasonText} selectable>
                      {testimony.rejectionReason}
                    </Text>
                  </View>
                </View>
              )}

            {/* Private Notice */}
            {testimony.privacy === 'Private' && (
              <View
                style={[
                  styles.privateNoticeBox,
                  {
                    backgroundColor: subtleBg,
                    borderColor,
                  },
                ]}
              >
                <Lock size={14} color={secondaryTextColor} />
                <Text style={[styles.privateNoticeText, { color: secondaryTextColor }]}>
                  Private Testimony — Visible only to you and authorized Church Admins.
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ── BLURRED SUPPORTING DOCUMENTS MODAL (When Multiple Documents Exist) ── */}
      <Modal
        visible={showDocumentsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDocumentsModal(false)}
      >
        <View style={styles.blurModalRoot}>
          <BlurView
            intensity={isDark ? 45 : 65}
            tint={isDark ? 'dark' : 'light'}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark
                  ? 'rgba(0, 0, 0, 0.45)'
                  : 'rgba(15, 23, 42, 0.28)',
              },
            ]}
          />
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setShowDocumentsModal(false)}
          />

          <View
            style={[
              styles.blurPopupCard,
              { backgroundColor: cardBg, borderColor, maxHeight: '78%' },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View
                style={[
                  styles.sectionIconTile,
                  { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(37, 99, 235, 0.1)' },
                ]}
              >
                <FileText size={15} color={isDark ? '#38BDF8' : '#2563EB'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionHeaderTitle, { color: primaryTextColor }]}>
                  Supporting Documents
                </Text>
                <Text style={[styles.sectionSubCount, { color: secondaryTextColor }]}>
                  {testimony.attachmentStoragePaths?.length || 0} attachments
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowDocumentsModal(false)}
                style={[
                  styles.popupCloseBtnInline,
                  { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' },
                ]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={17} color={primaryTextColor} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.attachmentsStack}>
                {(testimony.attachmentStoragePaths || []).map((att, idx) => {
                  const isImg =
                    att.mimeType?.toLowerCase().includes('image') ||
                    /\.(jpg|jpeg|png)$/i.test(att.name || '');
                  const resolvedImgUrl = attachmentUrls[att.path];
                  const isOpening = openingAttachmentPath === att.path;
                  const docAccent = isImg
                    ? (isDark ? '#38BDF8' : '#0284C7')
                    : (isDark ? '#F87171' : '#DC2626');
                  const docTint = isImg
                    ? (isDark ? 'rgba(56, 189, 248, 0.14)' : '#E0F2FE')
                    : (isDark ? 'rgba(248, 113, 113, 0.14)' : '#FEE2E2');

                  return (
                    <View
                      key={`${att.path}_${idx}`}
                      style={[
                        styles.attachmentItemCard,
                        {
                          backgroundColor: isDark ? '#18181B' : '#F8FAFC',
                          borderColor,
                        },
                      ]}
                    >
                      {isImg && resolvedImgUrl ? (
                        <TouchableOpacity
                          activeOpacity={0.9}
                          onPress={() => {
                            setShowDocumentsModal(false);
                            setPreviewImageUri(resolvedImgUrl);
                          }}
                          style={styles.inlineImagePreviewWrap}
                        >
                          <CachedImage
                            source={{ uri: resolvedImgUrl }}
                            style={styles.inlineImagePreview}
                            resizeMode="cover"
                          />
                          <View style={styles.imagePreviewOverlayPill}>
                            <Eye size={12} color="#FFFFFF" />
                            <Text style={styles.imagePreviewOverlayText}>Preview</Text>
                          </View>
                        </TouchableOpacity>
                      ) : null}

                      <TouchableOpacity
                        style={styles.attachmentRowInner}
                        onPress={() => {
                          setShowDocumentsModal(false);
                          handleOpenAttachment(att);
                        }}
                        disabled={isOpening}
                        activeOpacity={0.8}
                      >
                        <View style={[styles.attachmentIconBox, { backgroundColor: docTint }]}>
                          {isImg ? (
                            <ImageIcon size={18} color={docAccent} />
                          ) : (
                            <FileText size={18} color={docAccent} />
                          )}
                        </View>

                        <View style={{ flex: 1 }}>
                          <Text style={[styles.attachmentName, { color: primaryTextColor }]}>
                            {att.name || `Attachment ${idx + 1}`}
                          </Text>
                          <Text style={[styles.attachmentMeta, { color: secondaryTextColor }]}>
                            {isImg ? 'Image' : 'PDF Document'}
                            {att.sizeBytes ? ` • ${formatFileSize(att.sizeBytes)}` : ''}
                          </Text>
                        </View>

                        {isOpening ? (
                          <ActivityIndicator size="small" color={accentColor} />
                        ) : (
                          <View
                            style={[
                              styles.openAttachmentPill,
                              {
                                backgroundColor: cardBg,
                                borderColor,
                              },
                            ]}
                          >
                            <Text style={[styles.openAttachmentChipText, { color: primaryTextColor }]}>
                              {isImg ? 'View' : 'Open'}
                            </Text>
                            <ChevronRight size={13} color={secondaryTextColor} />
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Full-Screen Image Attachment Modal */}
      <Modal
        visible={Boolean(previewImageUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImageUri(null)}
      >
        <View style={styles.imageModalBackdrop}>
          <TouchableOpacity
            style={styles.imageModalCloseBtn}
            onPress={() => setPreviewImageUri(null)}
          >
            <X size={24} color="#FFFFFF" />
          </TouchableOpacity>
          {previewImageUri ? (
            <CachedImage
              source={{ uri: previewImageUri }}
              style={styles.fullScreenImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>

      {/* ── IN-APP DOCUMENT VIEWER (PDFs & Documents with Zoom & Scroll) ── */}
      <InAppDocumentViewerModal
        visible={Boolean(viewerDoc)}
        doc={viewerDoc}
        onClose={() => setViewerDoc(null)}
      />
    </SafeAreaView>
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
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  circularBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleText: {
    fontSize: 18,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 38,
    justifyContent: 'flex-end',
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  loadingTxt: {
    marginTop: 12,
    fontSize: 13.5,
  },
  unavailableIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginBottom: 16,
  },
  unavailableTitle: {
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  unavailableSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  primaryActionBtn: {
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  primaryActionBtnTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  // Top Pinned Video Player (YouTube Watch Layout)
  topVideoSection: {
    width: '100%',
    backgroundColor: '#000000',
  },
  topVideoPlayerBox: {
    width: '100%',
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  videoPlayer: {
    width: '100%',
    height: '100%',
  },
  ytControlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ytCenterPlayBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ytSeekBadge: {
    position: 'absolute',
    top: '50%',
    marginTop: -36,
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  ytSeekBadgeLeft: {
    left: 28,
  },
  ytSeekBadgeRight: {
    right: 28,
  },
  ytSeekBadgeTxt: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  ytBottomControlsBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 10,
  },
  ytBottomMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  ytTimeLabel: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  ytProgressHitArea: {
    width: '100%',
    paddingVertical: 6,
    justifyContent: 'center',
  },
  ytProgressTrack: {
    width: '100%',
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
    overflow: 'hidden',
  },
  ytProgressFill: {
    height: '100%',
    backgroundColor: '#EF4444',
    borderRadius: 2,
  },
  videoStateOverlay: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoStateText: {
    color: '#E2E8F0',
    fontSize: 13,
    marginTop: 10,
  },
  videoErrorText: {
    color: '#FCA5A5',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 14,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  landscapeOverlayBar: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  landscapePillBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Scrollable Details Below Video
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  titleBlock: {
    marginBottom: 14,
  },
  testimonyTitle: {
    fontSize: 20.5,
    fontWeight: '800',
    lineHeight: 27,
    letterSpacing: -0.25,
    marginBottom: 8,
  },
  cleanMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  inlineMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaDateText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  cleanMetaDot: {
    fontSize: 11.5,
    opacity: 0.65,
  },
  cleanMetaAccent: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  ytDescriptionBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  ytDescriptionText: {
    fontSize: 14.5,
    lineHeight: 21.5,
  },
  ytActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  ytProfileBtnWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ytProfileRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ytSubscribeDocPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9.5,
    borderRadius: 20,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
  },
  ytSubscribeDocPillText: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  ytChannelNameInline: {
    fontSize: 15,
    fontWeight: '700',
  },
  ytActionRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 'auto',
  },
  ytIconActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8.5,
    borderRadius: 20,
    borderWidth: 1,
  },
  ytIconActionPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  blurModalRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  blurPopupCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    elevation: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
  },
  popupCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 5,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupCloseBtnInline: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupAvatarCenter: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  popupAvatarRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    padding: 2.5,
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
  },
  popupAvatarGradientFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupMemberName: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 2,
  },
  popupMemberRole: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  popupInfoTable: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  popupInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
  },
  popupInfoRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  popupInfoLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    minWidth: 82,
  },
  popupInfoValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  avatarGradientFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectionBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  rejectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
    marginBottom: 2,
  },
  rejectionReasonText: {
    fontSize: 13,
    color: '#DC2626',
    lineHeight: 18,
  },
  privateNoticeBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  privateNoticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  sectionIconTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  sectionSubCount: {
    fontSize: 11.5,
    marginTop: 1,
  },
  writtenBodyText: {
    fontSize: 15,
    lineHeight: 24,
  },
  attachmentsStack: {
    gap: 10,
  },
  attachmentItemCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  inlineImagePreviewWrap: {
    width: '100%',
    height: 180,
    position: 'relative',
  },
  inlineImagePreview: {
    width: '100%',
    height: '100%',
  },
  imagePreviewOverlayPill: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  imagePreviewOverlayText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  attachmentRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  attachmentIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachmentName: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  attachmentMeta: {
    fontSize: 11.5,
  },
  openAttachmentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  openAttachmentChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  imageModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalCloseBtn: {
    position: 'absolute',
    top: 52,
    right: 20,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullScreenImage: {
    width: '94%',
    height: '80%',
  },
});
