import React from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MessageSquare, User, X } from 'lucide-react-native';
import MatrimonyCachedImage from './MatrimonyCachedImage';
import ProtectedPhotoPlaceholder from './ProtectedPhotoPlaceholder';
import { MatrimonyMatchCandidate } from '../types/matrimony';

interface MatrimonyUpgradePromptModalProps {
  visible: boolean;
  candidate: MatrimonyMatchCandidate | null;
  viewerPhoto?: string | null;
  fontFamily?: string;
  onClose: () => void;
  onContinue: () => void;
}

const CORAL_CTA = '#EC525B';
const SHEET_GRADIENT_COLORS: readonly [string, string, string] = [
  '#FFF2EB',
  '#FFF9F5',
  '#FFFFFF',
];
const TEXT_PRIMARY = '#0F172A';
const TEXT_SECONDARY = '#64748B';

export default function MatrimonyUpgradePromptModal({
  visible,
  candidate,
  viewerPhoto,
  fontFamily,
  onClose,
  onContinue,
}: MatrimonyUpgradePromptModalProps) {
  const insets = useSafeAreaInsets();

  if (!candidate) return null;

  const maskedContactLine = candidate.maskedPhone
    ? `Chat / Call ${candidate.maskedPhone}`
    : 'Chat / Call directly';

  const featureCardBg = '#FFFFFF';
  const featureCardBorder = '#F1E6DF';
  const iconCircleBg = '#F3F4F6';
  const iconColor = '#64748B';
  const avatarRingColor = '#FFFFFF';
  const avatarFallbackBg = '#E2E8F0';
  const avatarFallbackIconColor = '#94A3B8';

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropTouch} activeOpacity={1} onPress={onClose} />

        <LinearGradient
          colors={SHEET_GRADIENT_COLORS}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 0.7 }}
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom + 16, 24) },
          ]}
        >
          {/* Top-right Close */}
          <View style={styles.topRow}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={22} color="#334155" strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {/* Overlapping Dual Avatars */}
          <View style={styles.avatarsRow}>
            <View
              style={[
                styles.avatarCircle,
                {
                  borderColor: avatarRingColor,
                  backgroundColor: avatarFallbackBg,
                  zIndex: 2,
                },
              ]}
            >
              {viewerPhoto ? (
                <MatrimonyCachedImage
                  uri={viewerPhoto}
                  recyclingKey="viewer_self_avatar"
                  style={styles.avatarImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.avatarFallback}>
                  <User size={34} color={avatarFallbackIconColor} />
                </View>
              )}
            </View>

            <View
              style={[
                styles.avatarCircle,
                styles.secondAvatarOverlap,
                {
                  borderColor: avatarRingColor,
                  backgroundColor: avatarFallbackBg,
                  zIndex: 1,
                },
              ]}
            >
              {candidate.signedProfilePhoto ? (
                <MatrimonyCachedImage
                  uri={candidate.signedProfilePhoto}
                  recyclingKey={`upgrade_modal_${candidate.uid}`}
                  style={styles.avatarImage}
                  resizeMode="cover"
                />
              ) : candidate.isPhotoProtected ? (
                <ProtectedPhotoPlaceholder
                  gender={candidate.gender}
                  compact
                  requestStatus={candidate.photoRequestStatus}
                  fontFamily={fontFamily}
                />
              ) : (
                <View style={styles.avatarFallback}>
                  <User size={34} color={avatarFallbackIconColor} />
                </View>
              )}
            </View>
          </View>

          {/* Title & Candidate Prompt */}
          <Text style={[styles.title, { color: TEXT_PRIMARY, fontFamily }]}>
            Upgrade to Paid Membership
          </Text>

          <Text style={[styles.subtitle, { color: TEXT_SECONDARY, fontFamily }]}>
            {maskedContactLine}
            {'\n'}
            to connect with {candidate.displayName}
          </Text>

          {/* Features Header */}
          <Text style={[styles.sectionHeading, { color: TEXT_PRIMARY, fontFamily }]}>
            Paid membership lets you
          </Text>

          {/* Features Box */}
          <View
            style={[
              styles.featuresCard,
              {
                backgroundColor: featureCardBg,
                borderColor: featureCardBorder,
              },
            ]}
          >
            <View style={styles.featureRow}>
              <View style={[styles.featureIconCircle, { backgroundColor: iconCircleBg }]}>
                <User size={16} color={iconColor} strokeWidth={2} />
              </View>
              <Text style={[styles.featureText, { color: TEXT_PRIMARY, fontFamily }]}>
                View contact numbers and call directly
              </Text>
            </View>

            <View style={styles.featureRow}>
              <View style={[styles.featureIconCircle, { backgroundColor: iconCircleBg }]}>
                <MessageSquare size={16} color={iconColor} strokeWidth={2} />
              </View>
              <Text style={[styles.featureText, { color: TEXT_PRIMARY, fontFamily }]}>
                Send personalised messages
              </Text>
            </View>
          </View>

          {/* Continue CTA */}
          <TouchableOpacity
            style={styles.continueBtn}
            activeOpacity={0.88}
            onPress={onContinue}
          >
            <Text style={[styles.continueBtnText, { fontFamily }]}>Continue</Text>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    flex: 1,
  },
  sheetContainer: {
    paddingHorizontal: 22,
    paddingTop: 14,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  closeBtn: {
    padding: 4,
  },
  avatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    marginBottom: 16,
  },
  avatarCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 3,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  secondAvatarOverlap: {
    marginLeft: -16,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
    fontWeight: '500',
  },
  sectionHeading: {
    fontSize: 15.5,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 22,
    marginBottom: 14,
  },
  featuresCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  featureIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  continueBtn: {
    marginTop: 22,
    height: 48,
    borderRadius: 24,
    backgroundColor: CORAL_CTA,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: CORAL_CTA,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
});
