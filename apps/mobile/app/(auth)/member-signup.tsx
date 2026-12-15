import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  APP_NAME,
  MEMBER_PASS_PLANS,
  WELLNESS_CATEGORIES,
  WellnessCategory,
} from '@mibosync/shared';
import { apiRequest } from '../../src/api/client';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

export default function MemberSignupScreen() {
  const router = useRouter();
  const setSession = useMiboStore((s) => s.setSession);
  const [fullName, setFullName] = useState('Aarav Sharma');
  const [phone, setPhone] = useState('+919876543210');
  const [email, setEmail] = useState(`member_${Date.now()}@mibosync.app`);
  const [goals, setGoals] = useState<WellnessCategory[]>(['YOGA', 'ZUMBA']);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('free');
  const [loading, setLoading] = useState(false);

  const toggleGoal = (g: WellnessCategory) => {
    setGoals((prev) => (prev.includes(g) ? (prev.length > 1 ? prev.filter((x) => x !== g) : prev) : [...prev, g]));
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: { id: string; email: string; phone: string; fullName: string; role: 'MEMBER' } }>(
        '/auth/signup',
        {
          method: 'POST',
          body: { fullName, phone, email, role: 'MEMBER', goals },
        },
      );
      setSession(res.token, res.user);

      if (selectedPlanId !== 'free') {
        const plan = MEMBER_PASS_PLANS.find((p) => p.id === selectedPlanId);
        if (plan?.kind === 'MONTHLY_UNLIMITED') {
          await apiRequest('/subscriptions/start', {
            method: 'POST',
            token: res.token,
            body: { planId: plan.id, paymentMethod: 'UPI_AUTOPAY' },
          });
        } else if (plan?.kind === 'CREDIT_PACK') {
          await apiRequest('/passes/packs/checkout', {
            method: 'POST',
            token: res.token,
            body: { planId: plan.id, paymentMethod: 'UPI' },
          });
        }
      }
      router.replace('/(member)/explore');
    } catch (err) {
      Alert.alert('Sign Up', err instanceof Error ? err.message : 'Unable to register right now');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>{APP_NAME} • MEMBER REGISTRATION</Text>
      <Text style={styles.heading}>Get in Sync With Yourself</Text>

      <Text style={styles.label}>Full Name</Text>
      <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholderTextColor={colors.muted} />

      <Text style={styles.label}>Mobile Number (+91 OTP)</Text>
      <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

      <Text style={styles.label}>Email (for booking receipts)</Text>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />

      <Text style={styles.label}>Wellness Interests</Text>
      <View style={styles.chipRow}>
        {WELLNESS_CATEGORIES.map((cat) => {
          const active = goals.includes(cat);
          return (
            <Pressable key={cat} style={[styles.chip, active && styles.chipActive]} onPress={() => toggleGoal(cat)}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Optional Starter Pass</Text>
      <Pressable
        style={[styles.planCard, selectedPlanId === 'free' && styles.planCardActive]}
        onPress={() => setSelectedPlanId('free')}
      >
        <Text style={styles.planTitle}>Start Free (Pay Drop-In)</Text>
        <Text style={styles.planSub}>₹0 now • Explore live classes first</Text>
      </Pressable>

      {MEMBER_PASS_PLANS.map((plan) => (
        <Pressable
          key={plan.id}
          style={[styles.planCard, selectedPlanId === plan.id && styles.planCardActive]}
          onPress={() => setSelectedPlanId(plan.id)}
        >
          <View style={styles.rowBetween}>
            <Text style={styles.planTitle}>{plan.name}</Text>
            <Text style={styles.planPrice}>₹{plan.priceInr.toLocaleString('en-IN')}</Text>
          </View>
          <Text style={styles.planSub}>{plan.description}</Text>
        </Pressable>
      ))}

      <Pressable style={styles.submitBtn} onPress={handleSubmit} disabled={loading}>
        <Text style={styles.submitBtnText}>{loading ? 'Creating account...' : 'Create Member Account →'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 10, paddingBottom: 40 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  heading: { color: colors.text, fontSize: 22, fontWeight: '800', marginBottom: 6 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.primaryText },
  planCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  planCardActive: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  planPrice: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  planSub: { color: colors.muted, fontSize: 12 },
  submitBtn: {
    marginTop: 10,
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnText: { color: colors.primaryText, fontSize: 15, fontWeight: '700' },
});
