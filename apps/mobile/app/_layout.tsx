import React from 'react';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../src/theme';

const queryClient = new QueryClient();

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/member-signup" options={{ title: 'Member Sign Up' }} />
        <Stack.Screen name="(auth)/coach-signup" options={{ title: 'Coach Registration' }} />
        <Stack.Screen name="(member)" options={{ headerShown: false }} />
        <Stack.Screen name="(coach)" options={{ headerShown: false }} />
        <Stack.Screen name="(admin)/approvals" options={{ title: 'Admin KYC Approvals' }} />
        <Stack.Screen name="session/[id]" options={{ title: 'Session Details' }} />
        <Stack.Screen name="studio/[id]" options={{ title: 'MIBOSYNC Live Studio' }} />
      </Stack>
    </QueryClientProvider>
  );
}
