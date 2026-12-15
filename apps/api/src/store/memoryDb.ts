import crypto from 'node:crypto';
import {
  COACH_SUBSCRIPTION_PLANS,
  CoachApprovalStatus,
  MEMBER_PASS_PLANS,
  WellnessCategory,
} from '@mibosync/shared';
import { hashPassword } from '../services/password';
import {
  AttendanceRecord,
  CoachApplicationRecord,
  CreditLedgerRecord,
  CreditPackRecord,
  LiveRoomRecord,
  MiboStore,
  PaymentRecord,
  RegistrationRecord,
  RoomMessageRecord,
  SessionRecord,
  SubscriptionRecord,
  toIstDateKey,
  UserRecord,
} from './types';

export class MemoryDb implements MiboStore {
  users = new Map<string, UserRecord>();
  coachApplications = new Map<string, CoachApplicationRecord>();
  sessions = new Map<string, SessionRecord>();
  subscriptions = new Map<string, SubscriptionRecord>();
  creditPacks = new Map<string, CreditPackRecord>();
  creditLedger: CreditLedgerRecord[] = [];
  registrations = new Map<string, RegistrationRecord>();
  payments = new Map<string, PaymentRecord>();
  liveRooms = new Map<string, LiveRoomRecord>();
  attendance = new Map<string, AttendanceRecord>();
  roomMessages: RoomMessageRecord[] = [];

  constructor() {
    this.seed();
  }

