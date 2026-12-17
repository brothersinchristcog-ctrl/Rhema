import firestore from '@react-native-firebase/firestore';
import FirestoreService from './FirestoreService';
import {
  formatPhoneE164,
  isGuestMemberDoc,
  normalizePhone10,
  stripGuestSuffix,
} from '../utils/phoneUtils';

export interface AttendanceRecord {
  id?: string;
  memberId?: string;
  memberName?: string;
  memberPhone?: string;
  normalizedPhone10?: string;
  photoUrl?: string;
  status?: 'Present' | 'Absent';
  timestamp?: any;
  method?: 'QR_SCAN' | 'ADMIN_MANUAL' | 'SELF_CHECKIN' | 'GUEST_CHECKIN' | 'FAMILY_CHECKIN';
  churchId?: string;
  eventId?: string;
  eventName?: string;
  scannedAt?: string;
  isGuest?: boolean;
  guestName?: string;
  guestRelation?: string;
  inviteStatus?: string;
  invitedByMemberId?: string;
  invitedByMemberName?: string;
}

export interface AttendanceQRPayload {
  action: 'WeChristian_Attendance' | 'ChurchOfGod_Attendance' | string;
  churchId: string;
  churchName: string;
  churchCode?: string;
  eventId?: string;
  eventName?: string;
  timestamp?: number;
  type?: string;
  version?: string;
  memberId?: string;
  memberName?: string;
  memberPhone?: string;
  accountId?: string;
}

class AttendanceService {
  /**
   * Generates a verifiable multi-church QR payload string.
   * Every church gets its own unique churchId encoded in the QR.
   */
  public generateAttendanceQRPayload(
    churchId: string,
    churchName: string,
    churchCode?: string,
    eventId?: string,
    eventName?: string
  ): string {
    const payload: AttendanceQRPayload = {
      action: 'Rhema_Attendance',
      churchId: churchId || '',
      churchName: churchName || 'Rhema Global Ministries',
      churchCode: churchCode || '',
      eventId: eventId || 'general_service',
      eventName: eventName || 'General Service',
      timestamp: Date.now(),
      type: 'attendance_checkin',
      version: '2.0',
    };
    return JSON.stringify(payload);
  }

