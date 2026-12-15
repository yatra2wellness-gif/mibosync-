import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { APP_NAME, APP_TAGLINE, WELLNESS_CATEGORIES } from '@mibosync/shared';
import { apiRequest } from '../../src/api/client';
import { colors, spacing } from '../../src/theme';

interface SessionItem {
  id: string;
  title: string;
  category: string;
  level: string;
  equipment: string;
  instructorName: string;
  durationMins: number;
  priceInr: number;
  status: string;
  seatsTaken: number;
  seatCapacity: number;
  seatsRemaining: number;
}

export default function MemberExploreScreen() {
  const router = useRouter();
  const [category, setCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const { data } = useQuery({
    queryKey: ['sessions', category, search],
    queryFn: () =>
      apiRequest<{ sessions: SessionItem[] }>(
        `/sessions?category=${encodeURIComponent(category)}&search=${encodeURIComponent(search)}`,
      ),
  });

  const sessions = data?.sessions ?? [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.brand}>{APP_NAME}</Text>
      <Text style={styles.tagline}>{APP_TAGLINE}</Text>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Search yoga, zumba, pilates, coaches..."
        placeholderTextColor={colors.muted}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        {(['ALL', ...WELLNESS_CATEGORIES] as const).map((cat) => {
          const active = category === cat;
          return (
            <Pressable key={cat} style={[styles.pill, active && styles.pillActive]} onPress={() => setCategory(cat)}>
              <Text style={[styles.pillText, active && styles.pillTextActive]}>{cat}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {sessions.map((s) => (
        <Pressable key={s.id} style={styles.card} onPress={() => router.push(`/session/${s.id}`)}>
          <View style={styles.rowBetween}>
            <Text style={styles.catBadge}>
              {s.category} • {s.level} {s.status === 'LIVE' ? '• LIVE' : ''}
            </Text>
            <Text style={styles.price}>{s.priceInr === 0 ? 'Free' : `₹${s.priceInr}`}</Text>
          </View>
          <Text style={styles.title}>{s.title}</Text>
          <Text style={styles.meta}>
            Coach {s.instructorName} • {s.durationMins} min • {s.equipment}
          </Text>
          <Text style={styles.seats}>
            {s.seatsRemaining} of {s.seatCapacity} spots open
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 12, paddingBottom: 32 },
  brand: { color: colors.primary, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
  tagline: { color: colors.text, fontSize: 19, fontWeight: '700' },
  search: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  pills: { gap: 8, paddingVertical: 4 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  pillTextActive: { color: colors.primaryText },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catBadge: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  price: { color: colors.text, fontSize: 14, fontWeight: '800' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 12 },
  seats: { color: colors.success, fontSize: 12, fontWeight: '600', marginTop: 2 },
});
