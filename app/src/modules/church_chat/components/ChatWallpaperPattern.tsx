import React from 'react';
import { StyleSheet, View } from 'react-native';

interface ChatWallpaperPatternProps {
  isDark: boolean;
}

export default function ChatWallpaperPattern({ isDark }: ChatWallpaperPatternProps) {
  const baseBg = isDark ? '#0B141A' : '#EFEAE2';

  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: baseBg }]} />;
}