  /**
   * Safely parses and validates a scanned QR payload.
   * Backwards-compatible: if the legacy single-church QR is scanned,
   * it falls back to the active/default church gracefully.
   */
  public parseAttendanceQRPayload(
    rawString: string,
    currentChurchId?: string,
    currentChurchName?: string,
    currentChurchCode?: string,
    expectedEventId?: string,
    expectedEventName?: string
  ): { valid: boolean; payload?: AttendanceQRPayload; isLegacy?: boolean; isChurchQR?: boolean; error?: string } {
    if (!rawString || typeof rawString !== 'string') {
      return { valid: false, error: 'Empty or invalid QR code.' };
    }

    const trimmed = rawString.trim();

    try {
      const data = JSON.parse(trimmed);

      // Strict Rule 1: Must be an official Church Attendance payload or Member payload
      const isOfficialAction = data && typeof data === 'object' && (
        data.action === 'Rhema_Attendance' ||
        data.action === 'WeChristian_Attendance' ||
        data.action === 'ChurchOfGod_Attendance' ||
        data.action === 'Rhema_Member' ||
        data.action === 'WeChristian_Member' ||
        data.action === 'Member_Checkin' ||
        Boolean(data.memberId)
      );

      if (!isOfficialAction) {
        return {
          valid: false,
          error: `Please scan the official ${currentChurchName || 'Rhema Global Ministries'} attendance QR code.`,
        };
      }

      const qrChurchId = String(data.churchId || data.church_id || '').trim();
      const qrChurchCode = String(data.churchCode || data.church_code || '').trim();

      // Strict Rule 2: QR code MUST specify church identification (or member check-in)
      if (!qrChurchId && !qrChurchCode && !data.memberId) {
        return {
          valid: false,
          error: 'Invalid QR code: Missing church identification.',
        };
      }

      // Strict Rule 3: QR MUST belong to the current church
      if (currentChurchId) {
        const churchIdMatches = qrChurchId && qrChurchId.toLowerCase() === currentChurchId.toLowerCase();
        const churchCodeMatches = currentChurchCode && qrChurchCode && qrChurchCode.toLowerCase() === currentChurchCode.toLowerCase();

        if (!churchIdMatches && !churchCodeMatches) {
          return {
            valid: false,
            error: `This QR code does not belong to ${currentChurchName || 'your church'}.`,
          };
        }
      }

      const qrEventId = String(data.eventId || data.event_id || data.id || '').trim();
      const qrEventName = String(data.eventName || data.event_name || data.title || data.name || '').trim();

      // Classify QR type:
      // Church QR = generic/no specific event → marks attendance for the active event
      // Event QR  = specific eventId encoded  → must match the specific event being scanned for
      const GENERIC_EVENT_IDS = ['general_service', 'church_qr', 'general', ''];
      const isChurchQR =
        GENERIC_EVENT_IDS.includes(qrEventId.toLowerCase()) ||
        qrEventName.toLowerCase() === 'general church attendance' ||
        qrEventName.toLowerCase() === 'general service' ||
        qrEventName.toLowerCase() === 'church service';

      // Rule 4 (Event QR only): If the scanned QR has a SPECIFIC event encoded and the member is
      // checking in for a DIFFERENT specific event, reject it.
      // A Church QR (generic eventId) is ALWAYS accepted for the correct church — it will be
      // attributed to the active/selected event on the member's side.
      if (!isChurchQR && expectedEventId) {
        const cleanExpectedId = expectedEventId.trim().toLowerCase();
        const cleanQrId = qrEventId.trim().toLowerCase();
        const cleanExpectedName = (expectedEventName || '').trim().toLowerCase();
        const cleanQrName = qrEventName.trim().toLowerCase();

        const idMatches = cleanQrId && cleanQrId === cleanExpectedId;
        const nameMatches = cleanExpectedName && cleanQrName && (
          cleanQrName === cleanExpectedName ||
          cleanQrName.includes(cleanExpectedName) ||
          cleanExpectedName.includes(cleanQrName)
        );

        if (!idMatches && !nameMatches) {
          return {
            valid: false,
            error: `This QR code is for "${qrEventName || 'another event'}", not for "${expectedEventName || 'the selected event'}". Please scan the correct event QR code.`,
          };
        }
      }

      return {
        valid: true,
        isChurchQR,
        payload: {
          action: data.action || 'Rhema_Attendance',
          churchId: qrChurchId || currentChurchId || '',
          churchName: data.churchName || data.church_name || currentChurchName || 'Rhema Global Ministries',
          churchCode: qrChurchCode || currentChurchCode || '',
          eventId: qrEventId || expectedEventId || 'general_service',
          eventName: qrEventName || expectedEventName || 'Church Service',
          timestamp: data.timestamp || Date.now(),
          type: data.type || 'attendance_checkin',
          version: data.version || '2.0',
          memberId: data.memberId || data.id || data.sfContactId,
          memberName: data.memberName || data.name || data.Name,
          memberPhone: data.memberPhone || data.phone || data.MobilePhone,
          accountId: data.accountId,
        },
        isLegacy: data.action === 'ChurchOfGod_Attendance',
      };
    } catch {
      // Not JSON, continue to check official URL format
    }

    // Official Deep Link URL format: e.g. https://wechristian.app/attendance?churchId=...
    if (trimmed.startsWith('https://wechristian.app/attendance') || trimmed.startsWith('wechristian://attendance')) {
      try {
        const queryStart = trimmed.indexOf('?');
        if (queryStart !== -1) {
          const qs = trimmed.substring(queryStart + 1);
          const params = new URLSearchParams(qs);
          const qrChurchId = String(params.get('churchId') || params.get('church_id') || '').trim();
          const qrChurchCode = String(params.get('churchCode') || params.get('church_code') || '').trim();
          const qrEventId = String(params.get('eventId') || params.get('event_id') || params.get('id') || '').trim();
          const qrEventName = String(params.get('eventName') || params.get('event_name') || params.get('title') || '').trim();

          if (!qrChurchId && !qrChurchCode) {
            return {
              valid: false,
              error: 'Invalid QR code: Missing church identification.',
            };
          }

          if (currentChurchId) {
            const churchIdMatches = qrChurchId && qrChurchId.toLowerCase() === currentChurchId.toLowerCase();
            const churchCodeMatches = currentChurchCode && qrChurchCode && qrChurchCode.toLowerCase() === currentChurchCode.toLowerCase();
            if (!churchIdMatches && !churchCodeMatches) {
              return {
                valid: false,
                error: `This QR code does not belong to ${currentChurchName || 'your church'}.`,
              };
            }
          }

          const GENERIC_EVENT_IDS_URL = ['general_service', 'church_qr', 'general', ''];
          const isChurchQR_URL =
            GENERIC_EVENT_IDS_URL.includes(qrEventId.toLowerCase()) ||
            qrEventName.toLowerCase() === 'general church attendance' ||
            qrEventName.toLowerCase() === 'general service' ||
            qrEventName.toLowerCase() === 'church service';

          if (!isChurchQR_URL && expectedEventId) {
            const cleanExpectedId = expectedEventId.trim().toLowerCase();
            const cleanQrId = qrEventId.trim().toLowerCase();
            const cleanExpectedName = (expectedEventName || '').trim().toLowerCase();
            const cleanQrName = qrEventName.trim().toLowerCase();

            const idMatches = cleanQrId && cleanQrId === cleanExpectedId;
            const nameMatches = cleanExpectedName && cleanQrName && (
              cleanQrName === cleanExpectedName ||
              cleanQrName.includes(cleanExpectedName) ||
              cleanExpectedName.includes(cleanQrName)
            );

            if (!idMatches && !nameMatches) {
              return {
                valid: false,
                error: `This QR code is for "${qrEventName || 'another event'}", not for "${expectedEventName || 'the selected event'}". Please scan the correct event QR code.`,
              };
            }
          }

          return {
            valid: true,
            isChurchQR: isChurchQR_URL,
            payload: {
              action: 'Rhema_Attendance',
              churchId: qrChurchId || currentChurchId || '',
              churchName: currentChurchName || 'Rhema Global Ministries',
              churchCode: qrChurchCode || currentChurchCode || '',
              eventId: qrEventId || expectedEventId || 'general_service',
              eventName: qrEventName ? decodeURIComponent(qrEventName) : (expectedEventName || 'Church Service'),
              timestamp: Date.now(),
              version: '2.0',
            },
          };
        }
      } catch {}
    }

    // ALL OTHER CODES (random barcodes, dummy text, other apps' QRs) ARE STRICTLY REJECTED!
    return { 
      valid: false, 
      error: `Please scan the official ${currentChurchName || 'Church of God'} attendance QR code.` 
    };
  }

