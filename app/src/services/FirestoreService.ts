import { firestore, FieldValue } from './firebaseConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RHEMA_CHURCH_ID, RHEMA_ROOT_COLLECTION } from '../constants/ChurchConfig';
import * as Notifications from 'expo-notifications';
import { isSermonVisibleToMembers, formatDateDisplay } from '../utils/DateUtils';
import {
  normalizePhone10,
  formatPhoneE164,
  getPhoneVariants,
  isGuestMemberDoc,
  stripGuestSuffix,
} from '../utils/phoneUtils';
import MemberIdService from './MemberIdService';
import { isSuperAdminMember } from '../utils/roleUtils';
import { BibleService } from './BibleService';
import { omitUndefinedFields } from '../utils/firestoreSanitizer';
import {
  isEmptyGhostRegistrationRequest,
  normalizeRegistrationDocId,
} from '../utils/registrationRequestHelper';
import {
  isApprovedMemberRecord,
  isPendingMemberRecord,
  isRejectedMemberRecord,
} from '../utils/memberVerificationHelper';

// ─── Data Interfaces ─────────────────────────────────────────────────────────

export interface GlobalUser {
  uid: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  primaryChurchId?: string;
  fcmToken?: string;
  createdAt?: any;
  lastLogin?: any;
  subscription?: {
    status: string; // 'trial', 'active', 'expired', etc.
    trialEndsAt?: any;
    planId?: string;
    plan?: string;
    validUntil?: string;
    lastPaymentId?: string;
  };
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  billingCycle: 'monthly' | 'annual';
  features: string[];
  savings?: string;
}

export interface AppMember {
  id: string; // The uid
  name: string;
  displayName?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  userType?: string;
  status?: string;
  churchId: string;
  primaryChurchId?: string;
  joinDate?: string;
  accountId?: string;
  description?: string;
  mailingCity?: string;
  city?: string;
  village?: string;
  mailingState?: string;
  mailingStreet?: string;
  dob?: string;
  motherTongue?: string;
  baptismDate?: string;
  anniversaryDate?: string;
  primarySkill?: string;
  secondarySkill?: string;
  primarySkills?: string[];
  secondarySkills?: string[];
  relation?: string;
  isGuest?: boolean;
  invitedByMemberId?: string;
  invitedByMemberName?: string;
  invitedEventId?: string;
  invitedEventName?: string;
  inviteStatus?: 'invited' | 'joined' | string;
  invitedAt?: any;
  joinedAt?: any;
  guestNotes?: string;
  inviteLink?: string;
  normalizedPhone10?: string;
  onboardingComplete?: boolean;
  memberCode?: string; // Church-specific human-readable Member ID (e.g. "Rhema-001")
  memberSequence?: number;
  memberCodeAssignedAt?: any;
  latitude?: number;
  longitude?: number;
  completeAddress?: string;
  landmark?: string;
  locationSharingConsent?: boolean;
  locationAccuracy?: string;
  locationSource?: string;
  locationUpdatedAt?: any;
}

export interface RegistrationRequest {
  id: string; // 10-digit phone
  authUid?: string;
  firstName: string;
  lastName: string;
  fullName?: string;
  phone: string;
  email?: string;
  dob?: string;
  gender?: string;
  maritalStatus?: string;
  anniversaryDate?: string;
  numberOfChildren?: string;
  baptized?: string;
  baptismDate?: string;
  baptismChurch?: string;
  churchName?: string;
  street?: string;
  mandal?: string;
  village?: string;
  city?: string;
  district?: string;
  state?: string;
  zip?: string;
  nationality?: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  createdAt: string;
  updatedAt?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  fcmToken?: string;
  platform?: string;
  churchId: string;
}

export interface FirestorePromise {
  id: string;
  date: string; // YYYY-MM-DD
  verse: string;
  reference: string;
  devotionalNote: string;
  pastor: string;
  verseTelugu?: string;
  bgTheme?: string;
  createdAt: any;
}

export interface FirestoreVideo {
  id: string;
  youtubeId: string;
  title: string;
  duration: string;
  publishedAt: string;
  description?: string;
  isLive?: boolean;
}

export interface DailyPromise {
  id?: string;
  verse: string;
  verseTelugu?: string;
  date: string;
  devotionalNote?: string;
  pastor?: string;
  status?: string;
  youtubeId?: string;
  verseReference?: string;
  verseReferenceEn?: string;
  verseReferenceTe?: string;
  videoTitle?: string;
  duration?: string;
  imageUrl?: string;
}

export interface WorshipSong {
  id: string;
  title: string;
  titleTe?: string;
  titleEn?: string;
  titleHi?: string;
  titleTa?: string;
  titleMr?: string;
  titleMl?: string;
  titleKn?: string;
  artist?: string; // made optional
  key?: string; // made optional
  lyrics?: string;
  lyricsTe?: string;
  lyricsEn?: string;
  lyricsHi?: string;
  lyricsTa?: string;
  lyricsMr?: string;
  lyricsMl?: string;
  lyricsKn?: string;
  category?: string;
  youtubeId?: string;
  isThemeSong?: boolean;
  isDefault?: boolean;
  overridesMasterSongId?: string;
  isHidden?: boolean;
  isChurchOwn?: boolean;
  translations?: Record<string, { title?: string; lyrics?: string }>;
  timeSignature?: string;
  tempo?: string;
  verses?: string;
  prelude?: string;
  interlude?: string;
  notes?: string;
  ledBy?: string;
}

export interface EventServiceItem {
  id: string;
  name: string;
  time?: string;
  songLeader?: string;
  songs: WorshipSong[];
}

export interface ScheduleEvent {
  id: string;
  name?: string;
  title: string;
  titleTelugu?: string;
  date: string;
  endDate?: string;
  time?: string;
  startTime: string;
  endTime: string;
  location: string;
  address?: string;
  description: string;
  descEn?: string;
  category: string;
  image: string;
  bannerUrl?: string;
  youtubeId?: string;
  eventType?: string;
  type?: string;
  hasWorshipServices?: boolean;
  services?: EventServiceItem[];
}

export interface Sermon {
  id: string;
  title: string;
  titleTelugu?: string;
  youtubeId: string;
  date: string;
  pastor: string;
  duration: string;
  description?: string;
  scripture?: string;
  viewCount?: number;
  status?: string;
  series?: string;
  categories?: string;
  audioUrl?: string;
  thumbnailUrl?: string;
  imageUrl?: string;
  notesUrl?: string;
  notesFileName?: string;
  notesFileType?: string;
  notesText?: string;
  notesFileSize?: number;
  titleEn?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  scheduledPublishAt?: string;
  notificationSent?: boolean;
  notifyMembers?: boolean;
}


export interface BaptismHistoryItem {
  status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'completed';
  note?: string;
  changedBy?: string;
  timestamp: string | any;
}

export interface BaptismRequest {
  id: string;
  churchId: string;
  churchName?: string;
  memberId: string;
  memberName: string;
  memberPhone: string;
  dob?: string;
  age?: number | string;
  gender?: 'Male' | 'Female' | 'Other' | string;
  address?: string;
  previousBaptism?: boolean | string;
  reason: string;
  preferredDate?: string;
  additionalNotes?: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'completed';
  adminRemarks?: string;
  confirmedDate?: string;
  confirmedTime?: string;
  confirmedLocation?: string;
  history?: BaptismHistoryItem[];
  createdAt: any;
  updatedAt: any;
}

export interface ChurchExpense {
  id?: string;
  title?: string;
  category: string;
  amount: number;
  date: string;
  paymentMethod: string;
  vendorName?: string;
  notes?: string;
  paidTo?: string;
  description?: string;
  status: 'Paid' | 'Pending';
  addedBy?: string;
  createdBy?: string;
  relatedMeeting?: string;
  lineItems?: Array<{ type: string; quantity: number; pricePerUnit: number; total: number }>;
  receiptUrl?: string | null;
  createdAt?: any;
}

export interface ChurchDonation {
  id?: string;
  donorName: string;
  donorPhone?: string;
  category: string;
  amount: number;
  date: string;
  paymentMethod: string;
  notes?: string;
  addedBy?: string;
  status?: string;
  receiptNo?: string;
  receiptUrl?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ChurchInvoice {
  id: string; // The generated ID like EXP-2026-00028
  category: string;
  date: string;
  amount: number;
  preparedBy: string;
  expenseIds: string[]; // List of related expense IDs
  paymentMethod?: string;
  vendorName?: string;
  status?: 'Pending Approval' | 'Approved' | 'Rejected' | 'Changes Requested';
  reportedByUserId?: string; // Legacy
  reportedByName?: string; // Legacy
  reportedByUserIds?: string[]; // Multiple approvers
  reportedByNames?: string[]; // Multiple approvers
  approvalComments?: string;
  submitterPhone?: string;
  createdAt?: any;
}

// ─── Service Layer ────────────────────────────────────────────────────────────

class FirestoreService {
  private churchId: string = RHEMA_CHURCH_ID;

  async setChurchId(id: string) {
    this.churchId = id || RHEMA_CHURCH_ID;
    await AsyncStorage.setItem('@active_church_id', this.churchId);
  }

  async getChurchId(): Promise<string> {
    if (this.churchId) return this.churchId;
    this.churchId = await AsyncStorage.getItem('@active_church_id') || RHEMA_CHURCH_ID;
    return this.churchId;
  }

  // Helper to get church-scoped collection
  async getCollection(collectionName: string) {
    const id = await this.getChurchId();
    if (!id) throw new Error('Church ID not set');
    return firestore().collection('Rhema Church').doc(id).collection(collectionName);
  }

  async getChurchDoc() {
    const id = await this.getChurchId();
    if (!id) return null;
    return firestore().collection('Rhema Church').doc(id);
  }

  // ─── STRICT DUPLICATE CHECK FOR CHURCH ───
  async findExistingMemberByPhone(
    churchId: string,
    phone: string,
    excludeMemberId?: string
  ): Promise<AppMember | null> {
    if (!phone) return null;
    const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
    const last10 = normalizePhone10(phone);
    if (!last10) return null;

    const churchRef = firestore().collection(RHEMA_ROOT_COLLECTION).doc(targetChurchId);
    const membersRef = churchRef.collection('members');

    try {
      // 1. Fast path: per-church normalized phone index
      try {
        const indexSnap = await churchRef.collection('memberPhoneIndex').doc(last10).get();
        const indexExists = typeof indexSnap.exists === 'function' ? indexSnap.exists() : indexSnap.exists;
        if (indexExists) {
          const indexedMemberId = indexSnap.data()?.memberDocId;
          if (indexedMemberId && indexedMemberId !== excludeMemberId) {
            const memberDoc = await membersRef.doc(indexedMemberId).get();
            const mExists = typeof memberDoc.exists === 'function' ? memberDoc.exists() : memberDoc.exists;
            if (mExists) {
              return { id: memberDoc.id, churchId: targetChurchId, ...memberDoc.data() } as AppMember;
            }
          }
        }
      } catch (idxErr) {
        // Ignore index read errors and fall back to member queries
      }

      // 2. Deterministic guest ID check
      const deterministicGuestId = `guest_${last10}`;
      if (excludeMemberId !== deterministicGuestId) {
        try {
          const detDoc = await membersRef.doc(deterministicGuestId).get();
          const detExists = typeof detDoc.exists === 'function' ? detDoc.exists() : detDoc.exists;
          if (detExists) {
            return { id: detDoc.id, churchId: targetChurchId, ...detDoc.data() } as AppMember;
          }
        } catch {
          // Ignore and continue
        }
      }

      // 3. Multi-field exact variant lookup across all phone keys
      const variants = getPhoneVariants(phone);
      const phoneFields = ['phone', 'phoneNumber', 'mobile', 'MobilePhone', 'contactNumber'];
      let matchedGuest: AppMember | null = null;

      if (variants.length > 0) {
        const queryPromises: Promise<any>[] = [];
        for (const field of phoneFields) {
          queryPromises.push(membersRef.where(field, 'in', variants).get());
        }
        const results = await Promise.allSettled(queryPromises);
        for (const res of results) {
          if (res.status !== 'fulfilled') continue;
          for (const doc of res.value.docs) {
            if (excludeMemberId && doc.id === excludeMemberId) continue;
            const candidate = { id: doc.id, churchId: targetChurchId, ...doc.data() } as AppMember;
            // Prefer returning full Member / Admin over a Guest if legacy duplicate exists
            if (!isGuestMemberDoc(candidate)) {
              return candidate;
            }
            if (!matchedGuest) matchedGuest = candidate;
          }
        }
      }

      // 4. Bounded in-memory normalized scan for legacy formatted / integer phones
      const snap = await membersRef.limit(500).get();
      for (const doc of snap.docs) {
        if (excludeMemberId && doc.id === excludeMemberId) continue;
        const data = doc.data();
        const candidates = [
          data.phone,
          data.phoneNumber,
          data.mobile,
          data.MobilePhone,
          data.contactNumber,
          data.whatsappNumber,
          data.whatsapp,
          data.contact,
        ];
        const matched = candidates.some((c) => normalizePhone10(String(c || '')) === last10);
        if (matched) {
          const member = { id: doc.id, churchId: targetChurchId, ...data } as AppMember;
          if (!isGuestMemberDoc(member)) {
            return member;
          }
          if (!matchedGuest) matchedGuest = member;
        }
      }

      return matchedGuest;
    } catch (e) {
      console.warn('Error finding existing member by phone:', e);
      return null;
    }
  }

  async upsertPhoneIndex(
    churchId: string,
    phone: string,
    memberDocId: string,
    extra: Record<string, any> = {}
  ): Promise<void> {
    const last10 = normalizePhone10(phone);
    if (!last10 || !memberDocId) return;
    const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
    const canonicalPhone = formatPhoneE164(phone);
    try {
      await firestore()
        .collection(RHEMA_ROOT_COLLECTION)
        .doc(targetChurchId)
        .collection('memberPhoneIndex')
        .doc(last10)
        .set(
          this.omitUndefinedFields({
            last10,
            canonicalPhone,
            memberDocId,
            churchId: targetChurchId,
            updatedAt: FieldValue.serverTimestamp(),
            ...extra,
          }),
          { merge: true }
        );
    } catch (err) {
      // Non-fatal if index subcollection rule is restricted for non-admin clients
      console.warn('Phone index sync skipped (non-critical):', (err as any)?.code || err);
    }
  }

  async checkMemberExistsInChurch(churchId: string, phone: string, excludeMemberId?: string): Promise<boolean> {
    const existing = await this.findExistingMemberByPhone(churchId, phone, excludeMemberId);
    return Boolean(existing);
  }

