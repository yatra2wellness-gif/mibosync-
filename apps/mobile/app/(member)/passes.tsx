import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MEMBER_PASS_PLANS, MemberPassPlan } from '@mibosync/shared';
import { apiRequest } from '../../src/api/client';
import {
  RazorpayCheckoutModal,
  RazorpayCheckoutOrder,
  RazorpaySuccessResult,
} from '../../src/components/RazorpayCheckoutModal';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

export default function MemberPassesScreen() {
  const { token, user } = useMiboStore();
  const [selectedPlan, setSelectedPlan] = useState<MemberPassPlan | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<RazorpayCheckoutOrder | null>(null);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);

  const startCheckout = async (plan: MemberPassPlan) => {
    if (!token) {
      Alert.alert('Sign In Required', 'Please sign up or sign in as a Member first.');
      return;
    }
    setLoadingPlanId(plan.id);
    try {
      const res = await apiRequest<{ order: RazorpayCheckoutOrder }>('/orders/razorpay', {
        method: 'POST',
        token,
        body: { amountInr: plan.priceInr, receipt: `pass_${plan.id}` },
      });
      setSelectedPlan(plan);
      setCheckoutOrder(res.order);
      setCheckoutVisible(true);
    } catch (err) {
      Alert.alert('Checkout Error', err instanceof Error ? err.message : 'Unable to create Razorpay order');
    } finally {
      setLoadingPlanId(null);
    }
  };

  const handlePaymentSuccess = async (result: RazorpaySuccessResult) => {
    setCheckoutVisible(false);
    if (!selectedPlan || !token) return;
    try {
      if (selectedPlan.kind === 'MONTHLY_UNLIMITED') {
        await apiRequest('/subscriptions/start', {
          method: 'POST',
          token,
          body: { planId: selectedPlan.id, paymentMethod: result.method },
        });
        Alert.alert(
          'Membership Active',
          `${selectedPlan.name} (${selectedPlan.creditsIncluded} credits) activated! Payment ID: ${result.paymentId}`,
        );
      } else {
        await apiRequest('/passes/packs/checkout', {
          method: 'POST',
          token,
          body: { planId: selectedPlan.id, paymentMethod: result.method === 'CARD' ? 'CARD' : 'UPI' },
        });
        Alert.alert(
          'Credits Added',
          `${selectedPlan.creditsIncluded} credits (${selectedPlan.validityLabel} validity) added! Payment ID: ${result.paymentId}`,
        );
      }
    } catch (err) {
      Alert.alert('Checkout Error', err instanceof Error ? err.message : 'Unable to complete purchase');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Memberships &amp; Class Passes</Text>
      <Text style={styles.sub}>Save across live Yoga, Zumba, Pilates, Meditation &amp; Mobility sessions.</Text>

      {MEMBER_PASS_PLANS.map((plan) => (
        <View key={plan.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.badge}>{plan.badge}</Text>
            <Text style={styles.price}>
              ₹{plan.priceInr.toLocaleString('en-IN')}
              {plan.autoRenews ? '/mo' : ''}
            </Text>
          </View>
          <Text style={styles.title}>{plan.name}</Text>
          <Text style={styles.desc}>{plan.description}</Text>
          <Pressable
            style={styles.btn}
            onPress={() => startCheckout(plan)}
            disabled={loadingPlanId === plan.id}
          >
            <Text style={styles.btnText}>
              {loadingPlanId === plan.id
                ? 'Opening Razorpay...'
                : plan.autoRenews
                  ? `Subscribe — ${plan.creditsIncluded} Credits`
                  : `Buy ${plan.creditsIncluded} Credits (${plan.validityLabel})`}
            </Text>
          </Pressable>
        </View>
      ))}

      <RazorpayCheckoutModal
        visible={checkoutVisible}
        title={selectedPlan?.name || 'MIBOSYNC Pass'}
        subtitle={
          selectedPlan
            ? `${selectedPlan.creditsIncluded} credits • ${selectedPlan.validityLabel} validity`
            : undefined
        }
        amountInr={selectedPlan?.priceInr || 0}
        isRecurring={Boolean(selectedPlan?.autoRenews)}
        order={checkoutOrder}
        prefill={{ name: user?.fullName, email: user?.email, contact: user?.phone }}
        onClose={() => setCheckoutVisible(false)}
        onSuccess={handlePaymentSuccess}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 12, paddingBottom: 32 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  price: { color: colors.text, fontSize: 16, fontWeight: '800' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  desc: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  btn: {
    marginTop: 6,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnText: { color: colors.primaryText, fontSize: 13, fontWeight: '700' },
});
