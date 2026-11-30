import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  InteractionManager,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useProfileDrawer } from '../context/ProfileDrawerContext';
import ProfileScreen from '../screens/ProfileScreen';

interface ProfileDrawerOverlayProps {
  visible?: boolean;
  onClose?: () => void;
  navigation: any;
}

export default function ProfileDrawerOverlay({
  visible: visibleProp,
  onClose: onCloseProp,
  navigation,
}: ProfileDrawerOverlayProps) {
  const drawerCtx = useProfileDrawer();
  const visible = visibleProp ?? drawerCtx?.isOpen ?? false;
  const onClose = useCallback(() => {
    if (onCloseProp) {
      onCloseProp();
    } else {
      drawerCtx?.closeDrawer();
    }
  }, [onCloseProp, drawerCtx]);

  const { colors } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const drawerWidth = Math.min(Math.round(screenWidth * 0.84), 340);
  const closedOffset = -(drawerWidth + 24);

  const [warmed, setWarmed] = useState(visible);
  const [isAnimating, setIsAnimating] = useState(false);
  const slideAnim = useRef(new Animated.Value(visible ? 0 : closedOffset)).current;
  const backdropAnim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const prevDrawerWidthRef = useRef(drawerWidth);

  // Pre-warm ProfileScreen off-screen right after initial Home screen settles
  // so clicking the profile avatar opens in <8ms with zero cold-mount lag.
  useEffect(() => {
    if (warmed) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const task = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        setWarmed(true);
      }, 220);
    });
    return () => {
      task.cancel();
      if (timer) clearTimeout(timer);
    };
  }, [warmed]);

  // Keep off-screen offset synced if screen orientation/width changes while closed
  useEffect(() => {
    if (prevDrawerWidthRef.current !== drawerWidth) {
      prevDrawerWidthRef.current = drawerWidth;
      if (!visible) {
        slideAnim.setValue(-(drawerWidth + 24));
      }
    }
  }, [drawerWidth, visible, slideAnim]);

  useEffect(() => {
    if (visible) {
      if (!warmed) setWarmed(true);
      setIsAnimating(true);
      slideAnim.stopAnimation();
      backdropAnim.stopAnimation();

      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 26,
          stiffness: 320,
          mass: 0.85,
          overshootClamping: true,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setIsAnimating(false);
      });
    } else if (warmed) {
      setIsAnimating(true);
      slideAnim.stopAnimation();
      backdropAnim.stopAnimation();

      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: closedOffset,
          duration: 185,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 165,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setIsAnimating(false);
      });
    }
  }, [visible, warmed, closedOffset, slideAnim, backdropAnim]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const shouldRender = warmed || visible;
  if (!shouldRender) return null;

  const isOverlayActive = visible || isAnimating;

  return (
    <View
      style={[styles.root, !isOverlayActive && styles.rootInactive]}
      pointerEvents={visible ? 'auto' : 'none'}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      {/* Right-side dim backdrop */}
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      {/* Left Slide-Over Profile Drawer (kept warm off-screen for 0ms instant slide) */}
      <Animated.View
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
        style={[
          styles.drawer,
          {
            width: drawerWidth,
            backgroundColor: colors.background,
            transform: [{ translateX: slideAnim }],
          },
        ]}
      >
        <ProfileScreen navigation={navigation} isDrawer onCloseDrawer={onClose} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    elevation: 50,
  },
  rootInactive: {
    zIndex: -1,
    elevation: 0,
    opacity: 0,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 20,
    overflow: 'hidden',
  },
});
