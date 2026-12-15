import { FastifyInstance } from 'fastify';
import { loginSchema, signupSchema } from '@mibosync/shared';
import { hashPassword, verifyPassword } from '../services/password';
import { MiboStore } from '../store/types';

export async function authRoutes(app: FastifyInstance, opts: { db: MiboStore }) {
  const { db } = opts;

  app.post('/auth/signup', async (request, reply) => {
    const parsed = signupSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const input = parsed.data;
    const existing = await db.findUserByEmail(input.email);
    if (existing) {
      return reply.status(409).send({ error: 'EMAIL_ALREADY_EXISTS' });
    }

    const user = await db.createUser({
      email: input.email.toLowerCase(),
      phone: input.phone,
      fullName: input.fullName,
      passwordHash: hashPassword(input.password),
      role: input.role,
    });

    const token = app.jwt.sign({ sub: user.id, role: user.role, email: user.email });
    return reply.status(201).send({
      token,
      user: { id: user.id, email: user.email, phone: user.phone, fullName: user.fullName, role: user.role },
    });
  });

  app.post('/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const { email, password } = parsed.data;

    const user = await db.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return reply.status(401).send({ error: 'INVALID_CREDENTIALS' });
    }

    const token = app.jwt.sign({ sub: user.id, role: user.role, email: user.email });
    return reply.send({
      token,
      user: { id: user.id, email: user.email, phone: user.phone, fullName: user.fullName, role: user.role },
    });
  });

  app.get('/me', { preHandler: [app.authenticate] }, async (request, reply) => {
    const user = await db.findUserById(request.user.sub);
    if (!user) return reply.status(404).send({ error: 'USER_NOT_FOUND' });

    const coachApplication =
      user.role === 'COACH' ? await db.findCoachApplicationByCoachId(user.id) : null;
    const memberSubscription =
      user.role === 'MEMBER' ? await db.getActiveSubscription(user.id, 'MEMBER') : null;
    const coachSubscription =
      user.role === 'COACH' ? await db.getActiveSubscription(user.id, 'COACH') : null;
    const activePacks = user.role === 'MEMBER' ? await db.getActivePacksFifo(user.id) : [];

    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        role: user.role,
        streakDays: user.streakDays,
      },
      coachApplication,
      memberSubscription,
      coachSubscription,
      packCreditsRemaining: activePacks.reduce((sum, p) => sum + p.creditsRemaining, 0),
    });
  });

  app.put('/me/push-token', { preHandler: [app.authenticate] }, async (request, reply) => {
    const body = request.body as { expoPushToken?: string };
    if (!body?.expoPushToken) {
      return reply.status(400).send({ error: 'MISSING_PUSH_TOKEN' });
    }
    const ok = await db.updatePushToken(request.user.sub, body.expoPushToken);
    if (!ok) return reply.status(404).send({ error: 'USER_NOT_FOUND' });
    return reply.send({ ok: true });
  });
}
