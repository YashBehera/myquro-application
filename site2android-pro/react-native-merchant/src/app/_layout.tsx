import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { BACKEND_URL } from '../config';
import { initBackendKeepAlive } from '../utils/backendKeepAlive';
import {
  ensureMerchantNotificationChannels,
  registerMerchantPushToken,
} from '../services/pushNotifications';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 1000 * 60 * 5, // 5 minutes
    },
  },
});

import KitchenAlarmAudio from '../components/KitchenAlarmAudio';

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <View style={crashStyles.container}>
      <Text style={crashStyles.title}>Something went wrong</Text>
      <Text style={crashStyles.message} numberOfLines={4}>
        {error?.message || 'Unexpected app error. Please tap retry.'}
      </Text>
      <TouchableOpacity style={crashStyles.button} onPress={retry} activeOpacity={0.85}>
        <Text style={crashStyles.buttonText}>Retry</Text>
      </TouchableOpacity>
    </View>
  );
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[MerchantRootErrorBoundary]', error);
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorBoundary
          error={this.state.error}
          retry={() => this.setState({ error: null })}
        />
      );
    }
    return this.props.children;
  }
}

export default function RootLayout() {
  useEffect(() => {
    const cleanup = initBackendKeepAlive(BACKEND_URL);
    void ensureMerchantNotificationChannels().then(() => registerMerchantPushToken());
    return cleanup;
  }, []);
  const [fontsLoaded, fontError] = useFonts({
    'Urbanist-Regular': require('../../assets/fonts/Urbanist-Regular.ttf'),
    'Urbanist-Medium': require('../../assets/fonts/Urbanist-SemiBold.ttf'),
    'Urbanist-SemiBold': require('../../assets/fonts/Urbanist-SemiBold.ttf'),
    'Urbanist-Bold': require('../../assets/fonts/Urbanist-Bold.ttf'),
    'Urbanist-ExtraBold': require('../../assets/fonts/Urbanist-ExtraBold.ttf'),
    'Fasthand-Regular': require('../../assets/fonts/Fasthand-Regular.ttf'),
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <RootErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider>
            <StatusBar style="light" />
            <KitchenAlarmAudio />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#000000' },
                animation: 'slide_from_right',
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            </Stack>
          </SafeAreaProvider>
        </QueryClientProvider>
      </RootErrorBoundary>
    </GestureHandlerRootView>
  );
}

const crashStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0E0C0A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    color: '#F2CA50',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 10,
  },
  message: {
    color: '#D1D5DB',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#F2CA50',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  buttonText: {
    color: '#000000',
    fontSize: 15,
    fontWeight: '700',
  },
});
