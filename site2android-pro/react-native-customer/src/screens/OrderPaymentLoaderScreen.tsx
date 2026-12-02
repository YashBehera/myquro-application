/**
 * OrderPaymentLoaderScreen.tsx — MyQuro Customer App
 * 
 * 100% Dynamic & Pixel-Perfect 3-Phase Sequential Order Flow:
 * 1. Phase 1 (Figma Node 3046:48): "Hold On! We are verifying your payment status."
 * 2. Phase 2 (Figma Node 3046:78): "Placing order to [Restaurant Name]"
 * 3. Phase 3 (Figma Node 3046:88): "Order Placed! Thank you for your order"
 * 
 * Architectural Highlights:
 * - ROCK-SOLID LOADER POSITION: The circular loader stays in the EXACT SAME coordinate position throughout all 3 phases.
 * - ZERO FLICKERING & SEAMLESS CROSS-FADES: Layered Animated.View with parallel cross-fades (0 unmounts/remounts).
 * - UNINTERRUPTED 360° GOLD ARC: The gold gradient arc rotates continuously without hitching between phases.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  Dimensions,
  Platform,
  StatusBar,
  Animated,
  Easing,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  FileText,
  Clock,
  MapPin,
} from 'lucide-react-native';
import Svg, { Path, Circle, Defs, LinearGradient, Stop, G, Line } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BACKEND_URL } from '../config';
import { useViewModel } from '../state/MainViewModel';
import { SimCartItem } from './CheckoutScreen';
import {
  isValidCoordPair,
  checkCustomerServiceability,
  MAX_DELIVERY_RADIUS_KM,
} from '../utils/serviceability';

import {
  SCALE,
  scale,
  moderateScale,
  isTablet,
  isSmallDevice,
  SCREEN_WIDTH,
  MAX_CONTENT_WIDTH,
} from '../utils/responsive';

// Fixed loader dimensions across ALL phases
const SPINNER_SIZE = 206 * SCALE;
const STROKE_WIDTH = 7.5 * SCALE;
const RADIUS = (SPINNER_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface OrderPaymentLoaderScreenProps {
  visible: boolean;
  amount: number;
  orderId?: string;
  restaurantId?: string;
  restaurantName?: string;
  deliveryAddress?: string;
  paymentMethod?: string;
  deliveryType?: string;
  deliveryTip?: number;
  deliveryInstructions?: string[];
  cookingInstruction?: string;
  cutleryOptOut?: boolean;
  couponCode?: string | null;
  razorpayProof?: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  } | null;
  cartItems?: SimCartItem[];
  userName?: string;
  estimatedDeliveryTime?: string;
  onComplete: (orderId: string) => void;
  onCancel?: () => void;
}

export const OrderPaymentLoaderScreen: React.FC<OrderPaymentLoaderScreenProps> = ({
  visible,
  amount,
  orderId: initialOrderId,
  restaurantId,
  restaurantName = 'Restaurant',
  deliveryAddress,
  paymentMethod,
  deliveryType = 'standard',
  deliveryTip = 0,
  deliveryInstructions = [],
  cookingInstruction = '',
  cutleryOptOut = false,
  couponCode = null,
  razorpayProof = null,
  cartItems = [],
  userName,
  estimatedDeliveryTime,
  onComplete,
  onCancel,
}) => {
  const insets = useSafeAreaInsets();
  const { authState, currentLocation, savedAddresses, allRestaurants, refreshUserOrders } = useViewModel();
  const sessionToken = authState.type === 'Authenticated' ? authState.sessionToken : '';

  // Active Phase: 'verifying' | 'placing' | 'placed' | 'failed'
  const [currentPhase, setCurrentPhase] = useState<'verifying' | 'placing' | 'placed'>('verifying');
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [paymentStatus, setPaymentStatus] = useState<'processing' | 'success' | 'failed'>('processing');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdOrderId, setCreatedOrderId] = useState<string>(initialOrderId || '');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const idempotencyKeyRef = useRef<string>(`mq_idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`);

  const currentRestaurant = allRestaurants?.find(r => 
    r.id === restaurantId || 
    r.name.toLowerCase() === (restaurantName || '').toLowerCase()
  );

  const baseDeliveryMins = currentRestaurant?.deliveryTime || 30;
  const resolvedEstimatedTime = estimatedDeliveryTime || `${Math.max(20, baseDeliveryMins - 5)}-${baseDeliveryMins + 5} mins`;

  // Resolved Customer Name & Address
  const resolvedUserName = userName || (authState.type === 'Authenticated' ? (authState.username || (authState as any).user?.name) : '') || '';
  const resolvedAddress: string = deliveryAddress || currentLocation?.address || (savedAddresses.length > 0 ? savedAddresses[0].address : '') || 'Your Delivery Location';

  // Smooth Cross-fade Animated Opacity Values
  const rootFadeAnim = useRef(new Animated.Value(0)).current;
  const phase1Fade = useRef(new Animated.Value(1)).current;
  const phase2Fade = useRef(new Animated.Value(0)).current;
  const phase3Fade = useRef(new Animated.Value(0)).current;

  // Uninterrupted continuous spinning animation
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pinBounceAnim = useRef(new Animated.Value(0)).current;
  const pinGlowAnim = useRef(new Animated.Value(0.4)).current;
  const checkPopAnim = useRef(new Animated.Value(0.4)).current;
  const sparkleRotateAnim = useRef(new Animated.Value(0)).current;

  // Reference handles for all timers to safely clear on error
  const activeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearAllFlowTimers = () => {
    activeTimersRef.current.forEach(t => clearTimeout(t));
    activeTimersRef.current = [];
  };

  // Execute Order Placement and Silky-Smooth 3-Phase Transition
  const executeOrderFlow = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    clearAllFlowTimers();

    setPaymentStatus('processing');
    setErrorMessage(null);
    setCurrentPhase('verifying');
    setActiveStep(1);

    // Initial phase opacity reset
    phase1Fade.setValue(1);
    phase2Fade.setValue(0);
    phase3Fade.setValue(0);
    checkPopAnim.setValue(0.4);

    let confirmedOrderId = '';

    // Phase 1 - Step 2 after 850ms
    const step1Timer = setTimeout(() => {
      setActiveStep(2);
    }, 850);
    activeTimersRef.current.push(step1Timer);

    // Asynchronously dispatch order payload
    try {
      const resolvedRestId =
        restaurantId ||
        (cartItems && cartItems.length > 0
          ? ((cartItems[0] as any).restaurantId || (cartItems[0] as any).foodItem?.restaurantId)
          : '');

      if (!resolvedRestId) {
        throw new Error('Restaurant information missing from cart. Please re-add your items and try again.');
      }

      if (!isValidCoordPair(currentLocation?.latitude, currentLocation?.longitude)) {
        throw new Error('Please set your delivery location on the map before placing your order.');
      }

      const targetRest = allRestaurants?.find((r) => String(r.id) === String(resolvedRestId));
      if (targetRest) {
        const svc = checkCustomerServiceability(
          targetRest,
          currentLocation?.latitude,
          currentLocation?.longitude,
          MAX_DELIVERY_RADIUS_KM,
          currentLocation?.address || currentLocation?.label,
          currentLocation?.city
        );
        if (!svc.isServiceable) {
          throw new Error(
            svc.reason || `This restaurant does not deliver to your current location (max ${MAX_DELIVERY_RADIUS_KM} km).`
          );
        }
      }

      if (!paymentMethod || !String(paymentMethod).trim()) {
        throw new Error('Please select a payment method before completing checkout.');
      }

      const resolvedUserId = (authState as any)?.userId || (authState as any)?.user?.id || (authState as any)?.id || undefined;
      const resolvedPhone = (authState as any)?.email ? (authState as any).email.replace('@myquro.customer', '') : undefined;

      const payload = {
        userId: resolvedUserId,
        customerPhone: resolvedPhone,
        idempotencyKey: idempotencyKeyRef.current,
        restaurantId: resolvedRestId,
        notes: cookingInstruction || '',
        items: cartItems.map((i: any) => {
          const mId = i.foodItem?.id || i.id || 'item';
          const vId = i.variantId || i.foodItem?.variantId || mId;
          const itemName = i.foodItem?.name || i.name || 'Dish';
          const itemPrice = typeof i.foodItem?.price === 'number' ? i.foodItem.price : (typeof i.price === 'number' ? i.price : 0);
          return {
            menuItemId: mId,
            menuItemVariantId: vId,
            name: itemName,
            quantity: typeof i.quantity === 'number' ? i.quantity : 1,
            price: itemPrice,
            extras: (i.customization?.extras || []).map((e: any) => ({
              extraId: e.id || e.extraId,
              name: e.name,
              price: e.price,
              quantity: 1,
            })),
            itemNotes: (i.customization?.extras && i.customization.extras.length > 0)
              ? `Add-ons: ${i.customization.extras.map((e: any) => e.name).join(', ')}`
              : undefined,
          };
        }),
        totalAmount: amount,
        paymentMethod,
        deliveryType: deliveryType || 'standard',
        deliveryTip: deliveryTip || 0,
        deliveryInstructions: deliveryInstructions || [],
        cookingInstruction: cookingInstruction || '',
        cutleryOptOut: cutleryOptOut || false,
        couponCode: couponCode || undefined,
        ...(razorpayProof
          ? {
              razorpay_order_id: razorpayProof.razorpay_order_id,
              razorpay_payment_id: razorpayProof.razorpay_payment_id,
              razorpay_signature: razorpayProof.razorpay_signature,
            }
          : {}),
        deliveryAddress: resolvedAddress,
        latitude: currentLocation?.latitude || null,
        longitude: currentLocation?.longitude || null,
      };

      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 10000); // 10s timeout

      const res = await fetch(`${BACKEND_URL}/api/orders/make-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken ? { 'Authorization': `Bearer ${sessionToken}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(tid);

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || `Server returned error (${res.status}). Order could not be created.`);
      }

      const data = await res.json();
      confirmedOrderId = data.orderId || data.order?.id || data.id || '';

      if (!confirmedOrderId) {
        throw new Error('Server did not return a valid order confirmation ID.');
      }

      setCreatedOrderId(confirmedOrderId);

      // Clean up any legacy local order caches — database is the single source of truth
      try {
        await AsyncStorage.multiRemove(['@placed_orders_history', '@order_history']);
      } catch (saveErr) {}

      // Refresh live orders from database so past orders and reorder tab update immediately
      if (refreshUserOrders) {
        refreshUserOrders().catch(() => {});
      }

      // Phase 1 - Step 3 after 1900ms
      const step2Timer = setTimeout(() => {
        setActiveStep(3);
      }, 1900);
      activeTimersRef.current.push(step2Timer);

      // ─── TRANSITION: Phase 1 ➔ Phase 2 (at 2800ms) ─────────────
      const phase2Timer = setTimeout(() => {
        setCurrentPhase('placing');
        Animated.parallel([
          Animated.timing(phase1Fade, {
            toValue: 0,
            duration: 350,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(phase2Fade, {
            toValue: 1,
            duration: 350,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]).start();
      }, 2800);
      activeTimersRef.current.push(phase2Timer);

      // ─── TRANSITION: Phase 2 ➔ Phase 3 (at 5300ms) ─────────────
      const phase3Timer = setTimeout(() => {
        setCurrentPhase('placed');
        Animated.parallel([
          Animated.timing(phase2Fade, {
            toValue: 0,
            duration: 350,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(phase3Fade, {
            toValue: 1,
            duration: 350,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.spring(checkPopAnim, {
            toValue: 1,
            friction: 5,
            tension: 75,
            useNativeDriver: true,
          }),
        ]).start();
      }, 5300);
      activeTimersRef.current.push(phase3Timer);

      // ─── FINAL TRANSITION ➔ Tracking Screen (at 8700ms) ────────
      const completionTimer = setTimeout(() => {
        setPaymentStatus('success');
        setIsSubmitting(false);
        onComplete(confirmedOrderId);
      }, 8700);
      activeTimersRef.current.push(completionTimer);

    } catch (apiErr: any) {
      clearAllFlowTimers();
      setIsSubmitting(false);
      setPaymentStatus('failed');
      const msg = apiErr?.name === 'AbortError'
        ? 'Order request timed out. Please check your internet and retry.'
        : (apiErr?.message || 'Unable to connect to the restaurant. Please try again.');
      setErrorMessage(msg);
    }
  };

  useEffect(() => {
    let spinLoop: Animated.CompositeAnimation | null = null;
    let pulseLoop: Animated.CompositeAnimation | null = null;
    let sparkleLoop: Animated.CompositeAnimation | null = null;

    if (visible) {
      idempotencyKeyRef.current = `mq_idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      // 1. Root Fade In
      rootFadeAnim.setValue(0);
      Animated.timing(rootFadeAnim, {
        toValue: 1,
        duration: 250,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start();

      // 2. Continuous 360 Arc Spin Loop
      spinAnim.setValue(0);
      spinLoop = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 2200,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      spinLoop.start();

      // 3. Continuous Pulse Loop
      pulseAnim.setValue(1);
      pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.06,
            duration: 850,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 850,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      pulseLoop.start();

      // 4. Sparkle Rotate Loop
      sparkleRotateAnim.setValue(0);
      sparkleLoop = Animated.loop(
        Animated.timing(sparkleRotateAnim, {
          toValue: 1,
          duration: 3500,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      sparkleLoop.start();

      executeOrderFlow();
    } else {
      clearAllFlowTimers();
      setIsSubmitting(false);
      setCurrentPhase('verifying');
      setActiveStep(1);
      setPaymentStatus('processing');
      setErrorMessage(null);
      rootFadeAnim.setValue(0);
    }
    return () => {
      clearAllFlowTimers();
      spinLoop?.stop();
      pulseLoop?.stop();
      sparkleLoop?.stop();
    };
  }, [visible]);

  const spinRotation = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const sparkleRotation = sparkleRotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  if (!visible) return null;

  // Formatted order ID and short address
  const displayOrderId = `#MQ${(createdOrderId || '123456789').replace(/[^0-9]/g, '').slice(-9) || '123456789'}`;
  const shortAddress = resolvedAddress.length > 28 ? `${resolvedAddress.slice(0, 26)}...` : resolvedAddress;

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (paymentStatus === 'failed' && onCancel) {
          onCancel();
        }
      }}
    >
      <StatusBar barStyle="light-content" backgroundColor="#030305" translucent={false} />

      <View style={{ flex: 1, backgroundColor: '#030305' }}>
        {paymentStatus === 'failed' ? (
          <View style={[styles.failedPageRoot, { paddingTop: insets.top + 28 * SCALE, paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
            <View style={styles.failedCenterContent}>
              {/* Hero Crimson Warning Halo */}
              <View style={styles.failedHaloOuter}>
                <View style={styles.failedHaloInner}>
                  <AlertTriangle size={46 * SCALE} color="#FF5252" strokeWidth={2.2} />
                </View>
              </View>

              {/* Title Hierarchy */}
              <View style={styles.failedTitleRow}>
                <Text style={styles.failedTitleWhite}>Order </Text>
                <Text style={styles.failedTitleCrimson}>Failed</Text>
              </View>

              <View style={styles.sparkleDividerRow}>
                <View style={styles.failedDividerLine} />
                <Svg width={14 * SCALE} height={14 * SCALE} viewBox="0 0 24 24" fill="none">
                  <Path d="M12 0L14.5 9.5L24 12L14.5 14.5L12 24L9.5 14.5L0 12L9.5 9.5L12 0Z" fill="#FF6B6B" />
                </Svg>
                <View style={styles.failedDividerLine} />
              </View>

              {/* Failure Reason Card */}
              <View style={styles.errorReasonCard}>
                <Text style={styles.errorReasonLabel}>WHY IT COULDN'T BE PLACED</Text>
                <Text style={styles.errorSubText}>
                  {errorMessage || 'Unable to confirm your order with the restaurant.'}
                </Text>
              </View>

              {/* Safe Cart & Address Notice */}
              <View style={styles.errorCartSafePill}>
                <Text style={styles.errorCartSafeNotice}>
                  ✓ Your cart items and address have been safely preserved.
                </Text>
              </View>
            </View>

            {/* Full-Width Bottom Actions */}
            <View style={styles.failedBottomActions}>
              <View style={styles.errorButtonsRow}>
                {onCancel && (
                  <TouchableOpacity
                    style={styles.cancelBackBtn}
                    activeOpacity={0.85}
                    onPress={onCancel}
                    accessibilityRole="button"
                    accessibilityLabel="Return to checkout cart"
                  >
                    <Text style={styles.cancelBackBtnText}>Back to Cart</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.retryBtn}
                  activeOpacity={0.85}
                  onPress={executeOrderFlow}
                  accessibilityRole="button"
                  accessibilityLabel="Retry placing order"
                >
                  <RotateCcw size={17 * SCALE} color="#000000" />
                  <Text style={styles.retryBtnText}>Retry</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : (
        <Animated.View style={[styles.root, { opacity: rootFadeAnim }]}>
        {/* Fixed Top Layout Spacer */}
        <View style={{ height: insets.top + 32 * SCALE }} />

        {/* ════════════════════════════════════════════════════════════════════════
            [1] FIXED-POSITION CIRCULAR LOADER CONTAINER (EXACT SAME FOR ALL 3)
            ════════════════════════════════════════════════════════════════════════ */}
        <View style={styles.fixedSpinnerSection}>
          <View style={[styles.spinnerWrapper, { width: SPINNER_SIZE, height: SPINNER_SIZE }]}>
            {/* Background Circular Track (Persistent) */}
            <Svg width={SPINNER_SIZE} height={SPINNER_SIZE} style={StyleSheet.absoluteFill}>
              <Circle
                cx={SPINNER_SIZE / 2}
                cy={SPINNER_SIZE / 2}
                r={RADIUS}
                stroke="#1B1B20"
                strokeWidth={STROKE_WIDTH}
                fill="none"
              />
            </Svg>

            {/* Continuous Rotating Glowing Gold Arc (Persistent & Uninterrupted) */}
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ rotate: spinRotation }] },
              ]}
            >
              <Svg width={SPINNER_SIZE} height={SPINNER_SIZE}>
                <Defs>
                  <LinearGradient id="unifiedGoldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor="#FBD766" stopOpacity="1" />
                    <Stop offset="55%" stopColor="#DEA430" stopOpacity="0.95" />
                    <Stop offset="100%" stopColor="#C4A541" stopOpacity="0.1" />
                  </LinearGradient>
                </Defs>
                <Circle
                  cx={SPINNER_SIZE / 2}
                  cy={SPINNER_SIZE / 2}
                  r={RADIUS}
                  stroke="url(#unifiedGoldGradient)"
                  strokeWidth={STROKE_WIDTH}
                  strokeDasharray={`${CIRCUMFERENCE * 0.44} ${CIRCUMFERENCE * 0.56}`}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
            </Animated.View>

            {/* ── PHASE 1 CENTER: Gold Shield with Padlock (Figma 3046:48) ──── */}
            <Animated.View
              pointerEvents={currentPhase === 'verifying' ? 'auto' : 'none'}
              style={[
                StyleSheet.absoluteFill,
                styles.centerBadgeAlign,
                {
                  opacity: phase1Fade,
                  transform: [{ scale: pulseAnim }],
                },
              ]}
            >
              <Svg width={52 * SCALE} height={60 * SCALE} viewBox="0 0 52 60" fill="none">
                <Path
                  d="M26 2L4 10.5V26.5C4 41.5 13.5 53.5 26 57.5C38.5 53.5 48 41.5 48 26.5V10.5L26 2Z"
                  stroke="#DEA430"
                  strokeWidth={2.4 * SCALE}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="#0E0C06"
                />
                <G transform="translate(18, 20) scale(0.68)">
                  <Path
                    d="M17 11H7C5.89543 11 5 11.8954 5 13V20C5 21.1046 5.89543 22 7 22H17C18.1046 22 19 21.1046 19 20V13C19 11.8954 18.1046 11 17 11Z"
                    stroke="#DEA430"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="#1A1508"
                  />
                  <Path
                    d="M8 11V7C8 4.79086 9.79086 3 12 3C14.2091 3 16 4.79086 16 7V11"
                    stroke="#DEA430"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <Circle cx="12" cy="16.5" r="1.5" fill="#DEA430" />
                </G>
              </Svg>
            </Animated.View>

            {/* ── PHASE 2 CENTER: Map Radar & Home Pin (Figma 3046:78) ──────── */}
            <Animated.View
              pointerEvents={currentPhase === 'placing' ? 'auto' : 'none'}
              style={[
                StyleSheet.absoluteFill,
                styles.centerBadgeAlign,
                { opacity: phase2Fade },
              ]}
            >
              {/* Dark Map Radar Disc */}
              <View style={[styles.mapRadarDisc, { width: SPINNER_SIZE - 22, height: SPINNER_SIZE - 22, borderRadius: (SPINNER_SIZE - 22) / 2 }]}>
                <Svg width={SPINNER_SIZE - 22} height={SPINNER_SIZE - 22} viewBox="0 0 190 190">
                  <Line x1="20" y1="50" x2="170" y2="140" stroke="#181820" strokeWidth="3" />
                  <Line x1="140" y1="20" x2="50" y2="170" stroke="#181820" strokeWidth="3" />
                  <Line x1="40" y1="120" x2="160" y2="40" stroke="#181820" strokeWidth="2" />
                  <Line x1="95" y1="10" x2="95" y2="180" stroke="#16161D" strokeWidth="2.5" />
                  <Line x1="10" y1="95" x2="180" y2="95" stroke="#16161D" strokeWidth="2.5" />
                  <Circle cx="95" cy="95" r="45" stroke="#14141A" strokeWidth="2" fill="none" />
                  <Circle cx="95" cy="95" r="70" stroke="#121218" strokeWidth="1.5" fill="none" />
                </Svg>
              </View>

              {/* Glowing Gold Home Map Pin */}
              <Animated.View
                style={[
                  styles.pinCenterBadge,
                  {
                    transform: [
                      { translateY: pinBounceAnim },
                      { scale: pulseAnim },
                    ],
                  },
                ]}
              >
                <Svg width={46 * SCALE} height={58 * SCALE} viewBox="0 0 46 58" fill="none">
                  <Path
                    d="M23 2C12.5066 2 4 10.5066 4 21C4 32.5 21 48.5 23 50C25 48.5 42 32.5 42 21C42 10.5066 33.4934 2 23 2Z"
                    stroke="#DEA430"
                    strokeWidth={2.4 * SCALE}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="#110E06"
                  />
                  <G transform="translate(13.5, 11) scale(0.8)">
                    <Path
                      d="M3 10.5L12 3L21 10.5V20C21 20.5523 20.5523 21 20 21H4C3.44772 21 3 20.5523 3 20V10.5Z"
                      stroke="#DEA430"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="#1A1508"
                    />
                    <Path
                      d="M9 21V12H15V21"
                      stroke="#DEA430"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </G>
                </Svg>

                <Animated.View
                  style={[
                    styles.pinGlowPoint,
                    { opacity: pinGlowAnim },
                  ]}
                />
              </Animated.View>
            </Animated.View>

            {/* ── PHASE 3 CENTER: Emerald Checkmark & Sparkles (Figma 3046:88) ─ */}
            <Animated.View
              pointerEvents={currentPhase === 'placed' ? 'auto' : 'none'}
              style={[
                StyleSheet.absoluteFill,
                styles.centerBadgeAlign,
                { opacity: phase3Fade },
              ]}
            >
              {/* Floating Star Sparkles */}
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  { transform: [{ rotate: sparkleRotation }] },
                ]}
              >
                <Svg width={SPINNER_SIZE} height={SPINNER_SIZE} style={StyleSheet.absoluteFill}>
                  <Path d="M22 30L24 38L32 40L24 42L22 50L20 42L12 40L20 38Z" fill="#FBD766" opacity="0.9" />
                  <Path d="M180 45L181.5 50L186.5 51.5L181.5 53L180 58L178.5 53L173.5 51.5L178.5 50Z" fill="#DEA430" opacity="0.8" />
                  <Path d="M170 155L172 162L179 164L172 166L170 173L168 166L161 164L168 162Z" fill="#FFD700" opacity="0.95" />
                  <Circle cx="35" cy="145" r="3" fill="#DEA430" opacity="0.75" />
                  <Circle cx="190" cy="115" r="2.5" fill="#FBD766" opacity="0.8" />
                </Svg>
              </Animated.View>

              {/* Emerald Green Circle & Crisp White Checkmark */}
              <Animated.View
                style={[
                  styles.emeraldCheckCircle,
                  {
                    width: SPINNER_SIZE - 32 * SCALE,
                    height: SPINNER_SIZE - 32 * SCALE,
                    borderRadius: (SPINNER_SIZE - 32 * SCALE) / 2,
                    transform: [{ scale: checkPopAnim }],
                  },
                ]}
              >
                <Svg width={76 * SCALE} height={76 * SCALE} viewBox="0 0 80 80" fill="none">
                  <Path
                    d="M20 41L34 55L62 25"
                    stroke="#FFFFFF"
                    strokeWidth={7.5 * SCALE}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </Animated.View>
            </Animated.View>
          </View>
        </View>

        {/* ════════════════════════════════════════════════════════════════════════
            [2] FIXED MIDDLE TEXT SECTION (SMOOTH CROSS-FADE, ZERO JITTER)
            ════════════════════════════════════════════════════════════════════════ */}
        <View style={styles.fixedMiddleTextSection}>
          {/* Phase 1 Text (Figma 3046:48) */}
          <Animated.View
            pointerEvents={currentPhase === 'verifying' ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              styles.textSectionAlign,
              { opacity: phase1Fade },
            ]}
          >
            <Text style={styles.mainTitle}>Hold On!</Text>
            <Text style={styles.subTitle}>We are verifying your payment status.</Text>

            <View style={styles.sparkleDividerRow}>
              <View style={styles.sparkleLine} />
              <Svg width={14 * SCALE} height={14 * SCALE} viewBox="0 0 24 24" fill="none">
                <Path d="M12 0L14.5 9.5L24 12L14.5 14.5L12 24L9.5 14.5L0 12L9.5 9.5L12 0Z" fill="#DEA430" />
              </Svg>
              <View style={styles.sparkleLine} />
            </View>

            <View style={styles.noteCard}>
              <View style={styles.noteIconWrap}>
                <View style={styles.infoCircleGold}>
                  <Text style={styles.infoLetterI}>i</Text>
                </View>
              </View>

              <View style={styles.noteTextCol}>
                <Text style={styles.noteTextLine}>
                  <Text style={styles.noteBoldGold}>Note: </Text>
                  <Text style={styles.noteBodyText}>Do not hit back button or close</Text>
                </Text>
                <Text style={styles.noteBodyText}>this screen until the transaction is complete.</Text>
              </View>
            </View>
          </Animated.View>

          {/* Phase 2 Text (Figma 3046:78) */}
          <Animated.View
            pointerEvents={currentPhase === 'placing' ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              styles.textSectionAlign,
              { opacity: phase2Fade },
            ]}
          >
            <Text style={styles.placingTitle}>Placing order to</Text>
            <Text style={styles.restaurantTitle} numberOfLines={2}>{restaurantName}</Text>

            <View style={styles.subTextContainer}>
              <Text style={styles.subTextLine}>Please wait while we confirm</Text>
              <Text style={styles.subTextLine}>your order details.</Text>
            </View>
          </Animated.View>

          {/* Phase 3 Text (Figma 3046:88) */}
          <Animated.View
            pointerEvents={currentPhase === 'placed' ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              styles.textSectionAlign,
              { opacity: phase3Fade },
            ]}
          >
            <View style={styles.orderPlacedTitleRow}>
              <Text style={styles.orderWhiteText}>Order </Text>
              <Text style={styles.placedGoldText}>Placed!</Text>
            </View>

            <View style={styles.sparkleDividerRow}>
              <View style={styles.sparkleLine} />
              <Svg width={14 * SCALE} height={14 * SCALE} viewBox="0 0 24 24" fill="none">
                <Path d="M12 0L14.5 9.5L24 12L14.5 14.5L12 24L9.5 14.5L0 12L9.5 9.5L12 0Z" fill="#DEA430" />
              </Svg>
              <View style={styles.sparkleLine} />
            </View>

            <Text style={styles.thankYouText}>Thank you for your order{resolvedUserName ? ',' : '!'}</Text>
            {resolvedUserName ? <Text style={styles.customerNameText}>{resolvedUserName}</Text> : null}

            <View style={styles.confirmationMsgContainer}>
              <Text style={styles.confirmationMsgLine}>Your order is being confirmed with the restaurant.</Text>
              <Text style={styles.confirmationMsgLine}>We will notify you as soon as it's confirmed.</Text>
            </View>
          </Animated.View>
        </View>

        {/* ════════════════════════════════════════════════════════════════════════
            [3] FIXED BOTTOM ACTION / SUMMARY SECTION
            ════════════════════════════════════════════════════════════════════════ */}
        <View style={[styles.fixedBottomSection, { paddingBottom: Math.max(insets.bottom + 12, 22) }]}>
          {/* Phase 1 Bottom 3-Step Verification Bar */}
          <Animated.View
            pointerEvents={currentPhase === 'verifying' ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              styles.bottomBarAlign,
              { opacity: phase1Fade },
            ]}
          >
            <View style={styles.bottomStepsContainer}>
              <View style={styles.stepColumn}>
                <ShieldCheck size={24 * SCALE} color={activeStep >= 1 ? '#DEA430' : '#4A4A50'} strokeWidth={2.2} />
                <Text style={[styles.stepText, activeStep >= 1 && styles.stepTextActive]} numberOfLines={1}>Secure Payment</Text>
              </View>

              <View style={styles.stepVerticalDivider} />

              <View style={styles.stepColumn}>
                <Lock size={22 * SCALE} color={activeStep >= 2 ? '#DEA430' : '#4A4A50'} strokeWidth={2.2} />
                <Text style={[styles.stepText, activeStep >= 2 && styles.stepTextActive]} numberOfLines={1}>Verifying Payment</Text>
              </View>

              <View style={styles.stepVerticalDivider} />

              <View style={styles.stepColumn}>
                <CheckCircle2 size={22 * SCALE} color={activeStep >= 3 ? '#DEA430' : '#4A4A50'} strokeWidth={2.2} />
                <Text style={[styles.stepText, activeStep >= 3 && styles.stepTextActive]} numberOfLines={1}>Almost There</Text>
              </View>
            </View>
          </Animated.View>

          {/* Phase 3 Bottom 3-Column Order Summary Card */}
          <Animated.View
            pointerEvents={currentPhase === 'placed' ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              styles.bottomBarAlign,
              { opacity: phase3Fade },
            ]}
          >
            <View style={styles.orderSummaryCard}>
              <View style={styles.summaryCol}>
                <FileText size={20 * SCALE} color="#DEA430" strokeWidth={2.2} />
                <Text style={styles.summaryLabel}>Order ID</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{displayOrderId}</Text>
              </View>

              <View style={styles.summaryDivider} />

              <View style={styles.summaryCol}>
                <Clock size={20 * SCALE} color="#DEA430" strokeWidth={2.2} />
                <Text style={styles.summaryLabel}>Estimated Time</Text>
                <Text style={styles.summaryValue}>{resolvedEstimatedTime}</Text>
              </View>

              <View style={styles.summaryDivider} />

              <View style={styles.summaryCol}>
                <MapPin size={20 * SCALE} color="#DEA430" strokeWidth={2.2} />
                <Text style={styles.summaryLabel}>Delivering to</Text>
                <Text style={styles.summaryValue} numberOfLines={2}>{shortAddress}</Text>
              </View>
            </View>
          </Animated.View>
        </View>
      </Animated.View>
        )}
      </View>
    </Modal>
  );
};

