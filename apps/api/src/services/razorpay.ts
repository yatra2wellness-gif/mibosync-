import crypto from 'node:crypto';

export interface RazorpayOrderResult {
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId: string;
}

export function createRazorpayOrder(amountPaise: number, receipt: string): RazorpayOrderResult {
  const keyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_mibosync';
  const orderId = `order_RZP_${crypto.randomBytes(5).toString('hex')}`;
  void receipt;
  return {
    orderId,
    amountPaise,
    currency: 'INR',
    keyId,
  };
}

export function verifyRazorpaySignature(rawBody: string, signature: string, secret?: string): boolean {
  const webhookSecret = secret || process.env.RAZORPAY_WEBHOOK_SECRET || 'mibosync_razorpay_webhook_secret';
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export function signRazorpayPayload(rawBody: string, secret?: string): string {
  const webhookSecret = secret || process.env.RAZORPAY_WEBHOOK_SECRET || 'mibosync_razorpay_webhook_secret';
  return crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
}
