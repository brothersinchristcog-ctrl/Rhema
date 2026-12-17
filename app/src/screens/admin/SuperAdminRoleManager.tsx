import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import firestore from '@react-native-firebase/firestore';
import {
  Shield,
  UserCheck,
  Users,
  Search,
  Plus,
  X,
  Crown,
  Phone,
  AlertTriangle,
  Trash2,
  Lock,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useChurch } from '../../context/ChurchContext';
import { useAdminTheme } from '../../utils/adminThemeHelper';
import { getInstantMemory, loadWithInstantCache, makeScopedCacheKey, writeInstantCache } from '../../utils/instantCache';

interface SuperAdminItem {
  id: string;
  name: string;
  phone?: string;
  role: string;
  grantedBy?: string;
  grantedByName?: string;
  updatedAt?: any;
}

interface ChurchAdminItem {
  id: string;
  name: string;
  phone?: string;
  userType: string;
  role?: string;
  email?: string;
}

export default function SuperAdminRoleManager({ searchQuery: externalQuery = '' }: { searchQuery?: string }) {
  const { user, member } = useAuth();
  const { activeChurch } = useChurch();
  const { isDark, screenBg, cardSurface, secondarySurface, primaryText, secondaryText, borderColor } = useAdminTheme();
  const btnBg = isDark ? '#FFFFFF' : '#000000';
  const btnText = isDark ? '#000000' : '#FFFFFF';
  const cardBorder = isDark ? '#27272A' : '#CBD5E1';
  const churchId = activeChurch?.id || 'rhema';
  const superAdminsCacheKey = useMemo(
    () => makeScopedCacheKey('superadmin_platform_admins_v1', churchId, 'admin'),
    [churchId]
  );
  const churchAdminsCacheKey = useMemo(
    () => makeScopedCacheKey('superadmin_church_admins_v1', churchId, 'admin'),
    [churchId]
  );
  const initialSuperAdmins = useMemo(
    () => getInstantMemory<SuperAdminItem[]>(superAdminsCacheKey),
    [superAdminsCacheKey]
  );
  const initialChurchAdmins = useMemo(
    () => getInstantMemory<ChurchAdminItem[]>(churchAdminsCacheKey),
    [churchAdminsCacheKey]
  );
  const mountedRef = useRef(true);

  const [loading, setLoading] = useState(!initialSuperAdmins);
  const [superAdmins, setSuperAdmins] = useState<SuperAdminItem[]>(() => initialSuperAdmins || []);
  const [churchAdmins, setChurchAdmins] = useState<ChurchAdminItem[]>(() => initialChurchAdmins || []);
  const [promoteModalVisible, setPromoteModalVisible] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  // 1. Real-time listener for platform_admins collection
  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = firestore()
      .collection('platform_admins')
      .limit(100)
      .onSnapshot(
        (snapshot) => {
          if (snapshot && mountedRef.current) {
            const list: SuperAdminItem[] = snapshot.docs.map((doc) => {
              const data = doc.data();
              return {
                id: doc.id,
                name: data.name || 'Super Admin',
                phone: data.phone || '',
                role: data.role || 'Super Admin',
                grantedBy: data.grantedBy,
                grantedByName: data.grantedByName,
                updatedAt: data.updatedAt,
              };
            });
            setSuperAdmins(list);
            writeInstantCache(superAdminsCacheKey, list).catch(() => { });
          }
          if (mountedRef.current) setLoading(false);
        },
        (error) => {
          console.error('Error listening to platform_admins:', error);
          if (mountedRef.current) setLoading(false);
        }
      );

    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [superAdminsCacheKey]);

  // 2. Fetch church admins/pastors using targeted indexed queries instead of full congregation scan
  const loadChurchAdmins = async (forceRefresh = false) => {
    try {
      await loadWithInstantCache<ChurchAdminItem[]>(
        churchAdminsCacheKey,
        async () => {
          const membersRef = firestore()
            .collection('Rhema Church')
            .doc(churchId)
            .collection('members');
          const adminRoleValues = [
            'Admin', 'admin', 'Pastor', 'pastor', 'Super Admin', 'super_admin',
            'Senior Pastor', 'Associate Pastor', 'Youth Pastor', 'Assistant Pastor',
          ];

          const [byFlagSnap, byUserTypeSnap, byRoleSnap] = await Promise.all([
            membersRef.where('isAdmin', '==', true).limit(100).get().catch(() => null),
            membersRef.where('userType', 'in', adminRoleValues).limit(100).get().catch(() => null),
            membersRef.where('role', 'in', adminRoleValues).limit(100).get().catch(() => null),
          ]);

          const mergedDocs = new Map<string, any>();
          [byFlagSnap, byUserTypeSnap, byRoleSnap].forEach((snap) => {
            snap?.docs?.forEach((doc: any) => {
              if (!mergedDocs.has(doc.id)) mergedDocs.set(doc.id, doc);
            });
          });

          const admins: ChurchAdminItem[] = [];
          mergedDocs.forEach((doc) => {
            const d = doc.data();
            const uType = String(d.userType || d.role || '').toLowerCase();
            if (d.isAdmin === true || uType.includes('admin') || uType.includes('pastor')) {
              admins.push({
                id: doc.id,
                name: d.name || `${d.firstName || ''} ${d.lastName || ''}`.trim() || 'Admin',
                phone: d.phone || '',
                userType: d.userType || 'Admin',
                role: d.role || d.userType || 'Admin',
                email: d.email || '',
              });
            }
          });
          return admins;
        },
        (admins) => {
          if (mountedRef.current) setChurchAdmins(admins);
        },
        { ttlMs: 10 * 60 * 1000, freshSkipMs: 0, force: forceRefresh }
      );
    } catch (err) {
      console.error('Error fetching church admins:', err);
    }
  };

  useEffect(() => {
    loadChurchAdmins(false);
  }, [churchId, churchAdminsCacheKey]);

  // List of Super Admin IDs
  const superAdminIds = useMemo(() => new Set(superAdmins.map((sa) => sa.id)), [superAdmins]);

  // Eligible admins to promote (admins who are NOT already Super Admin)
  const eligibleAdmins = useMemo(() => {
    return churchAdmins.filter((a) => !superAdminIds.has(a.id));
  }, [churchAdmins, superAdminIds]);

  // Filtered super admins by external search query
  const filteredSuperAdmins = useMemo(() => {
    const q = externalQuery.trim().toLowerCase();
    if (!q) return superAdmins;
    return superAdmins.filter(
      (sa) =>
        sa.name.toLowerCase().includes(q) ||
        (sa.phone && sa.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '')))
    );
  }, [superAdmins, externalQuery]);

  // Filtered eligible admins in promote modal
  const filteredEligibleAdmins = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    if (!q) return eligibleAdmins;
    return eligibleAdmins.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.phone && a.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '')))
    );
  }, [eligibleAdmins, modalSearch]);

  // 3. Promote Admin to Super Admin
  const handlePromoteAdmin = (admin: ChurchAdminItem) => {
    Alert.alert(
      '👑 Promote to Super Admin',
      `Are you sure you want to promote ${admin.name} to Super Admin?\n\nThey will receive complete access to all church settings, financial records, and the Super Admin dashboard.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Promote',
          style: 'default',
          onPress: async () => {
            setProcessingId(admin.id);
            try {
              const currentUserName = member?.name || user?.displayName || 'Super Admin';
              const currentUserId = user?.uid || '';

              // 1. Add to root platform_admins collection
              await firestore()
                .collection('platform_admins')
                .doc(admin.id)
                .set(
                  {
                    uid: admin.id,
                    name: admin.name,
                    phone: admin.phone || '',
                    role: 'Super Admin',
                    superadmin: true,
                    grantedBy: currentUserId,
                    grantedByName: currentUserName,
                    grantedAt: firestore.FieldValue.serverTimestamp(),
                    updatedAt: firestore.FieldValue.serverTimestamp(),
                  },
                  { merge: true }
                );

              // 2. Update member document in Rhema Church/{churchId}/members/{admin.id}
              await firestore()
                .collection('Rhema Church')
                .doc(churchId)
                .collection('members')
                .doc(admin.id)
                .update({
                  userType: 'Super Admin',
                  role: 'Super Admin',
                  isAdmin: true,
                  isSuperAdmin: true,
                  superadmin: true,
                  updatedAt: firestore.FieldValue.serverTimestamp(),
                });

              setPromoteModalVisible(false);
              loadChurchAdmins();
              Alert.alert('✅ Access Granted', `${admin.name} is now a Super Admin with full dashboard permissions.`);
            } catch (err: any) {
              console.error('Error promoting admin:', err);
              Alert.alert('Error', err?.message || 'Failed to grant Super Admin access.');
            } finally {
              setProcessingId(null);
            }
          },
        },
      ]
    );
  };

  // 4. Delete Super Admin Access (Only promoter can delete)
  const handleDeleteSuperAdmin = (admin: SuperAdminItem) => {
    if (admin.id === user?.uid) {
      Alert.alert('Notice', 'You cannot delete your own Super Admin access.');
      return;
    }

    const isPromotedByMe = admin.grantedBy === user?.uid;

    if (admin.grantedBy && !isPromotedByMe) {
      Alert.alert(
        'Permission Denied',
        `Only the Super Admin who promoted this user (${admin.grantedByName || 'the promoter'}) has the authority to delete their Super Admin access.`
      );
      return;
    }

    Alert.alert(
      '🗑️ Delete Super Admin Access',
      `Are you sure you want to delete Super Admin access for ${admin.name}?\n\nTheir Super Admin privileges will be completely removed and they will return to standard Church Admin status.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Super Admin',
          style: 'destructive',
          onPress: async () => {
            setProcessingId(admin.id);
            try {
              // 1. Remove from platform_admins
              await firestore().collection('platform_admins').doc(admin.id).delete();

              // 2. Demote to standard Admin in Rhema Church/{churchId}/members
              await firestore()
                .collection('Rhema Church')
                .doc(churchId)
                .collection('members')
                .doc(admin.id)
                .update({
                  userType: 'Admin',
                  role: 'Admin',
                  isAdmin: true,
                  isSuperAdmin: false,
                  superadmin: false,
                  updatedAt: firestore.FieldValue.serverTimestamp(),
                });

              loadChurchAdmins();
              Alert.alert('Deleted', `Super Admin access for ${admin.name} has been deleted.`);
            } catch (err: any) {
              console.error('Error deleting super admin access:', err);
              Alert.alert('Error', err?.message || 'Failed to delete Super Admin access.');
            } finally {
              setProcessingId(null);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: screenBg }]}>
        <ActivityIndicator size="large" color={btnBg} />
        <Text style={[styles.loadingTxt, { color: secondaryText }]}>Loading Super Admins...</Text>
      </View>
    );
  }

  const bannerHeaderNode = (
    <View
      style={[
        styles.bannerCard,
        {
          backgroundColor: cardSurface,
          borderColor: cardBorder,
          shadowColor: isDark ? '#000000' : '#0F172A',
        },
      ]}
    >
      <View style={styles.bannerTopRow}>
        <View
          style={[
            styles.bannerIcon,
            {
              backgroundColor: secondarySurface,
              borderColor: cardBorder,
            },
          ]}
        >
          <Crown size={20} color={primaryText} strokeWidth={2.1} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.bannerTitle, { color: primaryText }]}>Super Admin Access</Text>
          <Text style={[styles.bannerSub, { color: secondaryText }]}>
            {superAdmins.length} active {superAdmins.length === 1 ? 'Super Admin' : 'Super Admins'} with complete master control
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.promoteBtn, { backgroundColor: btnBg, borderColor: btnBg }]}
        onPress={() => {
          setModalSearch('');
          loadChurchAdmins();
          setPromoteModalVisible(true);
        }}
        activeOpacity={0.85}
      >
        <Plus size={16} color={btnText} strokeWidth={2.5} style={{ marginRight: 6 }} />
        <Text style={[styles.promoteBtnTxt, { color: btnText }]}>Promote Admin</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      {/* Super Admins List (Header Banner scrolls with cards) */}
      <FlatList
        data={filteredSuperAdmins}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={bannerHeaderNode}
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Shield size={40} color={secondaryText} />
            <Text style={[styles.emptyTitle, { color: primaryText }]}>No Super Admins Found</Text>
            <Text style={[styles.emptySub, { color: secondaryText }]}>No super admin matching your search criteria.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const isCurrentUser = item.id === user?.uid;
          const isPromotedByMe = item.grantedBy === user?.uid;
          const canDelete = !isCurrentUser && (isPromotedByMe || !item.grantedBy);
          const isProcessing = processingId === item.id;

          const roleSubtitle = 'Full privileges: Church Settings, App Admin, Care Cells';
          const promotedByLine = item.grantedByName
            ? `Promoted by ${item.grantedByName}${isPromotedByMe ? ' (You)' : ''}`
            : isPromotedByMe
              ? 'Promoted by you • You can delete this Super Admin'
              : null;

          return (
            <View
              style={[
                styles.adminCard,
                {
                  backgroundColor: cardSurface,
                  borderColor: cardBorder,
                  shadowColor: isDark ? '#000000' : '#0F172A',
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <View
                  style={[
                    styles.avatarCircle,
                    {
                      backgroundColor: secondarySurface,
                      borderColor: cardBorder,
                    },
                  ]}
                >
                  <Crown size={20} color={primaryText} strokeWidth={2} />
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.adminName, { color: primaryText }]}>
                      {item.name}
                    </Text>
                    {isCurrentUser && (
                      <View
                        style={[
                          styles.youBadge,
                          {
                            backgroundColor: btnBg,
                            borderColor: btnBg,
                          },
                        ]}
                      >
                        <Text style={[styles.youBadgeTxt, { color: btnText }]}>YOU</Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.cardMetaRow}>
                    {item.phone ? (
                      <>
                        <View style={styles.phoneRow}>
                          <Phone size={12} color={secondaryText} style={{ marginRight: 4 }} />
                          <Text style={[styles.phoneTxt, { color: secondaryText }]} numberOfLines={1}>
                            {item.phone}
                          </Text>
                        </View>
                        <Text style={[styles.metaDot, { color: secondaryText }]}>•</Text>
                      </>
                    ) : null}
                    <Text style={[styles.superRoleTxt, { color: secondaryText }]} numberOfLines={1}>
                      Super Admin
                    </Text>
                  </View>
                </View>
              </View>

              {/* Footer Details & Actions */}
              <View
                style={[
                  styles.cardFooter,
                  { borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : borderColor },
                ]}
              >
                {promotedByLine ? (
                  <Text style={[styles.grantedByTxt, { color: secondaryText }]}>
                    {promotedByLine}
                  </Text>
                ) : null}
                <Text style={[styles.privilegeTxt, { color: secondaryText }]}>
                  {roleSubtitle}
                </Text>

                {(canDelete || (!canDelete && !isCurrentUser && item.grantedByName)) && (
                  <View style={styles.cardActionRow}>
                    {canDelete && (
                      <TouchableOpacity
                        style={[
                          styles.revokeBtn,
                          {
                            backgroundColor: isDark ? '#27272A' : '#F8FAFC',
                            borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#FECACA',
                          },
                          isProcessing && { opacity: 0.5 },
                        ]}
                        onPress={() => handleDeleteSuperAdmin(item)}
                        disabled={isProcessing}
                        activeOpacity={0.8}
                      >
                        {isProcessing ? (
                          <ActivityIndicator size="small" color={isDark ? '#F87171' : '#DC2626'} />
                        ) : (
                          <>
                            <Trash2 size={13} color={isDark ? '#F87171' : '#DC2626'} style={{ marginRight: 5 }} />
                            <Text style={[styles.revokeBtnTxt, { color: isDark ? '#F87171' : '#DC2626' }]}>Delete Super Admin</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}
                    {!canDelete && !isCurrentUser && item.grantedByName && (
                      <View
                        style={[
                          styles.lockedBadge,
                          {
                            backgroundColor: secondarySurface,
                            borderColor: cardBorder,
                          },
                        ]}
                      >
                        <Lock size={11} color={secondaryText} style={{ marginRight: 5 }} />
                        <Text style={[styles.lockedBadgeTxt, { color: secondaryText }]}>
                          Only {item.grantedByName} can delete
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </View>
          );
        }}
      />

      {/* ── Promote Admin Modal ── */}
      <Modal
        visible={promoteModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPromoteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: cardSurface,
                borderColor: cardBorder,
              },
            ]}
          >
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View
                  style={[
                    styles.modalHeaderIcon,
                    {
                      backgroundColor: secondarySurface,
                      borderColor: cardBorder,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Crown size={18} color={primaryText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.modalTitle, { color: primaryText }]}>Promote to Super Admin</Text>
                  <Text style={[styles.modalSub, { color: secondaryText }]}>Select an existing Church Admin to promote</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setPromoteModalVisible(false)}
                style={[styles.modalCloseBtn, { backgroundColor: secondarySurface }]}
              >
                <X size={18} color={primaryText} />
              </TouchableOpacity>
            </View>

            {/* Modal Search */}
            <View
              style={[
                styles.modalSearchBar,
                {
                  backgroundColor: secondarySurface,
                  borderColor: cardBorder,
                },
              ]}
            >
              <Search size={16} color={secondaryText} />
              <TextInput
                style={[styles.modalSearchInput, { color: primaryText }]}
                placeholder="Search admin name or phone..."
                placeholderTextColor={secondaryText}
                value={modalSearch}
                onChangeText={setModalSearch}
              />
              {modalSearch.length > 0 && (
                <TouchableOpacity onPress={() => setModalSearch('')}>
                  <X size={14} color={secondaryText} />
                </TouchableOpacity>
              )}
            </View>

            {/* Eligible Admins List */}
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {filteredEligibleAdmins.length === 0 ? (
                <View style={styles.modalEmptyBox}>
                  <Users size={36} color={secondaryText} />
                  <Text style={[styles.modalEmptyTitle, { color: primaryText }]}>No Admins Available</Text>
                  <Text style={[styles.modalEmptySub, { color: secondaryText }]}>
                    {churchAdmins.length === 0
                      ? 'No other church administrators found in the members directory.'
                      : 'All existing church administrators are already Super Admins.'}
                  </Text>
                </View>
              ) : (
                filteredEligibleAdmins.map((admin) => {
                  const isProcessing = processingId === admin.id;
                  return (
                    <View
                      key={admin.id}
                      style={[
                        styles.eligibleRow,
                        {
                          backgroundColor: secondarySurface,
                          borderColor: cardBorder,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.adminAvatarSmall,
                          {
                            backgroundColor: cardSurface,
                            borderColor: cardBorder,
                            borderWidth: 1,
                          },
                        ]}
                      >
                        <UserCheck size={18} color={primaryText} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.eligibleName, { color: primaryText }]}>{admin.name}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                          <View
                            style={[
                              styles.currentAdminBadge,
                              {
                                backgroundColor: cardSurface,
                                borderColor: cardBorder,
                                borderWidth: 1,
                              },
                            ]}
                          >
                            <Text style={[styles.currentAdminBadgeTxt, { color: primaryText }]}>{admin.userType}</Text>
                          </View>
                          {admin.phone ? (
                            <Text style={[styles.eligiblePhone, { color: secondaryText }]}>{admin.phone}</Text>
                          ) : null}
                        </View>
                      </View>

                      <TouchableOpacity
                        style={[styles.grantBtn, { backgroundColor: btnBg }, isProcessing && { opacity: 0.5 }]}
                        onPress={() => handlePromoteAdmin(admin)}
                        disabled={isProcessing}
                        activeOpacity={0.8}
                      >
                        {isProcessing ? (
                          <ActivityIndicator size="small" color={btnText} />
                        ) : (
                          <>
                            <Crown size={13} color={btnText} style={{ marginRight: 4 }} />
                            <Text style={[styles.grantBtnTxt, { color: btnText }]}>Make Super Admin</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </ScrollView>

            {/* Note Footer */}
            <View
              style={[
                styles.modalFooterNote,
                { borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : borderColor },
              ]}
            >
              <AlertTriangle size={14} color={isDark ? '#FBBF24' : '#B45309'} style={{ marginRight: 6 }} />
              <Text style={[styles.modalFooterNoteTxt, { color: secondaryText }]}>
                Super Admins gain immediate access to App Admin, Financials & Settings.
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 200 },
  loadingTxt: { marginTop: 12, fontSize: 14 },

  bannerCard: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.2,
    gap: 14,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  bannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontSize: 16.5, fontWeight: '800', letterSpacing: -0.2 },
  bannerSub: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  promoteBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  promoteBtnTxt: { fontSize: 13.5, fontWeight: '800' },

  adminCard: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1.2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  metaDot: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  superRoleTxt: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  adminName: { fontSize: 16, fontWeight: '800', lineHeight: 21 },
  phoneRow: { flexDirection: 'row', alignItems: 'center' },
  phoneTxt: { fontSize: 12.5, fontWeight: '500' },
  grantedByTxt: { fontSize: 12, fontStyle: 'italic' },
  youBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  youBadgeTxt: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4 },

  superBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexShrink: 0,
  },
  superBadgeTxt: { fontSize: 11.5, fontWeight: '700' },

  cardFooter: {
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    gap: 6,
  },
  privilegeTxt: { fontSize: 12, lineHeight: 17 },
  cardActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  revokeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  revokeBtnTxt: { fontSize: 11.5, fontWeight: '700' },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  lockedBadgeTxt: { fontSize: 11, fontWeight: '600' },

  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 12 },
  emptySub: { fontSize: 13, marginTop: 4, textAlign: 'center' },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    borderRadius: 20,
    width: '100%',
    maxWidth: 520,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  modalHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalSub: { fontSize: 12, marginTop: 1 },
  modalCloseBtn: {
    padding: 7,
    borderRadius: 10,
  },

  modalSearchBar: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    borderWidth: 1,
  },
  modalSearchInput: { flex: 1, fontSize: 14, paddingVertical: 4 },

  modalEmptyBox: { alignItems: 'center', paddingVertical: 32 },
  modalEmptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 10 },
  modalEmptySub: { fontSize: 12, textAlign: 'center', marginTop: 4, paddingHorizontal: 20 },

  eligibleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    gap: 10,
  },
  adminAvatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eligibleName: { fontSize: 14, fontWeight: '700' },
  currentAdminBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  currentAdminBadgeTxt: { fontSize: 10, fontWeight: '700' },
  eligiblePhone: { fontSize: 12 },

  grantBtn: {
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  grantBtnTxt: { fontSize: 12, fontWeight: '800' },

  modalFooterNote: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  modalFooterNoteTxt: { fontSize: 11.5, flex: 1 },
});