export default OrderPaymentLoaderScreen;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#030305',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20 * SCALE,
  },

  // ── 1. Fixed Position Spinner Section ──────────────────────────
  fixedSpinnerSection: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    height: SPINNER_SIZE + 8 * SCALE,
  },
  spinnerWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  centerBadgeAlign: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapRadarDisc: {
    position: 'absolute',
    backgroundColor: '#0D0D11',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  pinCenterBadge: {
    width: 60 * SCALE,
    height: 70 * SCALE,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  pinGlowPoint: {
    position: 'absolute',
    bottom: 2,
    width: 7 * SCALE,
    height: 7 * SCALE,
    borderRadius: 3.5 * SCALE,
    backgroundColor: '#FFD700',
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 5,
  },
  emeraldCheckCircle: {
    backgroundColor: '#0E9F6E',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0E9F6E',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 14,
    elevation: 10,
    borderWidth: 2,
    borderColor: '#34D399',
  },

  // ── 2. Fixed Middle Text Section ───────────────────────────────
  fixedMiddleTextSection: {
    flex: 1,
    width: '100%',
    position: 'relative',
    marginTop: 18 * SCALE,
    minHeight: 220 * SCALE,
  },
  textSectionAlign: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    width: '100%',
  },

  // Phase 1 Styles
  mainTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 34 * SCALE,
    color: '#E6E6E6',
    textAlign: 'center',
    letterSpacing: -0.5,
    marginBottom: 6 * SCALE,
  },
  subTitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 15 * SCALE,
    color: '#909090',
    textAlign: 'center',
    marginBottom: 16 * SCALE,
  },
  sparkleDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12 * SCALE,
    marginBottom: 18 * SCALE,
  },
  sparkleLine: {
    width: 42 * SCALE,
    height: 1.5,
    backgroundColor: '#C4A541',
    opacity: 0.85,
    borderRadius: 1,
  },
  noteCard: {
    width: '100%',
    backgroundColor: '#0A0A0B',
    borderWidth: 1,
    borderColor: '#202020',
    borderRadius: 22 * SCALE,
    paddingVertical: 16 * SCALE,
    paddingHorizontal: 16 * SCALE,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12 * SCALE,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 4,
  },
  noteIconWrap: {
    paddingTop: 2,
  },
  infoCircleGold: {
    width: 22 * SCALE,
    height: 22 * SCALE,
    borderRadius: 11 * SCALE,
    borderWidth: 1.8,
    borderColor: '#C4A541',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoLetterI: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13 * SCALE,
    color: '#C4A541',
    marginTop: -1,
  },
  noteTextCol: {
    flex: 1,
    gap: 3,
  },
  noteTextLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  noteBoldGold: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#C4A541',
  },
  noteBodyText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13.5 * SCALE,
    color: '#858586',
    lineHeight: 19 * SCALE,
  },

  // Phase 2 Styles
  placingTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 32 * SCALE,
    color: '#E4E4E4',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 6 * SCALE,
  },
  restaurantTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 23 * SCALE,
    color: '#DEA430',
    textAlign: 'center',
    letterSpacing: -0.2,
    marginBottom: 20 * SCALE,
    paddingHorizontal: 12 * SCALE,
  },
  subTextContainer: {
    alignItems: 'center',
  },
  subTextLine: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 16 * SCALE,
    color: '#8E8E8E',
    textAlign: 'center',
    lineHeight: 22 * SCALE,
  },

  // Phase 3 Styles
  orderPlacedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10 * SCALE,
  },
  orderWhiteText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 34 * SCALE,
    color: '#DADADA',
    letterSpacing: -0.5,
  },
  placedGoldText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 34 * SCALE,
    color: '#D4A42A',
    letterSpacing: -0.5,
  },
  thankYouText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15 * SCALE,
    color: '#B0B0B0',
    textAlign: 'center',
    marginBottom: 2,
  },
  customerNameText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16 * SCALE,
    color: '#E6E6E6',
    textAlign: 'center',
    marginBottom: 10 * SCALE,
  },
  confirmationMsgContainer: {
    alignItems: 'center',
    paddingHorizontal: 16 * SCALE,
  },
  confirmationMsgLine: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 13.5 * SCALE,
    color: '#7E7E7E',
    textAlign: 'center',
    lineHeight: 19 * SCALE,
  },

  // ── 3. Fixed Bottom Section ────────────────────────────────────
  fixedBottomSection: {
    width: '100%',
    position: 'relative',
    height: 100 * SCALE,
    justifyContent: 'center',
  },
  bottomBarAlign: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomStepsContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#121215',
    paddingTop: 14 * SCALE,
  },
  stepColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6 * SCALE,
  },
  stepText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12 * SCALE,
    color: '#55555B',
    textAlign: 'center',
  },
  stepTextActive: {
    fontFamily: 'Urbanist-Medium',
    color: '#AEAEAE',
  },
  stepVerticalDivider: {
    width: 1,
    height: 34 * SCALE,
    backgroundColor: '#1E1E22',
  },
  orderSummaryCard: {
    width: '100%',
    backgroundColor: '#0B0B0B',
    borderWidth: 1,
    borderColor: '#202020',
    borderRadius: 24 * SCALE,
    paddingVertical: 16 * SCALE,
    paddingHorizontal: 10 * SCALE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 4,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4 * SCALE,
    paddingHorizontal: 4 * SCALE,
  },
  summaryLabel: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11 * SCALE,
    color: '#717171',
    textAlign: 'center',
  },
  summaryValue: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#A9A9A9',
    textAlign: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 44 * SCALE,
    backgroundColor: '#202020',
  },

  // ── 4. Error Card Overlay ──────────────────────────────────────
  failedPageRoot: {
    flex: 1,
    backgroundColor: '#030305',
    paddingHorizontal: 22 * SCALE,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  failedCenterContent: {
    flex: 1,
    width: '100%',
    maxWidth: isTablet ? 480 : undefined,
    justifyContent: 'center',
    alignItems: 'center',
  },
  failedHaloOuter: {
    width: 136 * SCALE,
    height: 136 * SCALE,
    borderRadius: 68 * SCALE,
    backgroundColor: 'rgba(255, 77, 79, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 82, 82, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24 * SCALE,
  },
  failedHaloInner: {
    width: 96 * SCALE,
    height: 96 * SCALE,
    borderRadius: 48 * SCALE,
    backgroundColor: '#1B0B0D',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 82, 82, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  failedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14 * SCALE,
  },
  failedTitleWhite: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 28 * SCALE,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  failedTitleCrimson: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 28 * SCALE,
    color: '#FF5A5F',
    letterSpacing: -0.3,
  },
  failedDividerLine: {
    width: 44 * SCALE,
    height: 1.2,
    backgroundColor: 'rgba(255, 107, 107, 0.45)',
  },
  errorReasonCard: {
    width: '100%',
    backgroundColor: '#120A0B',
    borderWidth: 1.2,
    borderColor: '#4B1C20',
    borderRadius: 18 * SCALE,
    paddingVertical: 16 * SCALE,
    paddingHorizontal: 18 * SCALE,
    alignItems: 'center',
    gap: 6 * SCALE,
    marginTop: 6 * SCALE,
  },
  errorReasonLabel: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10.5 * SCALE,
    color: '#FF7875',
    letterSpacing: 1,
  },
  errorSubText: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 14.5 * SCALE,
    color: '#F0F0F5',
    textAlign: 'center',
    lineHeight: 21 * SCALE,
  },
  errorCartSafePill: {
    marginTop: 16 * SCALE,
    backgroundColor: 'rgba(74, 222, 128, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.24)',
    borderRadius: 14 * SCALE,
    paddingHorizontal: 14 * SCALE,
    paddingVertical: 10 * SCALE,
    width: '100%',
  },
  errorCartSafeNotice: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 12.5 * SCALE,
    color: '#4ADE80',
    textAlign: 'center',
  },
  failedBottomActions: {
    width: '100%',
    maxWidth: isTablet ? 480 : undefined,
    paddingTop: 12 * SCALE,
  },
  errorButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12 * SCALE,
    width: '100%',
  },
  cancelBackBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#16161B',
    borderWidth: 1.2,
    borderColor: '#34343D',
    borderRadius: 14 * SCALE,
    paddingVertical: 14 * SCALE,
  },
  cancelBackBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14.5 * SCALE,
    color: '#F3F4F6',
  },
  retryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DEA430',
    borderRadius: 14 * SCALE,
    paddingVertical: 14 * SCALE,
    gap: 7 * SCALE,
  },
  retryBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14.5 * SCALE,
    color: '#000000',
  },
});

