import React, { useEffect } from 'react';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RiderProvider } from '@/context/RiderContext';
import { IncomingRequestModal } from '@/components/IncomingRequestModal';
import { BACKEND_URL } from '@/config';
import { initBackendKeepAlive } from '@/utils/backendKeepAlive';
import { ensureRiderNotificationChannels } from '@/services/pushNotifications';
import '@/services/backgroundLocation';
import {
  useFonts,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
} from '@expo-google-fonts/urbanist';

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
    console.error('[RootErrorBoundary]', error);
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
    void ensureRiderNotificationChannels();
    return cleanup;
  }, []);

  const [fontsLoaded, fontError] = useFonts({
    Urbanist: Urbanist_400Regular,
    'Urbanist-Regular': Urbanist_400Regular,
    'Urbanist-Medium': Urbanist_500Medium,
    'Urbanist-SemiBold': Urbanist_600SemiBold,
    'Urbanist-Bold': Urbanist_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <RootErrorBoundary>
        <SafeAreaProvider>
          <RiderProvider>
            <ThemeProvider value={DarkTheme}>
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" options={{ headerShown: false }} />
                <Stack.Screen name="onboarding" options={{ headerShown: false }} />
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              </Stack>
              <IncomingRequestModal />
            </ThemeProvider>
          </RiderProvider>
        </SafeAreaProvider>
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
