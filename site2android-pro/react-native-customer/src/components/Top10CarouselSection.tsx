import React, { useMemo, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
  TextPath,
} from 'react-native-svg';
import { Clock, Minus, Plus, Star } from 'lucide-react-native';
import { Restaurant } from '../types';
import { SCALE, SCREEN_WIDTH } from '../utils/responsive';

// Sizing matched to the Bistro Top 10 proportions so neighbor discs peek on both edges
const ITEM_WIDTH = Math.round(SCREEN_WIDTH * 0.66);
const SIDE_SPACER = Math.round((SCREEN_WIDTH - ITEM_WIDTH) / 2);

const PUCK_W = Math.round(244 * SCALE);
const PUCK_H = Math.round(146 * SCALE);

// Sunburst shining rays geometry centered behind the active 3D pedestal
const BURST_H = Math.round(310 * SCALE);
const BURST_CX = SCREEN_WIDTH / 2;
const BURST_CY = Math.round(142 * SCALE);
const BURST_R = Math.round(Math.max(SCREEN_WIDTH * 0.78, 280 * SCALE));
const SUNBURST_PATHS: string[] = Array.from({ length: 14 }, (_, i) => {
  const step = (Math.PI * 2) / 14;
  const centerAngle = i * step - Math.PI / 2;
  const halfAngle = step * 0.24;
  const x1 = (BURST_CX + BURST_R * Math.cos(centerAngle - halfAngle)).toFixed(1);
  const y1 = (BURST_CY + BURST_R * Math.sin(centerAngle - halfAngle)).toFixed(1);
  const x2 = (BURST_CX + BURST_R * Math.cos(centerAngle + halfAngle)).toFixed(1);
  const y2 = (BURST_CY + BURST_R * Math.sin(centerAngle + halfAngle)).toFixed(1);
  return `M ${BURST_CX} ${BURST_CY} L ${x1} ${y1} L ${x2} ${y2} Z`;
});

export interface Top10DishItem {
  id: string;
  name: string;
  price: number;
  rating: number;
  isVeg: boolean;
  image: string;
  description: string;
  servesLabel: string;
  isBestseller: boolean;
  restaurantId: string;
  restaurantName: string;
  deliveryTime: number;
  variantId?: string | null;
}

interface Top10CarouselSectionProps {
  foodItems: any[];
  restaurants: Restaurant[];
  isVegMode: boolean;
  cartItems: any[];
  onAddToCart: (item: any) => void;
  onUpdateCartQuantity: (itemId: string, quantity: number) => void;
  onSelectRestaurant: (restaurantId: string) => void;
}

