import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MessageCircle, ShieldCheck, X } from 'lucide-react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from '../../../context/ThemeContext';
import { getChatThemePalette } from '../constants/chatTheme';
import { rhemaChatService } from '../services/rhemaChatService';

interface FloatingChatFabProps {
  churchId: string;
  userId?: string;
  isGuest?: boolean;
  visible?: boolean;
  onPress: () => void;
  showAdminView?: boolean;
  adminViewLabel?: string;
  messagesLabel?: string;
  onPressAdminView?: () => void;
}

/**
 * Modern Bento / Quick-Hub icon (3 rounded squircles + 1 rotated accent tile)
 */
function ModernHubIcon({ size = 23, accent = '#FCD34D' }: { size?: number; accent?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3.2"
        y="3.2"
        width="7.4"
        height="7.4"
        rx="2.5"
        stroke="#FFFFFF"
        strokeWidth="2"
      />
      <Path
        d="M16.9 3.1L20.9 7.1C21.5 7.7 21.5 8.6 20.9 9.2L16.9 13.2C16.3 13.8 15.4 13.8 14.8 13.2L10.8 9.2C10.2 8.6 10.2 7.7 10.8 7.1L14.8 3.1C15.4 2.5 16.3 2.5 16.9 3.1Z"
        fill={accent}
      />
      <Rect
        x="3.2"
        y="13.4"
        width="7.4"
        height="7.4"
        rx="2.5"
        stroke="#FFFFFF"
        strokeWidth="2"
      />
      <Rect
        x="13.4"
        y="13.4"
        width="7.4"
        height="7.4"
        rx="2.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeOpacity="0.85"
      />
    </Svg>
  );
}

