import { describe, expect, it } from 'vitest';
import { buildApp } from '../app';
import { signRazorpayPayload } from '../services/razorpay';

describe('MIBOSYNC End-to-End API Flows', () => {
  it('enforces Admin KYC & Certification approval before Coach Plan billing and daily class quotas', async () => {
    const { app } = await buildApp();

    // 1. Register a brand new coach
    const coachSignup = await app.inject({
      method: 'POST',
      url: '/auth/signup',
      payload: {
        fullName: 'Meera Nair',
        email: 'meera@mibosync.app',
        phone: '+919820012345',
        role: 'COACH',
      },
    });
    expect(coachSignup.statusCode).toBe(201);
    const coachToken = coachSignup.json().token as string;

    // 2. Coach tries to activate Starter Coach (₹499/mo) BEFORE Admin approval -> BLOCKED (403)
    const blockedSub = await app.inject({
      method: 'POST',
      url: '/subscriptions/start',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: { planId: 'plan-coach-starter', paymentMethod: 'UPI_AUTOPAY' },
    });
    expect(blockedSub.statusCode).toBe(403);
    expect(blockedSub.json().error).toBe('ADMIN_APPROVAL_REQUIRED');

    // 3. Coach submits Certifications + KYC documents for Admin Review
    const submitApp = await app.inject({
      method: 'POST',
      url: '/coach/application',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: {
        specialties: ['YOGA', 'ZUMBA'],
        certificationsSummary: 'RYT-200 & Licensed Zumba Coach',
        experienceYears: '4 years',
        certDocUrl: 'https://storage.mibosync.app/certs/meera.pdf',
        kycDocUrl: 'https://storage.mibosync.app/kyc/meera_pan.pdf',
        payoutUpi: 'meera@okicici',
      },
    });
    expect(submitApp.statusCode).toBe(201);
    const appId = submitApp.json().application.id as string;

    // 4. Admin logs in and approves Meera's KYC & Certifications
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'admin@mibosync.app', password: 'password123' },
    });
    const adminToken = adminLogin.json().token as string;

    const approveRes = await app.inject({
      method: 'POST',
      url: `/admin/coach-applications/${appId}/approve`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { note: 'Documents verified cleanly.' },
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().application.status).toBe('APPROVED');

    // 5. Now Meera activates Starter Coach (₹499/mo — 1 class/day)
    const starterRes = await app.inject({
      method: 'POST',
      url: '/subscriptions/start',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: { planId: 'plan-coach-starter', paymentMethod: 'UPI_AUTOPAY' },
    });
    expect(starterRes.statusCode).toBe(201);
    expect(starterRes.json().plan.dailyClassLimit).toBe(1);

    // 6. Meera publishes 1st class on a target day -> SUCCEEDS (201)
    const targetDayMorning = '2026-12-20T01:30:00.000Z'; // 7:00 AM IST
    const targetDayEvening = '2026-12-20T13:00:00.000Z'; // 6:30 PM IST (same IST day)

    const cls1 = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: {
        title: 'Morning Hatha Flow',
        category: 'YOGA',
        level: 'BEGINNER',
        equipment: 'Yoga Mat',
        description: 'Gentle morning hatha yoga flow.',
        startsAt: targetDayMorning,
        durationMins: 45,
        seatCapacity: 20,
        priceInr: 249,
      },
    });
    expect(cls1.statusCode).toBe(201);

    // 7. Meera tries to publish 2nd class on same IST day under Starter (1/day) -> BLOCKED (403)
    const cls2Blocked = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: {
        title: 'Evening Zumba Burn',
        category: 'ZUMBA',
        level: 'HIGH_ENERGY',
        equipment: 'Sneakers & Water',
        description: 'High energy dance cardio.',
        startsAt: targetDayEvening,
        durationMins: 45,
        seatCapacity: 25,
        priceInr: 299,
      },
    });
    expect(cls2Blocked.statusCode).toBe(403);
    expect(cls2Blocked.json().error).toBe('PLAN_DAILY_LIMIT_REACHED');

    // 8. Meera upgrades to Pro Coach (₹999/mo — 2 classes/day) -> 2nd class now SUCCEEDS!
    const proRes = await app.inject({
      method: 'POST',
      url: '/subscriptions/start',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: { planId: 'plan-coach-pro', paymentMethod: 'UPI_AUTOPAY' },
    });
    expect(proRes.statusCode).toBe(201);

    const cls2Allowed = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: {
        title: 'Evening Zumba Burn',
        category: 'ZUMBA',
        level: 'HIGH_ENERGY',
        equipment: 'Sneakers & Water',
        description: 'High energy dance cardio.',
        startsAt: targetDayEvening,
        durationMins: 45,
        seatCapacity: 25,
        priceInr: 299,
      },
    });
    expect(cls2Allowed.statusCode).toBe(201);

    await app.close();
  });

  it('supports Member 10/15-Class Packs, 30-credit Monthly Membership, early-cancel refunds, Razorpay webhook holds, and LiveKit attendance', async () => {
    const { app } = await buildApp();

    // Login as seeded member Aarav (starts with 1 credit in 10-Class Pass)
    const memberLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'aarav@mibosync.app', password: 'password123' },
    });
    const memberToken = memberLogin.json().token as string;

    // 1. Book Tomorrow's Zumba using 1 Pack Credit (FIFO)
    const packBook = await app.inject({
      method: 'POST',
      url: '/sessions/ses_zumba_tmrw/book',
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { mode: 'PACK_CREDIT' },
    });
    expect(packBook.statusCode).toBe(201);
    expect(packBook.json().packCreditsRemaining).toBe(0);
    const regId = packBook.json().registration.id as string;

    // 2. Early cancel (>4h before start) -> automatically refunds +1 credit!
    const cancelRes = await app.inject({
      method: 'DELETE',
      url: `/registrations/${regId}`,
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().creditRefunded).toBe(true);

    // 3. Purchase 15-Class Studio Pass (₹2,199 / 60 days) & Unlimited Monthly (₹2,999 / 30 credits)
    const pack15Res = await app.inject({
      method: 'POST',
      url: '/passes/packs/checkout',
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { planId: 'plan-member-pack-15', paymentMethod: 'UPI' },
    });
    expect(pack15Res.statusCode).toBe(201);
    expect(pack15Res.json().pack.creditsTotal).toBe(15);

    const monthlyRes = await app.inject({
      method: 'POST',
      url: '/subscriptions/start',
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { planId: 'plan-member-monthly-30', paymentMethod: 'UPI_AUTOPAY' },
    });
    expect(monthlyRes.statusCode).toBe(201);
    expect(monthlyRes.json().subscription.creditsRemaining).toBe(30);

    // 4. Book Tomorrow's Zumba using Unlimited Monthly Membership -> 29/30 credits left
    const memBook = await app.inject({
      method: 'POST',
      url: '/sessions/ses_zumba_tmrw/book',
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { mode: 'MEMBERSHIP' },
    });
    expect(memBook.statusCode).toBe(201);
    expect(memBook.json().membershipCreditsRemaining).toBe(29);

    // 5. Hold spot + signed Razorpay webhook capture for another member
    const member2Signup = await app.inject({
      method: 'POST',
      url: '/auth/signup',
      payload: {
        fullName: 'Neha Verma',
        email: 'neha@mibosync.app',
        phone: '+919800011223',
        role: 'MEMBER',
      },
    });
    const nehaToken = member2Signup.json().token as string;
    const nehaId = member2Signup.json().user.id as string;

    const holdRes = await app.inject({
      method: 'POST',
      url: '/sessions/ses_vinyasa_live/hold-spot',
      headers: { authorization: `Bearer ${nehaToken}` },
    });
    expect(holdRes.statusCode).toBe(201);
    const orderId = holdRes.json().order.orderId as string;

    const webhookBody = { event: 'payment.captured', orderId, paymentId: 'pay_RZP_LIVE_991' };
    const sig = signRazorpayPayload(JSON.stringify(webhookBody));
    const whRes = await app.inject({
      method: 'POST',
      url: '/webhooks/razorpay',
      headers: { 'x-razorpay-signature': sig },
      payload: webhookBody,
    });
    expect(whRes.statusCode).toBe(200);
    expect(whRes.json().status).toBe('CONFIRMED');

    // 6. Confirmed member requests LiveKit token + LiveKit join/leave webhook records PRESENT attendance
    const lkTokenRes = await app.inject({
      method: 'POST',
      url: '/rooms/room_vinyasa_1/token',
      headers: { authorization: `Bearer ${nehaToken}` },
    });
    expect(lkTokenRes.statusCode).toBe(200);
    expect(typeof lkTokenRes.json().token).toBe('string');

    const lkWebhook = await app.inject({
      method: 'POST',
      url: '/webhooks/livekit',
      payload: {
        event: 'participant_left',
        roomName: 'mibosync_ses_vinyasa_live',
        participantIdentity: nehaId,
        joinedOffsetSeconds: 120,
        durationSeconds: 2400,
      },
    });
    expect(lkWebhook.statusCode).toBe(200);
    expect(lkWebhook.json().attendance.status).toBe('PRESENT');

    await app.close();
  });
});