  /**
   * Fetches attendees strictly for a specific church and event.
   * Completely isolated: Church A's attendees never mix with Church B's.
   */
  public async getEventAttendees(
    churchId: string,
    eventId: string,
    options?: { source?: 'default' | 'cache' | 'server' }
  ): Promise<AttendanceRecord[]> {
    if (!churchId || !eventId) {
      console.warn('[AttendanceService] getEventAttendees called without churchId or eventId');
      return [];
    }

    try {
      const attendeesRef = firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('events')
        .doc(eventId)
        .collection('attendees');

      const snap = options?.source === 'cache'
        ? await attendeesRef.limit(500).get({ source: 'cache' } as any)
        : await attendeesRef.limit(500).get();
      const records: AttendanceRecord[] = [];

      const seenPhones = new Map<string, number>();
      snap.forEach((doc) => {
        const d = doc.data();
        const isGuestFlag = Boolean(d.isGuest || (d.memberName && /\(guest\)\s*$/i.test(d.memberName)) || doc.id.startsWith('guest_'));
        const cleanDisplayName = stripGuestSuffix(d.memberName || d.guestName || 'Unknown Member') || 'Unknown Member';
        const phone10 = normalizePhone10(d.memberPhone || d.normalizedPhone10 || '');
        const entry: AttendanceRecord = {
          id: doc.id,
          memberId: d.memberId || doc.id,
          memberName: cleanDisplayName,
          memberPhone: d.memberPhone || '',
          normalizedPhone10: phone10,
          photoUrl: d.photoUrl || '',
          status: (d.status as 'Present' | 'Absent') || 'Present',
          timestamp: d.timestamp || d.scannedAt || d.createdAt,
          method: d.method || 'QR_SCAN',
          churchId,
          eventId,
          eventName: d.eventName || '',
          isGuest: isGuestFlag,
          guestName: stripGuestSuffix(d.guestName || d.memberName || ''),
          guestRelation: d.guestRelation || d.relation || '',
          inviteStatus: d.inviteStatus || '',
          invitedByMemberId: d.invitedByMemberId || '',
          invitedByMemberName: d.invitedByMemberName || '',
        };

        if (phone10) {
          const existingIdx = seenPhones.get(phone10);
          if (existingIdx !== undefined) {
            const prev = records[existingIdx];
            // Prefer non-guest / UID-linked record if a phone appears twice
            if (prev.id?.startsWith('guest_') && !entry.id?.startsWith('guest_')) {
              records[existingIdx] = {
                ...prev,
                ...entry,
                guestRelation: entry.guestRelation || prev.guestRelation,
                invitedByMemberId: entry.invitedByMemberId || prev.invitedByMemberId,
                invitedByMemberName: entry.invitedByMemberName || prev.invitedByMemberName,
              };
            }
            return;
          }
          seenPhones.set(phone10, records.length);
        }
        records.push(entry);
      });

      const getTimeMs = (ts: any): number => {
        if (!ts) return 0;
        if (typeof ts?.toMillis === 'function') return ts.toMillis();
        if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
        const parsed = new Date(ts).getTime();
        return Number.isFinite(parsed) ? parsed : 0;
      };
      records.sort((a, b) => getTimeMs(b.timestamp) - getTimeMs(a.timestamp));

      // Backward compatibility fallback: ONLY check attendanceRequests if this is NOT an event document in 'events'
      if (records.length === 0 && options?.source !== 'cache') {
        try {
          const evDocSnap = await firestore()
            .collection('Rhema Church')
            .doc(churchId)
            .collection('events')
            .doc(eventId)
            .get()
            .catch(() => null);
          const evExists = evDocSnap && (typeof (evDocSnap as any).exists === 'function' ? (evDocSnap as any).exists() : Boolean((evDocSnap as any).exists));

          // If the event exists in 'events', its attendees subcollection is the source of truth.
          // We do NOT resurrect deleted records from attendanceRequests for real events.
          if (!evExists) {
            const reqResponses = await firestore()
              .collection('Rhema Church')
              .doc(churchId)
              .collection('attendanceRequests')
              .doc(eventId)
              .collection('responses')
              .get();

            reqResponses.forEach((doc) => {
              const d = doc.data();
              records.push({
                id: doc.id,
                memberId: d.memberId || doc.id,
                memberName: d.memberName || 'Unknown Member',
                memberPhone: d.memberPhone || '',
                status: d.response === 'No' ? 'Absent' : 'Present',
                timestamp: d.respondedAt || d.createdAt || null,
                method: 'SELF_CHECKIN',
                churchId,
                eventId,
              });
            });
          }
        } catch {
          // Silent fallback
        }
      }

      return records;
    } catch (error) {
      console.error('[AttendanceService] Error fetching event attendees:', error);
      return [];
    }
  }

