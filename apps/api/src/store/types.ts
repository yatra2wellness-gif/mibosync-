import {
  BookingEntitlement,
  CoachApprovalStatus,
  UserRole,
  WellnessCategory,
  WellnessLevel,
} from '@mibosync/shared';

export interface UserRecord {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  expoPushToken?: string;
  streakDays: number;
  createdAt: string;
}

export interface CoachApplicationRecord {
  id: string;
  coachId: string;
  coachName: string;
  coachEmail: string;
  coachPhone: string;
  specialties: WellnessCategory[];
  certificationsSummary: string;
  experienceYears: string;
  certDocUrl: string;
  kycDocUrl: string;
  payoutUpi: string;
  status: CoachApprovalStatus;
  reviewedById?: string;
  reviewNote?: string;
  submittedAt: string;
  reviewedAt?: string;
}

export interface SessionRecord {
  id: string;
  instructorId: string;
  instructorName: string;
  title: string;
  category: WellnessCategory;
  level: WellnessLevel;
  equipment: string;
  description: string;
  liveCue?: string;
  startsAt: string;
  durationMins: number;
  seatCapacity: number;
  priceInr: number;
  passEligible: boolean;
  status: 'PUBLISHED' | 'LIVE' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  planId: string;
  targetRole: 'MEMBER' | 'COACH';
  providerSubscriptionId: string;
  status: 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
  autoRenew: boolean;
  creditsRemaining: number | null;
  creditsTotal: number | null;
  currentPeriodEnd: string;
  createdAt: string;
}

export interface CreditPackRecord {
  id: string;
  userId: string;
  planId: string;
  planName: string;
  creditsTotal: number;
  creditsRemaining: number;
  purchasedAt: string;
  expiresAt: string;
}

export interface CreditLedgerRecord {
  id: string;
  userId: string;
  packId?: string;
  subscriptionId?: string;
  registrationId?: string;
  delta: number;
  reason: string;
  createdAt: string;
}

export interface RegistrationRecord {
  id: string;
  sessionId: string;
  memberId: string;
  entitlementType: BookingEntitlement;
  packId?: string;
  subscriptionId?: string;
  status: 'HELD' | 'CONFIRMED' | 'CANCELLED';
  holdExpiresAt?: string;
  remind24h: boolean;
  remind15m: boolean;
  registeredAt: string;
}

export interface PaymentRecord {
  id: string;
  registrationId?: string;
  userId: string;
  purpose: 'DROP_IN' | 'PACK_PURCHASE' | 'MEMBER_SUB' | 'COACH_SUB';
  title: string;
  provider: 'RAZORPAY' | 'STRIPE';
  providerOrderId?: string;
  providerPaymentId: string;
  amountInr: number;
  method: string;
  status: 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED';
  paidAt?: string;
  createdAt: string;
}

export interface LiveRoomRecord {
  id: string;
  sessionId: string;
  livekitRoomName: string;
  startedAt: string;
  endedAt?: string;
  status: 'LIVE' | 'ENDED';
}

export interface AttendanceRecord {
  id: string;
  roomId: string;
  memberId: string;
  memberName: string;
  firstJoinedAt?: string;
  lastLeftAt?: string;
  totalSeconds: number;
  status: 'PRESENT' | 'LATE' | 'ABSENT';
  handRaised: boolean;
  manualOverride: boolean;
}

export interface RoomMessageRecord {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  type: 'CHAT' | 'QUESTION' | 'COACH_NOTE';
  body: string;
  upvotes: number;
  upvotedBy: string[];
  isAnswered: boolean;
  createdAt: string;
}

export interface MiboStore {
  // Users
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  createUser(input: Omit<UserRecord, 'id' | 'streakDays' | 'createdAt'>): Promise<UserRecord>;
  updatePushToken(userId: string, token: string): Promise<boolean>;

  // Coach Applications & Admin Review
  upsertCoachApplication(input: {
    coachId: string;
    specialties: WellnessCategory[];
    certificationsSummary: string;
    experienceYears: string;
    certDocUrl: string;
    kycDocUrl: string;
    payoutUpi: string;
  }): Promise<CoachApplicationRecord>;
  findCoachApplicationByCoachId(coachId: string): Promise<CoachApplicationRecord | null>;
  listCoachApplications(status?: CoachApprovalStatus): Promise<CoachApplicationRecord[]>;
  reviewCoachApplication(
    id: string,
    reviewerId: string,
    status: 'APPROVED' | 'CHANGES_REQUESTED',
    note: string,
  ): Promise<CoachApplicationRecord | null>;

