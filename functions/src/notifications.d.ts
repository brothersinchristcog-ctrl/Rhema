import './globalConfig.js';
/**
 * 🙏 MANDATORY NOTIFICATION: ADMIN NOTIFIED OF EVERY PRAYER REQUEST (Primary single-church collection)
 * Triggered automatically whenever a member submits a prayer request in Firestore.
 * Always notifies church admins ONLY, clearly showing which specific member submitted it.
 */
export declare const onPrayerRequestCreatedAdmin: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    prayerId: string;
}>>;
/**
 * 🙏 MANDATORY NOTIFICATION: ADMIN NOTIFIED OF EVERY PRAYER REQUEST (Legacy churches collection)
 */
export declare const onPrayerRequestCreatedAdminLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    prayerId: string;
}>>;
/**
 * 💧 MANDATORY NOTIFICATION: ADMIN NOTIFIED OF EVERY BAPTISM REQUEST (Primary single-church collection)
 * Triggered automatically whenever a member submits a baptism request in Firestore.
 * Always notifies church admins ONLY, clearly showing which member submitted it.
 */
export declare const onBaptismRequestCreatedAdmin: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    requestId: string;
}>>;
/**
 * 💧 MANDATORY NOTIFICATION: ADMIN NOTIFIED OF EVERY BAPTISM REQUEST (Legacy churches collection)
 */
export declare const onBaptismRequestCreatedAdminLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    requestId: string;
}>>;
/**
 * 🙏 NOTIFY MEMBER OF APPROVED / PROCESSED PRAYER REQUEST (Primary single-church collection)
 * Triggered when a prayer request is approved or processed (isAnswered becomes true).
 * Notifies ONLY the specific member who submitted it. NEVER broadcasts to community topic.
 */
export declare const onPrayerRequestProcessedMember: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    prayerId: string;
}>>;
/**
 * 🙏 NOTIFY MEMBER OF APPROVED / PROCESSED PRAYER REQUEST (Legacy churches collection)
 */
export declare const onPrayerRequestProcessedMemberLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    prayerId: string;
}>>;
/**
 * Deprecated alias to maintain backwards compatibility if referenced elsewhere.
 * Topic broadcast intentionally removed.
 */
export declare const pushPrayerRequestApproved: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    prayerId: string;
}>>;
/**
 * 🎙️ CHECK & AUTO-PUBLISH SCHEDULED SERMONS
 * Checks if any sermon with status 'Scheduled' has reached its scheduledPublishAt
 * or scheduledDate + scheduledTime. Automatically publishes the sermon, updates Firestore,
 * and sends an FCM push notification to church members.
 */
export declare function checkAndPublishScheduledSermons(sermonsRef: any, churchId: string, churchDocRef?: any): Promise<void>;
/**
 * ⏱ CHECK ONLINE MEETINGS (CRON JOB)
 * Cron Job: Runs every minute to check if any online meeting is starting now (or within 5 minutes)
 */
/**
 * 🎙️ AUTOMATED SCHEDULED SERMONS PUBLISHER & NOTIFIER (CRON JOB)
 * Cloud Scheduler runs this every minute (Asia/Kolkata, region: asia-south1).
 * Matches the architecture and region of automatedDailyPromise.
 */
export declare const publishScheduledSermons: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const monitorMeetingLive: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Shared YouTube Live FCM dispatcher:
 * Sends BOTH direct token multicast (to every active member device registered in Firestore)
 * and topic broadcast (`church_{churchId}`).
 * Includes OS-level `notification` + `android.notification` (channelId `church_alerts`, tag `collapseTag`)
 * so Android displays notifications reliably even when killed/Doze/backgrounded, plus full APNs alert
 * (`apns-push-type: alert`, `youtube_live` category) for iOS, with collapse/tag OS deduplication.
 */
