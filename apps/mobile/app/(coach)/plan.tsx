import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COACH_SUBSCRIPTION_PLANS, CoachApprovalStatus, CoachSubscriptionPlan } from '@mibosync/shared';
import { apiRequest } from '../../src/api/client';
import {
  RazorpayCheckoutModal,
  RazorpayCheckoutOrder,
  RazorpaySuccessResult,
} from '../../src/components/RazorpayCheckoutModal';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

export default function CoachPlanScreen() {
  const { token, user, coachPlanId, setCoachState } = useMiboStore();
  const [selectedPlan, setSelectedPlan] = useState<CoachSubscriptionPlan | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<RazorpayCheckoutOrder | null>(null);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);

  const startCoachPlanCheckout = async (plan: CoachSubscriptionPlan) => {
    if (!token) {
      Alert.alert('Sign In Required', 'Please register & receive Admin approval as a Coach first.');
      return;
    }
    setLoadingPlanId(plan.id);
    try {
      // Enforce Admin Approval Gate BEFORE opening Razorpay billing
      const statusRes = await apiRequest<{ application: { status: CoachApprovalStatus } | null }>(
        '/coach/application/status',
        { token },
      );
      if (!statusRes.application || statusRes.application.status !== 'APPROVED') {
        Alert.alert(
          'Admin Approval Required',
          'Your KYC and Certifications must be approved by MIBOSYNC Admin before purchasing a Coach Plan.',
        );
        return;
      }

      const orderRes = await apiRequest<{ order: RazorpayCheckoutOrder }>('/orders/razorpay', {
        method: 'POST',
        token,
        body: { amountInr: plan.priceInr, receipt: `coach_${plan.id}` },
      });
      setSelectedPlan(plan);
      setCheckoutOrder(orderRes.order);
      setCheckoutVisible(true);
    } catch (err) {
      Alert.alert('Plan Activation Blocked', err instanceof Error ? err.message : 'Admin approval required');
    } finally {
      setLoadingPlanId(null);
    }
  };

  const handleCheckoutSuccess = async (result: RazorpaySuccessResult) => {
    setCheckoutVisible(false);
    if (!selectedPlan || !token) return;
    try {
      await apiRequest('/subscriptions/start', {
        method: 'POST',
        token,
        body: { planId: selectedPlan.id, paymentMethod: result.method },
      });
      setCoachState('APPROVED', selectedPlan.id);
      Alert.alert(
        'Coach Plan Active',
        `${selectedPlan.name} (${selectedPlan.limitLabel}) activated! Payment ID: ${result.paymentId}`,
      );
    } catch (err) {
      Alert.alert('Plan Activation Blocked', err instanceof Error ? err.message : 'Unable to activate plan');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Trainer Registration Plans</Text>
      <Text style={styles.sub}>Choose your daily hosting quota. Requires Admin KYC &amp; Certification approval.</Text>

      {COACH_SUBSCRIPTION_PLANS.map((plan) => {
        const active = coachPlanId === plan.id;
        return (
          <View key={plan.id} style={[styles.card, active && styles.cardActive]}>
            <View style={styles.rowBetween}>
              <Text style={styles.badge}>
                {plan.badge} • {plan.limitLabel}
              </Text>
              <Text style={styles.price}>₹{plan.priceInr}/mo</Text>
            </View>
            <Text style={styles.title}>{plan.name}</Text>
            <Text style={styles.sub}>{plan.description}</Text>
            <Pressable
              style={styles.btn}
              onPress={() => startCoachPlanCheckout(plan)}
              disabled={active || loadingPlanId === plan.id}
            >
              <Text style={styles.btnText}>
                {active
                  ? 'Current Active Plan ✓'
                  : loadingPlanId === plan.id
                    ? 'Verifying Approval...'
                    : `Switch to ${plan.name}`}
              </Text>
            </Pressable>
          </View>
        );
      })}

      <RazorpayCheckoutModal
        visible={checkoutVisible}
        title={selectedPlan ? `${selectedPlan.name} (${selectedPlan.limitLabel})` : 'Coach Plan'}
        subtitle="Monthly Trainer Hosting Subscription — Auto-renews via Razorpay"
        amountInr={selectedPlan?.priceInr || 0}
        isRecurring
        order={checkoutOrder}
        prefill={{ name: user?.fullName, email: user?.email, contact: user?.phone }}
        onClose={() => setCheckoutVisible(false)}
        onSuccess={handleCheckoutSuccess}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 12, paddingBottom: 32 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  cardActive: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  price: { color: colors.text, fontSize: 16, fontWeight: '800' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  btn: {
    marginTop: 6,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnText: { color: colors.primaryText, fontSize: 13, fontWeight: '700' },
});
