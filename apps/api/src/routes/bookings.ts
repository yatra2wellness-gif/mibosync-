import crypto from 'node:crypto';
import { FastifyInstance } from 'fastify';
import { bookSessionSchema, EARLY_CANCEL_HOURS, SPOT_HOLD_SECONDS } from '@mibosync/shared';
import { createRazorpayOrder, verifyRazorpaySignature } from '../services/razorpay';
import { MiboStore } from '../store/types';

export async function bookingRoutes(app: FastifyInstance, opts: { db: MiboStore }) {
  const { db } = opts;

  app.get('/me/schedule', { preHandler: [app.authenticate] }, async (request, reply) => {
    const schedule = await db.listMemberSchedule(request.user.sub);
    return reply.send({ schedule });
  });

  app.post('/sessions/:id/book', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'MEMBER') {
      return reply.status(403).send({ error: 'MEMBER_ROLE_REQUIRED' });
    }
    const { id } = request.params as { id: string };
    const session = await db.findSessionById(id);
    if (!session || session.status === 'CANCELLED') {
      return reply.status(404).send({ error: 'SESSION_NOT_FOUND' });
    }

    const parsed = bookSessionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const memberId = request.user.sub;
    const existing = await db.findConfirmedRegistration(session.id, memberId);
    if (existing) {
      return reply.status(409).send({ error: 'ALREADY_REGISTERED', registration: existing });
    }

    const seatsTaken = await db.getActiveSeatCount(session.id);
    if (seatsTaken >= session.seatCapacity) {
      return reply.status(409).send({ error: 'SESSION_FULL', waitlistAvailable: true });
    }

    const { mode, paymentMethod } = parsed.data;
    const nowIso = new Date().toISOString();

    if (mode === 'FREE') {
      if (session.priceInr > 0) {
        return reply.status(400).send({ error: 'SESSION_NOT_FREE' });
      }
      const reg = await db.createRegistration({
        sessionId: session.id,
        memberId,
        entitlementType: 'FREE',
        status: 'CONFIRMED',
        remind24h: true,
        remind15m: true,
      });
      return reply.status(201).send({ registration: reg });
    }

    if (mode === 'MEMBERSHIP') {
      if (!session.passEligible) {
        return reply.status(400).send({ error: 'SESSION_NOT_PASS_ELIGIBLE' });
      }
      const sub = await db.getActiveSubscription(memberId, 'MEMBER');
      if (!sub || !sub.creditsRemaining || sub.creditsRemaining <= 0) {
        return reply.status(402).send({ error: 'INSUFFICIENT_MEMBERSHIP_CREDITS' });
      }
      const nextCredits = sub.creditsRemaining - 1;
      await db.updateSubscription(sub.id, { creditsRemaining: nextCredits });

      const reg = await db.createRegistration({
        sessionId: session.id,
        memberId,
        entitlementType: 'MEMBERSHIP',
        subscriptionId: sub.id,
        status: 'CONFIRMED',
        remind24h: true,
        remind15m: true,
      });

      await db.addLedgerEntry({
        userId: memberId,
        subscriptionId: sub.id,
        registrationId: reg.id,
        delta: -1,
        reason: `Booked ${session.title} (Monthly Membership)`,
      });

      return reply.status(201).send({
        registration: reg,
        membershipCreditsRemaining: nextCredits,
      });
    }

    if (mode === 'PACK_CREDIT') {
      if (!session.passEligible) {
        return reply.status(400).send({ error: 'SESSION_NOT_PASS_ELIGIBLE' });
      }
      const fifoPacks = await db.getActivePacksFifo(memberId);
      const chosenPack = fifoPacks[0];
      if (!chosenPack) {
        return reply.status(402).send({ error: 'INSUFFICIENT_PACK_CREDITS' });
      }
      await db.adjustPackCredits(chosenPack.id, -1);

      const reg = await db.createRegistration({
        sessionId: session.id,
        memberId,
        entitlementType: 'PACK_CREDIT',
        packId: chosenPack.id,
        status: 'CONFIRMED',
        remind24h: true,
        remind15m: true,
      });

      await db.addLedgerEntry({
        userId: memberId,
        packId: chosenPack.id,
        registrationId: reg.id,
        delta: -1,
        reason: `Booked ${session.title} (FIFO Pack Credit)`,
      });

      const updatedPacks = await db.getActivePacksFifo(memberId);
      return reply.status(201).send({
        registration: reg,
        packIdUsed: chosenPack.id,
        packCreditsRemaining: updatedPacks.reduce((s, p) => s + p.creditsRemaining, 0),
      });
    }

    const reg = await db.createRegistration({
      sessionId: session.id,
      memberId,
      entitlementType: 'DROP_IN',
      status: 'CONFIRMED',
      remind24h: true,
      remind15m: true,
    });

    const payment = await db.createPayment({
      registrationId: reg.id,
      userId: memberId,
      purpose: 'DROP_IN',
      title: session.title,
      provider: paymentMethod === 'STRIPE' ? 'STRIPE' : 'RAZORPAY',
      providerPaymentId: `pay_RZP_${crypto.randomBytes(5).toString('hex')}`,
      amountInr: session.priceInr,
      method: paymentMethod,
      status: 'PAID',
      paidAt: nowIso,
    });

    return reply.status(201).send({ registration: reg, payment });
  });

  app.post('/sessions/:id/hold-spot', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'MEMBER') {
      return reply.status(403).send({ error: 'MEMBER_ROLE_REQUIRED' });
    }
    const { id } = request.params as { id: string };
    const session = await db.findSessionById(id);
    if (!session) return reply.status(404).send({ error: 'SESSION_NOT_FOUND' });

    const seatsTaken = await db.getActiveSeatCount(session.id);
    if (seatsTaken >= session.seatCapacity) {
      return reply.status(409).send({ error: 'SESSION_FULL' });
    }

    const holdExpiresAt = new Date(Date.now() + SPOT_HOLD_SECONDS * 1000).toISOString();
    const reg = await db.createRegistration({
      sessionId: session.id,
      memberId: request.user.sub,
      entitlementType: 'DROP_IN',
      status: 'HELD',
      holdExpiresAt,
      remind24h: true,
      remind15m: true,
    });

    const order = createRazorpayOrder(session.priceInr * 100, reg.id);
    await db.createPayment({
      registrationId: reg.id,
      userId: request.user.sub,
      purpose: 'DROP_IN',
      title: session.title,
      provider: 'RAZORPAY',
      providerOrderId: order.orderId,
      providerPaymentId: `pending_${order.orderId}`,
      amountInr: session.priceInr,
      method: 'UPI',
      status: 'CREATED',
    });

    return reply.status(201).send({ registration: reg, order });
  });

  app.post('/webhooks/razorpay', async (request, reply) => {
    const signature = String(request.headers['x-razorpay-signature'] || '');
    const rawBody = JSON.stringify(request.body ?? {});

    if (!verifyRazorpaySignature(rawBody, signature)) {
      return reply.status(401).send({ error: 'INVALID_WEBHOOK_SIGNATURE' });
    }

    const payload = request.body as {
      event?: string;
      orderId?: string;
      paymentId?: string;
    };

    if (payload.event === 'payment.captured' && payload.orderId) {
      const payment = await db.findPaymentByOrderId(payload.orderId);
      if (payment && payment.registrationId) {
        const capturedId = payload.paymentId || `pay_RZP_${crypto.randomBytes(5).toString('hex')}`;
        await db.markPaymentCaptured(payment.id, capturedId);

        const reg = await db.findRegistrationById(payment.registrationId);
        if (reg && reg.status === 'HELD') {
          await db.updateRegistration(reg.id, { status: 'CONFIRMED', holdExpiresAt: undefined });
        }
        return reply.send({ received: true, registrationId: payment.registrationId, status: 'CONFIRMED' });
      }
    }

    return reply.send({ received: true });
  });

  app.delete('/registrations/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const reg = await db.findRegistrationById(id);
    if (!reg || reg.memberId !== request.user.sub) {
      return reply.status(404).send({ error: 'REGISTRATION_NOT_FOUND' });
    }
    if (reg.status === 'CANCELLED') {
      return reply.status(409).send({ error: 'ALREADY_CANCELLED' });
    }

    const session = await db.findSessionById(reg.sessionId);
    const hoursUntilStart = session
      ? (new Date(session.startsAt).getTime() - Date.now()) / (3600 * 1000)
      : 0;
    const eligibleForCreditRefund = hoursUntilStart >= EARLY_CANCEL_HOURS;

    await db.updateRegistration(reg.id, { status: 'CANCELLED' });
    let creditRefunded = false;

    if (eligibleForCreditRefund && reg.entitlementType === 'PACK_CREDIT' && reg.packId) {
      const refunded = await db.adjustPackCredits(reg.packId, 1);
      if (refunded) {
        creditRefunded = true;
        await db.addLedgerEntry({
          userId: reg.memberId,
          packId: reg.packId,
          registrationId: reg.id,
          delta: 1,
          reason: `Early cancel refund (${session?.title ?? 'Session'})`,
        });
      }
    } else if (eligibleForCreditRefund && reg.entitlementType === 'MEMBERSHIP' && reg.subscriptionId) {
      const sub = await db.getActiveSubscription(reg.memberId, 'MEMBER');
      if (sub && sub.id === reg.subscriptionId && sub.creditsRemaining !== null && sub.creditsTotal !== null) {
        const nextCredits = Math.min(sub.creditsTotal, sub.creditsRemaining + 1);
        await db.updateSubscription(sub.id, { creditsRemaining: nextCredits });
        creditRefunded = true;
        await db.addLedgerEntry({
          userId: reg.memberId,
          subscriptionId: sub.id,
          registrationId: reg.id,
          delta: 1,
          reason: `Early cancel monthly credit refund (${session?.title ?? 'Session'})`,
        });
      }
    }

    return reply.send({ cancelled: true, creditRefunded });
  });

  app.patch('/registrations/:id/reminders', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const reg = await db.findRegistrationById(id);
    if (!reg || reg.memberId !== request.user.sub) {
      return reply.status(404).send({ error: 'REGISTRATION_NOT_FOUND' });
    }
    const body = request.body as { remind24h?: boolean; remind15m?: boolean };
    const updated = await db.updateRegistration(reg.id, {
      remind24h: typeof body.remind24h === 'boolean' ? body.remind24h : reg.remind24h,
      remind15m: typeof body.remind15m === 'boolean' ? body.remind15m : reg.remind15m,
    });
    return reply.send({ registration: updated });
  });
}