export const Top10CarouselSection: React.FC<Top10CarouselSectionProps> = ({
  foodItems,
  restaurants,
  isVegMode,
  cartItems,
  onAddToCart,
  onUpdateCartQuantity,
  onSelectRestaurant,
}) => {
  const scrollX = useRef(new Animated.Value(0)).current;

  const top10Dishes = useMemo<Top10DishItem[]>(() => {
    if (!foodItems || foodItems.length === 0 || !restaurants || restaurants.length === 0) {
      return [];
    }

    const restaurantMap = new Map<string, Restaurant>();
    restaurants.forEach((r) => {
      if (r.id) restaurantMap.set(r.id, r);
    });

    const seenKeys = new Set<string>();
    const candidates: Top10DishItem[] = [];

    for (const item of foodItems) {
      const rest = restaurantMap.get(item.restaurantId);
      if (!rest) continue;
      if (isVegMode && item.isVeg === false) continue;

      const price = Number(item.price || 0);
      if (price <= 0) continue;

      const dedupeKey = `${item.restaurantId}:${String(item.name || '').trim().toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const rating = Number(item.rating || rest.rating || 4.5);

      candidates.push({
        id: String(item.id),
        name: String(item.name || 'Chef Special'),
        price: Math.round(price),
        rating,
        isVeg: item.isVeg !== false,
        image:
          typeof item.image === 'string' && item.image.trim().length > 0
            ? item.image
            : 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80',
        description: String(item.description || ''),
        servesLabel: String(item.serves || item.portionSize || 'Serves 1'),
        isBestseller: Boolean(item.bestseller) || rating >= 4.2,
        restaurantId: String(item.restaurantId),
        restaurantName: String(item.restaurantName || rest.name || ''),
        deliveryTime:
          typeof rest.deliveryTime === 'number' && rest.deliveryTime > 0
            ? rest.deliveryTime
            : 25,
        variantId: item.variantId || null,
      });
    }

    return candidates
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 10);
  }, [foodItems, restaurants, isVegMode]);

  if (top10Dishes.length === 0) {
    return null;
  }

  const getCartQty = (dishId: string): number => {
    const found = cartItems.find((c) => c.id === dishId);
    return found ? Number(found.quantity || 0) : 0;
  };

  return (
    <View style={styles.sectionContainer}>
      {/* Shining sunburst rays & warm golden aura radiating from behind the 3D pedestal */}
      <View style={styles.glowBackdrop} pointerEvents="none">
        <Svg width={SCREEN_WIDTH} height={BURST_H}>
          <Defs>
            <RadialGradient
              id="myquroTop10Glow"
              gradientUnits="userSpaceOnUse"
              cx={BURST_CX}
              cy={BURST_CY}
              r={165 * SCALE}
            >
              <Stop offset="0%" stopColor="#FDE08D" stopOpacity="0.34" />
              <Stop offset="42%" stopColor="#DEA430" stopOpacity="0.16" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient
              id="myquroSunburstGrad"
              gradientUnits="userSpaceOnUse"
              cx={BURST_CX}
              cy={BURST_CY}
              r={BURST_R * 0.85}
            >
              <Stop offset="0%" stopColor="#FDE08D" stopOpacity="0.32" />
              <Stop offset="38%" stopColor="#DEA430" stopOpacity="0.15" />
              <Stop offset="72%" stopColor="#B87A14" stopOpacity="0.04" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle
            cx={BURST_CX}
            cy={BURST_CY}
            r={165 * SCALE}
            fill="url(#myquroTop10Glow)"
          />
          {SUNBURST_PATHS.map((d, rayIdx) => (
            <Path key={rayIdx} d={d} fill="url(#myquroSunburstGrad)" />
          ))}
        </Svg>
      </View>

      {/* Curved / Arched "MYQURO TOP 10" 3D Gold-Outlined Title (Separate left/right arcs so iOS/Android never overlap) */}
      <View style={styles.archedHeaderWrap} pointerEvents="none">
        <Svg width={SCREEN_WIDTH} height={68 * SCALE} viewBox="0 0 360 68">
          <Defs>
            {/* Symmetric centered arch split cleanly into left (MYQURO) and right (TOP 10) + 3px shadow paths */}
            <Path id="arcMyquro" d="M 60 49 Q 122 33 184 33" fill="none" />
            <Path id="arcTop10" d="M 190 33 Q 252 33 312 49" fill="none" />
            <Path id="arcMyquroShadow" d="M 60 52 Q 122 36 184 36" fill="none" />
            <Path id="arcTop10Shadow" d="M 190 36 Q 252 36 312 52" fill="none" />
          </Defs>

          {/* 3D bottom drop-shadow layer */}
          <SvgText
            fill="#1D1403"
            stroke="#1D1403"
            strokeWidth="8"
            strokeLinejoin="round"
            fontSize="27"
            fontWeight="900"
            letterSpacing="0.6"
          >
            <TextPath href="#arcMyquroShadow">MYQURO</TextPath>
          </SvgText>
          <SvgText
            fill="#1D1403"
            stroke="#1D1403"
            strokeWidth="8"
            strokeLinejoin="round"
            fontSize="27"
            fontWeight="900"
            letterSpacing="0.6"
          >
            <TextPath href="#arcTop10Shadow">TOP 10</TextPath>
          </SvgText>

          {/* Crisp dark-bronze outline */}
          <SvgText
            fill="#4A3006"
            stroke="#4A3006"
            strokeWidth="6"
            strokeLinejoin="round"
            fontSize="27"
            fontWeight="900"
            letterSpacing="0.6"
          >
            <TextPath href="#arcMyquro">MYQURO</TextPath>
          </SvgText>
          <SvgText
            fill="#4A3006"
            stroke="#4A3006"
            strokeWidth="6"
            strokeLinejoin="round"
            fontSize="27"
            fontWeight="900"
            letterSpacing="0.6"
          >
            <TextPath href="#arcTop10">TOP 10</TextPath>
          </SvgText>

          {/* Main foreground fill */}
          <SvgText
            fill="#FFFFFF"
            fontSize="27"
            fontWeight="900"
            letterSpacing="0.6"
          >
            <TextPath href="#arcMyquro">MYQURO</TextPath>
          </SvgText>
          <SvgText
            fill="#F5C451"
            fontSize="27"
            fontWeight="900"
            letterSpacing="0.6"
          >
            <TextPath href="#arcTop10">TOP 10</TextPath>
          </SvgText>
        </Svg>
      </View>

      {/* Horizontal Snapping 3D Perspective Carousel */}
      <Animated.FlatList
        data={top10Dishes}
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
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
        renderItem={({ item, index }) => {
          const inputRange = [
            (index - 1) * ITEM_WIDTH,
            index * ITEM_WIDTH,
            (index + 1) * ITEM_WIDTH,
          ];

          const scale = scrollX.interpolate({
            inputRange,
            outputRange: [0.78, 1, 0.78],
            extrapolate: 'clamp',
          });

          const translateY = scrollX.interpolate({
            inputRange,
            outputRange: [10, 0, 10],
            extrapolate: 'clamp',
          });

          const discOpacity = scrollX.interpolate({
            inputRange,
            outputRange: [0.82, 1, 0.82],
            extrapolate: 'clamp',
          });

          const detailsOpacity = scrollX.interpolate({
            inputRange,
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
          });

          const qty = getCartQty(item.id);
          const gradId = `goldPuckTop_${index}`;
          const plateGradId = `ivoryPlateRim_${index}`;

          return (
            <View style={styles.slideContainer}>
              {/* 3D Tilted Elliptical Gold Pedestal + Ceramic Plate + Dish + #Rank */}
              <Animated.View
                style={[
                  styles.pedestalWrapper,
                  {
                    opacity: discOpacity,
                    transform: [{ scale }, { translateY }],
                  },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.94}
                  onPress={() => onSelectRestaurant(item.restaurantId)}
                  style={styles.pedestalTouch}
                >
                  <Svg
                    width={PUCK_W}
                    height={PUCK_H}
                    viewBox="0 0 244 146"
                    style={styles.puckSvg}
                  >
                    <Defs>
                      <LinearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
                        <Stop offset="0%" stopColor="#F5C451" />
                        <Stop offset="55%" stopColor="#DEA430" />
                        <Stop offset="100%" stopColor="#B07615" />
                      </LinearGradient>
                      <LinearGradient id={plateGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                        <Stop offset="0%" stopColor="#FFFFFF" />
                        <Stop offset="85%" stopColor="#FAF6EE" />
                        <Stop offset="100%" stopColor="#E5D9BF" />
                      </LinearGradient>
                    </Defs>

                    {/* Soft ambient ground shadow */}
                    <Ellipse
                      cx="122"
                      cy="90"
                      rx="116"
                      ry="48"
                      fill="#000000"
                      opacity="0.65"
                    />

                    {/* 3D Cylinder Extruded Bottom Bronze-Gold Edge */}
                    <Ellipse cx="122" cy="81" rx="116" ry="50" fill="#5C3D07" />
                    <Rect x="6" y="71" width="232" height="10" fill="#5C3D07" />

                    {/* Top Radiant Gold Elliptical Pedestal */}
                    <Ellipse
                      cx="122"
                      cy="71"
                      rx="116"
                      ry="50"
                      fill={`url(#${gradId})`}
                      stroke="#FDE08D"
                      strokeWidth="1.5"
                    />

                    {/* Halftone Dot Rings across the gold disc */}
                    <Ellipse
                      cx="122"
                      cy="71"
                      rx="108"
                      ry="45"
                      fill="none"
                      stroke="#6E4808"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeDasharray="0.1 8.5"
                      opacity="0.45"
                    />
                    <Ellipse
                      cx="122"
                      cy="71"
                      rx="99"
                      ry="40"
                      fill="none"
                      stroke="#6E4808"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeDasharray="0.1 8"
                      opacity="0.38"
                    />
                    <Ellipse
                      cx="122"
                      cy="71"
                      rx="90"
                      ry="35"
                      fill="none"
                      stroke="#6E4808"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray="0.1 7.5"
                      opacity="0.30"
                    />

                    {/* Cast shadow of white ceramic plate onto gold surface */}
                    <Ellipse
                      cx="122"
                      cy="74"
                      rx="84"
                      ry="35"
                      fill="#3D2703"
                      opacity="0.45"
                    />

                    {/* 3D Ceramic Plate Bottom Rim */}
                    <Ellipse cx="122" cy="70" rx="81" ry="33" fill="#D6C7A9" />

                    {/* 3D Warm Ivory Ceramic Plate Face */}
                    <Ellipse
                      cx="122"
                      cy="66"
                      rx="81"
                      ry="32"
                      fill={`url(#${plateGradId})`}
                    />

                    {/* Recessed Plate Inner Well */}
                    <Ellipse
                      cx="122"
                      cy="66"
                      rx="67"
                      ry="25"
                      fill="#FFFDF9"
                      stroke="#E8DFCE"
                      strokeWidth="1.2"
                    />

                    {/* Overlapping Curved Obsidian & Gold Banner for #Rank */}
                    <Path
                      d="M 86 112 Q 122 117 158 112 L 152 135 Q 122 141 92 135 Z"
                      fill="#161209"
                      stroke="#DEA430"
                      strokeWidth="1.6"
                    />
                  </Svg>

                  {/* Rank Number inside the curved shield banner */}
                  <View style={styles.rankTextOverlay} pointerEvents="none">
                    <Text style={styles.rankBadgeText}>#{index + 1}</Text>
                  </View>
                </TouchableOpacity>
              </Animated.View>

              {/* Dish Metadata & Tactile 3D Gold-Accented ADD Button */}
              <Animated.View style={[styles.detailsBox, { opacity: detailsOpacity }]}>
                {/* Row 1: Veg Box + Serves 1 + Clock + Mins */}
                <View style={styles.metaRow}>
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
                  <Text style={styles.metaText}>{item.servesLabel}</Text>
                  <Clock size={12 * SCALE} color="#A5822B" style={styles.clockIcon} />
                  <Text style={styles.metaText}>{item.deliveryTime} mins</Text>
                </View>

                {/* Row 2: Price */}
                <Text style={styles.priceText}>₹{item.price}</Text>

                {/* Row 3: Dish Name */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => onSelectRestaurant(item.restaurantId)}
                >
                  <Text style={styles.dishNameText} numberOfLines={2}>
                    {item.name}
                  </Text>
                </TouchableOpacity>

                {/* Row 4: Bestseller / Restaurant Tag */}
                {item.isBestseller ? (
                  <View style={styles.bestsellerRow}>
                    <Star size={12 * SCALE} color="#DEA430" fill="#DEA430" />
                    <Text style={styles.bestsellerText}>Bestseller</Text>
                  </View>
                ) : (
                  <Text style={styles.restaurantSubText} numberOfLines={1}>
                    {item.restaurantName}
                  </Text>
                )}

                {/* Row 5: Wide 3D Tactile ADD / Stepper Button matching MyQuro Gold Theme */}
                {qty === 0 ? (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() =>
                      onAddToCart({
                        id: item.id,
                        name: item.name,
                        price: item.price,
                        quantity: 1,
                        image: item.image,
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
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  sectionContainer: {
    marginTop: 12 * SCALE,
    marginBottom: 8 * SCALE,
    paddingTop: 4 * SCALE,
    paddingBottom: 14 * SCALE,
    position: 'relative',
    overflow: 'hidden',
  },
  glowBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  archedHeaderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2 * SCALE,
  },
  slideContainer: {
    width: ITEM_WIDTH,
    alignItems: 'center',
  },
  pedestalWrapper: {
    width: PUCK_W,
    height: PUCK_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pedestalTouch: {
    width: PUCK_W,
    height: PUCK_H,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  puckSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  rankTextOverlay: {
    position: 'absolute',
    top: Math.round(114 * SCALE),
    height: Math.round(25 * SCALE),
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    color: '#F5C451',
    fontSize: 15.5 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.5,
    textShadowColor: '#000000',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  detailsBox: {
    width: '100%',
    alignItems: 'center',
    marginTop: 6 * SCALE,
    paddingHorizontal: 8 * SCALE,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5 * SCALE,
  },
  dietBox: {
    width: 13 * SCALE,
    height: 13 * SCALE,
    borderRadius: 3 * SCALE,
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietDot: {
    width: 6 * SCALE,
    height: 6 * SCALE,
    borderRadius: 3 * SCALE,
  },
  clockIcon: {
    marginLeft: 5 * SCALE,
  },
  metaText: {
    color: '#D4D4D8',
    fontSize: 12 * SCALE,
    fontFamily: 'Urbanist-Medium',
    fontWeight: '500',
  },
  priceText: {
    color: '#FFFFFF',
    fontSize: 19 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '800',
    marginTop: 3 * SCALE,
  },
  dishNameText: {
    color: '#F3F4F6',
    fontSize: 15 * SCALE,
    fontFamily: 'Urbanist-SemiBold',
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 1 * SCALE,
  },
  bestsellerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
    marginTop: 4 * SCALE,
  },
  bestsellerText: {
    color: '#F5C451',
    fontSize: 12.5 * SCALE,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
  },
  restaurantSubText: {
    color: '#9CA3AF',
    fontSize: 12 * SCALE,
    fontFamily: 'Urbanist-Medium',
    fontWeight: '500',
    marginTop: 4 * SCALE,
  },
  addBtnOuter: {
    width: Math.round(188 * SCALE),
    height: Math.round(45 * SCALE),
    marginTop: 11 * SCALE,
    position: 'relative',
  },
  addBtnShadowLip: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: Math.round(40 * SCALE),
    borderRadius: 12 * SCALE,
    backgroundColor: '#8A5C0C',
  },
  addBtnFace: {
    width: '100%',
    height: Math.round(40 * SCALE),
    borderRadius: 12 * SCALE,
    backgroundColor: '#14110A',
    borderWidth: 1.5,
    borderColor: '#DEA430',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#F5C451',
    fontSize: 15.5 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  stepperFace: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14 * SCALE,
  },
  stepperHit: {
    padding: 6 * SCALE,
  },
  stepperQtyText: {
    color: '#F5C451',
    fontSize: 15.5 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
  },
});
