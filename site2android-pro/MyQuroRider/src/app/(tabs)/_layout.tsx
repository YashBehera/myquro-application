import { Tabs } from 'expo-router';
import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Platform, View, Text, StyleSheet } from 'react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#F2CA50',
        tabBarInactiveTintColor: '#A6A6A6',
        tabBarStyle: {
          backgroundColor: '#000000',
          borderTopColor: '#1A1A1A',
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 88 : 64,
          paddingBottom: Platform.OS === 'ios' ? 26 : 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontFamily: 'Urbanist-Bold',
          fontWeight: '700',
        },
      }}
    >
      {/* TAB 1: HOME */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={22} color={color as string} />
          ),
        }}
      />

      {/* TAB 2: EARNINGS */}
      <Tabs.Screen
        name="earnings"
        options={{
          title: 'Earnings',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'wallet' : 'wallet-outline'} size={22} color={color as string} />
          ),
        }}
      />

      {/* TAB 3: MY SHIFTS */}
      <Tabs.Screen
        name="orders"
        options={{
          title: 'My Shifts',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'calendar' : 'calendar-outline'} size={22} color={color as string} />
          ),
        }}
      />

      {/* TAB 4: REFER */}
      <Tabs.Screen
        name="refer"
        options={{
          title: 'Refer',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ alignItems: 'center' }}>
              {/* Floating Golden ₹7,000 Badge */}
              <View style={styles.referBadge}>
                <Text numberOfLines={1} style={styles.referBadgeText}>₹7,000</Text>
              </View>
              <Ionicons name={focused ? 'people' : 'people-outline'} size={22} color={color as string} />
            </View>
          ),
        }}
      />

      {/* TAB 5: MORE */}
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'grid' : 'grid-outline'} size={22} color={color as string} />
          ),
        }}
      />

      {/* HIDE LEGACY PROFILE FROM TAB BAR */}
      <Tabs.Screen
        name="profile"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  referBadge: {
    position: 'absolute',
    top: -12,
    minWidth: 46,
    backgroundColor: '#F2CA50',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  referBadgeText: {
    fontSize: 9,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#000000',
  },
});
