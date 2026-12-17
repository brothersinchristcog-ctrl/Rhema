import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { InteractionManager, Platform } from 'react-native';
import auth, { FirebaseAuthTypes } from '@react-native-firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import messaging from '@react-native-firebase/messaging';
import firestore from '@react-native-firebase/firestore';

import FirestoreService, { AppMember } from '../services/FirestoreService';
import { RHEMA_CHURCH_ID } from '../constants/ChurchConfig';
import { AdminModuleKey, canAdminAccessModule } from '../constants/AdminModules';
import AdminPermissionService, { LiveAdminPermissionState } from '../services/AdminPermissionService';
import { isSuperAdminMember } from '../utils/roleUtils';
import {
  isApprovedMemberRecord,
  PENDING_APPROVAL_STORAGE_KEYS,
} from '../utils/memberVerificationHelper';

interface AuthContextType {
  user: FirebaseAuthTypes.User | null;
  member: AppMember | null;
  loading: boolean;
  signInAnonymously: () => Promise<void>;
  signOut: () => Promise<void>;
  setMember: (member: AppMember | null) => void;
  viewMode: 'admin' | 'member';
  setViewMode: (mode: 'admin' | 'member') => void;
  isPlatformSuperAdmin: boolean;
  isSuperAdminUser: boolean;
  adminPermissions: Record<string, boolean> | null;
  hasExplicitAdminPermissionDoc: boolean;
  defaultAdminTemplateConfigured: boolean;
  canAccessAdminModule: (key: AdminModuleKey | null | undefined, hasCareCellAccess?: boolean) => boolean;
  refreshSuperAdminStatus: () => Promise<boolean>;
  isPendingApproval: boolean;
  isRejected: boolean;
  registrationRequest: any | null;
  refreshApprovalStatus: () => Promise<boolean>;
  setPendingApprovalState: (pending: boolean, rejected?: boolean, req?: any) => void;
  isCompletingSignUp: boolean;
  setIsCompletingSignUp: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const EMPTY_ADMIN_PERM_STATE: LiveAdminPermissionState = {
  modules: null,
  hasExplicitPermissionDoc: false,
  defaultTemplateConfigured: false,
  updatedAtMs: null,
  updatedByName: '',
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<FirebaseAuthTypes.User | null>(null);
  const [member, setMember] = useState<AppMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'admin' | 'member'>('member');
  const [isPlatformSuperAdmin, setIsPlatformSuperAdmin] = useState(false);
  const [adminPermState, setAdminPermState] = useState<LiveAdminPermissionState>(EMPTY_ADMIN_PERM_STATE);
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  const [isRejected, setIsRejected] = useState(false);
  const [registrationRequest, setRegistrationRequest] = useState<any | null>(null);
  const [isCompletingSignUp, setIsCompletingSignUpState] = useState(false);
  const memberListenerRef = useRef<(() => void) | null>(null);
  const superAdminListenerRef = useRef<(() => void) | null>(null);
  const isSigningOutRef = useRef<boolean>(false);
  const isCompletingSignUpRef = useRef<boolean>(false);

  const setIsCompletingSignUp = (val: boolean) => {
    isCompletingSignUpRef.current = val;
    setIsCompletingSignUpState(val);
  };

  const checkSuperAdminStatus = async (targetUid: string): Promise<boolean> => {
    if (!targetUid) return false;

    try {
      // Check root platform_admins and member doc concurrently to avoid sequential roundtrips on 1st launch
      const [adminDoc, memberDoc] = await Promise.all([
        firestore()
          .collection('platform_admins')
          .doc(targetUid)
          .get()
          .catch(() => null),
        firestore()
          .collection('Rhema Church')
          .doc(RHEMA_CHURCH_ID)
          .collection('members')
          .doc(targetUid)
          .get()
          .catch(() => null),
      ]);

      if (adminDoc && adminDoc.exists) {
        const d = adminDoc.data();
        if (
          d?.superadmin === true ||
          String(d?.role || '').toLowerCase().replace(/\s+/g, '') === 'superadmin' ||
          String(d?.role || '').toLowerCase().includes('super')
        ) {
          AsyncStorage.setItem('@cached_is_super_admin', JSON.stringify(true)).catch(() => {});
          return true;
        }
      }

      if (memberDoc && memberDoc.exists) {
        const d = memberDoc.data();
        if (
          d?.superadmin === true ||
          d?.isSuperAdmin === true ||
          String(d?.userType || '').toLowerCase().includes('super') ||
          String(d?.role || '').toLowerCase().includes('super')
        ) {
          AsyncStorage.setItem('@cached_is_super_admin', JSON.stringify(true)).catch(() => {});
          return true;
        }
      }

      return false;
    } catch (err) {
      console.warn('⚠️ [Auth] checkSuperAdminStatus error:', err);
      return false;
    }
  };

  const refreshSuperAdminStatus = async (): Promise<boolean> => {
    if (!user?.uid) return false;
    const isSuper = await checkSuperAdminStatus(user.uid);
    setIsPlatformSuperAdmin(isSuper);
    return isSuper;
  };


  const updateMember = (newMember: AppMember | null) => {
    setMember(newMember);
    if (newMember) {
      AsyncStorage.setItem('@cached_member', JSON.stringify(newMember)).catch(() => {});
    }
  };

  useEffect(() => {
    let subscriber: (() => void) | undefined;
    let lastActiveUid: string | null = null;
    // Safety fallback so loading can NEVER hang on splash screen due to slow network/Firestore
    const safetyTimer = setTimeout(() => {
      setLoading(false);
    }, 3000);

    const initializeAuth = async () => {
      // 1. Load cached member & cached user session immediately so the user stays logged in forever until explicit signOut
      let cachedUserObj: any = null;
      let cachedMemberObj: AppMember | null = null;
      try {
        const [
          cachedMemberStr, 
          cachedUserStr, 
          cachedSuperStr,
          pendingFlagStr,
          pendingPhoneStr,
          pendingNameStr,
          pendingCityStr,
          pendingGenderStr,
          pendingStatusStr,
          pendingChurchStr,
        ] = await Promise.all([
          AsyncStorage.getItem('@cached_member'),
          AsyncStorage.getItem('@cached_user'),
          AsyncStorage.getItem('@cached_is_super_admin'),
          AsyncStorage.getItem('@is_pending_approval'),
          AsyncStorage.getItem('@pending_registration_phone'),
          AsyncStorage.getItem('@pending_registration_name'),
          AsyncStorage.getItem('@pending_registration_city'),
          AsyncStorage.getItem('@pending_registration_gender'),
          AsyncStorage.getItem('@pending_registration_status'),
          AsyncStorage.getItem('@pending_registration_church'),
        ]);
        if (cachedSuperStr) {
          try {
            const isSuper = JSON.parse(cachedSuperStr);
            if (isSuper === true) setIsPlatformSuperAdmin(true);
          } catch (_) {}
        }
        if (cachedMemberStr) {
          cachedMemberObj = JSON.parse(cachedMemberStr);
          console.log('👤 [Auth] Loaded cached member:', cachedMemberObj?.name);
          setMember(cachedMemberObj);
          if (String(cachedMemberObj?.userType || '').toUpperCase().includes('SUPER')) {
            setIsPlatformSuperAdmin(true);
          }
        }
        if (cachedUserStr) {
          cachedUserObj = JSON.parse(cachedUserStr);
          console.log('🔑 [Auth] Restored persistent user session:', cachedUserObj?.uid);
          setUser(cachedUserObj as FirebaseAuthTypes.User);
          if (cachedUserObj?.uid) {
            checkSuperAdminStatus(cachedUserObj.uid).then((isSuper) => {
              setIsPlatformSuperAdmin(isSuper);
            }).catch(() => {});
          }
        }

        // Restore pending registration state if user is awaiting admin approval
        if (!cachedMemberObj && pendingFlagStr === 'true') {
          setIsPendingApproval(pendingStatusStr !== 'rejected');
          setIsRejected(pendingStatusStr === 'rejected');
          setRegistrationRequest({
            phone: pendingPhoneStr || '',
            fullName: pendingNameStr || '',
            city: pendingCityStr || '',
            gender: pendingGenderStr || '',
            status: pendingStatusStr || 'pending',
            churchId: pendingChurchStr || 'rhema',
          });
        }

        // Unblock splash screen immediately if cached session & member/pending state are already restored
        if (cachedUserObj && (cachedMemberObj || pendingFlagStr === 'true')) {
          setLoading(false);
        }
      } catch (e) {
        // Ignore cache read errors
      }

      // 2. Listen to Firebase Auth state changes
      subscriber = auth().onAuthStateChanged(async (userState) => {
        if (isSigningOutRef.current) {
          setUser(null);
          setMember(null);
          setLoading(false);
          return;
        }

        if (userState && userState.isAnonymous) {
          try {
            const intentStr = await AsyncStorage.getItem('@guest_intent');
            if (intentStr !== 'true') {
              // If we have a persisted real user session, keep it instead of dropping to null
              if (cachedUserObj && !cachedUserObj.isAnonymous) {
                setUser(cachedUserObj as FirebaseAuthTypes.User);
                setLoading(false);
                return;
              }
              console.log('🤫 [Auth] Anonymous user detected without guest intent. Showing Login.');
              setUser(null);
              setLoading(false);
              return;
            }
          } catch (e) {
            // Ignore
          }
        }

        // If Firebase reports null (e.g. offline boot or token refresh hiccup), preserve cached session if available
        if (!userState) {
          if (cachedUserObj && !cachedUserObj.isAnonymous && !isSigningOutRef.current) {
            console.log('🛡️ [Auth] Preserving persistent user session while Firebase Auth is null/offline.');
            setUser(cachedUserObj as FirebaseAuthTypes.User);
            if (cachedUserObj?.uid) {
              checkSuperAdminStatus(cachedUserObj.uid).then(setIsPlatformSuperAdmin).catch(() => {});
            }
            setLoading(false);
            return;
          }
          setUser(null);
          setMember(null);
          setIsPendingApproval(false);
          setIsRejected(false);
          setRegistrationRequest(null);
          setLoading(false);
          return;
        }

        setUser(userState);

        if (!userState.isAnonymous) {
          if (lastActiveUid && lastActiveUid !== userState.uid) {
            await require('../utils/cacheReset').resetAllClientCaches('account_switch');
          }
          if (!cachedUserObj || cachedUserObj.uid !== userState.uid) {
            setLoading(true);
          }
          lastActiveUid = userState.uid;
          // Persist user session so user is NEVER asked to log in again unless they tap Sign Out
          const persistentUser = {
            uid: userState.uid,
            phoneNumber: userState.phoneNumber || cachedUserObj?.phoneNumber || '',
            displayName: userState.displayName || cachedUserObj?.displayName || '',
            email: userState.email || cachedUserObj?.email || '',
            isAnonymous: false,
          };
          cachedUserObj = persistentUser;
          AsyncStorage.setItem('@cached_user', JSON.stringify(persistentUser)).catch(() => {});

          try {
            console.log('🔐 [Auth] User Logged In:', userState.uid);

            // Refresh token in background when online (never block startup)
            userState.getIdToken(true).catch((tokenErr) => {
              console.warn('⚠️ [Auth] Token refresh skipped (offline?):', tokenErr);
            });

            // Fetch Super Admin status and global member profile in parallel to eliminate sequential waterfall
            const [isSuperResult, globalUserResult] = await Promise.all([
              checkSuperAdminStatus(userState.uid).catch((err) => {
                console.warn('⚠️ [Auth] Error verifying Super Admin status:', err);
                return false;
              }),
              FirestoreService.getGlobalUser(userState.uid),
            ]);

            setIsPlatformSuperAdmin(isSuperResult);
            if (isSuperResult) {
              const notifSvc = require('../services/NotificationService').default;
              notifSvc.subscribeToSuperAdminTopic().catch(() => {});
            }

            // Set up live listener for platform_admins changes
            if (superAdminListenerRef.current) superAdminListenerRef.current();
            superAdminListenerRef.current = firestore()
              .collection('platform_admins')
              .doc(userState.uid)
              .onSnapshot(
                (snap) => {
                  if (snap && snap.exists) {
                    const data = snap.data();
                    const hasSuper = (
                      data?.superadmin === true ||
                      String(data?.role || '').toLowerCase().replace(/\s+/g, '') === 'superadmin' ||
                      String(data?.role || '').toLowerCase().includes('super')
                    );
                    setIsPlatformSuperAdmin(hasSuper);
                  }
                },
                () => {}
              );

            let globalUser = globalUserResult;
            let checkedPhoneAlready = false;

            if (!globalUser && userState.phoneNumber) {
              console.log('🔄 [Auth] Looking up member by phone...', userState.phoneNumber);
              checkedPhoneAlready = true;
              const fallback = await FirestoreService.checkContactExists(userState.phoneNumber);
              if (fallback?.exists && fallback?.member) {
                const targetChurch = fallback.member.churchId || RHEMA_CHURCH_ID;
                await FirestoreService.syncMember(targetChurch, fallback.member.id, userState.uid);
                globalUser = { ...fallback.member, uid: userState.uid, primaryChurchId: targetChurch } as any;
              }
            } else if (globalUser && globalUser.uid !== userState.uid) {
              const targetChurch = globalUser.primaryChurchId || RHEMA_CHURCH_ID;
              await FirestoreService.syncMember(targetChurch, globalUser.uid, userState.uid);
              globalUser = { ...globalUser, uid: userState.uid, primaryChurchId: targetChurch } as any;
            }

            const targetChurchId = globalUser?.primaryChurchId || RHEMA_CHURCH_ID;

            // Reuse globalUser when it was already loaded from the same primary church and has valid identity fields
            const globalHasIdentity = Boolean(
              globalUser &&
              globalUser.primaryChurchId === targetChurchId &&
              ((globalUser as any).firstName || (globalUser as any).name || (globalUser as any).status === 'Active')
            );
            let memberProfile: AppMember | null = globalHasIdentity
              ? ({ ...(globalUser as any), id: userState.uid } as AppMember)
              : await FirestoreService.getMemberProfile(targetChurchId, userState.uid);

            const searchPhone = userState.phoneNumber || globalUser?.phone || memberProfile?.phone || cachedMemberObj?.phone;
            const needsContactMerge =
              Boolean(searchPhone) &&
              (!memberProfile ||
                memberProfile.isGuest === true ||
                !(memberProfile.firstName || memberProfile.name || memberProfile.displayName));

            if (needsContactMerge && searchPhone) {
              try {
                // Only run phone merge/sync when profile isn't already linked cleanly
                const synced = await FirestoreService.syncMemberByPhone(targetChurchId, searchPhone, userState.uid);
                if (synced) {
                  memberProfile = { ...(memberProfile || {}), ...synced };
                  globalUser = { ...(globalUser || {}), ...synced } as any;
                }

                if ((!memberProfile || memberProfile.isGuest === true) && !(checkedPhoneAlready && searchPhone === userState.phoneNumber)) {
                  const contactCheck = await FirestoreService.checkContactExists(searchPhone);
                  if (contactCheck?.exists && contactCheck.member) {
                    if (contactCheck.member.id !== userState.uid) {
                      await FirestoreService.syncMember(targetChurchId, contactCheck.member.id, userState.uid);
                    }
                    memberProfile = { ...memberProfile, ...contactCheck.member, id: userState.uid } as AppMember;
                  }
                }
              } catch (e) {
                console.warn('⚠️ [Auth] checkContactExists failed during login:', e);
              }
            }

            const hasValidMemberProfile = Boolean(
              memberProfile && isApprovedMemberRecord(memberProfile)
            );

            if (!hasValidMemberProfile && !isSuperResult) {
              // If the user is actively completing OTP + saving registration details or linking profile,
              // let VerifyOtpScreen finish before evaluating pending status.
              if (isCompletingSignUpRef.current) {
                setLoading(false);
                return;
              }

              const phoneToCheck = userState.phoneNumber || searchPhone || '';
              // One last check across church phone records in case approval/linking just completed
              if (phoneToCheck) {
                const recheck = await FirestoreService.checkContactExists(phoneToCheck, targetChurchId).catch(() => null);
                if (recheck?.exists && recheck.member && isApprovedMemberRecord(recheck.member)) {
                  const syncedChurch = recheck.member.churchId || targetChurchId;
                  await FirestoreService.syncMember(syncedChurch, recheck.member.id, userState.uid).catch(() => {});
                  memberProfile = { ...recheck.member, id: userState.uid, churchId: syncedChurch } as AppMember;
                }
              }

              const resolvedAfterRecheck = Boolean(memberProfile && isApprovedMemberRecord(memberProfile));
              if (!resolvedAfterRecheck) {
                console.log('⏳ [Auth] User is not an active approved member yet. Checking registration request...');
                setMember(null);
                await AsyncStorage.removeItem('@cached_member').catch(() => {});

                const reqData = await FirestoreService.getRegistrationRequest(targetChurchId, phoneToCheck);

                if (reqData?.status === 'rejected') {
                  setIsPendingApproval(false);
                  setIsRejected(true);
                  setRegistrationRequest(reqData);
                } else if (reqData?.status === 'pending' || (!reqData && (await AsyncStorage.getItem('@is_pending_approval').catch(() => null)) === 'true')) {
                  setIsPendingApproval(true);
                  setIsRejected(false);
                  setRegistrationRequest((prev: any) =>
                    reqData || (prev?.fullName || prev?.firstName ? prev : { phone: phoneToCheck, status: 'pending' })
                  );
                } else {
                  setIsPendingApproval(false);
                  setIsRejected(false);
                  setRegistrationRequest(null);
                }
                setLoading(false);
                return;
              }
            }

            // User is an approved active member!
            setIsPendingApproval(false);
            setIsRejected(false);
            setRegistrationRequest(null);
            AsyncStorage.multiRemove([...PENDING_APPROVAL_STORAGE_KEYS]).catch(() => {});

            if (memberProfile || globalUser) {
              const effectiveName = (
                memberProfile?.name ||
                globalUser?.name ||
                (memberProfile?.firstName ? `${memberProfile.firstName} ${memberProfile.lastName || ''}`.trim() : '') ||
                ((globalUser as any)?.firstName ? `${(globalUser as any).firstName} ${(globalUser as any).lastName || ''}`.trim() : '') ||
                userState.displayName ||
                cachedMemberObj?.name ||
                ''
              ).trim();

              const nameParts = effectiveName.split(/\s+/);
              const effectiveFirstName = memberProfile?.firstName || (globalUser as any)?.firstName || nameParts[0] || '';
              const effectiveLastName = memberProfile?.lastName || (globalUser as any)?.lastName || nameParts.slice(1).join(' ') || '';

              const combinedMember: AppMember = {
                ...(cachedMemberObj || {}),
                ...(globalUser || {}),
                ...(memberProfile || {}),
                id: userState.uid,
                name: effectiveName,
                firstName: effectiveFirstName,
                lastName: effectiveLastName,
                churchId: targetChurchId,
                primaryChurchId: targetChurchId,
              } as AppMember;

              cachedMemberObj = combinedMember;
              setMember(combinedMember);
              AsyncStorage.setItem('@cached_member', JSON.stringify(combinedMember)).catch(() => {});

              const isAdminUser =
                String(combinedMember?.userType || '').toUpperCase().includes('ADMIN') ||
                String(combinedMember?.userType || '').toUpperCase().includes('PASTOR') ||
                String(combinedMember?.userType || '').toUpperCase().includes('SUPER');
              if (isAdminUser) {
                require('../services/NotificationService').default.subscribeToChurchAdminTopic(targetChurchId);
              }

              const isSuperRole =
                String(combinedMember?.userType || '').toUpperCase().includes('SUPER') ||
                Boolean((combinedMember as any)?.isSuperAdmin) ||
                Boolean((combinedMember as any)?.superadmin);
              if (isSuperRole) {
                setIsPlatformSuperAdmin(true);
                AsyncStorage.setItem('@cached_is_super_admin', JSON.stringify(true)).catch(() => {});
                require('../services/NotificationService').default.subscribeToSuperAdminTopic().catch(() => {});
              }
            }

            // Immediately unblock app loading once member state is set
            setLoading(false);

            // Defer FCM token registration slightly so startup navigation and Home data are never contended
            InteractionManager.runAfterInteractions(() => {
              setTimeout(async () => {
                try {
                  const NotificationService = require('../services/NotificationService').default;
                  if (Platform.OS === 'ios') {
                    const hasPerm = await NotificationService.requestUserPermission();
                    if (hasPerm) {
                      await NotificationService.getFcmToken();
                    }
                  } else {
                    const token = await messaging().getToken().catch(() => null);
                    if (token) {
                      await NotificationService.saveTokenToFirestore(token);
                    }
                  }
                  await NotificationService.subscribeToChurchTopic(targetChurchId);

                  messaging().onTokenRefresh(async (newToken) => {
                    await NotificationService.saveTokenToFirestore(newToken);
                    await NotificationService.subscribeToChurchTopic(targetChurchId);
                  });
                } catch (err) {
                  console.log('❌ [FCM] Error setting up notifications:', err);
                }
              }, 1200);
            });

            // Real-time listener on member profile (updates role/profile changes live, NEVER auto-logs out)
            if (memberListenerRef.current) memberListenerRef.current();
            memberListenerRef.current = firestore()
              .collection('Rhema Church')
              .doc(targetChurchId)
              .collection('members')
              .doc(userState.uid)
              .onSnapshot(
                async (snap) => {
                  if (snap.exists() && snap.data()) {
                    const updated = snap.data() as AppMember;
                    setMember((prev) => {
                      const prevIsAdmin = String(prev?.userType || '').toUpperCase().includes('ADMIN');
                      const updatedIsAdmin = String(updated.userType || '').toUpperCase().includes('ADMIN');

                      if (snap.metadata.fromCache && prevIsAdmin && !updatedIsAdmin) {
                        updated.userType = prev?.userType;
                      }

                      const liveName = (
                        updated.name ||
                        prev?.name ||
                        (updated.firstName ? `${updated.firstName} ${updated.lastName || ''}`.trim() : '') ||
                        (prev?.firstName ? `${prev.firstName} ${prev.lastName || ''}`.trim() : '') ||
                        userState.displayName ||
                        ''
                      ).trim();
                      const liveParts = liveName.split(/\s+/);
                      const liveFirstName = updated.firstName || prev?.firstName || liveParts[0] || '';
                      const liveLastName = updated.lastName || prev?.lastName || liveParts.slice(1).join(' ') || '';

                      const next = {
                        ...prev,
                        ...updated,
                        id: userState.uid,
                        name: liveName,
                        firstName: liveFirstName,
                        lastName: liveLastName,
                        churchId: targetChurchId,
                        primaryChurchId: targetChurchId,
                      } as AppMember;
                      AsyncStorage.setItem('@cached_member', JSON.stringify(next)).catch(() => {});

                      const nextIsAdminUser =
                        String(next?.userType || '').toUpperCase().includes('ADMIN') ||
                        String(next?.userType || '').toUpperCase().includes('PASTOR') ||
                        String(next?.userType || '').toUpperCase().includes('SUPER');
                      if (nextIsAdminUser) {
                        require('../services/NotificationService').default.subscribeToChurchAdminTopic(targetChurchId);
                      }

                      return next;
                    });
                  }
                  // NOTE: Never call auth().signOut() here — session persists until explicit user logout.
                },
                (err) => console.warn('⚠️ [Auth] Member listener error:', err)
              );
          } catch (err) {
            console.error('❌ [Auth] Profile Fetch Failed (keeping cached session):', err);
          }
        }

        setLoading(false);
      });
    };

    initializeAuth();

    return () => {
      clearTimeout(safetyTimer);
      if (subscriber) subscriber();
      if (memberListenerRef.current) memberListenerRef.current();
      if (superAdminListenerRef.current) superAdminListenerRef.current();
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    if (user?.uid && !user.isAnonymous) {
      let cancelled = false;
      let interactionHandle: { cancel?: () => void } | null = null;
      const timer = setTimeout(() => {
        interactionHandle = InteractionManager.runAfterInteractions(() => {
          if (cancelled) return;
          const { e2eeService } = require('../services/e2eeService');
          e2eeService.initializeForUser(user.uid).catch((err: any) => {
            console.warn('⚠️ [Auth] E2EE init warning:', err);
          });
        });
      }, 800);
      return () => {
        cancelled = true;
        clearTimeout(timer);
        interactionHandle?.cancel?.();
      };
    }
    const { roomKeyManager } = require('../services/roomKeyManager');
    const { e2eeService } = require('../services/e2eeService');
    roomKeyManager.clearCache();
    e2eeService.clearSessionMemory(true);
  }, [loading, user?.uid, user?.isAnonymous]);

  const signInAnonymously = async () => {
    try {
      const cred = await auth().signInAnonymously();
      setUser(cred.user);
    } catch (error) {
      console.error('Anonymous sign in error:', error);
      throw error;
    }
  };

  // Explicit user-initiated logout ONLY
  const signOut = async () => {
    try {
      isSigningOutRef.current = true;
      if (memberListenerRef.current) {
        memberListenerRef.current();
        memberListenerRef.current = null;
      }
      if (superAdminListenerRef.current) {
        superAdminListenerRef.current();
        superAdminListenerRef.current = null;
      }
      if (auth().currentUser) {
        await auth().signOut().catch(() => {});
      }
      await require('../utils/cacheReset').resetAllClientCaches('logout');
      await AsyncStorage.multiRemove([
        '@cached_member', 
        '@cached_user', 
        '@guest_intent', 
        '@cached_is_super_admin',
        ...PENDING_APPROVAL_STORAGE_KEYS,
      ]).catch(() => {});
      setUser(null);
      setMember(null);
      setIsPlatformSuperAdmin(false);
      setAdminPermState(EMPTY_ADMIN_PERM_STATE);
      AdminPermissionService.clearCache();
      setIsPendingApproval(false);
      setIsRejected(false);
      setRegistrationRequest(null);
      setIsCompletingSignUp(false);
    } catch (error) {
      console.error('Sign out error:', error);
    } finally {
      isSigningOutRef.current = false;
    }
  };

  const refreshApprovalStatus = async (): Promise<boolean> => {
    try {
      const targetChurchId = RHEMA_CHURCH_ID;
      const storedPhone = await AsyncStorage.getItem('@pending_registration_phone').catch(() => null);
      const phoneToCheck = user?.phoneNumber || registrationRequest?.phone || storedPhone || '';
      if (!phoneToCheck && !user?.uid) return false;

      // 1. Check if member doc was created in members collection
      let profile = user?.uid ? await FirestoreService.getMemberProfile(targetChurchId, user.uid) : null;
      if (!profile && phoneToCheck) {
        const check = await FirestoreService.checkContactExists(phoneToCheck);
        if (check?.exists && check?.member) {
          profile = check.member;
        }
      }
      if (profile && isApprovedMemberRecord(profile)) {
        setIsPendingApproval(false);
        setIsRejected(false);
        setMember(profile);
        await AsyncStorage.multiRemove([...PENDING_APPROVAL_STORAGE_KEYS]).catch(() => {});
        await AsyncStorage.setItem('@cached_member', JSON.stringify(profile)).catch(() => {});
        return true;
      }

      // 2. Check registration request status
      const req = await FirestoreService.getRegistrationRequest(targetChurchId, phoneToCheck);
      if (req?.status === 'approved') {
        setIsPendingApproval(false);
        setIsRejected(false);
        setRegistrationRequest(req);
        await AsyncStorage.multiRemove([...PENDING_APPROVAL_STORAGE_KEYS]).catch(() => {});
        return true;
      } else if (req?.status === 'rejected') {
        setIsPendingApproval(false);
        setIsRejected(true);
        setRegistrationRequest(req);
        await AsyncStorage.setItem('@pending_registration_status', 'rejected').catch(() => {});
        return false;
      } else if (req?.status === 'pending') {
        setIsPendingApproval(true);
        setIsRejected(false);
        setRegistrationRequest(req);
        await AsyncStorage.setItem('@pending_registration_status', 'pending').catch(() => {});
        return false;
      } else {
        setIsPendingApproval(false);
        setIsRejected(false);
        setRegistrationRequest(null);
        await AsyncStorage.multiRemove([...PENDING_APPROVAL_STORAGE_KEYS]).catch(() => {});
        return false;
      }
    } catch (e) {
      console.warn('refreshApprovalStatus error:', e);
      return false;
    }
  };

  const setPendingApprovalState = (pending: boolean, rejected = false, req: any = null) => {
    setIsPendingApproval(pending);
    setIsRejected(rejected);
    setRegistrationRequest(req);
  };

  const roleUpper = String(member?.userType || (member as any)?.role || '').toUpperCase();
  const isSuperAdminUser = isSuperAdminMember(member, isPlatformSuperAdmin);
  const isAdminUser = Boolean(
    isSuperAdminUser ||
    (member as any)?.isAdmin === true ||
    roleUpper.includes('ADMIN') ||
    roleUpper.includes('PASTOR') ||
    roleUpper.includes('SUPER')
  );
  const activePermChurchId = member?.churchId || (member as any)?.primaryChurchId || RHEMA_CHURCH_ID;

  useEffect(() => {
    if (!user?.uid || user.isAnonymous || !isAdminUser) {
      setAdminPermState(EMPTY_ADMIN_PERM_STATE);
      return;
    }
    const unsub = AdminPermissionService.subscribeToMyAdminPermissions(
      activePermChurchId,
      user.uid,
      (nextState) => {
        setAdminPermState(nextState);
      }
    );
    return () => {
      unsub();
    };
  }, [user?.uid, user?.isAnonymous, isAdminUser, activePermChurchId]);

  useEffect(() => {
    AdminPermissionService.setCurrentAuthAccessSnapshot({
      uid: user?.uid || null,
      isAdmin: isAdminUser,
      isSuperAdmin: isSuperAdminUser,
      modules: adminPermState.modules,
      hasExplicitPermissionDoc: adminPermState.hasExplicitPermissionDoc,
      defaultTemplateConfigured: adminPermState.defaultTemplateConfigured,
    });
  }, [
    user?.uid,
    isAdminUser,
    isSuperAdminUser,
    adminPermState.modules,
    adminPermState.hasExplicitPermissionDoc,
    adminPermState.defaultTemplateConfigured,
  ]);

  const canAccessAdminModule = useCallback(
    (key: AdminModuleKey | null | undefined, hasCareCellAccess = false) =>
      canAdminAccessModule({
        moduleKey: key,
        isSuperAdmin: isSuperAdminUser,
        isAdmin: isAdminUser,
        modules: adminPermState.modules,
        hasExplicitPermissionDoc: adminPermState.hasExplicitPermissionDoc,
        defaultTemplateConfigured: adminPermState.defaultTemplateConfigured,
        hasCareCellAccess,
      }),
    [
      isSuperAdminUser,
      isAdminUser,
      adminPermState.modules,
      adminPermState.hasExplicitPermissionDoc,
      adminPermState.defaultTemplateConfigured,
    ]
  );

  return (
    <AuthContext.Provider value={{ 
      user, 
      member, 
      loading, 
      signInAnonymously, 
      signOut, 
      setMember: updateMember, 
      viewMode, 
      setViewMode, 
      isPlatformSuperAdmin, 
      isSuperAdminUser,
      adminPermissions: adminPermState.modules,
      hasExplicitAdminPermissionDoc: adminPermState.hasExplicitPermissionDoc,
      defaultAdminTemplateConfigured: adminPermState.defaultTemplateConfigured,
      canAccessAdminModule,
      refreshSuperAdminStatus,
      isPendingApproval,
      isRejected,
      registrationRequest,
      refreshApprovalStatus,
      setPendingApprovalState,
      isCompletingSignUp,
      setIsCompletingSignUp,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
