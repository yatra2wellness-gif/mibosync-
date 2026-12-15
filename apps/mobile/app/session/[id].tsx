import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../src/api/client';
import {
  RazorpayCheckoutModal,
  RazorpayCheckoutOrder,
  RazorpaySuccessResult,
} from '../../src/components/RazorpayCheckoutModal';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

interface SessionDetail {
  id: string;
  title: string;
  category: string;
  level: string;
  equipment: string;
  description: string;
  instructorName: string;
  durationMins: number;
  priceInr: number;
  seatsRemaining: number;
  seatCapacity: number;
}

export default function SessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { token, user } = useMiboStore();

  const [checkoutOrder, setCheckoutOrder] = useState<RazorpayCheckoutOrder | null>(null);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ['session', id],
    queryFn: () => apiRequest<{ session: SessionDetail }>(`/sessions/${id}`),
  });

  const requireAuth = () => {
    if (!token) {
      Alert.alert('Sign Up Required', 'Please register as a Member first.', [
        { text: 'Sign Up', onPress: () => router.push('/(auth)/member-signup') },
      ]);
      return false;
    }
    return true;
  };

  const book = async (mode: 'MEMBERSHIP' | 'PACK_CREDIT' | 'FREE') => {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      await apiRequest(`/sessions/${id}/book`, {
        method: 'POST',
        token,
        body: { mode, paymentMethod: 'UPI' },
      });
      Alert.alert('You are on the Mat!', 'Spot confirmed and reminders scheduled.');
      router.replace('/(member)/schedule');
    } catch (err) {
      Alert.alert('Booking', err instanceof Error ? err.message : 'Unable to book');
    } finally {
      setBusy(false);
    }
  };

  const startDropInCheckout = async (session: SessionDetail) => {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ order: RazorpayCheckoutOrder }>('/orders/razorpay', {
        method: 'POST',
        token,
        body: { amountInr: session.priceInr, receipt: `dropin_${session.id}` },
      });
      setCheckoutOrder(res.order);
      setCheckoutVisible(true);
    } catch (err) {
      Alert.alert('Checkout Error', err instanceof Error ? err.message : 'Unable to initialize Razorpay order');
    } finally {
      setBusy(false);
    }
  };

  const completeDropInBooking = async (result: RazorpaySuccessResult) => {
    setCheckoutVisible(false);
    setBusy(true);
    try {
      await apiRequest(`/sessions/${id}/book`, {
        method: 'POST',
        token,
        body: { mode: 'DROP_IN', paymentMethod: result.method === 'CARD' ? 'CARD' : 'UPI' },
      });
      Alert.alert('You are on the Mat!', `Drop-in confirmed (${result.paymentId}). Reminders scheduled!`);
      router.replace('/(member)/schedule');
    } catch (err) {
      Alert.alert('Booking Error', err instanceof Error ? err.message : 'Unable to finalize booking');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.session;
  if (!s) {
    return (
      <View style={styles.container}>
        <Text style={styles.muted}>Loading wellness session...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.badge}>
        {s.category} • {s.level}
      </Text>
      <Text style={styles.title}>{s.title}</Text>
      <Text style={styles.muted}>
        Coach {s.instructorName} • {s.durationMins} mins
      </Text>
      <View style={styles.infoBox}>
        <Text style={styles.infoText}>Equipment: {s.equipment}</Text>
        <Text style={styles.infoText}>
          Availability: {s.seatsRemaining} / {s.seatCapacity} spots open
        </Text>
        <Text style={styles.infoText}>Drop-In Price: {s.priceInr === 0 ? 'Free' : `₹${s.priceInr}`}</Text>
      </View>
      <Text style={styles.desc}>{s.description}</Text>

      {s.priceInr === 0 ? (
        <Pressable style={styles.primaryBtn} onPress={() => book('FREE')} disabled={busy}>
          <Text style={styles.primaryBtnText}>Book Free Spot</Text>
        </Pressable>
      ) : (
        <>
          <Pressable style={styles.primaryBtn} onPress={() => book('MEMBERSHIP')} disabled={busy}>
            <Text style={styles.primaryBtnText}>Book with Monthly Membership Credit (₹0)</Text>
          </Pressable>
          <Pressable style={styles.secondaryBtn} onPress={() => book('PACK_CREDIT')} disabled={busy}>
            <Text style={styles.secondaryBtnText}>Redeem 1 Class Pass Credit (FIFO)</Text>
          </Pressable>
          <Pressable style={styles.secondaryBtn} onPress={() => startDropInCheckout(s)} disabled={busy}>
            <Text style={styles.secondaryBtnText}>
              {busy ? 'Opening Checkout...' : `Pay Drop-In ₹${s.priceInr} (Razorpay UPI / Card)`}
            </Text>
          </Pressable>
        </>
      )}

      <RazorpayCheckoutModal
        visible={checkoutVisible}
        title={s.title}
        subtitle={`Drop-In Mat Spot • Coach ${s.instructorName}`}
        amountInr={s.priceInr}
        order={checkoutOrder}
        prefill={{ name: user?.fullName, email: user?.email, contact: user?.phone }}
        onClose={() => setCheckoutVisible(false)}
        onSuccess={completeDropInBooking}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 12 },
  badge: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 13 },
  infoBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 13,
    gap: 6,
  },
  infoText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  desc: { color: colors.text, fontSize: 14, lineHeight: 21 },
  primaryBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: colors.primaryText, fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  secondaryBtnText: { color: colors.text, fontSize: 13, fontWeight: '600' },
});
