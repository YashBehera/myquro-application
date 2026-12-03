import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { Redirect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BACKEND_URL } from '../config';

export default function Index() {
  const [destination, setDestination] = useState<'loading' | '/onboarding' | '/(tabs)'>('loading');

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const stored = await AsyncStorage.getItem('@rider_auth');
        if (!stored) {
          setDestination('/onboarding');
          return;
        }
        const parsed = JSON.parse(stored);
        if (!parsed?.token) {
          setDestination('/onboarding');
          return;
        }

        // Verify live profile onboarding state from backend before allowing access to /(tabs)
        try {
          const res = await fetch(`${BACKEND_URL}/api/delivery/rider/profile`, {
            headers: { Authorization: `Bearer ${parsed.token}` },
          });
          if (res.status === 401 || res.status === 403) {
            await AsyncStorage.multiRemove(['@rider_auth', '@rider_profile']);
            setDestination('/onboarding');
            return;
          }
          if (res.ok) {
            const data = await res.json();
            const isCompleted = data?.rider?.onboardingCompleted === true;
            await AsyncStorage.setItem(
              '@rider_auth',
              JSON.stringify({ token: parsed.token, onboardingCompleted: isCompleted })
            );
            setDestination(isCompleted ? '/(tabs)' : '/onboarding');
            return;
          }
        } catch {
          // Network offline fallback: trust stored onboardingCompleted flag only
          if (parsed.onboardingCompleted === true) {
            setDestination('/(tabs)');
            return;
          }
        }
      } catch {
        // ignore
      }
      setDestination('/onboarding');
    };
    checkAuth();
  }, []);

  if (destination === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: '#0E0C0A', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#F2CA50" />
      </View>
    );
  }

  return <Redirect href={destination as any} />;
}