  private newId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
  }

  private seed(): void {
    const now = new Date();
    const plusHours = (h: number) => new Date(now.getTime() + h * 3600 * 1000).toISOString();
    const plusDays = (d: number) => new Date(now.getTime() + d * 86400 * 1000).toISOString();
    const defaultHash = hashPassword('password123');

    const admin: UserRecord = {
      id: 'usr_admin',
      email: 'admin@mibosync.app',
      phone: '+919900000001',
      fullName: 'MIBOSYNC Admin',
      passwordHash: defaultHash,
      role: 'ADMIN',
      streakDays: 0,
      createdAt: now.toISOString(),
    };

    const coach: UserRecord = {
      id: 'usr_coach_ananya',
      email: 'ananya@mibosync.app',
      phone: '+919820111223',
      fullName: 'Ananya Deshmukh',
      passwordHash: defaultHash,
      role: 'COACH',
      streakDays: 0,
      createdAt: now.toISOString(),
    };

    const pendingCoach: UserRecord = {
      id: 'usr_coach_vikram',
      email: 'vikram@mibosync.app',
      phone: '+919811277890',
      fullName: 'Vikram Rao',
      passwordHash: defaultHash,
      role: 'COACH',
      streakDays: 0,
      createdAt: now.toISOString(),
    };

    const member: UserRecord = {
      id: 'usr_member_aarav',
      email: 'aarav@mibosync.app',
      phone: '+919876543210',
      fullName: 'Aarav Sharma',
      passwordHash: defaultHash,
      role: 'MEMBER',
      streakDays: 6,
      createdAt: now.toISOString(),
    };

    for (const u of [admin, coach, pendingCoach, member]) {
      this.users.set(u.id, u);
    }

    this.coachApplications.set('app_ananya', {
      id: 'app_ananya',
      coachId: coach.id,
      coachName: coach.fullName,
      coachEmail: coach.email,
      coachPhone: coach.phone,
      specialties: ['YOGA', 'ZUMBA', 'MOBILITY'],
      certificationsSummary: 'RYT-500 Certified Yoga & Licensed Zumba Coach',
      experienceYears: '6+ years',
      certDocUrl: 'https://storage.mibosync.app/certs/RYT500_Ananya.pdf',
      kycDocUrl: 'https://storage.mibosync.app/kyc/PAN_Ananya.pdf',
      payoutUpi: 'ananya.wellness@okaxis',
      status: 'APPROVED',
      reviewedById: admin.id,
      reviewNote: 'KYC & Wellness Certifications verified.',
      submittedAt: now.toISOString(),
      reviewedAt: now.toISOString(),
    });

    this.coachApplications.set('app_vikram', {
      id: 'app_vikram',
      coachId: pendingCoach.id,
      coachName: pendingCoach.fullName,
      coachEmail: pendingCoach.email,
      coachPhone: pendingCoach.phone,
      specialties: ['PILATES', 'MOBILITY'],
      certificationsSummary: 'STOTT Certified Mat Pilates Coach',
      experienceYears: '5 years',
      certDocUrl: 'https://storage.mibosync.app/certs/STOTT_Vikram.pdf',
      kycDocUrl: 'https://storage.mibosync.app/kyc/PAN_Vikram.pdf',
      payoutUpi: 'vikram.pilates@okhdfcbank',
      status: 'PENDING_REVIEW',
      submittedAt: now.toISOString(),
    });

    this.subscriptions.set('sub_coach_ananya', {
      id: 'sub_coach_ananya',
      userId: coach.id,
      planId: COACH_SUBSCRIPTION_PLANS[0].id,
      targetRole: 'COACH',
      providerSubscriptionId: 'sub_RZP_COACH_SEED1',
      status: 'ACTIVE',
      autoRenew: true,
      creditsRemaining: null,
      creditsTotal: null,
      currentPeriodEnd: plusDays(30),
      createdAt: now.toISOString(),
    });

    const pack10 = MEMBER_PASS_PLANS.find((p) => p.id === 'plan-member-pack-10')!;
    this.creditPacks.set('pack_seed_aarav', {
      id: 'pack_seed_aarav',
      userId: member.id,
      planId: pack10.id,
      planName: pack10.name,
      creditsTotal: 10,
      creditsRemaining: 1,
      purchasedAt: now.toISOString(),
      expiresAt: plusDays(45),
    });

    this.creditLedger.push({
      id: 'led_seed_1',
      userId: member.id,
      packId: 'pack_seed_aarav',
      delta: 10,
      reason: 'Purchased 10-Class Pass (10 credits)',
      createdAt: now.toISOString(),
    });

    const s1: SessionRecord = {
      id: 'ses_vinyasa_live',
      instructorId: coach.id,
      instructorName: coach.fullName,
      title: 'Sunrise Vinyasa Flow Yoga',
      category: 'YOGA',
      level: 'ALL_LEVELS',
      equipment: 'Yoga Mat & Block',
      description: 'Breath-synchronized vinyasa transitions, hip openers, and live posture form checks.',
      liveCue: 'Sun Salutation B • Soften shoulders & breathe deeply',
      startsAt: plusHours(0),
      durationMins: 60,
      seatCapacity: 25,
      priceInr: 299,
      passEligible: true,
      status: 'LIVE',
      createdAt: now.toISOString(),
    };

    const s2: SessionRecord = {
      id: 'ses_zumba_tmrw',
      instructorId: coach.id,
      instructorName: coach.fullName,
      title: 'Bollywood Zumba Cardio Party',
      category: 'ZUMBA',
      level: 'HIGH_ENERGY',
      equipment: 'Sneakers & Water Bottle',
      description: 'High-energy Bollywood & Latin dance cardio with low-impact modifications.',
      liveCue: 'High-tempo dance cardio • Stay hydrated',
      startsAt: plusDays(1),
      durationMins: 45,
      seatCapacity: 20,
      priceInr: 349,
      passEligible: true,
      status: 'PUBLISHED',
      createdAt: now.toISOString(),
    };

    const s3: SessionRecord = {
      id: 'ses_pranayama_free',
      instructorId: coach.id,
      instructorName: coach.fullName,
      title: 'Pranayama & Guided Evening Calm',
      category: 'MEDITATION',
      level: 'BEGINNER',
      equipment: 'Quiet Space / Cushion',
      description: 'Free community breathwork & body-scan meditation for restful sleep.',
      liveCue: 'Nadi Shodhana • 4-4-6 calming breath rhythm',
      startsAt: plusDays(3),
      durationMins: 30,
      seatCapacity: 35,
      priceInr: 0,
      passEligible: true,
      status: 'PUBLISHED',
      createdAt: now.toISOString(),
    };

    for (const s of [s1, s2, s3]) this.sessions.set(s.id, s);

    this.registrations.set('reg_seed_1', {
      id: 'reg_seed_1',
      sessionId: s1.id,
      memberId: member.id,
      entitlementType: 'PACK_CREDIT',
      packId: 'pack_seed_aarav',
      status: 'CONFIRMED',
      remind24h: true,
      remind15m: true,
      registeredAt: now.toISOString(),
    });

    this.liveRooms.set('room_vinyasa_1', {
      id: 'room_vinyasa_1',
      sessionId: s1.id,
      livekitRoomName: 'mibosync_ses_vinyasa_live',
      startedAt: now.toISOString(),
      status: 'LIVE',
    });

    this.attendance.set(`room_vinyasa_1:${member.id}`, {
      id: 'att_seed_1',
      roomId: 'room_vinyasa_1',
      memberId: member.id,
      memberName: member.fullName,
      firstJoinedAt: now.toISOString(),
      totalSeconds: 900,
      status: 'PRESENT',
      handRaised: false,
      manualOverride: false,
    });

    this.roomMessages.push({
      id: 'msg_seed_1',
      roomId: 'room_vinyasa_1',
      senderId: coach.id,
      senderName: coach.fullName,
      senderRole: 'COACH',
      type: 'COACH_NOTE',
      body: 'Keep water nearby & raise hand anytime for a posture modification!',
      upvotes: 0,
      upvotedBy: [],
      isAnswered: false,
      createdAt: now.toISOString(),
    });
  }

  private expireStaleHolds(): void {
    const nowMs = Date.now();
    for (const reg of this.registrations.values()) {
      if (reg.status === 'HELD' && reg.holdExpiresAt && new Date(reg.holdExpiresAt).getTime() <= nowMs) {
        reg.status = 'CANCELLED';
      }
    }
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === normalized) return u;
    }
    return null;
  }

  async createUser(input: Omit<UserRecord, 'id' | 'streakDays' | 'createdAt'>): Promise<UserRecord> {
    const user: UserRecord = {
      ...input,
      id: this.newId('usr'),
      email: input.email.toLowerCase(),
      streakDays: 0,
      createdAt: new Date().toISOString(),
    };
    this.users.set(user.id, user);
    return user;
  }

  async updatePushToken(userId: string, token: string): Promise<boolean> {
    const u = this.users.get(userId);
    if (!u) return false;
    u.expoPushToken = token;
    return true;
  }

  async upsertCoachApplication(input: {
    coachId: string;
    specialties: WellnessCategory[];
    certificationsSummary: string;
    experienceYears: string;
    certDocUrl: string;
    kycDocUrl: string;
    payoutUpi: string;
  }): Promise<CoachApplicationRecord> {
    const coach = this.users.get(input.coachId)!;
    const existing = await this.findCoachApplicationByCoachId(input.coachId);
    const id = existing ? existing.id : this.newId('app');
    const app: CoachApplicationRecord = {
      id,
      coachId: coach.id,
      coachName: coach.fullName,
      coachEmail: coach.email,
      coachPhone: coach.phone,
      specialties: input.specialties,
      certificationsSummary: input.certificationsSummary,
      experienceYears: input.experienceYears,
      certDocUrl: input.certDocUrl,
      kycDocUrl: input.kycDocUrl,
      payoutUpi: input.payoutUpi,
      status: 'PENDING_REVIEW',
      submittedAt: new Date().toISOString(),
    };
    this.coachApplications.set(id, app);
    return app;
  }

  async findCoachApplicationByCoachId(coachId: string): Promise<CoachApplicationRecord | null> {
    for (const a of this.coachApplications.values()) {
      if (a.coachId === coachId) return a;
    }
    return null;
  }

  async listCoachApplications(status?: CoachApprovalStatus): Promise<CoachApplicationRecord[]> {
    const all = Array.from(this.coachApplications.values());
    return status ? all.filter((a) => a.status === status) : all;
  }

  async reviewCoachApplication(
    id: string,
    reviewerId: string,
    status: 'APPROVED' | 'CHANGES_REQUESTED',
    note: string,
  ): Promise<CoachApplicationRecord | null> {
    const app = this.coachApplications.get(id);
    if (!app) return null;
    app.status = status;
    app.reviewedById = reviewerId;
    app.reviewNote = note;
    app.reviewedAt = new Date().toISOString();
    return app;
  }

  async getActiveSubscription(userId: string, targetRole: 'MEMBER' | 'COACH'): Promise<SubscriptionRecord | null> {
    const nowMs = Date.now();
    for (const sub of this.subscriptions.values()) {
      if (
        sub.userId === userId &&
        sub.targetRole === targetRole &&
        sub.status === 'ACTIVE' &&
        new Date(sub.currentPeriodEnd).getTime() > nowMs
      ) {
        return sub;
      }
    }
    return null;
  }

  async createSubscription(input: Omit<SubscriptionRecord, 'id' | 'createdAt'>): Promise<SubscriptionRecord> {
    const sub: SubscriptionRecord = { ...input, id: this.newId('sub'), createdAt: new Date().toISOString() };
    this.subscriptions.set(sub.id, sub);
    return sub;
  }

  async updateSubscription(
    id: string,
    patch: Partial<Pick<SubscriptionRecord, 'status' | 'autoRenew' | 'creditsRemaining'>>,
  ): Promise<SubscriptionRecord | null> {
    const sub = this.subscriptions.get(id);
    if (!sub) return null;
    Object.assign(sub, patch);
    return sub;
  }

  async getActivePacksFifo(userId: string): Promise<CreditPackRecord[]> {
    const nowMs = Date.now();
    return Array.from(this.creditPacks.values())
      .filter((p) => p.userId === userId && p.creditsRemaining > 0 && new Date(p.expiresAt).getTime() > nowMs)
      .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime());
  }

  async createCreditPack(input: Omit<CreditPackRecord, 'id' | 'purchasedAt'>): Promise<CreditPackRecord> {
    const pack: CreditPackRecord = { ...input, id: this.newId('pack'), purchasedAt: new Date().toISOString() };
    this.creditPacks.set(pack.id, pack);
    return pack;
  }

  async adjustPackCredits(packId: string, delta: number): Promise<CreditPackRecord | null> {
    const pack = this.creditPacks.get(packId);
    if (!pack) return null;
    pack.creditsRemaining += delta;
    return pack;
  }

  async addLedgerEntry(input: Omit<CreditLedgerRecord, 'id' | 'createdAt'>): Promise<CreditLedgerRecord> {
    const entry: CreditLedgerRecord = { ...input, id: this.newId('led'), createdAt: new Date().toISOString() };
    this.creditLedger.unshift(entry);
    return entry;
  }

  async listLedger(userId: string): Promise<CreditLedgerRecord[]> {
    return this.creditLedger.filter((l) => l.userId === userId);
  }

  async createPayment(input: Omit<PaymentRecord, 'id' | 'createdAt'>): Promise<PaymentRecord> {
    const payment: PaymentRecord = { ...input, id: this.newId('pay'), createdAt: new Date().toISOString() };
    this.payments.set(payment.id, payment);
    return payment;
  }

  async listPaymentsByUser(userId: string): Promise<PaymentRecord[]> {
    return Array.from(this.payments.values()).filter((p) => p.userId === userId);
  }

  async findPaymentByOrderId(orderId: string): Promise<PaymentRecord | null> {
    for (const p of this.payments.values()) {
      if (p.providerOrderId === orderId) return p;
    }
    return null;
  }

  async markPaymentCaptured(paymentId: string, providerPaymentId: string): Promise<PaymentRecord | null> {
    const p = this.payments.get(paymentId);
    if (!p) return null;
    p.status = 'PAID';
    p.providerPaymentId = providerPaymentId;
    p.paidAt = new Date().toISOString();
    return p;
  }

  async listSessions(filters?: { category?: string; search?: string; instructorId?: string }): Promise<SessionRecord[]> {
    let list = Array.from(this.sessions.values()).filter((s) => s.status !== 'CANCELLED');
    if (filters?.category && filters.category !== 'ALL') {
      list = list.filter((s) => s.category === filters.category);
    }
    if (filters?.instructorId) {
      list = list.filter((s) => s.instructorId === filters.instructorId);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.instructorName.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q),
      );
    }
    return list.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  }

  async findSessionById(id: string): Promise<SessionRecord | null> {
    return this.sessions.get(id) ?? null;
  }

  async createSession(input: Omit<SessionRecord, 'id' | 'status' | 'createdAt'>): Promise<SessionRecord> {
    const session: SessionRecord = {
      ...input,
      id: this.newId('ses'),
      status: 'PUBLISHED',
      createdAt: new Date().toISOString(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async setSessionStatus(id: string, status: SessionRecord['status']): Promise<void> {
    const s = this.sessions.get(id);
    if (s) s.status = status;
  }

  async getCoachDailySessionCount(coachId: string, isoStartsAt: string): Promise<number> {
    const targetDay = toIstDateKey(isoStartsAt);
    let count = 0;
    for (const s of this.sessions.values()) {
      if (s.instructorId === coachId && s.status !== 'CANCELLED' && toIstDateKey(s.startsAt) === targetDay) {
        count += 1;
      }
    }
    return count;
  }

  async getActiveSeatCount(sessionId: string): Promise<number> {
    this.expireStaleHolds();
    let count = 0;
    for (const reg of this.registrations.values()) {
      if (reg.sessionId === sessionId && (reg.status === 'CONFIRMED' || reg.status === 'HELD')) {
        count += 1;
      }
    }
    return count;
  }

  async findConfirmedRegistration(sessionId: string, memberId: string): Promise<RegistrationRecord | null> {
    for (const r of this.registrations.values()) {
      if (r.sessionId === sessionId && r.memberId === memberId && r.status === 'CONFIRMED') return r;
    }
    return null;
  }

  async findRegistrationById(id: string): Promise<RegistrationRecord | null> {
    return this.registrations.get(id) ?? null;
  }

  async listMemberSchedule(
    memberId: string,
  ): Promise<Array<{ registration: RegistrationRecord; session: SessionRecord }>> {
    const out: Array<{ registration: RegistrationRecord; session: SessionRecord }> = [];
    for (const r of this.registrations.values()) {
      if (r.memberId === memberId && r.status === 'CONFIRMED') {
        const s = this.sessions.get(r.sessionId);
        if (s) out.push({ registration: r, session: s });
      }
    }
    return out;
  }

  async createRegistration(input: Omit<RegistrationRecord, 'id' | 'registeredAt'>): Promise<RegistrationRecord> {
    const reg: RegistrationRecord = { ...input, id: this.newId('reg'), registeredAt: new Date().toISOString() };
    this.registrations.set(reg.id, reg);
    return reg;
  }

  async updateRegistration(
    id: string,
    patch: Partial<Pick<RegistrationRecord, 'status' | 'holdExpiresAt' | 'remind24h' | 'remind15m'>>,
  ): Promise<RegistrationRecord | null> {
    const reg = this.registrations.get(id);
    if (!reg) return null;
    Object.assign(reg, patch);
    return reg;
  }

  async getOrCreateLiveRoom(sessionId: string): Promise<LiveRoomRecord> {
    for (const r of this.liveRooms.values()) {
      if (r.sessionId === sessionId && r.status === 'LIVE') return r;
    }
    const room: LiveRoomRecord = {
      id: this.newId('room'),
      sessionId,
      livekitRoomName: `mibosync_${sessionId}`,
      startedAt: new Date().toISOString(),
      status: 'LIVE',
    };
    this.liveRooms.set(room.id, room);
    return room;
  }

  async findLiveRoom(idOrSessionId: string): Promise<LiveRoomRecord | null> {
    const direct = this.liveRooms.get(idOrSessionId);
    if (direct) return direct;
    for (const r of this.liveRooms.values()) {
      if (r.sessionId === idOrSessionId) return r;
    }
    return null;
  }

  async findLiveRoomByName(livekitRoomName: string): Promise<LiveRoomRecord | null> {
    for (const r of this.liveRooms.values()) {
      if (r.livekitRoomName === livekitRoomName) return r;
    }
    return null;
  }

  async upsertAttendance(input: {
    roomId: string;
    memberId: string;
    memberName: string;
    firstJoinedAt?: string;
    lastLeftAt?: string;
    addSeconds?: number;
    status: 'PRESENT' | 'LATE' | 'ABSENT';
    manualOverride?: boolean;
  }): Promise<AttendanceRecord> {
    const key = `${input.roomId}:${input.memberId}`;
    const existing = this.attendance.get(key) ?? {
      id: this.newId('att'),
      roomId: input.roomId,
      memberId: input.memberId,
      memberName: input.memberName,
      totalSeconds: 0,
      status: 'ABSENT' as const,
      handRaised: false,
      manualOverride: false,
    };
    if (input.firstJoinedAt && !existing.firstJoinedAt) existing.firstJoinedAt = input.firstJoinedAt;
    if (input.lastLeftAt) existing.lastLeftAt = input.lastLeftAt;
    if (input.addSeconds) existing.totalSeconds += input.addSeconds;
    if (!existing.manualOverride) existing.status = input.status;
    this.attendance.set(key, existing);
    return existing;
  }

  async listAttendance(roomId: string): Promise<AttendanceRecord[]> {
    return Array.from(this.attendance.values()).filter((a) => a.roomId === roomId);
  }

  async overrideAttendance(attendanceId: string, status: 'PRESENT' | 'LATE' | 'ABSENT'): Promise<AttendanceRecord | null> {
    for (const a of this.attendance.values()) {
      if (a.id === attendanceId) {
        a.status = status;
        a.manualOverride = true;
        return a;
      }
    }
    return null;
  }

  async listRoomMessages(roomId: string): Promise<RoomMessageRecord[]> {
    return this.roomMessages.filter((m) => m.roomId === roomId);
  }

  async createRoomMessage(input: Omit<RoomMessageRecord, 'id' | 'createdAt'>): Promise<RoomMessageRecord> {
    const msg: RoomMessageRecord = { ...input, id: this.newId('msg'), createdAt: new Date().toISOString() };
    this.roomMessages.push(msg);
    return msg;
  }

  async toggleQuestionUpvote(questionId: string, userId: string): Promise<RoomMessageRecord | null> {
    const msg = this.roomMessages.find((m) => m.id === questionId && m.type === 'QUESTION');
    if (!msg) return null;
    const idx = msg.upvotedBy.indexOf(userId);
    if (idx >= 0) {
      msg.upvotedBy.splice(idx, 1);
      msg.upvotes = Math.max(0, msg.upvotes - 1);
    } else {
      msg.upvotedBy.push(userId);
      msg.upvotes += 1;
    }
    return msg;
  }
}
