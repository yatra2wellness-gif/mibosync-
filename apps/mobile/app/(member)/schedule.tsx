import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { apiRequest } from '../../src/api/client';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

interface ScheduleEntry {
  registration: {
    id: string;
    entitlementType: string;
    remind24h: boolean;
    remind15m: boolean;
  };
  session: {
    id: string;
    title: string;
    instructorName: string;
    startsAt: string;
    equipment: string;
    status: string;
  };
}

export default function MemberScheduleScreen() {
  const router = useRouter();
  const token = useMiboStore((s) => s.token);
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['schedule', token],
    enabled: Boolean(token),
    queryFn: () => apiRequest<{ schedule: ScheduleEntry[] }>('/me/schedule', { token }),
  });

  const handleCancel = async (regId: string) => {
    try {
      const res = await apiRequest<{ creditRefunded: boolean }>(`/registrations/${regId}`, {
        method: 'DELETE',
        token,
      });
      Alert.alert(
        'Booking Cancelled',
        res.creditRefunded ? 'Your credit was automatically refunded!' : 'Spot released.',
      );
      queryClient.invalidateQueries({ queryKey: ['schedule'] });
    } catch (err) {
      Alert.alert('Cancel Error', err instanceof Error ? err.message : 'Unable to cancel');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>My Wellness Schedule</Text>
      {!token ? (
        <Text style={styles.muted}>Sign up or log in as a Member to manage your booked sessions and reminders.</Text>
      ) : (data?.schedule ?? []).length === 0 ? (
        <Text style={styles.muted}>No sessions booked yet — head to Explore to reserve a mat spot.</Text>
      ) : (
        (data?.schedule ?? []).map(({ registration, session }) => (
          <View key={registration.id} style={styles.card}>
            <Text style={styles.badge}>{registration.entitlementType}</Text>
            <Text style={styles.title}>{session.title}</Text>
            <Text style={styles.muted}>
              Coach {session.instructorName} • Bring: {session.equipment}
            </Text>
            <View style={styles.row}>
              <Pressable style={styles.primaryBtn} onPress={() => router.push(`/studio/${session.id}`)}>
                <Text style={styles.primaryBtnText}>
                  {session.status === 'LIVE' ? 'Join Live Studio' : 'Preview Studio'}
                </Text>
              </Pressable>
              <Pressable style={styles.cancelBtn} onPress={() => handleCancel(registration.id)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 12 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  badge: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8, marginTop: 6 },
  primaryBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: colors.primaryText, fontSize: 13, fontWeight: '700' },
  cancelBtn: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
  },
  cancelBtnText: { color: colors.error, fontSize: 13, fontWeight: '600' },
});