  private churchMembersCache = new Map<string, { ts: number; list: any[] }>();

  public clearCache(): void {
    this.churchMembersCache.clear();
  }

  /**
   * Fetches church roster members for attendance comparison (Present vs Absent).
   * Excludes guest records by default so guests are never marked "Absent" on other events.
   */
  public async getChurchMembers(
    churchId: string,
    options?: { includeGuests?: boolean }
  ): Promise<any[]> {
    if (!churchId) return [];
    const includeGuests = Boolean(options?.includeGuests);
    const cacheKey = `${churchId}_${includeGuests}`;
    const cached = this.churchMembersCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 3 * 60_000) {
      return cached.list;
    }

    const normalizeMemberList = (rawDocs: any[]) => {
      const seenPhones = new Set<string>();
      const out: any[] = [];
      for (const m of rawDocs) {
        if (m.status === 'Left') continue;
        if (!includeGuests && isGuestMemberDoc(m)) continue;
        const phone10 = normalizePhone10(m.phone || m.MobilePhone || m.phoneNumber || m.mobile || '');
        if (phone10) {
          if (seenPhones.has(phone10)) continue;
          seenPhones.add(phone10);
        }
        const photo = m.profilePhoto || m.photoURL || m.photoUrl || m.profileImageUrl || m.PhotoUrl || m.avatarUrl || m.photo || m.profilePicture || '';
        const cleanName = stripGuestSuffix(m.name || m.firstName || 'Member') || 'Member';
        out.push({
          ...m,
          id: m.id,
          Id: m.id,
          name: cleanName,
          Name: cleanName,
          phone: m.phone || m.MobilePhone || '',
          MobilePhone: m.phone || m.MobilePhone || '',
          photoURL: photo,
          profilePicture: photo,
          firstName: m.firstName || m.FirstName || '',
          lastName: m.lastName || m.LastName || '',
        });
      }
      return out;
    };

