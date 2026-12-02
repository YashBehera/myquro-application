import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Modal,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import { scale } from './profileUtils';
import { getSafeTopPadding, getSafeBottomPadding } from '../../utils/responsive';
import { BACKEND_URL } from '../../config';

import { notifyCustomer } from '../../utils/notify';
interface SettingsSubViewProps {
  onBack: () => void;
  showToast: (msg: string) => void;
  logout: () => void;
  deleteAccount?: () => Promise<void>;
}

export const SettingsSubView: React.FC<SettingsSubViewProps> = ({
  onBack,
  showToast,
  logout,
  deleteAccount,
}) => {
  const insets = useSafeAreaInsets();
  const [settingsWhatsappEnabled, setSettingsWhatsappEnabled] = useState(true);
  const [settingsCacheSize, setSettingsCacheSize] = useState('2.41 MB');
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const settingsSmsEnabled = true;

  const handleClearCache = async () => {
    try {
      await AsyncStorage.multiRemove([
        '@all_food_items',
        '@placed_orders_history',
      ]);
      setSettingsCacheSize('0.00 KB');
      showToast('Cache cleared successfully');
    } catch (e) {
      showToast('Failed to clear cache');
    }
  };

  const handleDeleteAccount = () => {
    setShowDeleteConfirm(true);
  };

  const confirmDeleteAccount = async () => {
    if (isDeleting) return;
    setShowDeleteConfirm(false);
    setIsDeleting(true);
    try {
      if (deleteAccount) {
        await deleteAccount();
      } else {
        logout();
      }
      showToast('Account deleted');
    } catch (e: any) {
      notifyCustomer(e?.message || 'Failed to delete account. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <View style={styles.favContainer}>
      {/* Header */}
      <View style={[styles.favHeader, { paddingTop: getSafeTopPadding(insets.top, 8) }]}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.favHeaderBackBtn}
          accessibilityRole="button"
          accessibilityLabel="Back to Profile"
        >
          <ArrowLeft size={22} color="#eae1d4" />
        </TouchableOpacity>
        <Text style={styles.settingsHeaderTitle}>Settings</Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: getSafeBottomPadding(insets.bottom, 40) }}
      >
        {/* Group 1: Recommendations & Reminders */}
        <Text style={styles.settingsSectionTitleMain}>RECOMMENDATIONS & REMINDERS</Text>
        <Text style={styles.settingsSectionDesc}>
          Keep this on to receive offer recommendations & timely reminders based on your interests.
        </Text>

        {/* SMS Row */}
        <View style={styles.settingsRowInline}>
          <Text style={styles.settingsRowLabel}>SMS</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              showToast('Order related SMS cannot be disabled');
            }}
            accessibilityRole="switch"
            accessibilityLabel="SMS notifications"
            style={[styles.settingsToggleContainer, settingsSmsEnabled ? styles.settingsToggleActive : styles.settingsToggleInactive]}
          >
            <View style={[styles.settingsToggleCircle, settingsSmsEnabled ? styles.settingsToggleCircleActive : styles.settingsToggleCircleInactive]} />
          </TouchableOpacity>
        </View>

        {/* WhatsApp Row */}
        <View style={styles.settingsRowInline}>
          <Text style={styles.settingsRowLabel}>WhatsApp</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setSettingsWhatsappEnabled(!settingsWhatsappEnabled)}
            accessibilityRole="switch"
            accessibilityLabel="WhatsApp notifications"
            style={[styles.settingsToggleContainer, settingsWhatsappEnabled ? styles.settingsToggleActive : styles.settingsToggleInactive]}
          >
            <View style={[styles.settingsToggleCircle, settingsWhatsappEnabled ? styles.settingsToggleCircleActive : styles.settingsToggleCircleInactive]} />
          </TouchableOpacity>
        </View>

        <Text style={styles.settingsCaption}>
          Order related SMS cannot be disabled as they are critical to provide service.
        </Text>

        {/* Group 2: Legal */}
        <Text style={styles.settingsSectionTitle}>LEGAL</Text>
        <View style={styles.settingsCardBox}>
          <TouchableOpacity
            style={styles.settingsCardItem}
            activeOpacity={0.7}
            onPress={() => Linking.openURL(`${BACKEND_URL}/privacy-policy`).catch(() => {})}
            accessibilityRole="button"
            accessibilityLabel="Privacy Policy"
          >
            <Text style={styles.settingsCardLabel}>Privacy Policy</Text>
            <ChevronRight size={18} color="#d4af37" />
          </TouchableOpacity>
          <View style={styles.settingsDivider} />
          <TouchableOpacity
            style={styles.settingsCardItem}
            activeOpacity={0.7}
            onPress={() => Linking.openURL(`${BACKEND_URL}/terms-and-conditions`).catch(() => {})}
            accessibilityRole="button"
            accessibilityLabel="Terms and Conditions"
          >
            <Text style={styles.settingsCardLabel}>Terms &amp; Conditions</Text>
            <ChevronRight size={18} color="#d4af37" />
          </TouchableOpacity>
        </View>

        {/* Group 3: Cache */}
        <Text style={styles.settingsSectionTitle}>CACHE</Text>
        <View style={styles.settingsCardBox}>
          <TouchableOpacity
            style={styles.settingsCardItem}
            activeOpacity={0.7}
            onPress={handleClearCache}
            accessibilityRole="button"
            accessibilityLabel="Clear Cache"
          >
            <Text style={styles.settingsCardLabel}>Clear Cache</Text>
            <Text style={styles.settingsCardValue}>{settingsCacheSize}</Text>
          </TouchableOpacity>
        </View>

        {/* Group 4: Account Deletion */}
        <Text style={styles.settingsSectionTitle}>ACCOUNT DELETION</Text>
        <View style={styles.settingsCardBox}>
          <TouchableOpacity
            style={styles.settingsCardItem}
            activeOpacity={0.7}
            disabled={isDeleting}
            onPress={handleDeleteAccount}
            accessibilityRole="button"
            accessibilityLabel="Delete My Quro Account"
          >
            {isDeleting ? (
              <ActivityIndicator color="#ff5a5a" size="small" />
            ) : (
              <Text style={[styles.settingsCardLabel, { color: '#ff5a5a', fontFamily: 'Urbanist-Bold' }]}>
                Delete My Quro Account
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal
        visible={showDeleteConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteConfirm(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete MyQuro Account?</Text>
            <Text style={styles.modalDesc}>
              This will permanently delete your MyQuro account and personal data. This action cannot be undone.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowDeleteConfirm(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalDeleteBtn}
                onPress={confirmDeleteAccount}
                activeOpacity={0.8}
              >
                <Text style={styles.modalDeleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  favContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  favHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 13,
    paddingTop: Platform.OS === 'ios' ? 8 : 14,
    backgroundColor: '#000000',
  },
  favHeaderBackBtn: {
    padding: 6,
  },
  settingsHeaderTitle: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 20 * scale,
    color: '#d0c5af',
    textAlign: 'center',
  },
  settingsSectionTitleMain: {
    fontFamily: 'Urbanist-Black',
    fontSize: 16 * scale,
    color: '#e3e3e3',
    letterSpacing: 0.65 * scale,
    marginTop: 32 * scale,
    marginBottom: 8 * scale,
  },
  settingsSectionTitle: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 13 * scale,
    color: '#727272',
    letterSpacing: 0.65 * scale,
    textTransform: 'uppercase',
    marginTop: 32 * scale,
    marginBottom: 12 * scale,
  },
  settingsSectionDesc: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 15 * scale,
    color: '#a0a0a0',
    lineHeight: 24 * scale,
    marginBottom: 16 * scale,
  },
  settingsRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18 * scale,
    borderBottomWidth: 1,
    borderBottomColor: '#262626',
  },
  settingsRowLabel: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 16 * scale,
    color: '#ffffff',
  },
  settingsToggleContainer: {
    width: 44 * scale,
    height: 26 * scale,
    borderRadius: 13 * scale,
    padding: 2 * scale,
    justifyContent: 'center',
  },
  settingsToggleActive: {
    backgroundColor: '#d4af37',
  },
  settingsToggleInactive: {
    backgroundColor: '#8e8e8e',
  },
  settingsToggleCircle: {
    width: 22 * scale,
    height: 22 * scale,
    borderRadius: 11 * scale,
    backgroundColor: '#000000',
  },
  settingsToggleCircleActive: {
    alignSelf: 'flex-end',
  },
  settingsToggleCircleInactive: {
    alignSelf: 'flex-start',
  },
  settingsCaption: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 14 * scale,
    color: '#727272',
    lineHeight: 19.25 * scale,
    marginTop: 16 * scale,
  },
  settingsCardBox: {
    backgroundColor: '#000000',
    borderRadius: 20 * scale,
    overflow: 'hidden',
  },
  settingsCardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18 * scale,
    paddingHorizontal: 24 * scale,
  },
  settingsCardLabel: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 16 * scale,
    color: '#ffffff',
  },
  settingsCardValue: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 16 * scale,
    color: '#a0a0a0',
  },
  settingsDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginHorizontal: 24 * scale,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#141414',
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
  },
  modalTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 18,
    color: '#ffffff',
    marginBottom: 8,
  },
  modalDesc: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 14,
    color: '#b0b0b0',
    lineHeight: 20,
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#242424',
    alignItems: 'center',
  },
  modalCancelText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 14,
    color: '#eae1d4',
  },
  modalDeleteBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#ff5a5a',
    alignItems: 'center',
  },
  modalDeleteText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14,
    color: '#ffffff',
  },
});
