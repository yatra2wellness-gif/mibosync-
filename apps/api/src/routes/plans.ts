import crypto from 'node:crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  COACH_SUBSCRIPTION_PLANS,
  MEMBER_PASS_PLANS,
  packCheckoutSchema,
  startSubscriptionSchema,
} from '@mibosync/shared';
import { createRazorpayOrder } from '../services/razorpay';
import { MiboStore } from '../store/types';

const createOrderSchema = z.object({
  amountInr: z.number().int().positive(),
  receipt: z.string().min(2).max(80),
});

export async function planRoutes(app: FastifyInstance, opts: { db: MiboStore }) {
  const { db } = opts;

  app.post('/orders/razorpay', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createOrderSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const order = createRazorpayOrder(parsed.data.amountInr * 100, parsed.data.receipt);
    return reply.status(201).send({ order });
  });

  app.get('/plans', async (request, reply) => {
    const query = request.query as { role?: 'MEMBER' | 'COACH' };
    if (query.role === 'MEMBER') return reply.send({ plans: MEMBER_PASS_PLANS });
    if (query.role === 'COACH') return reply.send({ plans: COACH_SUBSCRIPTION_PLANS });
    return reply.send({
      memberPlans: MEMBER_PASS_PLANS,
      coachPlans: COACH_SUBSCRIPTION_PLANS,
    });
  });

  app.get('/me/passes', { preHandler: [app.authenticate] }, async (request, reply) => {
    const userId = request.user.sub;
    const [memberSubscription, coachSubscription, packs, ledger, payments] = await Promise.all([
      db.getActiveSubscription(userId, 'MEMBER'),
      db.getActiveSubscription(userId, 'COACH'),
      db.getActivePacksFifo(userId),
      db.listLedger(userId),
      db.listPaymentsByUser(userId),
    ]);

    return reply.send({
      memberSubscription,
      coachSubscription,
      packs,
      totalPackCredits: packs.reduce((sum, p) => sum + p.creditsRemaining, 0),
      ledger,
      payments,
    });
  });

  app.post('/passes/packs/checkout', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'MEMBER') {
      return reply.status(403).send({ error: 'MEMBER_ROLE_REQUIRED' });
    }
    const parsed = packCheckoutSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const plan = MEMBER_PASS_PLANS.find((p) => p.id === parsed.data.planId && p.kind === 'CREDIT_PACK');
    if (!plan) return reply.status(404).send({ error: 'PACK_PLAN_NOT_FOUND' });

    const now = new Date();
    const expiresAt = new Date(now.getTime() + plan.validityDays * 86400 * 1000).toISOString();

    const pack = await db.createCreditPack({
      userId: request.user.sub,
      planId: plan.id,
      planName: plan.name,
      creditsTotal: plan.creditsIncluded,
      creditsRemaining: plan.creditsIncluded,
      expiresAt,
    });

    await db.addLedgerEntry({
      userId: request.user.sub,
      packId: pack.id,
      delta: plan.creditsIncluded,
      reason: `Purchased ${plan.name} (${plan.creditsIncluded} credits)`,
    });

    const payment = await db.createPayment({
      userId: request.user.sub,
      purpose: 'PACK_PURCHASE',
      title: `${plan.name} (${plan.creditsIncluded} Credits)`,
      provider: parsed.data.paymentMethod === 'STRIPE' ? 'STRIPE' : 'RAZORPAY',
      providerPaymentId: `pay_RZP_${crypto.randomBytes(5).toString('hex')}`,
      amountInr: plan.priceInr,
      method: parsed.data.paymentMethod,
      status: 'PAID',
      paidAt: now.toISOString(),
    });

    return reply.status(201).send({ pack, payment });
  });

  app.post('/subscriptions/start', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = startSubscriptionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const userId = request.user.sub;
    const role = request.user.role;
    const now = new Date();

    if (role === 'MEMBER') {
      const plan = MEMBER_PASS_PLANS.find((p) => p.id === parsed.data.planId && p.kind === 'MONTHLY_UNLIMITED');
      if (!plan) return reply.status(404).send({ error: 'MEMBER_SUBSCRIPTION_PLAN_NOT_FOUND' });

      const prev = await db.getActiveSubscription(userId, 'MEMBER');
      if (prev) await db.updateSubscription(prev.id, { status: 'CANCELLED' });

      const providerSubscriptionId = `sub_RZP_${crypto.randomBytes(5).toString('hex')}`;
      const sub = await db.createSubscription({
        userId,
        planId: plan.id,
        targetRole: 'MEMBER',
        providerSubscriptionId,
        status: 'ACTIVE',
        autoRenew: true,
        creditsRemaining: plan.creditsIncluded,
        creditsTotal: plan.creditsIncluded,
        currentPeriodEnd: new Date(now.getTime() + plan.validityDays * 86400 * 1000).toISOString(),
      });

      await db.addLedgerEntry({
        userId,
        subscriptionId: sub.id,
        delta: plan.creditsIncluded,
        reason: `Activated ${plan.name} (${plan.creditsIncluded} monthly credits)`,
      });

      const payment = await db.createPayment({
        userId,
        purpose: 'MEMBER_SUB',
        title: `${plan.name} (${plan.creditsIncluded} Credits)`,
        provider: parsed.data.paymentMethod === 'STRIPE' ? 'STRIPE' : 'RAZORPAY',
        providerPaymentId: providerSubscriptionId,
        amountInr: plan.priceInr,
        method: parsed.data.paymentMethod,
        status: 'PAID',
        paidAt: now.toISOString(),
      });

      return reply.status(201).send({ subscription: sub, payment });
    }

    if (role === 'COACH') {
      const application = await db.findCoachApplicationByCoachId(userId);
      if (!application || application.status !== 'APPROVED') {
        return reply.status(403).send({
          error: 'ADMIN_APPROVAL_REQUIRED',
          message: 'Your KYC and Certifications must be approved by MIBOSYNC Admin before activating a Coach Plan.',
          applicationStatus: application?.status ?? 'NOT_SUBMITTED',
        });
      }

      const plan = COACH_SUBSCRIPTION_PLANS.find((p) => p.id === parsed.data.planId);
      if (!plan) return reply.status(404).send({ error: 'COACH_PLAN_NOT_FOUND' });

      const prev = await db.getActiveSubscription(userId, 'COACH');
      if (prev) await db.updateSubscription(prev.id, { status: 'CANCELLED' });

      const providerSubscriptionId = `sub_RZP_${crypto.randomBytes(5).toString('hex')}`;
      const sub = await db.createSubscription({
        userId,
        planId: plan.id,
        targetRole: 'COACH',
        providerSubscriptionId,
        status: 'ACTIVE',
        autoRenew: true,
        creditsRemaining: null,
        creditsTotal: null,
        currentPeriodEnd: new Date(now.getTime() + plan.validityDays * 86400 * 1000).toISOString(),
      });

      const payment = await db.createPayment({
        userId,
        purpose: 'COACH_SUB',
        title: `${plan.name} (${plan.limitLabel})`,
        provider: parsed.data.paymentMethod === 'STRIPE' ? 'STRIPE' : 'RAZORPAY',
        providerPaymentId: providerSubscriptionId,
        amountInr: plan.priceInr,
        method: parsed.data.paymentMethod,
        status: 'PAID',
        paidAt: now.toISOString(),
      });

      return reply.status(201).send({ subscription: sub, plan, payment });
    }

    return reply.status(403).send({ error: 'UNSUPPORTED_ROLE' });
  });

  app.post('/subscriptions/cancel', { preHandler: [app.authenticate] }, async (request, reply) => {
    const targetRole = request.user.role === 'COACH' ? 'COACH' : 'MEMBER';
    const sub = await db.getActiveSubscription(request.user.sub, targetRole);
    if (!sub) return reply.status(404).send({ error: 'NO_ACTIVE_SUBSCRIPTION' });
    const updated = await db.updateSubscription(sub.id, { autoRenew: false });
    return reply.send({ subscription: updated });
  });
}
