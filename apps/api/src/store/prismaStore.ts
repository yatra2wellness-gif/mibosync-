import { PrismaClient } from '@prisma/client';
import { CoachApprovalStatus, WellnessCategory } from '@mibosync/shared';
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

export class PrismaStore implements MiboStore {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? new PrismaClient();
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      passwordHash: u.passwordHash,
      role: u.role,
      expoPushToken: u.expoPushToken ?? undefined,
      streakDays: u.streakDays,
      createdAt: u.createdAt.toISOString(),
    };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const u = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      passwordHash: u.passwordHash,
      role: u.role,
      expoPushToken: u.expoPushToken ?? undefined,
      streakDays: u.streakDays,
      createdAt: u.createdAt.toISOString(),
    };
  }

  async createUser(input: Omit<UserRecord, 'id' | 'streakDays' | 'createdAt'>): Promise<UserRecord> {
    const u = await this.prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        phone: input.phone,
        fullName: input.fullName,
        passwordHash: input.passwordHash,
        role: input.role,
        expoPushToken: input.expoPushToken,
      },
    });
    return {
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      passwordHash: u.passwordHash,
      role: u.role,
      expoPushToken: u.expoPushToken ?? undefined,
      streakDays: u.streakDays,
      createdAt: u.createdAt.toISOString(),
    };
  }

  async updatePushToken(userId: string, token: string): Promise<boolean> {
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { expoPushToken: token } });
      return true;
    } catch {
      return false;
    }
  }

  private mapCoachApp(a: {
    id: string;
    coachId: string;
    specialties: WellnessCategory[];
    certificationsSummary: string;
    experienceYears: string;
    certDocUrl: string;
    kycDocUrl: string;
    payoutUpi: string;
    status: CoachApprovalStatus;
    reviewedById: string | null;
    reviewNote: string | null;
    submittedAt: Date;
    reviewedAt: Date | null;
    coach: { fullName: string; email: string; phone: string };
  }): CoachApplicationRecord {
    return {
      id: a.id,
      coachId: a.coachId,
      coachName: a.coach.fullName,
      coachEmail: a.coach.email,
      coachPhone: a.coach.phone,
      specialties: a.specialties,
      certificationsSummary: a.certificationsSummary,
      experienceYears: a.experienceYears,
      certDocUrl: a.certDocUrl,
      kycDocUrl: a.kycDocUrl,
      payoutUpi: a.payoutUpi,
      status: a.status,
      reviewedById: a.reviewedById ?? undefined,
      reviewNote: a.reviewNote ?? undefined,
      submittedAt: a.submittedAt.toISOString(),
      reviewedAt: a.reviewedAt?.toISOString(),
    };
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
    const a = await this.prisma.coachApplication.upsert({
      where: { coachId: input.coachId },
      update: {
        specialties: input.specialties,
        certificationsSummary: input.certificationsSummary,
        experienceYears: input.experienceYears,
        certDocUrl: input.certDocUrl,
        kycDocUrl: input.kycDocUrl,
        payoutUpi: input.payoutUpi,
        status: 'PENDING_REVIEW',
        reviewNote: null,
        submittedAt: new Date(),
      },
      create: {
        coachId: input.coachId,
        specialties: input.specialties,
        certificationsSummary: input.certificationsSummary,
        experienceYears: input.experienceYears,
        certDocUrl: input.certDocUrl,
        kycDocUrl: input.kycDocUrl,
        payoutUpi: input.payoutUpi,
        status: 'PENDING_REVIEW',
      },
      include: { coach: { select: { fullName: true, email: true, phone: true } } },
    });
    return this.mapCoachApp(a);
  }

  async findCoachApplicationByCoachId(coachId: string): Promise<CoachApplicationRecord | null> {
    const a = await this.prisma.coachApplication.findUnique({
      where: { coachId },
      include: { coach: { select: { fullName: true, email: true, phone: true } } },
    });
    return a ? this.mapCoachApp(a) : null;
  }

  async listCoachApplications(status?: CoachApprovalStatus): Promise<CoachApplicationRecord[]> {
    const rows = await this.prisma.coachApplication.findMany({
      where: status ? { status } : undefined,
      orderBy: { submittedAt: 'desc' },
      include: { coach: { select: { fullName: true, email: true, phone: true } } },
    });
    return rows.map((r) => this.mapCoachApp(r));
  }

  async reviewCoachApplication(
    id: string,
    reviewerId: string,
    status: 'APPROVED' | 'CHANGES_REQUESTED',
    note: string,
  ): Promise<CoachApplicationRecord | null> {
    try {
      const a = await this.prisma.coachApplication.update({
        where: { id },
        data: { status, reviewedById: reviewerId, reviewNote: note, reviewedAt: new Date() },
        include: { coach: { select: { fullName: true, email: true, phone: true } } },
      });
      return this.mapCoachApp(a);
    } catch {
      return null;
    }
  }

  async getActiveSubscription(userId: string, targetRole: 'MEMBER' | 'COACH'): Promise<SubscriptionRecord | null> {
    const sub = await this.prisma.userSubscription.findFirst({
      where: {
        userId,
        targetRole,
        status: 'ACTIVE',
        currentPeriodEnd: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) return null;
    return {
      id: sub.id,
      userId: sub.userId,
      planId: sub.planId,
      targetRole: sub.targetRole as 'MEMBER' | 'COACH',
      providerSubscriptionId: sub.providerSubscriptionId,
      status: sub.status,
      autoRenew: sub.autoRenew,
      creditsRemaining: sub.creditsRemaining,
      creditsTotal: sub.creditsTotal,
      currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
      createdAt: sub.createdAt.toISOString(),
    };
  }

  async createSubscription(input: Omit<SubscriptionRecord, 'id' | 'createdAt'>): Promise<SubscriptionRecord> {
    const sub = await this.prisma.userSubscription.create({
      data: {
        userId: input.userId,
        planId: input.planId,
        targetRole: input.targetRole,
        providerSubscriptionId: input.providerSubscriptionId,
        status: input.status,
        autoRenew: input.autoRenew,
        creditsRemaining: input.creditsRemaining,
        creditsTotal: input.creditsTotal,
        currentPeriodEnd: new Date(input.currentPeriodEnd),
      },
    });
    return {
      id: sub.id,
      userId: sub.userId,
      planId: sub.planId,
      targetRole: sub.targetRole as 'MEMBER' | 'COACH',
      providerSubscriptionId: sub.providerSubscriptionId,
      status: sub.status,
      autoRenew: sub.autoRenew,
      creditsRemaining: sub.creditsRemaining,
      creditsTotal: sub.creditsTotal,
      currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
      createdAt: sub.createdAt.toISOString(),
    };
  }

  async updateSubscription(
    id: string,
    patch: Partial<Pick<SubscriptionRecord, 'status' | 'autoRenew' | 'creditsRemaining'>>,
  ): Promise<SubscriptionRecord | null> {
    try {
      const sub = await this.prisma.userSubscription.update({
        where: { id },
        data: patch,
      });
      return {
        id: sub.id,
        userId: sub.userId,
        planId: sub.planId,
        targetRole: sub.targetRole as 'MEMBER' | 'COACH',
        providerSubscriptionId: sub.providerSubscriptionId,
        status: sub.status,
        autoRenew: sub.autoRenew,
        creditsRemaining: sub.creditsRemaining,
        creditsTotal: sub.creditsTotal,
        currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
        createdAt: sub.createdAt.toISOString(),
      };
    } catch {
      return null;
    }
  }

  async getActivePacksFifo(userId: string): Promise<CreditPackRecord[]> {
    const packs = await this.prisma.creditPack.findMany({
      where: {
        userId,
        creditsRemaining: { gt: 0 },
        expiresAt: { gt: new Date() },
      },
      orderBy: { expiresAt: 'asc' },
    });
    return packs.map((p) => ({
      id: p.id,
      userId: p.userId,
      planId: p.planId,
      planName: p.planName,
      creditsTotal: p.creditsTotal,
      creditsRemaining: p.creditsRemaining,
      purchasedAt: p.purchasedAt.toISOString(),
      expiresAt: p.expiresAt.toISOString(),
    }));
  }

  async createCreditPack(input: Omit<CreditPackRecord, 'id' | 'purchasedAt'>): Promise<CreditPackRecord> {
    const p = await this.prisma.creditPack.create({
      data: {
        userId: input.userId,
        planId: input.planId,
        planName: input.planName,
        creditsTotal: input.creditsTotal,
        creditsRemaining: input.creditsRemaining,
        expiresAt: new Date(input.expiresAt),
      },
    });
    return {
      id: p.id,
      userId: p.userId,
      planId: p.planId,
      planName: p.planName,
      creditsTotal: p.creditsTotal,
      creditsRemaining: p.creditsRemaining,
      purchasedAt: p.purchasedAt.toISOString(),
      expiresAt: p.expiresAt.toISOString(),
    };
  }

  async adjustPackCredits(packId: string, delta: number): Promise<CreditPackRecord | null> {
    try {
      const p = await this.prisma.creditPack.update({
        where: { id: packId },
        data: { creditsRemaining: { increment: delta } },
      });
      return {
        id: p.id,
        userId: p.userId,
        planId: p.planId,
        planName: p.planName,
        creditsTotal: p.creditsTotal,
        creditsRemaining: p.creditsRemaining,
        purchasedAt: p.purchasedAt.toISOString(),
        expiresAt: p.expiresAt.toISOString(),
      };
    } catch {
      return null;
    }
  }

  async addLedgerEntry(input: Omit<CreditLedgerRecord, 'id' | 'createdAt'>): Promise<CreditLedgerRecord> {
    const entry = await this.prisma.creditLedger.create({
      data: {
        userId: input.userId,
        packId: input.packId,
        subscriptionId: input.subscriptionId,
        registrationId: input.registrationId,
        delta: input.delta,
        reason: input.reason,
      },
    });
    return {
      id: entry.id,
      userId: entry.userId,
      packId: entry.packId ?? undefined,
      subscriptionId: entry.subscriptionId ?? undefined,
      registrationId: entry.registrationId ?? undefined,
      delta: entry.delta,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString(),
    };
  }

  async listLedger(userId: string): Promise<CreditLedgerRecord[]> {
    const rows = await this.prisma.creditLedger.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((entry) => ({
      id: entry.id,
      userId: entry.userId,
      packId: entry.packId ?? undefined,
      subscriptionId: entry.subscriptionId ?? undefined,
      registrationId: entry.registrationId ?? undefined,
      delta: entry.delta,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString(),
    }));
  }

  async createPayment(input: Omit<PaymentRecord, 'id' | 'createdAt'>): Promise<PaymentRecord> {
    const p = await this.prisma.payment.create({
      data: {
        registrationId: input.registrationId,
        userId: input.userId,
        purpose: input.purpose,
        title: input.title,
        provider: input.provider,
        method: input.method,
        providerOrderId: input.providerOrderId,
        providerPaymentId: input.providerPaymentId,
        amountMinorUnits: input.amountInr * 100,
        status: input.status,
        paidAt: input.paidAt ? new Date(input.paidAt) : null,
      },
    });
    return {
      id: p.id,
      registrationId: p.registrationId ?? undefined,
      userId: p.userId,
      purpose: p.purpose,
      title: p.title,
      provider: p.provider as 'RAZORPAY' | 'STRIPE',
      providerOrderId: p.providerOrderId ?? undefined,
      providerPaymentId: p.providerPaymentId,
      amountInr: Math.round(p.amountMinorUnits / 100),
      method: p.method,
      status: p.status,
      paidAt: p.paidAt?.toISOString(),
      createdAt: p.createdAt.toISOString(),
    };
  }

  async listPaymentsByUser(userId: string): Promise<PaymentRecord[]> {
    const rows = await this.prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((p) => ({
      id: p.id,
      registrationId: p.registrationId ?? undefined,
      userId: p.userId,
      purpose: p.purpose,
      title: p.title,
      provider: p.provider as 'RAZORPAY' | 'STRIPE',
      providerOrderId: p.providerOrderId ?? undefined,
      providerPaymentId: p.providerPaymentId,
      amountInr: Math.round(p.amountMinorUnits / 100),
      method: p.method,
      status: p.status,
      paidAt: p.paidAt?.toISOString(),
      createdAt: p.createdAt.toISOString(),
    }));
  }

  async findPaymentByOrderId(orderId: string): Promise<PaymentRecord | null> {
    const p = await this.prisma.payment.findFirst({ where: { providerOrderId: orderId } });
    if (!p) return null;
    return {
      id: p.id,
      registrationId: p.registrationId ?? undefined,
      userId: p.userId,
      purpose: p.purpose,
      title: p.title,
      provider: p.provider as 'RAZORPAY' | 'STRIPE',
      providerOrderId: p.providerOrderId ?? undefined,
      providerPaymentId: p.providerPaymentId,
      amountInr: Math.round(p.amountMinorUnits / 100),
      method: p.method,
      status: p.status,
      paidAt: p.paidAt?.toISOString(),
      createdAt: p.createdAt.toISOString(),
    };
  }

  async markPaymentCaptured(paymentId: string, providerPaymentId: string): Promise<PaymentRecord | null> {
    try {
      const p = await this.prisma.payment.update({
        where: { id: paymentId },
        data: { status: 'PAID', providerPaymentId, paidAt: new Date() },
      });
      return {
        id: p.id,
        registrationId: p.registrationId ?? undefined,
        userId: p.userId,
        purpose: p.purpose,
        title: p.title,
        provider: p.provider as 'RAZORPAY' | 'STRIPE',
        providerOrderId: p.providerOrderId ?? undefined,
        providerPaymentId: p.providerPaymentId,
        amountInr: Math.round(p.amountMinorUnits / 100),
        method: p.method,
        status: p.status,
        paidAt: p.paidAt?.toISOString(),
        createdAt: p.createdAt.toISOString(),
      };
    } catch {
      return null;
    }
  }

  private mapSession(s: {
    id: string;
    instructorId: string;
    instructor: { fullName: string };
    title: string;
    category: WellnessCategory;
    level: SessionRecord['level'];
    equipment: string;
    description: string;
    liveCue: string | null;
    startsAt: Date;
    durationMins: number;
    seatCapacity: number;
    priceMinorUnits: number;
    passEligible: boolean;
    status: SessionRecord['status'];
    createdAt: Date;
  }): SessionRecord {
    return {
      id: s.id,
      instructorId: s.instructorId,
      instructorName: s.instructor.fullName,
      title: s.title,
      category: s.category,
      level: s.level,
      equipment: s.equipment,
      description: s.description,
      liveCue: s.liveCue ?? undefined,
      startsAt: s.startsAt.toISOString(),
      durationMins: s.durationMins,
      seatCapacity: s.seatCapacity,
      priceInr: Math.round(s.priceMinorUnits / 100),
      passEligible: s.passEligible,
      status: s.status,
      createdAt: s.createdAt.toISOString(),
    };
  }

  async listSessions(filters?: { category?: string; search?: string; instructorId?: string }): Promise<SessionRecord[]> {
    const rows = await this.prisma.session.findMany({
      where: {
        status: { not: 'CANCELLED' },
        category:
          filters?.category && filters.category !== 'ALL'
            ? (filters.category as WellnessCategory)
            : undefined,
        instructorId: filters?.instructorId,
        ...(filters?.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { instructor: { fullName: { contains: filters.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: { instructor: { select: { fullName: true } } },
      orderBy: { startsAt: 'asc' },
    });
    return rows.map((r) => this.mapSession(r));
  }

  async findSessionById(id: string): Promise<SessionRecord | null> {
    const s = await this.prisma.session.findUnique({
      where: { id },
      include: { instructor: { select: { fullName: true } } },
    });
    return s ? this.mapSession(s) : null;
  }

  async createSession(input: Omit<SessionRecord, 'id' | 'status' | 'createdAt'>): Promise<SessionRecord> {
    const s = await this.prisma.session.create({
      data: {
        instructorId: input.instructorId,
        title: input.title,
        category: input.category,
        level: input.level,
        equipment: input.equipment,
        description: input.description,
        liveCue: input.liveCue,
        startsAt: new Date(input.startsAt),
        durationMins: input.durationMins,
        seatCapacity: input.seatCapacity,
        priceMinorUnits: input.priceInr * 100,
        passEligible: input.passEligible,
        status: 'PUBLISHED',
      },
      include: { instructor: { select: { fullName: true } } },
    });
    return this.mapSession(s);
  }

  async setSessionStatus(id: string, status: SessionRecord['status']): Promise<void> {
    await this.prisma.session.update({ where: { id }, data: { status } });
  }

  async getCoachDailySessionCount(coachId: string, isoStartsAt: string): Promise<number> {
    const targetDay = toIstDateKey(isoStartsAt);
    const coachSessions = await this.prisma.session.findMany({
      where: { instructorId: coachId, status: { not: 'CANCELLED' } },
      select: { startsAt: true },
    });
    return coachSessions.filter((s) => toIstDateKey(s.startsAt.toISOString()) === targetDay).length;
  }

  async getActiveSeatCount(sessionId: string): Promise<number> {
    const now = new Date();
    // Expire stale holds first
    await this.prisma.registration.updateMany({
      where: { sessionId, status: 'HELD', holdExpiresAt: { lte: now } },
      data: { status: 'CANCELLED' },
    });
    return this.prisma.registration.count({
      where: { sessionId, status: { in: ['CONFIRMED', 'HELD'] } },
    });
  }

  private mapRegistration(r: {
    id: string;
    sessionId: string;
    memberId: string;
    entitlementType: RegistrationRecord['entitlementType'];
    packId: string | null;
    subscriptionId: string | null;
    status: RegistrationRecord['status'];
    holdExpiresAt: Date | null;
    remind24h: boolean;
    remind15m: boolean;
    registeredAt: Date;
  }): RegistrationRecord {
    return {
      id: r.id,
      sessionId: r.sessionId,
      memberId: r.memberId,
      entitlementType: r.entitlementType,
      packId: r.packId ?? undefined,
      subscriptionId: r.subscriptionId ?? undefined,
      status: r.status,
      holdExpiresAt: r.holdExpiresAt?.toISOString(),
      remind24h: r.remind24h,
      remind15m: r.remind15m,
      registeredAt: r.registeredAt.toISOString(),
    };
  }

  async findConfirmedRegistration(sessionId: string, memberId: string): Promise<RegistrationRecord | null> {
    const r = await this.prisma.registration.findFirst({
      where: { sessionId, memberId, status: 'CONFIRMED' },
    });
    return r ? this.mapRegistration(r) : null;
  }

  async findRegistrationById(id: string): Promise<RegistrationRecord | null> {
    const r = await this.prisma.registration.findUnique({ where: { id } });
    return r ? this.mapRegistration(r) : null;
  }

  async listMemberSchedule(
    memberId: string,
  ): Promise<Array<{ registration: RegistrationRecord; session: SessionRecord }>> {
    const rows = await this.prisma.registration.findMany({
      where: { memberId, status: 'CONFIRMED' },
      include: { session: { include: { instructor: { select: { fullName: true } } } } },
      orderBy: { registeredAt: 'desc' },
    });
    return rows.map((r) => ({
      registration: this.mapRegistration(r),
      session: this.mapSession(r.session),
    }));
  }

  async createRegistration(input: Omit<RegistrationRecord, 'id' | 'registeredAt'>): Promise<RegistrationRecord> {
    const r = await this.prisma.registration.upsert({
      where: { sessionId_memberId: { sessionId: input.sessionId, memberId: input.memberId } },
      update: {
        entitlementType: input.entitlementType,
        packId: input.packId,
        subscriptionId: input.subscriptionId,
        status: input.status,
        holdExpiresAt: input.holdExpiresAt ? new Date(input.holdExpiresAt) : null,
      },
      create: {
        sessionId: input.sessionId,
        memberId: input.memberId,
        entitlementType: input.entitlementType,
        packId: input.packId,
        subscriptionId: input.subscriptionId,
        status: input.status,
        holdExpiresAt: input.holdExpiresAt ? new Date(input.holdExpiresAt) : null,
        remind24h: input.remind24h,
        remind15m: input.remind15m,
      },
    });
    return this.mapRegistration(r);
  }

  async updateRegistration(
    id: string,
    patch: Partial<Pick<RegistrationRecord, 'status' | 'holdExpiresAt' | 'remind24h' | 'remind15m'>>,
  ): Promise<RegistrationRecord | null> {
    try {
      const r = await this.prisma.registration.update({
        where: { id },
        data: {
          status: patch.status,
          holdExpiresAt: patch.holdExpiresAt === undefined ? undefined : patch.holdExpiresAt ? new Date(patch.holdExpiresAt) : null,
          remind24h: patch.remind24h,
          remind15m: patch.remind15m,
        },
      });
      return this.mapRegistration(r);
    } catch {
      return null;
    }
  }

  async getOrCreateLiveRoom(sessionId: string): Promise<LiveRoomRecord> {
    const existing = await this.prisma.liveRoom.findFirst({ where: { sessionId, status: 'LIVE' } });
    if (existing) {
      return {
        id: existing.id,
        sessionId: existing.sessionId,
        livekitRoomName: existing.livekitRoomName,
        startedAt: existing.startedAt.toISOString(),
        endedAt: existing.endedAt?.toISOString(),
        status: 'LIVE',
      };
    }
    const created = await this.prisma.liveRoom.create({
      data: {
        sessionId,
        livekitRoomName: `mibosync_${sessionId}`,
        status: 'LIVE',
      },
    });
    return {
      id: created.id,
      sessionId: created.sessionId,
      livekitRoomName: created.livekitRoomName,
      startedAt: created.startedAt.toISOString(),
      status: 'LIVE',
    };
  }

  async findLiveRoom(idOrSessionId: string): Promise<LiveRoomRecord | null> {
    const r = await this.prisma.liveRoom.findFirst({
      where: { OR: [{ id: idOrSessionId }, { sessionId: idOrSessionId }] },
    });
    if (!r) return null;
    return {
      id: r.id,
      sessionId: r.sessionId,
      livekitRoomName: r.livekitRoomName,
      startedAt: r.startedAt.toISOString(),
      endedAt: r.endedAt?.toISOString(),
      status: r.status as 'LIVE' | 'ENDED',
    };
  }

  async findLiveRoomByName(livekitRoomName: string): Promise<LiveRoomRecord | null> {
    const r = await this.prisma.liveRoom.findUnique({ where: { livekitRoomName } });
    if (!r) return null;
    return {
      id: r.id,
      sessionId: r.sessionId,
      livekitRoomName: r.livekitRoomName,
      startedAt: r.startedAt.toISOString(),
      endedAt: r.endedAt?.toISOString(),
      status: r.status as 'LIVE' | 'ENDED',
    };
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
    const row = await this.prisma.attendanceLog.upsert({
      where: { roomId_memberId: { roomId: input.roomId, memberId: input.memberId } },
      update: {
        lastLeftAt: input.lastLeftAt ? new Date(input.lastLeftAt) : undefined,
        totalSeconds: input.addSeconds ? { increment: input.addSeconds } : undefined,
        status: input.status,
      },
      create: {
        roomId: input.roomId,
        memberId: input.memberId,
        firstJoinedAt: input.firstJoinedAt ? new Date(input.firstJoinedAt) : new Date(),
        lastLeftAt: input.lastLeftAt ? new Date(input.lastLeftAt) : null,
        totalSeconds: input.addSeconds ?? 0,
        status: input.status,
        manualOverride: Boolean(input.manualOverride),
      },
      include: { member: { select: { fullName: true } } },
    });
    return {
      id: row.id,
      roomId: row.roomId,
      memberId: row.memberId,
      memberName: row.member.fullName,
      firstJoinedAt: row.firstJoinedAt?.toISOString(),
      lastLeftAt: row.lastLeftAt?.toISOString(),
      totalSeconds: row.totalSeconds,
      status: row.status,
      handRaised: row.handRaised,
      manualOverride: row.manualOverride,
    };
  }

  async listAttendance(roomId: string): Promise<AttendanceRecord[]> {
    const rows = await this.prisma.attendanceLog.findMany({
      where: { roomId },
      include: { member: { select: { fullName: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      roomId: row.roomId,
      memberId: row.memberId,
      memberName: row.member.fullName,
      firstJoinedAt: row.firstJoinedAt?.toISOString(),
      lastLeftAt: row.lastLeftAt?.toISOString(),
      totalSeconds: row.totalSeconds,
      status: row.status,
      handRaised: row.handRaised,
      manualOverride: row.manualOverride,
    }));
  }

  async overrideAttendance(attendanceId: string, status: 'PRESENT' | 'LATE' | 'ABSENT'): Promise<AttendanceRecord | null> {
    try {
      const row = await this.prisma.attendanceLog.update({
        where: { id: attendanceId },
        data: { status, manualOverride: true },
        include: { member: { select: { fullName: true } } },
      });
      return {
        id: row.id,
        roomId: row.roomId,
        memberId: row.memberId,
        memberName: row.member.fullName,
        firstJoinedAt: row.firstJoinedAt?.toISOString(),
        lastLeftAt: row.lastLeftAt?.toISOString(),
        totalSeconds: row.totalSeconds,
        status: row.status,
        handRaised: row.handRaised,
        manualOverride: row.manualOverride,
      };
    } catch {
      return null;
    }
  }

  async listRoomMessages(roomId: string): Promise<RoomMessageRecord[]> {
    const rows = await this.prisma.roomMessage.findMany({
      where: { roomId },
      include: { sender: { select: { fullName: true, role: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((m) => ({
      id: m.id,
      roomId: m.roomId,
      senderId: m.senderId,
      senderName: m.sender.fullName,
      senderRole: m.sender.role,
      type: m.type,
      body: m.body,
      upvotes: m.upvotes,
      upvotedBy: m.upvotedBy,
      isAnswered: m.isAnswered,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async createRoomMessage(input: Omit<RoomMessageRecord, 'id' | 'createdAt'>): Promise<RoomMessageRecord> {
    const m = await this.prisma.roomMessage.create({
      data: {
        roomId: input.roomId,
        senderId: input.senderId,
        type: input.type,
        body: input.body,
        upvotes: input.upvotes,
        upvotedBy: input.upvotedBy,
        isAnswered: input.isAnswered,
      },
      include: { sender: { select: { fullName: true, role: true } } },
    });
    return {
      id: m.id,
      roomId: m.roomId,
      senderId: m.senderId,
      senderName: m.sender.fullName,
      senderRole: m.sender.role,
      type: m.type,
      body: m.body,
      upvotes: m.upvotes,
      upvotedBy: m.upvotedBy,
      isAnswered: m.isAnswered,
      createdAt: m.createdAt.toISOString(),
    };
  }

  async toggleQuestionUpvote(questionId: string, userId: string): Promise<RoomMessageRecord | null> {
    const existing = await this.prisma.roomMessage.findUnique({ where: { id: questionId } });
    if (!existing || existing.type !== 'QUESTION') return null;

    const already = existing.upvotedBy.includes(userId);
    const nextUpvotedBy = already
      ? existing.upvotedBy.filter((u) => u !== userId)
      : [...existing.upvotedBy, userId];

    const m = await this.prisma.roomMessage.update({
      where: { id: questionId },
      data: { upvotedBy: nextUpvotedBy, upvotes: nextUpvotedBy.length },
      include: { sender: { select: { fullName: true, role: true } } },
    });
    return {
      id: m.id,
      roomId: m.roomId,
      senderId: m.senderId,
      senderName: m.sender.fullName,
      senderRole: m.sender.role,
      type: m.type,
      body: m.body,
      upvotes: m.upvotes,
      upvotedBy: m.upvotedBy,
      isAnswered: m.isAnswered,
      createdAt: m.createdAt.toISOString(),
    };
  }
}
