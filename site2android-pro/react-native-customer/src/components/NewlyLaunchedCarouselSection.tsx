import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { Clock, Flame, Minus, Plus, Sparkles } from 'lucide-react-native';
import { Restaurant } from '../types';
import { SCALE, SCREEN_WIDTH } from '../utils/responsive';

// Card sizing matching the Bistro NEWLY LAUNCHED proportions (peeking left + right cards)
const ITEM_WIDTH = Math.round(SCREEN_WIDTH * 0.62);
const CARD_W = Math.round(ITEM_WIDTH - 14 * SCALE);
const CARD_H = Math.round(CARD_W * (270 / 220));
const SIDE_SPACER = Math.round((SCREEN_WIDTH - ITEM_WIDTH) / 2);

const CLOSED_OFFSET_PX = CARD_H * (76 / 270);
const HIGH_LIFT_OFFSET_PX = -CARD_H * (6 / 270);

// Tracks dishes whose cloche lid has been opened during this app session.
// Resets automatically only when the app process restarts.
const revealedDishIdsInSession = new Set<string>();

const TITLE_LETTERS = [
  { char: 'N', isGold: false, w: 22 },
  { char: 'E', isGold: false, w: 18 },
  { char: 'W', isGold: false, w: 26 },
  { char: 'L', isGold: false, w: 17 },
  { char: 'Y', isGold: false, w: 20 },
  { char: ' ', isGold: false, w: 8 },
  { char: 'L', isGold: true, w: 17 },
  { char: 'A', isGold: true, w: 22 },
  { char: 'U', isGold: true, w: 21 },
  { char: 'N', isGold: true, w: 22 },
  { char: 'C', isGold: true, w: 20 },
  { char: 'H', isGold: true, w: 22 },
  { char: 'E', isGold: true, w: 18 },
  { char: 'D', isGold: true, w: 21 },
];

export interface NewlyLaunchedDishItem {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
  description: string;
  servesLabel: string;
  restaurantId: string;
  restaurantName: string;
  deliveryTime: number;
  variantId?: string | null;
}

interface NewlyLaunchedCarouselSectionProps {
  foodItems: any[];
  restaurants: Restaurant[];
  isVegMode: boolean;
  cartItems: any[];
  isSectionInView?: boolean;
  onAddToCart: (item: any) => void;
  onUpdateCartQuantity: (itemId: string, quantity: number) => void;
  onSelectRestaurant: (restaurantId: string) => void;
}

/**
 * Staggered letter-by-letter pop + flying sparkle streak header
 * matching the Bistro NEWLY LAUNCHED title animation sequence.
 */