export declare function dispatchYouTubeLivePush(db: any, params: {
    churchId: string;
    videoId?: string;
    liveUrl: string;
    pushTitle: string;
    pushBody: string;
    streamTitle?: string;
    docId?: string;
}, messagingOverride?: any): Promise<{
    delivered: boolean;
    totalTokens: number;
    multicastSuccess: number;
    multicastFailed: number;
    topicSent: boolean;
}>;
export declare function checkChurchYouTubeLive(churchDoc: any, churchId: string, db: any): Promise<void>;
/**
 * 🏛️ NOTIFY SUPER ADMINS OF NEW CHURCH REGISTRATION
 * Triggered automatically when a new church document is created in Firestore.
 */
export declare const pushNewChurchRegistered: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
}>>;
export declare const pushBibleQuizCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    quizId: string;
}>>;
export declare const pushBibleQuizUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    quizId: string;
}>>;
/**
 * 📖 SEND DAILY BIBLE QUIZ NOTIFICATION (Core Engine)
 * Dispatches the daily Bible quiz challenge to church members.
 * Supports:
 * - Direct FCM Multicast to all registered device tokens with sound, max priority, and channelId 'daily_quiz'
 * - FCM Topic broadcast to each active church topic (church_{churchId})
 * - Logging into broadcasts and notifications subcollections for all churches
 * - Idempotency tracking via lastBroadcastDate
 */
export declare function sendDailyQuizNotificationInternal(force?: boolean): Promise<{
    success: boolean;
    sentCount: number;
    message: string;
}>;
/**
 * ⏰ AUTOMATED DAILY BIBLE QUIZ SCHEDULER
 * Scheduled to run every day at 06:00 AM IST (12:30 AM UTC)
 * Automatically delivers the Daily Bible Quiz push notification to members worldwide.
 */
export declare const automatedDailyQuiz: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * ⏰ PERIODIC SCHEDULED QUIZ SAFETY NET
 * Runs every 15 minutes between 05:00 AM and 09:00 AM IST
 * Ensures that if Super Admin configured a custom delivery time or a temporary network glitch occurred at 06:00,
 * the daily quiz is automatically delivered as soon as the scheduled time is reached.
 */
export declare const periodicDailyQuizSafetyNet: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * 🚀 TRIGGER DAILY QUIZ NOTIFICATION (HTTP / Super Admin Test Endpoint)
 * Invokable endpoint for Super Admin to manually trigger or test the daily quiz push immediately.
 */
export declare const triggerDailyQuizNotificationHttp: import("firebase-functions/v2/https").HttpsFunction;
/**
 * 🧪 HTTP endpoint to manually check and publish scheduled sermons
 */
export declare const triggerPublishScheduledSermonsHttp: import("firebase-functions/v2/https").HttpsFunction;
/**
 * 📖 AUTOMATED DAILY VERSE MULTICAST PUSH (English & Telugu)
 * Determines the current slot (Morning, Afternoon, Evening, Night) or uses slotOverride.
 * Queries today's verse from 'daily_verses' and sends two simultaneous FCM push notifications:
 * 1. English notification ('✝️ Good Morning' + verseEn + referenceEn)
 * 2. Telugu notification ('✝️ శుభోదయం' + verseTe + referenceTe)
 */
/**
 * ⏰ SCHEDULED DAILY VERSE PUSH
 * Automatically dispatches Daily Verse push notifications 4 times a day:
 * Morning (06:00 AM IST), Afternoon (12:00 PM IST), Evening (06:00 PM IST), Night (09:00 PM IST)
 */
export declare const sendDailyVersePushScheduled: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * 📖 AUTOMATED DAILY VERSE MULTICAST PUSH (English & Telugu)
 * Determines the current slot (Morning, Afternoon, Evening, Night) or uses slotOverride.
 * Queries today's verse for Rhema Church and dispatches FCM push notifications:
 * 1. Multicast to registered member tokens (Rhema members & users)
 * 2. Topic broadcast to 'church_rhema' for 100% member delivery
 */
