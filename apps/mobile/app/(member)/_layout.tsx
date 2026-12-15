import React from 'react';
import { Tabs } from 'expo-router';
import { colors } from '../../src/theme';

export default function MemberTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
      <Tabs.Screen name="schedule" options={{ title: 'My Mat' }} />
      <Tabs.Screen name="passes" options={{ title: 'Passes' }} />
    </Tabs>
  );
}