    try {
      // 0. Reuse warm in-memory members cache from FirestoreService if already loaded
      const warmMembers = FirestoreService.getCachedMembersSync(churchId);
      if (warmMembers && warmMembers.length > 0) {
        const list = normalizeMemberList(warmMembers);
        this.churchMembersCache.set(cacheKey, { ts: Date.now(), list });
        return list;
      }

      // 1. Try church-specific members collection
      const snap = await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('members')
        .limit(500)
        .get();

      if (!snap.empty) {
        const list = normalizeMemberList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        this.churchMembersCache.set(cacheKey, { ts: Date.now(), list });
        return list;
      }

      // 2. Fallback via FirestoreService
      const all = await FirestoreService.getAllMembers();
      const list = normalizeMemberList(all || []);
      this.churchMembersCache.set(cacheKey, { ts: Date.now(), list });
      return list;
    } catch (e) {
      console.error('[AttendanceService] Error fetching church members:', e);
      return [];
    }
  }

  /**
   * Records member check-in under the designated church.
   * Ensures data isolation: saved under churches/{churchId}/...
   */
  public async recordAttendance(params: {
    churchId: string;
    eventId?: string;
    eventName?: string;
    memberId: string;
    memberName: string;
    memberPhone?: string;
    photoUrl?: string;
    method?: 'QR_SCAN' | 'ADMIN_MANUAL' | 'SELF_CHECKIN' | 'GUEST_CHECKIN';
    isGuest?: boolean;
    guestName?: string;
    guestRelation?: string;
    inviteStatus?: string;
    invitedByMemberId?: string;
    invitedByMemberName?: string;
  }): Promise<{ success: boolean; alreadyMarked?: boolean; existingAttendeeId?: string; message?: string }> {
    const { 
      churchId, 
      eventId = 'general_service', 
      eventName = 'General Service', 
      memberId, 
      memberName, 
      memberPhone, 
      photoUrl, 
      method = 'QR_SCAN',
      isGuest,
      guestName,
      guestRelation,
      inviteStatus,
      invitedByMemberId,
      invitedByMemberName,
    } = params;

    if (!churchId || !memberId) {
      return { success: false, message: 'Missing church or member identifier.' };
    }

    try {
      const attendeesCol = firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('events')
        .doc(eventId)
        .collection('attendees');
      const attendeeDocRef = attendeesCol.doc(memberId);

      const existing = await attendeeDocRef.get().catch(() => null);
      const isAlreadyMarked = existing && (existing.data() !== undefined || (typeof (existing as any).exists === 'function' ? (existing as any).exists() : (existing as any).exists === true));
      if (isAlreadyMarked) {
        return {
          success: true,
          alreadyMarked: true,
          existingAttendeeId: memberId,
          message: 'Attendance was already recorded for this event.',
        };
      }

      const phone10 = normalizePhone10(memberPhone);
      const canonicalPhone = memberPhone ? formatPhoneE164(memberPhone) : '';
      if (phone10) {
        const eventAttendeesSnap = await attendeesCol.get().catch(() => null);
        if (eventAttendeesSnap && !eventAttendeesSnap.empty) {
          const phoneMatch = eventAttendeesSnap.docs.find((d) => {
            const data = d.data() || {};
            return (
              d.id === `guest_${phone10}` ||
              normalizePhone10(data.memberPhone || data.normalizedPhone10 || '') === phone10
            );
          });
          if (phoneMatch) {
            return {
              success: true,
              alreadyMarked: true,
              existingAttendeeId: phoneMatch.id,
              message: 'Attendance was already recorded for this mobile number in this event.',
            };
          }
        }
      }

      const cleanMemberName = stripGuestSuffix(memberName) || 'Member';
      const cleanGuestName = stripGuestSuffix(guestName || memberName) || cleanMemberName;

      const recordData: any = {
        memberId,
        memberName: cleanMemberName,
        memberPhone: canonicalPhone || memberPhone || '',
        ...(phone10 ? { normalizedPhone10: phone10 } : {}),
        photoUrl: photoUrl || '',
        status: 'Present',
        timestamp: firestore.FieldValue.serverTimestamp(),
        method,
        churchId,
        eventId,
        eventName,
        scannedAt: new Date().toISOString(),
      };

      if (isGuest) {
        recordData.isGuest = true;
        recordData.guestName = cleanGuestName;
        if (guestRelation) recordData.guestRelation = guestRelation;
        if (inviteStatus) recordData.inviteStatus = inviteStatus;
        recordData.invitedByMemberId = invitedByMemberId || '';
        recordData.invitedByMemberName = invitedByMemberName || '';
      }

      const responseData: any = {
        memberId,
        memberName: cleanMemberName,
        response: 'Yes',
        status: 'Present',
        method,
        submittedAt: firestore.FieldValue.serverTimestamp(),
        respondedAt: firestore.FieldValue.serverTimestamp(),
        photoUrl: photoUrl || '',
        churchId,
        eventName,
      };

      if (isGuest) {
        responseData.isGuest = true;
        responseData.guestName = cleanGuestName;
        if (guestRelation) responseData.guestRelation = guestRelation;
        if (inviteStatus) responseData.inviteStatus = inviteStatus;
        responseData.invitedByMemberId = invitedByMemberId || '';
        responseData.invitedByMemberName = invitedByMemberName || '';
      }

      // Concurrent parallel writes for ultra-fast performance
      const recordDocId = `${eventId}_${memberId}`;
      await Promise.allSettled([
        attendeeDocRef.set(recordData),
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRecords')
          .doc(recordDocId)
          .set({ ...recordData, id: recordDocId })
          .catch((e: any) => {
            console.warn('[AttendanceService] Note writing to church attendanceRecords:', e?.message);
          }),
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRequests')
          .doc(eventId)
          .collection('responses')
          .doc(memberId)
          .set(responseData, { merge: true })
          .catch(() => {})
      ]);

      return { success: true, message: 'Attendance recorded successfully!' };
    } catch (error: any) {
      console.error('[AttendanceService] Error recording attendance:', error);
      return { success: false, message: error?.message || 'Failed to record attendance.' };
    }
  }

  /**
   * Removes an attendee or guest from an event and attendance response list.
   */
  public async removeAttendee(params: {
    churchId: string;
    eventId: string;
    memberId: string;
  }): Promise<{ success: boolean }> {
    const { churchId, eventId, memberId } = params;
    if (!churchId || !eventId || !memberId) return { success: false };

    try {
      const recordDocId = `${eventId}_${memberId}`;
      const deletePromises: Promise<any>[] = [
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('events')
          .doc(eventId)
          .collection('attendees')
          .doc(memberId)
          .delete(),
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRequests')
          .doc(eventId)
          .collection('responses')
          .doc(memberId)
          .delete(),
        firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRecords')
          .doc(recordDocId)
          .delete()
          .catch(() => {}),
      ];

      // Also clean up any legacy auto-ID records in attendanceRecords
      try {
        const legacySnap = await firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRecords')
          .where('eventId', '==', eventId)
          .where('memberId', '==', memberId)
          .get();
        legacySnap.forEach(doc => {
          deletePromises.push(doc.ref.delete().catch(() => {}));
        });
      } catch {}

      await Promise.allSettled(deletePromises);
      return { success: true };
    } catch (e) {
      console.warn('[AttendanceService] Error removing attendee:', e);
      return { success: false };
    }
  }

  /**
   * Fetches full attendance history for a specific member under their church.
   */
  public async getMemberAttendanceHistory(churchId: string, memberId: string, memberPhone?: string): Promise<AttendanceRecord[]> {
    if (!churchId || !memberId) return [];

    try {
      const list: AttendanceRecord[] = [];
      const seenEventIds = new Set<string>();

      // 1. Fetch from church attendance records and verify attendee docs in parallel
      try {
        const snap = await firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('attendanceRecords')
          .where('memberId', '==', memberId)
          .limit(60)
          .get();

        const validDocs = snap.docs.filter((doc) => doc.data()?.status !== 'Absent');
        const verifiedFlags = await Promise.all(
          validDocs.map(async (doc) => {
            const d = doc.data();
            if (!d.eventId) return { doc, valid: true };
            const attDoc = await firestore()
              .collection('Rhema Church')
              .doc(churchId)
              .collection('events')
              .doc(d.eventId)
              .collection('attendees')
              .doc(memberId)
              .get()
              .catch(() => null);
            const isAttExists = attDoc && (typeof (attDoc as any).exists === 'function' ? (attDoc as any).exists() : Boolean((attDoc as any).exists));
            if (attDoc && !isAttExists) {
              doc.ref.delete().catch(() => {});
              return { doc, valid: false };
            }
            return { doc, valid: true };
          })
        );

        for (const { doc, valid } of verifiedFlags) {
          if (!valid) continue;
          const d = doc.data();
          if (d.eventId) seenEventIds.add(d.eventId);
          list.push({
            id: doc.id,
            ...d,
          } as AttendanceRecord);
        }
      } catch (recErr) {
        console.warn('[AttendanceService] Note querying attendanceRecords:', recErr);
      }

      // 2. ALSO check recent event attendees subcollections directly in parallel
      try {
        const eventsRef = firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('events');
        let eventsSnap;
        try {
          eventsSnap = await eventsRef.orderBy('date', 'desc').limit(15).get();
        } catch {
          eventsSnap = await eventsRef.limit(15).get();
        }

        const cleanPhone = memberPhone ? String(memberPhone).replace(/\D/g, '').slice(-10) : '';
        const candidateEvents = eventsSnap.docs.filter((evDoc) => !seenEventIds.has(evDoc.id));

        const subcollectionRecords = await Promise.all(
          candidateEvents.map(async (evDoc) => {
            const evData = evDoc.data();
            const attRef = firestore()
              .collection('Rhema Church')
              .doc(churchId)
              .collection('events')
              .doc(evDoc.id)
              .collection('attendees');

            const attendeeDoc = await attRef.doc(memberId).get().catch(() => null);
            const isDocExisting = attendeeDoc && (
              typeof (attendeeDoc as any).exists === 'function' ? (attendeeDoc as any).exists() : Boolean((attendeeDoc as any).exists)
            );

            if (isDocExisting && attendeeDoc) {
              const aData = attendeeDoc.data();
              if (aData && aData.status === 'Present') {
                return {
                  id: attendeeDoc.id,
                  memberId: aData.memberId || memberId,
                  memberName: aData.memberName || 'Member',
                  memberPhone: aData.memberPhone || '',
                  photoUrl: aData.photoUrl || '',
                  status: 'Present',
                  timestamp: aData.timestamp || aData.scannedAt || new Date(),
                  method: aData.method || 'QR_SCAN',
                  churchId,
                  eventId: evDoc.id,
                  eventName: aData.eventName || evData?.title || evData?.name || 'Church Event',
                  isGuest: Boolean(aData.isGuest),
                } as AttendanceRecord;
              }
            }

            if (cleanPhone) {
              try {
                const phoneSnap = await attRef.where('memberPhone', '==', cleanPhone).limit(1).get();
                if (!phoneSnap.empty) {
                  const pDoc = phoneSnap.docs[0];
                  const aData = pDoc.data();
                  if (aData && aData.status === 'Present') {
                    return {
                      id: pDoc.id,
                      memberId: aData.memberId || memberId,
                      memberName: aData.memberName || 'Member',
                      memberPhone: aData.memberPhone || '',
                      photoUrl: aData.photoUrl || '',
                      status: 'Present',
                      timestamp: aData.timestamp || aData.scannedAt || new Date(),
                      method: aData.method || 'QR_SCAN',
                      churchId,
                      eventId: evDoc.id,
                      eventName: aData.eventName || evData?.title || evData?.name || 'Church Event',
                      isGuest: Boolean(aData.isGuest),
                    } as AttendanceRecord;
                  }
                }
              } catch {}
            }
            return null;
          })
        );

        for (const rec of subcollectionRecords) {
          if (rec && rec.eventId) {
            seenEventIds.add(rec.eventId);
            list.push(rec);
          }
        }
      } catch (evErr) {
        console.warn('[AttendanceService] Note querying event attendees subcollection:', evErr);
      }

      // Sort descending in memory
      list.sort((a, b) => {
        const tA = a.timestamp?.toMillis ? a.timestamp.toMillis() : (a.timestamp?.seconds ? a.timestamp.seconds * 1000 : new Date(a.timestamp || a.scannedAt || 0).getTime());
        const tB = b.timestamp?.toMillis ? b.timestamp.toMillis() : (b.timestamp?.seconds ? b.timestamp.seconds * 1000 : new Date(b.timestamp || b.scannedAt || 0).getTime());
        return tB - tA;
      });

      return list;
    } catch (error) {
      console.error('[AttendanceService] Error fetching member attendance history:', error);
      return [];
    }
  }

  /**
   * Checks if member already marked attendance today without requiring a composite index.
   */
  public async getTodayAttendanceStatus(churchId: string, memberId: string): Promise<{ isPresent: boolean; record?: AttendanceRecord }> {
    if (!churchId || !memberId) return { isPresent: false };

    try {
      // Query strictly with equality filter on memberId so Firestore never needs a composite index
      const snap = await firestore()
        .collection('Rhema Church')
        .doc(churchId)
        .collection('attendanceRecords')
        .where('memberId', '==', memberId)
        .limit(30)
        .get();

      if (!snap.empty) {
        const now = new Date();
        const todayY = now.getFullYear();
        const todayM = now.getMonth();
        const todayD = now.getDate();

        for (const doc of snap.docs) {
          const d = doc.data();
          if (d.status === 'Absent') continue;

          let recDate: Date | null = null;
          if (d.timestamp?.toDate) {
            recDate = d.timestamp.toDate();
          } else if (d.timestamp?.seconds) {
            recDate = new Date(d.timestamp.seconds * 1000);
          } else if (d.timestamp || d.scannedAt) {
            recDate = new Date(d.timestamp || d.scannedAt);
          }

          if (
            recDate &&
            recDate.getFullYear() === todayY &&
            recDate.getMonth() === todayM &&
            recDate.getDate() === todayD
          ) {
            // Verify that the attendee record still exists under the event (not deleted in Firebase)
            if (d.eventId) {
              const attDoc = await firestore()
                .collection('Rhema Church')
                .doc(churchId)
                .collection('events')
                .doc(d.eventId)
                .collection('attendees')
                .doc(memberId)
                .get()
                .catch(() => null);

              const isAttExists = attDoc && (typeof (attDoc as any).exists === 'function' ? (attDoc as any).exists() : Boolean((attDoc as any).exists));
              if (attDoc && !isAttExists) {
                doc.ref.delete().catch(() => {});
                continue;
              }
            }

            return { isPresent: true, record: { id: doc.id, ...d } as AttendanceRecord };
          }
        }
      }

      // Fallback: check general_service event attendee
      try {
        const now = new Date();
        const todayY = now.getFullYear();
        const todayM = now.getMonth();
        const todayD = now.getDate();

        const genDoc = await firestore()
          .collection('Rhema Church')
          .doc(churchId)
          .collection('events')
          .doc('general_service')
          .collection('attendees')
          .doc(memberId)
          .get()
          .catch(() => null);

        const isGenExists = genDoc && (typeof (genDoc as any).exists === 'function' ? (genDoc as any).exists() : Boolean((genDoc as any).exists));
        if (isGenExists && genDoc) {
          const d = genDoc.data();
          if (d?.status === 'Present') {
            let recDate: Date | null = null;
            if (d?.timestamp?.toDate) {
              recDate = d.timestamp.toDate();
            } else if (d?.timestamp?.seconds) {
              recDate = new Date(d.timestamp.seconds * 1000);
            } else if (d?.timestamp || d?.scannedAt) {
              recDate = new Date(d.timestamp || d.scannedAt);
            }

            if (
              recDate &&
              recDate.getFullYear() === todayY &&
              recDate.getMonth() === todayM &&
              recDate.getDate() === todayD
            ) {
              return { isPresent: true, record: { id: genDoc.id, ...d } as AttendanceRecord };
            }
          }
        }
      } catch {
        // Silent fallback
      }

      return { isPresent: false };
    } catch (error) {
      console.error('[AttendanceService] Error checking today attendance:', error);
      return { isPresent: false };
    }
  }
}

export default new AttendanceService();