export declare function sendDailyVersePushInternal(slotOverride?: string, targetChurchId?: string, force?: boolean): Promise<{
    success: boolean;
    message: string;
    skipped: boolean;
    error?: never;
    slot?: never;
    targetIndex?: never;
    verseReferenceEn?: never;
    verseReferenceTe?: never;
    totalTokens?: never;
    sentEnCount?: never;
    sentTeCount?: never;
} | {
    success: boolean;
    error: string;
    message?: never;
    skipped?: never;
    slot?: never;
    targetIndex?: never;
    verseReferenceEn?: never;
    verseReferenceTe?: never;
    totalTokens?: never;
    sentEnCount?: never;
    sentTeCount?: never;
} | {
    success: boolean;
    slot: string;
    targetIndex: number;
    verseReferenceEn: any;
    verseReferenceTe: any;
    totalTokens: number;
    sentEnCount: number;
    sentTeCount: number;
    message?: never;
    skipped?: never;
    error?: never;
}>;
/**
 * 🧪 HTTP endpoint to manually trigger the Daily Verse push (can specify ?slot=Morning/Afternoon/Evening/Night)
 */
export declare const triggerDailyVersePushHttp: import("firebase-functions/v2/https").HttpsFunction;
/**
 * 📢 CARE CELL ANNOUNCEMENT PUSH
 * Sends push notification when an announcement is posted in a Care Cell or Church-wide.
 */
export declare const pushCareCellAnnouncement: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    announcementId: string;
}>>;
/**
 * 🤝 CARE CELL GATHERING / MEETING PUSH
 * Sends push notification when a new Care Cell meeting is scheduled.
 */
export declare const pushCareCellMeeting: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    meetingId: string;
}>>;
/**
 * 🙏 CARE CELL PRAYER REQUEST ADMIN PUSH
 * Alerts leaders and admins when a care cell member posts a prayer need.
 */
export declare const pushCareCellPrayerRequest: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    requestId: string;
}>>;
/**
 * 🏡 CARE CELL VISIT NOTIFICATION PUSH
 * Sends push notification strictly to members of the selected Care Cell when a visit is scheduled.
 */
export declare const pushCareCellVisit: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    visitId: string;
}>>;
/**
 * 🏡 CARE CELL VISIT RESPONSE UPDATED PUSH
 * Sends push notification strictly to the respective Care Cell Leader / Admin when a member
 * responds with acceptance/decline or submits their preferred visiting time.
 */
export declare const onCareCellVisitResponseUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    visitId: string;
}>>;
/**
 * ✨ TRIGGER 1: Member Submits Testimony (Notifies Authorized Admins)
 */
export declare const onTestimonyCreatedAdmin: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    testimonyId: string;
}>>;
export declare const onTestimonyCreatedAdminLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    testimonyId: string;
}>>;
/**
 * 🔄 TRIGGER 2: Admin Workflow Update (Member Approval/Rejection Notice or Publication Broadcast)
 */
export declare const onTestimonyUpdatedWorkflow: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    testimonyId: string;
}>>;
export declare const onTestimonyUpdatedWorkflowLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    testimonyId: string;
}>>;
/**
 * 🤝 TRIGGER 1: Member Submits Volunteer Application (Admin Notified)
 */
export declare const onVolunteerApplicationCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    applicationId: string;
}>>;
export declare const onVolunteerApplicationCreatedLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    applicationId: string;
}>>;
/**
 * 🤝 TRIGGER 2, 3, 4: Status Transition & Volunteer Role Assignment (Member Notified)
 */
export declare const onVolunteerApplicationUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    applicationId: string;
}>>;
export declare const onVolunteerApplicationUpdatedLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    applicationId: string;
}>>;
/**
 * 📅 TRIGGER 5: Event Details or Cancellation (Affected Approved Volunteers Notified)
 */
export declare const onEventUpdatedForVolunteers: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    eventId: string;
}>>;
export declare const onEventUpdatedForVolunteersLegacy: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    eventId: string;
}>>;
/**
 * ⏰ TRIGGER 6: Scheduled 24-Hour & 2-Hour Volunteer Reminders
 * Scans upcoming events and sends reliable reminders to approved volunteers.
 */
