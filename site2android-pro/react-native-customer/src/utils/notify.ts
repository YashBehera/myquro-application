import { Platform, ToastAndroid } from 'react-native';

/**
 * Non-blocking feedback helper for customer notifications.
 */
export function notifyCustomer(message: string): void {
  if (!message) return;
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  }
}
