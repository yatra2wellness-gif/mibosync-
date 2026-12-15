import React from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { APP_NAME, APP_TAGLINE } from '@mibosync/shared';
import { colors, spacing } from '../src/theme';

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>LIVE WELLNESS</Text>
        </View>
        <Text style={styles.brand}>{APP_NAME}</Text>
        <Text style={styles.tagline}>{APP_TAGLINE}</Text>
        <Text style={styles.sub}>
          Live Yoga, Zumba, Pilates, Meditation &amp; Mobility sessions with certified coaches.
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable style={styles.primaryBtn} onPress={() => router.push('/(auth)/member-signup')}>
          <Text style={styles.primaryBtnText}>Join as a Member →</Text>
        </Pressable>

        <Pressable style={styles.secondaryBtn} onPress={() => router.push('/(auth)/coach-signup')}>
          <Text style={styles.secondaryBtnText}>Register as a Coach (KYC + Certs)</Text>
        </Pressable>

        <View style={styles.quickRow}>
          <Pressable style={styles.pill} onPress={() => router.push('/(member)/explore')}>
            <Text style={styles.pillText}>Member Demo</Text>
          </Pressable>
          <Pressable style={styles.pill} onPress={() => router.push('/(coach)/sessions')}>
            <Text style={styles.pillText}>Coach Demo</Text>
          </Pressable>
          <Pressable style={styles.pill} onPress={() => router.push('/(admin)/approvals')}>
            <Text style={styles.pillText}>Admin Queue</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.lg,
    justifyContent: 'space-between',
  },
  hero: { marginTop: 48, gap: 10 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: colors.primary, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  brand: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: 2 },
  tagline: { color: colors.primary, fontSize: 16, fontWeight: '600' },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 4 },
  actions: { gap: 12, marginBottom: 20 },
  primaryBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: colors.primaryText, fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  secondaryBtnText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  pill: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  pillText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
});
