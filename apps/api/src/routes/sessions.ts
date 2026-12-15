import { FastifyInstance } from 'fastify';
import { COACH_SUBSCRIPTION_PLANS, createSessionSchema } from '@mibosync/shared';
import { MiboStore, toIstDateKey } from '../store/types';

export async function sessionRoutes(app: FastifyInstance, opts: { db: MiboStore }) {
  const { db } = opts;

  app.get('/sessions', async (request, reply) => {
    const query = request.query as { category?: string; search?: string; instructorId?: string };
    const list = await db.listSessions(query);

    const enriched = await Promise.all(
      list.map(async (s) => {
        const seatsTaken = await db.getActiveSeatCount(s.id);
        return {
          ...s,
          seatsTaken,
          seatsRemaining: Math.max(0, s.seatCapacity - seatsTaken),
        };
      }),
    );

    return reply.send({ sessions: enriched });
  });

  app.get('/sessions/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const session = await db.findSessionById(id);
    if (!session) return reply.status(404).send({ error: 'SESSION_NOT_FOUND' });

    const seatsTaken = await db.getActiveSeatCount(session.id);
    return reply.send({
      session: {
        ...session,
        seatsTaken,
        seatsRemaining: Math.max(0, session.seatCapacity - seatsTaken),
      },
    });
  });

  app.post('/sessions', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'COACH') {
      return reply.status(403).send({ error: 'COACH_ROLE_REQUIRED' });
    }

    const coachId = request.user.sub;
    const application = await db.findCoachApplicationByCoachId(coachId);
    if (!application || application.status !== 'APPROVED') {
      return reply.status(403).send({
        error: 'ADMIN_APPROVAL_REQUIRED',
        applicationStatus: application?.status ?? 'NOT_SUBMITTED',
      });
    }

    const coachSub = await db.getActiveSubscription(coachId, 'COACH');
    if (!coachSub) {
      return reply.status(402).send({
        error: 'COACH_SUBSCRIPTION_REQUIRED',
        message: 'Activate a Coach Plan (₹499, ₹999, or ₹1,999/mo) to publish live sessions.',
      });
    }

    const coachPlan = COACH_SUBSCRIPTION_PLANS.find((p) => p.id === coachSub.planId);
    if (!coachPlan) {
      return reply.status(500).send({ error: 'INVALID_COACH_PLAN' });
    }

    const parsed = createSessionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const dailyCount = await db.getCoachDailySessionCount(coachId, parsed.data.startsAt);
    if (coachPlan.dailyClassLimit !== null && dailyCount >= coachPlan.dailyClassLimit) {
      return reply.status(403).send({
        error: 'PLAN_DAILY_LIMIT_REACHED',
        message: `${coachPlan.name} allows up to ${coachPlan.limitLabel}. Upgrade your Coach Plan to schedule more sessions on ${toIstDateKey(parsed.data.startsAt)}.`,
        dayKey: toIstDateKey(parsed.data.startsAt),
        scheduledOnDay: dailyCount,
        dailyLimit: coachPlan.dailyClassLimit,
      });
    }

    const coach = await db.findUserById(coachId);
    if (!coach) return reply.status(404).send({ error: 'USER_NOT_FOUND' });

    const session = await db.createSession({
      instructorId: coachId,
      instructorName: coach.fullName,
      title: parsed.data.title,
      category: parsed.data.category,
      level: parsed.data.level,
      equipment: parsed.data.equipment,
      description: parsed.data.description,
      liveCue: parsed.data.liveCue ?? 'Warmup & breath check • Listen to your body',
      startsAt: parsed.data.startsAt,
      durationMins: parsed.data.durationMins,
      seatCapacity: parsed.data.seatCapacity,
      priceInr: parsed.data.priceInr,
      passEligible: parsed.data.passEligible,
    });

    return reply.status(201).send({
      session: {
        ...session,
        seatsTaken: 0,
        seatsRemaining: session.seatCapacity,
      },
    });
  });
}
