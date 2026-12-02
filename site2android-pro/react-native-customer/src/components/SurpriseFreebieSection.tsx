import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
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
import { Clock, Minus, Plus, Sparkles } from 'lucide-react-native';
import { Restaurant } from '../types';
import { SCALE, SCREEN_WIDTH } from '../utils/responsive';

const CARD_W = Math.round(148 * SCALE);
const VISUAL_H = Math.round(112 * SCALE);

export interface SurpriseFreebieDishItem {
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

interface SurpriseFreebieSectionProps {
  foodItems: any[];
  restaurants: Restaurant[];
  isVegMode: boolean;
  cartItems: any[];
  onAddToCart: (item: any) => void;
  onUpdateCartQuantity: (itemId: string, quantity: number) => void;
  onSelectRestaurant: (restaurantId: string) => void;
}

const GiftBoxSvg: React.FC<{ side: 'left' | 'right' }> = ({ side }) => {
  const gradId = `giftGrad_${side}`;
  return (
    <Svg width={36 * SCALE} height={36 * SCALE} viewBox="0 0 40 40">
      <Defs>
        <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#F5C451" />
          <Stop offset="55%" stopColor="#DEA430" />
          <Stop offset="100%" stopColor="#9E680D" />
        </LinearGradient>
      </Defs>
      {/* Box body */}
      <Rect x="7" y="16" width="26" height="19" rx="3" fill={`url(#${gradId})`} stroke="#4A3006" strokeWidth="1.4" />
      {/* Box lid */}
      <Rect x="5" y="11" width="30" height="7" rx="2.5" fill="#FDE08D" stroke="#4A3006" strokeWidth="1.4" />
      {/* Vertical ribbon */}
      <Rect x="17" y="11" width="6" height="24" fill="#5C3D07" />
      {/* Horizontal ribbon accent */}
      <Rect x="7" y="23" width="26" height="3.5" fill="#5C3D07" opacity="0.7" />
      {/* Bow loops */}
      <Path
        d="M 20 11 C 14 4 9 7 12 11 Z M 20 11 C 26 4 31 7 28 11 Z"
        fill="#FDE08D"
        stroke="#4A3006"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

export const SurpriseFreebieSection: React.FC<SurpriseFreebieSectionProps> = ({
  foodItems,
  restaurants,
  isVegMode,
  cartItems,
  onAddToCart,
  onUpdateCartQuantity,
  onSelectRestaurant,
}) => {
  const giftBobAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(giftBobAnim, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(giftBobAnim, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [giftBobAnim]);

  const freebieDishes = useMemo<SurpriseFreebieDishItem[]>(() => {
    if (!foodItems || foodItems.length === 0 || !restaurants || restaurants.length === 0) {
      return [];
    }

    const restaurantMap = new Map<string, Restaurant>();
    restaurants.forEach((r) => {
      if (r.id) restaurantMap.set(r.id, r);
    });

    const seenKeys = new Set<string>();
    const list: SurpriseFreebieDishItem[] = [];

    for (const item of foodItems) {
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
        name: String(item.name || 'Chef Special'),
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

      if (list.length >= 8) break;
    }

    return list;
  }, [foodItems, restaurants, isVegMode]);

  if (freebieDishes.length === 0) {
    return null;
  }

  const getCartQty = (dishId: string): number => {
    const found = cartItems.find((c) => c.id === dishId);
    return found ? Number(found.quantity || 0) : 0;
  };

  const leftGiftY = giftBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-3 * SCALE, 3 * SCALE],
  });
  const leftGiftRot = giftBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-10deg', '-3deg'],
  });
  const rightGiftY = giftBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [3 * SCALE, -3 * SCALE],
  });
  const rightGiftRot = giftBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['10deg', '3deg'],
  });

  return (
    <View style={styles.sectionWrapper}>
      {/* Soft radial glow only around SURPRISE FREEBIE header (no rectangular seam) */}
      <View style={styles.backdropSvgWrap} pointerEvents="none">
        <Svg width={SCREEN_WIDTH} height={140 * SCALE}>
          <Defs>
            <RadialGradient id="freebieHeaderGlow" cx="50%" cy="38%" rx="52%" ry="48%">
              <Stop offset="0%" stopColor="#FDE08D" stopOpacity="0.28" />
              <Stop offset="65%" stopColor="#DEA430" stopOpacity="0.09" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={SCREEN_WIDTH / 2}
            cy={52 * SCALE}
            rx={SCREEN_WIDTH * 0.52}
            ry={72 * SCALE}
            fill="url(#freebieHeaderGlow)"
          />
        </Svg>
      </View>

      {/* Header Row: Left 3D Gift Box + "SURPRISE FREEBIE" Title + Right 3D Gift Box */}
      <View style={styles.headerBlock}>
        <Animated.View
          style={[
            styles.giftLeft,
            { transform: [{ translateY: leftGiftY }, { rotate: leftGiftRot }] },
          ]}
        >
          <GiftBoxSvg side="left" />
        </Animated.View>

        <View style={styles.titleCenter}>
          <Svg width={250 * SCALE} height={32 * SCALE} viewBox="0 0 260 34">
            {/* Separate texts without TSpan so alignment stays exact */}
            <SvgText
              x="126"
              y="26"
              textAnchor="end"
              fill="#1D1403"
              stroke="#1D1403"
              strokeWidth="5"
              strokeLinejoin="round"
              fontSize="21"
              fontWeight="900"
              fontStyle="italic"
            >
              SURPRISE
            </SvgText>
            <SvgText
              x="133"
              y="26"
              textAnchor="start"
              fill="#1D1403"
              stroke="#1D1403"
              strokeWidth="5"
              strokeLinejoin="round"
              fontSize="21"
              fontWeight="900"
              fontStyle="italic"
            >
              FREEBIE
            </SvgText>

            <SvgText
              x="126"
              y="24.5"
              textAnchor="end"
              fill="#FFFFFF"
              fontSize="21"
              fontWeight="900"
              fontStyle="italic"
            >
              SURPRISE
            </SvgText>
            <SvgText
              x="133"
              y="24.5"
              textAnchor="start"
              fill="#F5C451"
              fontSize="21"
              fontWeight="900"
              fontStyle="italic"
            >
              FREEBIE
            </SvgText>
          </Svg>
          <Text style={styles.subtitleText}>On your first order above ₹199</Text>
        </View>

        <Animated.View
          style={[
            styles.giftRight,
            { transform: [{ translateY: rightGiftY }, { rotate: rightGiftRot }] },
          ]}
        >
          <GiftBoxSvg side="right" />
        </Animated.View>
      </View>

      {/* Horizontal Dish Cards Row (Matches Screenshot Layout) */}
      <FlatList
        data={freebieDishes}
        keyExtractor={(item) => item.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.carouselContent}
        renderItem={({ item, index }) => {
          const qty = getCartQty(item.id);
          return (
            <View style={styles.dishCard}>
              {/* Upper Clean Visual Slot (No Dish Photo — Ready for Later) + ADD Pill */}
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => onSelectRestaurant(item.restaurantId)}
                style={styles.visualBox}
              >
                <Svg
                  width={CARD_W}
                  height={VISUAL_H}
                  viewBox="0 0 148 112"
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                >
                  <Defs>
                    <ClipPath id={`sfClip_${index}`}>
                      <Rect x="0" y="0" width="148" height="112" rx="16" />
                    </ClipPath>
                    <LinearGradient id={`sfBoxBg_${index}`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <Stop offset="0%" stopColor="#2A1E06" />
                      <Stop offset="60%" stopColor="#171105" />
                      <Stop offset="100%" stopColor="#0E0A03" />
                    </LinearGradient>
                    <LinearGradient id={`sfShine_${index}`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#FFF4C4" stopOpacity="0.28" />
                      <Stop offset="100%" stopColor="#171105" stopOpacity="0" />
                    </LinearGradient>
                  </Defs>
                  <G clipPath={`url(#sfClip_${index})`}>
                    <Rect x="0" y="0" width="148" height="112" rx="16" fill={`url(#sfBoxBg_${index})`} />
                    <Path d="M 38 0 L 110 0 L 138 112 L 10 112 Z" fill={`url(#sfShine_${index})`} />
                    <Path d="M -8 58 L 54 -6 L 78 -6 L 16 58 Z" fill="#FFF6D1" opacity="0.08" />
                  </G>
                </Svg>

                <View style={styles.placeholderSpark} pointerEvents="none">
                  <Sparkles size={18 * SCALE} color="rgba(245,196,81,0.55)" />
                </View>

                {/* Bottom-Right ADD / Stepper Button Inside Visual Box */}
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
                    style={styles.addBtn}
                  >
                    <Text style={styles.addBtnText}>ADD</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={[styles.addBtn, styles.stepperBtn]}>
                    <TouchableOpacity
                      style={styles.stepHit}
                      onPress={() => onUpdateCartQuantity(item.id, qty - 1)}
                    >
                      <Minus size={13 * SCALE} color="#F5C451" strokeWidth={2.8} />
                    </TouchableOpacity>
                    <Text style={styles.stepQty}>{qty}</Text>
                    <TouchableOpacity
                      style={styles.stepHit}
                      onPress={() => onUpdateCartQuantity(item.id, qty + 1)}
                    >
                      <Plus size={13 * SCALE} color="#F5C451" strokeWidth={2.8} />
                    </TouchableOpacity>
                  </View>
                )}
              </TouchableOpacity>

              {/* Meta Pills Row: [Veg] [🕒 25 mins] [Serves 1] */}
              <View style={styles.metaPillsRow}>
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

                <View style={styles.metaChip}>
                  <Clock size={10 * SCALE} color="#F5C451" />
                  <Text style={styles.metaChipText}>{item.deliveryTime} mins</Text>
                </View>

                <View style={styles.metaChip}>
                  <Text style={styles.metaChipText} numberOfLines={1}>
                    {item.servesLabel}
                  </Text>
                </View>
              </View>

              {/* Dish Name */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => onSelectRestaurant(item.restaurantId)}
              >
                <Text style={styles.dishTitle} numberOfLines={2}>
                  {item.name}
                </Text>
              </TouchableOpacity>

              {/* Highly Reordered Gold Progress Indicator */}
              <View style={styles.reorderRow}>
                <View style={styles.reorderBarTrack}>
                  <View style={styles.reorderBarFill} />
                </View>
                <Text style={styles.reorderText}>Highly reordered</Text>
              </View>

              {/* Price */}
              <Text style={styles.priceText}>₹{item.price}</Text>
            </View>
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  sectionWrapper: {
    marginTop: 4 * SCALE,
    marginBottom: 14 * SCALE,
    paddingTop: 10 * SCALE,
    paddingBottom: 14 * SCALE,
    position: 'relative',
    overflow: 'hidden',
  },
  backdropSvgWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  headerBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14 * SCALE,
    marginBottom: 12 * SCALE,
    position: 'relative',
  },
  giftLeft: {
    position: 'absolute',
    left: 10 * SCALE,
    top: 2 * SCALE,
  },
  giftRight: {
    position: 'absolute',
    right: 10 * SCALE,
    top: 2 * SCALE,
  },
  titleCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitleText: {
    color: '#E5E7EB',
    fontSize: 12.5 * SCALE,
    fontFamily: 'Urbanist-Medium',
    fontWeight: '500',
    marginTop: 1 * SCALE,
  },
  carouselContent: {
    paddingHorizontal: 14,
    gap: 11 * SCALE,
  },
  dishCard: {
    width: CARD_W,
  },
  visualBox: {
    width: CARD_W,
    height: VISUAL_H,
    borderRadius: 16 * SCALE,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(222, 164, 48, 0.35)',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderSpark: {
    opacity: 0.7,
  },
  addBtn: {
    position: 'absolute',
    bottom: 7 * SCALE,
    right: 7 * SCALE,
    backgroundColor: '#14110A',
    borderWidth: 1.3,
    borderColor: '#DEA430',
    borderRadius: 10 * SCALE,
    paddingHorizontal: 16 * SCALE,
    paddingVertical: 5 * SCALE,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45,
    shadowRadius: 4,
    elevation: 5,
  },
  addBtnText: {
    color: '#F5C451',
    fontSize: 12.5 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  stepperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8 * SCALE,
    paddingHorizontal: 8 * SCALE,
    paddingVertical: 4 * SCALE,
  },
  stepHit: {
    padding: 2 * SCALE,
  },
  stepQty: {
    color: '#F5C451',
    fontSize: 12.5 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
  },
  metaPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
    marginTop: 8 * SCALE,
  },
  dietBox: {
    width: 12 * SCALE,
    height: 12 * SCALE,
    borderRadius: 2.5 * SCALE,
    borderWidth: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietDot: {
    width: 5 * SCALE,
    height: 5 * SCALE,
    borderRadius: 2.5 * SCALE,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3 * SCALE,
    backgroundColor: '#1E1608',
    borderWidth: 1,
    borderColor: '#3A2B0E',
    borderRadius: 5 * SCALE,
    paddingHorizontal: 5 * SCALE,
    paddingVertical: 2 * SCALE,
    flexShrink: 1,
  },
  metaChipText: {
    color: '#D4D4D8',
    fontSize: 10 * SCALE,
    fontFamily: 'Urbanist-SemiBold',
    fontWeight: '600',
  },
  dishTitle: {
    color: '#FFFFFF',
    fontSize: 14 * SCALE,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    marginTop: 5 * SCALE,
    lineHeight: 18 * SCALE,
    minHeight: 36 * SCALE,
  },
  reorderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5 * SCALE,
    marginTop: 5 * SCALE,
  },
  reorderBarTrack: {
    width: 34 * SCALE,
    height: 5 * SCALE,
    borderRadius: 3 * SCALE,
    backgroundColor: '#2A2210',
    overflow: 'hidden',
  },
  reorderBarFill: {
    width: '78%',
    height: '100%',
    borderRadius: 3 * SCALE,
    backgroundColor: '#F5C451',
  },
  reorderText: {
    color: '#9CA3AF',
    fontSize: 10.5 * SCALE,
    fontFamily: 'Urbanist-Medium',
    fontWeight: '500',
  },
  priceText: {
    color: '#FFFFFF',
    fontSize: 14.5 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '800',
    marginTop: 4 * SCALE,
  },
});
