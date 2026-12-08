import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Alert, Linking } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { io } from 'socket.io-client';
import { BACKEND_URL } from '../config';
import {
  registerRiderPushToken,
  subscribeRiderNotifications,
  unregisterRiderPushToken,
} from '../services/pushNotifications';
import {
  ACTIVE_ORDER_STORAGE_KEY,
  startBackgroundLocationTracking,
  stopBackgroundLocationTracking,
} from '../services/backgroundLocation';

export type TripStatus = 'NAVIGATING_TO_PICKUP' | 'ARRIVED_AT_PICKUP' | 'TRIP_IN_PROGRESS' | 'COMPLETED';

export interface TripOrder {
  id: string;
  customerName: string;
  customerPhone: string;
  restaurantPhone?: string;
  customerRating: number;
  pickupAddress: string;
  dropoffAddress: string;
  pickupCoords: { latitude: number; longitude: number };
  dropoffCoords: { latitude: number; longitude: number };
  distanceKm: number;
  estimatedMinutes: number;
  fareAmount: number;
  riderEarning: number;
  surgeMultiplier?: string;
  packageType: string;
  status: TripStatus;
  createdAt: string;
  paymentMode?: 'COD' | 'ONLINE';
  items?: Array<{ name: string; qty: number }>;
}

export interface DriverProfile {
  id?: string;
  deId?: string;
  name: string;
  phone?: string;
  joiningDate?: string;
  city?: string;
  zone?: string;
  orderCategory?: string;
  appLanguage?: string;
  preferredLanguage?: string;
  rating: number;
  totalTrips: number;
  acceptanceRate: string;
  completionRate: string;
  vehicleName: string;
  vehiclePlate: string;
  vehicleType: 'scooter' | 'bike' | 'car' | 'suv';
  avatarUrl: string;
  bankAccount?: string;
  bankName?: string;
  bankIfsc?: string;
  bankHolderName?: string;
  bankAccountStatus?: string;
  kycStatus?: 'pending' | 'verified' | 'rejected';
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelationship?: string;
  autoAccept: boolean;
  soundAlerts: boolean;
}

export interface RiderContextType {
  isOnline: boolean;
  toggleOnlineStatus: () => Promise<boolean>;
  driverProfile: DriverProfile;
  updateDriverProfile: (updates: Partial<DriverProfile>) => void;
  incomingRequest: TripOrder | null;
  acceptIncomingRequest: () => Promise<void>;
  declineIncomingRequest: () => Promise<void>;
  dismissIncomingRequest: () => void;
  activeTrip: TripOrder | null;
  advanceTripStatus: (deliveryOtp?: string) => Promise<void>;
  cancelActiveTrip: () => Promise<void>;
  clearActiveTrip: () => void;
  todayEarnings: number;
  weeklyEarnings: number;
  walletBalance: number;
  strikeCount: number;
  penaltyCooldownUntil: string | null;
  totalPenaltiesPaise: number;
  tripsToday: number;
  onlineHours: number;
  tripHistory: TripOrder[];
  cashoutBalance: (amount?: number) => Promise<{ success: boolean; message?: string; payout?: any; walletBalance?: number }>;
  refreshRiderProfile: () => Promise<void>;
  loginHistory: any | null;
  fetchLoginHistory: (tokenOverride?: string) => Promise<any>;
  sessionToken: string | null;
  sendOtp: (phone: string) => Promise<boolean>;
  verifyOtp: (phone: string, otp: string) => Promise<{ success: boolean; onboardingCompleted: boolean }>;
  checkRiderPhone: (phone: string) => Promise<{ exists: boolean; hasMpin: boolean }>;
  loginWithPin: (phone: string, pin: string) => Promise<{ success: boolean; onboardingCompleted: boolean; error?: string }>;
  setRiderPin: (phone: string, pin: string) => Promise<{ success: boolean; onboardingCompleted: boolean; error?: string }>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  completeOnboarding: (data: any) => Promise<boolean>;
  chatMessages: any[];
  sendChatMessage: (text: string) => Promise<void>;
}

const DEFAULT_PROFILE: DriverProfile = {
  name: '',
  deId: '',
  phone: '',
  joiningDate: '',
  city: '',
  zone: '',
  orderCategory: '',
  appLanguage: 'English',
  preferredLanguage: 'English',
  rating: 0,
  totalTrips: 0,
  acceptanceRate: '100%',
  completionRate: '100%',
  vehicleName: '',
  vehiclePlate: '',
  vehicleType: 'bike',
  avatarUrl: '',
  kycStatus: 'pending',
  autoAccept: false,
  soundAlerts: true,
};

