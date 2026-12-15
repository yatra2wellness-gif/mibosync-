import React from 'react';
import { Tabs } from 'expo-router';
import { colors } from '../../src/theme';

export default function CoachTabsLayout() {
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
      <Tabs.Screen name="sessions" options={{ title: 'Sessions' }} />
      <Tabs.Screen name="host-new" options={{ title: 'Host New' }} />
      <Tabs.Screen name="plan" options={{ title: 'Coach Plan' }} />
    </Tabs>
  );
}