  // Subscriptions, Packs & Ledger
  getActiveSubscription(userId: string, targetRole: 'MEMBER' | 'COACH'): Promise<SubscriptionRecord | null>;
  createSubscription(input: Omit<SubscriptionRecord, 'id' | 'createdAt'>): Promise<SubscriptionRecord>;
  updateSubscription(
    id: string,
    patch: Partial<Pick<SubscriptionRecord, 'status' | 'autoRenew' | 'creditsRemaining'>>,
  ): Promise<SubscriptionRecord | null>;
  getActivePacksFifo(userId: string): Promise<CreditPackRecord[]>;
  createCreditPack(input: Omit<CreditPackRecord, 'id' | 'purchasedAt'>): Promise<CreditPackRecord>;
  adjustPackCredits(packId: string, delta: number): Promise<CreditPackRecord | null>;
  addLedgerEntry(input: Omit<CreditLedgerRecord, 'id' | 'createdAt'>): Promise<CreditLedgerRecord>;
  listLedger(userId: string): Promise<CreditLedgerRecord[]>;
  createPayment(input: Omit<PaymentRecord, 'id' | 'createdAt'>): Promise<PaymentRecord>;
  listPaymentsByUser(userId: string): Promise<PaymentRecord[]>;
  findPaymentByOrderId(orderId: string): Promise<PaymentRecord | null>;
  markPaymentCaptured(paymentId: string, providerPaymentId: string): Promise<PaymentRecord | null>;

  // Sessions & Daily Quota
  listSessions(filters?: { category?: string; search?: string; instructorId?: string }): Promise<SessionRecord[]>;
  findSessionById(id: string): Promise<SessionRecord | null>;
  createSession(input: Omit<SessionRecord, 'id' | 'status' | 'createdAt'>): Promise<SessionRecord>;
  setSessionStatus(id: string, status: SessionRecord['status']): Promise<void>;
  getCoachDailySessionCount(coachId: string, isoStartsAt: string): Promise<number>;

  // Registrations & Seat Holds
  getActiveSeatCount(sessionId: string): Promise<number>;
  findConfirmedRegistration(sessionId: string, memberId: string): Promise<RegistrationRecord | null>;
  findRegistrationById(id: string): Promise<RegistrationRecord | null>;
  listMemberSchedule(memberId: string): Promise<Array<{ registration: RegistrationRecord; session: SessionRecord }>>;
  createRegistration(input: Omit<RegistrationRecord, 'id' | 'registeredAt'>): Promise<RegistrationRecord>;
  updateRegistration(
    id: string,
    patch: Partial<Pick<RegistrationRecord, 'status' | 'holdExpiresAt' | 'remind24h' | 'remind15m'>>,
  ): Promise<RegistrationRecord | null>;

  // Live Rooms, Attendance & Chat/Q&A
  getOrCreateLiveRoom(sessionId: string): Promise<LiveRoomRecord>;
  findLiveRoom(idOrSessionId: string): Promise<LiveRoomRecord | null>;
  findLiveRoomByName(livekitRoomName: string): Promise<LiveRoomRecord | null>;
  upsertAttendance(input: {
    roomId: string;
    memberId: string;
    memberName: string;
    firstJoinedAt?: string;
    lastLeftAt?: string;
    addSeconds?: number;
    status: 'PRESENT' | 'LATE' | 'ABSENT';
    manualOverride?: boolean;
  }): Promise<AttendanceRecord>;
  listAttendance(roomId: string): Promise<AttendanceRecord[]>;
  overrideAttendance(attendanceId: string, status: 'PRESENT' | 'LATE' | 'ABSENT'): Promise<AttendanceRecord | null>;
  listRoomMessages(roomId: string): Promise<RoomMessageRecord[]>;
  createRoomMessage(input: Omit<RoomMessageRecord, 'id' | 'createdAt'>): Promise<RoomMessageRecord>;
  toggleQuestionUpvote(questionId: string, userId: string): Promise<RoomMessageRecord | null>;
}

export function toIstDateKey(isoDate: string): string {
  const ms = new Date(isoDate).getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}
