import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { WELLNESS_CATEGORIES, WellnessCategory } from '@mibosync/shared';
import { ApiError, apiRequest } from '../../src/api/client';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

export default function HostNewSessionScreen() {
  const router = useRouter();
  const token = useMiboStore((s) => s.token);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WellnessCategory>('YOGA');
  const [equipment, setEquipment] = useState('Yoga Mat & Water');
  const [priceInr, setPriceInr] = useState('299');
  const [seatCapacity, setSeatCapacity] = useState('25');
  const [description, setDescription] = useState('Live interactive wellness flow with form cues and Q&A.');

  const handlePublish = async () => {
    if (!token) {
      Alert.alert('Coach Login Required', 'Please complete Coach Registration & Admin Approval first.');
      return;
    }
    try {
      await apiRequest('/sessions', {
        method: 'POST',
        token,
        body: {
          title: title || 'Sunset Power Yoga',
          category,
          level: 'ALL_LEVELS',
          equipment,
          description,
          startsAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          durationMins: 45,
          seatCapacity: Number(seatCapacity) || 25,
          priceInr: Number(priceInr) || 0,
          passEligible: true,
        },
      });
      Alert.alert('Published!', 'Your live wellness session is now visible to MIBOSYNC members.');
      router.replace('/(coach)/sessions');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLAN_DAILY_LIMIT_REACHED') {
        Alert.alert('Daily Limit Reached', err.message, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Upgrade Coach Plan', onPress: () => router.push('/(coach)/plan') },
        ]);
      } else {
        Alert.alert('Unable to Publish', err instanceof Error ? err.message : 'Check approval & plan status');
      }
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Publish Wellness Session</Text>
      <Text style={styles.label}>Session Title</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="e.g., Sunset Vinyasa Flow"
        placeholderTextColor={colors.muted}
      />

      <Text style={styles.label}>Wellness Style</Text>
      <View style={styles.chipRow}>
        {WELLNESS_CATEGORIES.map((cat) => (
          <Pressable
            key={cat}
            style={[styles.chip, category === cat && styles.chipActive]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>{cat}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Equipment Needed</Text>
      <TextInput style={styles.input} value={equipment} onChangeText={setEquipment} />

      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Spot Cap</Text>
          <TextInput style={styles.input} value={seatCapacity} onChangeText={setSeatCapacity} keyboardType="number-pad" />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Drop-In (₹)</Text>
          <TextInput style={styles.input} value={priceInr} onChangeText={setPriceInr} keyboardType="number-pad" />
        </View>
      </View>

      <Text style={styles.label}>Session Notes</Text>
      <TextInput style={[styles.input, styles.textArea]} value={description} onChangeText={setDescription} multiline />

      <Pressable style={styles.primaryBtn} onPress={handlePublish}>
        <Text style={styles.primaryBtnText}>Publish Live Session</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 10, paddingBottom: 32 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '800' },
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
  textArea: { minHeight: 80, textAlignVertical: 'top' },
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
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: colors.primaryText, fontSize: 14, fontWeight: '700' },
});
