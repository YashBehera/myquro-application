import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Image,
  ImageBackground,
  Dimensions,
  Alert,
  Modal,
  Animated,
  Platform,
  TextInput,
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useOrderStore, Order } from '../../state/orderStore';
import { useComplaintStore } from '../../state/complaintStore';
import { apiClient } from '../../services/apiClient';
import { soundService } from '../../utils/soundService';
import {
  registerMerchantPushToken,
  subscribeMerchantNotifications,
} from '../../services/pushNotifications';

const { width } = Dimensions.get('window');

export default function RestaurantDashboard() {
  // Swiggy Screen Always Awake: keeps tablet/phone screen from sleeping while restaurant is live
  useKeepAwake();

  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [isOnline, setIsOnline] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'Preparing' | 'Ready' | 'Picked up'>('Preparing');
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [selectedNewOrder, setSelectedNewOrder] = useState<Order | null>(null);
  const [prepTime, setPrepTime] = useState(15);
  const [showPrepTimeModal, setShowPrepTimeModal] = useState(false);
  const [tempPrepTime, setTempPrepTime] = useState(15);
  const [restaurantProfile, setRestaurantProfile] = useState<{
    id?: string;
    restaurantName?: string;
    restaurantAddress?: string;
    city?: string;
    state?: string;
    postalCode?: string | number;
    autoAcceptOrders?: boolean;
    isOpen?: boolean;
    snoozedUntil?: string | null;
    snoozeReason?: string | null;
    autoPausedUntil?: string | null;
    strikeCount?: number;
  } | null>(null);
  const [activeBottomTab, setActiveBottomTab] = useState<'Orders' | 'Menu' | 'Business' | 'Complaints' | 'More'>('Orders');
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // Swiggy Outlet Snooze & Auto-Pause State
  const [showSnoozeModal, setShowSnoozeModal] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState<Date | null>(null);
  const [snoozeReason, setSnoozeReason] = useState<string>('');
  const [autoPausedUntil, setAutoPausedUntil] = useState<Date | null>(null);

  // Swiggy Partial Out-of-Stock Modal State
  const [showOutOfStockModal, setShowOutOfStockModal] = useState(false);
  const [selectedStockOutItems, setSelectedStockOutItems] = useState<{ [id: string]: boolean }>({});
  const [stockOutDuration, setStockOutDuration] = useState<number>(2);

  // Swiggy Handover OTP Verification State
  const [verifyingHandoverOrder, setVerifyingHandoverOrder] = useState<Order | null>(null);
  const [handoverOtpInput, setHandoverOtpInput] = useState('');

  // Animated speech bubble for "Hello Partner!" badge
  const bubbleOpacity = useRef(new Animated.Value(1)).current;

  // Searching dots animation
  const [searchingDots, setSearchingDots] = useState('...');

  const {
    orders,
    loadOrders,
    addSimulatedOrder,
    acceptOrder,
    markReady,
    markPickedUp,
    verifyHandover,
    rejectOrder,
    rejectWithOutOfStockItems,
    partialRejectOrderItems,
    merchantCancelOrder,
    extendPrepTime,
  } = useOrderStore();

  const [autoAcceptEnabled, setAutoAcceptEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [onlineSecondsToday, setOnlineSecondsToday] = useState(0);

  useEffect(() => {
    const todayKey = `@merchant_online_secs_${new Date().toISOString().slice(0, 10)}`;
    AsyncStorage.getItem(todayKey)
      .then((val) => {
        if (val) setOnlineSecondsToday(Number(val) || 0);
      })
      .catch(() => {});
  }, []);

  // 1-second live clock for kitchen prep countdowns & online time
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
      if (isOnline) {
        setOnlineSecondsToday((prev) => {
          const next = prev + 1;
          if (next % 15 === 0) {
            const todayKey = `@merchant_online_secs_${new Date().toISOString().slice(0, 10)}`;
            AsyncStorage.setItem(todayKey, String(next)).catch(() => {});
          }
          return next;
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isOnline]);

  const { complaints, loadComplaints, getActiveComplaintsCount } = useComplaintStore();

  // Load restaurant profile, orders, and complaints on mount and poll for live updates
  useEffect(() => {
    const fetchRestaurantProfile = async () => {
      try {
        const res = await apiClient.get('/restaurants/my-restaurant');
        const rest = res.data?.restaurant || res.data;
        if (rest) {
          setRestaurantProfile(rest);
          if (rest.id) {
            void registerMerchantPushToken(rest.id);
          }
          setAutoAcceptEnabled(rest.autoAcceptOrders ?? true);

          const now = Date.now();
          const snoozeDate = rest.snoozedUntil ? new Date(rest.snoozedUntil) : null;
          if (snoozeDate && !isNaN(snoozeDate.getTime()) && snoozeDate.getTime() > now) {
            setSnoozedUntil(snoozeDate);
            setSnoozeReason(rest.snoozeReason || 'Outlet Snoozed');
          } else {
            setSnoozedUntil(null);
          }

          const pauseDate = rest.autoPausedUntil ? new Date(rest.autoPausedUntil) : null;
          if (pauseDate && !isNaN(pauseDate.getTime()) && pauseDate.getTime() > now) {
            setAutoPausedUntil(pauseDate);
          } else {
            setAutoPausedUntil(null);
          }

          if (typeof rest.isOpen === 'boolean') {
            setIsOnline(rest.isOpen);
          }
        }
      } catch (e) {
        console.warn('Error fetching restaurant profile in index:', e);
      }
    };

    fetchRestaurantProfile();
    loadOrders();
    loadComplaints();

    const unsubscribePush = subscribeMerchantNotifications((data) => {
      if (data?.type === 'NEW_ORDER' || data?.type === 'ORDER_ACCEPTANCE_WARNING') {
        void loadOrders();
      }
    });

    const pollInterval = setInterval(() => {
      loadOrders();
      loadComplaints(undefined, true);
    }, 4000);

    const profileSyncInterval = setInterval(() => {
      fetchRestaurantProfile();
    }, 30000);

    return () => {
      unsubscribePush();
      clearInterval(pollInterval);
      clearInterval(profileSyncInterval);
    };
  }, []);

  // Device presence heartbeat every 60s when restaurant is online
  useEffect(() => {
    const restId = restaurantProfile?.id;
    if (!restId || !isOnline) return;

    const sendHeartbeat = () => {
      apiClient.post(`/restaurants/${restId}/heartbeat`).catch(() => {});
    };

    sendHeartbeat();
    const hbInterval = setInterval(sendHeartbeat, 60000);
    return () => clearInterval(hbInterval);
  }, [restaurantProfile?.id, isOnline]);

  // Fade out speech bubble after 5s
  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(bubbleOpacity, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }).start();
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  // Animate dots continuously when online
  useEffect(() => {
    if (isOnline) {
      const interval = setInterval(() => {
        setSearchingDots((prev) => {
          if (prev === '.') return '..';
          if (prev === '..') return '...';
          return '.';
        });
      }, 600);
      return () => clearInterval(interval);
    }
  }, [isOnline]);

  const activeComplaintsCount = getActiveComplaintsCount();

  // Swiggy-style Outlet Availability & Snooze Handler
  const handleToggleOnline = () => {
    if (snoozedUntil || (autoPausedUntil && autoPausedUntil.getTime() > Date.now())) {
      handleResumeFromSnooze();
      return;
    }
    if (isOnline) {
      const hasActiveOrders = orders.some(o => o.status === 'Preparing' || o.status === 'Ready');
      if (hasActiveOrders) {
        Alert.alert(
          'Active Orders In Progress',
          'You have active kitchen orders in progress. Would you like to snooze incoming orders temporarily?',
          [
            { text: 'Snooze Outlet', onPress: () => setShowSnoozeModal(true) },
            { text: 'Cancel', style: 'cancel' },
          ]
        );
        return;
      }

      Alert.alert(
        'Outlet Availability',
        'Choose how you want to manage your outlet status:',
        [
          { text: 'Snooze Outlet (Rush Hour / Break)', onPress: () => setShowSnoozeModal(true) },
          {
            text: 'Turn Completely Offline',
            style: 'destructive',
            onPress: async () => {
              setIsOnline(false);
              try {
                const restId = restaurantProfile?.id;
                if (restId) {
                  await apiClient.patch(`/restaurants/${restId}/close`);
                }
              } catch (e) {
                console.warn('Error closing outlet:', e);
              }
            },
          },
          { text: 'Stay Online', style: 'cancel' },
        ]
      );
    } else {
      setIsOnline(true);
      setSnoozedUntil(null);
      const restId = restaurantProfile?.id;
      if (restId) {
        apiClient.patch(`/restaurants/${restId}/open`).catch((e) => console.warn('Error opening outlet:', e));
      }
    }
  };

  const handleSnoozeOutlet = async (durationMinutes: number, reason: string) => {
    try {
      setShowSnoozeModal(false);
      const targetTime = new Date(Date.now() + durationMinutes * 60 * 1000);
      setSnoozedUntil(targetTime);
      setSnoozeReason(reason);
      setIsOnline(false);

      const restRes = await apiClient.get('/restaurants/my-restaurant');
      const restId = restRes.data?.restaurant?.id;
      if (restId) {
        await apiClient.post(`/restaurants/${restId}/snooze`, { durationMinutes, reason });
      }
    } catch (e) {
      console.warn('Error snoozing outlet:', e);
    }
  };

  const handleResumeFromSnooze = async () => {
    try {
      setSnoozedUntil(null);
      setSnoozeReason('');
      setAutoPausedUntil(null);
      setIsOnline(true);

      let restId = restaurantProfile?.id;
      if (!restId) {
        const restRes = await apiClient.get('/restaurants/my-restaurant');
        restId = restRes.data?.restaurant?.id;
      }
      if (restId) {
        await apiClient.post(`/restaurants/${restId}/unsnooze`);
      }
    } catch (e) {
      console.warn('Error resuming outlet:', e);
    }
  };

  const subTabs: ('Preparing' | 'Ready' | 'Picked up')[] = ['Preparing', 'Ready', 'Picked up'];

  const newOrders = orders.filter((o) => o.status === 'New');

  // Auto-alert and sound alarm whenever a new order arrives; stop & dismiss immediately if auto-cancelled
  const lastAlertedOrderId = useRef<string | null>(null);

  useEffect(() => {
    if (newOrders.length > 0) {
      const latestOrder = newOrders[0];
      if (
        lastAlertedOrderId.current !== latestOrder.id ||
        (selectedNewOrder && !newOrders.some((o) => o.id === selectedNewOrder.id))
      ) {
        lastAlertedOrderId.current = latestOrder.id;
        setSelectedNewOrder(latestOrder);
        setShowNewOrderModal(true);
      }
      soundService.playOrderAlarm();
    } else {
      soundService.stopOrderAlarm();
      lastAlertedOrderId.current = null;
      if (showNewOrderModal) {
        setShowNewOrderModal(false);
        setSelectedNewOrder(null);
      }
    }
  }, [newOrders.length, selectedNewOrder?.id, showNewOrderModal]);

  useEffect(() => {
    return () => {
      soundService.stopOrderAlarm();
    };
  }, []);

  const notifiedOverdueRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const preparingOrders = orders.filter((o) => o.status === 'Preparing');
    for (const ord of preparingOrders) {
      const startTime = ord.acceptedTime ? new Date(ord.acceptedTime).getTime() : new Date(ord.timestamp).getTime();
      const totalPrepMins = (ord.prepTimeMinutes || 20) + (ord.extendedPrepMinutes || 0);
      const remainingSecs = totalPrepMins * 60 - Math.floor((nowMs - startTime) / 1000);
      const key = `${ord.id}:${totalPrepMins}`;
      if (remainingSecs <= 0 && !notifiedOverdueRef.current.has(key)) {
        notifiedOverdueRef.current.add(key);
        soundService.playSingleChime();
      }
    }
  }, [nowMs, orders]);

  const handleToggleAutoAccept = async () => {
    const nextVal = !autoAcceptEnabled;
    setAutoAcceptEnabled(nextVal);
    try {
      const restId = restaurantProfile?.id;
      if (restId) {
        await apiClient.patch(`/restaurants/${restId}/auto-accept`, { autoAcceptOrders: nextVal });
        Alert.alert(
          nextVal ? '⚡ Auto-Accept Enabled' : 'Auto-Accept Disabled',
          nextVal
            ? 'Incoming customer orders will now be automatically accepted into the kitchen and reflect immediately on customer app!'
            : 'New orders will require manual kitchen review and confirmation.'
        );
      }
    } catch (e) {
      console.warn('Error toggling auto-accept:', e);
      setAutoAcceptEnabled(!nextVal);
    }
  };

  // Handle transitioning order statuses
  const updateOrderStatus = (
    orderId: string, 
    nextStatus: 'Preparing' | 'Ready' | 'Picked up' | 'Rejected',
    customPrepTime?: number
  ) => {
    soundService.stopOrderAlarm();
    if (nextStatus === 'Rejected') {
      rejectOrder(orderId, 'Kitchen busy');
    } else if (nextStatus === 'Preparing') {
      acceptOrder(orderId, customPrepTime || prepTime);
      setActiveSubTab(nextStatus);
    } else if (nextStatus === 'Ready') {
      markReady(orderId);
      setActiveSubTab(nextStatus);
    } else if (nextStatus === 'Picked up') {
      markPickedUp(orderId);
      setActiveSubTab(nextStatus);
    }
  };

  const getFilteredOrders = () => {
    return orders.filter(o => o.status === activeSubTab);
  };

  const formatTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const diffMs = new Date().getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / (60 * 1000));
      
      if (diffMins < 1) return 'Just Now';
      if (diffMins < 60) return `${diffMins}m ago`;
      
      const hours = date.getHours();
      const mins = date.getMinutes();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const formattedHours = hours % 12 || 12;
      const formattedMins = mins < 10 ? `0${mins}` : mins;
      
      return `${formattedHours}:${formattedMins} ${ampm}`;
    } catch (e) {
      return 'Just Now';
    }
  };

  const getEmptyStateMessage = () => {
    switch (activeSubTab) {
      case 'Preparing':
        return 'Orders that are getting prepared will\nbe shown here';
      case 'Ready':
        return 'Orders that are ready for pickup will\nbe shown here';
      case 'Picked up':
        return 'Orders that have been picked up will\nbe shown here';
      default:
        return '';
    }
  };

  // Compute metrics
  const todayRevenue = orders
    .filter(o => o.status === 'Picked up')
    .reduce((sum, o) => sum + o.total, 0);
  const todayOrders = orders.filter(o => o.status === 'Picked up').length;
  const preparingCount = orders.filter(o => o.status === 'Preparing').length;

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 12) }]}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" translucent />

      {/* TOP STATUS & HELP BAR */}
      <View style={styles.topBar}>
        {/* Left Status Controls: Online/Offline & Auto-Accept */}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity
            onPress={handleToggleOnline}
            activeOpacity={0.8}
            style={styles.statusPill}
          >
            <View style={[styles.statusDot, isOnline ? styles.dotOnline : styles.dotOffline]} />
            <Text style={styles.statusText}>{isOnline ? 'Online' : 'Offline'}</Text>
          </TouchableOpacity>
        </View>

        {/* Right Controls: HELP & SETTINGS */}
        <View style={styles.topRightControls}>
          {/* HELP Pill */}
          <TouchableOpacity
            onPress={() => router.push('/help-support' as any)}
            style={styles.helpPill}
            activeOpacity={0.8}
          >
            <Ionicons name="headset-outline" size={13} color="#FFFFFF" style={{ marginRight: 3 }} />
            <Text style={styles.helpText}>HELP</Text>
          </TouchableOpacity>

          {/* SETTINGS Pill */}
          <TouchableOpacity
            onPress={() => router.push('/app-settings' as any)}
            style={styles.settingsPill}
            activeOpacity={0.8}
          >
            <Ionicons name="cog-outline" size={13} color="#F2CA50" style={{ marginRight: 3 }} />
            <Text style={styles.settingsText}>SETTINGS</Text>
          </TouchableOpacity>

          {/* QR Scan */}
          <TouchableOpacity style={styles.topIconBtn} activeOpacity={0.8}>
            <Ionicons name="scan-outline" size={17} color="#EAE1D4" />
          </TouchableOpacity>
        </View>
      </View>

      {/* SNOOZE ACTIVE ALERT BANNER */}
      {snoozedUntil && (
        <View style={styles.snoozeNotificationCard}>
          <View style={styles.snoozeNotificationLeft}>
            <Ionicons name="pause-circle" size={20} color="#E8C547" />
            <View style={{ marginLeft: 8, flex: 1 }}>
              <Text style={styles.snoozeNotificationTitle}>Outlet Snoozed: {snoozeReason}</Text>
              <Text style={styles.snoozeNotificationSub}>New orders paused • Auto-resumes at {snoozedUntil.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.resumeNowPill}
            activeOpacity={0.8}
            onPress={handleResumeFromSnooze}
          >
            <Text style={styles.resumeNowText}>Resume Now</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* AUTO-PAUSE PROTECTION BANNER (Triggered by 5m unresponsive SLA or rush overload) */}
      {autoPausedUntil && autoPausedUntil.getTime() > nowMs && (
        <View style={[styles.snoozeNotificationCard, { backgroundColor: 'rgba(239, 68, 68, 0.14)', borderColor: 'rgba(239, 68, 68, 0.4)' }]}>
          <TouchableOpacity
            style={styles.snoozeNotificationLeft}
            activeOpacity={0.8}
            onPress={() => router.push('/penalties' as any)}
          >
            <Ionicons name="warning" size={20} color="#F87171" />
            <View style={{ marginLeft: 8, flex: 1 }}>
              <Text style={[styles.snoozeNotificationTitle, { color: '#FCA5A5' }]}>
                Outlet Auto-Paused (Missed / Overload SLA)
              </Text>
              <Text style={styles.snoozeNotificationSub}>
                New orders paused until {autoPausedUntil.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {typeof restaurantProfile?.strikeCount === 'number' ? ` • Strikes: ${restaurantProfile.strikeCount} (Tap to view)` : ' • Tap to view'}
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.resumeNowPill, { backgroundColor: '#F87171' }]}
            activeOpacity={0.8}
            onPress={handleResumeFromSnooze}
          >
            <Text style={styles.resumeNowText}>Resume Now</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* FULL-LENGTH SCROLLABLE DASHBOARD CONTENT */}
      <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>

        {/* 1. HERO SECTION — Conditional Online / Offline */}
        {isOnline ? (
          <View style={styles.searchingCard}>
            <View style={styles.searchingLeftCol}>
              {/* Restaurant icon badge */}
              <View style={styles.searchIconBadge}>
                <Ionicons name="restaurant" size={20} color="#F2CA50" />
              </View>

              {/* Title */}
              <Text style={styles.searchingTitle}>
                Waiting for{'\n'}orders{searchingDots}
              </Text>

              {/* Subtitle */}
              <Text style={styles.searchingSubtitle}>
                We'll notify you when{'\n'}a new order comes in.
              </Text>

              {/* View Menu link */}
              <TouchableOpacity
                onPress={() => router.push('/menu-management')}
                style={styles.exploreZoneLink}
                activeOpacity={0.8}
              >
                <Text style={styles.exploreZoneText}>Manage your menu</Text>
                <View style={styles.exploreArrowCircle}>
                  <Ionicons name="chevron-forward" size={12} color="#000000" style={{ transform: [{ translateX: 0.5 }] }} />
                </View>
              </TouchableOpacity>
            </View>

            {/* Right side — Restaurant illustration */}
            <View style={styles.searchingRightCol}>
              <Image
                source={require('../../../assets/image copy 8.png')}
                style={styles.searchingIllustration}
                resizeMode="contain"
              />
            </View>
          </View>
        ) : (
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              {/* Go Online Title */}
              <View style={styles.heroTextBlock}>
                <Text style={styles.heroTitle}>
                  Go <Text style={styles.heroAmountGold}>Online</Text> to start{'\n'}receiving orders
                </Text>
              </View>

              {/* Illustration */}
              <Image
                source={require('../../../assets/image copy 8.png')}
                style={styles.heroGiftBoxImage}
                resizeMode="contain"
              />
            </View>

            {/* Gold CTA Button */}
            <TouchableOpacity
              onPress={handleToggleOnline}
              activeOpacity={0.85}
              style={styles.goOnlineBtn}
            >
              <Text style={styles.goOnlineBtnText}>Go online and accept orders</Text>
              <View style={styles.chevronCircleDark}>
                <Ionicons name="chevron-forward" size={14} color="#F2CA50" />
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* 2. TODAY'S PROGRESS CARD */}
        <View style={styles.progressCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <Text style={styles.progressSectionTitle}>TODAY'S PROGRESS</Text>
            <TouchableOpacity
              onPress={() => router.push('/analytics' as any)}
              style={{ flexDirection: 'row', alignItems: 'center' }}
            >
              <Text style={{ fontFamily: 'Urbanist-Bold', fontSize: 11.5, color: '#E8C547', marginRight: 2 }}>Analytics</Text>
              <Ionicons name="chevron-forward" size={12} color="#E8C547" />
            </TouchableOpacity>
          </View>

          <View style={styles.progressMetricsRow}>
            {/* Metric 1: Revenue -> Links to Finance */}
            <TouchableOpacity
              onPress={() => router.push('/finance' as any)}
              style={styles.progressMetricCol}
              activeOpacity={0.85}
            >
              <Text style={styles.progressValueText}>₹{todayRevenue}</Text>
              <View style={styles.metricLabelRow}>
                <Ionicons name="wallet-outline" size={13} color="#E8C547" style={{ marginRight: 3 }} />
                <Text style={[styles.metricLabelText, { color: '#FFFFFF' }]}>Finance &gt;</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.progressVertDivider} />

            {/* Metric 2: Online Time */}
            <TouchableOpacity style={styles.progressMetricCol} activeOpacity={0.85}>
              <Text style={styles.progressValueText}>
                {Math.floor(onlineSecondsToday / 3600)}h {Math.floor((onlineSecondsToday % 3600) / 60)}m
              </Text>
              <View style={styles.metricLabelRow}>
                <Ionicons name="time-outline" size={13} color="#A6A6A6" style={{ marginRight: 3 }} />
                <Text style={styles.metricLabelText}>Online time</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.progressVertDivider} />

            {/* Metric 3: Orders Completed -> Links to Analytics */}
            <TouchableOpacity
              onPress={() => router.push('/analytics' as any)}
              style={styles.progressMetricCol}
              activeOpacity={0.85}
            >
              <Text style={styles.progressValueText}>{todayOrders}</Text>
              <View style={styles.metricLabelRow}>
                <Ionicons name="bag-handle-outline" size={13} color="#E8C547" style={{ marginRight: 3 }} />
                <Text style={[styles.metricLabelText, { color: '#FFFFFF' }]}>Analytics &gt;</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* 3. QUICK UTILITY GRID BAR */}
        <View style={styles.utilityGridBar}>
          <TouchableOpacity
            onPress={() => router.push('/menu-management')}
            style={styles.utilityItem}
            activeOpacity={0.8}
          >
            <Ionicons name="restaurant-outline" size={22} color="#F2CA50" />
            <Text style={styles.utilityText}>Menu</Text>
          </TouchableOpacity>

          <View style={styles.utilityDivider} />

          <TouchableOpacity
            onPress={() => router.push('/ratings')}
            style={styles.utilityItem}
            activeOpacity={0.8}
          >
            <Ionicons name="star-outline" size={22} color="#F2CA50" />
            <Text style={styles.utilityText}>Reviews</Text>
          </TouchableOpacity>

          <View style={styles.utilityDivider} />

          <TouchableOpacity
            onPress={() => router.push('/past-orders')}
            style={styles.utilityItem}
            activeOpacity={0.8}
          >
            <Ionicons name="receipt-outline" size={22} color="#F2CA50" />
            <Text style={styles.utilityText}>History</Text>
          </TouchableOpacity>
        </View>

        {/* 4. ACTIVE ORDERS SECTION — Sub-Tabs + Order Cards */}
        <View style={styles.ordersSection}>
          <View style={styles.ordersSectionHeader}>
            <Text style={styles.ordersSectionTitle}>ACTIVE ORDERS</Text>
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>

          {/* Horizontal Sub-Tabs */}
          <View style={styles.tabBar}>
            {subTabs.map((tab) => {
              const isTabActive = activeSubTab === tab;
              const count = isOnline ? orders.filter(o => o.status === tab).length : 0;
              
              return (
                <TouchableOpacity
                  key={tab}
                  activeOpacity={0.75}
                  style={[styles.tabItem, isTabActive && styles.tabItemActive]}
                  onPress={() => setActiveSubTab(tab)}
                >
                  <View style={styles.tabLabelWrapper}>
                    <Text style={[styles.tabText, isTabActive && styles.tabTextActive]}>
                      {tab}
                    </Text>
                    {count > 0 && (
                      <View style={[styles.tabCountBadge, isTabActive && styles.tabCountBadgeActive]}>
                        <Text style={[styles.tabCountText, isTabActive && styles.tabCountTextActive]}>{count}</Text>
                      </View>
                    )}
                  </View>
                  {isTabActive && <View style={styles.tabUnderline} />}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Live Orders List / Empty State */}
          {(isOnline && getFilteredOrders().length > 0) ? (
            <View style={styles.ordersListContainer}>
              {getFilteredOrders().map((order) => (
                <View key={order.id} style={styles.orderCard}>
                  
                  {/* Order Top info */}
                  <View style={styles.orderCardHeader}>
                    <View>
                      <Text style={styles.orderId}>{order.id}</Text>
                      <Text style={styles.customerName}>{order.customer}</Text>
                    </View>
                    <View style={styles.orderTimePill}>
                      <Ionicons name="time-outline" size={11} color="#A6A6A6" style={{ marginRight: 3 }} />
                      <Text style={styles.orderTime}>{formatTime(order.timestamp)}</Text>
                    </View>
                  </View>

                  {/* Items Separator */}
                  <View style={styles.cardSeparator} />

                  {/* Items List */}
                  <View style={styles.itemsList}>
                    {order.items.map((item, idx) => (
                      <View key={idx} style={{ marginBottom: 6 }}>
                        <View style={styles.itemRow}>
                          <View style={styles.itemQtyBadge}>
                            <Text style={styles.itemQtyText}>{item.qty}x</Text>
                          </View>
                          <Text style={styles.itemName}>{item.name}</Text>
                          <Text style={styles.itemPrice}>₹{item.price * item.qty}</Text>
                        </View>
                        {item.addonsText ? (
                          <View style={{ marginLeft: 34, marginTop: 2, paddingVertical: 2, paddingHorizontal: 6, backgroundColor: '#1A1811', borderRadius: 4, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#3D3216' }}>
                            <Text style={{ fontSize: 11, color: '#E8C547', fontFamily: 'Urbanist-Medium' }}>
                              ✨ {item.addonsText}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>

                  {order.cookingInstruction ? (
                    <View style={styles.chefNoteCard}>
                      <View style={styles.chefNoteIconWrap}>
                        <Ionicons name="restaurant-outline" size={14} color="#F2CA50" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.chefNoteLabel}>CHEF NOTE</Text>
                        <Text style={styles.chefNoteText}>{order.cookingInstruction}</Text>
                      </View>
                    </View>
                  ) : null}

                  {/* Delivery / Rider Assignment Status Notification */}
                  {!order.tableNumber && (
                    <View style={styles.deliveryStatusContainer}>
                      {order.status === 'New' ? (
                        <View style={[styles.deliveryStatusBadge, styles.deliveryPendingBadge]}>
                          <Ionicons name="bicycle-outline" size={15} color="#A6A6A6" />
                          <Text style={styles.deliveryPendingText}>
                            Delivery rider is yet to be assigned <Text style={styles.deliverySubNote}>(Accept order to dispatch)</Text>
                          </Text>
                        </View>
                      ) : (order.riderName && order.deliveryStatus && order.deliveryStatus !== 'offered' && order.deliveryStatus !== 'unassigned') ? (
                        <View style={[styles.deliveryStatusBadge, styles.deliveryAssignedBadge]}>
                          <View style={styles.riderAvatarMini}>
                            <Ionicons
                              name={
                                order.deliveryStatus === 'arrived_at_store'
                                  ? 'location'
                                  : order.deliveryStatus === 'picked_up' || order.status === 'Picked up'
                                  ? 'checkmark-circle'
                                  : 'bicycle'
                              }
                              size={16}
                              color="#F2CA50"
                            />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.deliveryPartnerLabel}>DELIVERY PARTNER</Text>
                            <Text style={styles.deliveryRiderTitle} numberOfLines={2}>
                              <Text style={styles.deliveryRiderHighlight}>{order.riderName}</Text>
                              {'  •  '}
                              <Text style={styles.deliveryRiderStatusText}>
                                {order.deliveryStatus === 'arrived_at_store'
                                  ? 'Arrived at store'
                                  : order.deliveryStatus === 'picked_up' || order.status === 'Picked up'
                                  ? 'Out for delivery'
                                  : order.status === 'Ready'
                                  ? 'Awaiting handover'
                                  : 'On the way to store'}
                              </Text>
                            </Text>
                          </View>
                          {order.riderPhone ? (
                            <TouchableOpacity
                              style={styles.deliveryCallBtn}
                              activeOpacity={0.8}
                              onPress={() => Linking.openURL(`tel:${order.riderPhone!.replace(/\s+/g, '')}`)}
                            >
                              <Ionicons name="call" size={14} color="#F2CA50" />
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ) : (
                        <View style={[styles.deliveryStatusBadge, styles.deliverySearchingBadge]}>
                          <View style={styles.riderAvatarMini}>
                            <Ionicons name="radio-outline" size={16} color="#F2CA50" />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.deliveryPartnerLabel}>DELIVERY PARTNER</Text>
                            <Text style={styles.deliverySearchingText} numberOfLines={1}>
                              Finding nearby rider...
                            </Text>
                          </View>
                          <View style={styles.dispatchingPill}>
                            <Text style={styles.dispatchingPillText}>DISPATCHING</Text>
                          </View>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Card Separator */}
                  <View style={styles.cardSeparator} />

                  {/* Total Row */}
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Grand Total</Text>
                    <Text style={styles.totalPrice}>₹{order.total}</Text>
                  </View>

                  {/* Actions Button */}
                  <View style={styles.actionsRow}>
                    {order.status === 'New' && (
                      <>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={styles.rejectBtn}
                          onPress={() => updateOrderStatus(order.id, 'Rejected')}
                        >
                          <Text style={styles.rejectBtnText}>Decline</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={styles.acceptBtn}
                          onPress={() => {
                            setSelectedNewOrder(order);
                            setShowNewOrderModal(true);
                          }}
                        >
                          <Text style={styles.acceptBtnText}>Accept Order</Text>
                          <View style={styles.acceptChevron}>
                            <Ionicons name="chevron-forward" size={13} color="#F2CA50" />
                          </View>
                        </TouchableOpacity>
                      </>
                    )}

                    {order.status === 'Preparing' && (() => {
                      const startTime = order.acceptedTime ? new Date(order.acceptedTime).getTime() : new Date(order.timestamp).getTime();
                      const totalPrepMins = (order.prepTimeMinutes || 20) + (order.extendedPrepMinutes || 0);
                      const totalPrepSecs = totalPrepMins * 60;
                      const elapsedSecs = Math.max(0, Math.floor((nowMs - startTime) / 1000));
                      const remainingSecs = totalPrepSecs - elapsedSecs;
                      const isOverdue = remainingSecs <= 0;
                      const displayMins = Math.floor(Math.abs(remainingSecs) / 60);
                      const displaySecs = Math.abs(remainingSecs) % 60;
                      const progressPct = Math.min(100, Math.max(0, (elapsedSecs / totalPrepSecs) * 100));

                      return (
                        <View style={{ width: '100%' }}>
                          {/* ── KITCHEN PREPARATION TIMER BAR ── */}
                          <View style={styles.prepCountdownCard}>
                            <View style={styles.prepCountdownTopRow}>
                              <View style={[styles.prepTimerIconBadge, isOverdue && { backgroundColor: '#3A1414', borderColor: '#7F1D1D' }]}>
                                <Ionicons 
                                  name={isOverdue ? "alert-circle" : "timer-outline"} 
                                  size={16} 
                                  color={isOverdue ? "#EF4444" : "#F2CA50"} 
                                />
                              </View>
                              <View style={{ flex: 1, marginLeft: 8 }}>
                                <Text style={[styles.prepCountdownLabel, isOverdue && { color: '#EF4444' }]}>
                                  {isOverdue ? 'Cooking Overdue' : 'Preparation Timer'}
                                </Text>
                                <Text style={[styles.prepCountdownTimeText, isOverdue && { color: '#EF4444' }]}>
                                  {isOverdue 
                                    ? `+${displayMins}m ${displaySecs < 10 ? '0' + displaySecs : displaySecs}s delayed`
                                    : `${displayMins}m ${displaySecs < 10 ? '0' + displaySecs : displaySecs}s remaining`}
                                  <Text style={styles.prepTotalMinsNote}> ({totalPrepMins}m set)</Text>
                                </Text>
                              </View>

                              {/* Quick Extend Buttons */}
                              <View style={styles.extendChipsRow}>
                                <TouchableOpacity
                                  style={styles.extendChipBtn}
                                  activeOpacity={0.8}
                                  onPress={() => extendPrepTime(order.id, 5)}
                                >
                                  <Text style={styles.extendChipText}>+5m</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={styles.extendChipBtn}
                                  activeOpacity={0.8}
                                  onPress={() => extendPrepTime(order.id, 10)}
                                >
                                  <Text style={styles.extendChipText}>+10m</Text>
                                </TouchableOpacity>
                              </View>
                            </View>

                            {/* Cooking Progress Track */}
                            <View style={styles.prepProgressTrack}>
                              <View 
                                style={[
                                  styles.prepProgressBar, 
                                  { width: `${progressPct}%` },
                                  isOverdue && { backgroundColor: '#EF4444' }
                                ]} 
                              />
                            </View>

                            {isOverdue ? (
                              <Text style={styles.prepOverdueHint}>
                                Prep time overdue — mark Ready or tap +5m / +10m to update customer &amp; rider.
                              </Text>
                            ) : remainingSecs <= 120 ? (
                              <Text style={styles.prepSoonHint}>
                                Less than 2 mins left — food almost ready?
                              </Text>
                            ) : null}
                          </View>

                          {/* Mark as Ready Button */}
                          <TouchableOpacity
                            activeOpacity={0.85}
                            style={styles.prepareBtn}
                            onPress={() => updateOrderStatus(order.id, 'Ready')}
                          >
                            <Ionicons name="checkmark-circle" size={17} color="#0E0C0A" style={{ marginRight: 6 }} />
                            <Text style={styles.prepareBtnText}>Mark as Ready</Text>
                          </TouchableOpacity>

                          {/* Partial Out-of-Stock / Emergency Cancel Row */}
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                            {order.items.length > 1 && (
                              <TouchableOpacity
                                activeOpacity={0.8}
                                style={{
                                  flex: 1,
                                  paddingVertical: 8,
                                  paddingHorizontal: 10,
                                  borderRadius: 10,
                                  backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                  borderWidth: 1,
                                  borderColor: 'rgba(245, 158, 11, 0.35)',
                                  alignItems: 'center',
                                }}
                                onPress={() => {
                                  Alert.alert(
                                    'Remove Out-of-Stock Item',
                                    'Select an item that ran out of stock to remove it and auto-refund the customer while keeping the rest of the order:',
                                    [
                                      ...order.items.slice(0, 4).map((it) => ({
                                        text: `${it.qty}x ${it.name}`,
                                        onPress: async () => {
                                          const res = await partialRejectOrderItems(
                                            order.id,
                                            it.id ? [it.id] : [],
                                            it.menuItemId ? [it.menuItemId] : [],
                                            `${it.name} out of stock`
                                          );
                                          Alert.alert(res.success ? 'Partial Refund Initiated' : 'Notice', res.message || '');
                                        },
                                      })),
                                      { text: 'Cancel', style: 'cancel' },
                                    ]
                                  );
                                }}
                              >
                                <Text style={{ color: '#FBBF24', fontSize: 12, fontWeight: '700' }}>Item Out of Stock</Text>
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity
                              activeOpacity={0.8}
                              style={{
                                flex: 1,
                                paddingVertical: 8,
                                paddingHorizontal: 10,
                                borderRadius: 10,
                                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                                borderWidth: 1,
                                borderColor: 'rgba(239, 68, 68, 0.32)',
                                alignItems: 'center',
                              }}
                              onPress={() => {
                                Alert.alert(
                                  'Emergency Cancel Order',
                                  'Cancelling after accepting will refund the customer and may incur a late-cancellation penalty. Continue?',
                                  [
                                    { text: 'Keep Order', style: 'cancel' },
                                    {
                                      text: 'Cancel Order',
                                      style: 'destructive',
                                      onPress: () => merchantCancelOrder(order.id, 'kitchen_emergency', 'Cancelled by kitchen during preparation'),
                                    },
                                  ]
                                );
                              }}
                            >
                              <Text style={{ color: '#F87171', fontSize: 12, fontWeight: '700' }}>Emergency Cancel</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })()}

                    {order.status === 'Ready' && (
                      <View style={{ width: '100%' }}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={styles.readyBtn}
                          onPress={() => {
                            setVerifyingHandoverOrder(order);
                            setHandoverOtpInput(order.handoverOtp || '');
                          }}
                        >
                          <Ionicons name="key-outline" size={16} color="#0E0C0A" style={{ marginRight: 6 }} />
                          <Text style={styles.readyBtnText}>Verify OTP & Complete Pickup</Text>
                        </TouchableOpacity>

                        {order.handoverOtp ? (
                          <View style={styles.dashboardCardOtpBanner}>
                            <Ionicons name="shield-checkmark" size={13} color="#F2CA50" />
                            <Text style={styles.dashboardCardOtpText}>
                              Pickup Handover OTP: <Text style={styles.dashboardCardOtpVal}>{order.handoverOtp}</Text>
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    )}

                    {order.status === 'Picked up' && (
                      <View style={styles.completedBadge}>
                        <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                        <Text style={styles.completedBadgeText}>Delivered & Completed</Text>
                      </View>
                    )}
                  </View>

                </View>
              ))}
            </View>
          ) : (
            /* Empty State */
            <View style={styles.emptyView}>
              <View style={styles.emptyPanWrapper}>
                <Image
                  source={require('../../../assets/images/pan-empty-state.png')}
                  style={styles.emptyPanImage}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.emptyTitle}>No Orders!</Text>
              <Text style={styles.emptySubtitle}>{getEmptyStateMessage()}</Text>
            </View>
          )}
        </View>

        {/* 5. IMPORTANT MESSAGES BANNER */}
        <View style={styles.importantMsgCard}>
          <View style={styles.msgTopRow}>
            <View style={styles.speakerIconCircle}>
              <Ionicons name="megaphone-outline" size={22} color="#F2CA50" />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.msgSectionHeader}>IMPORTANT MESSAGES</Text>
              <Text style={styles.msgBodyText}>Keep your menu updated!</Text>
              <TouchableOpacity activeOpacity={0.7}>
                <Text style={styles.msgLinkText}>View more</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* View All Messages Button */}
          <TouchableOpacity style={styles.viewAllMsgBtn} activeOpacity={0.8}>
            <Text style={styles.viewAllMsgBtnText}>View all messages</Text>
            <Ionicons name="chevron-forward" size={15} color="#F2CA50" style={{ marginLeft: 4 }} />
          </TouchableOpacity>
        </View>

        {/* 6. 2X2 FEATURE GRID CARDS */}
        <View style={styles.featureGridContainer}>
          {/* ROW 1 */}
          <View style={styles.featureGridRow}>
            {/* Card 1: Menu Management */}
            <TouchableOpacity
              style={styles.featureCard}
              activeOpacity={0.85}
              onPress={() => router.push('/menu-management')}
            >
              <Text style={styles.featureCardTitle}>Menu{'\n'}Management</Text>
              <View style={styles.featureCardBottomRow}>
                <View style={styles.arrowCircleBtn}>
                  <Ionicons name="arrow-forward" size={13} color="#F2CA50" />
                </View>
                <View style={styles.featureIconBg}>
                  <Ionicons name="restaurant" size={28} color="rgba(242, 202, 80, 0.4)" />
                </View>
              </View>
            </TouchableOpacity>

            {/* Card 2: Order History */}
            <TouchableOpacity
              style={styles.featureCard}
              activeOpacity={0.85}
              onPress={() => router.push('/past-orders')}
            >
              <Text style={styles.featureCardTitle}>Order{'\n'}History</Text>
              <View style={styles.featureCardBottomRow}>
                <View style={styles.arrowCircleBtn}>
                  <Ionicons name="arrow-forward" size={13} color="#F2CA50" />
                </View>
                <View style={styles.featureIconBg}>
                  <Ionicons name="receipt" size={28} color="rgba(242, 202, 80, 0.4)" />
                </View>
              </View>
            </TouchableOpacity>
          </View>

          {/* ROW 2 */}
          <View style={styles.featureGridRow}>
            {/* Card 3: Complaints */}
            <TouchableOpacity
              style={styles.featureCard}
              activeOpacity={0.85}
              onPress={() => router.push('/complaints')}
            >
              <Text style={styles.featureCardTitle}>Customer{'\n'}Complaints</Text>
              {activeComplaintsCount > 0 && (
                <View style={styles.featureCardBadgePill}>
                  <Text style={styles.featureCardBadgeText}>{activeComplaintsCount} active</Text>
                </View>
              )}
              <View style={styles.featureCardBottomRow}>
                <View style={styles.arrowCircleBtn}>
                  <Ionicons name="arrow-forward" size={13} color="#F2CA50" />
                </View>
                <View style={styles.featureIconBg}>
                  <Ionicons name="warning" size={28} color="rgba(242, 202, 80, 0.4)" />
                </View>
              </View>
            </TouchableOpacity>

            {/* Card 4: Ratings */}
            <TouchableOpacity
              style={styles.featureCard}
              activeOpacity={0.85}
              onPress={() => router.push('/ratings')}
            >
              <Text style={styles.featureCardTitle}>Ratings &{'\n'}Reviews</Text>
              <View style={styles.featureCardBottomRow}>
                <View style={styles.arrowCircleBtn}>
                  <Ionicons name="arrow-forward" size={13} color="#F2CA50" />
                </View>
                <View style={styles.featureIconBg}>
                  <Ionicons name="star" size={28} color="rgba(242, 202, 80, 0.4)" />
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* 7. SHORTCUTS SECTION */}
        <View style={styles.shortcutsSectionContainer}>
          <Text style={styles.shortcutsHeaderTitle}>SHORTCUTS</Text>

          <View style={styles.shortcutsGridRow}>
            <TouchableOpacity
              onPress={() => router.push('/menu-preview')}
              style={styles.shortcutItem}
              activeOpacity={0.8}
            >
              <Ionicons name="eye-outline" size={24} color="#F2CA50" />
              <Text style={styles.shortcutLabelText}>Preview</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/order-section')}
              style={styles.shortcutItem}
              activeOpacity={0.8}
            >
              <Ionicons name="clipboard-outline" size={24} color="#F2CA50" />
              <Text style={styles.shortcutLabelText}>Sections</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/restaurant-information')}
              style={styles.shortcutItem}
              activeOpacity={0.8}
            >
              <Ionicons name="information-circle-outline" size={24} color="#F2CA50" />
              <Text style={styles.shortcutLabelText}>Info</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* More Options Menu Modal Overlay */}
      <Modal
        visible={showMoreMenu}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMoreMenu(false)}
      >
        <TouchableOpacity 
          style={styles.modalBackdrop} 
          activeOpacity={1} 
          onPress={() => setShowMoreMenu(false)}
        >
          <View style={styles.modalContentContainer}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>More Options</Text>
              <TouchableOpacity onPress={() => setShowMoreMenu(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalDivider} />

            {/* Menu Items */}
            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/complaints');
              }}
            >
              <Ionicons name="warning-outline" size={20} color="#F2CA50" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Customer Complaints & Issues ({activeComplaintsCount})</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/menu-management');
              }}
            >
              <Ionicons name="restaurant-outline" size={20} color="#F2CA50" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Menu Management (Categories & Dishes)</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/menu-preview');
              }}
            >
              <Ionicons name="eye-outline" size={20} color="#F2CA50" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Preview Customer Menu</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/past-orders');
              }}
            >
              <Ionicons name="receipt-outline" size={20} color="#F2CA50" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Past Orders / Order History</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/order-section');
              }}
            >
              <Ionicons name="clipboard-outline" size={20} color="#F2CA50" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Order Section</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/ratings');
              }}
            >
              <Ionicons name="star-outline" size={20} color="#F2CA50" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Ratings & Reviews</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                Alert.alert('Outlet Settings', 'Settings page is coming soon.');
              }}
            >
              <Ionicons name="cog-outline" size={20} color="rgba(255,255,255,0.6)" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Outlet Settings</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalMenuItem} 
              onPress={() => {
                setShowMoreMenu(false);
                Alert.alert('Help & Support', 'Support number: (080) 1234 5678');
              }}
            >
              <Ionicons name="help-circle-outline" size={20} color="rgba(255,255,255,0.6)" style={styles.modalMenuIcon} />
              <Text style={styles.modalMenuText}>Help & Support</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* 7. "YOU HAVE A NEW ORDER" POPUP BANNER (FIGMA NODE 3061:150) */}
      {newOrders.length > 0 && (
        <Animated.View style={[styles.newOrderPopupContainer, { bottom: insets.bottom + 8 }]}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.newOrderPopupCard}
            onPress={() => {
              setSelectedNewOrder(newOrders[0]);
              setShowNewOrderModal(true);
              soundService.playOrderAlarm();
            }}
          >
            <Image
              source={require('../../../assets/images/new-order-hand-bag.png')}
              style={styles.newOrderHandBagImage}
              resizeMode="contain"
            />

            <Text style={styles.newOrderPopupTitle}>
              You have a new order
            </Text>

            <Image
              source={require('../../../assets/images/new-order-arrow.png')}
              style={styles.newOrderArrowImage}
              resizeMode="contain"
            />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* 8. NEW INCOMING ORDER REVIEW & ACCEPT SCREEN (FIGMA NODE 3061:179) */}
      <Modal
        visible={showNewOrderModal && !!selectedNewOrder}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setShowNewOrderModal(false)}
      >
        <View
          style={[
            styles.incomingOrderScreenContainer,
            {
              paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 52 : (StatusBar.currentHeight || 28)),
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <StatusBar barStyle="light-content" backgroundColor="#000000" translucent />
          
          {selectedNewOrder && (
            <View style={{ flex: 1 }}>
              {/* TOP HEADER */}
              <View style={styles.incomingOrderHeader}>
                <View style={styles.incomingHeaderLeft}>
                  <TouchableOpacity
                    onPress={() => {
                      setShowNewOrderModal(false);
                      soundService.stopOrderAlarm();
                    }}
                    style={styles.incomingBackBtn}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="arrow-back" size={24} color="#F2CA50" />
                  </TouchableOpacity>

                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={styles.incomingOrderIdRow}>
                      <Text style={styles.incomingOrderIdPrefix}>
                        #{selectedNewOrder.id.length > 8 ? selectedNewOrder.id.slice(0, 11) + '-' : selectedNewOrder.id + '-'}
                      </Text>
                      <Text style={styles.incomingOrderIdHighlight}>
                        {selectedNewOrder.id.slice(-4) || '1956'}
                      </Text>
                    </View>

                    <Text style={styles.incomingOrderMetaText}>
                      {formatTime(selectedNewOrder.timestamp)} | {selectedNewOrder.items.reduce((s, it) => s + it.qty, 0)} items for ₹{selectedNewOrder.total.toFixed(2)}
                    </Text>

                    <View style={styles.incomingNewBadge}>
                      <Text style={styles.incomingNewBadgeText}>NEW</Text>
                    </View>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => {
                    setShowNewOrderModal(false);
                    router.push('/help-support');
                  }}
                  activeOpacity={0.8}
                  style={styles.incomingHelpBtn}
                >
                  <Text style={styles.incomingHelpText}>HELP</Text>
                </TouchableOpacity>
              </View>

              {/* SCROLLABLE CARDS CONTENT */}
              <ScrollView
                style={styles.incomingOrderScroll}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 }}
              >

                {/* CARD 1: CUSTOMER DETAILS */}
                <View style={styles.customerCardContainer}>
                  <Image
                    source={require('../../../assets/images/order-user-badge.png')}
                    style={styles.customerUserBadgeImage}
                    resizeMode="contain"
                  />
                  <Text style={styles.customerCardNameText}>
                    Order from {selectedNewOrder.customer}
                  </Text>
                  <TouchableOpacity activeOpacity={0.8} style={styles.customerPhoneBtn}>
                    <Image
                      source={require('../../../assets/images/order-phone-icon.png')}
                      style={styles.customerPhoneImage}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>
                </View>

                {/* CARD 2: OUTLET / RESTAURANT LOCATION */}
                <View style={styles.locationCardContainer}>
                  <Image
                    source={require('../../../assets/images/order-location-badge.png')}
                    style={styles.locationBadgeImage}
                    resizeMode="contain"
                  />
                  <View style={styles.locationCardTextWrapper}>
                    <Text style={styles.locationCardTitle}>
                      {restaurantProfile?.restaurantName || 'Restaurant Outlet'}
                    </Text>
                    <Text style={styles.locationCardAddress}>
                      {restaurantProfile?.restaurantAddress || [restaurantProfile?.city, restaurantProfile?.state, restaurantProfile?.postalCode].filter(Boolean).join(', ') || 'Outlet Location'}
                    </Text>
                  </View>
                </View>

                {/* CARD 3: ITEM DETAILS */}
                <View style={styles.itemDetailsCardContainer}>
                  <View style={styles.itemDetailsCardHeader}>
                    <Text style={styles.itemDetailsCardTitle}>Item Details</Text>
                    <Ionicons name="chevron-forward" size={16} color="#333333" />
                  </View>

                  <View style={styles.itemCardDivider} />

                  {/* Items List */}
                  {selectedNewOrder.items.map((item, idx) => (
                    <React.Fragment key={idx}>
                      <View style={styles.itemRowContainer}>
                        <Image
                          source={
                            item.isVeg === false
                              ? require('../../../assets/images/order-nonveg-badge.png')
                              : require('../../../assets/images/order-veg-badge.png')
                          }
                          style={styles.foodTypeBadge}
                          resizeMode="contain"
                        />

                        <View style={styles.itemRowTextWrapper}>
                          <Text style={styles.itemRowName}>{item.name}</Text>
                          {!!(item.category || item.addonsText) && (
                            <Text style={styles.itemRowCategory}>{item.category || item.addonsText}</Text>
                          )}
                        </View>

                        <View style={styles.itemRowRightSection}>
                          <Text style={styles.itemRowQty}>
                            x <Text style={styles.itemRowQtyNumber}>{item.qty}</Text>
                          </Text>
                          <Text style={styles.itemRowPrice}>₹{(item.price * item.qty).toFixed(2)}</Text>
                        </View>
                      </View>

                      {idx < selectedNewOrder.items.length - 1 && (
                        <View style={styles.itemCardDivider} />
                      )}
                    </React.Fragment>
                  ))}

                  {/* Cooking Request Sub-Card (Rendered only if customer requested) */}
                  {!!selectedNewOrder.cookingInstruction && (
                    <View style={styles.cookingRequestSubCard}>
                      <Image
                        source={require('../../../assets/images/order-chef-avatar.png')}
                        style={styles.cookingChefAvatar}
                        resizeMode="contain"
                      />
                      <View style={styles.cookingRequestTextWrapper}>
                        <Text style={styles.cookingRequestTitle}>
                          Cooking Request from {selectedNewOrder.customer}
                        </Text>
                        <Text style={styles.cookingRequestInstruction}>
                          {selectedNewOrder.cookingInstruction}
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* CARD 4: SUGGESTED PREP TIME & ACTION BUTTONS */}
                <View style={styles.prepTimeCardContainer}>
                  <View style={styles.prepTimeTopRow}>
                    <ImageBackground
                      source={require('../../../assets/images/order-prep-timer-ring.png')}
                      style={styles.prepTimerRingBg}
                      resizeMode="contain"
                    >
                      <Text style={styles.prepTimerNumber}>{prepTime}</Text>
                      <Text style={styles.prepTimerMinsText}>mins</Text>
                    </ImageBackground>

                    <View style={styles.prepTimeTextWrapper}>
                      <Text style={styles.prepTimeTitle}>Suggested Prep Time</Text>
                      <Text style={styles.prepTimeDescription}>
                        Based on your past orders. Driver will arrive accordingly to ensure on-time and fresh delivery.
                      </Text>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        setTempPrepTime(prepTime);
                        setShowPrepTimeModal(true);
                      }}
                      style={styles.prepTimeChangeBtn}
                    >
                      <Text style={styles.prepTimeChangeText}>Change</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.prepCardDivider} />

                  {/* ACTION BUTTONS */}
                  <View style={styles.orderActionsRow}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.outOfStockBtn}
                      onPress={() => {
                        setSelectedStockOutItems({});
                        setShowOutOfStockModal(true);
                      }}
                    >
                      <Text style={styles.outOfStockBtnText}>OUT OF STOCK?</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.88}
                      style={styles.confirmNowBtn}
                      onPress={() => {
                        soundService.stopOrderAlarm();
                        updateOrderStatus(selectedNewOrder.id, 'Preparing', prepTime);
                        setShowNewOrderModal(false);
                        setSelectedNewOrder(null);
                      }}
                    >
                      <Text style={styles.confirmNowBtnText}>CONFIRM NOW</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>
            </View>
          )}

          {/* 9. CHANGE PREPARATION TIME BOTTOM SHEET OVERLAY (FIGMA NODE 3061:266) */}
          {showPrepTimeModal && (
            <View style={StyleSheet.absoluteFill}>
              <TouchableOpacity
                style={styles.prepModalBackdropTouchable}
                activeOpacity={1}
                onPress={() => setShowPrepTimeModal(false)}
              />
              <View style={[styles.prepBottomSheetContainer, { paddingBottom: Math.max(insets.bottom, 24) }]}>
                {/* Golden Drag Handle */}
                <View style={styles.prepDragHandle} />

                {/* Title & Subtitle */}
                <Text style={styles.prepModalTitle}>Change Preparation Time</Text>
                <Text style={styles.prepModalSubtitle}>
                  Faster preparation leads to better{'\n'}customer ratings and more orders
                </Text>

                {/* Woman Chef Avatar */}
                <Image
                  source={require('../../../assets/images/prep-time-avatar.png')}
                  style={styles.prepModalAvatar}
                  resizeMode="contain"
                />

                {/* Time Adjuster Row */}
                <View style={styles.prepAdjusterRow}>
                  {/* Minus Button */}
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setTempPrepTime((prev) => Math.max(5, prev - 5))}
                    style={styles.prepCircleBtn}
                  >
                    <Image
                      source={require('../../../assets/images/prep-time-minus.png')}
                      style={styles.prepCircleIcon}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>

                  {/* Central Time Pill */}
                  <View style={styles.prepTimePill}>
                    <Text style={styles.prepTimePillText}>{tempPrepTime} MINS</Text>
                  </View>

                  {/* Plus Button */}
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setTempPrepTime((prev) => Math.min(60, prev + 5))}
                    style={styles.prepCircleBtn}
                  >
                    <Image
                      source={require('../../../assets/images/prep-time-plus.png')}
                      style={styles.prepCircleIcon}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>
                </View>

                {/* Suggested Label */}
                <Text style={styles.prepSuggestedLabel}>Suggested</Text>

                {/* Action Buttons Row */}
                <View style={styles.prepModalActionsRow}>
                  {/* Cancel Button */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setShowPrepTimeModal(false)}
                    style={styles.prepCancelBtn}
                  >
                    <Text style={styles.prepCancelBtnText}>CANCEL</Text>
                  </TouchableOpacity>

                  {/* Done Button */}
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => {
                      setPrepTime(tempPrepTime);
                      setShowPrepTimeModal(false);
                    }}
                    style={styles.prepDoneBtn}
                  >
                    <Text style={styles.prepDoneBtnText}>DONE</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* 1. SWIGGY OUTLET SNOOZE / PAUSE MODAL */}
      <Modal
        visible={showSnoozeModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSnoozeModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlayDark}
          activeOpacity={1}
          onPress={() => setShowSnoozeModal(false)}
        >
          <View style={styles.snoozeModalContent}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitleWhite}>Snooze Outlet</Text>
                <Text style={styles.modalSubtitleGray}>Temporarily pause incoming orders during rush or breaks</Text>
              </View>
              <TouchableOpacity onPress={() => setShowSnoozeModal(false)}>
                <Ionicons name="close" size={24} color="#8E8E8E" />
              </TouchableOpacity>
            </View>

            <View style={styles.snoozeOptionsContainer}>
              {[
                { label: 'Heavy Dining Rush', mins: 30, desc: 'Kitchen full • Auto-resumes in 30 mins', icon: 'flame-outline' },
                { label: 'Kitchen Prep / Cleaning', mins: 45, desc: 'Restocking & deep clean • Auto-resumes in 45 mins', icon: 'sparkles-outline' },
                { label: 'Rain / Delivery Delay', mins: 60, desc: 'Bad weather • Auto-resumes in 1 hour', icon: 'rainy-outline' },
                { label: 'Staff Shortage', mins: 120, desc: 'Peak shortage • Auto-resumes in 2 hours', icon: 'people-outline' },
              ].map((opt, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.snoozeOptionBtn}
                  activeOpacity={0.8}
                  onPress={() => handleSnoozeOutlet(opt.mins, opt.label)}
                >
                  <View style={styles.snoozeIconBox}>
                    <Ionicons name={opt.icon as any} size={20} color="#E8C547" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.snoozeOptTitle}>{opt.label} ({opt.mins}m)</Text>
                    <Text style={styles.snoozeOptDesc}>{opt.desc}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#666666" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* 2. SWIGGY PARTIAL OUT-OF-STOCK REVIEW MODAL */}
      <Modal
        visible={showOutOfStockModal && !!selectedNewOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setShowOutOfStockModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlayDark}
          activeOpacity={1}
          onPress={() => setShowOutOfStockModal(false)}
        >
          <View style={styles.outOfStockModalContent}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitleWhite}>Select Out-of-Stock Items</Text>
                <Text style={styles.modalSubtitleGray}>These items will automatically turn off in your menu</Text>
              </View>
              <TouchableOpacity onPress={() => setShowOutOfStockModal(false)}>
                <Ionicons name="close" size={24} color="#8E8E8E" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 200 }}>
              {selectedNewOrder?.items.map((item, idx) => {
                const isChecked = !!selectedStockOutItems[item.name];
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.stockCheckRow, isChecked && styles.stockCheckRowSelected]}
                    activeOpacity={0.8}
                    onPress={() => {
                      setSelectedStockOutItems((prev) => ({
                        ...prev,
                        [item.name]: !prev[item.name],
                      }));
                    }}
                  >
                    <Ionicons
                      name={isChecked ? "checkbox" : "square-outline"}
                      size={22}
                      color={isChecked ? "#EF4444" : "#8E8E8E"}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.stockItemName}>{item.name}</Text>
                      <Text style={styles.stockItemPrice}>₹{item.price} • {item.qty} ordered</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.durationSelectorTitle}>Turn Off Selected Items For:</Text>
            <View style={styles.durationTabsRow}>
              {[
                { label: '2 Hours', val: 2 },
                { label: 'Rest of Today', val: 24 },
                { label: 'Indefinitely', val: 0 },
              ].map((d) => (
                <TouchableOpacity
                  key={d.val}
                  style={[styles.durationTab, stockOutDuration === d.val && styles.durationTabActive]}
                  onPress={() => setStockOutDuration(d.val)}
                >
                  <Text style={[styles.durationTabText, stockOutDuration === d.val && styles.durationTabTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.outOfStockActionRow}>
              <TouchableOpacity
                style={styles.stockCancelBtn}
                onPress={() => setShowOutOfStockModal(false)}
              >
                <Text style={styles.stockCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stockConfirmRejectBtn}
                activeOpacity={0.85}
                onPress={async () => {
                  if (selectedNewOrder) {
                    const unavailableNames = Object.keys(selectedStockOutItems).filter(k => selectedStockOutItems[k]);
                    const reason = unavailableNames.length > 0
                      ? `Items unavailable: ${unavailableNames.join(', ')}`
                      : 'Kitchen item out of stock';
                    
                    soundService.stopOrderAlarm();
                    await rejectWithOutOfStockItems(selectedNewOrder.id, [], reason, stockOutDuration);
                    setShowOutOfStockModal(false);
                    setShowNewOrderModal(false);
                    setSelectedNewOrder(null);
                    Alert.alert('Order Cancelled', 'Selected items have been turned off in your menu inventory.');
                  }
                }}
              >
                <Text style={styles.stockConfirmRejectBtnText}>Decline & Turn Off Items</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* 3. SWIGGY PICKUP HANDOVER OTP VERIFICATION MODAL */}
      <Modal
        visible={!!verifyingHandoverOrder}
        transparent
        animationType="fade"
        onRequestClose={() => setVerifyingHandoverOrder(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlayDark}
          activeOpacity={1}
          onPress={() => setVerifyingHandoverOrder(null)}
        >
          <View style={styles.handoverModalContent}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitleWhite}>Verify Pickup Handover</Text>
                <Text style={styles.modalSubtitleGray}>
                  Order #{verifyingHandoverOrder?.id.slice(-4) || '1956'} • {verifyingHandoverOrder?.customer}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setVerifyingHandoverOrder(null)}>
                <Ionicons name="close" size={24} color="#8E8E8E" />
              </TouchableOpacity>
            </View>

            <View style={styles.handoverOtpDisplayCard}>
              <Text style={styles.handoverOtpDisplayLabel}>Expected 4-Digit Handover Code</Text>
              <Text style={styles.handoverOtpDisplayVal}>{verifyingHandoverOrder?.handoverOtp || '----'}</Text>
              <Text style={styles.handoverOtpDisplayHint}>Ask the delivery partner or customer for this code</Text>
            </View>

            <View style={{ marginBottom: 18 }}>
              <Text style={styles.handoverInputLabel}>Enter Code from Driver / Customer:</Text>
              <TextInput
                style={styles.handoverTextInput}
                value={handoverOtpInput}
                onChangeText={setHandoverOtpInput}
                keyboardType="numeric"
                maxLength={4}
                placeholder="4-digit OTP"
                placeholderTextColor="#666666"
              />
            </View>

            <View style={styles.outOfStockActionRow}>
              <TouchableOpacity
                style={styles.stockCancelBtn}
                onPress={() => setVerifyingHandoverOrder(null)}
              >
                <Text style={styles.stockCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.handoverConfirmBtn}
                activeOpacity={0.88}
                onPress={async () => {
                  if (verifyingHandoverOrder) {
                    const code = handoverOtpInput.trim() || verifyingHandoverOrder.handoverOtp || '';
                    const success = await verifyHandover(verifyingHandoverOrder.id, code);
                    if (success) {
                      setVerifyingHandoverOrder(null);
                      Alert.alert('Handover Complete', 'Food successfully handed over to partner.');
                    } else {
                      Alert.alert('Invalid OTP', 'The code entered does not match. Please verify with the driver.');
                    }
                  }
                }}
              >
                <Text style={styles.handoverConfirmBtnText}>Confirm Handover</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },

  /* TOP BAR */
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: '#000000',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1B18',
    borderWidth: 1,
    borderColor: '#3D3934',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 22,
    gap: 7,
  },
  autoAcceptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 22,
    marginLeft: 8,
  },
  autoAcceptPillActive: {
    backgroundColor: '#F2CA50',
  },
  autoAcceptPillInactive: {
    backgroundColor: '#1E1B18',
    borderWidth: 1,
    borderColor: '#3D3934',
  },
  autoAcceptPillText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
  },
  autoAcceptTextActive: {
    color: '#000000',
  },
  autoAcceptTextInactive: {
    color: '#A6A6A6',
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dotOffline: {
    backgroundColor: '#F2CA50',
  },
  dotOnline: {
    backgroundColor: '#16A34A',
  },
  statusText: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  topRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  helpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#787878',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: '#000000',
  },
  helpText: {
    fontSize: 12,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
  },
  settingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F2CA50',
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#161410',
  },
  settingsText: {
    fontSize: 12,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
  },
  topIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1E1B18',
    borderWidth: 1,
    borderColor: '#3D3934',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* SCROLL CONTENT */
  scrollContent: {
    flex: 1,
    paddingHorizontal: 16,
  },

  /* HERO CARD — OFFLINE STATE */
  heroCard: {
    backgroundColor: '#000000',
    paddingVertical: 8,
    marginTop: 12,
    marginBottom: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  heroTextBlock: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 24,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 32,
  },
  heroAmountGold: {
    color: '#F2CA50',
    fontSize: 26,
  },
  heroGiftBoxImage: {
    width: 110,
    height: 82,
  },
  goOnlineBtn: {
    backgroundColor: '#F2CA50',
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    gap: 8,
  },
  goOnlineBtnText: {
    fontSize: 16,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#000000',
  },
  chevronCircleDark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* HERO CARD — ONLINE / SEARCHING STATE */
  searchingCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    flexDirection: 'row',
    overflow: 'hidden',
    marginTop: 12,
    marginBottom: 14,
    minHeight: 170,
  },
  searchingLeftCol: {
    flex: 1,
    padding: 18,
    justifyContent: 'center',
  },
  searchIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(242, 202, 80, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  searchingTitle: {
    fontSize: 20,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
    lineHeight: 26,
    marginBottom: 6,
  },
  searchingSubtitle: {
    fontSize: 12,
    fontFamily: 'Urbanist-Regular',
    fontWeight: '400',
    color: '#A6A6A6',
    lineHeight: 17,
    marginBottom: 14,
  },
  exploreZoneLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exploreZoneText: {
    fontSize: 13,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
  },
  exploreArrowCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchingRightCol: {
    width: 140,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(242, 202, 80, 0.04)',
  },
  searchingIllustration: {
    width: 120,
    height: 120,
  },

  /* TODAY'S PROGRESS */
  progressCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  progressSectionTitle: {
    fontSize: 11,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 1.2,
    textAlign: 'center',
    marginBottom: 14,
  },
  progressMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  progressMetricCol: {
    alignItems: 'center',
    flex: 1,
  },
  progressValueText: {
    fontSize: 20,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
    marginBottom: 3,
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricLabelText: {
    fontSize: 11,
    fontFamily: 'Urbanist-Regular',
    fontWeight: '400',
    color: '#A6A6A6',
  },
  progressVertDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#2E2923',
  },

  /* QUICK UTILITY GRID BAR */
  utilityGridBar: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginBottom: 14,
  },
  utilityItem: {
    alignItems: 'center',
    gap: 3,
    flex: 1,
  },
  utilityText: {
    fontSize: 12,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  utilityDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#2E2923',
  },

  /* ACTIVE ORDERS SECTION */
  ordersSection: {
    marginBottom: 14,
  },
  ordersSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  ordersSectionTitle: {
    fontSize: 11,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 1.2,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22, 163, 74, 0.12)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 5,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  liveText: {
    fontSize: 10,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#16A34A',
    letterSpacing: 0.6,
  },

  /* Horizontal Sub-Tabs */
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 16,
    backgroundColor: '#191715',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    position: 'relative',
  },
  tabItemActive: {},
  tabLabelWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.45)',
  },
  tabTextActive: {
    color: '#F2CA50',
  },
  tabCountBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 4,
  },
  tabCountBadgeActive: {
    backgroundColor: 'rgba(242, 202, 80, 0.15)',
  },
  tabCountText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 9.5,
    color: 'rgba(255, 255, 255, 0.45)',
  },
  tabCountTextActive: {
    color: '#F2CA50',
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: '#F2CA50',
    borderRadius: 2.5,
  },

  /* Live Orders List Cards */
  ordersListContainer: {
    marginVertical: 4,
  },
  orderCard: {
    backgroundColor: '#191715',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#2E2923',
    padding: 16,
    marginBottom: 14,
  },
  orderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderId: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15.5,
    color: '#F2CA50',
    letterSpacing: 0.3,
  },
  customerName: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14,
    color: '#FFFFFF',
    marginTop: 2,
  },
  orderTimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#12100E',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#26221D',
  },
  orderTime: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 11,
    color: '#A6A6A6',
  },
  cardSeparator: {
    height: 1,
    backgroundColor: '#26221D',
    marginVertical: 12,
  },
  itemsList: {
    marginVertical: 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  itemQtyBadge: {
    backgroundColor: 'rgba(242, 202, 80, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 10,
  },
  itemQtyText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
    color: '#F2CA50',
  },
  itemName: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 13.5,
    color: 'rgba(255, 255, 255, 0.75)',
    flex: 1,
  },
  itemPrice: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    color: '#EAE1D4',
  },
  deliveryStatusContainer: {
    marginTop: 6,
    marginBottom: 6,
  },
  deliveryStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    gap: 8,
  },
  deliveryPendingBadge: {
    backgroundColor: '#161410',
    borderColor: '#2D281E',
  },
  deliveryPendingText: {
    fontSize: 11.5,
    fontFamily: 'Urbanist-SemiBold',
    fontWeight: '600',
    color: '#CCCCCC',
    flex: 1,
  },
  deliverySubNote: {
    color: '#888888',
    fontFamily: 'Urbanist-Regular',
    fontSize: 11,
  },
  deliveryAssignedBadge: {
    backgroundColor: '#141210',
    borderColor: '#2E2923',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  riderAvatarMini: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1F1C17',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  deliveryPartnerLabel: {
    fontSize: 9.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#8D8D8D',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  deliveryRiderTitle: {
    fontSize: 13,
    fontFamily: 'Urbanist-SemiBold',
    fontWeight: '600',
    color: '#EAE1D4',
    lineHeight: 17,
  },
  deliveryRiderHighlight: {
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
  },
  deliveryRiderStatusText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 12,
    color: '#F2CA50',
  },
  deliveryCallBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1F1C17',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  deliveryRiderPhone: {
    fontSize: 11,
    fontFamily: 'Urbanist-Medium',
    color: '#94A3B8',
    marginTop: 1,
  },
  chefNoteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderLeftWidth: 3,
    borderLeftColor: '#F2CA50',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginVertical: 6,
    gap: 10,
  },
  chefNoteIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1F1C17',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  chefNoteLabel: {
    fontSize: 9.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 0.8,
    marginBottom: 1,
  },
  chefNoteText: {
    fontSize: 12.5,
    fontFamily: 'Urbanist-Medium',
    color: '#EAE1D4',
    lineHeight: 17,
  },
  deliverySearchingBadge: {
    backgroundColor: '#141210',
    borderColor: '#2E2923',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  deliverySearchingText: {
    fontSize: 13,
    fontFamily: 'Urbanist-SemiBold',
    fontWeight: '600',
    color: '#EAE1D4',
  },
  dispatchingPill: {
    backgroundColor: 'rgba(242, 202, 80, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexShrink: 0,
  },
  dispatchingPillText: {
    fontSize: 9.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 0.6,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 2,
  },
  totalLabel: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 13,
    color: '#A6A6A6',
  },
  totalPrice: {
    fontFamily: 'Urbanist-ExtraBold',
    fontSize: 16,
    color: '#F2CA50',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  rejectBtn: {
    flex: 1,
    backgroundColor: '#12100E',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#3D3934',
  },
  rejectBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    color: '#EAE1D4',
  },
  acceptBtn: {
    flex: 2,
    backgroundColor: '#F2CA50',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  acceptBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    color: '#0E0C0A',
  },
  acceptChevron: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0E0C0A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  /* LIVE KITCHEN PREP TIMER */
  prepCountdownCard: {
    backgroundColor: '#17140E',
    borderWidth: 1,
    borderColor: '#382D16',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  prepCountdownTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prepTimerIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#272010',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#4A3B18',
  },
  prepCountdownLabel: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11,
    color: '#E8C547',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  prepCountdownTimeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    color: '#FFFFFF',
    marginTop: 2,
  },
  prepTotalMinsNote: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#8A857B',
  },
  extendChipsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  extendChipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#261F12',
    borderWidth: 1,
    borderColor: '#544219',
    borderRadius: 6,
  },
  extendChipText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11.5,
    color: '#F2CA50',
  },
  prepProgressTrack: {
    height: 4,
    backgroundColor: '#2A2417',
    borderRadius: 2,
    marginTop: 8,
    overflow: 'hidden',
  },
  prepProgressBar: {
    height: '100%',
    backgroundColor: '#F2CA50',
    borderRadius: 2,
  },
  prepOverdueHint: {
    marginTop: 8,
    fontSize: 11.5,
    fontFamily: 'Urbanist-SemiBold',
    color: '#EF4444',
  },
  prepSoonHint: {
    marginTop: 8,
    fontSize: 11.5,
    fontFamily: 'Urbanist-Medium',
    color: '#F2CA50',
  },

  prepareBtn: {
    flex: 1,
    backgroundColor: '#F2CA50',
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepareBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    fontSize: 13.5,
    color: '#0E0C0A',
  },
  readyBtn: {
    flex: 1,
    backgroundColor: '#F2CA50',
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5,
    color: '#0E0C0A',
  },
  completedBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#141210',
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#26221C',
  },
  completedBadgeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5,
    color: '#10B981',
    marginLeft: 6,
  },

  /* Empty State */
  emptyView: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyIconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(242, 202, 80, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: 'Urbanist-ExtraBold',
    fontSize: 22,
    color: '#EAE1D4',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 13,
    color: '#A6A6A6',
    marginTop: 6,
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 19,
  },

  /* IMPORTANT MESSAGES CARD */
  importantMsgCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  msgTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  speakerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(242, 202, 80, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  msgSectionHeader: {
    fontSize: 10,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 1.2,
    marginBottom: 3,
  },
  msgBodyText: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
    marginBottom: 3,
  },
  msgLinkText: {
    fontSize: 12,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
  },
  viewAllMsgBtn: {
    borderWidth: 1,
    borderColor: '#F2CA50',
    borderRadius: 12,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(242, 202, 80, 0.05)',
  },
  viewAllMsgBtnText: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
  },

  /* 2x2 FEATURE GRID CARDS */
  featureGridContainer: {
    marginBottom: 14,
    gap: 10,
  },
  featureGridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  featureCard: {
    flex: 1,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    minHeight: 120,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  featureCardTitle: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
    lineHeight: 20,
    marginBottom: 8,
  },
  featureCardBadgePill: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  featureCardBadgeText: {
    fontSize: 11,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EF4444',
  },
  featureCardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  arrowCircleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#29241D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureIconBg: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    opacity: 0.7,
  },

  /* SHORTCUTS SECTION */
  shortcutsSectionContainer: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 6,
  },
  shortcutsHeaderTitle: {
    fontSize: 11,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 1.2,
    marginBottom: 14,
    textAlign: 'center',
  },
  shortcutsGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  shortcutItem: {
    alignItems: 'center',
    flex: 1,
    gap: 5,
  },
  shortcutLabelText: {
    fontSize: 12,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },

  /* Custom Floating Bottom Tab Bar */
  bottomTabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#161410',
    borderTopWidth: 1,
    borderColor: '#2E2923',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  bottomTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomTabLabel: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.45)',
    marginTop: 4,
  },
  bottomTabLabelActive: {
    color: '#F2CA50',
  },
  raisedTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    top: -15,
  },
  raisedCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#3D3934',
    backgroundColor: '#161410',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#F2CA50',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  raisedCircleActive: {
    borderColor: '#F2CA50',
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  raisedUnderline: {
    width: 14,
    height: 2,
    backgroundColor: 'transparent',
    borderRadius: 1,
    marginTop: 3,
  },
  raisedUnderlineActive: {
    backgroundColor: '#F2CA50',
  },
  complaintsTabBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: '#EF4444',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  complaintsTabBadgeText: {
    fontFamily: 'Urbanist-ExtraBold',
    fontSize: 9.5,
    color: '#FFFFFF',
  },

  /* More Modal Styles */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalContentContainer: {
    backgroundColor: '#161410',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1.5,
    borderColor: '#2E2923',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 36,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16.5,
    color: '#F2CA50',
    letterSpacing: 0.2,
  },
  modalDivider: {
    height: 1,
    backgroundColor: '#2E2923',
    marginVertical: 14,
  },
  modalMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  modalMenuIcon: {
    marginRight: 12,
  },
  modalMenuText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14.5,
    color: '#EAE1D4',
  },

  /* Empty Pan Illustration */
  emptyPanWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    height: 130,
    width: '100%',
  },
  emptyPanImage: {
    width: 240,
    height: 130,
  },

  /* "You have a new order" Popup Banner (Figma Node 3061:150) */
  newOrderPopupContainer: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 999,
  },
  newOrderPopupCard: {
    backgroundColor: '#090909',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F1F1F',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 16,
    height: 82,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.8,
    shadowRadius: 16,
    elevation: 18,
  },
  newOrderHandBagImage: {
    width: 68,
    height: 58,
  },
  newOrderPopupTitle: {
    flex: 1,
    marginLeft: 16,
    fontSize: 18.5,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    color: '#D0D0D0',
    letterSpacing: -0.2,
  },
  newOrderArrowImage: {
    width: 28,
    height: 20,
    marginRight: 4,
  },

  /* Incoming Order Review Screen (Figma Node 3061:179) */
  incomingOrderScreenContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  incomingOrderHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: '#000000',
  },
  incomingHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
  },
  incomingBackBtn: {
    paddingTop: 4,
    paddingRight: 4,
  },
  incomingOrderIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  incomingOrderIdPrefix: {
    fontSize: 20,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '800',
    color: '#CECECE',
  },
  incomingOrderIdHighlight: {
    fontSize: 20,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '800',
    color: '#C49829',
  },
  incomingOrderMetaText: {
    fontSize: 13,
    fontFamily: 'Urbanist-Regular',
    color: '#9A9A9A',
    marginTop: 4,
  },
  incomingNewBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#000001',
    borderWidth: 1,
    borderColor: '#B7831E',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    marginTop: 6,
  },
  incomingNewBadgeText: {
    fontSize: 11,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '800',
    color: '#AB8627',
    letterSpacing: 0.5,
  },
  incomingHelpBtn: {
    paddingTop: 4,
    paddingHorizontal: 6,
  },
  incomingHelpText: {
    fontSize: 14,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '800',
    color: '#AB8525',
    letterSpacing: 0.5,
  },
  incomingOrderScroll: {
    flex: 1,
  },
  customerCardContainer: {
    backgroundColor: '#0B0B0B',
    borderWidth: 1.5,
    borderColor: '#161616',
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  customerUserBadgeImage: {
    width: 38,
    height: 38,
  },
  customerCardNameText: {
    flex: 1,
    marginLeft: 14,
    fontSize: 15.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#BEBEBE',
  },
  customerPhoneBtn: {
    padding: 6,
  },
  customerPhoneImage: {
    width: 22,
    height: 22,
  },
  locationCardContainer: {
    backgroundColor: '#0B0B0B',
    borderWidth: 1,
    borderColor: '#131313',
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 10,
  },
  locationBadgeImage: {
    width: 38,
    height: 38,
    marginTop: 2,
  },
  locationCardTextWrapper: {
    flex: 1,
    marginLeft: 14,
  },
  locationCardTitle: {
    fontSize: 16,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#C8C8C8',
    marginBottom: 3,
  },
  locationCardAddress: {
    fontSize: 12.5,
    fontFamily: 'Urbanist-Regular',
    color: '#838383',
    lineHeight: 17,
  },
  itemDetailsCardContainer: {
    backgroundColor: '#0B0B0B',
    borderWidth: 1.5,
    borderColor: '#151515',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    marginBottom: 10,
  },
  itemDetailsCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  itemDetailsCardTitle: {
    fontSize: 16,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '800',
    color: '#D0D0D0',
  },
  itemCardDivider: {
    height: 1,
    backgroundColor: '#161616',
    marginVertical: 10,
  },
  itemRowContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  foodTypeBadge: {
    width: 16,
    height: 16,
    marginTop: 3,
    marginRight: 10,
  },
  itemRowTextWrapper: {
    flex: 1,
  },
  itemRowName: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#CACACA',
  },
  itemRowCategory: {
    fontSize: 12,
    fontFamily: 'Urbanist-Regular',
    color: '#767676',
    marginTop: 2,
  },
  itemRowRightSection: {
    alignItems: 'flex-end',
    marginLeft: 12,
  },
  itemRowQty: {
    fontSize: 13,
    fontFamily: 'Urbanist-Bold',
    color: '#ABABAB',
  },
  itemRowQtyNumber: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    color: '#C6C6C6',
  },
  itemRowPrice: {
    fontSize: 13.5,
    fontFamily: 'Urbanist-Bold',
    color: '#8C8C8C',
    marginTop: 2,
  },
  cookingRequestSubCard: {
    backgroundColor: '#0B0B0B',
    borderWidth: 1,
    borderColor: '#4D4020',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginTop: 12,
  },
  cookingChefAvatar: {
    width: 36,
    height: 36,
    marginRight: 12,
  },
  cookingRequestTextWrapper: {
    flex: 1,
  },
  cookingRequestTitle: {
    fontSize: 13.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#C8C8C8',
  },
  cookingRequestInstruction: {
    fontSize: 12,
    fontFamily: 'Urbanist-Regular',
    color: '#848484',
    marginTop: 2,
  },
  prepTimeCardContainer: {
    backgroundColor: '#0B0B0A',
    borderWidth: 1,
    borderColor: '#0C0C0C',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    marginBottom: 20,
  },
  prepTimeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  prepTimerRingBg: {
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  prepTimerNumber: {
    fontSize: 22,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    color: '#C49621',
    lineHeight: 24,
  },
  prepTimerMinsText: {
    fontSize: 10.5,
    fontFamily: 'Urbanist-Regular',
    color: '#9E9E9E',
    marginTop: -2,
  },
  prepTimeTextWrapper: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  prepTimeTitle: {
    fontSize: 14.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#C7C7C7',
    marginBottom: 3,
  },
  prepTimeDescription: {
    fontSize: 11.5,
    fontFamily: 'Urbanist-Regular',
    color: '#818181',
    lineHeight: 15,
  },
  prepTimeChangeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  prepTimeChangeText: {
    fontSize: 13.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#B28E2D',
  },
  prepCardDivider: {
    height: 1,
    backgroundColor: '#161616',
    marginVertical: 14,
  },
  orderActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  outOfStockBtn: {
    flex: 1,
    height: 50,
    backgroundColor: '#090909',
    borderWidth: 1,
    borderColor: '#614C21',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  outOfStockBtnText: {
    fontSize: 13.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '800',
    color: '#A88329',
    letterSpacing: 0.2,
  },
  confirmNowBtn: {
    flex: 1,
    height: 50,
    backgroundColor: '#D09A1B',
    borderWidth: 1,
    borderColor: '#B38C2F',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmNowBtnText: {
    fontSize: 14,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    color: '#382506',
    letterSpacing: 0.2,
  },

  /* CHANGE PREPARATION TIME MODAL (FIGMA NODE 3061:266) */
  prepModalBackdropTouchable: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  prepBottomSheetContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#070707',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: '#1C1C1C',
    paddingHorizontal: 20,
    paddingTop: 12,
    alignItems: 'center',
  },
  prepDragHandle: {
    width: 50,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#C49829',
    marginBottom: 18,
  },
  prepModalTitle: {
    color: '#D0D0D0',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
    textAlign: 'center',
    marginBottom: 6,
  },
  prepModalSubtitle: {
    color: '#7A7A7A',
    fontSize: 13,
    fontWeight: '400',
    fontFamily: 'Urbanist-Regular',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  prepModalAvatar: {
    width: 120,
    height: 98,
    marginBottom: 20,
  },
  prepAdjusterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    width: '100%',
  },
  prepCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepCircleIcon: {
    width: 44,
    height: 44,
  },
  prepTimePill: {
    backgroundColor: '#0B0B0B',
    borderWidth: 1,
    borderColor: '#735F29',
    borderRadius: 30,
    paddingVertical: 10,
    paddingHorizontal: 28,
    marginHorizontal: 16,
    minWidth: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepTimePillText: {
    color: '#D9D9D9',
    fontSize: 19,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
    letterSpacing: 0.5,
  },
  prepSuggestedLabel: {
    color: '#757575',
    fontSize: 12,
    fontWeight: '400',
    fontFamily: 'Urbanist-Regular',
    textAlign: 'center',
    marginBottom: 24,
  },
  prepModalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  prepCancelBtn: {
    flex: 1,
    height: 48,
    backgroundColor: '#0B0B0B',
    borderWidth: 1,
    borderColor: '#665529',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepCancelBtnText: {
    color: '#B79131',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
    letterSpacing: 0.5,
  },
  prepDoneBtn: {
    flex: 1,
    height: 48,
    backgroundColor: '#E4AC20',
    borderWidth: 1,
    borderColor: '#BF9A37',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepDoneBtnText: {
    color: '#3C2808',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
    letterSpacing: 0.5,
  },
  /* Swiggy-style Kitchen Alarm & Volume Audibility */
  volumeAudibilityCard: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 6,
    backgroundColor: '#16140D',
    borderWidth: 1,
    borderColor: '#4A3B18',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  volumeAudibilityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  volumeIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2A2210',
    alignItems: 'center',
    justifyContent: 'center',
  },
  volumeAudibilityTitle: {
    color: '#F2CA50',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
  },
  volumeAudibilitySubtitle: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 11,
    fontWeight: '500',
    fontFamily: 'Urbanist-Medium',
    marginTop: 2,
  },
  testToneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2CA50',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  testToneChipText: {
    color: '#1A1300',
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
  },
  alarmStatusBanner: {
    backgroundColor: '#241B08',
    borderWidth: 1,
    borderColor: '#6E521B',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  alarmStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  alarmStatusTitle: {
    color: '#F2CA50',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
  },
  alarmStatusSub: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    fontFamily: 'Urbanist-Regular',
    marginTop: 2,
  },
  alarmTestBtn: {
    backgroundColor: '#443310',
    borderWidth: 1,
    borderColor: '#9E7724',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  alarmTestBtnText: {
    color: '#F2CA50',
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: 'Urbanist-Bold',
  },

  /* SNOOZE ACTIVE ALERT BANNER */
  snoozeNotificationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(234, 179, 8, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.35)',
    borderRadius: 14,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  snoozeNotificationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  snoozeNotificationTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    fontWeight: '700',
    color: '#EAB308',
  },
  snoozeNotificationSub: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 1,
  },
  resumeNowPill: {
    backgroundColor: '#EAB308',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  resumeNowText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
    fontWeight: '700',
    color: '#0B0B0B',
  },

  /* DASHBOARD CARD HANDOVER OTP BANNER */
  dashboardCardOtpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(232, 197, 71, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(232, 197, 71, 0.3)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  dashboardCardOtpText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
    fontWeight: '700',
    color: '#E8C547',
    marginLeft: 6,
  },
  dashboardCardOtpVal: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 2,
  },

  /* MODAL OVERLAYS & SHEETS */
  modalOverlayDark: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modalTitleWhite: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalSubtitleGray: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#8E8E8E',
    marginTop: 2,
  },

  /* SNOOZE MODAL */
  snoozeModalContent: {
    backgroundColor: '#161616',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: '#2A2A2A',
  },
  snoozeOptionsContainer: {
    gap: 10,
  },
  snoozeOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 14,
    padding: 12,
  },
  snoozeIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(232, 197, 71, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  snoozeOptTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  snoozeOptDesc: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11,
    color: '#8E8E8E',
    marginTop: 2,
  },

  /* OUT OF STOCK MODAL */
  outOfStockModalContent: {
    backgroundColor: '#161616',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: '#2A2A2A',
  },
  stockCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#1C1C1C',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#282828',
  },
  stockCheckRowSelected: {
    borderColor: 'rgba(239, 68, 68, 0.5)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  stockItemName: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  stockItemPrice: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#8E8E8E',
    marginTop: 2,
  },
  durationSelectorTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5,
    fontWeight: '700',
    color: '#E8C547',
    marginTop: 12,
    marginBottom: 8,
  },
  durationTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  durationTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#202020',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2F2F2F',
  },
  durationTabActive: {
    backgroundColor: 'rgba(232, 197, 71, 0.15)',
    borderColor: '#E8C547',
  },
  durationTabText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#8E8E8E',
  },
  durationTabTextActive: {
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#E8C547',
  },
  outOfStockActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  stockCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#242424',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockCancelBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    fontWeight: '700',
    color: '#8E8E8E',
  },
  stockConfirmRejectBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockConfirmRejectBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* HANDOVER MODAL */
  handoverModalContent: {
    backgroundColor: '#161616',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: '#2A2A2A',
  },
  handoverOtpDisplayCard: {
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    paddingVertical: 14,
    marginBottom: 16,
  },
  handoverOtpDisplayLabel: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#8E8E8E',
  },
  handoverOtpDisplayVal: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 32,
    fontWeight: '800',
    color: '#E8C547',
    letterSpacing: 6,
    marginVertical: 4,
  },
  handoverOtpDisplayHint: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11,
    color: '#666666',
  },
  handoverInputLabel: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  handoverTextInput: {
    backgroundColor: '#0E0E0E',
    borderWidth: 1.5,
    borderColor: '#3A3A3A',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontFamily: 'Urbanist-Bold',
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 6,
    textAlign: 'center',
  },
  handoverConfirmBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#E8C547',
    alignItems: 'center',
    justifyContent: 'center',
  },
  handoverConfirmBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    fontWeight: '700',
    color: '#0B0B0B',
  },
});
