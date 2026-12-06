import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { BACKEND_URL } from '../config';

export const RIDER_BG_LOCATION_TASK = 'MYQURO_RIDER_BACKGROUND_LOCATION';
export const ACTIVE_ORDER_STORAGE_KEY = '@rider_active_order_id';

/**
 * Headless background task that keeps streaming rider GPS coordinates
 * to the backend while the app is minimized or the screen is locked.
 */
if (!TaskManager.isTaskDefined(RIDER_BG_LOCATION_TASK)) {
  TaskManager.defineTask(RIDER_BG_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      console.warn('[BackgroundLocation] task error:', error);
      return;
    }
    const locations = (data as any)?.locations as Location.LocationObject[] | undefined;
    const latest = locations && locations.length > 0 ? locations[locations.length - 1] : null;
    if (!latest?.coords) return;

    try {
      const [authRaw, activeOrderId] = await Promise.all([
        AsyncStorage.getItem('@rider_auth'),
        AsyncStorage.getItem(ACTIVE_ORDER_STORAGE_KEY),
      ]);
      const token = authRaw ? JSON.parse(authRaw)?.token : null;
      if (!token) return;

      await fetch(`${BACKEND_URL}/api/delivery/location/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          latitude: latest.coords.latitude,
          longitude: latest.coords.longitude,
          orderId: activeOrderId || undefined,
        }),
      });
    } catch (e) {
      console.warn('[BackgroundLocation] stream error:', e);
    }
  });
}

export async function startBackgroundLocationTracking(): Promise<void> {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') return;

    const bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted') {
      const req = await Location.requestBackgroundPermissionsAsync().catch(() => ({ status: 'denied' as const }));
      if (req.status !== 'granted') return;
    }

    const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(RIDER_BG_LOCATION_TASK);
    if (alreadyRunning) return;

    await Location.startLocationUpdatesAsync(RIDER_BG_LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      distanceInterval: 5,
      timeInterval: 4000,
      deferredUpdatesInterval: 4000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'MyQuro Rider • Live Tracking Active',
        notificationBody: 'Sharing your live route with customers while on duty.',
        notificationColor: '#F2CA50',
      },
    });
  } catch (e) {
    console.warn('[BackgroundLocation] start failed:', e);
  }
}

export async function stopBackgroundLocationTracking(): Promise<void> {
  try {
    const running = await Location.hasStartedLocationUpdatesAsync(RIDER_BG_LOCATION_TASK);
    if (running) {
      await Location.stopLocationUpdatesAsync(RIDER_BG_LOCATION_TASK);
    }
  } catch (e) {
    console.warn('[BackgroundLocation] stop failed:', e);
  }
}