const AnimatedNewlyLaunchedTitle: React.FC<{ isSectionInView: boolean }> = ({
  isSectionInView,
}) => {
  const letterAnims = useRef(TITLE_LETTERS.map(() => new Animated.Value(0))).current;
  const streakAnim = useRef(new Animated.Value(0)).current;
  const cornerSparkleAnim = useRef(new Animated.Value(0)).current;

  const runHeaderSequence = useCallback(() => {
    letterAnims.forEach((a) => a.setValue(0));
    streakAnim.setValue(0);
    cornerSparkleAnim.setValue(0);

    const letterStaggers = TITLE_LETTERS.map((item, idx) =>
      Animated.sequence([
        Animated.delay(idx * 42),
        Animated.spring(letterAnims[idx], {
          toValue: 1,
          tension: 120,
          friction: 7,
          useNativeDriver: true,
        }),
      ])
    );

    Animated.parallel([
      Animated.timing(streakAnim, {
        toValue: 1,
        duration: 720,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.stagger(20, letterStaggers),
      Animated.sequence([
        Animated.delay(450),
        Animated.spring(cornerSparkleAnim, {
          toValue: 1,
          tension: 90,
          friction: 6,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [cornerSparkleAnim, letterAnims, streakAnim]);

  useEffect(() => {
    if (!isSectionInView) return;
    runHeaderSequence();
    const interval = setInterval(runHeaderSequence, 6500);
    return () => clearInterval(interval);
  }, [isSectionInView, runHeaderSequence]);

  const streak1X = streakAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-130 * SCALE, 130 * SCALE],
  });
  const streak2X = streakAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [130 * SCALE, -130 * SCALE],
  });
  const streakOpacity = streakAnim.interpolate({
    inputRange: [0, 0.25, 0.7, 1],
    outputRange: [0, 1, 0.9, 0],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={runHeaderSequence}
      style={styles.headerContainer}
    >
      {/* Flying Sparkle Light Streaks during letter pop-in */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.streakWrap,
          {
            opacity: streakOpacity,
            transform: [{ translateX: streak1X }, { rotate: '-5deg' }],
          },
        ]}
      >
        <View style={styles.streakLineGold} />
        <Sparkles size={14 * SCALE} color="#F5C451" />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.streakWrapLower,
          {
            opacity: streakOpacity,
            transform: [{ translateX: streak2X }, { rotate: '4deg' }],
          },
        ]}
      >
        <Sparkles size={13 * SCALE} color="#FFFFFF" />
        <View style={styles.streakLineWhite} />
      </Animated.View>

      {/* Staggered Outlined Display Letters (Guaranteed Centered Row) */}
      <View style={styles.lettersRow}>
        {TITLE_LETTERS.map((item, idx) => {
          if (item.char === ' ') {
            return <View key={idx} style={{ width: Math.round(item.w * SCALE) }} />;
          }

          const letterScale = letterAnims[idx].interpolate({
            inputRange: [0, 0.65, 1],
            outputRange: [0.2, 1.16, 1],
          });

          const letterW = Math.round(item.w * SCALE);

          return (
            <Animated.View
              key={idx}
              style={{
                width: letterW,
                height: Math.round(38 * SCALE),
                opacity: letterAnims[idx],
                transform: [{ scale: letterScale }],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Svg width={letterW + 6} height={Math.round(38 * SCALE)} viewBox={`0 0 ${item.w + 6} 38`}>
                {/* 3D shadow */}
                <SvgText
                  x={(item.w + 6) / 2}
                  y="30.5"
                  textAnchor="middle"
                  fill="#1D1403"
                  stroke="#1D1403"
                  strokeWidth="6.5"
                  strokeLinejoin="round"
                  fontSize="26"
                  fontWeight="900"
                >
                  {item.char}
                </SvgText>
                {/* Thick dark-bronze outline */}
                <SvgText
                  x={(item.w + 6) / 2}
                  y="28.5"
                  textAnchor="middle"
                  fill="#4A3006"
                  stroke="#4A3006"
                  strokeWidth="5"
                  strokeLinejoin="round"
                  fontSize="26"
                  fontWeight="900"
                >
                  {item.char}
                </SvgText>
                {/* Foreground letter fill */}
                <SvgText
                  x={(item.w + 6) / 2}
                  y="28.5"
                  textAnchor="middle"
                  fill={item.isGold ? '#F5C451' : '#FFFFFF'}
                  fontSize="26"
                  fontWeight="900"
                >
                  {item.char}
                </SvgText>
              </Svg>
            </Animated.View>
          );
        })}
      </View>

    </TouchableOpacity>
  );
};

interface RevealCardProps {
  item: NewlyLaunchedDishItem;
  index: number;
  shouldAutoReveal: boolean;
  qty: number;
  scrollX: Animated.Value;
  onAddToCart: (item: any) => void;
  onUpdateCartQuantity: (itemId: string, quantity: number) => void;
  onSelectRestaurant: (restaurantId: string) => void;
}

const ClocheRevealCard: React.FC<RevealCardProps> = ({
  item,
  index,
  shouldAutoReveal,
  qty,
  scrollX,
  onAddToCart,
  onUpdateCartQuantity,
  onSelectRestaurant,
}) => {
  // 0 = closed cloche on tray -> 0.58 = high lifted cloche -> 1 = permanently revealed for this session
  const alreadyOpened = revealedDishIdsInSession.has(item.id);
  const revealSequence = useRef(new Animated.Value(alreadyOpened ? 1 : 0)).current;
  const hasOpenedRef = useRef(alreadyOpened);
  const sheenAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1400 + index * 250),
        Animated.timing(sheenAnim, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sheenAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [index, sheenAnim]);

  const triggerOpenAnimation = useCallback(() => {
    if (hasOpenedRef.current || revealedDishIdsInSession.has(item.id)) {
      return;
    }

    hasOpenedRef.current = true;
    revealedDishIdsInSession.add(item.id);

    Animated.sequence([
      Animated.delay(140),
      Animated.timing(revealSequence, {
        toValue: 0.58,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(220),
      Animated.timing(revealSequence, {
        toValue: 1,
        duration: 400,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [item.id, revealSequence]);

  useEffect(() => {
    if (revealedDishIdsInSession.has(item.id)) {
      hasOpenedRef.current = true;
      revealSequence.setValue(1);
    } else if (shouldAutoReveal && !hasOpenedRef.current) {
      triggerOpenAnimation();
    }
  }, [item.id, revealSequence, shouldAutoReveal, triggerOpenAnimation]);

  const handleCardPress = useCallback(() => {
    if (hasOpenedRef.current || revealedDishIdsInSession.has(item.id)) {
      onSelectRestaurant(item.restaurantId);
      return;
    }
    triggerOpenAnimation();
  }, [item.id, item.restaurantId, onSelectRestaurant, triggerOpenAnimation]);

  const inputRange = [
    (index - 1) * ITEM_WIDTH,
    index * ITEM_WIDTH,
    (index + 1) * ITEM_WIDTH,
  ];

  const cardScale = scrollX.interpolate({
    inputRange,
    outputRange: [0.89, 1, 0.89],
    extrapolate: 'clamp',
  });

  // Cloche lid lifts VERY high up during phase 0 -> 0.58 -> 1
  const clocheTranslateY = revealSequence.interpolate({
    inputRange: [0, 0.58, 1],
    outputRange: [CLOSED_OFFSET_PX, HIGH_LIFT_OFFSET_PX, HIGH_LIFT_OFFSET_PX - 40 * SCALE],
    extrapolate: 'clamp',
  });

  // Golden cloche overlay fades cleanly to reveal the dark lightning dish card underneath
  const overlayOpacity = revealSequence.interpolate({
    inputRange: [0, 0.58, 0.92, 1],
    outputRange: [1, 1, 0.15, 0],
    extrapolate: 'clamp',
  });

  // Base revealed card info gently rises into clarity as overlay clears
  const revealedContentOpacity = revealSequence.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.35, 1],
    extrapolate: 'clamp',
  });

  const sheenTranslateX = sheenAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-CARD_W * 1.1, CARD_W * 1.35],
  });

  return (
    <View style={styles.slideContainer}>
      <Animated.View
        style={[
          styles.cardOuterWrap,
          {
            transform: [{ scale: cardScale }],
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.95}
          onPress={handleCardPress}
          style={styles.cardSurface}
        >
          {/* ─── LAYER 1: BASE REVEALED CARD (Dark-Gold Theme + Halftone + Lightning + Details) ─── */}
          <Svg
            width={CARD_W}
            height={CARD_H}
            viewBox="0 0 220 270"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <ClipPath id={`nlCardClip_${index}`}>
                <Rect x="0" y="0" width="220" height="270" rx="22" />
              </ClipPath>
              <LinearGradient id={`nlBaseBg_${index}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#281C06" />
                <Stop offset="50%" stopColor="#171105" />
                <Stop offset="100%" stopColor="#0C0903" />
              </LinearGradient>
              {/* Overhead luxury stage spotlight beam gradient */}
              <LinearGradient id={`nlStageBeam_${index}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#FFF6D1" stopOpacity="0.34" />
                <Stop offset="48%" stopColor="#F5C451" stopOpacity="0.16" />
                <Stop offset="100%" stopColor="#171105" stopOpacity="0" />
              </LinearGradient>
              {/* Soft elliptical warm floor/table halo under dish */}
              <RadialGradient
                id={`nlDishHalo_${index}`}
                gradientUnits="userSpaceOnUse"
                cx="110"
                cy="96"
                r="74"
              >
                <Stop offset="0%" stopColor="#FDE08D" stopOpacity="0.32" />
                <Stop offset="55%" stopColor="#DEA430" stopOpacity="0.11" />
                <Stop offset="100%" stopColor="#171105" stopOpacity="0" />
              </RadialGradient>
            </Defs>

            <G clipPath={`url(#nlCardClip_${index})`}>
              {/* Base Obsidian-Gold Card Background */}
              <Rect x="0" y="0" width="220" height="270" rx="22" fill={`url(#nlBaseBg_${index})`} />

              {/* Top-Down Stage Spotlight Cone + Soft Dish Halo */}
              <Path d="M 74 0 L 146 0 L 186 130 L 34 130 Z" fill={`url(#nlStageBeam_${index})`} />
              <Ellipse cx="110" cy="96" rx="74" ry="34" fill={`url(#nlDishHalo_${index})`} />

              {/* Static Diagonal Silk Specular Sheen */}
              <Path
                d="M -10 72 L 96 -10 L 128 -10 L 22 72 Z"
                fill="#FFF6D1"
                opacity="0.08"
              />

              {/* Delicate 4-Point Diamond Glint Stars around dish area */}
              <Path
                d="M 56 44 L 58 38 L 60 44 L 66 46 L 60 48 L 58 54 L 56 48 L 50 46 Z"
                fill="#FFF5CC"
                opacity="0.72"
              />
              <Path
                d="M 162 36 L 163.5 31.5 L 165 36 L 169.5 37.5 L 165 39 L 163.5 43.5 L 162 39 L 157.5 37.5 Z"
                fill="#F5C451"
                opacity="0.8"
              />
              <Path
                d="M 150 92 L 151.2 88.5 L 152.4 92 L 156 93.2 L 152.4 94.4 L 151.2 98 L 150 94.4 L 146.5 93.2 Z"
                fill="#FFFFFF"
                opacity="0.65"
              />

              {/* Left & Right Lightning-Bolt Accent Stripes Behind Price Pill (Exact Bistro Motif) */}
              <Path
                d="M 0 135 L 44 139 L 36 146 L 68 148 L 40 156 L 47 149 L 0 147 Z"
                fill="#DEA430"
                opacity="0.28"
              />
              <Path
                d="M 220 135 L 176 139 L 184 146 L 152 148 L 180 156 L 173 149 L 220 147 Z"
                fill="#DEA430"
                opacity="0.28"
              />
            </G>
          </Svg>

          {/* Animated Sweeping Diagonal Glassy Sheen Band */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.diagonalSheenBand,
              {
                opacity: revealedContentOpacity,
                transform: [{ translateX: sheenTranslateX }, { rotate: '26deg' }],
              },
            ]}
          />

          {/* Revealed Dish Metadata (Price Pill, Serves + Mins, Name, Trending) */}
          <Animated.View
            style={[
              styles.revealedCardContent,
              { opacity: revealedContentOpacity },
            ]}
          >
            {/* Empty Upper Space with Shine Behind Dish (ready for future dish photo) */}
            <View style={styles.dishSpacerArea} />

            {/* Dark Oval ₹{price} Badge with Lightning Flanks */}
            <View style={styles.ovalPricePill}>
              <Text style={styles.ovalPriceRupee}>₹</Text>
              <Text style={styles.ovalPriceText}>{item.price}</Text>
            </View>

            {/* Serves + Delivery Mins */}
            <View style={styles.revealedMetaRow}>
              <View
                style={[
                  styles.dietBox,
                  { borderColor: item.isVeg ? '#00C853' : '#EF4444' },
                ]}
              >
                <View
                  style={[
                    styles.dietDot,
                    { backgroundColor: item.isVeg ? '#00C853' : '#EF4444' },
                  ]}
                />
              </View>
              <Text style={styles.revealedMetaText}>{item.servesLabel}</Text>
              <Clock size={12 * SCALE} color="#A5822B" style={styles.metaClockIcon} />
              <Text style={styles.revealedMetaText}>{item.deliveryTime} mins</Text>
            </View>

            {/* Bold Dish Name (Tapping navigates to restaurant) */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onSelectRestaurant(item.restaurantId)}
            >
              <Text style={styles.revealedDishName} numberOfLines={2}>
                {item.name}
              </Text>
            </TouchableOpacity>

            {/* Trending Tag */}
            <View style={styles.trendingRow}>
              <Flame size={13 * SCALE} color="#F5C451" fill="#DEA430" />
              <Text style={styles.trendingText}>Trending</Text>
            </View>
          </Animated.View>

          {/* ─── LAYER 2: ANIMATED GOLD CLOCHE REVEAL COVER (Lifts up & clears smoothly) ─── */}
          <Animated.View
            pointerEvents="none"
            style={[styles.clocheCoverLayer, { opacity: overlayOpacity }]}
          >
            <Svg width={CARD_W} height={CARD_H} viewBox="0 0 220 270">
              <Defs>
                <LinearGradient id={`nlCoverBg_${index}`} x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor="#F5C451" />
                  <Stop offset="55%" stopColor="#DEA430" />
                  <Stop offset="100%" stopColor="#C28318" />
                </LinearGradient>
              </Defs>

              <Rect x="0" y="0" width="220" height="270" rx="22" fill={`url(#nlCoverBg_${index})`} />

              {/* Inner Dark Spotlight Circle */}
              <Circle
                cx="110"
                cy="138"
                r="46"
                fill="#161106"
                stroke="#7A520B"
                strokeWidth="1.5"
              />

              {/* Curved Price Pill Above Tray */}
              <Path
                d="M 68 160 Q 110 148 152 160 L 145 182 L 75 182 Z"
                fill="#2A1D05"
                stroke="#DEA430"
                strokeWidth="1.2"
              />

              {/* Matte Black Tray + Lower Gloved Butler Hand */}
              <Path d="M 26 186 L 194 186 L 184 194 L 36 194 Z" fill="#0F0F0F" />
              <Rect x="22" y="182" width="176" height="5" rx="2.5" fill="#1C1C1C" />
              <Rect
                x="30"
                y="183.2"
                width="160"
                height="1.4"
                rx="0.7"
                fill="rgba(255,255,255,0.22)"
              />

              <Path
                d="M 78 194 C 78 204 90 212 107 212 C 117 212 127 210 134 215 L 154 232 L 172 218 L 151 201 C 144 196 139 194 129 194 Z"
                fill="#FFFFFF"
                stroke="#111111"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <Path
                d="M 92 194 C 97 199 109 202 121 201 M 110 205 L 126 205"
                stroke="#111111"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M 150 228 L 170 212 L 180 223 L 160 239 Z"
                fill="#FFFFFF"
                stroke="#111111"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <Path d="M 162 237 L 181 221 L 224 270 L 200 282 Z" fill="#0D0D0D" />
            </Svg>

            {/* Crisp Non-Overlapping Native ₹ + Price Inside Curved Tray Banner */}
            <View style={styles.coverPriceOverlay} pointerEvents="none">
              <Text style={styles.coverPriceRupee}>₹</Text>
              <Text style={styles.coverPriceAmount}>{item.price}</Text>
            </View>

            {/* High-Lifting Top Butler Hand + Black Cloche Lid */}
            <Animated.View
              style={[
                styles.clocheLidLayer,
                { transform: [{ translateY: clocheTranslateY }] },
              ]}
            >
              <Svg width={CARD_W} height={CARD_H} viewBox="0 0 220 270">
                <Path
                  d="M 42 102 C 42 58 74 36 110 36 C 146 36 178 58 178 102 Z"
                  fill="#121212"
                  stroke="#050505"
                  strokeWidth="1.5"
                />
                <Path
                  d="M 58 88 C 62 63 81 49 102 46"
                  stroke="rgba(255,255,255,0.42)"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  fill="none"
                />
                <Rect x="36" y="100" width="148" height="6" rx="3" fill="#1E1E1E" />
                <Circle cx="110" cy="31" r="5" fill="#121212" />

                <Path
                  d="M 104 29 C 96 24 97 12 109 9 C 122 6 140 8 154 14 L 176 16 L 174 32 L 146 30 C 134 29 124 31 116 29 Z"
                  fill="#FFFFFF"
                  stroke="#111111"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <Path
                  d="M 114 18 C 121 18 128 20 132 23 M 111 24 L 122 25"
                  stroke="#111111"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <Path
                  d="M 173 13 L 185 13 L 184 34 L 172 33 Z"
                  fill="#FFFFFF"
                  stroke="#111111"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <Path d="M 184 10 L 226 6 L 226 36 L 183 35 Z" fill="#0D0D0D" />
              </Svg>
            </Animated.View>
          </Animated.View>
        </TouchableOpacity>

        {/* Overlapping 3D Tactile ADD / Stepper Button */}
        {qty === 0 ? (
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() =>
              onAddToCart({
                id: item.id,
                name: item.name,
                price: item.price,
                quantity: 1,
                image: '',
                isVeg: item.isVeg,
                description: item.description,
                restaurantId: item.restaurantId,
                restaurantName: item.restaurantName,
                variantId: item.variantId,
              })
            }
            style={styles.addBtnOuter}
          >
            <View style={styles.addBtnShadowLip} />
            <View style={styles.addBtnFace}>
              <Text style={styles.addBtnText}>ADD</Text>
            </View>
          </TouchableOpacity>
        ) : (
          <View style={styles.addBtnOuter}>
            <View style={styles.addBtnShadowLip} />
            <View style={[styles.addBtnFace, styles.stepperFace]}>
              <TouchableOpacity
                style={styles.stepperHit}
                onPress={() => onUpdateCartQuantity(item.id, qty - 1)}
              >
                <Minus size={15 * SCALE} color="#F5C451" strokeWidth={2.8} />
              </TouchableOpacity>
              <Text style={styles.stepperQtyText}>{qty}</Text>
              <TouchableOpacity
                style={styles.stepperHit}
                onPress={() => onUpdateCartQuantity(item.id, qty + 1)}
              >
                <Plus size={15 * SCALE} color="#F5C451" strokeWidth={2.8} />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </Animated.View>
    </View>
  );
};

export const NewlyLaunchedCarouselSection: React.FC<NewlyLaunchedCarouselSectionProps> = ({
  foodItems,
  restaurants,
  isVegMode,
  cartItems,
  isSectionInView = true,
  onAddToCart,
  onUpdateCartQuantity,
  onSelectRestaurant,
}) => {
  const scrollX = useRef(new Animated.Value(0)).current;
  const [maxAutoRevealedIdx, setMaxAutoRevealedIdx] = useState(0);

  const newlyLaunchedDishes = useMemo<NewlyLaunchedDishItem[]>(() => {
    if (!foodItems || foodItems.length === 0 || !restaurants || restaurants.length === 0) {
      return [];
    }

    const restaurantMap = new Map<string, Restaurant>();
    restaurants.forEach((r) => {
      if (r.id) restaurantMap.set(r.id, r);
    });

    const seenKeys = new Set<string>();
    const list: NewlyLaunchedDishItem[] = [];

    for (let i = foodItems.length - 1; i >= 0; i--) {
      const item = foodItems[i];
      const rest = restaurantMap.get(item.restaurantId);
      if (!rest) continue;
      if (isVegMode && item.isVeg === false) continue;

      const price = Number(item.price || 0);
      if (price <= 0) continue;

      const dedupeKey = `${item.restaurantId}:${String(item.name || '').trim().toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      list.push({
        id: String(item.id),
        name: String(item.name || 'Chef Creation'),
        price: Math.round(price),
        isVeg: item.isVeg !== false,
        description: String(item.description || ''),
        servesLabel: String(item.serves || item.portionSize || 'Serves 1'),
        restaurantId: String(item.restaurantId),
        restaurantName: String(item.restaurantName || rest.name || ''),
        deliveryTime:
          typeof rest.deliveryTime === 'number' && rest.deliveryTime > 0
            ? rest.deliveryTime
            : 25,
        variantId: item.variantId || null,
      });

      if (list.length >= 10) break;
    }

    return list;
  }, [foodItems, restaurants, isVegMode]);

  if (newlyLaunchedDishes.length === 0) {
    return null;
  }

  const getCartQty = (dishId: string): number => {
    const found = cartItems.find((c) => c.id === dishId);
    return found ? Number(found.quantity || 0) : 0;
  };

  return (
    <View style={styles.sectionContainer}>
      {/* Animated Staggered Pop + Sparkle Streak Header */}
      <AnimatedNewlyLaunchedTitle isSectionInView={isSectionInView} />

      {/* Horizontal Snapping Cloche -> Dish Card Reveal Carousel */}
      <Animated.FlatList
        data={newlyLaunchedDishes}
        keyExtractor={(item) => item.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={ITEM_WIDTH}
        snapToAlignment="start"
        decelerationRate="fast"
        bounces={false}
        contentContainerStyle={{ paddingHorizontal: SIDE_SPACER }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          {
            useNativeDriver: true,
            listener: (e: any) => {
              if (!isSectionInView) return;
              const offsetX = Number(e?.nativeEvent?.contentOffset?.x ?? 0);
              const upcomingIdx = Math.max(
                0,
                Math.min(
                  Math.floor((offsetX + ITEM_WIDTH * 0.85) / ITEM_WIDTH),
                  newlyLaunchedDishes.length - 1
                )
              );
              setMaxAutoRevealedIdx((prev) => (upcomingIdx > prev ? upcomingIdx : prev));
            },
          }
        )}
        scrollEventThrottle={16}
        renderItem={({ item, index }) => (
          <ClocheRevealCard
            item={item}
            index={index}
            shouldAutoReveal={isSectionInView && index <= maxAutoRevealedIdx}
            qty={getCartQty(item.id)}
            scrollX={scrollX}
            onAddToCart={onAddToCart}
            onUpdateCartQuantity={onUpdateCartQuantity}
            onSelectRestaurant={onSelectRestaurant}
          />
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  sectionContainer: {
    marginTop: 8 * SCALE,
    marginBottom: 14 * SCALE,
    paddingTop: 4 * SCALE,
    paddingBottom: 6 * SCALE,
  },
  headerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: Math.round(48 * SCALE),
    marginBottom: 8 * SCALE,
    position: 'relative',
    overflow: 'hidden',
  },
  lettersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakWrap: {
    position: 'absolute',
    top: Math.round(12 * SCALE),
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 10,
  },
  streakLineGold: {
    width: Math.round(54 * SCALE),
    height: 2.2,
    borderRadius: 2,
    backgroundColor: '#F5C451',
    marginRight: -3,
  },
  streakWrapLower: {
    position: 'absolute',
    bottom: Math.round(10 * SCALE),
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 10,
  },
  streakLineWhite: {
    width: Math.round(46 * SCALE),
    height: 2,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
    marginLeft: -3,
  },
  settledSparkLeft: {
    position: 'absolute',
    left: Math.round(SCREEN_WIDTH * 0.14),
    bottom: Math.round(7 * SCALE),
  },
  settledSparkRight: {
    position: 'absolute',
    right: Math.round(SCREEN_WIDTH * 0.14),
    top: Math.round(6 * SCALE),
  },
  slideContainer: {
    width: ITEM_WIDTH,
    alignItems: 'center',
    paddingBottom: 10 * SCALE,
  },
  cardOuterWrap: {
    width: CARD_W,
    alignItems: 'center',
  },
  cardSurface: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 22 * SCALE,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(222,164,48,0.42)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.48,
    shadowRadius: 12,
    elevation: 8,
  },
  revealedCardContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 14 * SCALE,
    paddingTop: 14 * SCALE,
    paddingBottom: 28 * SCALE,
    justifyContent: 'space-between',
  },
  dishSpacerArea: {
    height: Math.round(CARD_H * 0.36),
    alignItems: 'center',
    justifyContent: 'center',
  },
  diagonalSheenBand: {
    position: 'absolute',
    top: -40 * SCALE,
    left: 0,
    width: 34 * SCALE,
    height: CARD_H + 80 * SCALE,
    backgroundColor: 'rgba(255, 245, 204, 0.10)',
  },
  ovalPricePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2 * SCALE,
    backgroundColor: '#120D04',
    paddingHorizontal: 20 * SCALE,
    paddingVertical: 5 * SCALE,
    borderRadius: 20 * SCALE,
    borderWidth: 1.4,
    borderColor: '#DEA430',
  },
  ovalPriceRupee: {
    color: '#F5C451',
    fontSize: 17 * SCALE,
    fontWeight: '800',
  },
  ovalPriceText: {
    color: '#F5C451',
    fontSize: 20 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
  },
  coverPriceOverlay: {
    position: 'absolute',
    top: Math.round(CARD_H * (155 / 270)),
    height: Math.round(CARD_H * (25 / 270)),
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2 * SCALE,
  },
  coverPriceRupee: {
    color: '#F5C451',
    fontSize: 16 * SCALE,
    fontWeight: '800',
  },
  coverPriceAmount: {
    color: '#F5C451',
    fontSize: 19 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
  },
  revealedMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5 * SCALE,
  },
  dietBox: {
    width: 12.5 * SCALE,
    height: 12.5 * SCALE,
    borderRadius: 3 * SCALE,
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietDot: {
    width: 5.5 * SCALE,
    height: 5.5 * SCALE,
    borderRadius: 3 * SCALE,
  },
  metaClockIcon: {
    marginLeft: 4 * SCALE,
  },
  revealedMetaText: {
    color: '#D4D4D8',
    fontSize: 11.5 * SCALE,
    fontFamily: 'Urbanist-SemiBold',
    fontWeight: '600',
  },
  revealedDishName: {
    color: '#FFFFFF',
    fontSize: 15 * SCALE,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    textAlign: 'center',
  },
  trendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
  },
  trendingText: {
    color: '#F5C451',
    fontSize: 12.5 * SCALE,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
  },
  clocheCoverLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: CARD_W,
    height: CARD_H,
  },
  clocheLidLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: CARD_W,
    height: CARD_H,
  },
  addBtnOuter: {
    width: Math.round(142 * SCALE),
    height: Math.round(44 * SCALE),
    marginTop: -22 * SCALE,
    position: 'relative',
    zIndex: 10,
  },
  addBtnShadowLip: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: Math.round(39 * SCALE),
    borderRadius: 12 * SCALE,
    backgroundColor: '#8A5C0C',
  },
  addBtnFace: {
    width: '100%',
    height: Math.round(39 * SCALE),
    borderRadius: 12 * SCALE,
    backgroundColor: '#14110A',
    borderWidth: 1.5,
    borderColor: '#DEA430',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#F5C451',
    fontSize: 15 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  stepperFace: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12 * SCALE,
  },
  stepperHit: {
    padding: 5 * SCALE,
  },
  stepperQtyText: {
    color: '#F5C451',
    fontSize: 15 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
  },
});
