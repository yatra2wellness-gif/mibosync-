import { describe, expect, it } from 'vitest';
import { buildApp } from '../app';

describe('Coach KYC & Certification Document Uploads', () => {
  it('allows coach to upload PDF/JPG, lets Admin preview it, and blocks unauthorized members', async () => {
    const { app } = await buildApp();

    const coachLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ananya@mibosync.app', password: 'password123' },
    });
    const coachToken = coachLogin.json().token as string;

    // 1. Reject disallowed MIME type
    const badUpload = await app.inject({
      method: 'POST',
      url: '/uploads/coach-doc',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: {
        docType: 'CERTIFICATION',
        fileName: 'malware.exe',
        mimeType: 'application/x-msdownload',
        contentBase64: Buffer.from('not-a-pdf').toString('base64'),
      },
    });
    expect(badUpload.statusCode).toBe(400);
    expect(badUpload.json().error).toBe('UNSUPPORTED_FILE_TYPE');

    // 2. Upload valid PDF certification
    const pdfPayload = Buffer.from('%PDF-1.4 MIBOSYNC RYT-500 Certificate').toString('base64');
    const certUpload = await app.inject({
      method: 'POST',
      url: '/uploads/coach-doc',
      headers: { authorization: `Bearer ${coachToken}` },
      payload: {
        docType: 'CERTIFICATION',
        fileName: 'RYT500_Cert.pdf',
        mimeType: 'application/pdf',
        contentBase64: pdfPayload,
      },
    });
    expect(certUpload.statusCode).toBe(201);
    const key = certUpload.json().document.key as string;
    expect(certUpload.json().document.url).toContain(`/uploads/${key}`);

    // 3. Admin can inspect the uploaded document (200)
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'admin@mibosync.app', password: 'password123' },
    });
    const adminToken = adminLogin.json().token as string;

    const adminFetch = await app.inject({
      method: 'GET',
      url: `/uploads/${key}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminFetch.statusCode).toBe(200);
    expect(adminFetch.headers['content-type']).toContain('application/pdf');

    // 4. Unrelated member is blocked from viewing coach KYC/Cert doc (403)
    const memberLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'aarav@mibosync.app', password: 'password123' },
    });
    const memberToken = memberLogin.json().token as string;

    const memberFetch = await app.inject({
      method: 'GET',
      url: `/uploads/${key}`,
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(memberFetch.statusCode).toBe(403);
    expect(memberFetch.json().error).toBe('DOCUMENT_ACCESS_DENIED');

    // 5. Authenticated member can initialize a Razorpay test order for checkout
    const orderRes = await app.inject({
      method: 'POST',
      url: '/orders/razorpay',
      headers: { authorization: `Bearer ${memberToken}` },
      payload: { amountInr: 2199, receipt: 'pass_member_pack_15' },
    });
    expect(orderRes.statusCode).toBe(201);
    expect(orderRes.json().order.amountPaise).toBe(219900);
    expect(orderRes.json().order.currency).toBe('INR');

    await app.close();
  });
});
