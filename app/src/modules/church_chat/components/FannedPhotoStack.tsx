import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChatMediaAttachment } from '../types/chat';

interface FannedPhotoStackProps {
  media: ChatMediaAttachment[];
  onPressPhoto: (index: number) => void;
  onLongPress?: () => void;
  borderColor?: string;
}

export default function FannedPhotoStack({
  media,
  onPressPhoto,
  onLongPress,
}: FannedPhotoStackProps) {
  if (!media || media.length === 0) return null;

  if (media.length === 1) {
    return (
      <TouchableOpacity onPress={() => onPressPhoto(0)} onLongPress={onLongPress} activeOpacity={0.9}>
        <Image
          source={{ uri: media[0].url }}
          style={styles.singleImage}
          resizeMode="cover"
        />
      </TouchableOpacity>
    );
  }

  if (media.length === 2) {
    return (
      <View style={styles.twoRow}>
        {media.slice(0, 2).map((item, idx) => (
          <TouchableOpacity
            key={`${item.url}_${idx}`}
            style={styles.twoTile}
            onPress={() => onPressPhoto(idx)}
            onLongPress={onLongPress}
            activeOpacity={0.9}
          >
            <Image source={{ uri: item.url }} style={styles.cardImg} resizeMode="cover" />
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  if (media.length === 3) {
    return (
      <View style={styles.gridWrap}>
        <View style={styles.gridRow}>
          {media.slice(0, 2).map((item, idx) => (
            <TouchableOpacity
              key={`${item.url}_${idx}`}
              style={styles.gridTile}
              onPress={() => onPressPhoto(idx)}
              onLongPress={onLongPress}
              activeOpacity={0.9}
            >
              <Image source={{ uri: item.url }} style={styles.cardImg} resizeMode="cover" />
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity
          style={styles.wideBottomTile}
          onPress={() => onPressPhoto(2)}
          onLongPress={onLongPress}
          activeOpacity={0.9}
        >
          <Image source={{ uri: media[2].url }} style={styles.cardImg} resizeMode="cover" />
        </TouchableOpacity>
      </View>
    );
  }

  // 4+ photos: 2x2 WhatsApp collage grid with +N on the 4th tile
  const visible = media.slice(0, 4);
  const extraCount = media.length > 4 ? media.length - 4 : 0;

  return (
    <View style={styles.gridWrap}>
      <View style={styles.gridRow}>
        {visible.slice(0, 2).map((item, idx) => (
          <TouchableOpacity
            key={`${item.url}_${idx}`}
            style={styles.gridTile}
            onPress={() => onPressPhoto(idx)}
            onLongPress={onLongPress}
            activeOpacity={0.9}
          >
            <Image source={{ uri: item.url }} style={styles.cardImg} resizeMode="cover" />
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.gridRow}>
        {visible.slice(2, 4).map((item, idx) => {
          const actualIdx = idx + 2;
          const isLastWithMore = actualIdx === 3 && extraCount > 0;
          return (
            <TouchableOpacity
              key={`${item.url}_${actualIdx}`}
              style={styles.gridTile}
              onPress={() => onPressPhoto(actualIdx)}
              onLongPress={onLongPress}
              activeOpacity={0.9}
            >
              <Image source={{ uri: item.url }} style={styles.cardImg} resizeMode="cover" />
              {isLastWithMore ? (
                <View style={styles.extraOverlay}>
                  <Text style={styles.extraText}>+ {extraCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  singleImage: {
    width: 244,
    height: 260,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
  },
  twoRow: {
    width: 244,
    height: 150,
    flexDirection: 'row',
    gap: 2,
    borderRadius: 11,
    overflow: 'hidden',
  },
  twoTile: {
    flex: 1,
    height: '100%',
    backgroundColor: '#E2E8F0',
  },
  gridWrap: {
    width: 244,
    gap: 2,
    borderRadius: 11,
    overflow: 'hidden',
  },
  gridRow: {
    flexDirection: 'row',
    gap: 2,
    height: 120,
  },
  gridTile: {
    flex: 1,
    height: '100%',
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  wideBottomTile: {
    width: '100%',
    height: 120,
    backgroundColor: '#E2E8F0',
  },
  cardImg: {
    width: '100%',
    height: '100%',
  },
  extraOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  extraText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
});
