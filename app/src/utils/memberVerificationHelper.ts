export const PENDING_APPROVAL_STORAGE_KEYS = [
  '@is_pending_approval',
  '@pending_registration_status',
  '@pending_registration_phone',
  '@pending_registration_name',
  '@pending_registration_city',
  '@pending_registration_gender',
  '@pending_registration_church',
] as const;

const DISALLOWED_MEMBER_STATUSES = new Set([
  'pending',
  'rejected',
  'left',
  'inactive',
  'blocked',
  'suspended',
]);

export function isPendingMemberRecord(memberData: any): boolean {
  if (!memberData || typeof memberData !== 'object') return false;
  return String(memberData.status || '').trim().toLowerCase() === 'pending';
}

export function isRejectedMemberRecord(memberData: any): boolean {
  if (!memberData || typeof memberData !== 'object') return false;
  return String(memberData.status || '').trim().toLowerCase() === 'rejected';
}

/**
 * Returns true when a member document represents an active/approved member
 * (including Super Admins, Admins, Pastors, legacy active members, or active invited records).
 */
export function isApprovedMemberRecord(memberData: any): boolean {
  if (!memberData || typeof memberData !== 'object') return false;
  const statusLower = String(memberData.status || '').trim().toLowerCase();
  if (DISALLOWED_MEMBER_STATUSES.has(statusLower)) {
    return false;
  }
  return Boolean(
    statusLower === 'active' ||
      statusLower === 'approved' ||
      memberData.firstName ||
      memberData.name ||
      memberData.displayName ||
      memberData.userType ||
      memberData.role ||
      memberData.isSuperAdmin ||
      memberData.superadmin
  );
}

export type LoginPhoneLookupState =
  | 'approved_member'
  | 'pending_approval'
  | 'rejected'
  | 'not_found';

export interface LoginPhoneLookupClassification {
  state: LoginPhoneLookupState;
  canSendOtp: boolean;
  showApprovalPending: boolean;
  member?: any;
  registrationRequest?: any;
}

/**
 * Classifies the result of `FirestoreService.checkContactExists` for Member Sign-In:
 * - Approved existing members can always proceed to OTP and NEVER see Approval Pending.
 * - Unregistered numbers cannot send OTP and do NOT see Approval Pending.
 * - Only genuinely pending registration requests display the Approval Pending state.
 */
export function classifyPhoneLoginLookup(lookupResult: any): LoginPhoneLookupClassification {
  if (lookupResult?.exists && lookupResult.member) {
    if (isPendingMemberRecord(lookupResult.member)) {
      return {
        state: 'pending_approval',
        canSendOtp: false,
        showApprovalPending: true,
        registrationRequest: lookupResult.member,
      };
    }
    if (isRejectedMemberRecord(lookupResult.member)) {
      return {
        state: 'rejected',
        canSendOtp: false,
        showApprovalPending: false,
        registrationRequest: lookupResult.member,
      };
    }
    if (isApprovedMemberRecord(lookupResult.member)) {
      return {
        state: 'approved_member',
        canSendOtp: true,
        showApprovalPending: false,
        member: lookupResult.member,
      };
    }
  }

  if (lookupResult?.isPending) {
    return {
      state: 'pending_approval',
      canSendOtp: false,
      showApprovalPending: true,
      registrationRequest: lookupResult.registrationRequest,
    };
  }

  if (lookupResult?.isRejected) {
    return {
      state: 'rejected',
      canSendOtp: false,
      showApprovalPending: false,
      registrationRequest: lookupResult.registrationRequest,
    };
  }

  return {
    state: 'not_found',
    canSendOtp: false,
    showApprovalPending: false,
  };
}