  async ensureGuestMemberRecord(params: {
    churchId: string;
    name: string;
    phone: string;
    relation?: string;
    invitedByMemberId?: string;
    invitedByMemberName?: string;
    eventId?: string;
    eventName?: string;
    shareMethod?: string;
  }): Promise<{
    memberDocId: string;
    inviteId: string;
    canonicalPhone: string;
    last10: string;
    isExistingRecord: boolean;
    wasAlreadyGuest: boolean;
    wasAlreadyFullMember: boolean;
    wasAlreadyInvited: boolean;
    memberData: AppMember;
    inviteData: any;
  }> {
    const auth = require('@react-native-firebase/auth').default;
    if (!auth().currentUser) {
      await auth().signInAnonymously().catch(() => {});
    }

    const targetChurchId = params.churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
    const last10 = normalizePhone10(params.phone);
    if (!last10) {
      throw new Error('INVALID_PHONE');
    }

    const cleanName = stripGuestSuffix(params.name);
    if (!cleanName) {
      throw new Error('INVALID_NAME');
    }

    const canonicalPhone = formatPhoneE164(params.phone);
    const cleanRelation = String(params.relation || '').trim() || 'Guest';
    const churchRef = firestore().collection(RHEMA_ROOT_COLLECTION).doc(targetChurchId);
    const membersRef = churchRef.collection('members');
    const indexRef = churchRef.collection('memberPhoneIndex').doc(last10);
    const inviteRef = churchRef.collection('guestInvites').doc(last10);

    // Pre-scan handles any legacy/random-ID members before running the atomic transaction
    const existingPreScan = await this.findExistingMemberByPhone(targetChurchId, canonicalPhone);

    const buildNewGuestPayload = (docId: string): any => {
      const nameParts = cleanName.split(/\s+/);
      return {
        id: docId,
        name: cleanName,
        displayName: cleanName,
        firstName: nameParts[0] || '',
        lastName: nameParts.slice(1).join(' ') || '',
        phone: canonicalPhone,
        normalizedPhone10: last10,
        relation: cleanRelation,
        userType: 'guest',
        isGuest: true,
        status: 'Active',
        churchId: targetChurchId,
        primaryChurchId: targetChurchId,
        joinDate: new Date().toISOString(),
        invitedByMemberId: params.invitedByMemberId || '',
        invitedByMemberName: params.invitedByMemberName || '',
        invitedEventId: params.eventId || '',
        invitedEventName: params.eventName || '',
        inviteStatus: 'invited',
        invitedAt: FieldValue.serverTimestamp(),
        onboardingComplete: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
    };

    try {
      const txResult = await firestore().runTransaction(async (tx) => {
        const indexSnap = await tx.get(indexRef);
        const inviteSnap = await tx.get(inviteRef);

        const idxExists = typeof indexSnap.exists === 'function' ? indexSnap.exists() : indexSnap.exists;
        const invExists = typeof inviteSnap.exists === 'function' ? inviteSnap.exists() : inviteSnap.exists;

        const indexedId = idxExists ? indexSnap.data()?.memberDocId : undefined;
        const deterministicId = `guest_${last10}`;
        const candidateId = indexedId || existingPreScan?.id || deterministicId;

        const candidateRef = membersRef.doc(candidateId);
        const candidateSnap = await tx.get(candidateRef);
        const detRef = membersRef.doc(deterministicId);
        const detSnap = candidateId !== deterministicId ? await tx.get(detRef) : null;

        const candExists = typeof candidateSnap.exists === 'function' ? candidateSnap.exists() : candidateSnap.exists;
        const detExists = detSnap
          ? (typeof detSnap.exists === 'function' ? detSnap.exists() : detSnap.exists)
          : false;

        let effectiveRef = candidateRef;
        let effectiveId = candidateId;
        let existingData: any = null;

        if (candExists) {
          existingData = { id: candidateSnap.id, churchId: targetChurchId, ...candidateSnap.data() };
        } else if (detExists && detSnap) {
          effectiveRef = detRef;
          effectiveId = deterministicId;
          existingData = { id: detSnap.id, churchId: targetChurchId, ...detSnap.data() };
        }

        const isExistingRecord = Boolean(existingData);
        const wasAlreadyGuest = isExistingRecord && isGuestMemberDoc(existingData);
        const wasAlreadyFullMember = isExistingRecord && !wasAlreadyGuest;
        const wasAlreadyInvited = invExists;

        let resultingMemberData: AppMember;

        if (existingData) {
          if (wasAlreadyGuest) {
            const effectiveName = stripGuestSuffix(existingData.name || existingData.displayName) || cleanName;
            const effectiveRelation = existingData.relation && existingData.relation !== 'Guest'
              ? existingData.relation
              : cleanRelation;
            const guestUpdate: any = {
              name: effectiveName,
              displayName: effectiveName,
              phone: existingData.phone || canonicalPhone,
              normalizedPhone10: last10,
              relation: effectiveRelation,
              userType: 'guest',
              isGuest: true,
              status: existingData.status === 'Left' ? 'Active' : (existingData.status || 'Active'),
              inviteStatus: existingData.inviteStatus === 'joined' ? 'joined' : 'invited',
              invitedByMemberId: existingData.invitedByMemberId || params.invitedByMemberId || '',
              invitedByMemberName: existingData.invitedByMemberName || params.invitedByMemberName || '',
              invitedEventId: existingData.invitedEventId || params.eventId || '',
              updatedAt: FieldValue.serverTimestamp(),
            };
            tx.set(effectiveRef, guestUpdate, { merge: true });
            resultingMemberData = { ...existingData, ...guestUpdate, id: effectiveId, churchId: targetChurchId };
          } else {
            // Existing full Member / Admin: reuse untouched without overwriting role/profile
            if (!existingData.phone) {
              tx.set(effectiveRef, { phone: canonicalPhone, normalizedPhone10: last10 }, { merge: true });
            }
            resultingMemberData = { ...existingData, phone: existingData.phone || canonicalPhone, id: effectiveId, churchId: targetChurchId };
          }
        } else {
          const newGuestPayload = buildNewGuestPayload(effectiveId);
          tx.set(effectiveRef, newGuestPayload);
          resultingMemberData = newGuestPayload as AppMember;
        }

        const existingInvite = invExists ? inviteSnap.data() : null;
        const resolvedStatus =
          wasAlreadyFullMember || resultingMemberData.inviteStatus === 'joined' || existingInvite?.status === 'joined'
            ? 'joined'
            : 'invited';

        const invitePayload: any = existingInvite
          ? {
              ...existingInvite,
              inviteId: last10,
              churchId: targetChurchId,
              memberDocId: effectiveId,
              phone: canonicalPhone,
              normalizedPhone10: last10,
              guestName: existingInvite.guestName || stripGuestSuffix(resultingMemberData.name) || cleanName,
              relation: existingInvite.relation || cleanRelation,
              status: resolvedStatus,
              isExistingMember: wasAlreadyFullMember,
              lastSharedAt: FieldValue.serverTimestamp(),
              shareCount: (existingInvite.shareCount || 1) + (params.shareMethod && params.shareMethod !== 'direct' ? 1 : 0),
            }
          : {
              inviteId: last10,
              churchId: targetChurchId,
              memberDocId: effectiveId,
              phone: canonicalPhone,
              normalizedPhone10: last10,
              guestName: stripGuestSuffix(resultingMemberData.name) || cleanName,
              relation: resultingMemberData.relation || cleanRelation,
              invitedByMemberId: params.invitedByMemberId || '',
              invitedByMemberName: params.invitedByMemberName || '',
              eventId: params.eventId || '',
              eventName: params.eventName || '',
              status: resolvedStatus,
              isExistingMember: wasAlreadyFullMember,
              createdAt: FieldValue.serverTimestamp(),
              lastSharedAt: FieldValue.serverTimestamp(),
              shareCount: 1,
            };

        tx.set(inviteRef, invitePayload, { merge: true });
        tx.set(
          indexRef,
          {
            last10,
            canonicalPhone,
            memberDocId: effectiveId,
            churchId: targetChurchId,
            userType: resultingMemberData.userType || (wasAlreadyFullMember ? 'member' : 'guest'),
            inviteId: last10,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        return {
          memberDocId: effectiveId,
          inviteId: last10,
          canonicalPhone,
          last10,
          isExistingRecord,
          wasAlreadyGuest,
          wasAlreadyFullMember,
          wasAlreadyInvited,
          memberData: resultingMemberData,
          inviteData: invitePayload,
        };
      });

      return txResult;
    } catch (txErr: any) {
      // Fallback path when index/invite subcollection rules are restricted on non-admin devices:
      // still guarantees a single unique member record per canonical phone in `members`.
      console.warn('Transaction fallback for ensureGuestMemberRecord:', txErr?.code || txErr?.message);
      const rechecked = existingPreScan || (await this.findExistingMemberByPhone(targetChurchId, canonicalPhone));

      if (rechecked) {
        const wasAlreadyGuest = isGuestMemberDoc(rechecked);
        const wasAlreadyFullMember = !wasAlreadyGuest;
        if (wasAlreadyGuest) {
          await membersRef
            .doc(rechecked.id)
            .set(
              {
                relation: rechecked.relation || cleanRelation,
                inviteStatus: rechecked.inviteStatus || 'invited',
                updatedAt: FieldValue.serverTimestamp(),
              },
              { merge: true }
            )
            .catch(() => {});
        }
        await this.upsertPhoneIndex(targetChurchId, canonicalPhone, rechecked.id, {
          userType: rechecked.userType || (wasAlreadyFullMember ? 'member' : 'guest'),
          inviteId: last10,
        });
        return {
          memberDocId: rechecked.id,
          inviteId: last10,
          canonicalPhone,
          last10,
          isExistingRecord: true,
          wasAlreadyGuest,
          wasAlreadyFullMember,
          wasAlreadyInvited: true,
          memberData: rechecked,
          inviteData: {
            inviteId: last10,
            churchId: targetChurchId,
            memberDocId: rechecked.id,
            phone: rechecked.phone || canonicalPhone,
            guestName: stripGuestSuffix(rechecked.name) || cleanName,
            relation: rechecked.relation || cleanRelation,
            invitedByMemberName: rechecked.invitedByMemberName || params.invitedByMemberName || '',
            status: rechecked.inviteStatus || (wasAlreadyFullMember ? 'joined' : 'invited'),
          },
        };
      }

      const deterministicId = `guest_${last10}`;
      const detRef = membersRef.doc(deterministicId);
      const existingDet = await detRef.get().catch(() => null);
      const existingDetExists = existingDet
        ? (typeof existingDet.exists === 'function' ? existingDet.exists() : existingDet.exists)
        : false;

      if (existingDetExists && existingDet) {
        const data = { id: existingDet.id, churchId: targetChurchId, ...existingDet.data() } as AppMember;
        return {
          memberDocId: existingDet.id,
          inviteId: last10,
          canonicalPhone,
          last10,
          isExistingRecord: true,
          wasAlreadyGuest: isGuestMemberDoc(data),
          wasAlreadyFullMember: !isGuestMemberDoc(data),
          wasAlreadyInvited: true,
          memberData: data,
          inviteData: {
            inviteId: last10,
            churchId: targetChurchId,
            memberDocId: existingDet.id,
            phone: data.phone || canonicalPhone,
            guestName: stripGuestSuffix(data.name) || cleanName,
            relation: data.relation || cleanRelation,
            status: data.inviteStatus || 'invited',
          },
        };
      }

      const newGuestPayload = buildNewGuestPayload(deterministicId);
      await detRef.set(newGuestPayload);
      await this.upsertPhoneIndex(targetChurchId, canonicalPhone, deterministicId, {
        userType: 'guest',
        inviteId: last10,
      });

      const fallbackInvite = {
        inviteId: last10,
        churchId: targetChurchId,
        memberDocId: deterministicId,
        phone: canonicalPhone,
        normalizedPhone10: last10,
        guestName: cleanName,
        relation: cleanRelation,
        invitedByMemberId: params.invitedByMemberId || '',
        invitedByMemberName: params.invitedByMemberName || '',
        eventId: params.eventId || '',
        eventName: params.eventName || '',
        status: 'invited',
        createdAt: FieldValue.serverTimestamp(),
        lastSharedAt: FieldValue.serverTimestamp(),
        shareCount: 1,
      };
      await inviteRef.set(fallbackInvite, { merge: true }).catch(() => {});

      return {
        memberDocId: deterministicId,
        inviteId: last10,
        canonicalPhone,
        last10,
        isExistingRecord: false,
        wasAlreadyGuest: false,
        wasAlreadyFullMember: false,
        wasAlreadyInvited: false,
        memberData: newGuestPayload as AppMember,
        inviteData: fallbackInvite,
      };
    }
  }

  async getGuestInviteDetails(
    churchId: string,
    inviteIdOrPhone: string
  ): Promise<{
    exists: boolean;
    churchId: string;
    churchName?: string;
    inviteId: string;
    phone: string;
    guestName: string;
    relation: string;
    memberDocId?: string;
    invitedByMemberName?: string;
    eventId?: string;
    eventName?: string;
    status?: string;
  } | null> {
    try {
      const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      const last10 = normalizePhone10(inviteIdOrPhone);
      if (!last10) return null;

      const auth = require('@react-native-firebase/auth').default;
      if (!auth().currentUser) {
        await auth().signInAnonymously().catch(() => {});
      }

      const churchRef = firestore().collection(RHEMA_ROOT_COLLECTION).doc(targetChurchId);
      const [churchSnap, inviteSnap] = await Promise.all([
        churchRef.get().catch(() => null),
        churchRef.collection('guestInvites').doc(last10).get().catch(() => null),
      ]);

      const churchExists = churchSnap
        ? (typeof churchSnap.exists === 'function' ? churchSnap.exists() : churchSnap.exists)
        : false;
      const churchName = churchExists && churchSnap ? (churchSnap.data()?.name || '') : '';

      const inviteExists = inviteSnap
        ? (typeof inviteSnap.exists === 'function' ? inviteSnap.exists() : inviteSnap.exists)
        : false;

      if (inviteExists && inviteSnap) {
        const d = inviteSnap.data() || {};
        return {
          exists: true,
          churchId: targetChurchId,
          churchName,
          inviteId: last10,
          phone: d.phone || formatPhoneE164(last10),
          guestName: stripGuestSuffix(d.guestName) || 'Guest',
          relation: d.relation || 'Guest',
          memberDocId: d.memberDocId || `guest_${last10}`,
          invitedByMemberName: d.invitedByMemberName || '',
          eventId: d.eventId || '',
          eventName: d.eventName || '',
          status: d.status || 'invited',
        };
      }

      const existingMember = await this.findExistingMemberByPhone(targetChurchId, last10);
      if (existingMember) {
        return {
          exists: true,
          churchId: targetChurchId,
          churchName,
          inviteId: last10,
          phone: existingMember.phone || formatPhoneE164(last10),
          guestName: stripGuestSuffix(existingMember.name || existingMember.displayName) || 'Guest',
          relation: existingMember.relation || 'Guest',
          memberDocId: existingMember.id,
          invitedByMemberName: existingMember.invitedByMemberName || '',
          eventId: existingMember.invitedEventId || '',
          eventName: existingMember.invitedEventName || '',
          status: existingMember.inviteStatus || 'invited',
        };
      }

      return null;
    } catch (error) {
      console.warn('Error fetching guest invite details:', error);
      return null;
    }
  }

  async markGuestInviteJoined(churchId: string, phoneOrInviteId: string, uid?: string): Promise<void> {
    try {
      const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      const last10 = normalizePhone10(phoneOrInviteId);
      if (!last10) return;

      const churchRef = firestore().collection(RHEMA_ROOT_COLLECTION).doc(targetChurchId);
      await churchRef
        .collection('guestInvites')
        .doc(last10)
        .set(
          {
            status: 'joined',
            joinedAt: FieldValue.serverTimestamp(),
            ...(uid ? { claimedByUid: uid, memberDocId: uid } : {}),
          },
          { merge: true }
        )
        .catch(() => {});

      if (uid) {
        await churchRef
          .collection('members')
          .doc(uid)
          .set(
            {
              inviteStatus: 'joined',
              joinedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          )
          .catch(() => {});
        await this.upsertPhoneIndex(targetChurchId, last10, uid, { inviteId: last10 });
      }
    } catch (e) {
      console.warn('Non-critical markGuestInviteJoined notice:', e);
    }
  }

  async convertGuestToMember(churchId: string, memberId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      const memberRef = firestore()
        .collection(RHEMA_ROOT_COLLECTION)
        .doc(targetChurchId)
        .collection('members')
        .doc(memberId);

      const snap = await memberRef.get();
      const exists = typeof snap.exists === 'function' ? snap.exists() : snap.exists;
      const data = exists ? (snap.data() || {}) : {};
      const cleanName = stripGuestSuffix(data.name || data.displayName || '');

      await memberRef.set(
        {
          ...(cleanName ? { name: cleanName, displayName: cleanName } : {}),
          userType: 'member',
          isGuest: false,
          convertedFromGuestAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      if (data.phone) {
        await this.upsertPhoneIndex(targetChurchId, data.phone, memberId, { userType: 'member' });
      }

      return { success: true };
    } catch (error: any) {
      console.error('Error converting guest to member:', error);
      return { success: false, error: error?.message || 'Failed to convert guest' };
    }
  }

  // ─── App Users / Auth ───────────────────────────────────────────────────────────────

  async getExpenses(limitNum = 200): Promise<ChurchExpense[]> {
    try {
      const expensesRef = await this.getCollection('expenses');
      const snapshot = await expensesRef.orderBy('date', 'desc').limit(limitNum).get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChurchExpense));
    } catch (error) {
      console.error('Error fetching expenses:', error);
      return [];
    }
  }

  async getExpense(id: string): Promise<ChurchExpense | null> {
    try {
      const expensesRef = await this.getCollection('expenses');
      const doc = await expensesRef.doc(id).get();
      if (!doc.exists) return null;
      return { id: doc.id, ...doc.data() } as ChurchExpense;
    } catch (error) {
      console.error('Error fetching expense:', error);
      return null;
    }
  }

  async createExpense(data: Partial<ChurchExpense>): Promise<string> {
    try {
      const expensesRef = await this.getCollection('expenses');
      if (data.id) {
        await expensesRef.doc(data.id).set({
          ...data,
          createdAt: firestore.FieldValue.serverTimestamp()
        });
        return data.id;
      } else {
        const docRef = await expensesRef.add({
          ...data,
          createdAt: firestore.FieldValue.serverTimestamp()
        });
        return docRef.id;
      }
    } catch (error) {
      console.error('Error creating expense:', error);
      throw error;
    }
  }

  async updateExpense(id: string, data: Partial<ChurchExpense>): Promise<void> {
    try {
      const expensesRef = await this.getCollection('expenses');
      await expensesRef.doc(id).update(data);
    } catch (error) {
      console.error('Error updating expense:', error);
      throw error;
    }
  }

  async deleteExpense(id: string): Promise<void> {
    try {
      const expensesRef = await this.getCollection('expenses');
      await expensesRef.doc(id).delete();
    } catch (error) {
      console.error('Error deleting expense:', error);
      throw error;
    }
  }

  // ─── Invoices ───────────────────────────────────────────────────────────────

  async getInvoices(limitNum = 200): Promise<ChurchInvoice[]> {
    try {
      const invoicesRef = await this.getCollection('invoices');
      const snapshot = await invoicesRef.orderBy('createdAt', 'desc').limit(limitNum).get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChurchInvoice));
    } catch (error) {
      console.error('Error fetching invoices:', error);
      return [];
    }
  }

  async saveInvoice(data: Partial<ChurchInvoice>): Promise<string> {
    try {
      const invoicesRef = await this.getCollection('invoices');
      // If the ID is explicitly provided (e.g. EXP-2026-00028), use it as the doc ID
      if (data.id) {
        await invoicesRef.doc(data.id).set({
          ...data,
          createdAt: firestore.FieldValue.serverTimestamp()
        });
        return data.id;
      } else {
        const docRef = await invoicesRef.add({
          ...data,
          createdAt: firestore.FieldValue.serverTimestamp()
        });
        return docRef.id;
      }
    } catch (error) {
      console.error('Error saving invoice:', error);
      throw error;
    }
  }

  async updateInvoice(id: string, data: Partial<ChurchInvoice>): Promise<void> {
    try {
      const invoicesRef = await this.getCollection('invoices');
      await invoicesRef.doc(id).set({
        ...data,
        updatedAt: firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    } catch (error) {
      console.error('Error updating invoice:', error);
      throw error;
    }
  }

  async deleteInvoice(id: string): Promise<void> {
    try {
      const invoicesRef = await this.getCollection('invoices');
      await invoicesRef.doc(id).delete();
    } catch (error) {
      console.error('Error deleting invoice:', error);
      throw error;
    }
  }

  // ─── End of Invoices & Expenses ───────────────────────────────────────────────


  // ─── Subscriptions ──────────────────────────────────────────────────────────
  
  async getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
    try {
      const plansRef = firestore().collection('subscription_plans');
      const snapshot = await plansRef.get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubscriptionPlan));
    } catch (error) {
      console.error('Error fetching subscription plans:', error);
      return [];
    }
  }

  async deleteChurchSubscriptionHistory(churchId: string, subscriptionId: string) {
    try {
      await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('subscriptions')
        .doc(subscriptionId)
        .delete();
      return { success: true };
    } catch (error) {
      console.error('Error deleting subscription history:', error);
      throw error;
    }
  }

  async getSubscribedMembers(churchId: string, limitNum: number = 20, lastDoc?: any, searchQuery?: string, statusFilter: string = 'all') {
    try {
      let membersRef = firestore().collection('Rhema Church').doc(churchId).collection('members');
      
      let query: any = membersRef;
      
      // For active/inactive, we can query directly
      if (statusFilter === 'active' || statusFilter === 'inactive') {
        query = query.where('subscription.status', '==', statusFilter);
      }
      
      if (searchQuery && searchQuery.trim().length > 0) {
         // Firestore doesn't support full-text search directly via simple queries for case-insensitive substrings.
         // For a simple implementation, we can order by name and use startAt/endAt.
         // Note: If 'name' is missing, it might use 'firstName'. This requires a composite index.
         // To avoid index issues and keep existing functionality undisturbed, we will fetch without search 
         // and filter locally if a search query is provided, or rely on a simple where clause if possible.
         // For now, we will fetch ordered by subscription.validUntil.
      }
      // If we are filtering for trial or searching, we fetch a larger batch because we have to filter locally
      // (since missing fields or partial strings can't be queried directly in Firestore).
      const fetchLimit = (statusFilter === 'trial' || (searchQuery && searchQuery.trim().length > 0)) ? 100 : limitNum;
      query = query.limit(fetchLimit);

      if (lastDoc) {
        query = query.startAfter(lastDoc);
      }

      const snapshot = await query.get();
      
      let docs = snapshot.docs;
      
      // Filter out members who have Left
      docs = docs.filter((doc: any) => doc.data()?.status !== 'Left');
      
      // Local filtering for trial (including missing status)
      if (statusFilter === 'trial') {
         docs = docs.filter((doc: any) => {
           const status = doc.data()?.subscription?.status;
           return status === 'trial' || !status;
         });
      }
      
      // Local search filter as fallback if search query is provided
      if (searchQuery && searchQuery.trim().length > 0) {
         const lowerSearch = searchQuery.toLowerCase();
         docs = docs.filter((doc: any) => {
           const data = doc.data();
           const name = (data.name || data.firstName || '').toLowerCase();
           return name.includes(lowerSearch);
         });
      }
      
      const members = docs.map((doc: any) => ({
        id: doc.id,
        ...doc.data()
      }));

      return {
        members,
        lastDoc: snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
      };
    } catch (error) {
      console.error('Error fetching subscribed members:', error);
      return { members: [], lastDoc: null };
    }
  }

  async getMemberSubscriptionHistory(churchId: string, memberId: string) {
    try {
      const snap = await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('members')
        .doc(memberId)
        .collection('subscriptions')
        .orderBy('paidAt', 'desc')
        .get();
        
      return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error('Error fetching member subscription history:', error);
      return [];
    }
  }

  async getChurchSubscriptionHistory(churchId: string) {
    try {
      const snap = await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('subscriptions')
        .orderBy('paidAt', 'desc')
        .get();
        
      return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error('Error fetching church subscription history:', error);
      return [];
    }
  }

  async deleteSubscriptionHistory(churchId: string, memberId: string, historyId: string) {
    try {
      await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('members')
        .doc(memberId)
        .collection('subscriptions')
        .doc(historyId)
        .delete();
      return true;
    } catch (e) {
      console.error('Error deleting subscription history:', e);
      return false;
    }
  }

  async logCancelledSubscription(churchId: string, memberId: string, amount: number, plan: string) {
    try {
      await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('members')
        .doc(memberId)
        .collection('subscriptions')
        .add({
          amount,
          plan,
          status: 'cancelled',
          paidAt: firestore.FieldValue.serverTimestamp()
        });
      return true;
    } catch (e) {
      console.warn('Error logging cancelled subscription:', e);
      return false;
    }
  }

  // --- 👤 Global User & Member Logic ---

  async getGlobalUser(uid: string): Promise<GlobalUser | null> {
    try {
      const targetChurchId = (await this.getChurchId()) || RHEMA_CHURCH_ID;

      // 1 & 2. Direct checks in target church and default church concurrently
      try {
        const directQueries: Promise<{ churchId: string; snap: any } | null>[] = [
          firestore()
            .collection('Rhema Church')
            .doc(targetChurchId)
            .collection('members')
            .doc(uid)
            .get()
            .then((snap) => ({ churchId: targetChurchId, snap }))
            .catch(() => null),
        ];

        if (targetChurchId !== RHEMA_CHURCH_ID) {
          directQueries.push(
            firestore()
              .collection('Rhema Church')
              .doc(RHEMA_CHURCH_ID)
              .collection('members')
              .doc(uid)
              .get()
              .then((snap) => ({ churchId: RHEMA_CHURCH_ID, snap }))
              .catch(() => null)
          );
        }

        const directResults = await Promise.all(directQueries);
        for (const res of directResults) {
          if (res?.snap?.exists()) {
            const data = res.snap.data();
            if (!data?.status || data?.status === 'Active') {
              return { uid: res.snap.id, primaryChurchId: res.churchId, ...data } as GlobalUser;
            }
          }
        }
      } catch (err) {
        // Continue to fallback checks
      }

      // 3. Direct parallel check across remaining churches in 'Rhema Church' collection
      try {
        const churchesSnap = await firestore().collection('Rhema Church').get();
        const remainingChurchIds = churchesSnap.docs
          .map((d) => d.id)
          .filter((id) => id !== targetChurchId && id !== RHEMA_CHURCH_ID);

        if (remainingChurchIds.length > 0) {
          const churchResults = await Promise.all(
            remainingChurchIds.map((cId) =>
              firestore()
                .collection('Rhema Church')
                .doc(cId)
                .collection('members')
                .doc(uid)
                .get()
                .then((mDoc) => ({ cId, mDoc }))
                .catch(() => null)
            )
          );

          for (const res of churchResults) {
            if (res?.mDoc?.exists()) {
              const data = res.mDoc.data();
              if (!data?.status || data?.status === 'Active') {
                return { uid: res.mDoc.id, primaryChurchId: res.cId, ...data } as GlobalUser;
              }
            }
          }
        }
      } catch (err) {
        // Continue
      }

      // 5. Fallback across all memberships via collectionGroup (gracefully handled without triggering red LogBox error)
      try {
        const snap = await firestore().collectionGroup('members').where('id', '==', uid).get();
        if (!snap.empty) {
          let activeDoc = snap.docs.find(d => {
            const data = d.data();
            return !data.status || data.status === 'Active';
          });

          if (activeDoc) {
            const churchId = activeDoc.ref.parent.parent?.id || targetChurchId;
            return { uid: activeDoc.id, primaryChurchId: churchId, ...activeDoc.data() } as GlobalUser;
          }
        }
      } catch (cgError) {
        console.warn('ℹ️ [FirestoreService] collectionGroup("members") search skipped or index pending:', cgError && cgError.message ? cgError.message : cgError);
      }

      return null;
    } catch (error) {
      console.warn('⚠️ [FirestoreService] Error fetching global user:', error && error.message ? error.message : error);
      return null;
    }
  }

