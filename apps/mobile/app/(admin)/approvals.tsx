import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../src/api/client';
import { colors, spacing } from '../../src/theme';

interface CoachAppItem {
  id: string;
  coachName: string;
  specialties: string[];
  certificationsSummary: string;
  certDocUrl: string;
  kycDocUrl: string;
  payoutUpi: string;
  status: string;
}

export default function AdminApprovalsScreen() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [apps, setApps] = useState<CoachAppItem[]>([]);

  const loadQueue = async (tok: string) => {
    const res = await apiRequest<{ applications: CoachAppItem[] }>('/admin/coach-applications', { token: tok });
    setApps(res.applications);
  };

  useEffect(() => {
    apiRequest<{ token: string }>('/auth/login', {
      method: 'POST',
      body: { email: 'admin@mibosync.app', password: 'password123' },
    })
      .then((res) => {
        setAdminToken(res.token);
        return loadQueue(res.token);
      })
      .catch(() => {});
  }, []);

  const openDocument = async (label: string, url: string) => {
    if (!url) {
      Alert.alert(label, 'No document attached.');
      return;
    }
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert(label, `Document URL:\n${url}`);
      }
    } catch {
      Alert.alert(label, `Document URL:\n${url}`);
    }
  };

  const decide = async (id: string, action: 'approve' | 'request-changes') => {
    if (!adminToken) return;
    try {
      await apiRequest(`/admin/coach-applications/${id}/${action}`, {
        method: 'POST',
        token: adminToken,
        body: {
          note:
            action === 'approve'
              ? 'KYC and wellness certifications verified.'
              : 'Please upload a clearer certification scan.',
        },
      });
      Alert.alert('Updated', action === 'approve' ? 'Coach approved! Plan billing unlocked.' : 'Changes requested.');
      await loadQueue(adminToken);
    } catch (err) {
      Alert.alert('Admin Error', err instanceof Error ? err.message : 'Unable to update application');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>MIBOSYNC • ADMIN CONSOLE</Text>
      <Text style={styles.heading}>Coach KYC &amp; Certification Queue</Text>

      {apps.map((app) => (
        <View key={app.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{app.coachName}</Text>
            <Text style={[styles.status, app.status === 'APPROVED' && styles.statusApproved]}>{app.status}</Text>
          </View>
          <Text style={styles.muted}>
            {app.specialties.join(', ')} • {app.certificationsSummary}
          </Text>
          <Text style={styles.doc}>Payout UPI: {app.payoutUpi}</Text>

          <View style={styles.docRow}>
            <Pressable style={styles.docBtn} onPress={() => openDocument('Certification Document', app.certDocUrl)}>
              <Text style={styles.docBtnText}>📄 View Cert Doc</Text>
            </Pressable>
            <Pressable style={styles.docBtn} onPress={() => openDocument('KYC Document', app.kycDocUrl)}>
              <Text style={styles.docBtnText}>🪪 View KYC Doc</Text>
            </Pressable>
          </View>

          {app.status === 'PENDING_REVIEW' && (
            <View style={styles.btnRow}>
              <Pressable style={styles.approveBtn} onPress={() => decide(app.id, 'approve')}>
                <Text style={styles.approveText}>Approve Coach ✓</Text>
              </Pressable>
              <Pressable style={styles.rejectBtn} onPress={() => decide(app.id, 'request-changes')}>
                <Text style={styles.rejectText}>Request Changes</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 12, paddingBottom: 32 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '800' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  status: { color: colors.warning, fontSize: 12, fontWeight: '700' },
  statusApproved: { color: colors.success },
  muted: { color: colors.muted, fontSize: 12 },
  doc: { color: colors.text, fontSize: 12 },
  docRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  docBtn: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  docBtnText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  approveBtn: {
    flex: 1,
    backgroundColor: colors.success,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  approveText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  rejectBtn: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },
  rejectText: { color: colors.error, fontSize: 12, fontWeight: '600' },
});