export declare const scheduledVolunteerReminders: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * 🛠️ HTTP TEST ENDPOINT: Direct Volunteer Push Verification
 * Query params:
 *   action: 'admin_test' | 'member_test'
 *   churchId: string (default 'rhema')
 *   memberId: string (required for member_test)
 */
export declare const triggerVolunteerPushTestHttp: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Trigger: When a member submits a new Ministry Application
 * Notifies Church Admins so they can review the candidate and their attached CV.
 */
export declare const onJobApplicationCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    applicationId: string;
}>>;
/**
 * Trigger: When an Admin updates an Application Status (Under Review, Meeting Scheduled, Selected, Shortlisted, Rejected)
 * Sends instant push notification & personal in-app notification strictly to the applicant member.
 */
export declare const onJobApplicationUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    applicationId: string;
}>>;
/**
 * Trigger: When a new Ministry Opportunity is created as published (`status == 'approved'`)
 * Automatically broadcasts a high-priority push notification to all church members!
 */
export declare const onJobOpportunityCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    opportunityId: string;
}>>;
/**
 * Trigger: When an existing Draft / Pending Ministry Opportunity is published (`status` transitions to 'approved')
 * Automatically broadcasts a high-priority push notification to all church members!
 */
export declare const onJobOpportunityUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    opportunityId: string;
}>>;
/**
 * Trigger: When a new member registration request is created
 * Notifies church Admins requesting approval.
 */
export declare const onRegistrationRequestCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    requestId: string;
}>>;
/**
 * Trigger: When a registration request status changes
 * - Returning to `pending` notifies church Admins.
 * - Transitioning to `approved` or `rejected` notifies the specific registering member.
 */
export declare const onRegistrationRequestUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    requestId: string;
}>>;
/**
 * Trigger: When an Admin publishes a new General Volunteer Call Post (`status == 'open'`)
 */
export declare const onVolunteerPostCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    postId: string;
}>>;
/**
 * Trigger: When a closed General Volunteer Call Post is reopened (`status` transitions to `'open'`)
 */
export declare const onVolunteerPostUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    postId: string;
}>>;
/**
 * Trigger: Child Checked In -> Notify parent with class & pickup code.
 */
export declare const onKidsSessionCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    sessionId: string;
}>>;
/**
 * Trigger: Child Checked Out -> Notify parent with handover guardian details.
 */
export declare const onKidsSessionUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    sessionId: string;
}>>;
/**
 * Trigger: Child Marked Absent -> Strictly verifies program attendanceFinalized === true before sending alert.
 */
export declare const onKidsAttendanceAbsentCreated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").QueryDocumentSnapshot | undefined, {
    churchId: string;
    attendanceId: string;
}>>;
/**
 * Trigger: Parent updates child's safety instructions, guardians, medical info, or consent details.
 * Dispatches alert ONLY to Admins with `kids_ministry` permission (+ Super Admins) and active Kids Teachers.
 */
export declare const onKidsChildSafetyUpdated: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").QueryDocumentSnapshot> | undefined, {
    churchId: string;
    childDocId: string;
}>>;
/**
 * 💼 EXPENSE APPROVAL NOTIFICATION TRIGGER (SUPER ADMIN ONLY)
 * Dispatches FCM push + deterministic in-app notification strictly to verified Super Admins
 * whenever a ledger expense transitions to 'Pending Approval', 'Approved', or 'Rejected'.
 */
export declare const onLedgerExpenseApproval: import("firebase-functions").CloudFunction<import("firebase-functions/v2/firestore").FirestoreEvent<import("firebase-functions/v2/firestore").Change<import("firebase-functions/v2/firestore").DocumentSnapshot> | undefined, {
    expenseId: string;
}>>;
//# sourceMappingURL=notifications.d.ts.map