  async getMemberProfile(churchId: string, uid: string): Promise<AppMember | null> {
    try {
      const docSnap = await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(uid).get();
      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() } as AppMember;
      }
      return null;
    } catch (error) {
      console.error('Error fetching nested member profile:', error);
      return null;
    }
  }

  private contactExistsCache = new Map<string, { ts: number; result: any }>();

  async checkContactExists(phone: string, churchId?: string, strictChurch?: boolean): Promise<any> {
    const rawDigits = (phone || '').replace(/\D/g, '');
    const last10 = rawDigits.slice(-10);
    if (!last10 || last10.length < 10) {
      return { exists: false };
    }
    const plus91 = `+91${last10}`;
    const spaced1 = `+91 ${last10}`;
    const spaced2 = `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`;
    const format91 = `91${last10}`;
    const zero10 = `0${last10}`;
    const intFormat = parseInt(last10, 10);
    const intFormat91 = parseInt(format91, 10);
    
    // Array of possible formats that might be in Firestore (including integers), filter out invalid values
    const formats = [last10, plus91, format91, zero10, phone, spaced1, spaced2, intFormat, intFormat91];
    const possibleFormats = Array.from(new Set(formats.filter(v => v !== undefined && v !== null && !Number.isNaN(v)))).slice(0, 10);
    
    try {
      const targetChurchId = churchId || await this.getChurchId() || RHEMA_CHURCH_ID;
      const cacheKey = `${targetChurchId}:${last10}:${Boolean(strictChurch)}`;
      const cachedHit = this.contactExistsCache.get(cacheKey);
      if (cachedHit && Date.now() - cachedHit.ts < 30_000) {
        return cachedHit.result;
      }
      
      const auth = require('@react-native-firebase/auth').default;
      if (!auth().currentUser) {
        await auth().signInAnonymously().catch(() => {});
      }

      let bestMember: any = null;
      const membersRef = firestore()
        .collection(RHEMA_ROOT_COLLECTION)
        .doc(targetChurchId)
        .collection('members');

      const matchProcessor = (doc: any) => {
        const data = doc.data();
        const cand = { id: doc.id, churchId: targetChurchId, ...data };
        const hasName = Boolean((data.name || data.firstName || data.displayName || '').trim());
        const bestHasName = Boolean((bestMember?.name || bestMember?.firstName || bestMember?.displayName || '').trim());
        const isElevated = String(data.userType || '').toUpperCase().includes('ADMIN') || 
                           String(data.userType || '').toUpperCase().includes('SUPER') || 
                           String(data.userType || '').toUpperCase().includes('PASTOR');
        const candApproved = isApprovedMemberRecord(cand);
        const bestApproved = isApprovedMemberRecord(bestMember);

        if (!bestMember) {
          bestMember = cand;
        } else if (!bestApproved && candApproved) {
          bestMember = cand;
        } else if (bestApproved === candApproved) {
          if (!bestHasName && hasName) {
            bestMember = { ...cand, ...bestMember, id: bestMember.id || doc.id, name: data.name || data.displayName, firstName: data.firstName || '', lastName: data.lastName || '' };
          } else {
            if (!bestMember.name && data.name) bestMember.name = data.name;
            if (!bestMember.firstName && data.firstName) bestMember.firstName = data.firstName;
            if (!bestMember.lastName && data.lastName) bestMember.lastName = data.lastName;
            if (!bestMember.userType && data.userType) bestMember.userType = data.userType;
          }
          if (isElevated) {
            bestMember.userType = data.userType;
          }
        }
      };

      // ── Strategy 1a: O(1) phone index lookup ──
      try {
        const indexDoc = await firestore()
          .collection(RHEMA_ROOT_COLLECTION)
          .doc(targetChurchId)
          .collection('memberPhoneIndex')
          .doc(last10)
          .get()
          .catch(() => null);
        const indexData = indexDoc?.exists() ? indexDoc.data() : null;
        const indexedId = indexData?.memberDocId || indexData?.memberId || null;
        if (indexedId) {
          const mDoc = await membersRef.doc(indexedId).get().catch(() => null);
          if (mDoc?.exists()) {
            matchProcessor(mDoc);
          }
        }
      } catch {}

      // ── Strategy 1b: Parallel 'in' queries across all phone fields (4 parallel queries instead of 36 sequential) ──
      if (!bestMember && possibleFormats.length > 0) {
        try {
          console.log(`Checking specific church: ${targetChurchId}`);
          const phoneFields = ['phone', 'phoneNumber', 'mobile', 'contactNumber'];
          const settledResults = await Promise.allSettled(
            phoneFields.map((field) => membersRef.where(field, 'in', possibleFormats).get())
          );
          for (const res of settledResults) {
            if (res.status === 'fulfilled') {
              for (const doc of res.value.docs) {
                matchProcessor(doc);
              }
            }
          }
        } catch (err: any) {
          console.log("Specific church query notice:", err?.message);
        }
      }

      // ── Strategy 2: Bounded fallback scan ONLY if Strategy 1 missed ──
      if (!bestMember) {
        try {
          console.log(`Fallback direct scan in church: ${targetChurchId}`);
          const membersSnap = await membersRef.limit(500).get();

          for (const doc of membersSnap.docs) {
            const data = doc.data();
            const docPhoneCandidates = [
              data.phone,
              data.phoneNumber,
              data.mobile,
              data.contactNumber,
              data.whatsappNumber,
              data.whatsapp,
              data.MobilePhone,
              data.contact
            ];
            for (const cand of docPhoneCandidates) {
              if (!cand) continue;
              const cleanCand = String(cand).replace(/\D/g, '').slice(-10);
              if (cleanCand === last10) {
                matchProcessor(doc);
                break;
              }
            }
          }
        } catch (scanErr: any) {
          console.log("Direct scan notice:", scanErr?.message);
        }
      }

      if (strictChurch) {
        if (bestMember) {
          if (isPendingMemberRecord(bestMember)) {
            return { exists: false, isPending: true, registrationRequest: bestMember };
          }
          if (isRejectedMemberRecord(bestMember)) {
            return { exists: false, isRejected: true, registrationRequest: bestMember };
          }
          if (isApprovedMemberRecord(bestMember)) {
            const result = { exists: true, member: bestMember };
            this.contactExistsCache.set(cacheKey, { ts: Date.now(), result });
            return result;
          }
        }
        // Before returning false in strictChurch mode, check registration_requests in targetChurchId
        try {
          const reqDoc = await firestore()
            .collection('Rhema Church')
            .doc(targetChurchId)
            .collection('registration_requests')
            .doc(last10)
            .get({ source: 'server' })
            .catch(() => null);

          if (reqDoc && reqDoc.exists()) {
            const reqData = reqDoc.data() as RegistrationRequest;
            if (reqData?.status === 'pending') {
              return { exists: false, isPending: true, registrationRequest: reqData };
            } else if (reqData?.status === 'rejected') {
              return { exists: false, isRejected: true, registrationRequest: reqData };
            }
          }
        } catch (reqErr) {
          console.warn('Error checking registration_requests in checkContactExists:', reqErr);
        }
        return { exists: false };
      }

      // ── Strategy 3: Global collectionGroup search ONLY if Strategy 1 & 2 missed ──
      if (!bestMember && possibleFormats.length > 0) {
        try {
          console.log("Trying collectionGroup('members') search...");
          const cgFields = ['phone', 'phoneNumber'];
          const globalResults = await Promise.allSettled(
            cgFields.map((field) =>
              firestore().collectionGroup('members').where(field, 'in', possibleFormats).get()
            )
          );
          for (const res of globalResults) {
            if (res.status === 'fulfilled') {
              for (const doc of res.value.docs) {
                const parentChurch = doc.ref.parent.parent?.id;
                if (strictChurch && parentChurch && parentChurch !== targetChurchId && parentChurch !== RHEMA_CHURCH_ID) {
                  continue;
                }
                const data = doc.data();
                const hasName = Boolean((data.name || data.firstName || data.displayName || '').trim());
                const bestHasName = Boolean((bestMember?.name || bestMember?.firstName || bestMember?.displayName || '').trim());
                const isElevated = String(data.userType || '').toUpperCase().includes('ADMIN') || String(data.userType || '').toUpperCase().includes('SUPER');
                if (!bestMember || (!bestHasName && hasName) || isElevated) {
                  bestMember = { id: doc.id, churchId: parentChurch || targetChurchId, ...data };
                }
              }
            }
          }
        } catch (cgError: any) {
          console.log("Global collection group query notice:", cgError?.message);
        }
      }

      if (bestMember) {
        // Normalize name, firstName, lastName
        const effectiveName = (bestMember.name || bestMember.displayName || '').trim();
        if (effectiveName && !bestMember.firstName) {
          const parts = effectiveName.split(/\s+/);
          bestMember.firstName = parts[0] || '';
          bestMember.lastName = parts.slice(1).join(' ') || '';
        }
        if (bestMember.firstName && !bestMember.name) {
          bestMember.name = `${bestMember.firstName} ${bestMember.lastName || ''}`.trim();
        }
        if (isPendingMemberRecord(bestMember)) {
          return { exists: false, isPending: true, registrationRequest: bestMember };
        }
        if (isRejectedMemberRecord(bestMember)) {
          return { exists: false, isRejected: true, registrationRequest: bestMember };
        }
        if (isApprovedMemberRecord(bestMember)) {
          const result = { exists: true, member: bestMember as AppMember };
          this.contactExistsCache.set(cacheKey, { ts: Date.now(), result });
          return result;
        }
      }

      // Check registration_requests in target church
      try {
        const reqDoc = await firestore()
          .collection('Rhema Church')
          .doc(targetChurchId)
          .collection('registration_requests')
          .doc(last10)
          .get({ source: 'server' })
          .catch(() => null);

        if (reqDoc && reqDoc.exists()) {
          const reqData = reqDoc.data() as RegistrationRequest;
          if (reqData?.status === 'pending') {
            return { exists: false, isPending: true, registrationRequest: reqData };
          } else if (reqData?.status === 'rejected') {
            return { exists: false, isRejected: true, registrationRequest: reqData };
          }
        }
      } catch (reqErr) {
        console.warn('Error checking registration_requests in checkContactExists:', reqErr);
      }

      return { exists: false };
    } catch (error: any) {
      console.warn("Firestore search error:", error);
      return { exists: false, error: error?.message || 'Database error' };
    }
  }

  async adminAddMember(churchId: string, details: any) {
    try {
      const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      if (details.phone) {
        const isDuplicate = await this.checkMemberExistsInChurch(targetChurchId, details.phone);
        if (isDuplicate) {
          throw new Error('DUPLICATE_MEMBER');
        }
      }

      const last10 = details.phone ? normalizePhone10(details.phone) : '';
      const canonicalPhone = details.phone ? formatPhoneE164(details.phone) : '';
      const docRef = await firestore().collection('Rhema Church').doc(targetChurchId).collection('members').add({
        ...details,
        ...(canonicalPhone ? { phone: canonicalPhone, normalizedPhone10: last10 } : {}),
        status: 'Active',
        joinDate: new Date().toISOString(),
        onboardingComplete: false,
      });
      if (last10) {
        await this.upsertPhoneIndex(targetChurchId, canonicalPhone, docRef.id, {
          userType: details.userType || 'member',
        });
      }
      this._allMembersCache.clear();
      this._celebrationsCache.clear();
      return { success: true, id: docRef.id };
    } catch (error: any) {
      console.error("Error adding member manually:", error);
      return { success: false, error: error.message };
    }
  }

  async adminUpdateMember(churchId: string, memberId: string, details: any) {
    try {
      const targetChurchId = churchId || await this.getChurchId();
      if (!targetChurchId) {
        throw new Error('Church ID is missing');
      }
      if (details.phone) {
        const isDuplicate = await this.checkMemberExistsInChurch(targetChurchId, details.phone, memberId);
        if (isDuplicate) {
          throw new Error('DUPLICATE_MEMBER');
        }
      }
      const safeDetails = { ...details };
      if (typeof safeDetails.name === 'string' && !safeDetails.name.trim()) {
        delete safeDetails.name;
      }
      if (typeof safeDetails.displayName === 'string' && !safeDetails.displayName.trim()) {
        delete safeDetails.displayName;
      }
      if (safeDetails.phone) {
        const last10 = normalizePhone10(safeDetails.phone);
        if (last10) {
          safeDetails.normalizedPhone10 = last10;
        }
      }
      await firestore().collection('Rhema Church').doc(targetChurchId).collection('members').doc(memberId).set(safeDetails, { merge: true });
      if (safeDetails.phone) {
        await this.upsertPhoneIndex(targetChurchId, safeDetails.phone, memberId, {
          ...(safeDetails.userType ? { userType: safeDetails.userType } : {}),
        });
      }
      this._allMembersCache.clear();
      this._celebrationsCache.clear();
      return { success: true };
    } catch (error: any) {
      console.error("Error updating member:", error);
      return { success: false, error: error.message };
    }
  }

  async adminRemoveMember(churchId: string, memberId: string) {
    return this.deleteMemberPermanent(churchId, memberId);
  }

  async deleteMemberPermanent(churchId: string, memberId: string) {
    try {
      const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      if (!targetChurchId || !memberId) {
        return { success: false, error: 'Missing churchId or memberId', removedIds: [] as string[] };
      }

      const churchRef = firestore().collection(RHEMA_ROOT_COLLECTION).doc(targetChurchId);
      const membersRef = churchRef.collection('members');

      const memberDocSnap = await membersRef.doc(memberId).get().catch(() => null);
      const memberData: any = memberDocSnap ? memberDocSnap.data() : null;
      const rawPhone =
        memberData?.phone ||
        memberData?.phoneNumber ||
        memberData?.mobile ||
        memberData?.MobilePhone ||
        memberData?.contactNumber ||
        '';
      const last10 =
        normalizePhone10(rawPhone) ||
        (memberId.startsWith('guest_') ? normalizePhone10(memberId.replace(/^guest_/, '')) : '');
      const linkedUid = memberData?.uid ? String(memberData.uid) : '';

      const memberIdsToDelete = new Set<string>([memberId]);

      if (last10) {
        memberIdsToDelete.add(`guest_${last10}`);
        // Check any duplicate member docs with the same canonical phone in this church
        try {
          const variants = getPhoneVariants(rawPhone || last10);
          const phoneFields = ['phone', 'phoneNumber', 'mobile', 'MobilePhone', 'contactNumber'];
          const querySnaps = await Promise.allSettled(
            variants.length > 0
              ? phoneFields.map((field) => membersRef.where(field, 'in', variants).get())
              : []
          );
          for (const res of querySnaps) {
            if (res.status === 'fulfilled') {
              res.value.docs.forEach((d: any) => memberIdsToDelete.add(d.id));
            }
          }
          const byNormalized = await membersRef
            .where('normalizedPhone10', '==', last10)
            .get()
            .catch(() => null);
          byNormalized?.docs.forEach((d: any) => memberIdsToDelete.add(d.id));
        } catch {
          // Best-effort duplicate scan
        }
      }

      if (linkedUid && linkedUid !== memberId) {
        try {
          const uidDoc = await membersRef.doc(linkedUid).get();
          const uidExists = typeof uidDoc.exists === 'function' ? (uidDoc as any).exists() : uidDoc.exists;
          if (uidExists) {
            const uidPhone = normalizePhone10(uidDoc.data()?.phone || uidDoc.data()?.phoneNumber || '');
            if (!last10 || !uidPhone || uidPhone === last10) {
              memberIdsToDelete.add(linkedUid);
            }
          }
        } catch {
          // Ignore uid lookup errors
        }
      }

      const deleteOps: Promise<any>[] = [];

      // Delete each member doc and clear common subcollections so no orphan ghost docs remain in Firebase Console
      for (const mId of memberIdsToDelete) {
        const mRef = membersRef.doc(mId);
        deleteOps.push(
          (async () => {
            for (const subCol of ['notifications', 'subscriptions', 'bible', 'sermon_subscriptions']) {
              try {
                const subSnap = await mRef.collection(subCol).limit(50).get();
                if (!subSnap.empty) {
                  await Promise.allSettled(subSnap.docs.map((sd) => sd.ref.delete().catch(() => {})));
                }
              } catch {
                // Ignore missing/restricted subcollections
              }
            }
            await mRef.delete();
          })()
        );
      }

      // Clean up normalized phone uniqueness index & guest invite doc(s)
      if (last10) {
        deleteOps.push(
          churchRef.collection('memberPhoneIndex').doc(last10).delete().catch(() => {})
        );
        deleteOps.push(
          churchRef.collection('guestInvites').doc(last10).delete().catch(() => {})
        );
      }

      try {
        const inviteByMemberSnap = await churchRef
          .collection('guestInvites')
          .where('memberDocId', '==', memberId)
          .get();
        inviteByMemberSnap.docs.forEach((doc) => {
          deleteOps.push(doc.ref.delete().catch(() => {}));
        });
      } catch {
        // Ignore query error
      }

      // If this was a guest-only record, also clean up any church attendance records referencing them
      if (isGuestMemberDoc(memberData) || memberId.startsWith('guest_')) {
        try {
          const attSnap = await churchRef
            .collection('attendanceRecords')
            .where('memberId', '==', memberId)
            .get();
          attSnap.docs.forEach((doc) => {
            deleteOps.push(doc.ref.delete().catch(() => {}));
          });
        } catch {
          // Ignore attendance cleanup error
        }
      }

      const results = await Promise.allSettled(deleteOps);
      // Verify primary member doc deletion succeeded (first operation corresponds to target memberId or its batch)
      const primaryExistsSnap = await membersRef.doc(memberId).get().catch(() => null);
      const stillExists =
        primaryExistsSnap &&
        (typeof (primaryExistsSnap as any).exists === 'function'
          ? (primaryExistsSnap as any).exists()
          : Boolean(primaryExistsSnap.exists));

      if (stillExists) {
        const firstRejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
        throw firstRejected?.reason || new Error('Failed to delete member document in Firestore.');
      }

      this._allMembersCache.clear();
      this._celebrationsCache.clear();
      return { success: true, removedIds: Array.from(memberIdsToDelete) };
    } catch (error: any) {
      console.error("Error permanently deleting member:", error);
      return { success: false, error: error.message, removedIds: [] as string[] };
    }
  }

  async updateMemberProfile(churchId: string, memberId: string, details: any) {
    try {
      if (details.phone) {
        const isDuplicate = await this.checkMemberExistsInChurch(churchId, details.phone, memberId);
        if (isDuplicate) {
          throw new Error('DUPLICATE_MEMBER');
        }
      }
      const safeDetails = { ...details };
      if (typeof safeDetails.name === 'string' && !safeDetails.name.trim()) {
        delete safeDetails.name;
      }
      if (typeof safeDetails.displayName === 'string' && !safeDetails.displayName.trim()) {
        delete safeDetails.displayName;
      }
      await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(memberId).set(safeDetails, { merge: true });
      this._allMembersCache.clear();
      this._celebrationsCache.clear();
      return true;
    } catch (error) {
      console.error('Error updating member profile', error);
      throw error;
    }
  }

  async updateMemberRole(memberId: string, userType: string): Promise<boolean> {
    try {
      const col = await this.getCollection('members');
      const memberDoc = await col.doc(memberId).get();
      
      // Update the primary targeted document first
      await col.doc(memberId).update({ userType });
      
      // Critical Fix: If the admin is updating a "phone" document but the user is logged in
      // and listening to their "uid" document, we MUST update the uid document too so their app updates instantly!
      const memberData = memberDoc.data();
      if (memberData) {
        const phone = memberData.phone;
        if (phone) {
          try {
            const rawDigits = phone.replace(/\D/g, '');
            const last10 = rawDigits.slice(-10);
            const formats = [last10, `+91${last10}`, `91${last10}`, phone, `+91 ${last10}`, parseInt(last10, 10)];
            const possibleFormats = formats.filter(v => v !== undefined && v !== null && !Number.isNaN(v));
            
            const queries = possibleFormats.map(format => 
              firestore().collectionGroup('members').where('phone', '==', format).get()
            );
            const results = await Promise.all(queries);
            
            // Collect all unique document references that belong to this phone number
            const docsToUpdate = new Map<string, any>();
            results.forEach(snap => {
              snap.docs.forEach(doc => {
                if (doc.id !== memberId) {
                  docsToUpdate.set(doc.ref.path, doc.ref);
                }
              });
            });
            
            // Update all duplicate documents found (e.g. the active uid document)
            if (docsToUpdate.size > 0) {
              const batch = firestore().batch();
              docsToUpdate.forEach(ref => {
                batch.update(ref, { userType });
              });
              await batch.commit();
              console.log(`[Admin] Successfully synced role '${userType}' across ${docsToUpdate.size} duplicate documents!`);
            }
          } catch (syncError) {
            console.warn('[Admin] Failed to sync role to duplicate documents, but main doc was updated', syncError);
          }
        }
      }
      
      this._allMembersCache.clear();
      this._celebrationsCache.clear();
      return true;
    } catch (error) {
      console.error('Error updating member role', error);
      return false;
    }
  }

  async updateLastAppOpened(uid: string) {
    try {
      const churchId = await this.getChurchId() || RHEMA_CHURCH_ID;
      await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(uid).update({
        lastAppOpened: FieldValue.serverTimestamp(),
        lastLogin: FieldValue.serverTimestamp()
      });
    } catch (error) {
      console.warn('Error updating lastLogin globally', error);
    }
  }

  async syncMember(churchId: string, contactId: string, uid: string) {
    try {
      if (!contactId || !uid) return;
      const targetChurch = churchId || await this.getChurchId() || RHEMA_CHURCH_ID;
      const membersRef = firestore().collection(RHEMA_ROOT_COLLECTION).doc(targetChurch).collection('members');

      if (contactId === uid) {
        const selfDoc = await membersRef.doc(uid).get();
        const selfExists = typeof selfDoc.exists === 'function' ? selfDoc.exists() : selfDoc.exists;
        if (selfExists) {
          const selfData = selfDoc.data() || {};
          const phone = selfData.phone || selfData.phoneNumber || selfData.mobile;
          if (isGuestMemberDoc(selfData)) {
            await membersRef.doc(uid).set(
              {
                inviteStatus: 'joined',
                joinedAt: selfData.joinedAt || FieldValue.serverTimestamp(),
              },
              { merge: true }
            ).catch(() => {});
            if (phone) {
              await this.markGuestInviteJoined(targetChurch, phone, uid);
            }
          } else if (phone) {
            await this.upsertPhoneIndex(targetChurch, phone, uid, { userType: selfData.userType || 'member' });
          }
        }
        return;
      }

      const [oldDoc, existingUidDoc] = await Promise.all([
        membersRef.doc(contactId).get(),
        membersRef.doc(uid).get(),
      ]);

      const docExists = typeof oldDoc.exists === 'function' ? oldDoc.exists() : oldDoc.exists;
      const uidDocExists = typeof existingUidDoc.exists === 'function' ? existingUidDoc.exists() : existingUidDoc.exists;
      const uidData = uidDocExists ? (existingUidDoc.data() || {}) : {};

      if (docExists) {
        const oldData = oldDoc.data() || {};
        const oldIsGuest = isGuestMemberDoc(oldData);
        const uidIsFullMember = uidDocExists && !isGuestMemberDoc(uidData);

        const effectiveName = stripGuestSuffix(
          (uidIsFullMember && (uidData.name || uidData.displayName)) ||
            oldData.name ||
            oldData.displayName ||
            uidData.name ||
            uidData.displayName ||
            ''
        );
        const nameParts = effectiveName.trim().split(/\s+/);
        const firstName = oldData.firstName || uidData.firstName || nameParts[0] || '';
        const lastName = oldData.lastName || uidData.lastName || nameParts.slice(1).join(' ') || '';

        const mergedUserType = uidIsFullMember
          ? (uidData.userType || 'member')
          : (oldData.userType || uidData.userType || 'member');
        const mergedIsGuest = uidIsFullMember ? false : oldIsGuest;

        const mergedPhone = uidData.phone || oldData.phone || '';
        const last10 = normalizePhone10(mergedPhone);

        // Move data to document keyed by UID without downgrading existing full member/admin roles
        await membersRef.doc(uid).set({
          ...oldData,
          ...uidData,
          name: effectiveName || `${firstName} ${lastName}`.trim(),
          displayName: effectiveName || `${firstName} ${lastName}`.trim(),
          firstName,
          lastName,
          userType: mergedUserType,
          isGuest: mergedIsGuest,
          ...(last10 ? { normalizedPhone10: last10 } : {}),
          ...(oldIsGuest ? { inviteStatus: 'joined', joinedAt: oldData.joinedAt || FieldValue.serverTimestamp() } : {}),
          uid,
          id: uid,
          churchId: targetChurch,
          primaryChurchId: targetChurch,
          onboardingComplete: true,
          status: (uidData.status && uidData.status !== 'Left') ? uidData.status : (oldData.status === 'Left' ? 'Active' : (oldData.status || 'Active')),
        }, { merge: true });

        if (mergedPhone) {
          await this.upsertPhoneIndex(targetChurch, mergedPhone, uid, {
            userType: mergedUserType,
            ...(last10 ? { inviteId: last10 } : {}),
          });
          if (oldIsGuest) {
            await this.markGuestInviteJoined(targetChurch, mergedPhone, uid);
          }
        }

        // Delete the old document with the temporary / deterministic guest ID
        await membersRef.doc(contactId).delete().catch((delErr) => {
          console.warn('Could not delete old contact doc (non-critical):', delErr);
        });
      } else {
        await membersRef.doc(contactId).update({ uid }).catch(() => {});
      }
    } catch (e) {
      console.warn('Error syncing member', e);
    }
  }

  async syncMemberByPhone(churchId: string, phone: string, uid: string): Promise<AppMember | null> {
    try {
      const last10 = normalizePhone10(phone);
      if (!last10) return null;

      const targetChurch = churchId || await this.getChurchId() || RHEMA_CHURCH_ID;
      const membersRef = firestore().collection(RHEMA_ROOT_COLLECTION).doc(targetChurch).collection('members');

      const currentDoc = await membersRef.doc(uid).get();
      const currentExists = typeof currentDoc.exists === 'function' ? currentDoc.exists() : currentDoc.exists;
      const currentData = currentExists ? (currentDoc.data() || {}) : {};

      const possibleFormats = Array.from(
        new Set([last10, `+91${last10}`, `91${last10}`, `0${last10}`, phone.trim(), `+91 ${last10}`].filter(Boolean))
      ).slice(0, 10);
      const phoneFields = ['phone', 'phoneNumber', 'mobile', 'MobilePhone', 'contactNumber'];
      const settledDocs = await Promise.allSettled(
        phoneFields.map((field) => membersRef.where(field, 'in', possibleFormats).get())
      );

      let adminContactDoc: any = null;
      const candidateDocs: any[] = [];
      settledDocs.forEach((res) => {
        if (res.status === 'fulfilled') {
          res.value.docs.forEach((d) => candidateDocs.push(d));
        }
      });

      for (const d of candidateDocs) {
        if (d.id === uid) continue;
        const data = d.data();
        const candidates = [data.phone, data.phoneNumber, data.mobile, data.MobilePhone, data.contactNumber];
        const matches = candidates.some((c) => normalizePhone10(String(c || '')) === last10);
        if (matches) {
          const candIsNonGuest = !isGuestMemberDoc(data);
          const curIsGuest = adminContactDoc ? isGuestMemberDoc(adminContactDoc) : true;
          if (!adminContactDoc || (candIsNonGuest && curIsGuest) || ((data.name || data.firstName) && !(adminContactDoc.name || adminContactDoc.firstName))) {
            adminContactDoc = { id: d.id, ...data };
          }
        }
      }

      if (adminContactDoc) {
        console.log(`🔗 [syncMemberByPhone] Merging admin contact ${adminContactDoc.id} (${adminContactDoc.name}) into UID ${uid}`);
        const curIsFullMember = currentExists && !isGuestMemberDoc(currentData);
        const contactIsGuest = isGuestMemberDoc(adminContactDoc);

        const effectiveName = stripGuestSuffix(
          (curIsFullMember && (currentData.name || currentData.displayName)) ||
            adminContactDoc.name ||
            adminContactDoc.displayName ||
            currentData.name ||
            currentData.displayName ||
            ''
        );
        const nameParts = effectiveName.trim().split(/\s+/);
        const firstName = adminContactDoc.firstName || currentData.firstName || nameParts[0] || '';
        const lastName = adminContactDoc.lastName || currentData.lastName || nameParts.slice(1).join(' ') || '';

        const mergedUserType = curIsFullMember
          ? (currentData.userType || 'member')
          : (adminContactDoc.userType || currentData.userType || 'member');
        const mergedIsGuest = curIsFullMember ? false : (contactIsGuest && isGuestMemberDoc({ userType: mergedUserType, isGuest: adminContactDoc.isGuest }));

        const mergedPayload: any = {
          ...adminContactDoc,
          ...currentData,
          name: effectiveName || `${firstName} ${lastName}`.trim(),
          displayName: effectiveName || `${firstName} ${lastName}`.trim(),
          firstName,
          lastName,
          phone: currentData.phone || adminContactDoc.phone || `+91${last10}`,
          normalizedPhone10: last10,
          userType: mergedUserType,
          isGuest: mergedIsGuest,
          ...(contactIsGuest ? { inviteStatus: 'joined', joinedAt: adminContactDoc.joinedAt || FieldValue.serverTimestamp() } : {}),
          uid,
          id: uid,
          churchId: targetChurch,
          primaryChurchId: targetChurch,
          status: (currentData.status && currentData.status !== 'Left') ? currentData.status : (adminContactDoc.status === 'Left' ? 'Active' : (adminContactDoc.status || 'Active')),
          onboardingComplete: true,
        };
        delete mergedPayload.unlinkedContactId;

        await membersRef.doc(uid).set(mergedPayload, { merge: true });
        await this.upsertPhoneIndex(targetChurch, mergedPayload.phone, uid, {
          userType: mergedUserType,
          inviteId: last10,
        });
        if (contactIsGuest) {
          await this.markGuestInviteJoined(targetChurch, mergedPayload.phone, uid);
        }

        // Remove old auto-ID / deterministic guest doc to eliminate duplicates
        await membersRef.doc(adminContactDoc.id).delete().catch((delErr) => {
          console.warn('Could not delete old contact doc:', delErr);
        });

        return mergedPayload as AppMember;
      }

      if (currentExists) {
        await this.upsertPhoneIndex(targetChurch, currentData.phone || `+91${last10}`, uid, {
          userType: currentData.userType || 'member',
        });
        if (isGuestMemberDoc(currentData)) {
          await this.markGuestInviteJoined(targetChurch, currentData.phone || last10, uid);
        }
      }

      return null;
    } catch (err) {
      console.warn('Error in syncMemberByPhone:', err);
      return null;
    }
  }

  async getRelatedContacts(churchId: string, accountId: string, limitCount = 50): Promise<any[]> {
    try {
      const snapshot = await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('members')
        .where('accountId', '==', accountId)
        .limit(limitCount)
        .get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      return [];
    }
  }

  async addFamilyMember(churchId: string, accountId: string, newMember: any) {
    try {
      if (newMember.phone) {
        const isDuplicate = await this.checkMemberExistsInChurch(churchId, newMember.phone);
        if (isDuplicate) {
          throw new Error('DUPLICATE_MEMBER');
        }
      }
      await firestore().collection('Rhema Church').doc(churchId).collection('members').add({ ...newMember, accountId });
      return true;
    } catch (e) {
      throw e;
    }
  }

  async createMember(churchId: string, data: any, customId?: string) {
    try {
      const targetChurchId = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      if (data.phone) {
        const isDuplicate = await this.checkMemberExistsInChurch(targetChurchId, data.phone, customId);
        if (isDuplicate) {
          throw new Error('DUPLICATE_MEMBER');
        }
      }

      const last10 = data.phone ? normalizePhone10(data.phone) : '';
      const canonicalPhone = data.phone ? formatPhoneE164(data.phone) : data.phone;
      const memberData = {
        ...data,
        ...(canonicalPhone ? { phone: canonicalPhone, normalizedPhone10: last10 } : {}),
        status: data.status || 'Active',
      };
      if (customId) {
        await firestore().collection('Rhema Church').doc(targetChurchId).collection('members').doc(customId).set(memberData);
        if (last10) {
          await this.upsertPhoneIndex(targetChurchId, canonicalPhone, customId, {
            userType: memberData.userType || 'member',
          });
        }
        return { success: true, id: customId };
      } else {
        const docRef = await firestore().collection('Rhema Church').doc(targetChurchId).collection('members').add(memberData);
        if (last10) {
          await this.upsertPhoneIndex(targetChurchId, canonicalPhone, docRef.id, {
            userType: memberData.userType || 'member',
          });
        }
        return { success: true, id: docRef.id };
      }
    } catch (e) {
      throw e;
    }
  }
  private deduplicateMemberDocs(rawMembers: any[], colRef?: any): any[] {
    const normalizeNameKey = (val: string) =>
      stripGuestSuffix(val || '')
        .toLowerCase()
        .replace(/^(bro\.?|brother|sis\.?|sister|pastor|rev\.?)\s+/i, '')
        .replace(/[^a-z0-9]/g, '');

    const getRoleRank = (userType: any, isGuestFlag?: boolean) => {
      const r = String(userType || '').toLowerCase();
      if (r.includes('super')) return 4;
      if (r.includes('admin') || r.includes('pastor')) return 3;
      if (isGuestFlag || r === 'guest') return 1;
      return 2;
    };

    const isPreferredPrimaryDoc = (candidate: any, existing: any, last10: string) => {
      const candId = String(candidate.id || '');
      const existId = String(existing.id || '');
      const candIsTempId = candId === last10 || candId.startsWith('guest_');
      const existIsTempId = existId === last10 || existId.startsWith('guest_');
      if (!candIsTempId && existIsTempId) return true;
      if (candIsTempId && !existIsTempId) return false;
      const candRank = getRoleRank(candidate.userType, isGuestMemberDoc(candidate));
      const existRank = getRoleRank(existing.userType, isGuestMemberDoc(existing));
      if (candRank !== existRank) return candRank > existRank;
      if (candidate._hasRealName && !existing._hasRealName) return true;
      if (!candidate._hasRealName && existing._hasRealName) return false;
      if (candidate.uid && candidate.id === candidate.uid && existing.id !== existing.uid) return true;
      return false;
    };

    const mergeRecords = (primary: any, secondary: any) => {
      const pRank = getRoleRank(primary.userType, isGuestMemberDoc(primary));
      const sRank = getRoleRank(secondary.userType, isGuestMemberDoc(secondary));
      const bestUserType = sRank > pRank ? secondary.userType : primary.userType;
      const pHasRealName = Boolean(primary._hasRealName);
      const sHasRealName = Boolean(secondary._hasRealName);

      const bestName =
        (pHasRealName ? primary.name : '') ||
        (sHasRealName ? secondary.name : '') ||
        primary.name ||
        secondary.name;
      const cleanName = stripGuestSuffix(bestName) || bestName;

      return {
        ...secondary,
        ...primary,
        id: primary.id,
        uid: primary.uid || secondary.uid || primary.id,
        name: cleanName,
        displayName: cleanName,
        firstName: primary.firstName || secondary.firstName || '',
        lastName: primary.lastName || secondary.lastName || '',
        phone: primary.phone || secondary.phone || '',
        email: primary.email || secondary.email || '',
        city: primary.city || secondary.city || primary.village || secondary.village || '',
        village: primary.village || secondary.village || primary.city || secondary.city || '',
        dob: primary.dob || secondary.dob || '',
        baptismDate: primary.baptismDate || secondary.baptismDate || '',
        anniversaryDate: primary.anniversaryDate || secondary.anniversaryDate || '',
        primarySkill: primary.primarySkill || secondary.primarySkill || '',
        secondarySkill: primary.secondarySkill || secondary.secondarySkill || '',
        profilePhoto:
          primary.profilePhoto ||
          secondary.profilePhoto ||
          primary.photoURL ||
          secondary.photoURL ||
          '',
        userType: bestUserType || 'Member',
        isGuest: Math.max(pRank, sRank) === 1,
        lastAppOpened: primary.lastAppOpened || secondary.lastAppOpened || null,
        _hasRealName: pHasRealName || sHasRealName,
      };
    };

    const byKey = new Map<string, any>();
    const keyByPhone = new Map<string, string>();
    const keyByUid = new Map<string, string>();
    const keyByName = new Map<string, string>();
    const duplicateIdsToCleanup = new Set<string>();

    for (const item of rawMembers) {
      const rawPhone =
        item.phone ||
        item.phoneNumber ||
        item.mobile ||
        item.MobilePhone ||
        item.contactNumber ||
        item.normalizedPhone10 ||
        '';
      const last10 =
        normalizePhone10(String(rawPhone)) ||
        (/^\d{10}$/.test(String(item.id || '')) ? String(item.id) : '') ||
        (String(item.id || '').startsWith('guest_')
          ? normalizePhone10(String(item.id).replace(/^guest_/, ''))
          : '');

      // Skip empty nameless/phoneless stub documents (e.g. bare FCM token docs)
      if (!item._hasRealName && !last10) {
        continue;
      }

      const nameKey = item._hasRealName ? normalizeNameKey(item.name || '') : '';
      const uidKey = String(item.uid || '').trim();
      // Only treat as a separate household dependent if linked to a DIFFERENT member's accountId
      // and NOT sharing the exact same person name.
      const isHouseholdDependent = Boolean(
        item.accountId &&
        item.accountId !== item.id &&
        item.relation &&
        !['self', 'head', 'guest', 'member'].includes(String(item.relation).trim().toLowerCase())
      );

      let matchedKey: string | undefined;
      if (isHouseholdDependent) {
        matchedKey = nameKey ? keyByName.get(nameKey) : undefined;
      } else {
        if (last10 && keyByPhone.has(last10)) {
          matchedKey = keyByPhone.get(last10);
        } else if (uidKey && keyByUid.has(uidKey)) {
          matchedKey = keyByUid.get(uidKey);
        } else if (nameKey && keyByName.has(nameKey)) {
          matchedKey = keyByName.get(nameKey);
        }
      }

      const dedupKey =
        matchedKey ||
        (isHouseholdDependent
          ? `dep:${item.accountId}:${nameKey || item.id}`
          : last10
            ? `phone:${last10}`
            : uidKey
              ? `uid:${uidKey}`
              : nameKey
                ? `name:${nameKey}`
                : `id:${item.id}`);

      const existing = byKey.get(dedupKey);
      if (!existing) {
        byKey.set(dedupKey, item);
      } else {
        const useCandidateAsPrimary = isPreferredPrimaryDoc(item, existing, last10);
        const primary = useCandidateAsPrimary ? item : existing;
        const secondary = useCandidateAsPrimary ? existing : item;
        const merged = mergeRecords(primary, secondary);
        byKey.set(dedupKey, merged);

        // If the duplicate record is a redundant phone-ID or guest-ID stub for the same phone,
        // schedule background cleanup so the database stays duplicate-free.
        const secId = String(secondary.id || '');
        if (secId && secId !== String(primary.id) && (secId === last10 || secId.startsWith('guest_'))) {
          duplicateIdsToCleanup.add(secId);
        }
      }

      if (!isHouseholdDependent && last10) keyByPhone.set(last10, dedupKey);
      if (uidKey) keyByUid.set(uidKey, dedupKey);
      if (nameKey) keyByName.set(nameKey, dedupKey);
    }

    if (colRef && duplicateIdsToCleanup.size > 0) {
      for (const dupId of duplicateIdsToCleanup) {
        colRef.doc(dupId).delete().catch(() => {});
      }
    }

    return Array.from(byKey.values()).map(({ _hasRealName, ...rest }) => rest);
  }

  private mapMemberSnapshotDocs(snapshot: any): any[] {
    if (!snapshot || !Array.isArray(snapshot.docs)) return [];
    return snapshot.docs
      .filter((doc: any) => doc.data().status !== 'Left')
      .map((doc: any) => {
        const data = doc.data();
        const rawName =
          (data.name && data.name.trim()) ||
          (data.displayName && data.displayName.trim()) ||
          (data.fullName && data.fullName.trim()) ||
          (`${data.firstName || ''} ${data.lastName || ''}`.trim());
        const fullName = rawName || (data.phone ? `Member (${data.phone})` : 'Unknown');
        return {
          ...data,
          name: fullName,
          displayName: fullName,
          email: data.email || '',
          id: doc.id,
          _hasRealName: Boolean(rawName),
        };
      });
  }

  getCachedMembersSync(churchId?: string): any[] | null {
    const targetKey = churchId || this.churchId || RHEMA_CHURCH_ID;
    const cached = this._allMembersCache.get(targetKey);
    if (cached && cached.list.length > 0 && Date.now() - cached.ts < 10 * 60_000) {
      return cached.list;
    }
    return null;
  }

  async getAllMembersLocalCache(): Promise<any[]> {
    try {
      const churchKey = (await this.getChurchId()) || RHEMA_CHURCH_ID;
      const syncCached = this.getCachedMembersSync(churchKey);
      if (syncCached) return syncCached;

      const col = await this.getCollection('members');
      const snapshot = await col.get({ source: 'cache' } as any);
      const mapped = this.mapMemberSnapshotDocs(snapshot);
      if (mapped.length === 0) return [];
      const deduped = this.deduplicateMemberDocs(mapped);
      if (deduped.length > 0 && !this._allMembersCache.has(churchKey)) {
        this._allMembersCache.set(churchKey, { ts: Date.now(), list: deduped });
      }
      return deduped;
    } catch {
      return [];
    }
  }

  async getAllMembers(forceRefresh = false): Promise<any[]> {
    try {
      const churchKey = (await this.getChurchId()) || RHEMA_CHURCH_ID;
      if (!forceRefresh) {
        const cached = this._allMembersCache.get(churchKey);
        if (cached && Date.now() - cached.ts < 2 * 60_000) {
          return cached.list;
        }
        const inFlight = this._allMembersInFlight.get(churchKey);
        if (inFlight) {
          return inFlight;
        }
      }

      const fetchPromise = (async () => {
        try {
          const col = await this.getCollection('members');
          const snapshot = await col.get();
          const mapped = this.mapMemberSnapshotDocs(snapshot);
          const deduped = this.deduplicateMemberDocs(mapped, col);
          this._allMembersCache.set(churchKey, { ts: Date.now(), list: deduped });
          return deduped;
        } finally {
          this._allMembersInFlight.delete(churchKey);
        }
      })();

      this._allMembersInFlight.set(churchKey, fetchPromise);
      return await fetchPromise;
    } catch (error) {
      console.error('Error fetching all members:', error);
      return [];
    }
  }

  async getAdminMembers(): Promise<any[]> {
    try {
      const col = await this.getCollection('members');
      const snapshot = await col.where('userType', 'in', ['Admin', 'admin', 'Super Admin', 'super_admin']).get();
      const mapped = snapshot.docs.map((doc: any) => {
        const data = doc.data();
        const rawName =
          (data.name && data.name.trim()) ||
          (data.displayName && data.displayName.trim()) ||
          (data.fullName && data.fullName.trim()) ||
          (`${data.firstName || ''} ${data.lastName || ''}`.trim());
        const fullName = rawName || (data.phone ? `Member (${data.phone})` : 'Unknown');
        return {
          ...data,
          id: doc.id,
          name: fullName,
          displayName: fullName,
          email: data.email || '',
          _hasRealName: Boolean(rawName),
        };
      });
      return this.deduplicateMemberDocs(mapped);
    } catch (error) {
      console.error('Error fetching admin members:', error);
      return [];
    }
  }

  /** Fetches verified Super Admins only (from platform_admins and super-admin member records), never kids/dependents. */
  async getSuperAdminMembers(): Promise<any[]> {
    try {
      const col = await this.getCollection('members');
      const [platformSnap, membersSnap] = await Promise.all([
        firestore().collection('platform_admins').get().catch(() => null),
        col.get(),
      ]);

      const platformMap = new Map<string, any>();
      if (platformSnap && !platformSnap.empty) {
        platformSnap.docs.forEach((doc: any) => {
          const data = doc.data() || {};
          const roleStr = String(data.role || '').toLowerCase();
          if (data.superadmin === true || roleStr.includes('super')) {
            platformMap.set(doc.id, { id: doc.id, ...data });
          }
        });
      }

      const isDependentOrNonAccountDoc = (data: any, docId: string): boolean => {
        const rel = String(data?.relation || '').trim().toLowerCase();
        return Boolean(
          data?.isKidMember === true ||
          data?.childId ||
          (data?.parentMemberId && data.parentMemberId !== docId) ||
          (rel && !['self', 'head'].includes(rel)) ||
          isGuestMemberDoc(data)
        );
      };

      const mapped: any[] = [];
      const matchedIds = new Set<string>();
      membersSnap.docs.forEach((doc: any) => {
        const data = doc.data() || {};
        if (data.status === 'Left') return;
        if (isDependentOrNonAccountDoc(data, doc.id)) return;

        // Match strictly by own auth/doc UID or explicit Super Admin flags on this document —
        // NEVER by family accountId or shared phone number (which would pull in kids/dependents).
        const uidOnly = String(data.uid || '').trim();
        const platformMatch =
          platformMap.get(doc.id) ||
          (uidOnly ? platformMap.get(uidOnly) : undefined);
        const isSuper = isSuperAdminMember(data, false) || Boolean(platformMatch);
        if (!isSuper) return;

        const canonicalId = platformMatch?.id || uidOnly || doc.id;
        matchedIds.add(doc.id);
        matchedIds.add(canonicalId);
        if (uidOnly) matchedIds.add(uidOnly);

        const rawName =
          (data.name && data.name.trim()) ||
          (data.displayName && data.displayName.trim()) ||
          (data.fullName && data.fullName.trim()) ||
          (`${data.firstName || ''} ${data.lastName || ''}`.trim()) ||
          (platformMatch?.name && String(platformMatch.name).trim()) ||
          '';
        const fullName = rawName || (data.phone ? `Super Admin (${data.phone})` : 'Super Admin');
        mapped.push({
          ...data,
          id: canonicalId,
          uid: canonicalId,
          name: fullName,
          displayName: fullName,
          phone: data.phone || platformMatch?.phone || '',
          userType: isSuperAdminMember(data, false)
            ? (data.userType || data.role || 'Super Admin')
            : (platformMatch?.role || 'Super Admin'),
          role: data.role || platformMatch?.role || 'Super Admin',
          superadmin: true,
          isSuperAdmin: true,
          email: data.email || '',
          _hasRealName: Boolean(rawName),
        });
      });

      platformMap.forEach((pData, pId) => {
        if (matchedIds.has(pId)) return;
        const rawName = (pData.name && String(pData.name).trim()) || '';
        mapped.push({
          ...pData,
          id: pId,
          uid: pId,
          name: rawName || (pData.phone ? `Super Admin (${pData.phone})` : 'Super Admin'),
          displayName: rawName || 'Super Admin',
          userType: pData.role || 'Super Admin',
          role: pData.role || 'Super Admin',
          superadmin: true,
          isSuperAdmin: true,
          _hasRealName: Boolean(rawName),
        });
      });

      return this.deduplicateMemberDocs(mapped);
    } catch (error) {
      console.error('Error fetching super admin members:', error);
      return [];
    }
  }

  // --- 🎥 Videos, Sermons, Promises ---



  async getDailyVideos(limit: number = 10): Promise<FirestoreVideo[]> {
    try {
      const col = await this.getCollection('dailyVideos');
      const snapshot = await col.orderBy('publishedAt', 'desc').limit(limit).get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as FirestoreVideo[];
    } catch (error) {
      return [];
    }
  }

  /**
   * 🎙️ Auto-Publishes any sermons with status 'Scheduled' whose publish date & time has arrived.
   * 
   * When due:
   * 1. Updates sermon status to 'Published' and sets notificationSent: true in Firestore.
   * 2. Adds an entry to 'broadcasts' collection so all church members receive push notifications
   *    and see the update in the Announcements/Updates tab.
   * 3. Fires a local notification on device if expo-notifications is available.
   * 
   * Returns the count of sermons published.
   */
  private autoPublishLastRunByChurch = new Map<string, number>();

  async autoPublishDueScheduledSermons(force = false): Promise<number> {
    try {
      const churchId = (await this.getChurchId()) || RHEMA_CHURCH_ID;
      const lastRun = this.autoPublishLastRunByChurch.get(churchId) || 0;
      if (!force && Date.now() - lastRun < 10 * 60_000) {
        return 0;
      }
      this.autoPublishLastRunByChurch.set(churchId, Date.now());

      const col = await this.getCollection('sermons');
      const snap = await col.where('status', '==', 'Scheduled').get();
      if (!snap || snap.empty) return 0;
      let publishedCount = 0;
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      for (const doc of snap.docs) {
        const sermon = doc.data() as Sermon;
        // Check if sermon is due for publishing using our standard visibility helper
        const isDue = isSermonVisibleToMembers({ ...sermon, status: 'Scheduled' });
        if (!isDue) continue;

        try {
          // 1. Check if already claimed/sent
          const freshSnap = await doc.ref.get();
          if (freshSnap.data()?.notificationSent === true) {
            continue;
          }

          await doc.ref.update({
            status: 'Published',
            notificationSent: true,
            publishedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });

          const title = sermon.titleEn || sermon.title || 'New Sermon';
          const pastor = sermon.pastor || 'Pastor';
          const preachedDate = sermon.date ? formatDateDisplay(sermon.date) : formatDateDisplay(todayStr);

          // 2. Broadcast with deterministic doc ID (sermon_${doc.id}) so it can NEVER duplicate
          const bcastCol = await this.getCollection('broadcasts');
          const bcastRef = bcastCol.doc(`sermon_${doc.id}`);
          const bcastSnap = await bcastRef.get();
          if (!bcastSnap.exists) {
            await bcastRef.set({
              title: `🎧 New Sermon: ${title}`,
              content: `New sermon "${title}" preached on ${preachedDate} by ${pastor} is now available. Watch/listen now!`,
              date: todayStr,
              sermonDate: sermon.date || todayStr,
              type: 'sermon',
              targetChurchId: churchId,
              sermonId: doc.id,
              imageUrl: sermon.imageUrl || sermon.thumbnailUrl || '',
              screen: 'SermonVideo',
              createdAt: FieldValue.serverTimestamp(),
            });
          }

          publishedCount++;
          console.log(`[FirestoreService] ✅ Auto-published scheduled sermon: ${doc.id} ("${title}")`);
        } catch (updateErr) {
          console.warn(`[FirestoreService] Failed to auto-publish sermon ${doc.id}:`, updateErr);
        }
      }

      return publishedCount;
    } catch (err) {
      console.warn('[FirestoreService] autoPublishDueScheduledSermons error:', err);
      return 0;
    }
  }

  async getSermons(limit = 200): Promise<Sermon[]> {
    this.autoPublishDueScheduledSermons().catch(() => {});
    try {
      const col = await this.getCollection('sermons');
      let snapshot;
      try {
        snapshot = await col.orderBy('createdAt', 'desc').limit(limit).get();
        if (!snapshot || snapshot.empty) {
          snapshot = await col.limit(limit).get();
        }
      } catch (err) {
        snapshot = await col.limit(limit).get();
      }
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Sermon[];
      return list.sort((a: any, b: any) => {
        const dateA = a.date || '';
        const dateB = b.date || '';
        if (dateA && dateB && dateA !== dateB) {
          return dateB.localeCompare(dateA);
        }
        const getTime = (doc: any) => {
          const u = doc.updatedAt?.toMillis ? doc.updatedAt.toMillis() : (doc.updatedAt?.seconds ? doc.updatedAt.seconds * 1000 : 0);
          const c = doc.createdAt?.toMillis ? doc.createdAt.toMillis() : (doc.createdAt?.seconds ? doc.createdAt.seconds * 1000 : 0);
          return Math.max(u, c);
        };
        return getTime(b) - getTime(a);
      });
    } catch (error) {
      console.error('Error in getSermons:', error);
      return [];
    }
  }

  async getSermonById(id: string): Promise<Sermon | null> {
    if (!id) return null;
    const cleanId = String(id).replace(/^sermon_/, '').trim();
    if (!cleanId) return null;
    try {
      const col = await this.getCollection('sermons');
      const docSnap = await col.doc(cleanId).get();
      if (docSnap && docSnap.exists) {
        return { id: docSnap.id, ...docSnap.data() } as Sermon;
      }
      return null;
    } catch (err) {
      console.warn('[FirestoreService] getSermonById error:', err);
      return null;
    }
  }

  private getSermonUploadTimestamp(doc: any): number {
    if (!doc) return 0;
    if (doc.createdAt?.toMillis) return doc.createdAt.toMillis();
    if (doc.createdAt?.seconds) return doc.createdAt.seconds * 1000;
    if (typeof doc.createdAt === 'string') {
      const t = new Date(doc.createdAt).getTime();
      if (!isNaN(t)) return t;
    }
    if (doc.publishedAt) {
      const t = new Date(doc.publishedAt).getTime();
      if (!isNaN(t)) return t;
    }
    if (doc.date) {
      const t = new Date(doc.date).getTime();
      if (!isNaN(t)) return t;
    }
    if (doc.updatedAt?.toMillis) return doc.updatedAt.toMillis();
    if (doc.updatedAt?.seconds) return doc.updatedAt.seconds * 1000;
    return 0;
  }

  async getLatestSermons(limitCount: number = 2): Promise<Sermon[]> {
    this.autoPublishDueScheduledSermons().catch(() => {});
    try {
      const col = await this.getCollection('sermons');
      let snapshot;
      try {
        snapshot = await col.orderBy('createdAt', 'desc').limit(25).get();
        if (!snapshot || snapshot.empty) {
          snapshot = await col.limit(25).get();
        }
      } catch (err) {
        snapshot = await col.limit(25).get();
      }

      if (!snapshot || snapshot.empty) return [];

      const sermons = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sermon));
      const visible = sermons.filter(s => isSermonVisibleToMembers(s));

      if (visible.length === 0) return [];

      visible.sort((a: any, b: any) => {
        const timeA = this.getSermonUploadTimestamp(a);
        const timeB = this.getSermonUploadTimestamp(b);
        if (timeA && timeB && timeA !== timeB) {
          return timeB - timeA;
        }
        const dateA = a.date || '';
        const dateB = b.date || '';
        if (dateA && dateB && dateA !== dateB) {
          return dateB.localeCompare(dateA);
        }
        return timeB - timeA;
      });

      return visible.slice(0, limitCount);
    } catch (e) {
      console.error('Error fetching latest sermons:', e);
      return [];
    }
  }

  async getLatestSermon(): Promise<Sermon | null> {
    const list = await this.getLatestSermons(1);
    return list[0] || null;
  }

  async listenLatestSermons(callback: (sermons: Sermon[]) => void, limitCount: number = 2): Promise<() => void> {
    try {
      const col = await this.getCollection('sermons');
      return col.limit(25).onSnapshot(
        snapshot => {
          if (!snapshot || snapshot.empty) {
            callback([]);
            return;
          }

          const sermons = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sermon));
          const visible = sermons.filter(s => isSermonVisibleToMembers(s));

          if (visible.length === 0) {
            callback([]);
            return;
          }

          visible.sort((a: any, b: any) => {
            const timeA = this.getSermonUploadTimestamp(a);
            const timeB = this.getSermonUploadTimestamp(b);
            if (timeA && timeB && timeA !== timeB) {
              return timeB - timeA;
            }
            const dateA = a.date || '';
            const dateB = b.date || '';
            if (dateA && dateB && dateA !== dateB) {
              return dateB.localeCompare(dateA);
            }
            return timeB - timeA;
          });

          callback(visible.slice(0, limitCount));
        },
        err => {
          console.warn('[FirestoreService] listenLatestSermons error:', err);
        }
      );
    } catch (e) {
      console.warn('Failed to listen to latest sermons:', e);
      return () => {};
    }
  }

  async listenLatestSermon(callback: (sermon: Sermon | null) => void): Promise<() => void> {
    return this.listenLatestSermons(sermons => {
      callback(sermons[0] || null);
    }, 1);
  }

  // In-memory cache to avoid re-fetching on tab switches
  private _worshipSongsCache: WorshipSong[] | null = null;
  private _worshipSongsCacheChurchId: string | null = null;
  private _allMembersCache = new Map<string, { ts: number; list: any[] }>();
  private _allMembersInFlight = new Map<string, Promise<any[]>>();
  private _celebrationsCache = new Map<string, { ts: number; list: any[] }>();
  private _celebrationsInFlight = new Map<string, Promise<any[]>>();

  clearWorshipSongsCache() {
    this._worshipSongsCache = null;
    this._worshipSongsCacheChurchId = null;
  }

  clearMemberCaches() {
    this.clearWorshipSongsCache();
    this.contactExistsCache.clear();
    this._allMembersCache.clear();
    this._allMembersInFlight.clear();
    this._celebrationsCache.clear();
    this._celebrationsInFlight.clear();
    this.autoPublishLastRunByChurch.clear();
  }

  async getWorshipSongs(options?: { forceRefresh?: boolean; limit?: number; offset?: number }): Promise<WorshipSong[]> {
    try {
      const churchId = await this.getChurchId();
      if (!churchId) return [];

      // Return cache if available and same church (unless forced refresh)
      if (
        !options?.forceRefresh &&
        this._worshipSongsCache &&
        this._worshipSongsCacheChurchId === churchId
      ) {
        const allCached = this._worshipSongsCache;
        if (options?.limit) {
          return allCached.slice(options.offset ?? 0, (options.offset ?? 0) + options.limit);
        }
        return allCached;
      }

      const churchDoc = await firestore().collection('Rhema Church').doc(churchId).get();
      const disableMasterSongs = churchDoc.data()?.disableMasterSongs === true;

      const customCol = firestore().collection('Rhema Church').doc(churchId).collection('worshipSongs');
      const masterCol = firestore().collection('masterSongs');

      const fetchFromSource = async (source: 'cache' | 'server') => {
        const promises: any[] = [customCol.get({ source })];
        if (!disableMasterSongs) {
          promises.push(masterCol.where('isDefault', '==', true).get({ source }));
        }
        const results = await Promise.all(promises);
        const customSnap = results[0];
        const masterSnap = !disableMasterSongs ? results[1] : { docs: [] };
        
        const customSongs = customSnap.docs.map((doc: any) => ({ id: doc.id, ...doc.data(), isChurchOwn: true } as WorshipSong));
        const overriddenIds = new Set(customSongs.map((s: WorshipSong) => s.overridesMasterSongId).filter(Boolean));
        const masterSongs = masterSnap.docs
          .map((doc: any) => ({ id: doc.id, ...doc.data() } as WorshipSong))
          .filter((s: WorshipSong) => !overriddenIds.has(s.id));
          
        return [...customSongs, ...masterSongs].filter(s => !s.isHidden);
      };

      let finalSongs: WorshipSong[];
      if (!options?.forceRefresh) {
        try {
          finalSongs = await fetchFromSource('cache');
          if (finalSongs.length === 0) throw new Error('Empty cache');

          // Background fetch to refresh both disk cache and RAM cache
          fetchFromSource('server')
            .then((freshSongs) => {
              this._worshipSongsCache = freshSongs;
              this._worshipSongsCacheChurchId = churchId;
            })
            .catch(() => {});
        } catch (e) {
          finalSongs = await fetchFromSource('server');
        }
      } else {
        finalSongs = await fetchFromSource('server');
      }

      // Cache the full result in memory for identical subsequent calls
      this._worshipSongsCache = finalSongs;
      this._worshipSongsCacheChurchId = churchId;

      if (options?.limit) {
        return finalSongs.slice(options.offset ?? 0, (options.offset ?? 0) + options.limit);
      }
      return finalSongs;
    } catch (error) {
      console.error('Error fetching worship songs:', error);
      return [];
    }
  }


  async createSermon(data: any) {
    try {
      const col = await this.getCollection('sermons');
      const cleanData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));
      if (cleanData.id) {
        const updatePayload: any = { ...cleanData, updatedAt: FieldValue.serverTimestamp() };
        if (!cleanData.createdAt) {
          updatePayload.createdAt = FieldValue.serverTimestamp();
        }
        await col.doc(cleanData.id as string).set(updatePayload, { merge: true });
        return cleanData.id;
      } else {
        const docRef = await col.add({
          ...cleanData,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
        return docRef.id;
      }
    } catch (e) {
      throw e;
    }
  }

  async deleteSermon(id: string) {
    try {
      const col = await this.getCollection('sermons');
      await col.doc(id).delete();
      return true;
    } catch (e) {
      throw e;
    }
  }

  // --- 🎙️ Sermon Categories ---
  async getSermonCategories(existingSermons?: Sermon[]): Promise<string[]> {
    const defaults = [
      'Bible Study',
      "Women's Fasting Prayer",
      'Second Saturday Prayer',
      'Sunday Service',
      'All-Night Prayer',
      'Youth Meeting',
      'Revival Meeting',
      'Special Messages',
      'Shorts',
      'Testimonies',
    ];
    try {
      const churchId = await this.getChurchId();
      const customCats: string[] = [];
      if (churchId) {
        const churchDoc = await firestore().collection('Rhema Church').doc(churchId).get();
        const data = churchDoc.data();
        if (Array.isArray(data?.sermonCategories)) {
          data.sermonCategories.forEach((c: any) => {
            if (typeof c === 'string' && c.trim() && !customCats.includes(c.trim())) {
              customCats.push(c.trim());
            }
          });
        }
      }

      // Reuse already-fetched sermons when provided to prevent duplicate full-collection reads
      const sermons = existingSermons && existingSermons.length > 0
        ? existingSermons
        : await this.getSermons(100);
      sermons.forEach((s: any) => {
        if (typeof s.categories === 'string') {
          s.categories.split(';').forEach((c: string) => {
            const t = c.trim();
            if (t && !defaults.includes(t) && !customCats.includes(t)) {
              customCats.push(t);
            }
          });
        } else if (Array.isArray(s.categories)) {
          s.categories.forEach((c: any) => {
            const t = typeof c === 'string' ? c.trim() : '';
            if (t && !defaults.includes(t) && !customCats.includes(t)) {
              customCats.push(t);
            }
          });
        }
      });

      const combined = [...defaults];
      customCats.forEach(c => {
        if (!combined.includes(c)) combined.push(c);
      });
      return combined;
    } catch (e) {
      console.error('Error fetching sermon categories:', e);
      return defaults;
    }
  }

  async addSermonCategory(categoryName: string): Promise<string[]> {
    const trimmed = (categoryName || '').trim();
    if (!trimmed) throw new Error('Category name cannot be empty');
    try {
      const churchId = await this.getChurchId();
      if (churchId) {
        await firestore().collection('Rhema Church').doc(churchId).set({
          sermonCategories: FieldValue.arrayUnion(trimmed),
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      return await this.getSermonCategories();
    } catch (e) {
      console.error('Error adding sermon category:', e);
      throw e;
    }
  }

  async createWorshipSong(data: any) {
    try {
      const col = await this.getCollection('worshipSongs');
      const cleanData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));
      if (cleanData.id) {
        await col.doc(cleanData.id as string).set({ ...cleanData, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        this.clearWorshipSongsCache();
        return cleanData.id;
      } else {
        const docRef = await col.add({ ...cleanData, createdAt: FieldValue.serverTimestamp() });
        this.clearWorshipSongsCache();
        return docRef.id;
      }
    } catch (e) {
      throw e;
    }
  }

  async deleteWorshipSong(id: string) {
    try {
      const masterDoc = await firestore().collection('masterSongs').doc(id).get();
      // Ensure we check existence properly based on the firebase version's type
      const docExists = typeof masterDoc.exists === 'function' ? masterDoc.exists() : masterDoc.exists;
      if (docExists && masterDoc.data()?.isDefault) {
        const col = await this.getCollection('worshipSongs');
        // Hide the master song for this church without actually deleting it from the global DB
        await col.add({
          overridesMasterSongId: id,
          isHidden: true,
          createdAt: FieldValue.serverTimestamp()
        });
        this.clearWorshipSongsCache();
        return true;
      }

      const col = await this.getCollection('worshipSongs');
      await col.doc(id).delete();
      this.clearWorshipSongsCache();
      return true;
    } catch (e) {
      throw e;
    }
  }

  async updateWorshipSong(id: string, data: any) {
    try {
      const masterDoc = await firestore().collection('masterSongs').doc(id).get();
      const docExists = typeof masterDoc.exists === 'function' ? masterDoc.exists() : masterDoc.exists;
      if (docExists && masterDoc.data()?.isDefault) {
        // Smart Edit Override: Instead of updating global document, create a custom copy
        const col = await this.getCollection('worshipSongs');
        const originalData = masterDoc.data();
        // Omit the `id` from originalData so it doesn't conflict
        const { id: _ignoredId, ...dataWithoutId } = originalData || {};
        const cleanData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));
        
        await col.add({
          ...dataWithoutId,
          ...cleanData,
          overridesMasterSongId: id,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
        this.clearWorshipSongsCache();
        return true;
      }

      const col = await this.getCollection('worshipSongs');
      const cleanData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));
      await col.doc(id).update({ ...cleanData, updatedAt: FieldValue.serverTimestamp() });
      this.clearWorshipSongsCache();
      return true;
    } catch (e) {
      throw e;
    }
  }

  // --- 🎵 Worship Services & Setlists (Sunday Service Flow) ---
  async saveWorshipServices(services: any[]) {
    try {
      const churchId = await this.getChurchId();
      if (!churchId) return;
      const cleanServices = Array.isArray(services) ? services.filter(Boolean) : [];
      await firestore().collection('Rhema Church').doc(churchId).collection('setlists').doc('all_services').set({
        services: cleanServices,
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });

      // Backwards-compatible sync for legacy 1S and 2S setlists
      const s1 = cleanServices.find((s: any) => s && (s.id === '1S' || (s.name && String(s.name).includes('1st'))));
      if (s1 && s1.songs) {
        await this.saveChurchSetlist('1S', s1.songs);
      }
      const s2 = cleanServices.find((s: any) => s && (s.id === '2S' || (s.name && String(s.name).includes('2nd'))));
      if (s2 && s2.songs) {
        await this.saveChurchSetlist('2S', s2.songs);
      }
    } catch (e) {
      console.warn('Failed to save worship services to Firestore:', e);
    }
  }

  async getWorshipServices(): Promise<any[] | null> {
    try {
      const churchId = await this.getChurchId();
      if (!churchId) return null;
      const docSnap = await firestore().collection('Rhema Church').doc(churchId).collection('setlists').doc('all_services').get();
      const docExists = typeof (docSnap as any).exists === 'function' ? (docSnap as any).exists() : (docSnap as any).exists;
      if (docExists && docSnap.data()?.services) {
        const rawServices = docSnap.data()?.services;
        return Array.isArray(rawServices) ? rawServices.filter(Boolean) : [];
      }
      return null;
    } catch (e) {
      console.warn('Failed to get worship services from Firestore:', e);
      return null;
    }
  }

  async saveChurchSetlist(service: '1S' | '2S' | string, items: any[]) {
    try {
      const churchId = await this.getChurchId();
      if (!churchId) return;
      await firestore().collection('Rhema Church').doc(churchId).collection('setlists').doc(service).set({
        service,
        items,
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn('Failed to save setlist to Firestore:', e);
    }
  }

  async getChurchSetlist(service: '1S' | '2S' | string): Promise<any[] | null> {
    try {
      const churchId = await this.getChurchId();
      if (!churchId) return null;
      const docSnap = await firestore().collection('Rhema Church').doc(churchId).collection('setlists').doc(service).get();
      const docExists = typeof (docSnap as any).exists === 'function' ? (docSnap as any).exists() : (docSnap as any).exists;
      if (docExists && docSnap.data()?.items) {
        return docSnap.data()?.items;
      }
      return null;
    } catch (e) {
      console.warn('Failed to get setlist from Firestore:', e);
      return null;
    }
  }

  // --- 📅 Events ---




  // --- 🙏 Prayer Wall ---

  async getPrayerRequests(filters: any = {}) {
    try {
      const col = await this.getCollection('prayerRequests');
      const limitCount = Number(filters.limit) > 0 ? Number(filters.limit) : filters.isAdmin ? 120 : 40;

      let rawItems: any[] = [];
      if (filters.isAdmin) {
        // Admin sees bounded latest requests (supports local SQLite cache read via source: 'cache')
        const query = col.orderBy('createdAt', 'desc').limit(limitCount);
        const snapshot = filters.source === 'cache'
          ? await query.get({ source: 'cache' } as any)
          : await query.get();
        rawItems = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
      } else {
        // Members see their own requests AND public approved requests (or ownOnly for Home summary)
        const userIdentifier = filters.contactId || filters.phone;
        const fetchPromises: Promise<any[]>[] = [];

        if (!filters.ownOnly) {
          fetchPromises.push(
            col
              .where('isPublic', '==', true)
              .where('isAnswered', '==', true)
              .limit(limitCount)
              .get()
              .then((snap: any) => snap.docs.map((doc: any) => ({ id: doc.id, ...doc.data() })))
              .catch((pubErr: any) => {
                console.warn('Could not fetch public prayers:', pubErr);
                return [];
              })
          );
        }

        if (userIdentifier) {
          const ownQuery = filters.contactId
            ? col.where('contactId', '==', filters.contactId).limit(limitCount)
            : col.where('phone', '==', filters.phone).limit(limitCount);

          fetchPromises.push(
            ownQuery
              .get()
              .then((snap: any) => snap.docs.map((doc: any) => ({ id: doc.id, ...doc.data() })))
              .catch(() => [])
          );
        }

        const settledLists = await Promise.all(fetchPromises);
        const list: any[] = [];
        const seen = new Set<string>();
        for (const sub of settledLists) {
          for (const p of sub) {
            if (!seen.has(p.id)) {
              seen.add(p.id);
              list.push(p);
            }
          }
        }

        // Sort combined list by createdAt desc
        list.sort((a: any, b: any) => {
          const t1 = a.createdAt?.seconds || 0;
          const t2 = b.createdAt?.seconds || 0;
          return t2 - t1;
        });

        rawItems = list;
      }

      if (filters.skipComments) {
        return rawItems.map((item: any) => ({
          ...item,
          createdAt: item.createdAt ? (item.createdAt.toDate ? item.createdAt.toDate().toISOString() : new Date(item.createdAt).toISOString()) : new Date().toISOString(),
          replies: [],
        }));
      }

      // Fetch comments ONLY for answered items or items known to have comments (avoids N+1 subcollection scans on unanswered prayers)
      const itemsWithComments = await Promise.all(rawItems.map(async (item: any) => {
        const createdAtStr = item.createdAt
          ? (item.createdAt.toDate ? item.createdAt.toDate().toISOString() : new Date(item.createdAt).toISOString())
          : new Date().toISOString();

        const shouldFetchReplies = Boolean(filters.isAdmin || item.isAnswered || Number(item.commentCount || 0) > 0);
        if (!shouldFetchReplies) {
          return { ...item, createdAt: createdAtStr, replies: [] };
        }

        try {
          const commentsSnapshot = await col.doc(item.id).collection('comments').orderBy('createdAt', 'asc').get();
          const replies = commentsSnapshot.docs.map((cDoc: any) => {
            const cData = cDoc.data();
            return {
              id: cDoc.id,
              author: cData.authorName || cData.author || 'Anonymous',
              body: cData.comment || cData.body || '',
              senderRole: cData.senderRole || (cData.isAdmin ? 'admin' : undefined),
              isAdmin: Boolean(cData.isAdmin || cData.senderRole === 'admin'),
              date: cData.createdAt ? (cData.createdAt.toDate ? cData.createdAt.toDate().toISOString() : new Date(cData.createdAt).toISOString()) : new Date().toISOString()
            };
          });
          return { ...item, createdAt: createdAtStr, replies };
        } catch (commentErr) {
          console.warn(`Error fetching comments for request ${item.id}:`, commentErr);
          return { ...item, createdAt: createdAtStr, replies: [] };
        }
      }));

      return itemsWithComments;
    } catch (error) {
      console.error('Error in getPrayerRequests:', error);
      return [];
    }
  }

  async getPrayerRequestById(id: string) {
    try {
      if (!id) return null;
      const col = await this.getCollection('prayerRequests');
      const snap = await col.doc(id).get();
      if (!snap.exists) {
        const idChurch = await this.getChurchId();
        if (idChurch) {
          const fallbackSnap = await firestore().collection(RHEMA_ROOT_COLLECTION).doc(idChurch).collection('prayerRequests').doc(id).get();
          if (fallbackSnap.exists) {
            return { id: fallbackSnap.id, ...fallbackSnap.data() };
          }
        }
        return null;
      }
      return { id: snap.id, ...snap.data() };
    } catch (error) {
      console.error('Error fetching prayer request by id:', error);
      return null;
    }
  }

  async submitPrayerRequest(data: any) {
    try {
      const col = await this.getCollection('prayerRequests');
      const textVal = String(data.text || data.request || data.requestEn || '').trim();
      const textTeVal = String(data.textTe || data.requestTe || '').trim();
      const authorIdVal = data.authorId || data.contactId || data.uid || null;
      const memberNameVal = String(data.name || data.memberName || data.authorName || 'Church Member').trim() || 'Church Member';
      
      const docRef = await col.add({
        ...data,
        name: memberNameVal,
        memberName: memberNameVal,
        authorName: memberNameVal,
        text: textVal,
        request: textVal,
        requestEn: textVal,
        textTe: textTeVal,
        requestTe: textTeVal,
        authorId: authorIdVal,
        contactId: authorIdVal,
        uid: data.uid || authorIdVal,
        isPublic: data.isPublic ?? false,
        isAnswered: data.isAnswered ?? false,
        prayCount: data.prayCount ?? 0,
        createdAt: FieldValue.serverTimestamp()
      });

      // Write ONE deterministic in-app notification doc for Admin Updates visibility.
      // (Cloud Function onPrayerRequestCreatedAdmin merges into this same doc ID and handles permission-filtered FCM push,
      //  avoiding duplicate notifications across `notifications` and `broadcasts`.)
      try {
        const notifCol = await this.getCollection('notifications');
        const excerpt = textVal.length > 80 ? `${textVal.substring(0, 80)}...` : textVal;
        const pushTitle = data.isPublic
          ? `🙏 New Public Prayer Request: ${memberNameVal}`
          : `🙏 New Prayer Request: ${memberNameVal}`;
        const pushBody = excerpt
          ? `${memberNameVal} submitted a prayer request: "${excerpt}". Tap to review.`
          : `${memberNameVal} submitted a new prayer request. Tap to review.`;

        await notifCol.doc(`prayer_admin_${docRef.id}`).set({
          type: 'prayer_request_admin',
          targetRole: 'admin',
          title: pushTitle,
          body: pushBody,
          memberName: memberNameVal,
          prayerId: docRef.id,
          requestId: docRef.id,
          targetTab: 'Prayers',
          screen: 'AdminRoot',
          requestExcerpt: excerpt,
          category: data.category || '',
          isPublic: data.isPublic ?? false,
          read: false,
          createdAt: FieldValue.serverTimestamp()
        }, { merge: true });
      } catch (notifErr) {
        console.warn('⚠️ Could not write admin notification doc directly:', notifErr);
      }

      console.log('🙏 [submitPrayerRequest] Successfully submitted prayer request & admin notification:', docRef.id);

      return true;
    } catch (error) {
      throw error;
    }
  }

  async markAsAnswered(id: string, responseText?: string, adminName?: string, isPublic?: boolean, verseInfo?: { reference?: string; referenceTe?: string; text?: string; textTe?: string }, approvedByUid?: string) {
    try {
      const col = await this.getCollection('prayerRequests');
      const docRef = col.doc(id);

      let existing: any = {};
      try {
        const snap = await docRef.get();
        if (snap.exists) existing = snap.data() || {};
      } catch (_) {}

      const resolvedAdminName = (adminName || '').trim();
      const resolvedAdminUid = (approvedByUid || '').trim();
      const updateData: any = {
        isAnswered: true,
        updatedAt: FieldValue.serverTimestamp()
      };
      if (resolvedAdminName) {
        updateData.lastAdminName = resolvedAdminName;
        updateData.approvedByName = resolvedAdminName;
      }
      if (resolvedAdminUid) {
        updateData.approvedByUid = resolvedAdminUid;
      }
      if (typeof isPublic === 'boolean') {
        updateData.isPublic = isPublic;
      }
      if (responseText && responseText.trim()) {
        updateData.lastAdminResponse = responseText.trim();
        if (!updateData.lastAdminName) {
          updateData.lastAdminName = 'Pastor';
        }
      }
      if (verseInfo && verseInfo.reference && verseInfo.reference.trim()) {
        updateData.bibleVerse = verseInfo.reference.trim();
        updateData.verseReference = verseInfo.reference.trim();
        if (verseInfo.referenceTe) updateData.verseReferenceTe = verseInfo.referenceTe.trim();
        if (verseInfo.text) updateData.verseText = BibleService.cleanVerseText(verseInfo.text);
        if (verseInfo.textTe) updateData.verseTextTe = BibleService.cleanVerseText(verseInfo.textTe);
      }
      await docRef.update(updateData);

      // Targeted notification strictly for the specific member who submitted this prayer request
      const memberId = existing.uid || existing.authorId || existing.contactId || '';
      const memberPhone = existing.phone || existing.contactPhone || '';
      let memberName = existing.name || existing.memberName || existing.authorName || '';
      if (!memberName || memberName.toLowerCase() === 'church member' || memberName.toLowerCase() === 'faithful member') {
        memberName = 'Beloved Member';
      }

      const finalIsPublic = typeof isPublic === 'boolean' ? isPublic : (existing.isPublic ?? false);
      const notifTitle = finalIsPublic ? '🙏 Prayer Request Approved' : '🙏 Pastoral Prayer Response';
      const cleanComment = responseText && responseText.trim();
      const verseRef = verseInfo?.reference ? verseInfo.reference.trim() : (existing.bibleVerse || existing.verseReference || '');
      const verseSnippet = verseRef ? ` 📖 ${verseRef}` : '';
      const notifBody = cleanComment
        ? `Pastor has responded to your prayer request: "${cleanComment.length > 80 ? cleanComment.substring(0, 77) + '...' : cleanComment}"${verseSnippet}`
        : finalIsPublic
        ? `Dear ${memberName}, your prayer request has been approved.${verseSnippet}`
        : `Dear ${memberName}, your prayer request has been received and prayed for.${verseSnippet}`;

      if (memberId || memberPhone) {
        // Write ONE deterministic in-app notification document targeted to this member only.
        // (Cloud Function onPrayerRequestProcessedMember handles direct member FCM multicast push.)
        try {
          const notifCol = await this.getCollection('notifications');
          await notifCol.doc(`prayer_member_${id}`).set({
            type: 'prayer_request_member',
            title: notifTitle,
            body: notifBody,
            targetMemberId: memberId,
            targetPhone: memberPhone,
            targetUid: memberId,
            prayerId: id,
            requestId: id,
            isPublic: finalIsPublic,
            bibleVerse: verseRef || null,
            verseText: BibleService.cleanVerseText(verseInfo?.text || existing.verseText || '') || null,
            read: false,
            createdAt: FieldValue.serverTimestamp()
          }, { merge: true });
        } catch (notifErr) {
          console.warn('⚠️ Could not write member prayer in-app notification:', notifErr);
        }
      }

      return true;
    } catch (e) {
      throw e;
    }
  }

  async closePrayerRequest(id: string) {
    try {
      const col = await this.getCollection('prayerRequests');
      await col.doc(id).update({
        isClosed: true,
        updatedAt: FieldValue.serverTimestamp()
      });
      return true;
    } catch (e) {
      throw e;
    }
  }

  async incrementPrayCount(requestId: string, uid: string, memberName: string) {
    try {
      const col = await this.getCollection('prayerRequests');
      await col.doc(requestId).update({
        prayCount: FieldValue.increment(1),
        prayedBy: FieldValue.arrayUnion(uid),
        prayedByNames: FieldValue.arrayUnion(memberName)
      });
      return true;
    } catch (e) {
      console.error('Error incrementing pray count:', e);
      throw e;
    }
  }

  async addPrayerComment(
    requestId: string,
    comment: string,
    authorName: string,
    senderRole: 'admin' | 'member' = 'member'
  ) {
    try {
      const col = await this.getCollection('prayerRequests');
      const docRef = col.doc(requestId);
      await docRef.collection('comments').add({
        comment,
        body: comment,
        authorName,
        author: authorName,
        senderRole,
        isAdmin: senderRole === 'admin',
        createdAt: FieldValue.serverTimestamp()
      });
      // Keep parent commentCount synced so list loads can skip querying 0-comment subcollections
      docRef.update({ commentCount: FieldValue.increment(1) }).catch(() => {});
      return true;
    } catch (e) {
      throw e;
    }
  }

  async deletePrayerRequest(id: string) {
    try {
      const col = await this.getCollection('prayerRequests');
      await col.doc(id).delete();
      return true;
    } catch (e) {
      throw e;
    }
  }

  // --- 💸 Giving ---

  async getDonations(limitNum = 200): Promise<ChurchDonation[]> {
    try {
      const col = await this.getCollection('donations');
      const snapshot = await col.orderBy('createdAt', 'desc').limit(limitNum).get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChurchDonation));
    } catch (error) {
      console.error('Error fetching donations:', error);
      return [];
    }
  }

  async saveDonation(data: Partial<ChurchDonation>): Promise<string> {
    try {
      const col = await this.getCollection('donations');
      if (data.id) {
        await col.doc(data.id).set({ ...data, updatedAt: firestore.FieldValue.serverTimestamp() }, { merge: true });
        return data.id;
      } else {
        const docRef = await col.add({ ...data, createdAt: firestore.FieldValue.serverTimestamp() });
        return docRef.id;
      }
    } catch (error) {
      console.error('Error saving donation:', error);
      throw error;
    }
  }

  async deleteDonation(id: string): Promise<void> {
    try {
      const col = await this.getCollection('donations');
      await col.doc(id).delete();
    } catch (error) {
      console.error('Error deleting donation:', error);
      throw error;
    }
  }

  async createDonation(data: any) {
    try {
      const col = await this.getCollection('donations');
      const docRef = await col.add({ ...data, createdAt: firestore.FieldValue.serverTimestamp() });
      return docRef.id;
    } catch (e) {
      throw e;
    }
  }

  async getMemberDonations(phone?: string | null, uid?: string | null, limitPerQuery: number = 100): Promise<any[]> {
    try {
      const col = await this.getCollection('donations');

      const phoneVariantsSet = new Set<string>();
      const rawPhone = (phone || '').trim();
      if (rawPhone) {
        phoneVariantsSet.add(rawPhone);
        const digits = rawPhone.replace(/\D/g, '');
        if (digits) {
          phoneVariantsSet.add(digits);
          if (digits.length >= 10) {
            const last10 = digits.slice(-10);
            phoneVariantsSet.add(last10);
            phoneVariantsSet.add(`+91${last10}`);
            phoneVariantsSet.add(`91${last10}`);
            phoneVariantsSet.add(`0${last10}`);
          }
        }
      }
      const phoneVariants = Array.from(phoneVariantsSet).slice(0, 10);
      const boundedLimit = Math.max(10, limitPerQuery);

      const queries: Promise<any>[] = [];

      if (uid) {
        queries.push(col.where('userId', '==', uid).limit(boundedLimit).get());
        queries.push(firestore().collection('church_donations').where('userId', '==', uid).limit(boundedLimit).get());
      }

      if (phoneVariants.length > 0) {
        queries.push(col.where('phone', 'in', phoneVariants).limit(boundedLimit).get());
        queries.push(col.where('donorPhone', 'in', phoneVariants).limit(boundedLimit).get());
        queries.push(firestore().collection('church_donations').where('phone', 'in', phoneVariants).limit(boundedLimit).get());
        queries.push(firestore().collection('ledger_donations').where('phone', 'in', phoneVariants).limit(boundedLimit).get());
        queries.push(firestore().collection('ledger_donations').where('donorPhone', 'in', phoneVariants).limit(boundedLimit).get());
      }

      if (queries.length === 0) {
        return [];
      }

      const settled = await Promise.allSettled(queries);
      const donationMap = new Map<string, any>();

      const getScore = (item: any) => {
        const st = (item?.status || '').toLowerCase();
        if (['completed', 'success', 'paid', 'approved', 'confirmed'].includes(st)) return 3;
        if (item?.verified) return 2;
        return 1;
      };

      settled.forEach((result) => {
        if (result.status !== 'fulfilled' || !result.value?.docs) return;
        result.value.docs.forEach((doc: any) => {
          const data = doc.data();
          const candidate = { id: doc.id, ...data };
          const existing = donationMap.get(doc.id);
          if (!existing || getScore(candidate) >= getScore(existing)) {
            donationMap.set(doc.id, { ...existing, ...candidate });
          }
        });
      });

      const results = Array.from(donationMap.values());

      const getEpoch = (d: any): number => {
        if (d.createdAt?.toDate) return d.createdAt.toDate().getTime();
        if (d.timestamp?.toDate) return d.timestamp.toDate().getTime();
        if (d.date) {
          const parsed = new Date(d.date).getTime();
          if (!isNaN(parsed)) return parsed;
        }
        return 0;
      };

      results.sort((a: any, b: any) => getEpoch(b) - getEpoch(a));
      return results;
    } catch (error: any) {
      console.error('Error fetching member donations:', error);
      throw error;
    }
  }

  // --- 📖 Bible Progress ---

  async getBibleProgress(churchId: string, memberId: string): Promise<any> {
    try {
      const doc = await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(memberId).collection('bible').doc('progress').get();
      return doc.exists() ? doc.data() : null;
    } catch (e) {
      return null;
    }
  }

  async saveBibleProgress(churchId: string, memberId: string, progress: any) {
    try {
      await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(memberId).collection('bible').doc('progress').set(progress, { merge: true });
      return true;
    } catch (e) {
      throw e;
    }
  }

  // --- 🌟 Promises ---

  async createDailyPromise(data: any) {
    try {
      const col = await this.getCollection('promises');
      // Strip undefined values to prevent Firestore errors
      const cleanData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));
      
      if (cleanData.id) {
        await col.doc(cleanData.id as string).set({ ...cleanData, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        return cleanData.id;
      } else {
        const docRef = await col.add({ ...cleanData, createdAt: FieldValue.serverTimestamp() });
        return docRef.id;
      }
    } catch (e) {
      throw e;
    }
  }

  async getDailyPromisesArchive(limitCount = 60): Promise<DailyPromise[]> {
    try {
      const col = await this.getCollection('promises');
      let snapshot;
      try {
        snapshot = await col.orderBy('date', 'desc').limit(limitCount).get();
      } catch {
        snapshot = await col.limit(limitCount).get();
      }
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyPromise));
    } catch (e) {
      return [];
    }
  }


  async getCalendarData(year: number, month: number): Promise<DailyPromise[]> {
    try {
      const col = await this.getCollection('promises');
      const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
      const endStr = `${year}-${String(month).padStart(2, '0')}-31`;
      const snapshot = await col.where('date', '>=', startStr).where('date', '<=', endStr).get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyPromise));
    } catch (e) {
      console.error('Error fetching calendar data:', e);
      return [];
    }
  }

  async getDailyPromise(forceFresh: boolean = false): Promise<DailyPromise | null> {
    try {
      const col = await this.getCollection('promises');
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      
      let snapshot;
      if (forceFresh) {
        try {
          snapshot = await col.where('date', '==', todayStr).get({ source: 'server' });
        } catch (_) {
          snapshot = await col.where('date', '==', todayStr).get();
        }
      } else {
        snapshot = await col.where('date', '==', todayStr).get();
      }

      if (!snapshot.empty) {
        let promises = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as DailyPromise));
        
        // Filter by Published or Scheduled status in JS to avoid composite index requirements
        promises = promises.filter(p => p.status === 'Published' || p.status === 'Scheduled');
        
        if (promises.length > 0) {
          promises.sort((a: any, b: any) => {
            // 1. Published status takes priority over Scheduled
            if (a.status === 'Published' && b.status !== 'Published') return -1;
            if (b.status === 'Published' && a.status !== 'Published') return 1;

            // 2. Latest updated or created timestamp takes priority
            const getTime = (doc: any) => {
              const u = doc.updatedAt?.toMillis ? doc.updatedAt.toMillis() : (doc.updatedAt?.seconds ? doc.updatedAt.seconds * 1000 : 0);
              const c = doc.createdAt?.toMillis ? doc.createdAt.toMillis() : (doc.createdAt?.seconds ? doc.createdAt.seconds * 1000 : 0);
              return Math.max(u, c);
            };
            return getTime(b) - getTime(a);
          });

          return promises[0];
        }
      }
      return null;
    } catch (e) {
      console.warn('Error fetching daily promise:', e);
      return null;
    }
  }

  async listenDailyPromise(callback: (promise: DailyPromise | null) => void): Promise<() => void> {
    try {
      const col = await this.getCollection('promises');
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

      return col.where('date', '==', todayStr).onSnapshot(
        snapshot => {
          if (!snapshot || snapshot.empty) {
            callback(null);
            return;
          }
          let promises = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as DailyPromise));
          promises = promises.filter(p => p.status === 'Published' || p.status === 'Scheduled');
          if (promises.length > 0) {
            promises.sort((a: any, b: any) => {
              if (a.status === 'Published' && b.status !== 'Published') return -1;
              if (b.status === 'Published' && a.status !== 'Published') return 1;
              const getTime = (doc: any) => {
                const u = doc.updatedAt?.toMillis ? doc.updatedAt.toMillis() : (doc.updatedAt?.seconds ? doc.updatedAt.seconds * 1000 : 0);
                const c = doc.createdAt?.toMillis ? doc.createdAt.toMillis() : (doc.createdAt?.seconds ? doc.createdAt.seconds * 1000 : 0);
                return Math.max(u, c);
              };
              return getTime(b) - getTime(a);
            });
            callback(promises[0]);
          } else {
            callback(null);
          }
        },
        err => {
          console.warn('[FirestoreService] listenDailyPromise error:', err);
        }
      );
    } catch (e) {
      console.warn('Failed to listen to daily promise:', e);
      return () => {};
    }
  }

  // --- 📅 Events ---

  async getEvents(limitCount = 150): Promise<ScheduleEvent[]> {
    try {
      const col = await this.getCollection('events');
      let snapshot;
      try {
        snapshot = await col.orderBy('date', 'desc').limit(limitCount).get();
      } catch {
        snapshot = await col.limit(limitCount).get();
      }
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduleEvent));
    } catch (e) {
      console.error('Error fetching events:', e);
      return [];
    }
  }

  async getEventById(eventId: string, churchId?: string): Promise<ScheduleEvent | null> {
    if (!eventId) return null;
    try {
      const targetChurch = churchId || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      const snap = await firestore()
        .collection(RHEMA_ROOT_COLLECTION)
        .doc(targetChurch)
        .collection('events')
        .doc(eventId)
        .get();
      const exists = typeof snap.exists === 'function' ? snap.exists() : snap.exists;
      if (exists) {
        return { id: snap.id, ...snap.data() } as ScheduleEvent;
      }
      return null;
    } catch (e) {
      console.error('Error fetching event by id:', e);
      return null;
    }
  }

  async getTodayEvents(): Promise<ScheduleEvent[]> {
    try {
      const col = await this.getCollection('events');
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const todayMidnight = new Date(now);
      todayMidnight.setHours(0, 0, 0, 0);

      // Query both single-day events starting today AND multi-day events spanning today (startDate <= today <= endDate)
      const [startTodaySnap, spanningEndSnap] = await Promise.all([
        col.where('date', '==', todayStr).get(),
        col.where('endDate', '>=', todayStr).limit(30).get().catch(() => null),
      ]);

      const mergedMap = new Map<string, ScheduleEvent>();
      startTodaySnap.docs.forEach(doc => {
        mergedMap.set(doc.id, { id: doc.id, ...doc.data() } as ScheduleEvent);
      });
      if (spanningEndSnap) {
        spanningEndSnap.docs.forEach(doc => {
          if (!mergedMap.has(doc.id)) {
            mergedMap.set(doc.id, { id: doc.id, ...doc.data() } as ScheduleEvent);
          }
        });
      }

      const events = Array.from(mergedMap.values()).filter(ev => {
        if (this.isScheduleEventPast(ev, now)) return false;

        const rawStart = ev.date || (ev as any).startDate || (ev as any).eventDate;
        const parsedStart = this.parseScheduleEventDate(rawStart);
        if (!parsedStart) return false;
        const startMidnight = new Date(parsedStart);
        startMidnight.setHours(0, 0, 0, 0);

        const rawEnd = ev.endDate || rawStart;
        const parsedEnd = this.parseScheduleEventDate(rawEnd) || startMidnight;
        const endMidnight = new Date(parsedEnd);
        endMidnight.setHours(0, 0, 0, 0);

        return (
          todayMidnight.getTime() >= startMidnight.getTime() &&
          todayMidnight.getTime() <= endMidnight.getTime()
        );
      });

      events.sort((a, b) => {
        const da = this.parseScheduleEventDate(a.date || (a as any).startDate)?.getTime() || 0;
        const db = this.parseScheduleEventDate(b.date || (b as any).startDate)?.getTime() || 0;
        return da - db;
      });

      return events;
    } catch (e) {
      console.error('Error fetching today events:', e);
      return [];
    }
  }

  private parseScheduleEventDate(dateStr?: string | any): Date | null {
    if (!dateStr) return null;
    if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;
    if (dateStr?.toDate && typeof dateStr.toDate === 'function') {
      try {
        const d = dateStr.toDate();
        if (!isNaN(d.getTime())) return d;
      } catch {}
    }
    if (typeof dateStr === 'number') {
      const d = new Date(dateStr > 1e11 ? dateStr : dateStr * 1000);
      if (!isNaN(d.getTime())) return d;
    }
    if (typeof dateStr === 'string') {
      const clean = dateStr.trim();
      if (clean.includes('-')) {
        const parts = clean.split('-');
        if (parts[0].length === 4) {
          const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2].split('T')[0]));
          if (!isNaN(d.getTime())) return d;
        } else if (parts[0].length <= 2 && parts[2] && parts[2].length >= 4) {
          const d = new Date(Number(parts[2].slice(0, 4)), Number(parts[1]) - 1, Number(parts[0]));
          if (!isNaN(d.getTime())) return d;
        }
      }
      if (clean.includes('/')) {
        const parts = clean.split('/');
        if (parts[0].length === 4) {
          const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2].split('T')[0]));
          if (!isNaN(d.getTime())) return d;
        } else if (parts[0].length <= 2 && parts[2] && parts[2].length >= 4) {
          const d = new Date(Number(parts[2].slice(0, 4)), Number(parts[1]) - 1, Number(parts[0]));
          if (!isNaN(d.getTime())) return d;
        }
      }
      const parsed = new Date(clean);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return null;
  }

  private isScheduleEventPast(ev: ScheduleEvent, now: Date = new Date()): boolean {
    const statusLower = String((ev as any).status || '').toLowerCase();
    if (statusLower === 'completed' || statusLower === 'cancelled' || statusLower === 'ended') {
      return true;
    }

    const todayMidnight = new Date(now);
    todayMidnight.setHours(0, 0, 0, 0);

    const rawEndDate = ev.endDate || ev.date || (ev as any).startDate || (ev as any).eventDate;
    const parsedEndDate = this.parseScheduleEventDate(rawEndDate);
    if (!parsedEndDate) return true;

    const eventDayMidnight = new Date(parsedEndDate);
    eventDayMidnight.setHours(0, 0, 0, 0);

    if (eventDayMidnight.getTime() < todayMidnight.getTime()) return true;
    if (eventDayMidnight.getTime() > todayMidnight.getTime()) return false;

    // On the final day of the event, only mark past if an explicit end time (or end of a time range) has already passed
    let timeToCompare = ev.endTime;
    if (!timeToCompare && ev.time && /[-–]/.test(ev.time)) {
      const rangeParts = ev.time.split(/[-–]/);
      timeToCompare = rangeParts[rangeParts.length - 1]?.trim();
    }
    if (!timeToCompare) return false;

    try {
      let hour = 0;
      let min = 0;
      if (timeToCompare.includes('T')) {
        const t = new Date(timeToCompare);
        hour = t.getHours();
        min = t.getMinutes();
      } else if (timeToCompare.includes(':')) {
        const cleanTime = timeToCompare.toUpperCase().replace(/\s+/g, '');
        const isPM = cleanTime.includes('PM');
        const isAM = cleanTime.includes('AM');
        const timePart = cleanTime.replace('AM', '').replace('PM', '');
        const parts = timePart.split(':');
        hour = parseInt(parts[0], 10) || 0;
        min = parseInt(parts[1], 10) || 0;
        if (isPM && hour < 12) hour += 12;
        if (isAM && hour === 12) hour = 0;
      } else {
        return false;
      }
      if (hour < now.getHours() || (hour === now.getHours() && min < now.getMinutes())) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async getUpcomingEvents(limit: number = 3): Promise<ScheduleEvent[]> {
    try {
      const col = await this.getCollection('events');
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      const fetchLimit = Math.max(limit * 2, 30);
      const [upcomingStartSnap, activeMultiDaySnap] = await Promise.all([
        col.where('date', '>=', todayStr).orderBy('date', 'asc').limit(fetchLimit).get(),
        col.where('endDate', '>=', todayStr).orderBy('endDate', 'asc').limit(30).get().catch(() => null),
      ]);

      const mergedMap = new Map<string, ScheduleEvent>();
      upcomingStartSnap.docs.forEach(doc => {
        mergedMap.set(doc.id, { id: doc.id, ...doc.data() } as ScheduleEvent);
      });
      if (activeMultiDaySnap) {
        activeMultiDaySnap.docs.forEach(doc => {
          if (!mergedMap.has(doc.id)) {
            mergedMap.set(doc.id, { id: doc.id, ...doc.data() } as ScheduleEvent);
          }
        });
      }

      const events = Array.from(mergedMap.values())
        .filter(ev => !this.isScheduleEventPast(ev, now))
        .sort((a, b) => {
          const da = this.parseScheduleEventDate(a.date || (a as any).startDate)?.getTime() || 0;
          const db = this.parseScheduleEventDate(b.date || (b as any).startDate)?.getTime() || 0;
          return da - db;
        });

      return events.slice(0, limit);
    } catch (e) {
      console.error('Error fetching upcoming events:', e);
      return [];
    }
  }

  /**
   * Database-level cursor pagination for Past Events.
   * Queries Firestore strictly in small batches using `where('date', '<=', todayStr)`
   * + `orderBy('date', 'desc')` + `startAfter(lastDoc)` + `limit(pageSize + 1)`
   * so only 5 past events are fetched per page instead of loading the entire collection.
   */
  async getPastEventsPaginated(
    pageSize: number = 5,
    lastDoc: any = null
  ): Promise<{ events: ScheduleEvent[]; lastDoc: any | null; hasMore: boolean }> {
    try {
      const col = await this.getCollection('events');
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      const accepted: Array<{ event: ScheduleEvent; docSnap: any }> = [];
      let queryCursor = lastDoc || null;
      let firestoreExhausted = false;
      let iterations = 0;
      const MAX_ITERATIONS = 5;

      // Collect up to `pageSize + 1` verified past events so `hasMore` is 100% exact
      // without needing an extra database round-trip or showing a ghost "Show More" button.
      while (accepted.length <= pageSize && !firestoreExhausted && iterations < MAX_ITERATIONS) {
        iterations++;
        const batchLimit = Math.max(pageSize + 1 - accepted.length, pageSize + 1);

        let q: any = col
          .where('date', '<=', todayStr)
          .orderBy('date', 'desc');

        if (queryCursor) {
          q = q.startAfter(queryCursor);
        }

        const snapshot = await q.limit(batchLimit).get();
        if (!snapshot || snapshot.empty) {
          firestoreExhausted = true;
          break;
        }

        for (const doc of snapshot.docs) {
          const ev = { id: doc.id, ...doc.data() } as ScheduleEvent;
          if (this.isScheduleEventPast(ev, now)) {
            accepted.push({ event: ev, docSnap: doc });
            if (accepted.length > pageSize) {
              break;
            }
          }
        }

        queryCursor = snapshot.docs[snapshot.docs.length - 1];
        if (snapshot.docs.length < batchLimit) {
          firestoreExhausted = true;
        }
      }

      const hasMore = accepted.length > pageSize;
      const pageItems = accepted.slice(0, pageSize);
      const nextCursor = pageItems.length > 0 ? pageItems[pageItems.length - 1].docSnap : (lastDoc || null);

      return {
        events: pageItems.map(item => item.event),
        lastDoc: nextCursor,
        hasMore,
      };
    } catch (e) {
      console.error('Error fetching paginated past events:', e);
      return { events: [], lastDoc: lastDoc || null, hasMore: false };
    }
  }

  async getPastEvents(limit: number = 3): Promise<ScheduleEvent[]> {
    const res = await this.getPastEventsPaginated(limit, null);
    return res.events;
  }

  private generateRecurringDates(
    startDateStr: string,
    recurringType: string,
    monthsAhead: number = 1,
    explicitEndDateStr?: string
  ): string[] {
    const dates: string[] = [];
    if (!startDateStr) return dates;

    const [year, month, day] = startDateStr.split('-').map(Number);
    let current = new Date(year, month - 1, day);

    // If an explicit end date is given and is after start date, use that as the series bound
    let targetEndDate: Date;
    if (explicitEndDateStr && explicitEndDateStr > startDateStr) {
      const [ey, em, ed] = explicitEndDateStr.split('-').map(Number);
      targetEndDate = new Date(ey, em - 1, ed, 23, 59, 59, 999);
    } else {
      // Fallback: use monthsAhead (defaults to 1 month)
      const durationMonths = Number(monthsAhead) > 0 ? Number(monthsAhead) : 1;
      targetEndDate = new Date(year, month - 1 + durationMonths, day, 23, 59, 59, 999);
    }

    const typeLower = (recurringType || '').toLowerCase().trim();
    const MAX_OCCURRENCES = 366; // Safety ceiling to prevent unbounded loops

    while (current <= targetEndDate && dates.length < MAX_OCCURRENCES) {
      const y = current.getFullYear();
      const m = String(current.getMonth() + 1).padStart(2, '0');
      const d = String(current.getDate()).padStart(2, '0');
      dates.push(`${y}-${m}-${d}`);

      if (
        typeLower.includes('daily') ||
        typeLower.includes('every day') ||
        typeLower.includes('everyday') ||
        typeLower === 'daily'
      ) {
        current.setDate(current.getDate() + 1);
      } else if (typeLower.includes('week') || typeLower.includes('every sunday')) {
        current.setDate(current.getDate() + 7);
      } else if (typeLower.includes('monthly') || typeLower === 'month') {
        current.setMonth(current.getMonth() + 1);
      } else if (typeLower.includes('first sunday')) {
        current.setMonth(current.getMonth() + 1);
        current.setDate(1);
        while (current.getDay() !== 0) {
          current.setDate(current.getDate() + 1);
        }
      } else {
        console.warn(`[FirestoreService] Unsupported recurrence type: ${recurringType}`);
        break; // Unsupported recurrence type
      }
    }
    return dates;
  }

  async createEvent(data: any) {
    try {
      const col = await this.getCollection('events');
      
      // Extract custom update mode if passed
      const updateMode = data.updateMode; // 'single' | 'future'
      delete data.updateMode;
      
      const cleanData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));

      // Resolve Church metadata for generating official QR payload
      const churchId = (await this.getChurchId()) || '';
      let churchName = 'Rhema Global Ministries';
      let churchCode = 'RHEMA';
      try {
        const churchDoc = await this.getChurchDoc();
        if (churchDoc) {
          const snap = await churchDoc.get();
          if (snap.exists) {
            const cData = snap.data();
            churchName = cData?.name || cData?.churchName || churchName;
            churchCode = cData?.churchCode || cData?.code || churchCode;
          }
        }
      } catch (err) {
        console.warn('⚠️ [createEvent] Could not fetch church details for QR generation:', err);
      }

      const buildEventQRPayload = (eventId: string, eventTitle: string) => JSON.stringify({
        action: 'Rhema_Attendance',
        churchId,
        churchName,
        churchCode,
        eventId,
        eventName: eventTitle || 'Church Event',
        timestamp: Date.now(),
        type: 'attendance_checkin',
        version: '2.0',
      });
      
      if (cleanData.id) {
        // UPDATING EXISTING
        if (cleanData.recurringGroupId && updateMode === 'future') {
           const allDocs = await col.where('recurringGroupId', '==', cleanData.recurringGroupId).get();
           const docsToUpdate = allDocs.docs.filter(d => (d.data().date || '') >= (cleanData.date as string));

           const BATCH_SIZE = 400;
           for (let i = 0; i < docsToUpdate.length; i += BATCH_SIZE) {
             const chunk = docsToUpdate.slice(i, i + BATCH_SIZE);
             const batch = firestore().batch();
             chunk.forEach(doc => {
               const oldData = doc.data();
               const docRef = col.doc(doc.id);
               // Preserve the occurrence-specific date and endDate
               const updatePayload = { 
                 ...cleanData, 
                 date: oldData.date, 
                 endDate: oldData.endDate || oldData.date,
                 seriesStartDate: oldData.seriesStartDate || cleanData.seriesStartDate,
                 seriesEndDate: oldData.seriesEndDate || cleanData.seriesEndDate,
                 recurringGroupId: cleanData.recurringGroupId,
                 id: doc.id, 
                 updatedAt: FieldValue.serverTimestamp() 
               };
               batch.set(docRef, updatePayload, { merge: true });
             });
             await batch.commit();
           }
           return cleanData.id;
        } else {
           await col.doc(cleanData.id as string).set({ ...cleanData, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
           return cleanData.id;
        }
      } else {
        // CREATING NEW
        const isRecurring = cleanData.recurring && cleanData.recurring !== 'One-time event';
        
        if (isRecurring && !cleanData.recurringGroupId) {
          const groupId = `req_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
          cleanData.recurringGroupId = groupId;
          
          const monthsAhead = (cleanData.recurrenceDuration as number) || 1;
          const explicitEndDateStr = cleanData.endDate as string | undefined;
          const futureDates = this.generateRecurringDates(
            cleanData.date as string, 
            cleanData.recurring as string, 
            monthsAhead,
            explicitEndDateStr
          );

          // Check if single occurrence spans overnight
          let spansOvernight = false;
          if (cleanData.startTime && cleanData.endTime) {
            const getMinutes = (t: string) => {
              try {
                if (t.includes('Z') || t.includes(':')) {
                  const parts = t.replace('Z', '').split(':').map(Number);
                  return (parts[0] || 0) * 60 + (parts[1] || 0);
                }
                return 0;
              } catch { return 0; }
            };
            const sM = getMinutes(cleanData.startTime as string);
            const eM = getMinutes(cleanData.endTime as string);
            if (eM < sM) spansOvernight = true;
          }

          let firstId = '';
          const BATCH_SIZE = 400;
          for (let i = 0; i < futureDates.length; i += BATCH_SIZE) {
            const chunk = futureDates.slice(i, i + BATCH_SIZE);
            const batch = firestore().batch();

            chunk.forEach((dateStr, indexInChunk) => {
              const docRef = col.doc();
              if (i === 0 && indexInChunk === 0) firstId = docRef.id;

              let occurrenceEndDate = dateStr;
              if (spansOvernight) {
                const [cy, cm, cd] = dateStr.split('-').map(Number);
                const nextD = new Date(cy, cm - 1, cd + 1);
                const ny = nextD.getFullYear();
                const nm = String(nextD.getMonth() + 1).padStart(2, '0');
                const nd = String(nextD.getDate()).padStart(2, '0');
                occurrenceEndDate = `${ny}-${nm}-${nd}`;
              }

              const eventTitle = cleanData.titleEn || cleanData.title || cleanData.name || 'Event';
              const occurrenceQr = buildEventQRPayload(docRef.id, String(eventTitle));
              const instanceData = { 
                ...cleanData, 
                id: docRef.id, 
                date: dateStr, 
                endDate: occurrenceEndDate,
                seriesStartDate: cleanData.date,
                seriesEndDate: explicitEndDateStr && explicitEndDateStr > (cleanData.date as string) ? explicitEndDateStr : futureDates[futureDates.length - 1],
                recurringGroupId: groupId,
                occurrenceIndex: i + indexInChunk + 1,
                totalOccurrences: futureDates.length,
                qrPayload: occurrenceQr,
                qrCode: occurrenceQr,
                createdAt: FieldValue.serverTimestamp() 
              };
              batch.set(docRef, instanceData);
            });

            await batch.commit();
          }

          return firstId;
        } else {
          const docRef = col.doc();
          const eventTitle = cleanData.titleEn || cleanData.title || cleanData.name || 'Event';
          const singleQr = buildEventQRPayload(docRef.id, String(eventTitle));
          await docRef.set({ 
            ...cleanData, 
            id: docRef.id,
            qrPayload: singleQr,
            qrCode: singleQr,
            createdAt: FieldValue.serverTimestamp() 
          });
          return docRef.id;
        }
      }
    } catch (e) {
      throw e;
    }
  }

  async deleteEvent(id: string, deleteMode?: 'single' | 'future') {
    try {
      const col = await this.getCollection('events');
      
      if (deleteMode === 'future') {
        const doc = await col.doc(id).get();
        const data = doc.data();
        if (data && data.recurringGroupId) {
          const allDocs = await col.where('recurringGroupId', '==', data.recurringGroupId).get();
          const docsToDelete = allDocs.docs.filter(d => (d.data().date || '') >= data.date);

          const BATCH_SIZE = 400;
          for (let i = 0; i < docsToDelete.length; i += BATCH_SIZE) {
            const chunk = docsToDelete.slice(i, i + BATCH_SIZE);
            const batch = firestore().batch();
            chunk.forEach(d => batch.delete(d.ref));
            await batch.commit();
          }
          return true;
        }
      }
      
      await col.doc(id).delete();
      return true;
    } catch (e) {
      throw e;
    }
  }

  // --- 🔔 Notifications ---

  async getNotificationPrefs(uid: string) {
    try {
      const churchId = await this.getChurchId() || RHEMA_CHURCH_ID;
      const docSnap = await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(uid).get();
      if (docSnap.exists()) {
        return docSnap.data()?.notifications || null;
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  async saveNotificationPrefs(uid: string, prefs: any) {
    try {
      const churchId = await this.getChurchId() || RHEMA_CHURCH_ID;
      await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(uid).set({
        notifications: prefs,
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
      return true;
    } catch (error) {
      return false;
    }
  }

  async createNotificationBroadcast(data: any) {
    try {
      const col = await this.getCollection('broadcasts');
      const docRef = await col.add({ ...data, createdAt: FieldValue.serverTimestamp() });
      return docRef.id;
    } catch (e) {
      throw e;
    }
  }

  // --- 🎉 Celebrations ---

  private mapCelebrationsList(rawItems: any[]): any[] {
    const { parseCelebrationMonthDay } = require('../utils/celebrationDateHelper');
    const normalizeDate = (rawVal: any) => {
      const parsed = parseCelebrationMonthDay(rawVal);
      if (!parsed) return null;
      const y = parsed.year > 0 ? String(parsed.year).padStart(4, '0') : '2000';
      return `${y}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`;
    };

    return (rawItems || []).map((item: any) => {
      const data = typeof item?.data === 'function' ? item.data() : item;
      const docId = item?.id || item?.Id || data?.id || data?.Id;
      const directPhone = data.phone || data.mobile || '';
      const refPhone = data.referencePhone || data.referenceNumber || '';
      // For kids without a personal phone, use the parent reference phone as the effective contact
      const effectivePhone = directPhone || refPhone;
      return {
        ...data,
        Id: docId,
        Name: data.name || (data.firstName ? data.firstName + ' ' + (data.lastName || '') : 'Unknown'),
        Phone: effectivePhone,
        directPhone,
        referencePhone: refPhone,
        isReferencePhone: !directPhone && !!refPhone,
        Birthdate: normalizeDate(data.Birthdate || data.dob || data.birthdate || data.dateOfBirth || data.birthday),
        allBirthdates: [normalizeDate(data.Birthdate), normalizeDate(data.dob), normalizeDate(data.birthdate), normalizeDate(data.dateOfBirth), normalizeDate(data.birthday)].filter(Boolean),
        Anniversary_Date__c: normalizeDate(data.Anniversary_Date__c || data.anniversaryDate || data.marriageDate || data.weddingAnniversary || data.anniversary),
        Baptism_Date__c: normalizeDate(data.Baptism_Date__c || data.baptismDate || data.baptism),
        Gender__c: data.gender || data.Gender__c,
        AccountId: data.accountId || data.familyId || docId,
        ProfilePhoto: data.profilePhoto || data.photoURL || data.photoUrl || data.profileImageUrl || null,
      };
    });
  }

  getCachedCelebrationsSync(churchId?: string): any[] | null {
    const targetKey = churchId || this.churchId || RHEMA_CHURCH_ID;
    const cached = this._celebrationsCache.get(targetKey);
    if (cached && cached.list.length > 0 && Date.now() - cached.ts < 5 * 60_000) {
      return cached.list;
    }
    const membersSync = this.getCachedMembersSync(targetKey);
    if (membersSync && membersSync.length > 0) {
      const mapped = this.mapCelebrationsList(membersSync);
      this._celebrationsCache.set(targetKey, { ts: Date.now(), list: mapped });
      return mapped;
    }
    return null;
  }

  async getAllCelebrations(
    churchIdOverride?: string,
    options?: { source?: 'default' | 'cache' | 'server' }
  ): Promise<any[]> {
    const churchKey = churchIdOverride || (await this.getChurchId()) || RHEMA_CHURCH_ID;
    const cached = this._celebrationsCache.get(churchKey);
    if (options?.source !== 'server' && cached && Date.now() - cached.ts < 5 * 60_000) {
      return cached.list;
    }

    // Fast path: reuse freshly pre-warmed member cache or in-flight member fetch
    const membersCached = this._allMembersCache.get(churchKey);
    if (options?.source !== 'server' && membersCached && membersCached.list.length > 0 && Date.now() - membersCached.ts < 5 * 60_000) {
      const mapped = this.mapCelebrationsList(membersCached.list);
      this._celebrationsCache.set(churchKey, { ts: Date.now(), list: mapped });
      return mapped;
    }

    const col = firestore().collection(RHEMA_ROOT_COLLECTION).doc(churchKey).collection('members');

    if (options?.source === 'cache') {
      try {
        const snap = await col.get({ source: 'cache' } as any);
        if (!snap.docs.length) return [];
        const mapped = this.mapCelebrationsList(snap.docs);
        if (mapped.length > 0) {
          this._celebrationsCache.set(churchKey, { ts: Date.now(), list: mapped });
        }
        return mapped;
      } catch {
        return [];
      }
    }

    const existingPromise = this._celebrationsInFlight.get(churchKey);
    if (existingPromise) {
      return existingPromise;
    }

    const inFlightMembers = this._allMembersInFlight.get(churchKey);
    if (inFlightMembers) {
      const joinedPromise = inFlightMembers
        .then((memberList) => {
          const mapped = this.mapCelebrationsList(memberList);
          this._celebrationsCache.set(churchKey, { ts: Date.now(), list: mapped });
          return mapped;
        })
        .catch(async () => {
          const snapshot = await col.get();
          const mapped = this.mapCelebrationsList(snapshot.docs);
          this._celebrationsCache.set(churchKey, { ts: Date.now(), list: mapped });
          return mapped;
        })
        .finally(() => {
          this._celebrationsInFlight.delete(churchKey);
        });
      this._celebrationsInFlight.set(churchKey, joinedPromise);
      return joinedPromise;
    }

    const fetchPromise = (async () => {
      try {
        const snapshot = await col.get();
        const mapped = this.mapCelebrationsList(snapshot.docs);
        this._celebrationsCache.set(churchKey, { ts: Date.now(), list: mapped });
        return mapped;
      } catch (e) {
        console.error('Error fetching celebrations:', e);
        return [];
      } finally {
        this._celebrationsInFlight.delete(churchKey);
      }
    })();

    this._celebrationsInFlight.set(churchKey, fetchPromise);
    return fetchPromise;
  }

  async getTodayBirthdays() {
    try {
      const all = await this.getAllCelebrations();
      const today = new Date();
      const m = today.getMonth() + 1;
      const d = today.getDate();
      
      return all.filter(c => {
        if (!c.dob) return false;
        const parts = c.dob.split('-');
        if (parts.length < 3) return false;
        let month, day;
        if (parts[0].length === 4) { // YYYY-MM-DD
          month = parseInt(parts[1], 10);
          day = parseInt(parts[2], 10);
        } else { // DD-MM-YYYY
          day = parseInt(parts[0], 10);
          month = parseInt(parts[1], 10);
        }
        return month === m && day === d;
      });
    } catch (e) {
      return [];
    }
  }

  async getTodayAnniversaries() {
    try {
      const all = await this.getAllCelebrations();
      const today = new Date();
      const m = today.getMonth() + 1;
      const d = today.getDate();

      return all.filter(c => {
        if (!c.anniversaryDate) return false;
        const parts = c.anniversaryDate.split('-');
        if (parts.length < 3) return false;
        let month, day;
        if (parts[0].length === 4) { // YYYY-MM-DD
          month = parseInt(parts[1], 10);
          day = parseInt(parts[2], 10);
        } else { // DD-MM-YYYY
          day = parseInt(parts[0], 10);
          month = parseInt(parts[1], 10);
        }
        return month === m && day === d;
      });
    } catch (e) {
      return [];
    }
  }

  async sendPersonalGreeting(contactId: string, phone: string, title: string, body: string, type: string) {
    try {
      const dateStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
      // Write to church-scoped broadcasts (not root)
      const col = await this.getCollection('broadcasts');
      await col.add({
        contactId,
        targetPhone: phone,
        title,
        content: body,
        date: dateStr,
        type: type,
        createdAt: FieldValue.serverTimestamp()
      });
      return true;
    } catch (e) {
      console.error('Error sending personal greeting:', e);
      return false;
    }
  }


  async getPastorEvents(options?: { source?: 'default' | 'cache' | 'server' }): Promise<any[]> {
    try {
      const col = await this.getCollection('pastorEvents');
      const getOpts = options?.source && options.source !== 'default'
        ? ({ source: options.source } as any)
        : undefined;
      const snapshot = getOpts ? await col.get(getOpts) : await col.get();
      return snapshot.docs.map((doc: any) => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (e) {
      if (options?.source === 'cache') return [];
      console.error('Error fetching pastor events:', e);
      return [];
    }
  }

  async createPastorEvent(payload: any): Promise<{ success: boolean; id?: string }> {
    try {
      const col = await this.getCollection('pastorEvents');
      const docRef = await col.add({
        ...payload,
        createdAt: FieldValue.serverTimestamp()
      });
      return { success: true, id: docRef.id };
    } catch (e) {
      console.error('Error creating pastor event:', e);
      return { success: false };
    }
  }

  async updatePastorEvent(eventId: string, payload: any): Promise<{ success: boolean }> {
    try {
      const col = await this.getCollection('pastorEvents');
      await col.doc(eventId).update({
        ...payload,
        updatedAt: FieldValue.serverTimestamp()
      });
      return { success: true };
    } catch (e) {
      console.error('Error updating pastor event:', e);
      return { success: false };
    }
  }

  async deletePastorEvent(eventId: string): Promise<{ success: boolean }> {
    try {
      const col = await this.getCollection('pastorEvents');
      await col.doc(eventId).delete();
      return { success: true };
    } catch (e) {
      console.error('Error deleting pastor event:', e);
      return { success: false };
    }
  }

  async scanForDuplicateMembers(): Promise<any[]> {
    try {
      console.log('Scanning for duplicate members across all churches...');
      const snapshot = await firestore().collectionGroup('members').get({ source: 'server' });
      const phoneMap: Record<string, any[]> = {};
      
      snapshot.forEach(doc => {
        const data = doc.data();
        let phone = data.phone || data.mobile || '';
        phone = phone.replace(/\D/g, ''); // strip non-digits
        
        // Use last 10 digits as the unique identifier for grouping
        if (phone.length >= 10) {
          const last10 = phone.slice(-10);
          if (!phoneMap[last10]) {
            phoneMap[last10] = [];
          }
          phoneMap[last10].push({
            id: doc.id,
            churchId: doc.ref.parent.parent?.id,
            name: data.name || data.firstName || 'Unknown',
            phone: data.phone || data.mobile || '',
            userType: data.userType || 'Member',
            createdAt: data.createdAt ? new Date(data.createdAt).toLocaleDateString() : 'Unknown'
          });
        }
      });
      
      // Filter out those with only 1 document
      const duplicates = Object.keys(phoneMap)
        .filter(phone => phoneMap[phone].length > 1)
        .map(phone => ({
          phone,
          documents: phoneMap[phone]
        }));
        
      return duplicates;
    } catch (error) {
      console.error('Error scanning for duplicate members:', error);
      return [];
    }
  }

  async deleteDuplicateMember(churchId: string, docId: string): Promise<boolean> {
    try {
      if (!churchId || !docId) return false;
      await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(docId).delete();
      return true;
    } catch (error) {
      console.error('Error deleting duplicate member:', error);
      return false;
    }
  }

  async query(soql: string): Promise<any> { return null; }
  extractYoutubeId(url: string): string { return url; }
  async getEventMetadata(eventId: string): Promise<any> { return null; }

  async getCustomEventTypes(): Promise<{ label: string; value: string }[]> {
    try {
      const churchDoc = await this.getChurchDoc();
      if (!churchDoc) return [];
      const snap = await churchDoc.get();
      const data = snap.data();
      if (Array.isArray(data?.customEventTypes)) {
        return data.customEventTypes.map((item: any) => 
          typeof item === 'string' ? { label: item, value: item } : item
        );
      }
      return [];
    } catch (e) {
      console.warn('Error fetching custom event types:', e);
      return [];
    }
  }

  async saveCustomEventType(newType: { label: string; value: string } | string): Promise<void> {
    try {
      const churchDoc = await this.getChurchDoc();
      if (!churchDoc) return;
      const { FieldValue } = require('@react-native-firebase/firestore');
      const itemToSave = typeof newType === 'string' ? { label: newType, value: newType } : newType;
      await churchDoc.set({
        customEventTypes: FieldValue.arrayUnion(itemToSave)
      }, { merge: true });
    } catch (e) {
      console.warn('Error saving custom event type:', e);
    }
  }

  async getDashboardStats(): Promise<any> { return { members: 0, promises: 0 }; }

  async searchMembers(query: string): Promise<any[]> {
    try {
      const col = await this.getCollection('members');
      const snapshot = await col.get();
      const lowerQuery = query.toLowerCase();
      
      const results: any[] = [];
      snapshot.forEach((doc: any) => {
        const data = doc.data();
        const name = (data.name || data.firstName || '').toLowerCase();
        const phone = (data.phone || data.mobile || '').toLowerCase();
        
        if (name.includes(lowerQuery) || phone.includes(lowerQuery)) {
          results.push({
            id: doc.id,
            name: data.name || data.firstName || 'Unknown',
            phone: data.phone || data.mobile || '',
            ...data
          });
        }
      });
      
      return results;
    } catch (error) {
      console.error('Error in searchMembers:', error);
      return [];
    }
  }

  // --- 📝 Attendance ---

  async createAttendanceRequest(data: { title: string; date: string; description?: string; startTime?: string; endTime?: string }) {
    try {
      const col = await this.getCollection('attendanceRequests');
      const docRef = await col.add({
        ...data,
        createdAt: firestore.FieldValue.serverTimestamp(),
        status: 'Active'
      });
      return docRef.id;
    } catch (e) {
      console.error('Error creating attendance request:', e);
      throw e;
    }
  }

  async updateAttendanceRequest(requestId: string, data: { title: string; date: string; description?: string; startTime?: string; endTime?: string }) {
    try {
      const col = await this.getCollection('attendanceRequests');
      await col.doc(requestId).update(data);
      return true;
    } catch (e) {
      console.error('Error updating attendance request:', e);
      throw e;
    }
  }

  async getAttendanceRequests() {
    try {
      const col = await this.getCollection('attendanceRequests');
      const snapshot = await col.orderBy('createdAt', 'desc').get();
      return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      console.error('Error fetching attendance requests:', e);
      return [];
    }
  }

  async deleteAttendanceRequest(requestId: string) {
    try {
      const col = await this.getCollection('attendanceRequests');
      await col.doc(requestId).delete();
      return true;
    } catch (e) {
      console.error('Error deleting attendance request:', e);
      throw e;
    }
  }

  async submitAttendanceResponse(requestId: string, memberId: string, memberName: string, response: 'Yes' | 'No', reason?: string) {
    try {
      const col = await this.getCollection('attendanceRequests');
      const requestRef = col.doc(requestId);
      const responsesCol = requestRef.collection('responses');
      
      // Update or set the response for this member
      await responsesCol.doc(memberId).set({
        memberId,
        memberName,
        response,
        reason: reason || null,
        submittedAt: firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      
      return true;
    } catch (e) {
      console.error('Error submitting attendance response:', e);
      throw e;
    }
  }

  async getAttendanceResponses(requestId: string) {
    try {
      const col = await this.getCollection('attendanceRequests');
      const responsesCol = col.doc(requestId).collection('responses');
      const snapshot = await responsesCol.get();
      return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      console.error('Error fetching attendance responses:', e);
      return [];
    }
  }

  async getMemberAttendanceResponse(requestId: string, memberId: string) {
    try {
      const col = await this.getCollection('attendanceRequests');
      const responseDoc = await col.doc(requestId).collection('responses').doc(memberId).get();
      if (responseDoc.data() !== undefined) {
        return { id: responseDoc.id, ...responseDoc.data() };
      }
      return null;
    } catch (e) {
      console.error('Error fetching member attendance response:', e);
      return null;
    }
  }

  async getActiveAttendanceRequest() {
    try {
      const col = await this.getCollection('attendanceRequests');
      // Get the most recent active request
      const snapshot = await col.where('status', '==', 'Active').orderBy('createdAt', 'desc').limit(1).get();
      
      if (snapshot.empty) return null;
      
      const doc = snapshot.docs[0];
      return { id: doc.id, ...doc.data() };
    } catch (e) {
      console.error('Error fetching active attendance request:', e);
      return null;
    }
  }

  async listenActiveAttendanceRequest(callback: (request: any) => void) {
    try {
      const col = await this.getCollection('attendanceRequests');
      return col.where('status', '==', 'Active').orderBy('createdAt', 'desc').limit(1).onSnapshot(snapshot => {
        if (snapshot && snapshot.docs && !snapshot.empty) {
          callback({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
        } else {
          callback(null);
        }
      }, (error: any) => {
        console.error('Active request snapshot error:', error);
        callback(null);
      });
    } catch (e) {
      console.error('Error listening to active attendance request:', e);
      return () => {};
    }
  }

  async listenAttendanceResponses(requestId: string, callback: (responses: any[]) => void) {
    try {
      const col = await this.getCollection('attendanceRequests');
      return col.doc(requestId).collection('responses').onSnapshot(snapshot => {
        if (!snapshot || !snapshot.docs) {
          callback([]);
          return;
        }
        const data = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
        callback(data);
      }, (error: any) => {
        console.error('Responses snapshot error:', error);
        callback([]);
      });
    } catch (e) {
      console.error('Error listening to attendance responses:', e);
      return () => {};
    }
  }

  // ─── AI Ministry Tools ────────────────────────────────────────────────────

  async saveAISermon(data: {
    category: string;
    topic: string;
    language: string;
    generatedSermonText: string;
    status: string;
    title?: string;
    bibleRef?: string;
  }) {
    try {
      const churchId = await this.getChurchId();
      if (!churchId) return;
      const db = firestore();

      let title = data.title;
      let bibleRef = data.bibleRef;
      if (!title && data.generatedSermonText) {
        const titleMatch = data.generatedSermonText.match(/^#\s*(?:Sermon:\s*)?(.*)$/m);
        if (titleMatch) title = titleMatch[1].replace(/[*_#]/g, '').trim();
      }
      if (!bibleRef && data.generatedSermonText) {
        const refMatch = data.generatedSermonText.match(/^[|•\-\*]?\s*\*\*([^*]+)\*\*/m);
        if (refMatch) bibleRef = refMatch[1].replace(/\|.*$/, '').trim();
      }

      await db
        .collection('Rhema Church')
        .doc(churchId)
        .collection('aiSermons')
        .add({
          ...data,
          title: title || data.topic || 'Sermon',
          bibleRef: bibleRef || '',
          createdAt: FieldValue.serverTimestamp(),
        });
    } catch (e) {
      console.error('saveAISermon error:', e);
    }
  }

  async getAISermons(churchIdParam?: string): Promise<any[]> {
    try {
      const churchId = churchIdParam || await this.getChurchId();
      if (!churchId) throw new Error('Church ID not found. Please select an active church.');
      const db = firestore();

      try {
        const snapshot = await db
          .collection('Rhema Church')
          .doc(churchId)
          .collection('aiSermons')
          .orderBy('createdAt', 'desc')
          .get();
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      } catch (orderErr) {
        // Fallback without orderBy if index is still building or missing
        const snapshot = await db
          .collection('Rhema Church')
          .doc(churchId)
          .collection('aiSermons')
          .get();
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        return docs.sort((a: any, b: any) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
          return tB - tA;
        });
      }
    } catch (e) {
      console.error('getAISermons error:', e);
      throw e;
    }
  }

  async updateAISermon(
    sermonId: string,
    data: Partial<{ generatedSermonText: string; topic: string; title: string; bibleRef: string; language: string }>,
    churchIdParam?: string
  ): Promise<void> {
    try {
      const churchId = churchIdParam || await this.getChurchId();
      if (!churchId || !sermonId) return;
      const db = firestore();
      await db
        .collection('Rhema Church')
        .doc(churchId)
        .collection('aiSermons')
        .doc(sermonId)
        .update({
          ...data,
          updatedAt: FieldValue.serverTimestamp(),
        });
    } catch (e) {
      console.error('updateAISermon error:', e);
      throw e;
    }
  }

  async deleteAISermon(sermonId: string, churchIdParam?: string): Promise<void> {
    try {
      const churchId = churchIdParam || await this.getChurchId();
      if (!churchId || !sermonId) return;
      const db = firestore();
      await db
        .collection('Rhema Church')
        .doc(churchId)
        .collection('aiSermons')
        .doc(sermonId)
        .delete();
    } catch (e) {
      console.error('deleteAISermon error:', e);
      throw e;
    }
  }

  async saveAIContent(data: {
    contentType: string;
    topic: string;
    language: string;
    designStyle: string;
    orientation?: string;
    speaker?: string;
    location?: string;
    dateText?: string;
    timeText?: string;
    header?: string;
    contactNumber?: string;
    socialMedia?: string;
    bibleVerse?: string;
    verseReference?: string;
    color?: string;
    prompt: string;
    imageUrl: string;
    status: string;
  }) {
    try {
      const churchId = await this.getChurchId();
      if (!churchId) return;
      const db = firestore();
      await db
        .collection('Rhema Church')
        .doc(churchId)
        .collection('aiContent')
        .add({ ...data, createdAt: FieldValue.serverTimestamp() });
    } catch (e) {
      console.error('saveAIContent error:', e);
    }
  }

  async getAIContent(churchIdParam?: string): Promise<any[]> {
    try {
      const churchId = churchIdParam || await this.getChurchId();
      if (!churchId) return [];
      const db = firestore();
      const snapshot = await db
        .collection('Rhema Church')
        .doc(churchId)
        .collection('aiContent')
        .get();
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      return docs.sort((a: any, b: any) => {
        const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
        const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
        return tB - tA;
      });
    } catch (e) {
      console.error('getAIContent error:', e);
      return [];
    }
  }

  async deleteAIContent(contentId: string, churchIdParam?: string): Promise<void> {
    try {
      const churchId = churchIdParam || await this.getChurchId();
      if (!churchId || !contentId) return;
      const db = firestore();
      await db
        .collection('Rhema Church')
        .doc(churchId)
        .collection('aiContent')
        .doc(contentId)
        .delete();
    } catch (e) {
      console.error('deleteAIContent error:', e);
      throw e;
    }
  }

  // ── Baptism Requests & Approval Management ──

  async createBaptismRequest(churchId: string, data: {
    memberId: string;
    memberName: string;
    memberPhone: string;
    churchName?: string;
    dob?: string;
    age?: number | string;
    gender?: string;
    address?: string;
    previousBaptism?: boolean | string;
    reason: string;
    preferredDate?: string;
    additionalNotes?: string;
  }): Promise<{ success: boolean; id?: string; error?: string }> {
    try {
      const db = firestore();
      const churchRef = db.collection('Rhema Church').doc(churchId);
      const col = churchRef.collection('baptism_requests');
      
      const newDoc = {
        ...data,
        churchId,
        status: 'pending',
        adminRemarks: '',
        confirmedDate: '',
        confirmedTime: '',
        confirmedLocation: '',
        history: [
          {
            status: 'pending',
            note: 'Baptism request submitted by member',
            changedBy: data.memberName,
            timestamp: new Date().toISOString()
          }
        ],
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      };

      const docRef = await col.add(newDoc);

      const formattedPrefDate = data.preferredDate ? formatDateDisplay(data.preferredDate) : 'upcoming schedule';

      // 1. Direct in-app notification doc for admins
      try {
        const notifData = {
          type: 'baptism_request_admin',
          title: `💧 New Baptism Request: ${data.memberName}`,
          body: `${data.memberName} (${data.memberPhone}) has submitted a baptism request for ${formattedPrefDate}.`,
          memberName: data.memberName,
          memberPhone: data.memberPhone,
          requestId: docRef.id,
          read: false,
          createdAt: FieldValue.serverTimestamp()
        };
        await churchRef.collection('notifications').add(notifData);
      } catch (err) {
        console.warn('Could not write admin baptism notification:', err);
      }

      console.log('💧 [createBaptismRequest] Successfully created baptism request & admin notification:', docRef.id);

      return { success: true, id: docRef.id };
    } catch (e: any) {
      console.error('createBaptismRequest error:', e);
      return { success: false, error: e.message || 'Failed to submit baptism request' };
    }
  }

  async getMemberBaptismRequests(churchId: string, memberId: string, phone?: string): Promise<BaptismRequest[]> {
    try {
      if (!churchId) return [];
      const db = firestore();
      const col = db.collection(RHEMA_ROOT_COLLECTION).doc(churchId).collection('baptism_requests');
      const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);

      const queries: Promise<any>[] = [];
      if (memberId) {
        queries.push(col.where('memberId', '==', memberId).limit(25).get().catch(() => null));
      }
      if (cleanPhone && cleanPhone.length === 10) {
        const formats = Array.from(new Set([cleanPhone, `+91${cleanPhone}`, `91${cleanPhone}`, `0${cleanPhone}`, phone?.trim()].filter(Boolean))).slice(0, 10);
        if (formats.length > 0) {
          queries.push(col.where('memberPhone', 'in', formats).limit(25).get().catch(() => null));
        }
      }

      const byId = new Map<string, BaptismRequest>();
      const results = await Promise.all(queries);
      results.forEach((snap) => {
        if (!snap?.docs) return;
        snap.docs.forEach((doc: any) => {
          byId.set(doc.id, { ...doc.data(), id: doc.id } as BaptismRequest);
        });
      });

      return Array.from(byId.values()).sort((a, b) => {
        const tA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (new Date(a.createdAt || 0).getTime());
        const tB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (new Date(b.createdAt || 0).getTime());
        return tB - tA;
      });
    } catch (e) {
      console.error('getMemberBaptismRequests error:', e);
      return [];
    }
  }

  async getChurchBaptismRequests(churchId: string): Promise<BaptismRequest[]> {
    try {
      if (!churchId) return [];
      const db = firestore();
      const snap = await db.collection(RHEMA_ROOT_COLLECTION).doc(churchId).collection('baptism_requests').get();
      const list: BaptismRequest[] = snap.docs.map(doc => ({
        ...doc.data(),
        id: doc.id
      } as BaptismRequest));

      return list.sort((a, b) => {
        const tA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (new Date(a.createdAt || 0).getTime());
        const tB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (new Date(b.createdAt || 0).getTime());
        return tB - tA;
      });
    } catch (e) {
      console.error('getChurchBaptismRequests error:', e);
      return [];
    }
  }

  async updateBaptismRequest(
    churchId: string, 
    requestId: string, 
    updates: {
      status?: 'pending' | 'under_review' | 'approved' | 'rejected' | 'completed';
      adminRemarks?: string;
      confirmedDate?: string;
      confirmedTime?: string;
      confirmedLocation?: string;
      historyNote?: string;
    }, 
    adminName: string = 'Admin'
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const db = firestore();
      const docRef = db.collection(RHEMA_ROOT_COLLECTION).doc(churchId).collection('baptism_requests').doc(requestId);
      const snap = await docRef.get();
      if (!snap.exists) {
        return { success: false, error: 'Request not found' };
      }
      const existing = snap.data() || {};
      const newStatus = updates.status || existing.status || 'pending';

      const historyEntry: BaptismHistoryItem = {
        status: newStatus,
        note: updates.historyNote || (
          newStatus === 'approved' 
            ? `Approved by ${adminName}${updates.confirmedDate ? ` for ${formatDateDisplay(updates.confirmedDate)}` : ''}`
            : newStatus === 'rejected'
            ? `Rejected by ${adminName}${updates.adminRemarks ? `: ${updates.adminRemarks}` : ''}`
            : newStatus === 'completed'
            ? `Marked Completed by ${adminName}`
            : newStatus === 'under_review'
            ? `Marked Under Review by ${adminName}`
            : `Updated by ${adminName}`
        ),
        changedBy: adminName,
        timestamp: new Date().toISOString()
      };

      const existingHistory: BaptismHistoryItem[] = Array.isArray(existing.history) ? existing.history : [];
      const updatedHistory = [...existingHistory, historyEntry];

      const updatePayload: any = {
        ...updates,
        history: updatedHistory,
        updatedAt: FieldValue.serverTimestamp()
      };
      delete updatePayload.historyNote;

      await docRef.update(updatePayload);

      // Notify Member of status change / schedule update
      const memberPhone = existing.memberPhone;
      const memberId = existing.memberId;
      const memberName = existing.memberName;
      
      let notifTitle = `💧 Baptism Request Update`;
      let notifBody = `Your baptism request status is now: ${newStatus.toUpperCase().replace('_', ' ')}.`;
      
      const formattedConfirmedDate = updates.confirmedDate ? formatDateDisplay(updates.confirmedDate) : '';

      if (newStatus === 'approved') {
        notifTitle = `🎉 Baptism Request Approved!`;
        notifBody = `Congratulations ${memberName}! Your baptism has been approved.${formattedConfirmedDate ? ` Scheduled for ${formattedConfirmedDate}${updates.confirmedTime ? ` at ${updates.confirmedTime}` : ''}${updates.confirmedLocation ? ` at ${updates.confirmedLocation}` : ''}.` : ''}`;
      } else if (newStatus === 'rejected') {
        notifTitle = `Baptism Request Update`;
        notifBody = `Your baptism request status has been updated to rejected.${updates.adminRemarks ? ` Note: ${updates.adminRemarks}` : ''}`;
      } else if (newStatus === 'completed') {
        notifTitle = `✝️ Baptism Completed!`;
        notifBody = `Praise the Lord! Your baptism record has been marked as completed. God bless your spiritual walk!`;
      } else if (newStatus === 'under_review') {
        notifTitle = `💧 Baptism Request Under Review`;
        notifBody = `Your baptism request is currently being reviewed by the pastoral team.`;
      }

      // 1. Direct in-app notification doc in church notifications collection
      try {
        const notifData = {
          type: 'baptism_request_member',
          title: notifTitle,
          body: notifBody,
          targetMemberId: memberId,
          targetPhone: memberPhone,
          status: newStatus,
          requestId: requestId,
          confirmedDate: updates.confirmedDate || existing.confirmedDate || '',
          confirmedTime: updates.confirmedTime || existing.confirmedTime || '',
          confirmedLocation: updates.confirmedLocation || existing.confirmedLocation || '',
          adminRemarks: updates.adminRemarks || existing.adminRemarks || '',
          read: false,
          createdAt: FieldValue.serverTimestamp()
        };
        await db.collection(RHEMA_ROOT_COLLECTION).doc(churchId).collection('notifications').add(notifData);
      } catch (err) {
        console.warn('Could not write member baptism notification doc:', err);
      }

      // 2. Broadcast push targeted to member's phone
      if (memberPhone || memberId) {
        try {
          const bcastData = {
            title: notifTitle,
            content: notifBody,
            type: 'baptism_request_member',
            requestId: requestId,
            targetPhone: memberPhone || '',
            targetMemberId: memberId || '',
            createdAt: FieldValue.serverTimestamp()
          };
          await db.collection(RHEMA_ROOT_COLLECTION).doc(churchId).collection('broadcasts').add(bcastData);
        } catch (bErr) {
          console.warn('Could not trigger member baptism push broadcast:', bErr);
        }
      }

      return { success: true };
    } catch (e: any) {
      console.error('updateBaptismRequest error:', e);
      return { success: false, error: e.message || 'Failed to update baptism request' };
    }
  }

  async deleteBaptismRequest(churchId: string, requestId: string): Promise<{ success: boolean; error?: string }> {
    try {
      if (!churchId || !requestId) {
        return { success: false, error: 'Missing churchId or requestId' };
      }
      const db = firestore();
      await db.collection(RHEMA_ROOT_COLLECTION).doc(churchId).collection('baptism_requests').doc(requestId).delete().catch(() => {});
      return { success: true };
    } catch (e: any) {
      console.error('deleteBaptismRequest error:', e);
      return { success: false, error: e.message || 'Failed to delete baptism request' };
    }
  }

  // ─── REGISTRATION APPROVALS WORKFLOW ───

  async getRegistrationRequest(churchId: string, phone: string): Promise<RegistrationRequest | null> {
    try {
      const rawDigits = phone.replace(/\D/g, '');
      const docId = rawDigits.slice(-10);
      if (!docId) return null;
      const docRef = firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('registration_requests')
        .doc(docId);
      const doc = await docRef.get();
      if (doc.exists()) {
        const reqObj = { id: doc.id, ...doc.data() } as RegistrationRequest;
        if (isEmptyGhostRegistrationRequest(reqObj)) {
          docRef.delete().catch(() => {});
          return null;
        }
        return reqObj;
      }
      return null;
    } catch (e) {
      console.warn('getRegistrationRequest error:', e);
      return null;
    }
  }

  async createOrUpdateRegistrationRequest(churchId: string, data: any): Promise<{ success: boolean; id: string; error?: string }> {
    try {
      const rawDigits = (data.phone || '').replace(/\D/g, '');
      const docId = rawDigits.slice(-10);
      if (!docId) throw new Error('Valid 10-digit phone number is required');

      const fullName = (data.fullName || `${data.firstName || ''} ${data.lastName || ''}`).trim();
      const villageOrCity = data.city || data.village || '';
      const payload: any = {
        ...data,
        id: docId,
        phone: data.phone,
        fullName,
        city: villageOrCity,
        village: villageOrCity,
        gender: data.gender || '',
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        churchId,
      };
      // Remove any previous rejection & push deduplication markers when (re-)applying
      payload.rejectionReason = firestore.FieldValue.delete();
      payload.reviewedByUid = firestore.FieldValue.delete();
      payload.reviewedByName = firestore.FieldValue.delete();
      payload.reviewedAt = firestore.FieldValue.delete();
      payload.adminPushSent = firestore.FieldValue.delete();
      payload.adminPushSentAt = firestore.FieldValue.delete();
      payload.adminPushClaimAt = firestore.FieldValue.delete();
      payload.lastNotifiedStatus = firestore.FieldValue.delete();
      payload.lastNotifiedStatusAt = firestore.FieldValue.delete();
      payload.statusNotifyClaimStatus = firestore.FieldValue.delete();
      payload.statusNotifyClaimAt = firestore.FieldValue.delete();

      await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('registration_requests')
        .doc(docId)
        .set(this.omitUndefinedFields(payload), { merge: true });

      this.contactExistsCache.clear();
      return { success: true, id: docId };
    } catch (e: any) {
      console.error('createOrUpdateRegistrationRequest error:', e);
      return { success: false, id: '', error: e.message || 'Failed to submit registration' };
    }
  }

  async getRegistrationRequests(churchId: string, status?: 'pending' | 'rejected' | 'approved' | 'all'): Promise<RegistrationRequest[]> {
    try {
      let query: any = firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('registration_requests');

      if (status && status !== 'all') {
        query = query.where('status', '==', status);
      }

      const snap = await query.get();
      const list: RegistrationRequest[] = [];
      snap.docs.forEach((d: any) => {
        const reqObj = { id: d.id, ...d.data() } as RegistrationRequest;
        if (isEmptyGhostRegistrationRequest(reqObj)) {
          d.ref.delete().catch(() => {});
          return;
        }
        list.push(reqObj);
      });
      return list.sort((a: any, b: any) => {
        const tA = new Date(a.createdAt || 0).getTime();
        const tB = new Date(b.createdAt || 0).getTime();
        return tB - tA;
      });
    } catch (e) {
      console.error('getRegistrationRequests error:', e);
      return [];
    }
  }

  subscribeToRegistrationRequests(
    churchId: string, 
    status: 'pending' | 'rejected' | 'all', 
    callback: (requests: RegistrationRequest[]) => void
  ): () => void {
    try {
      let query: any = firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('registration_requests');

      if (status !== 'all') {
        query = query.where('status', '==', status);
      }

      return query.onSnapshot(
        (snap: any) => {
          if (!snap) {
            callback([]);
            return;
          }
          const list: RegistrationRequest[] = [];
          snap.docs.forEach((d: any) => {
            const reqObj = { id: d.id, ...d.data() } as RegistrationRequest;
            if (isEmptyGhostRegistrationRequest(reqObj)) {
              d.ref.delete().catch(() => {});
              return;
            }
            list.push(reqObj);
          });
          list.sort((a: any, b: any) => {
            const tA = new Date(a.createdAt || 0).getTime();
            const tB = new Date(b.createdAt || 0).getTime();
            return tB - tA;
          });
          callback(list);
        },
        (err: any) => {
          console.warn('subscribeToRegistrationRequests listener error:', err);
          callback([]);
        }
      );
    } catch (e) {
      console.warn('subscribeToRegistrationRequests setup error:', e);
      return () => {};
    }
  }

  subscribeToPendingRegistrationsCount(churchId: string, callback: (count: number) => void): () => void {
    try {
      return firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('registration_requests')
        .where('status', '==', 'pending')
        .onSnapshot(
          (snap: any) => {
            callback(snap ? snap.docs.length : 0);
          },
          (err: any) => {
            console.warn('subscribeToPendingRegistrationsCount error:', err);
            callback(0);
          }
        );
    } catch (e) {
      return () => {};
    }
  }

  subscribeToRegistrationRequest(
    churchId: string, 
    phone: string, 
    callback: (request: RegistrationRequest | null) => void
  ): () => void {
    try {
      const rawDigits = phone.replace(/\D/g, '');
      const docId = rawDigits.slice(-10);
      if (!docId) {
        callback(null);
        return () => {};
      }

      return firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('registration_requests')
        .doc(docId)
        .onSnapshot(
          (snap: any) => {
            if (snap && snap.exists()) {
              const reqObj = { id: snap.id, ...snap.data() } as RegistrationRequest;
              if (isEmptyGhostRegistrationRequest(reqObj)) {
                snap.ref.delete().catch(() => {});
                callback(null);
              } else {
                callback(reqObj);
              }
            } else {
              callback(null);
            }
          },
          (err: any) => {
            console.warn('subscribeToRegistrationRequest error:', err);
            callback(null);
          }
        );
    } catch (e) {
      return () => {};
    }
  }

  private omitUndefinedFields<T>(value: T): T {
    return omitUndefinedFields(value);
  }

  async approveRegistrationRequest(
    churchId: string, 
    requestId: string, 
    adminUid?: string, 
    adminName?: string
  ): Promise<{ success: boolean; memberId?: string; error?: string }> {
    try {
      const effectiveChurchId = String(churchId || '').trim() || (await this.getChurchId()) || RHEMA_CHURCH_ID;
      const docRef = firestore()
        .collection('Rhema Church')
        .doc(effectiveChurchId)
        .collection('registration_requests')
        .doc(requestId);

      const snap = await docRef.get();
      if (!snap.exists()) {
        return { success: false, error: 'Registration request not found' };
      }

      const reqData = (snap.data() || {}) as RegistrationRequest;
      const resolvedChurchId = String(effectiveChurchId || reqData.churchId || RHEMA_CHURCH_ID).trim() || RHEMA_CHURCH_ID;
      const targetMemberId = String(reqData.authUid || requestId || '').trim() || requestId;
      const fullName =
        (reqData.fullName || `${reqData.firstName || ''} ${reqData.lastName || ''}`).trim() || 'Member';
      const fallbackPhone = reqData.phone || (normalizePhone10(requestId) ? requestId : '') || '';

      // Create official member in members subcollection
      const newMemberDoc: any = {
        id: targetMemberId,
        firstName: reqData.firstName || '',
        lastName: reqData.lastName || '',
        name: fullName,
        phone: fallbackPhone,
        email: reqData.email || '',
        gender: reqData.gender || 'Male',
        dob: reqData.dob || '',
        maritalStatus: reqData.maritalStatus || 'Single',
        anniversaryDate: reqData.anniversaryDate || '',
        numberOfChildren: reqData.numberOfChildren || '',
        baptized: reqData.baptized || 'No',
        baptismDate: reqData.baptismDate || '',
        baptismChurch: reqData.baptismChurch || '',
        churchName: reqData.churchName || '',
        street: reqData.street || '',
        mailingStreet: reqData.street || '',
        mandal: reqData.mandal || '',
        city: reqData.city || '',
        mailingCity: reqData.city || '',
        district: reqData.district || '',
        state: reqData.state || '',
        mailingState: reqData.state || '',
        zip: reqData.zip || '',
        nationality: reqData.nationality || 'Indian',
        userType: 'Member',
        role: 'Member',
        status: 'Active',
        churchId: resolvedChurchId,
        primaryChurchId: resolvedChurchId,
        joinDate: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
        approvedByUid: adminUid || '',
        approvedByName: adminName || 'Admin',
        ...(reqData.fcmToken ? { fcmToken: reqData.fcmToken } : {}),
        ...(reqData.platform ? { platform: reqData.platform } : {}),
      };

      // Auto-generate Church Member ID (e.g. Rhema-001)
      try {
        const idResult = await MemberIdService.getNextMemberCode(resolvedChurchId);
        if (idResult?.code) {
          newMemberDoc.memberCode = idResult.code;
          newMemberDoc.memberCodeAssignedAt = new Date().toISOString();
        }
        if (typeof idResult?.sequence === 'number' && !isNaN(idResult.sequence)) {
          newMemberDoc.memberSequence = idResult.sequence;
        }
      } catch (idErr) {
        console.warn('⚠️ MemberIdService auto-generation notice (non-fatal):', idErr);
      }

      const membersCol = firestore().collection('Rhema Church').doc(resolvedChurchId).collection('members');
      const last10 = normalizePhone10(fallbackPhone || requestId);
      const duplicateIdsToRemove = new Set<string>();
      let preservedRole = 'Member';
      let preservedExtras: Record<string, any> = {};

      if (last10) {
        try {
          const existingSnap = await membersCol.get();
          existingSnap.docs.forEach((d) => {
            const dData = d.data() || {};
            const dPhone = normalizePhone10(
              String(dData.phone || dData.phoneNumber || dData.mobile || dData.normalizedPhone10 || '')
            );
            if (dPhone === last10 || d.id === requestId || d.id === `guest_${requestId}`) {
              const roleStr = String(dData.userType || '').toLowerCase();
              if (roleStr.includes('super') || roleStr.includes('admin') || roleStr.includes('pastor')) {
                preservedRole = String(dData.userType || 'Member');
              }
              preservedExtras = {
                ...(dData.primarySkill ? { primarySkill: dData.primarySkill } : {}),
                ...(dData.secondarySkill ? { secondarySkill: dData.secondarySkill } : {}),
                ...(dData.profilePhoto ? { profilePhoto: dData.profilePhoto } : {}),
                ...preservedExtras,
              };
              if (d.id !== targetMemberId) {
                duplicateIdsToRemove.add(d.id);
              }
            }
          });
        } catch (_) {}
      }

      if (reqData.authUid && reqData.authUid !== requestId) {
        duplicateIdsToRemove.add(requestId);
      }
      if (requestId) {
        duplicateIdsToRemove.add(`guest_${requestId}`);
      }

      const memberPayload = this.omitUndefinedFields({
        ...preservedExtras,
        ...newMemberDoc,
        ...(last10 ? { normalizedPhone10: last10 } : {}),
        uid: reqData.authUid || targetMemberId,
        userType: preservedRole || 'Member',
        role: preservedRole || 'Member',
        isGuest: false,
      });

      await membersCol.doc(targetMemberId).set(memberPayload, { merge: true });

      for (const dupId of duplicateIdsToRemove) {
        if (dupId && dupId !== targetMemberId) {
          await membersCol.doc(dupId).delete().catch(() => {});
        }
      }
      if (last10) {
        await this.upsertPhoneIndex(resolvedChurchId, fallbackPhone || last10, targetMemberId, {
          userType: preservedRole || 'Member',
        }).catch(() => {});
      }

      // Update registration request status
      await docRef.update(
        this.omitUndefinedFields({
          status: 'approved',
          reviewedByUid: adminUid || '',
          reviewedByName: adminName || 'Admin',
          reviewedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
      );

      this.contactExistsCache.clear();
      return { success: true, memberId: targetMemberId };
    } catch (e: any) {
      console.error('approveRegistrationRequest error:', e);
      return { success: false, error: e.message || 'Failed to approve registration' };
    }
  }

  async rejectRegistrationRequest(
    churchId: string, 
    requestId: string, 
    reason: string, 
    adminUid?: string, 
    adminName?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('registration_requests')
        .doc(requestId);

      const snap = await docRef.get();
      if (snap.exists()) {
        const reqData = snap.data() as RegistrationRequest;
        const targetMemberId = reqData.authUid || requestId;
        // Delete from members collection in Firebase if any stub or doc exists
        await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(targetMemberId).delete().catch(() => {});
        if (reqData.authUid && reqData.authUid !== requestId) {
          await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(reqData.authUid).delete().catch(() => {});
        }
        if (requestId) {
          await firestore().collection('Rhema Church').doc(churchId).collection('members').doc(requestId).delete().catch(() => {});
        }
      }

      await docRef.update(
        this.omitUndefinedFields({
          status: 'rejected',
          rejectionReason: reason || 'Application not approved at this time',
          reviewedByUid: adminUid || '',
          reviewedByName: adminName || 'Admin',
          reviewedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
      );

      return { success: true };
    } catch (e: any) {
      console.error('rejectRegistrationRequest error:', e);
      return { success: false, error: e.message || 'Failed to reject registration' };
    }
  }

  async deleteRegistrationRequest(churchId: string, requestId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const normalizedDocId = normalizeRegistrationDocId(requestId);
      const candidateReqIds = Array.from(new Set([String(requestId || '').trim(), normalizedDocId].filter(Boolean)));
      const reqCol = firestore().collection('Rhema Church').doc(churchId).collection('registration_requests');
      const membersCol = firestore().collection('Rhema Church').doc(churchId).collection('members');

      for (const reqDocId of candidateReqIds) {
        const docRef = reqCol.doc(reqDocId);
        const snap = await docRef.get().catch(() => null);
        if (snap && snap.exists()) {
          const reqData = (snap.data() || {}) as RegistrationRequest;
          const memberCandidates = Array.from(
            new Set([reqData.authUid, reqDocId, normalizedDocId].map((v) => String(v || '').trim()).filter(Boolean))
          );
          for (const memberId of memberCandidates) {
            await membersCol.doc(memberId).delete().catch(() => {});
          }
        }
        await docRef.delete().catch(() => {});
      }

      return { success: true };
    } catch (e: any) {
      console.error('deleteRegistrationRequest error:', e);
      return { success: false, error: e.message || 'Failed to delete registration request' };
    }
  }
}

export default new FirestoreService();
