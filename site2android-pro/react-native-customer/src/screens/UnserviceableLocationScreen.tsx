/**
 * UnserviceableLocationScreen.tsx — MyQuro Customer App
 * 
 * Standalone Screen wrapper for UnserviceableLocationView.
 * Can be navigated to directly or pushed onto the navigation stack.
 */

import React, { useState } from 'react';
import { StyleSheet, View, StatusBar } from 'react-native';
import { UnserviceableLocationView } from '../components/UnserviceableLocationView';
import { useViewModel } from '../state/MainViewModel';
import { LocationSelectorSheet } from './LocationSelectorSheet';
import { cleanLocationLabel } from '../services/LocationService';

interface UnserviceableLocationScreenProps {
  onBack?: () => void;
  onLocationChanged?: () => void;
  onNavigateToCart?: () => void;
  onNavigateToWallet?: () => void;
}

export const UnserviceableLocationScreen: React.FC<UnserviceableLocationScreenProps> = ({
  onBack,
  onLocationChanged,
  onNavigateToCart,
  onNavigateToWallet,
}) => {
  const { currentLocation, setCurrentLocation, cartItems = [] } = useViewModel();
  const [showLocationSheet, setShowLocationSheet] = useState(false);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#050507" />

      {/* Screenshot-Matched Unserviceable View */}
      <UnserviceableLocationView />

      {/* Location Selector Sheet */}
      <LocationSelectorSheet
        visible={showLocationSheet}
        onClose={() => setShowLocationSheet(false)}
        onLocationSelected={(loc) => {
          setCurrentLocation(loc);
          setShowLocationSheet(false);
          if (onLocationChanged) onLocationChanged();
          if (onBack) onBack();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#050507',
  },
});

export default UnserviceableLocationScreen;
