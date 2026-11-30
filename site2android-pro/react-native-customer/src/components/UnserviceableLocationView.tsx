/**
 * UnserviceableLocationView.tsx — MyQuro Customer App
 * 
 * Pixel-Perfect recreation of the MyQuro "HANG TIGHT" Unserviceable Screen
 * matching the user's reference design with Black-and-Gold Delivery Rider in Cityscape.
 * Compacted to fit cleanly in a single screen without scrolling below the top header.
 */

import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Image,
  TouchableOpacity,
  Linking,
  Modal,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  ChevronRight,
  Headphones,
  Info,
  Instagram,
  Zap,
  X,
  MessageCircle,
} from 'lucide-react-native';
import {
  SCALE,
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
} from '../utils/responsive';

// Black-and-Gold Delivery Rider in Cityscape transparent image
const unserviceableRiderImg = require('../assets/unserviceable_rider.png');

interface UnserviceableLocationViewProps {
  onNavigateToHelp?: () => void;
}

export const UnserviceableLocationView: React.FC<UnserviceableLocationViewProps> = ({
  onNavigateToHelp,
}) => {
  const insets = useSafeAreaInsets();
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  const handleOpenInstagram = () => {
    Linking.openURL('https://instagram.com/myquro').catch(() => {
      Linking.openURL('https://www.instagram.com').catch(() => {});
    });
  };

  const handleHelpPress = () => {
    if (onNavigateToHelp) {
      onNavigateToHelp();
    } else {
      setShowHelpModal(true);
    }
  };

  return (
    <View style={[styles.root, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {/* ─── 1. HANG TIGHT HERO TYPOGRAPHY ─── */}
      <View style={styles.heroTextSection}>
        <View style={styles.hangTightRow}>
          <Text style={styles.hangWhiteText}>HANG </Text>
          <View style={styles.tightWrap}>
            <Text style={styles.tightGoldText}>TIGHT</Text>
            {/* Curved Gold Brush Underline */}
            <Svg width={100 * SCALE} height={8 * SCALE} viewBox="0 0 116 10" style={styles.underlineSvg}>
              <Path
                d="M2 6.5C36 1.8 78 2.2 114 7"
                stroke="#DEA430"
                strokeWidth={3.5 * SCALE}
                strokeLinecap="round"
              />
            </Svg>
          </View>
        </View>

        {/* Description Paragraph */}
        <Text style={styles.heroDescription}>
          We’re currently live in select areas and expanding quickly to more neighbourhoods and cities.
        </Text>

        {/* Stay Tuned with Lightning Bolt */}
        <View style={styles.stayTunedRow}>
          <Zap size={14 * SCALE} color="#DEA430" fill="#DEA430" style={{ marginRight: 6 }} />
          <Text style={styles.stayTunedText}>Stay tuned for updates!</Text>
        </View>
      </View>

      {/* ─── 2. CLOUDS & DELIVERY RIDER ARTWORK ─── */}
      <View style={styles.artworkContainer}>
        {/* Left Puffy Cloud */}
        <View style={styles.leftCloudWrap}>
          <Svg width={64 * SCALE} height={35 * SCALE} viewBox="0 0 76 42" fill="none">
            <Path
              d="M18 36C10 36 4 30 4 22C4 15 10 9 17 9C19 4 24 1 30 1C38 1 44 6 46 13C49 11 53 10 57 10C67 10 75 18 75 28C75 36 68 41 60 41H18Z"
              fill="#2A2A30"
              opacity={0.7}
            />
            <Path
              d="M14 38C8 38 3 33 3 26C3 20 8 15 14 15C16 10 20 7 26 7C33 7 38 11 40 17C43 15 46 14 50 14C58 14 65 21 65 29C65 36 59 40 52 40H14Z"
              fill="#1E1E24"
              opacity={0.85}
            />
          </Svg>
        </View>

        {/* Right Puffy Cloud */}
        <View style={styles.rightCloudWrap}>
          <Svg width={72 * SCALE} height={39 * SCALE} viewBox="0 0 84 46" fill="none">
            <Path
              d="M20 38C12 38 6 32 6 24C6 17 12 11 19 11C21 6 26 2 33 2C42 2 48 7 51 15C54 13 58 12 63 12C74 12 82 20 82 31C82 39 74 44 66 44H20Z"
              fill="#2A2A30"
              opacity={0.65}
            />
            <Path
              d="M16 40C10 40 5 35 5 28C5 22 10 17 16 17C18 12 23 9 29 9C37 9 42 13 44 19C47 17 51 16 55 16C64 16 72 23 72 32C72 39 65 43 57 43H16Z"
              fill="#1A1A20"
              opacity={0.8}
            />
          </Svg>
        </View>

        {/* Black-and-Gold Delivery Rider in Cityscape Image */}
        <Image
          source={unserviceableRiderImg}
          style={styles.riderImage}
          resizeMode="contain"
        />
      </View>

      {/* ─── 3. BOTTOM ACTION CARDS ─── */}
      <View style={styles.actionCardsSection}>
        {/* Card 1: Need help with your previous orders? */}
        <TouchableOpacity
          style={styles.actionCard}
          activeOpacity={0.82}
          onPress={handleHelpPress}
        >
          <View style={styles.cardLeftContent}>
            <View style={styles.cardIconWrap}>
              <Headphones size={18 * SCALE} color="#CCCCCC" strokeWidth={2.2} />
            </View>
            <Text style={styles.cardText}>Need help with your previous orders?</Text>
          </View>
          <ChevronRight size={16 * SCALE} color="#DEA430" strokeWidth={2.4} />
        </TouchableOpacity>

        {/* Card 2: About us */}
        <TouchableOpacity
          style={styles.actionCard}
          activeOpacity={0.82}
          onPress={() => setShowAboutModal(true)}
        >
          <View style={styles.cardLeftContent}>
            <View style={styles.cardIconWrap}>
              <Info size={18 * SCALE} color="#CCCCCC" strokeWidth={2.2} />
            </View>
            <Text style={styles.cardText}>About us</Text>
          </View>
          <ChevronRight size={16 * SCALE} color="#DEA430" strokeWidth={2.4} />
        </TouchableOpacity>

        {/* Card 3: Follow us on Instagram for updates */}
        <TouchableOpacity
          style={styles.actionCard}
          activeOpacity={0.82}
          onPress={handleOpenInstagram}
        >
          <View style={styles.cardLeftContent}>
            <View style={styles.cardIconWrap}>
              <Instagram size={18 * SCALE} color="#CCCCCC" strokeWidth={2.2} />
            </View>
            <Text style={styles.cardText}>Follow us on Instagram for updates</Text>
          </View>
          <ChevronRight size={16 * SCALE} color="#DEA430" strokeWidth={2.4} />
        </TouchableOpacity>
      </View>

      {/* ─── ABOUT US MODAL ─── */}
      <Modal
        visible={showAboutModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAboutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTitleRow}>
                <View style={styles.modalQBadge}>
                  <Text style={styles.modalQText}>Q</Text>
                </View>
                <Text style={styles.modalTitle}>About MyQuro</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowAboutModal(false)}
                style={styles.modalCloseBtn}
              >
                <X size={18 * SCALE} color="#AAAAAA" />
              </TouchableOpacity>
            </View>

            <View style={{ maxHeight: 300 * SCALE }}>
              <Text style={styles.modalBodyText}>
                <Text style={{ fontFamily: 'Urbanist-Bold', color: '#DEA430' }}>MyQuro</Text> is India's premium food delivery and dining platform bringing culinary excellence right to your doorstep.
              </Text>
              <Text style={styles.modalBodyText}>
                We partner with top-rated restaurants, cloud kitchens, and gourmet establishments with transparent 12% partner commissions and lightning-fast delivery.
              </Text>
              <Text style={styles.modalBodyText}>
                We are rapidly expanding across new cities and sectors. Stay tuned for our launch in your neighborhood!
              </Text>
            </View>

            <TouchableOpacity
              style={styles.modalDismissBtn}
              activeOpacity={0.85}
              onPress={() => setShowAboutModal(false)}
            >
              <Text style={styles.modalDismissBtnText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── HELP & SUPPORT MODAL ─── */}
      <Modal
        visible={showHelpModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowHelpModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTitleRow}>
                <Headphones size={20 * SCALE} color="#DEA430" />
                <Text style={styles.modalTitle}>Order Support</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowHelpModal(false)}
                style={styles.modalCloseBtn}
              >
                <X size={18 * SCALE} color="#AAAAAA" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalBodyText}>
              Need assistance with an existing order, refund, or past invoice? Our concierge support team is available 24/7.
            </Text>

            <TouchableOpacity
              style={styles.supportContactBtn}
              activeOpacity={0.85}
              onPress={() => {
                Linking.openURL('mailto:support@myquro.com?subject=Support%20Request').catch(() => {});
              }}
            >
              <MessageCircle size={16 * SCALE} color="#000000" strokeWidth={2.4} />
              <Text style={styles.supportContactBtnText}>Email Support (support@myquro.com)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalDismissBtn}
              activeOpacity={0.85}
              onPress={() => setShowHelpModal(false)}
            >
              <Text style={styles.modalDismissBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default UnserviceableLocationView;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#050507',
    paddingHorizontal: 20 * SCALE,
    justifyContent: 'space-between',
  },

  // ─── 1. HANG TIGHT HERO TYPOGRAPHY ─────────────────────────────
  heroTextSection: {
    marginTop: 8 * SCALE,
    marginBottom: 4 * SCALE,
  },
  hangTightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6 * SCALE,
  },
  hangWhiteText: {
    fontFamily: 'Urbanist-Black',
    fontStyle: 'italic',
    fontWeight: '900',
    fontSize: 32 * SCALE,
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  tightWrap: {
    position: 'relative',
  },
  tightGoldText: {
    fontFamily: 'Urbanist-Black',
    fontStyle: 'italic',
    fontWeight: '900',
    fontSize: 32 * SCALE,
    color: '#DEA430',
    letterSpacing: -0.5,
  },
  underlineSvg: {
    position: 'absolute',
    bottom: -5 * SCALE,
    left: 0,
  },
  heroDescription: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 13.5 * SCALE,
    color: '#BDBDC7',
    lineHeight: 19 * SCALE,
    marginBottom: 8 * SCALE,
  },
  stayTunedRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stayTunedText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#DEA430',
    letterSpacing: -0.1,
  },

  // ─── 2. CLOUDS & RIDER ARTWORK ─────────────────────────────────
  artworkContainer: {
    flex: 1,
    width: '100%',
    maxHeight: Math.min(270 * SCALE, SCREEN_HEIGHT * 0.36),
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginVertical: 4 * SCALE,
  },
  leftCloudWrap: {
    position: 'absolute',
    top: 6 * SCALE,
    left: -6 * SCALE,
    zIndex: 2,
  },
  rightCloudWrap: {
    position: 'absolute',
    top: 14 * SCALE,
    right: -8 * SCALE,
    zIndex: 2,
  },
  riderImage: {
    width: '100%',
    height: '100%',
    zIndex: 1,
  },

  // ─── 3. BOTTOM ACTION CARDS ────────────────────────────────────
  actionCardsSection: {
    width: '100%',
    gap: 8 * SCALE,
    marginBottom: 8 * SCALE,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: '#1D1D26',
    borderRadius: 16 * SCALE,
    paddingHorizontal: 16 * SCALE,
    paddingVertical: 12 * SCALE,
  },
  cardLeftContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8 * SCALE,
    gap: 12 * SCALE,
  },
  cardIconWrap: {
    width: 22 * SCALE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 13 * SCALE,
    color: '#EDEDF0',
    flex: 1,
    letterSpacing: -0.1,
  },

  // ─── MODALS ────────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20 * SCALE,
  },
  modalContent: {
    width: '100%',
    backgroundColor: '#0F0E13',
    borderWidth: 1,
    borderColor: '#262430',
    borderRadius: 24 * SCALE,
    padding: 20 * SCALE,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14 * SCALE,
  },
  modalHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10 * SCALE,
  },
  modalQBadge: {
    width: 28 * SCALE,
    height: 28 * SCALE,
    borderRadius: 8 * SCALE,
    backgroundColor: '#1E190E',
    borderWidth: 1,
    borderColor: '#DEA430',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalQText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16 * SCALE,
    color: '#DEA430',
  },
  modalTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 17 * SCALE,
    color: '#FFFFFF',
  },
  modalCloseBtn: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: '#1A1822',
  },
  modalBodyText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13 * SCALE,
    color: '#C4C4CE',
    lineHeight: 19 * SCALE,
    marginBottom: 10 * SCALE,
  },
  modalDismissBtn: {
    backgroundColor: '#181622',
    borderWidth: 1,
    borderColor: '#302C40',
    borderRadius: 14 * SCALE,
    paddingVertical: 12 * SCALE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6 * SCALE,
  },
  modalDismissBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14 * SCALE,
    color: '#DEA430',
  },
  supportContactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DEA430',
    borderRadius: 14 * SCALE,
    paddingVertical: 12 * SCALE,
    gap: 8 * SCALE,
    marginBottom: 10 * SCALE,
  },
  supportContactBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#000000',
  },
});