export default function FloatingChatFab({
  churchId,
  userId,
  isGuest = false,
  visible = true,
  onPress,
  showAdminView = false,
  adminViewLabel = 'Admin View',
  messagesLabel = 'Messages',
  onPressAdminView,
}: FloatingChatFabProps) {
  const insets = useSafeAreaInsets();
  const { appearance, accentColor, isDark, navBarStyle } = useTheme();
  const [unreadCount, setUnreadCount] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [backdropMounted, setBackdropMounted] = useState(false);

  const anim = useRef(new Animated.Value(0)).current;
  const item1Anim = useRef(new Animated.Value(0)).current;
  const item2Anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!userId || isGuest) {
      setUnreadCount(0);
      return;
    }
    const unsub = rhemaChatService.subscribeInbox(churchId, userId, (_, total) => {
      setUnreadCount(total);
    });
    return () => unsub();
  }, [churchId, userId, isGuest]);

  const closeMenu = useCallback(() => {
    setExpanded(false);
  }, []);

  useEffect(() => {
    if (!visible && expanded) {
      setExpanded(false);
    }
  }, [visible, expanded]);

  useEffect(() => {
    if (!showAdminView && expanded) {
      setExpanded(false);
    }
  }, [showAdminView, expanded]);

  useEffect(() => {
    if (expanded) {
      setBackdropMounted(true);
      Animated.parallel([
        Animated.timing(anim, {
          toValue: 1,
          duration: 210,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.stagger(45, [
          Animated.spring(item2Anim, {
            toValue: 1,
            friction: 7.5,
            tension: 85,
            useNativeDriver: true,
          }),
          Animated.spring(item1Anim, {
            toValue: 1,
            friction: 7.5,
            tension: 85,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    } else if (backdropMounted) {
      Animated.parallel([
        Animated.timing(anim, {
          toValue: 0,
          duration: 160,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(item1Anim, {
          toValue: 0,
          duration: 140,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(item2Anim, {
          toValue: 0,
          duration: 150,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setBackdropMounted(false);
        }
      });
    }
  }, [expanded, backdropMounted, anim, item1Anim, item2Anim]);

  useEffect(() => {
    if (!expanded) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeMenu();
      return true;
    });
    return () => sub.remove();
  }, [expanded, closeMenu]);

  if (!visible) return null;

  const palette = getChatThemePalette(appearance, accentColor, isDark);

  const bottomSafe = insets?.bottom || 0;
  const deviceBottomInset = bottomSafe > 0 ? bottomSafe : Platform.OS === 'ios' ? 10 : 4;
  const capsuleClearance = 52 + deviceBottomInset;
  const pillClearance =
    54 +
    Math.max(
      bottomSafe + (Platform.OS === 'ios' ? 14 : 10),
      Platform.OS === 'android' ? 16 : 24
    );
  const bottomOffset = (navBarStyle === 'pill' ? pillClearance : capsuleClearance) + 14;

  const isSpeedDial = Boolean(showAdminView && onPressAdminView);

  const handleMainPress = () => {
    if (!isSpeedDial) {
      onPress();
      return;
    }
    setExpanded((prev) => !prev);
  };

  const handleSelectMessages = () => {
    setExpanded(false);
    onPress();
  };

  const handleSelectAdmin = () => {
    setExpanded(false);
    onPressAdminView?.();
  };

  // Morph animations for modern hub -> close icon
  const hubIconOpacity = anim.interpolate({
    inputRange: [0, 0.55],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const hubIconScale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.65],
  });
  const closeIconOpacity = anim.interpolate({
    inputRange: [0.35, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const closeIconRotate = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-60deg', '0deg'],
  });
  const triggerScale = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.94, 1],
  });

  return (
    <View style={styles.overlayRoot} pointerEvents={expanded ? 'auto' : 'box-none'}>
      {/* Soft, See-Through Frosted Blur Backdrop */}
      {isSpeedDial && backdropMounted ? (
        <Animated.View
          style={[styles.backdropContainer, { opacity: anim }]}
          pointerEvents={expanded ? 'auto' : 'none'}
        >
          <BlurView
            intensity={Platform.OS === 'ios' ? 15 : 20}
            tint={palette.isDark ? 'dark' : 'light'}
            experimentalBlurMethod="dimezisBlurView"
            blurReductionFactor={6}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: palette.isDark
                  ? 'rgba(8, 12, 20, 0.16)'
                  : 'rgba(15, 23, 42, 0.08)',
              },
            ]}
          />
          <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} />
        </Animated.View>
      ) : null}

      {/* Anchored FAB Column */}
      <View style={[styles.fabColumn, { bottom: bottomOffset }]} pointerEvents="box-none">
        {isSpeedDial && backdropMounted ? (
          <View style={styles.actionsStack} pointerEvents={expanded ? 'box-none' : 'none'}>
            {/* Action 1: Left Label Card + Right Round Icon Circle (Both Clickable) */}
            <Animated.View
              style={[
                styles.actionItemWrap,
                {
                  opacity: item1Anim,
                  transform: [
                    {
                      translateY: item1Anim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [20, 0],
                      }),
                    },
                    {
                      scale: item1Anim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.88, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={handleSelectAdmin}
                accessibilityRole="button"
                accessibilityLabel={adminViewLabel}
                style={styles.actionRowTouch}
              >
                <View style={styles.leftLabelCard}>
                  <Text style={styles.leftLabelText} numberOfLines={1}>
                    {adminViewLabel}
                  </Text>
                </View>

                <View style={styles.roundCircleOuter}>
                  <LinearGradient
                    colors={['#222226', '#09090B']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.roundCircleFill}
                  >
                    <ShieldCheck size={22} color="#FCD34D" strokeWidth={2.2} />
                  </LinearGradient>
                </View>
              </TouchableOpacity>
            </Animated.View>

            {/* Action 2: Left Label Card + Right Round Icon Circle (Both Clickable) */}
            <Animated.View
              style={[
                styles.actionItemWrap,
                {
                  opacity: item2Anim,
                  transform: [
                    {
                      translateY: item2Anim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [14, 0],
                      }),
                    },
                    {
                      scale: item2Anim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.88, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={handleSelectMessages}
                accessibilityRole="button"
                accessibilityLabel={messagesLabel}
                style={styles.actionRowTouch}
              >
                <View style={styles.leftLabelCard}>
                  <Text style={styles.leftLabelText} numberOfLines={1}>
                    {messagesLabel}
                  </Text>
                </View>

                <View style={styles.circleBadgeWrap}>
                  <View style={styles.roundCircleOuter}>
                    <LinearGradient
                      colors={['#222226', '#09090B']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.roundCircleFill}
                    >
                      <MessageCircle size={22} color="#FFFFFF" strokeWidth={2.2} />
                    </LinearGradient>
                  </View>

                  {unreadCount > 0 ? (
                    <View style={styles.miniBadge} pointerEvents="none">
                      <Text style={styles.badgeText}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            </Animated.View>
          </View>
        ) : null}

        {/* Modern Black Squircle Trigger Button */}
        <Animated.View style={[styles.mainFabWrap, { transform: [{ scale: triggerScale }] }]}>
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={handleMainPress}
            accessibilityRole="button"
            accessibilityLabel={
              isSpeedDial
                ? expanded
                  ? 'Close quick menu'
                  : 'Open quick menu'
                : 'Open Church Chats'
            }
            style={styles.mainSquircle}
          >
            <LinearGradient
              colors={expanded ? ['#27272A', '#09090B'] : ['#1F1F23', '#09090B']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.squircleFill}
            >
              <View style={styles.specularRim} pointerEvents="none" />

              {isSpeedDial ? (
                <>
                  <Animated.View
                    style={[
                      styles.iconLayer,
                      {
                        opacity: hubIconOpacity,
                        transform: [{ scale: hubIconScale }],
                      },
                    ]}
                  >
                    <ModernHubIcon size={23} accent="#FCD34D" />
                  </Animated.View>

                  <Animated.View
                    style={[
                      styles.iconLayer,
                      {
                        opacity: closeIconOpacity,
                        transform: [{ rotate: closeIconRotate }],
                      },
                    ]}
                  >
                    <X size={23} color="#FFFFFF" strokeWidth={2.4} />
                  </Animated.View>
                </>
              ) : (
                <MessageCircle size={23} color="#FFFFFF" strokeWidth={2.2} />
              )}
            </LinearGradient>
          </TouchableOpacity>

          {unreadCount > 0 && !expanded ? (
            <View style={styles.badge} pointerEvents="none">
              <Text style={styles.badgeText}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10050,
    elevation: 40,
  },
  backdropContainer: {
    ...StyleSheet.absoluteFillObject,
  },
  fabColumn: {
    position: 'absolute',
    right: 18,
    alignItems: 'flex-end',
  },
  actionsStack: {
    alignItems: 'flex-end',
    marginBottom: 14,
    gap: 14,
  },
  actionItemWrap: {
    alignSelf: 'flex-end',
    marginRight: 1,
  },
  actionRowTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  leftLabelCard: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
  },
  leftLabelText: {
    color: '#0B1320',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
  circleBadgeWrap: {
    position: 'relative',
  },
  roundCircleOuter: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  roundCircleFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainFabWrap: {
    position: 'relative',
  },
  mainSquircle: {
    width: 54,
    height: 54,
    borderRadius: 18,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.34,
    shadowRadius: 14,
    elevation: 12,
  },
  squircleFill: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 6,
    right: 6,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  iconLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 21,
    height: 21,
    borderRadius: 10.5,
    backgroundColor: '#EF4444',
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 14,
  },
  miniBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 11,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});
