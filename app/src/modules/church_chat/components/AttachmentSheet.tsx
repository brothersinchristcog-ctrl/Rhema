import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FileText, Image as ImageIcon, User, Video } from 'lucide-react-native';
import { ChatThemePalette } from '../constants/chatTheme';

interface AttachmentSheetProps {
  visible: boolean;
  onClose: () => void;
  onPickPhotos: () => void;
  onPickVideo: () => void;
  onPickDocument: () => void;
  onPickContact: () => void;
  palette: ChatThemePalette;
  fontFamily?: string;
}

export default function AttachmentSheet({
  visible,
  onClose,
  onPickPhotos,
  onPickVideo,
  onPickDocument,
  onPickContact,
  palette,
  fontFamily,
}: AttachmentSheetProps) {
  const insets = useSafeAreaInsets();

  const options = [
    { label: 'Gallery', Icon: ImageIcon, color: '#2563EB', onPress: onPickPhotos },
    { label: 'Contact', Icon: User, color: '#0EA5E9', onPress: onPickContact },
    { label: 'Document', Icon: FileText, color: '#7C3AED', onPress: onPickDocument },
    { label: 'Video', Icon: Video, color: '#EC4899', onPress: onPickVideo },
  ];

  const tileBg = palette.isDark ? 'rgba(255, 255, 255, 0.08)' : '#FFFFFF';
  const tileBorder = palette.isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.1)';
  const sheetBottomPad = Math.max(insets.bottom + 14, Platform.OS === 'ios' ? 28 : 20);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTouch} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.glassBorder,
              paddingBottom: sheetBottomPad,
            },
          ]}
        >
          <View
            style={[
              styles.handle,
              { backgroundColor: palette.isDark ? 'rgba(255,255,255,0.22)' : '#CBD5E1' },
            ]}
          />

          <View style={styles.grid}>
            {options.map((opt) => (
              <TouchableOpacity
                key={opt.label}
                style={styles.option}
                onPress={() => {
                  onClose();
                  setTimeout(opt.onPress, 120);
                }}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.iconPill,
                    {
                      backgroundColor: tileBg,
                      borderColor: tileBorder,
                    },
                  ]}
                >
                  <opt.Icon size={22} color={opt.color} />
                </View>
                <Text style={[styles.label, { color: palette.text, fontFamily }]} numberOfLines={1}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 18,
  },
  grid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  option: {
    width: '23%',
    alignItems: 'center',
    gap: 7,
  },
  iconPill: {
    width: 64,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
