import React, { useMemo, useState } from 'react';
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { APP_NAME } from '@mibosync/shared';
import { colors, spacing } from '../theme';

export interface RazorpayCheckoutOrder {
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId: string;
}

export interface RazorpaySuccessResult {
  paymentId: string;
  orderId: string;
  signature?: string;
  method: 'UPI' | 'UPI_AUTOPAY' | 'CARD';
}

interface RazorpayCheckoutModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  amountInr: number;
  isRecurring?: boolean;
  order: RazorpayCheckoutOrder | null;
  prefill?: { name?: string; email?: string; contact?: string };
  onClose: () => void;
  onSuccess: (result: RazorpaySuccessResult) => void;
}

export function RazorpayCheckoutModal({
  visible,
  title,
  subtitle,
  amountInr,
  isRecurring = false,
  order,
  prefill,
  onClose,
  onSuccess,
}: RazorpayCheckoutModalProps) {
  const [selectedMethod, setSelectedMethod] = useState<'UPI' | 'UPI_AUTOPAY' | 'CARD'>(
    isRecurring ? 'UPI_AUTOPAY' : 'UPI',
  );

  // Use live Razorpay WebView Checkout when a real Razorpay test/live key is configured;
  // fallback to an interactive Sandbox Test Simulator when running with placeholder dev keys.
  const isSandboxPlaceholder = !order || order.keyId === 'rzp_test_mibosync';

  const checkoutHtml = useMemo(() => {
    if (!order || isSandboxPlaceholder) return '';
    const safeTitle = JSON.stringify(title);
    const safeDesc = JSON.stringify(subtitle || 'MIBOSYNC Wellness Checkout');
    const safePrefill = JSON.stringify({
      name: prefill?.name || 'MIBOSYNC User',
      email: prefill?.email || 'member@mibosync.app',
      contact: prefill?.contact || '+919820000000',
    });

    return `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
    <style>
      body { background: #0E1412; color: #F3F7F5; font-family: -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
      .msg { text-align: center; opacity: 0.85; font-size: 14px; }
    </style>
  </head>
  <body>
    <div class="msg">Opening Razorpay Secure Checkout for ${APP_NAME}...</div>
    <script>
      var options = {
        key: ${JSON.stringify(order.keyId)},
        amount: ${order.amountPaise},
        currency: ${JSON.stringify(order.currency)},
        name: ${JSON.stringify(APP_NAME)},
        description: ${safeTitle} + ' — ' + ${safeDesc},
        order_id: ${JSON.stringify(order.orderId)},
        prefill: ${safePrefill},
        theme: { color: '#2DD4BF' },
        handler: function (response) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'SUCCESS',
            paymentId: response.razorpay_payment_id,
            orderId: response.razorpay_order_id || ${JSON.stringify(order.orderId)},
            signature: response.razorpay_signature
          }));
        },
        modal: {
          ondismiss: function () {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DISMISS' }));
          }
        }
      };
      var rzp = new Razorpay(options);
      rzp.on('payment.failed', function (resp) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'FAILED', error: resp.error && resp.error.description }));
      });
      rzp.open();
    </script>
  </body>
</html>`;
  }, [order, isSandboxPlaceholder, title, subtitle, prefill]);

  const handleWebViewMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as {
        type: string;
        paymentId?: string;
        orderId?: string;
        signature?: string;
      };
      if (data.type === 'SUCCESS' && data.paymentId) {
        onSuccess({
          paymentId: data.paymentId,
          orderId: data.orderId || order?.orderId || '',
          signature: data.signature,
          method: selectedMethod,
        });
      } else {
        onClose();
      }
    } catch {
      onClose();
    }
  };

  const simulateSandboxPayment = () => {
    const fakePaymentId = `pay_RZP_test_${Date.now().toString(36)}`;
    onSuccess({
      paymentId: fakePaymentId,
      orderId: order?.orderId || `order_RZP_test_${Date.now().toString(36)}`,
      method: selectedMethod,
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={isSandboxPlaceholder} onRequestClose={onClose}>
      {isSandboxPlaceholder ? (
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.headerRow}>
              <View>
                <Text style={styles.eyebrow}>{APP_NAME} • RAZORPAY TEST CHECKOUT</Text>
                <Text style={styles.title}>{title}</Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}

            <View style={styles.amountBox}>
              <Text style={styles.amountLabel}>{isRecurring ? 'Monthly AutoPay Amount' : 'Total Payable'}</Text>
              <Text style={styles.amountValue}>
                ₹{amountInr.toLocaleString('en-IN')}
                {isRecurring ? '/mo' : ''}
              </Text>
              <Text style={styles.orderId}>Order: {order?.orderId || 'Sandbox Preview'}</Text>
            </View>

            <Text style={styles.methodLabel}>Select Payment Method</Text>
            <View style={styles.methodRow}>
              {(isRecurring ? (['UPI_AUTOPAY', 'CARD'] as const) : (['UPI', 'CARD'] as const)).map((m) => {
                const active = selectedMethod === m;
                return (
                  <Pressable
                    key={m}
                    style={[styles.methodChip, active && styles.methodChipActive]}
                    onPress={() => setSelectedMethod(m)}
                  >
                    <Text style={[styles.methodText, active && styles.methodTextActive]}>
                      {m === 'UPI_AUTOPAY' ? 'UPI AutoPay' : m === 'UPI' ? 'UPI (GPay/PhonePe)' : 'Credit / Debit Card'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.sandboxHint}>
              Running in Razorpay Sandbox Test Mode (`rzp_test_mibosync`). Set a live/test `RAZORPAY_KEY_ID` on the API server to launch Razorpay WebView Checkout automatically.
            </Text>

            <Pressable style={styles.payBtn} onPress={simulateSandboxPayment}>
              <Text style={styles.payBtnText}>
                {isRecurring
                  ? `Authorize ₹${amountInr.toLocaleString('en-IN')}/mo Test Payment ✓`
                  : `Pay ₹${amountInr.toLocaleString('en-IN')} (Test Success) ✓`}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <SafeAreaView style={styles.webviewContainer}>
          <View style={styles.webviewHeader}>
            <Text style={styles.title}>Razorpay Secure Checkout</Text>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Cancel</Text>
            </Pressable>
          </View>
          <WebView
            originWhitelist={['*']}
            source={{ html: checkoutHtml }}
            onMessage={handleWebViewMessage}
            javaScriptEnabled
            domStorageEnabled
            style={styles.webview}
          />
        </SafeAreaView>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 },
  sub: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  closeBtn: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  closeText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  amountBox: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  amountLabel: { color: colors.muted, fontSize: 12 },
  amountValue: { color: colors.primary, fontSize: 24, fontWeight: '800' },
  orderId: { color: colors.muted, fontSize: 11 },
  methodLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  methodRow: { flexDirection: 'row', gap: 8 },
  methodChip: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  methodChipActive: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  methodText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  methodTextActive: { color: colors.text, fontWeight: '700' },
  sandboxHint: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  payBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  payBtnText: { color: colors.primaryText, fontSize: 14, fontWeight: '800' },
  webviewContainer: { flex: 1, backgroundColor: colors.bg },
  webviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  webview: { flex: 1, backgroundColor: colors.bg },
});
