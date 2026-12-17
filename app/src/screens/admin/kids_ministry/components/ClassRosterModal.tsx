import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
  Alert,
  Linking,
  ActivityIndicator,
  Image,
} from 'react-native';
import { BlurView } from 'expo-blur';
import {
  SafeAreaProvider,
  SafeAreaView,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import {
  X,
  Users,
  AlertTriangle,
  Phone,
  UserCheck,
  ChevronRight,
  ArrowRight,
  Shield,
  UserPlus,
} from 'lucide-react-native';
import { useAuth } from '../../../../context/AuthContext';
import { useAdminTheme } from '../../../../utils/adminThemeHelper';
import KidsMinistryService from '../../../../services/KidsMinistryService';
import { ChildRecord, KidsClassRecord, KidsClassTier } from '../../../../types/KidsMinistryTypes';
import TeacherEnrollChildModal from '../../../kids_ministry/components/TeacherEnrollChildModal';

interface ClassRosterModalProps {
  visible: boolean;
  classData: KidsClassRecord | null;
  childrenInClass: ChildRecord[];
  allClasses: KidsClassRecord[];
  churchId: string;
  onClose: () => void;
  onRosterUpdated?: () => void;
}

export default function ClassRosterModal({
  visible,
  classData,
  childrenInClass,
  allClasses,
  churchId,
  onClose,
  onRosterUpdated,
}: ClassRosterModalProps) {
  const { isDark, cardSurface, secondarySurface, primaryText, secondaryText } = useAdminTheme();
  const borderColor = isDark ? '#3F3F46' : '#CBD5E1';
  const { member } = useAuth();
  const [transferringChild, setTransferringChild] = useState<ChildRecord | null>(null);
  const [processingTransfer, setProcessingTransfer] = useState(false);
  const [showEnrollModal, setShowEnrollModal] = useState(false);

  if (!classData) return null;

  const activePillBg = isDark ? '#FFFFFF' : '#0F172A';
  const activePillText = isDark ? '#000000' : '#FFFFFF';

  const handleCallParent = (phone: string, name: string) => {
    if (!phone) {
      Alert.alert('No Phone', 'No contact number available for parent.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Call Error', `Could not initiate call to ${name}`);
    });
  };

  const handleTransfer = async (targetClass: KidsClassRecord) => {
    if (!transferringChild) return;

    try {
      setProcessingTransfer(true);
      await KidsMinistryService.promoteChild({
        churchId,
        childDocId: transferringChild.id,
        childName: transferringChild.fullName,
        previousTier: transferringChild.assignedTier,
        targetTier: targetClass.tier,
        targetClassId: targetClass.id,
        targetClassName: targetClass.name,
        notes: `Manual classroom transfer from ${classData.name} to ${targetClass.name}`,
      });

      Alert.alert(
        'Child Transferred! 🎉',
        `${transferringChild.fullName} has been moved to ${targetClass.name}.`
      );
      setTransferringChild(null);
      if (onRosterUpdated) onRosterUpdated();
    } catch (e: any) {
      Alert.alert('Transfer Failed', e.message || 'Could not move child');
    } finally {
      setProcessingTransfer(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <View style={styles.overlay}>
          <BlurView
            intensity={isDark ? 20 : 25}
            tint={isDark ? 'dark' : 'light'}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark
                  ? 'rgba(0, 0, 0, 0.28)'
                  : 'rgba(15, 23, 42, 0.16)',
              },
            ]}
          />
          {/* Tap outside popup to close */}
          <TouchableOpacity style={styles.dismissBackdrop} activeOpacity={1} onPress={onClose} />

          <SafeAreaView
            edges={['bottom']}
            style={[
              styles.modalCard,
              {
                backgroundColor: cardSurface,
                borderColor,
              },
            ]}
          >
              {/* Header */}
              <View style={styles.header}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.headerTag, { color: secondaryText }]}>CLASSROOM ROSTER</Text>
                  <Text style={[styles.headerTitleSerif, { color: primaryText }]}>{classData.name}</Text>
                  <Text style={[styles.headerSubtitle, { color: secondaryText }]}>
                    {classData.roomNumber} · Ages {classData.ageRange.min}–{classData.ageRange.max} · {childrenInClass.length} Enrolled
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.enrollHeaderBtn, { backgroundColor: activePillBg }]}
                    onPress={() => setShowEnrollModal(true)}
                    activeOpacity={0.85}
                  >
                    <UserPlus size={13} color={activePillText} strokeWidth={2.5} />
                    <Text style={[styles.enrollHeaderBtnText, { color: activePillText }]}>Enroll</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={onClose}
                    style={[styles.closeBtn, { backgroundColor: secondarySurface, borderColor }]}
                  >
                    <X size={18} color={secondaryText} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Transfer Sub-Modal / Picker */}
              {transferringChild ? (
                <View style={[styles.transferBox, { backgroundColor: secondarySurface, borderColor }]}>
                  <View style={styles.transferHeader}>
                    <Text style={[styles.transferTitle, { color: primaryText }]}>
                      Move {transferringChild.fullName} to:
                    </Text>
                    <TouchableOpacity onPress={() => setTransferringChild(null)}>
                      <X size={16} color={secondaryText} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ maxHeight: 220 }}>
                    {allClasses
                      .filter(c => c.id !== classData.id)
                      .map(target => (
                        <TouchableOpacity
                          key={target.id}
                          style={[styles.targetClassItem, { borderBottomColor: borderColor }]}
                          onPress={() => handleTransfer(target)}
                          disabled={processingTransfer}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.targetClassName, { color: primaryText }]}>{target.name}</Text>
                            <Text style={[styles.targetClassMeta, { color: secondaryText }]}>
                              {target.tier === 'mixed'
                                ? 'Mixed Age Group (All Ages)'
                                : `Ages ${target.ageRange.min}–${target.ageRange.max}`}{' '}
                              · {target.roomNumber}
                            </Text>
                          </View>
                          <ArrowRight size={16} color={primaryText} />
                        </TouchableOpacity>
                      ))}
                  </ScrollView>
                </View>
              ) : null}

              {/* Children List */}
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContainer}>
                {childrenInClass.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Users size={32} color={secondaryText} />
                    <Text style={[styles.emptyTitle, { color: primaryText }]}>No Children Enrolled Yet</Text>
                    <Text style={[styles.emptySub, { color: secondaryText }]}>
                      {classData.tier === 'mixed'
                        ? 'Mixed Age Group classroom — children of all age groups are eligible to join or transfer here.'
                        : `Children matching ages ${classData.ageRange.min}–${classData.ageRange.max} will be auto-assigned here upon registration.`}
                    </Text>
                  </View>
                ) : (
                  childrenInClass.map(child => (
                    <View key={child.id} style={[styles.childCard, { backgroundColor: secondarySurface, borderColor }]}>
                      <View style={styles.childRow}>
                        <View style={[styles.avatar, { backgroundColor: cardSurface, borderColor, borderWidth: 1, overflow: 'hidden' }]}>
                          {child.photoUrl ? (
                            <Image
                              source={{ uri: child.photoUrl }}
                              style={{ width: '100%', height: '100%' }}
                              resizeMode="cover"
                            />
                          ) : (
                            <Text style={[styles.avatarText, { color: primaryText }]}>{child.firstName.charAt(0)}</Text>
                          )}
                        </View>

                        <View style={{ flex: 1 }}>
                          <View style={styles.nameRow}>
                            <Text style={[styles.childName, { color: primaryText }]}>{child.fullName}</Text>
                            <View style={[styles.agePill, { backgroundColor: cardSurface, borderColor }]}>
                              <Text style={[styles.agePillText, { color: secondaryText }]}>Age {child.age}</Text>
                            </View>
                          </View>

                          <Text style={[styles.parentText, { color: secondaryText }]}>
                            Parent: {child.parentName}
                          </Text>

                          {/* Medical Alert */}
                          {child.medical?.hasAllergies && (
                            <View style={styles.allergyBadge}>
                              <AlertTriangle size={10} color="#EF4444" />
                              <Text style={styles.allergyText}>
                                {child.medical.allergiesList.join(', ')}
                              </Text>
                            </View>
                          )}
                        </View>

                        {/* Actions */}
                        <View style={styles.actionsCol}>
                          {child.parentPhone ? (
                            <TouchableOpacity
                              style={[styles.actionIconBtn, { backgroundColor: cardSurface, borderColor }]}
                              onPress={() => handleCallParent(child.parentPhone, child.parentName)}
                            >
                              <Phone size={14} color="#10B981" />
                            </TouchableOpacity>
                          ) : null}

                          <TouchableOpacity
                            style={[styles.moveBtn, { backgroundColor: cardSurface, borderColor, borderWidth: 1 }]}
                            onPress={() => setTransferringChild(child)}
                          >
                            <Text style={[styles.moveBtnText, { color: primaryText }]}>Move</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>

              {/* Footer Close */}
              <View style={styles.footerWrap}>
                <TouchableOpacity
                  style={[styles.closeFooterBtn, { backgroundColor: activePillBg }]}
                  onPress={onClose}
                  activeOpacity={0.86}
                >
                  <Text style={[styles.closeFooterText, { color: activePillText }]}>Done</Text>
                </TouchableOpacity>
              </View>
            </SafeAreaView>
        </View>
      </SafeAreaProvider>

      {showEnrollModal && (
        <TeacherEnrollChildModal
          visible={showEnrollModal}
          onClose={() => setShowEnrollModal(false)}
          churchId={churchId}
          actingMember={member}
          defaultClass={classData}
          allClasses={allClasses}
          onChildEnrolled={() => {
            onRosterUpdated?.();
          }}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
  },
  dismissBackdrop: {
    flex: 1,
  },
  modalCard: {
    width: '100%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    borderTopWidth: 1.2,
    borderLeftWidth: 1.2,
    borderRightWidth: 1.2,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 18,
  },
  footerWrap: {
    paddingTop: 8,
    paddingBottom: Platform.OS === 'android' ? 16 : 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  headerTitleSerif: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginTop: 2,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  enrollHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  enrollHeaderBtnText: {
    color: '#000000',
    fontSize: 11.5,
    fontWeight: '800',
  },
  transferBox: {
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#FBBF24',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  transferHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  transferTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FBBF24',
  },
  targetClassItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  targetClassName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  targetClassMeta: {
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 1,
  },
  listContainer: {
    gap: 8,
    paddingBottom: 16,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
  },
  emptySub: {
    fontSize: 11,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 20,
  },
  childCard: {
    backgroundColor: '#09090B',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  childName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  agePill: {
    backgroundColor: '#18181B',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  agePillText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FBBF24',
  },
  parentText: {
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 2,
  },
  allergyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  allergyText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#F87171',
  },
  actionsCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  actionIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  moveBtn: {
    backgroundColor: '#27272A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  moveBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  closeFooterBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  closeFooterText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000000',
  },
});
