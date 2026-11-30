import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export type DeliveryTickStatus = 'sent' | 'delivered' | 'read';

interface ChatDeliveryTicksProps {
  status: DeliveryTickStatus;
  isDark?: boolean;
  onOverlay?: boolean;
  inInbox?: boolean;
  size?: number;
}

/**
 * Exact WhatsApp-style single (`msg-check`, 12x11) and double (`msg-dblcheck`, 16x11)
 * delivery/read receipt checkmarks. The second checkmark has a cropped bottom-left
 * stub tucked neatly behind the first checkmark's upstroke so the strokes never cross.
 */
export default function ChatDeliveryTicks({
  status,
  isDark = false,
  onOverlay = false,
  inInbox = false,
  size = 11,
}: ChatDeliveryTicksProps) {
  const color =
    status === 'read'
      ? onOverlay || isDark
        ? '#53BDEB'
        : '#0088EA'
      : onOverlay
      ? 'rgba(255, 255, 255, 0.92)'
      : isDark
      ? 'rgba(255, 255, 255, 0.62)'
      : inInbox
      ? '#8696A0'
      : '#667781';

  if (status === 'sent') {
    const w = Math.round((size * 12) / 11);
    return (
      <View style={{ justifyContent: 'center', alignItems: 'center' }}>
        <Svg width={w} height={size} viewBox="0 0 12 11" fill="none">
          <Path
            d="M1.35 6.15 L4.4 9.25 L10.9 1.35"
            stroke={color}
            strokeWidth={1.65}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    );
  }

  const w = Math.round((size * 16) / 11);
  return (
    <View style={{ justifyContent: 'center', alignItems: 'center' }}>
      <Svg width={w} height={size} viewBox="0 0 16 11" fill="none">
        {/* First full checkmark */}
        <Path
          d="M1.05 6.15 L4.1 9.25 L10.6 1.35"
          stroke={color}
          strokeWidth={1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Second parallel checkmark with tucked left stub (no intersection) */}
        <Path
          d="M7.55 8.2 L8.55 9.25 L15.05 1.35"
          stroke={color}
          strokeWidth={1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
