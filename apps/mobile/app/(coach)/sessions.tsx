import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { APP_NAME, COACH_SUBSCRIPTION_PLANS } from '@mibosync/shared';
import { apiRequest } from '../../src/api/client';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

interface CoachSession {
  id: string;
  title: string;
  category: string;
  priceInr: number;
  status: string;
  seatsTaken: number;
  seatCapacity: number;
}

export default function CoachSessionsScreen() {
  const router = useRouter();
  const coachPlanId = useMiboStore((s) => s.coachPlanId) ?? COACH_SUBSCRIPTION_PLANS[0].id;
  const activePlan = COACH_SUBSCRIPTION_PLANS.find((p) => p.id === coachPlanId) ?? COACH_SUBSCRIPTION_PLANS[0];

  const { data } = useQuery({
    queryKey: ['coach-sessions'],
    queryFn: () => apiRequest<{ sessions: CoachSession[] }>('/sessions'),
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>{APP_NAME} • COACH STUDIO</Text>

      <Pressable style={styles.planBanner} onPress={() => router.push('/(coach)/plan')}>
        <View>
          <Text style={styles.planTitle}>
            {activePlan.name} (₹{activePlan.priceInr}/mo)
          </Text>
          <Text style={styles.muted}>Daily Limit: {activePlan.limitLabel}</Text>
        </View>
        <Text style={styles.upgradeLink}>Upgrade →</Text>
      </Pressable>

      {(data?.sessions ?? []).map((s) => (
        <View key={s.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.badge}>
              {s.category} {s.status === 'LIVE' ? '• LIVE' : ''}
            </Text>
            <Text style={styles.price}>{s.priceInr === 0 ? 'Free' : `₹${s.priceInr}`}</Text>
          </View>
          <Text style={styles.title}>{s.title}</Text>
          <Text style={styles.muted}>
            {s.seatsTaken} / {s.seatCapacity} spots booked
          </Text>
          <Pressable style={styles.liveBtn} onPress={() => router.push(`/studio/${s.id}`)}>
            <Text style={styles.liveBtnText}>{s.status === 'LIVE' ? 'Enter Live Studio' : 'Go Live Now'}</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 12, paddingBottom: 32 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  planBanner: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 14,
    padding: 13,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  planTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  upgradeLink: { color: colors.primary, fontSize: 13, fontWeight: '700' },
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
  price: { color: colors.text, fontSize: 14, fontWeight: '800' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12 },
  liveBtn: {
    marginTop: 6,
    backgroundColor: colors.primary,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  liveBtnText: { color: colors.primaryText, fontSize: 13, fontWeight: '700' },
});