const RiderContext = createContext<RiderContextType | undefined>(undefined);

export const RiderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [driverProfile, setDriverProfile] = useState<DriverProfile>(DEFAULT_PROFILE);
  const [incomingRequest, setIncomingRequest] = useState<TripOrder | null>(null);
  const [activeTrip, setActiveTrip] = useState<TripOrder | null>(null);
  const [todayEarnings, setTodayEarnings] = useState<number>(0);
  const [weeklyEarnings, setWeeklyEarnings] = useState<number>(0);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [strikeCount, setStrikeCount] = useState<number>(0);
  const [penaltyCooldownUntil, setPenaltyCooldownUntil] = useState<string | null>(null);
  const [totalPenaltiesPaise, setTotalPenaltiesPaise] = useState<number>(0);
  const [tripsToday, setTripsToday] = useState<number>(0);
  const [onlineHours, setOnlineHours] = useState<number>(0);
  const [tripHistory, setTripHistory] = useState<TripOrder[]>([]);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any | null>(null);

  const socketRef = useRef<any>(null);
  const declinedOrderIdsRef = useRef<Map<string, number>>(new Map());
  const isTogglingRef = useRef<boolean>(false);

  // Load token and profile on startup
  useEffect(() => {
    const loadState = async () => {
      try {
        const storedProfile = await AsyncStorage.getItem('@rider_profile');
        if (storedProfile) {
          setDriverProfile((prev) => ({ ...prev, ...JSON.parse(storedProfile) }));
        }

        const stored = await AsyncStorage.getItem('@rider_auth');
        if (stored) {
          const parsed = JSON.parse(stored);
          setSessionToken(parsed.token);
          fetchRiderProfile(parsed.token);
          fetchDashboardStats(parsed.token);
          fetchActiveTask(parsed.token);
          fetchOffers(parsed.token);
          fetchLoginHistory(parsed.token);
        }
      } catch (e) {
        console.error('Error loading stored rider state', e);
      }
    };
    loadState();
  }, []);

  // Poll offers only while online and idle; reduce poll cadence when offline to avoid redundant DB compute
  useEffect(() => {
    if (!sessionToken) return;

    fetchActiveTask(sessionToken);
    fetchDashboardStats(sessionToken);
    if (isOnline && !activeTrip) {
      fetchOffers(sessionToken);
    }

    let tickCount = 0;
    const pollMs = activeTrip ? 15000 : isOnline ? 8000 : 20000;
    const interval = setInterval(() => {
      tickCount += 1;
      fetchActiveTask(sessionToken);
      if (isOnline && !activeTrip) {
        fetchOffers(sessionToken);
      }
      if (!activeTrip || tickCount % 2 === 0) {
        fetchDashboardStats(sessionToken);
        fetchLoginHistory(sessionToken);
      }
      if (driverProfile?.kycStatus !== 'verified') {
        fetchRiderProfile(sessionToken);
      }
    }, pollMs);

    return () => clearInterval(interval);
  }, [sessionToken, isOnline, activeTrip?.id, driverProfile?.kycStatus]);

  // Register native FCM push token and wake offer modal immediately on push receipt/tap
  useEffect(() => {
    if (!sessionToken) return;
    void registerRiderPushToken(sessionToken, driverProfile?.id || undefined);

    const unsubscribePush = subscribeRiderNotifications(() => {
      fetchOffers(sessionToken);
      fetchActiveTask(sessionToken);
    });

    return () => {
      unsubscribePush();
    };
  }, [sessionToken, driverProfile?.id]);

  // Persist activeTrip?.id so background location task can include orderId
  useEffect(() => {
    if (activeTrip?.id) {
      AsyncStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, String(activeTrip.id)).catch(() => {});
    } else {
      AsyncStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY).catch(() => {});
    }
  }, [activeTrip?.id]);

  // Periodic background location streaming
  useEffect(() => {
    if (!sessionToken || !isOnline) {
      void stopBackgroundLocationTracking();
      return;
    }

    let locationSubscription: any = null;

    const startWatching = async () => {
      try {
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        void startBackgroundLocationTracking();

        locationSubscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 5,
            timeInterval: 4000,
          },
          (location) => {
            const { latitude, longitude } = location.coords;
            const isMocked = Boolean((location as any).mocked);
            if (isMocked) {
              Alert.alert(
                'Mock GPS Detected',
                'Disable mock location apps to stay online and receive deliveries.'
              );
            }
            streamLocation(latitude, longitude, isMocked);
          }
        );
      } catch (e) {
        console.warn('Error starting location updates', e);
      }
    };

    startWatching();

    return () => {
      if (locationSubscription) {
        locationSubscription.remove();
      }
      void stopBackgroundLocationTracking();
    };
  }, [sessionToken, isOnline, activeTrip?.id]);

  const fetchRiderProfile = async (token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/rider/profile`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.rider) {
          const profile = data.rider;
          const cleanDeId =
            profile.onboardingCompleted && profile.id
              ? `MQ${String(profile.id).replace(/^rider_/, '').slice(-6).toUpperCase()}`
              : '';
          const formattedDate = profile.createdAt ? new Date(profile.createdAt).toLocaleDateString('en-GB') : '';

          setDriverProfile((prev) => {
            const resolvedAvatar = profile.selfieUrl || prev.avatarUrl || '';
            const resolvedPhone = profile.phone ? profile.phone.replace('+91', '').trim() : (prev.phone || '');

            const formatOrderCategory = (cat: string) => {
              if (!cat) return '';
              if (cat === 'food_delivery') return 'Food Delivery';
              if (cat === 'package_delivery') return 'Package Delivery';
              if (cat.includes('_')) return cat.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
              return cat.charAt(0).toUpperCase() + cat.slice(1);
            };

            const merged = {
              ...prev,
              id: profile.id || prev.id,
              deId: cleanDeId,
              name: profile.name && profile.name !== 'Delivery Rider' ? profile.name : (prev.name || ''),
              phone: resolvedPhone,
              joiningDate: formattedDate || prev.joiningDate,
              city: profile.cityName || profile.cityId || prev.city || '',
              zone: profile.zoneName || profile.zoneId || prev.zone || '',
              orderCategory: formatOrderCategory(profile.orderType) || prev.orderCategory || '',
              appLanguage: prev.appLanguage || 'English',
              preferredLanguage: prev.preferredLanguage || 'English',
              rating: Number(profile.rating || prev.rating || 0),
              totalTrips: Number(profile.totalDeliveries || prev.totalTrips || 0),
              acceptanceRate: profile.acceptanceCount ? `${Math.round((profile.acceptanceCount / (profile.acceptanceCount + (profile.rejectionCount || 0) || 1)) * 100)}%` : (prev.acceptanceRate || '100%'),
              completionRate: prev.completionRate || '100%',
              vehicleName: profile.vehicleType === 'bike' ? 'Petrol Bike' : profile.vehicleType === 'scooter' ? 'Electric Scooter' : (prev.vehicleName || ''),
              vehiclePlate: profile.vehiclePlate || prev.vehiclePlate || '',
              vehicleType: (profile.vehicleType === 'bike' ? 'bike' : prev.vehicleType || 'scooter') as any,
              avatarUrl: resolvedAvatar,
              bankAccount: profile.bankAccount || prev.bankAccount || '',
              bankName: profile.bankName || prev.bankName || '',
              bankIfsc: profile.bankIfsc || prev.bankIfsc || '',
              bankHolderName: profile.bankHolderName || prev.bankHolderName || '',
              bankAccountStatus: profile.bankAccountStatus || prev.bankAccountStatus || 'pending',
              kycStatus: (profile.kycStatus || prev.kycStatus || 'pending') as 'pending' | 'verified' | 'rejected',
              emergencyContactName: profile.emergencyContactName || prev.emergencyContactName || '',
              emergencyContactPhone: profile.emergencyContactPhone || prev.emergencyContactPhone || '',
              emergencyContactRelationship: profile.emergencyContactRelationship || prev.emergencyContactRelationship || '',
              autoAccept: prev.autoAccept,
              soundAlerts: prev.soundAlerts,
            };
            AsyncStorage.setItem('@rider_profile', JSON.stringify(merged)).catch((e) => console.error(e));
            return merged;
          });
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchDashboardStats = async (token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/rider/dashboard`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.stats) {
          if (!isTogglingRef.current) {
            setIsOnline(data.stats.status === 'available' || data.stats.status === 'busy');
          }
          setTodayEarnings(Math.round(Number(data.stats.todayEarnings || 0) * 100) / 100);
          setWeeklyEarnings(Math.round(Number(data.stats.weekEarnings || 0) * 100) / 100);
          setWalletBalance(Math.round(Number(data.stats.walletBalance || 0) * 100) / 100);
          setStrikeCount(Number(data.stats.strikeCount || 0));
          setPenaltyCooldownUntil(data.stats.penaltyCooldownUntil || null);
          setTotalPenaltiesPaise(Number(data.stats.totalPenaltiesPaise || 0));
          setTripsToday(data.stats.todayDeliveries || 0);
          if (typeof data.stats.onlineHours === 'number') {
            setOnlineHours(data.stats.onlineHours);
          }
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const mapBackendStatusToTripStatus = (status: string): TripStatus => {
    switch (status) {
      case 'offered':
        return 'NAVIGATING_TO_PICKUP';
      case 'assigned':
        return 'NAVIGATING_TO_PICKUP';
      case 'arrived_at_store':
        return 'ARRIVED_AT_PICKUP';
      case 'picked_up':
        return 'TRIP_IN_PROGRESS';
      case 'out_for_delivery':
        return 'TRIP_IN_PROGRESS';
      case 'delivered':
        return 'COMPLETED';
      default:
        return 'NAVIGATING_TO_PICKUP';
    }
  };

  const resolveRiderEarning = (rawDeliveryFee: unknown, distanceKm: number): number => {
    const raw = Number(rawDeliveryFee || 0);
    return raw > 0
      ? Number(raw.toFixed(2))
      : Number((25 + Math.max(0, distanceKm - 2) * 7).toFixed(2));
  };

  const mapBackendTaskToTripOrder = (task: any): TripOrder => {
    const rawAmount = Number(task.orderAmount || 60);
    const fare = rawAmount > 1000 ? Math.round(rawAmount / 100) : (rawAmount > 0 ? rawAmount : 60);
    const dist = task.distanceKm ? Number(task.distanceKm) : 2;
    const riderEarning = resolveRiderEarning(task.deliveryFee, dist);
    return {
      id: task.orderId,
      customerName: task.customerName || '',
      customerPhone: task.customerPhone || '',
      restaurantPhone: task.restaurantPhone || '',
      customerRating: 4.9,
      pickupAddress: task.restaurantName ? `${task.restaurantName}, ${task.restaurantAddress}` : task.restaurantAddress,
      dropoffAddress: task.customerAddress || '',
      pickupCoords: { latitude: Number(task.restaurantLat) || 0, longitude: Number(task.restaurantLng) || 0 },
      dropoffCoords: { latitude: Number(task.customerLat) || 0, longitude: Number(task.customerLng) || 0 },
      distanceKm: dist,
      estimatedMinutes: task.etaMinutes || 15,
      fareAmount: fare,
      riderEarning,
      surgeMultiplier: task.surgeMultiplier || '1.0x Surge',
      packageType: task.orderNotes || 'Standard Delivery',
      status: mapBackendStatusToTripStatus(task.status),
      createdAt: task.createdAt ? new Date(task.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : 'Just Now',
      paymentMode: task.paymentMode || 'ONLINE',
      items: (task.items || []).map((i: any) => ({
        name: `${i.menuItemName || 'Item'}${i.variantName && i.variantName !== 'Regular' ? ` (${i.variantName})` : ''}`,
        qty: i.quantity || 1,
      })),
    };
  };

  const fetchActiveTask = async (token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/rider/active-task`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.task) {
          const trip = mapBackendTaskToTripOrder(data.task);
          setActiveTrip(trip);
          setIsOnline(true);
          fetchChatMessages(data.task.orderId, token);
          connectSocket(data.task.orderId, token);
        } else {
          setActiveTrip(null);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchOffers = async (token: string) => {
    // If rider is already on an active delivery trip, do not fetch or display incoming offers
    if (activeTrip) {
      setIncomingRequest(null);
      return;
    }

    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/offers`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.cooldownUntil !== undefined) {
          setPenaltyCooldownUntil(data.cooldownUntil || null);
        }
        if (typeof data.strikeCount === 'number') {
          setStrikeCount(data.strikeCount);
        }
        if (data.success && data.offers && data.offers.length > 0) {
          const now = Date.now();
          const validOffers = data.offers.filter((offer: any) => {
            const declinedTime = declinedOrderIdsRef.current.get(offer.orderId);
            if (declinedTime && now - declinedTime < 15 * 60 * 1000) {
              return false;
            }
            return true;
          });

          if (validOffers.length > 0) {
            const mapped = validOffers.map((offer: any) => {
              const rawOfferAmount = Number(offer.orderAmount || 50);
              const offerFare = rawOfferAmount > 1000 ? Math.round(rawOfferAmount / 100) : (rawOfferAmount > 0 ? rawOfferAmount : 50);
              const dist = offer.distanceKm ? Number(offer.distanceKm) : 2;
              const riderEarning = resolveRiderEarning(offer.deliveryFee, dist);
              return {
                id: offer.orderId,
                customerName: offer.customerName || '',
                customerPhone: offer.customerPhone || '',
                restaurantPhone: offer.restaurantPhone || '',
                customerRating: 4.8,
                pickupAddress: offer.restaurantName ? `${offer.restaurantName}, ${offer.restaurantAddress}` : offer.restaurantAddress,
                dropoffAddress: offer.customerAddress || '',
                pickupCoords: { latitude: Number(offer.restaurantLat) || 0, longitude: Number(offer.restaurantLng) || 0 },
                dropoffCoords: { latitude: Number(offer.customerLat) || 0, longitude: Number(offer.customerLng) || 0 },
                distanceKm: dist,
                estimatedMinutes: offer.etaMinutes || 12,
                fareAmount: offerFare,
                riderEarning,
                surgeMultiplier: offer.surgeMultiplier || '1.0x Surge',
                packageType: offer.orderNotes || 'Standard Delivery',
                status: 'NAVIGATING_TO_PICKUP' as TripStatus,
                createdAt: offer.createdAt ? new Date(offer.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : 'Just Now',
              };
            });
            setIncomingRequest(mapped[0]);
          } else {
            setIncomingRequest(null);
          }
        } else {
          setIncomingRequest(null);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const flushOfflineStatusQueue = async () => {
    if (!sessionToken) return;
    try {
      const raw = await AsyncStorage.getItem('@myquro_rider_offline_queue');
      if (!raw) return;
      const queue: any[] = JSON.parse(raw);
      if (!Array.isArray(queue) || queue.length === 0) return;
      const remaining: any[] = [];
      for (const item of queue) {
        try {
          const resp = await fetch(`${BACKEND_URL}/api/delivery/status/update`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${sessionToken}`,
            },
            body: JSON.stringify(item),
          });
          if (!resp.ok) {
            remaining.push(item);
          }
        } catch {
          remaining.push(item);
        }
      }
      if (remaining.length > 0) {
        await AsyncStorage.setItem('@myquro_rider_offline_queue', JSON.stringify(remaining));
      } else {
        await AsyncStorage.removeItem('@myquro_rider_offline_queue');
        fetchActiveTask(sessionToken);
      }
    } catch {}
  };

  const streamLocation = async (lat: number, lng: number, isMocked = false) => {
    if (!sessionToken) return;
    void flushOfflineStatusQueue();
    try {
      await fetch(`${BACKEND_URL}/api/delivery/location/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          latitude: lat,
          longitude: lng,
          orderId: activeTrip?.id,
          isMocked,
        }),
      });
    } catch (err) {
      console.warn('Error updating location:', err);
    }
  };

  const toggleOnlineStatus = async (): Promise<boolean> => {
    if (!sessionToken || isTogglingRef.current) return false;
    isTogglingRef.current = true;
    const targetOnline = !isOnline;

    if (activeTrip && !targetOnline) {
      console.warn('Cannot go offline while on an active delivery');
      isTogglingRef.current = false;
      return false;
    }

    if (targetOnline) {
      try {
        let { status: locStatus } = await Location.getForegroundPermissionsAsync();
        if (locStatus !== 'granted') {
          locStatus = (await Location.requestForegroundPermissionsAsync()).status;
        }
        let { status: notifStatus } = await Notifications.getPermissionsAsync();
        if (notifStatus !== 'granted') {
          notifStatus = (await Notifications.requestPermissionsAsync({
            ios: { allowAlert: true, allowBadge: true, allowSound: true },
          })).status;
        }
        if (locStatus !== 'granted' || notifStatus !== 'granted') {
          isTogglingRef.current = false;
          Alert.alert(
            'Permissions Required',
            'Both Location and Notification permissions must be enabled to go online and receive delivery orders.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings() },
            ]
          );
          return false;
        }
      } catch {}
    }

    // 1. Instant Optimistic State Flip (0ms UI latency)
    setIsOnline(targetOnline);

    let succeeded = false;
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/rider/toggle-status`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.status) {
          setIsOnline(data.status === 'available' || data.status === 'busy');
        }
        succeeded = true;
        // Run secondary background history / task updates
        Promise.allSettled([
          fetchLoginHistory(sessionToken),
          fetchOffers(sessionToken),
          fetchActiveTask(sessionToken),
        ]);
      } else {
        const errData = await res.json().catch(() => ({}));
        setIsOnline(!targetOnline);
        if (errData?.cooldownUntil) {
          setPenaltyCooldownUntil(errData.cooldownUntil);
        }
        if (errData?.kycStatus) {
          updateDriverProfile({ kycStatus: errData.kycStatus });
        }
        if (errData?.message) {
          Alert.alert('Cannot Go Online', errData.message);
        }
      }
    } catch (err) {
      console.warn('Toggle status network error', err);
      // Revert on network error
      setIsOnline(!targetOnline);
    } finally {
      // Keep lock active for 1.5s so background polling does not cause glitching / bouncing
      setTimeout(() => {
        isTogglingRef.current = false;
      }, 1500);
    }
    return succeeded;
  };

  const fetchLoginHistory = async (tokenOverride?: string) => {
    let token = tokenOverride || sessionToken;
    if (!token) {
      const stored = await AsyncStorage.getItem('@rider_auth');
      if (stored) token = JSON.parse(stored).token;
    }
    if (!token) return null;

    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/rider/login-history`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setLoginHistory(data);
          if (data.today?.totalSeconds !== undefined) {
            setOnlineHours(data.today.totalSeconds / 3600);
          }
          return data;
        }
      }
    } catch (e) {
      console.error('fetchLoginHistory error', e);
    }
    return null;
  };

  const acceptIncomingRequest = async () => {
    if (!incomingRequest || !sessionToken) return;
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ orderId: incomingRequest.id }),
      });
      if (res.ok) {
        setIncomingRequest(null);
        fetchActiveTask(sessionToken);
        fetchDashboardStats(sessionToken);
      } else {
        const errData = await res.json().catch(() => ({}));
        if (errData?.cooldownUntil) {
          setPenaltyCooldownUntil(errData.cooldownUntil);
          setIsOnline(false);
          setIncomingRequest(null);
        }
        if (errData?.message) {
          Alert.alert('Offer Unavailable', errData.message);
        }
      }
    } catch (err) {
      console.error('Accept offer error', err);
    }
  };

  const declineIncomingRequest = async () => {
    if (!incomingRequest) return;
    const targetId = incomingRequest.id;
    declinedOrderIdsRef.current.set(targetId, Date.now());
    setIncomingRequest(null);

    if (!sessionToken) return;
    try {
      await fetch(`${BACKEND_URL}/api/delivery/decline`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ orderId: targetId }),
      });
    } catch (err) {
      console.error('Decline offer error', err);
    }
  };

  const advanceTripStatus = async (deliveryOtp?: string) => {
    if (!activeTrip) return;

    if (activeTrip.status === 'COMPLETED') {
      setActiveTrip(null);
      setChatMessages([]);
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      return;
    }

    if (!sessionToken) return;
    let nextStatus = '';
    if (activeTrip.status === 'NAVIGATING_TO_PICKUP') {
      nextStatus = 'arrived_at_store';
    } else if (activeTrip.status === 'ARRIVED_AT_PICKUP') {
      nextStatus = 'picked_up';
    } else if (activeTrip.status === 'TRIP_IN_PROGRESS') {
      nextStatus = 'delivered';
    }

    const payload = {
      orderId: activeTrip.id,
      status: nextStatus,
      ...(deliveryOtp ? { deliveryOtp } : {}),
    };

    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/status/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        if (nextStatus === 'delivered') {
          setActiveTrip({ ...activeTrip, status: 'COMPLETED' });
          fetchDashboardStats(sessionToken);
          fetchRiderProfile(sessionToken);
        } else {
          fetchActiveTask(sessionToken);
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        if (errData?.code === 'DELIVERY_OTP_REQUIRED') {
          Alert.alert('Delivery OTP Required', errData.message || 'Ask the customer for their 4-digit delivery OTP.');
        } else if (errData?.message) {
          Alert.alert('Update Failed', errData.message);
        }
      }
    } catch (err) {
      console.warn('Network error on status/update — queueing offline:', err);
      try {
        const raw = await AsyncStorage.getItem('@myquro_rider_offline_queue');
        const queue = raw ? JSON.parse(raw) : [];
        queue.push(payload);
        await AsyncStorage.setItem('@myquro_rider_offline_queue', JSON.stringify(queue));
        Alert.alert(
          'Saved Offline',
          'No internet connection. Your delivery status has been queued and will auto-sync as soon as signal returns.'
        );
      } catch {}
    }
  };

  const cancelActiveTrip = async () => {
    if (!activeTrip || !sessionToken) return;
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/decline`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ orderId: activeTrip.id }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setActiveTrip(null);
        setChatMessages([]);
        if (socketRef.current) {
          socketRef.current.disconnect();
        }
        if (data?.penaltyApplied) {
          setIsOnline(false);
          if (data.cooldownUntil) {
            setPenaltyCooldownUntil(data.cooldownUntil);
          }
          Alert.alert(
            'Trip Cancelled — Penalty Applied',
            data.message || `A cancellation penalty of ₹${Math.round((data.penaltyApplied.amount || 0) / 100)} was applied.`
          );
        }
        fetchDashboardStats(sessionToken);
        fetchRiderProfile(sessionToken);
      }
    } catch (e) {
      console.error('Cancel trip error', e);
    }
  };

  const updateDriverProfile = (updates: Partial<DriverProfile>) => {
    setDriverProfile((prev) => {
      const nextProfile = { ...prev, ...updates };
      AsyncStorage.setItem('@rider_profile', JSON.stringify(nextProfile)).catch((e) =>
        console.error('Failed to save profile to AsyncStorage', e)
      );
      return nextProfile;
    });
  };

  const dismissIncomingRequest = () => {
    if (incomingRequest) {
      declinedOrderIdsRef.current.set(incomingRequest.id, Date.now());
      declineIncomingRequest().catch(() => { });
    } else {
      setIncomingRequest(null);
    }
  };

  const cashoutBalance = async (amount?: number) => {
    if (!sessionToken) {
      return { success: false, message: 'Not authenticated' };
    }
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/rider/payouts/withdraw`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(amount !== undefined ? { amount } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        if (typeof data.walletBalance === 'number') {
          setWalletBalance(Math.round(data.walletBalance * 100) / 100);
        }
        fetchDashboardStats(sessionToken);
        return {
          success: true,
          message: data.message,
          payout: data.payout,
          walletBalance: data.walletBalance,
        };
      }
      return { success: false, message: data?.message || 'Withdrawal failed' };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error during withdrawal' };
    }
  };

  // Auth helper methods
  const sendOtp = async (phone: string): Promise<boolean> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/auth/send-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone }),
      });
      return res.ok;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  const refreshRiderProfile = async () => {
    try {
      let token = sessionToken;
      if (!token) {
        const stored = await AsyncStorage.getItem('@rider_auth');
        if (stored) token = JSON.parse(stored).token;
      }
      if (token) {
        await fetchRiderProfile(token);
      }
    } catch (e) {
      console.error('refreshRiderProfile error:', e);
    }
  };

  const applyAuthSessionResponse = async (data: any): Promise<{ success: boolean; onboardingCompleted: boolean }> => {
    const token = data.token;
    const onboardingCompleted = Boolean(
      data.onboardingCompleted === true ||
        data.rider?.onboardingCompleted === true ||
        (data.rider?.name && data.rider.name !== 'Delivery Rider')
    );
    setSessionToken(token);
    await AsyncStorage.setItem('@rider_auth', JSON.stringify({ token, onboardingCompleted }));
    await fetchRiderProfile(token);
    fetchDashboardStats(token);
    return { success: true, onboardingCompleted };
  };

  const checkRiderPhone = async (phone: string): Promise<{ exists: boolean; hasMpin: boolean }> => {
    const res = await fetch(`${BACKEND_URL}/api/delivery/auth/check-phone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    if (!res.ok) {
      throw new Error('Unable to verify phone number. Please try again.');
    }
    const data = await res.json();
    return { exists: Boolean(data.exists), hasMpin: Boolean(data.hasMpin) };
  };

  const loginWithPin = async (
    phone: string,
    pin: string
  ): Promise<{ success: boolean; onboardingCompleted: boolean; error?: string }> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/auth/login-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, onboardingCompleted: false, error: data.message || 'Invalid MPIN' };
      }
      return await applyAuthSessionResponse(data);
    } catch {
      return { success: false, onboardingCompleted: false, error: 'Network error. Please try again.' };
    }
  };

  const setRiderPin = async (
    phone: string,
    pin: string
  ): Promise<{ success: boolean; onboardingCompleted: boolean; error?: string }> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/auth/set-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, onboardingCompleted: false, error: data.message || 'Could not set MPIN' };
      }
      return await applyAuthSessionResponse(data);
    } catch {
      return { success: false, onboardingCompleted: false, error: 'Network error. Please try again.' };
    }
  };

  const verifyOtp = async (phone: string, otp: string): Promise<{ success: boolean; onboardingCompleted: boolean }> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/delivery/auth/verify-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone, otp }),
      });
      if (res.ok) {
        const data = await res.json();
        return await applyAuthSessionResponse(data);
      }
      return { success: false, onboardingCompleted: false };
    } catch (e) {
      console.error(e);
      return { success: false, onboardingCompleted: false };
    }
  };

  const logout = async () => {
    try {
      await unregisterRiderPushToken();
      await AsyncStorage.multiRemove(['@rider_auth', '@onboarding_step', '@rider_profile']);
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      setSessionToken(null);
      setIsOnline(false);
      setActiveTrip(null);
      setIncomingRequest(null);
      setDriverProfile(DEFAULT_PROFILE);
    } catch (e) {
      console.error(e);
    }
  };

  const deleteAccount = async () => {
    let token = sessionToken;
    if (!token) {
      const stored = await AsyncStorage.getItem('@rider_auth');
      if (stored) token = JSON.parse(stored).token;
    }
    if (token) {
      const res = await fetch(`${BACKEND_URL}/api/delivery/auth/me`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (!res.ok && res.status !== 404) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Failed to delete rider account. Please try again later.');
      }
    }
    await logout();
  };

  const completeOnboarding = async (data: any): Promise<boolean> => {
    let token = sessionToken;
    if (!token) {
      try {
        const stored = await AsyncStorage.getItem('@rider_auth');
        if (stored) token = JSON.parse(stored).token;
      } catch {}
    }

    const payload = JSON.stringify({
      riderId: driverProfile?.id || undefined,
      name: data.name,
      cityId: data.cityId,
      zoneId: data.zoneId,
      orderType: data.orderType,
      vehicleType: data.vehicleType,
      selfieBase64: data.selfieBase64,
      aadhaarFrontBase64: data.aadhaarFrontBase64,
      aadhaarBackBase64: data.aadhaarBackBase64,
      aadhaarNumber: data.aadhaar,
      panNumber: data.pan,
      joiningFeePaid: true,
    });

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/rider/onboarding/complete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: payload,
        });
        if (res.ok) {
          if (token) {
            await AsyncStorage.setItem('@rider_auth', JSON.stringify({ token, onboardingCompleted: true }));
            fetchRiderProfile(token);
          }
          return true;
        }
        console.warn('[completeOnboarding] API error:', res.status, await res.text());
        return false;
      } catch (e) {
        console.warn(`[completeOnboarding] attempt ${attempt + 1} failed:`, e);
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    }
    return false;
  };

  // Socket chat implementation
  const connectSocket = (orderId: string, token: string) => {
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
    const socket = io(BACKEND_URL, {
      transports: ['websocket'],
      auth: { sessionToken: token },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join-order', orderId);
    });

    socket.on('new-message', (msg: any) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on('rider-penalty', () => {
      fetchDashboardStats(token);
      fetchRiderProfile(token);
    });

    socket.on('rider-compensation', () => {
      fetchDashboardStats(token);
    });
  };

  const fetchChatMessages = async (orderId: string, token: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/chat/${orderId}/messages`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.messages) {
          setChatMessages(data.messages);
        }
      }
    } catch (err) {
      console.error('Error fetching messages:', err);
    }
  };

  const sendChatMessage = async (text: string) => {
    if (!activeTrip || !text.trim() || !sessionToken) return;
    try {
      await fetch(`${BACKEND_URL}/api/chat/${activeTrip.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          text: text.trim(),
          sender: 'rider',
        }),
      });
    } catch (err) {
      console.error('Error sending message:', err);
    }
  };

  return (
    <RiderContext.Provider
      value={{
        isOnline,
        toggleOnlineStatus,
        driverProfile,
        updateDriverProfile,
        incomingRequest,
        acceptIncomingRequest,
        declineIncomingRequest,
        dismissIncomingRequest,
        activeTrip,
        advanceTripStatus,
        cancelActiveTrip,
        clearActiveTrip: () => setActiveTrip(null),
        todayEarnings,
        weeklyEarnings,
        walletBalance,
        strikeCount,
        penaltyCooldownUntil,
        totalPenaltiesPaise,
        tripsToday,
        onlineHours,
        tripHistory,
        cashoutBalance,
        refreshRiderProfile,
        loginHistory,
        fetchLoginHistory,
        sessionToken,
        sendOtp,
        verifyOtp,
        checkRiderPhone,
        loginWithPin,
        setRiderPin,
        logout,
        deleteAccount,
        completeOnboarding,
        chatMessages,
        sendChatMessage,
      }}
    >
      {children}
    </RiderContext.Provider>
  );
};

export const useRider = (): RiderContextType => {
  const context = useContext(RiderContext);
  if (!context) {
    throw new Error('useRider must be used within a RiderProvider');
  }
  return context;
};
