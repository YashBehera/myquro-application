/**
 * RestaurantDetailScreen.tsx — MyQuro Customer App
 * 
 * 100% Dynamic & Pixel-Perfect Implementation matching Figma Nodes:
 * - 3026:889 (Restaurant Details Screen Top & Cards)
 * - 3026:989 (Continuation: 99 Store & Recommended Grids)
 * - 3027:1105 (Dish Customization Pop-up Modal with Mascot & Variants)
 * - 3027:1416 ("People usually pair this with" 2x2 Grid & Sticky "View Cart" Bar)
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { notifyCustomer } from '../utils/notify';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  ScrollView,
  type ScrollViewInstance,
  TouchableOpacity,
  Image,
  Dimensions,
  Platform,
  Modal,
  ActivityIndicator,
  Alert,
  ToastAndroid,
  Clipboard,
  StatusBar,
  Animated,
  Easing,
} from 'react-native';
import Svg, { Line, Path, Circle, Rect } from 'react-native-svg';
import {
  Heart,
  MoreVertical,
  Search,
  Mic,
  Plus,
  Minus,
  X,
  Check,
  CheckCircle2,
  Share2,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Bike,
  MapPin,
  Sparkles,
  Award,
  Utensils,
  ChevronRight,
  Info,
  AlertTriangle,
} from 'lucide-react-native';
import {
  checkCustomerServiceability,
  isKitchenOffline,
  formatOfflineReopenMessage,
  MAX_DELIVERY_RADIUS_KM,
  ABSOLUTE_MAX_CITY_RADIUS_KM,
  WARN_DISTANCE_THRESHOLD_KM,
} from '../utils/serviceability';
import { formatRatingCount } from '../utils/ratingFormat';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useViewModel } from '../state/MainViewModel';
import { Restaurant } from '../types';
import { BACKEND_URL } from '../config';
import { io } from 'socket.io-client';
import { CheckoutScreen, SimFoodItem, SimCartItem } from './CheckoutScreen';
import { RestaurantRepository } from '../data/RestaurantRepository';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SCALE,
  scale,
  moderateScale,
  isTablet,
  isSmallDevice,
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
  MAX_CONTENT_WIDTH,
  getSafeTopPadding,
  getSafeBottomPadding,
} from '../utils/responsive';

// ─── Figma Node 3026:889 Assets ───────────────────────────────────────────────
const imgImage22      = require('../assets/restaurant_detail/figma/imgImage22.png'); // Back Arrow Chevron
const imgImage21      = require('../assets/restaurant_detail/figma/imgImage21.png'); // User Profile Circle Badge
const imgImage20      = require('../assets/restaurant_detail/figma/imgImage20.png'); // 3-Dots More Vertical
const imgImage19      = require('../assets/restaurant_detail/figma/imgImage19.png'); // My Quro Seal Shield
const imgImage18      = require('../assets/restaurant_detail/figma/imgImage18.png'); // Green Star Icon
const imgImage17      = require('../assets/restaurant_detail/figma/imgImage17.png'); // Down Arrow Chevron
const imgBackground9  = require('../assets/restaurant_detail/figma/imgBackground9.png');  // Separator 1
const imgBackground8  = require('../assets/restaurant_detail/figma/imgBackground8.png');  // Starburst % Badge
const imgBackground7  = require('../assets/restaurant_detail/figma/imgBackground7.png');  // Dot 1
const imgBackground6  = require('../assets/restaurant_detail/figma/imgBackground6.png');  // Dot 2
const imgBackground5  = require('../assets/restaurant_detail/figma/imgBackground5.png');  // Dot 3
const imgBackground4  = require('../assets/restaurant_detail/figma/imgBackground4.png');  // Dot 4
const imgBackground3  = require('../assets/restaurant_detail/figma/imgBackground3.png');  // Separator 2
const imgImage16      = require('../assets/restaurant_detail/figma/imgImage16.png'); // Scooter Graphic
const imgImage15      = require('../assets/restaurant_detail/figma/imgImage15.png'); // Search Glass
const imgBackground2  = require('../assets/restaurant_detail/figma/imgBackground2.png');  // Search divider
const quroBadgeImg     = require('../assets/images/quro_badge.png');                        // QURO Gold Badge
const imgImage14      = require('../assets/restaurant_detail/figma/imgImage14.png'); // Yellow Mic
const imgImage13      = require('../assets/restaurant_detail/figma/imgImage13.png'); // VEG Green Dot
const imgImage12      = require('../assets/restaurant_detail/figma/imgImage12.png'); // NON-VEG Red Triangle
const imgImage11      = require('../assets/restaurant_detail/figma/imgImage11.png'); // EatRight Heart
const imgBackground1  = require('../assets/restaurant_detail/figma/imgBackground1.png');  // Separator 3
const imgImage10      = require('../assets/restaurant_detail/figma/imgImage10.png'); // Right Chevron (View all >)
const imgImage9       = require('../assets/restaurant_detail/figma/imgImage9.png');  // Veg Icon (Dal Makhani)
const imgImage8       = require('../assets/restaurant_detail/figma/imgImage8.png');  // Dish: Dal Makhani Meal Box
const imgImage7       = require('../assets/restaurant_detail/figma/imgImage7.png');  // Non-Veg Icon (Butter Chicken)
const imgImage6       = require('../assets/restaurant_detail/figma/imgImage6.png');  // Dish: Butter Chicken Meal Box
const imgBackground   = require('../assets/restaurant_detail/figma/imgBackground.png');   // Separator 4
const imgImage5       = require('../assets/restaurant_detail/figma/imgImage5.png');  // 99 Store Graphic Badge
const imgImage4       = require('../assets/restaurant_detail/figma/imgImage4.png');  // Tag/Ticket Graphic
const imgImage3       = require('../assets/restaurant_detail/figma/imgImage3.png');  // ITEMS Bag Icon
const imgImage2       = require('../assets/restaurant_detail/figma/imgImage2.png');  // Right Arrow

// ─── Figma Node 3026:989 Continuation Assets ──────────────────────────────────
const contImg22       = require('../assets/restaurant_detail/figma_cont/contImg22.png'); // 99 Store Badge (Large)
const contImg20       = require('../assets/restaurant_detail/figma_cont/contImg20.png'); // Ticket icon
const contImg19       = require('../assets/restaurant_detail/figma_cont/contImg19.png'); // Veg Green Icon
const contImg18       = require('../assets/restaurant_detail/figma_cont/contImg18.png'); // Photo: Bhalla Papdi Chaat
const contImg17       = require('../assets/restaurant_detail/figma_cont/contImg17.png'); // Star Bestseller Icon
const contImg16       = require('../assets/restaurant_detail/figma_cont/contImg16.png'); // Star rating icon
const contImg15       = require('../assets/restaurant_detail/figma_cont/contImg15.png'); // Non-Veg Red Icon
const contImg14       = require('../assets/restaurant_detail/figma_cont/contImg14.png'); // Photo: Butter Chicken Roll
const contImg13       = require('../assets/restaurant_detail/figma_cont/contImg13.png'); // Non-Veg Triangle Icon
const contImg12       = require('../assets/restaurant_detail/figma_cont/contImg12.png'); // Star rating icon
const contImg10       = require('../assets/restaurant_detail/figma_cont/contImg10.png'); // Veg Green Icon
const contImg9        = require('../assets/restaurant_detail/figma_cont/contImg9.png');  // Photo: Paneer Lababdar
const contImg8        = require('../assets/restaurant_detail/figma_cont/contImg8.png');  // Star rating icon
const contImg6        = require('../assets/restaurant_detail/figma_cont/contImg6.png');  // Veg Green Icon
const contImg4        = require('../assets/restaurant_detail/figma_cont/contImg4.png');  // Photo: Pao Bhaji
const contImg1        = require('../assets/restaurant_detail/figma_cont/contImg1.png');  // Star rating icon

// ─── Figma Node 3027:1105 Customization Modal Assets ──────────────────────────
const modalMascot       = require('../assets/restaurant_detail/customization_modal/modalMascot.png');       // Rabbit Mascot Character
const modalClose        = require('../assets/restaurant_detail/customization_modal/modalClose.png');        // Gold Close ✕
const modalRadioActive   = require('../assets/restaurant_detail/customization_modal/modalRadioActive.png');   // Radio Active
const modalRadioInactive = require('../assets/restaurant_detail/customization_modal/modalRadioInactive.png'); // Radio Inactive
const modalPlus         = require('../assets/restaurant_detail/customization_modal/modalPlus.png');         // Plus inside stepper
const modalMinus        = require('../assets/restaurant_detail/customization_modal/modalMinus.png');        // Minus inside stepper

// ─── Figma Node 3027:1416 Pairing & View Cart Assets ──────────────────────────
const viewCartChevron       = require('../assets/restaurant_detail/pair_and_cart/viewCartChevron.png');       // Right chevron in View Cart
const greenCheckmark        = require('../assets/restaurant_detail/pair_and_cart/greenCheckmark.png');        // Green Checkmark icon
const discountPercentBadge  = require('../assets/restaurant_detail/pair_and_cart/discountPercentBadge.png');  // Discount (%) circle badge
const dishGarlicNaan        = require('../assets/restaurant_detail/pair_and_cart/dishGarlicNaan.png');        // Garlic Naan photo
const dishChickenTikka      = require('../assets/restaurant_detail/pair_and_cart/dishChickenTikka.png');      // Chicken Tikka photo
const dishButterNaan        = require('../assets/restaurant_detail/pair_and_cart/dishButterNaan.png');        // Butter Naan photo
const dishLacchaParantha    = require('../assets/restaurant_detail/pair_and_cart/dishLacchaParantha.png');    // Laccha Parantha photo
const pairAccordionChevron  = require('../assets/restaurant_detail/pair_and_cart/pairAccordionChevron.png');  // Up Chevron
const plusIconSmall         = require('../assets/restaurant_detail/pair_and_cart/plusIconSmall.png');         // Plus button
const starGreenSmall        = require('../assets/restaurant_detail/pair_and_cart/starGreenSmall.png');        // Star rating icon

const PENDULUM_SAMPLES = 48;
const PENDULUM_INPUT_RANGE = Array.from(
  { length: PENDULUM_SAMPLES + 1 },
  (_, i) => i / PENDULUM_SAMPLES
);
const PENDULUM_OUTPUT_RANGE = PENDULUM_INPUT_RANGE.map(
  (t) => `${(Math.sin(t * Math.PI * 2) * 5.2).toFixed(3)}deg`
);
const SIGN_STRING_HEIGHT = 24 * SCALE;
const SIGN_BOARD_HEIGHT = 50 * SCALE;
const SIGN_ASSEMBLY_HALF_HEIGHT = (SIGN_STRING_HEIGHT + SIGN_BOARD_HEIGHT) / 2;

const OscillatingClosedSign = React.memo(() => {
  const phase = useRef(new Animated.Value(0)).current;

  const swingRotation = useMemo(
    () =>
      phase.interpolate({
        inputRange: PENDULUM_INPUT_RANGE,
        outputRange: PENDULUM_OUTPUT_RANGE,
      }),
    [phase]
  );

  useEffect(() => {
    phase.setValue(0);
    // Single native-driven linear timing loop avoids JS-bridge sequence restart hiccups
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: 2800,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [phase]);

  return (
    <View style={styles.hangingClosedWrapper} pointerEvents="none">
      <View style={styles.hangingNailDot} />
      <Animated.View
        renderToHardwareTextureAndroid
        style={[
          styles.hangingSwingAssembly,
          {
            transform: [
              { translateY: -SIGN_ASSEMBLY_HALF_HEIGHT },
              { rotate: swingRotation },
              { translateY: SIGN_ASSEMBLY_HALF_HEIGHT },
            ],
          },
        ]}
      >
        <Svg width={136 * SCALE} height={SIGN_STRING_HEIGHT}>
          <Line
            x1={68 * SCALE}
            y1={0}
            x2={26 * SCALE}
            y2={SIGN_STRING_HEIGHT}
            stroke="#A1A1AA"
            strokeWidth={1.6}
          />
          <Line
            x1={68 * SCALE}
            y1={0}
            x2={110 * SCALE}
            y2={SIGN_STRING_HEIGHT}
            stroke="#A1A1AA"
            strokeWidth={1.6}
          />
        </Svg>
        <View style={styles.closedBoardOuter}>
          <View style={styles.closedBoardInner}>
            <Text style={styles.closedBoardCurrentlyText}>Currently</Text>
            <Text style={styles.closedBoardClosedText}>CLOSED</Text>
          </View>
        </View>
      </Animated.View>
    </View>
  );
});

interface RestaurantDetailScreenProps {
  restaurantId: string | null;
  onBack: () => void;
  initialActiveOrderId?: string | null;
  initialAutoOpenCheckout?: boolean;
  initialSearchQuery?: string;
  targetDishName?: string;
  initialDiet?: 'all' | 'veg' | 'nonveg' | 'eatright';
  onNavigateToTracking?: (orderId: string) => void;
  onNavigateToCheckout?: (cartItems: SimCartItem[], restaurantId: string) => void;
  navigation?: any;
}

interface DishAddon {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
  tag?: string;
}

interface PairingItem {
  id: string;
  name: string;
  price: number;
  rating: number;
  ratingCount: number;
  isVeg: boolean;
  image: any;
}

const parseIsVeg = (item: any): boolean => {
  if (item.isVeg !== undefined && item.isVeg !== null) {
    if (typeof item.isVeg === 'boolean') return item.isVeg;
    if (typeof item.isVeg === 'string') return item.isVeg.toLowerCase() === 'true' || item.isVeg === '1' || item.isVeg.toLowerCase() === 'veg';
    if (typeof item.isVeg === 'number') return item.isVeg === 1;
  }
  if (item.is_veg !== undefined && item.is_veg !== null) {
    if (typeof item.is_veg === 'boolean') return item.is_veg;
    if (typeof item.is_veg === 'string') return item.is_veg.toLowerCase() === 'true' || item.is_veg === '1' || item.is_veg.toLowerCase() === 'veg';
    if (typeof item.is_veg === 'number') return item.is_veg === 1;
  }
  if (item.foodType) {
    return item.foodType.toLowerCase() === 'veg';
  }
  if (item.type) {
    return item.type.toLowerCase() === 'veg';
  }
  const nonVegKeywords = /chicken|mutton|fish|prawn|prawns|egg|eggs|crab|meat|beef|pork|non-?veg|wings|keema|gosht|tandoori chicken|butter chicken|tikka chicken|biryani.*(chicken|mutton)|salmon|tuna|lamb|bacon|pepperoni|seekh/i;
  const nameDesc = `${item.name || ''} ${item.description || ''} ${item.category || ''}`;
  if (nonVegKeywords.test(nameDesc)) {
    return false;
  }
  return true;
};

const parseIsEatRight = (item: any): boolean => {
  if (item.isEatRight !== undefined && item.isEatRight !== null) {
    if (typeof item.isEatRight === 'boolean') return item.isEatRight;
    if (typeof item.isEatRight === 'string') return item.isEatRight.toLowerCase() === 'true' || item.isEatRight === '1';
    if (typeof item.isEatRight === 'number') return item.isEatRight === 1;
  }
  if (item.is_eat_right !== undefined && item.is_eat_right !== null) {
    if (typeof item.is_eat_right === 'boolean') return item.is_eat_right;
    if (typeof item.is_eat_right === 'string') return item.is_eat_right.toLowerCase() === 'true' || item.is_eat_right === '1';
    if (typeof item.is_eat_right === 'number') return item.is_eat_right === 1;
  }
  const healthyKeywords = /salad|sprout|oats|quinoa|fruit|green|keto|healthy|diet|soup|protein|boiled|grilled|steamed|avocado|juice|smoothie|roti|curd/i;
  const nameDesc = `${item.name || ''} ${item.description || ''} ${item.category || ''}`;
  return healthyKeywords.test(nameDesc) || (item.rating >= 4.5 && (item.price || 0) <= 250);
};

export const RestaurantDetailScreen: React.FC<RestaurantDetailScreenProps> = ({
  restaurantId,
  onBack,
  initialActiveOrderId,
  initialAutoOpenCheckout,
  initialSearchQuery,
  targetDishName,
  initialDiet,
  onNavigateToTracking,
  onNavigateToCheckout,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const {
    allRestaurants,
    restaurantsList,
    authState,
    cartItems,
    syncCartItems,
    toggleFavourite,
    favouriteRestaurantsList,
    currentLocation,
    foodItems: globalFoodItems = [],
    isVegMode,
  } = useViewModel();

  // Dynamic Restaurant Resolution with backend fetch fallback
  const [fetchedRestaurant, setFetchedRestaurant] = useState<Restaurant | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    const list = (allRestaurants && allRestaurants.length > 0) ? allRestaurants : (restaurantsList || []);
    const matched = list.find((r: Restaurant) => r.id === restaurantId);
    if (!matched) {
      fetch(`${BACKEND_URL}/api/restaurants`)
        .then(res => res.json())
        .then(data => {
          const rest = (data.restaurants || []).find((r: any) => r.id === restaurantId);
          if (rest) {
            setFetchedRestaurant({
              id: rest.id,
              name: rest.restaurantName,
              description: rest.description || '',
              image: rest.restaurantBanner || 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=600&auto=format&fit=crop&q=60',
              rating: Number(rest.rating || 0) > 0 ? Number(Number(rest.rating).toFixed(1)) : 0,
              reviewCount: Number(rest.ratingCount || 0),
              cuisine: Array.isArray(rest.cuisine) ? rest.cuisine.join(', ') : (rest.cuisine || rest.restaurantType || 'Multi-Cuisine'),
              category: rest.restaurantType || 'Gourmet',
              dishesCategory: 'Specials',
              city: rest.city || '',
              isFavourite: false,
              phone: rest.phoneNumber || '',
              email: rest.email || '',
              address: rest.restaurantAddress || '',
              isOpen: Boolean(rest.isOpen),
              isClosed: !rest.isOpen,
              closedReason: rest.isOpen ? '' : 'Currently offline • Should be back soon',
              restaurantStatus: rest.restaurantStatus,
              snoozedUntil: rest.snoozedUntil ?? null,
              autoPausedUntil: rest.autoPausedUntil ?? null,
              latitude: rest.latitude ? Number(rest.latitude) : undefined,
              longitude: rest.longitude ? Number(rest.longitude) : undefined,
            });
          }
        })
        .catch(() => {});
    }
  }, [restaurantId, allRestaurants, restaurantsList]);

  const restaurant = useMemo(() => {
    const list = (allRestaurants && allRestaurants.length > 0) ? allRestaurants : (restaurantsList || []);
    const matched = list.find((r: Restaurant) => r.id === restaurantId);
    if (matched) return matched;
    if (fetchedRestaurant) return fetchedRestaurant;
    
    const repoMatch = restaurantId ? RestaurantRepository.getRestaurantById(restaurantId) : undefined;
    if (repoMatch) return repoMatch;

    return {
      id: restaurantId || '',
      name: 'Restaurant',
      rating: 0,
      reviewCount: 0,
      cuisine: 'Multi-Cuisine',
      category: 'Dining',
      address: '',
      deliveryTime: 30,
      distance: 2.0,
      image: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=600&auto=format&fit=crop&q=60',
      description: '',
      dishesCategory: 'Specials',
      city: '',
      isFavourite: false,
      phone: '',
      email: '',
    } as Restaurant;
  }, [allRestaurants, restaurantsList, restaurantId, fetchedRestaurant]);

  // Core Interactive States
  const [cart, setCart] = useState<SimCartItem[]>([]);
  const [foodItems, setFoodItems] = useState<SimFoodItem[]>([]);
  const [isMenuLoading, setIsMenuLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery || targetDishName || '');
  const [selectedDiet, setSelectedDiet] = useState<'all' | 'veg' | 'nonveg' | 'eatright'>(
    initialDiet || (isVegMode || restaurant.isPureVeg ? 'veg' : 'all')
  );
  const [isRatingsFilterActive, setIsRatingsFilterActive] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showCheckoutDrawer, setShowCheckoutDrawer] = useState(false);
  
  // Accordion expansion states
  const [is99StoreExpanded, setIs99StoreExpanded] = useState(true);
  const [isRecommendedExpanded, setIsRecommendedExpanded] = useState(true);
  const [isPairingExpanded, setIsPairingExpanded] = useState(true);

  // Customization Pop-up Modal States (Figma Node 3027:1105)
  const [selectedDishForCustomization, setSelectedDishForCustomization] = useState<SimFoodItem | null>(null);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number>(0);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [modalQuantity, setModalQuantity] = useState<number>(1);

  // Real database offers only (zero hardcoded promo fallbacks)
  const [currentOfferIndex, setCurrentOfferIndex] = useState(0);
  const [restaurantOffers, setRestaurantOffers] = useState<
    Array<{ title: string; code: string; badge: string; couponCode: string }>
  >([]);
  const offerFadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let active = true;
    const targetRestId = restaurant?.id;
    if (!targetRestId) {
      setRestaurantOffers([]);
      return;
    }
    fetch(`${BACKEND_URL}/api/offers/public/${targetRestId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data?.offers) ? data.offers : [];
        const mapped = list.map((o: any) => {
          const isPct = o.offerType === 'percentage';
          const val = Number(o.discountValue || 0);
          const minVal = Number(o.minOrderValue || 0);
          const title = isPct
            ? `${val}% OFF${o.maxDiscountAmount ? ` UPTO ₹${o.maxDiscountAmount}` : ''}`
            : `FLAT ₹${val} OFF`;
          const code = minVal > 0 ? `USE ${o.code} | ABOVE ₹${minVal}` : `USE ${o.code}`;
          return {
            title,
            code,
            badge: isPct ? '%' : '₹',
            couponCode: String(o.code || ''),
          };
        });
        setRestaurantOffers(mapped);
        setCurrentOfferIndex(0);
      })
      .catch(() => {
        if (active) setRestaurantOffers([]);
      });
    return () => {
      active = false;
    };
  }, [restaurant?.id]);

  // Touch handler to cycle to next offer with smooth animation
  const handleNextOffer = useCallback(() => {
    if (restaurantOffers.length === 0) return;
    Animated.sequence([
      Animated.timing(offerFadeAnim, {
        toValue: 0.3,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(offerFadeAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
    setCurrentOfferIndex(prev => (prev + 1) % restaurantOffers.length);
    const offer = restaurantOffers[(currentOfferIndex + 1) % restaurantOffers.length];
    if (Platform.OS === 'android' && offer) {
      ToastAndroid.show(`Coupon: ${offer.couponCode} (${offer.title})`, ToastAndroid.SHORT);
    }
  }, [offerFadeAnim, restaurantOffers, currentOfferIndex]);

  // Continuously rotate offers every 3.2 seconds when multiple exist
  useEffect(() => {
    if (restaurantOffers.length <= 1) return;
    const timer = setInterval(() => {
      Animated.sequence([
        Animated.timing(offerFadeAnim, {
          toValue: 0.2,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(offerFadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
      setCurrentOfferIndex(prev => (prev + 1) % restaurantOffers.length);
    }, 3200);

    return () => clearInterval(timer);
  }, [offerFadeAnim, restaurantOffers.length]);

  const scrollRef = useRef<ScrollViewInstance>(null);

  // Synchronize target dish search & auto-scroll into view
  useEffect(() => {
    const target = initialSearchQuery || targetDishName;
    if (target) {
      setSearchQuery(target);
      const timer = setTimeout(() => {
        scrollRef.current?.scrollTo({ y: 340, animated: true });
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [initialSearchQuery, targetDishName]);

  // When food items finish loading, ensure view is centered on the target dish
  useEffect(() => {
    const target = initialSearchQuery || targetDishName;
    if (target && !isMenuLoading && foodItems.length > 0) {
      const timer = setTimeout(() => {
        scrollRef.current?.scrollTo({ y: 340, animated: true });
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [isMenuLoading, foodItems.length, initialSearchQuery, targetDishName]);

  // Sync Cart from global ViewModel
  useEffect(() => {
    if (cartItems.length > 0 && cartItems[0].restaurantId === restaurantId) {
      const initialCart: SimCartItem[] = cartItems.map((item) => ({
        foodItem: {
          id: item.id,
          name: item.name,
          price: item.price,
          rating: (item as any).rating ? Number((item as any).rating) : 0,
          ratingCount: (item as any).ratingCount || 0,
          category: 'Dishes',
          isVeg: item.isVeg,
          isEatRight: false,
          image: item.image,
          description: item.description,
        },
        quantity: item.quantity,
        customization: item.customization || undefined,
      }));
      setCart(initialCart);
    } else {
      setCart([]);
    }
  }, [restaurantId]);

  // Push Cart Changes to ViewModel
  useEffect(() => {
    const mapped = cart.map((item) => ({
      id: item.foodItem.id,
      name: item.foodItem.name,
      price: item.foodItem.price,
      quantity: item.quantity,
      image: item.foodItem.image,
      isVeg: item.foodItem.isVeg,
      description: item.foodItem.description || '',
      restaurantId: restaurantId || '',
      restaurantName: restaurant.name || '',
      variantId: item.customization?.size?.id || null,
      customization: item.customization || undefined,
    }));

    const isDifferent = JSON.stringify(mapped) !== JSON.stringify(cartItems);

    if (isDifferent) {
      syncCartItems(mapped);
    }
  }, [cart]);

  // Dynamic Menu Loading: Backend with instant Repository fallback
  useEffect(() => {
    if (!restaurantId) return;

    const fetchMenu = async () => {
      setIsMenuLoading(true);
      const cacheKey = `@menu_${restaurantId}`;

      // 1. Check local cache
      try {
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) {
          const data = JSON.parse(cached);
          if (data.categories && data.categories.length > 0) {
            const mapped: SimFoodItem[] = [];
            data.categories.forEach((cat: any) => {
              (cat.items || []).forEach((item: any) => {
                const variantsList = item.variants || [];
                const price = variantsList.length > 0 ? variantsList[0].price / 100 : (item.price || 199);
                mapped.push({
                  id: item.id,
                  name: item.name,
                  price: price,
                  rating: Number(item.rating || 0) > 0 ? Number(Number(item.rating).toFixed(1)) : 0,
                  ratingCount: Number(item.ratingCount || item.rating_count || 0),
                  category: cat.name,
                  isVeg: parseIsVeg(item),
                  isEatRight: parseIsEatRight(item),
                  image: item.imageURL || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80',
                  description: item.description || 'Prepared with authentic hand-ground spices and fresh artisanal ingredients.',
                  mrp: Math.round(price * 1.25),
                  bestseller: item.bestseller || item.rating >= 4.4,
                  variants: variantsList,
                  isAvailable: item.isAvailable !== false && item.is_available !== false,
                });
              });
            });
            setFoodItems(mapped);
            setIsMenuLoading(false);
          }
        }
      } catch (err) {
        // Cache read pass
      }

      // 2. Fetch from Backend
      try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 10000);
        const res = await fetch(`${BACKEND_URL}/api/menus/${restaurantId}/menu`, { signal: controller.signal });
        clearTimeout(tid);

        if (res.ok) {
          const data = await res.json();
          if (data.categories && data.categories.length > 0) {
            const mapped: SimFoodItem[] = [];
            data.categories.forEach((cat: any) => {
              (cat.items || []).forEach((item: any) => {
                const variantsList = item.variants || [];
                const price = variantsList.length > 0 ? variantsList[0].price / 100 : (item.price || 199);
                mapped.push({
                  id: item.id,
                  name: item.name,
                  price: price,
                  rating: Number(item.rating || 0) > 0 ? Number(Number(item.rating).toFixed(1)) : 0,
                  ratingCount: Number(item.ratingCount || item.rating_count || 0),
                  category: cat.name,
                  isVeg: parseIsVeg(item),
                  isEatRight: parseIsEatRight(item),
                  image: item.imageURL || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80',
                  description: item.description || 'Prepared with authentic hand-ground spices and fresh artisanal ingredients.',
                  mrp: Math.round(price * 1.25),
                  bestseller: item.bestseller || item.rating >= 4.4,
                  variants: variantsList,
                  isAvailable: item.isAvailable !== false && item.is_available !== false,
                });
              });
            });
            setFoodItems(mapped);
            await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
          }
        } else {
          setFoodItems((prev) => {
            if (prev.length > 0) return prev;
            return globalFoodItems
              .filter((f) => String(f.restaurantId) === String(restaurantId))
              .map((f) => ({
                id: f.id,
                name: f.name,
                price: f.price || 199,
                rating: Number(f.rating || 0) > 0 ? Number(Number(f.rating).toFixed(1)) : 0,
                ratingCount: Number(f.ratingCount || f.rating_count || 0),
                category: f.categoryName || 'Dishes',
                isVeg: f.isVeg !== undefined ? f.isVeg : true,
                isEatRight: false,
                image: f.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600',
                description: f.description || '',
                mrp: Math.round((f.price || 199) * 1.25),
                bestseller: true,
                variants: [],
              }));
          });
        }
      } catch (err) {
        setFoodItems((prev) => {
          if (prev.length > 0) return prev;
          return globalFoodItems
            .filter((f) => String(f.restaurantId) === String(restaurantId))
            .map((f) => ({
              id: f.id,
              name: f.name,
              price: f.price || 199,
              rating: Number(f.rating || 0) > 0 ? Number(Number(f.rating).toFixed(1)) : 0,
              ratingCount: Number(f.ratingCount || f.rating_count || 0),
              category: f.categoryName || 'Dishes',
              isVeg: f.isVeg !== undefined ? f.isVeg : true,
              isEatRight: false,
              image: f.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600',
              description: f.description || '',
              mrp: Math.round((f.price || 199) * 1.25),
              bestseller: true,
              variants: [],
            }));
        });
      } finally {
        setIsMenuLoading(false);
      }
    };

    fetchMenu();

    // Real-time menu & stock sync (WebSocket + 8s silent poll fallback)
    let socket: any = null;
    AsyncStorage.getItem('sessionToken')
      .then((token) => {
        if (!token || !restaurantId) return;
        socket = io(BACKEND_URL, {
          transports: ['websocket'],
          auth: { sessionToken: token },
        });
        socket.on('connect', () => {
          socket.emit('join-restaurant', restaurantId);
        });
        socket.on('menu-item-availability', (payload: any) => {
          if (!payload?.itemId) return;
          setFoodItems((prev) =>
            prev.map((fi) =>
              String(fi.id) === String(payload.itemId)
                ? { ...fi, isAvailable: Boolean(payload.isAvailable) }
                : fi
            )
          );
        });
      })
      .catch(() => {});

    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/menus/${restaurantId}/menu`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.categories && data.categories.length > 0) {
          const mapped: SimFoodItem[] = [];
          data.categories.forEach((cat: any) => {
            (cat.items || []).forEach((item: any) => {
              const variantsList = item.variants || [];
              const price = variantsList.length > 0 ? variantsList[0].price / 100 : (item.price || 199);
              mapped.push({
                id: item.id,
                name: item.name,
                price,
                rating: Number(item.rating || 0) > 0 ? Number(Number(item.rating).toFixed(1)) : 0,
                ratingCount: Number(item.ratingCount || item.rating_count || 0),
                category: cat.name,
                isVeg: parseIsVeg(item),
                isEatRight: parseIsEatRight(item),
                image: item.imageURL || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80',
                description: item.description || 'Prepared with authentic hand-ground spices and fresh artisanal ingredients.',
                mrp: Math.round(price * 1.25),
                bestseller: item.bestseller || item.rating >= 4.4,
                variants: variantsList,
                isAvailable: item.isAvailable !== false && item.is_available !== false,
              });
            });
          });
          setFoodItems(mapped);
        }
      } catch {}
    }, 8000);

    return () => {
      clearInterval(pollInterval);
      if (socket) socket.disconnect();
    };
  }, [restaurantId]);

  // Cart operations
  const getQuantityInCart = (id: string) => {
    const found = cart.find((item) => item.foodItem.id === id);
    return found ? found.quantity : 0;
  };

  const isOfflineKitchen = useMemo(() => isKitchenOffline(restaurant), [restaurant]);
  const offlineReopenMessage = useMemo(
    () => (isOfflineKitchen ? formatOfflineReopenMessage(restaurant) : ''),
    [isOfflineKitchen, restaurant]
  );

  const userDeliveryAddr = currentLocation?.address || currentLocation?.label || '';
  const [showFarAwayWarningModal, setShowFarAwayWarningModal] = useState(false);

  const serviceability = useMemo(() => {
    return checkCustomerServiceability(
      restaurant,
      currentLocation?.latitude,
      currentLocation?.longitude,
      ABSOLUTE_MAX_CITY_RADIUS_KM,
      userDeliveryAddr,
      currentLocation?.city
    );
  }, [restaurant, currentLocation?.latitude, currentLocation?.longitude, userDeliveryAddr, currentLocation?.city]);

  // Open "Ordering from your far away favourite!" bottom sheet modal upon opening restaurant detail screen if distance >= 10km
  const hasShownFarAwayRef = useRef<string | null>(null);

  useEffect(() => {
    const dist = serviceability?.distanceKm ?? (typeof restaurant?.distance === 'number' ? restaurant.distance : null);
    if (restaurant?.id && dist && dist >= 10 && serviceability.isServiceable) {
      if (hasShownFarAwayRef.current !== restaurant.id) {
        hasShownFarAwayRef.current = restaurant.id;
        setShowFarAwayWarningModal(true);
      }
    }
  }, [restaurant?.id, serviceability?.distanceKm, serviceability?.isServiceable, restaurant?.distance]);

  const isOrderingBlocked = Boolean(
    !serviceability.isServiceable &&
      serviceability.code &&
      serviceability.code !== 'MISSING_DELIVERY_LOCATION'
  );

  // Trigger Customization Modal on ADD click (Figma Node 3027:1105)
  const handleOpenCustomization = (item: SimFoodItem) => {
    if (item.isAvailable === false) {
      notifyCustomer(`${item.name} is currently out of stock.`);
      return;
    }
    if (isOrderingBlocked) {
      notifyCustomer(serviceability.reason || `This restaurant cannot deliver to your location.`);
      return;
    }

    setSelectedDishForCustomization(item);
    setSelectedVariantIndex(0);
    setSelectedAddonIds([]);
    setModalQuantity(1);
  };

  const handleAddItemDirect = (item: SimFoodItem) => {
    if (item.isAvailable === false) {
      notifyCustomer(`${item.name} is currently out of stock.`);
      return;
    }
    if (isOrderingBlocked) {
      notifyCustomer(serviceability.reason || `This restaurant cannot deliver to your location.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.foodItem.id === item.id);
      if (existing) {
        return prev.map((c) => (c.foodItem.id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { foodItem: item, quantity: 1 }];
    });
    if (Platform.OS === 'android') {
      ToastAndroid.show(`Added ${item.name} to cart`, ToastAndroid.SHORT);
    }
  };

  const handleRemoveItem = (item: SimFoodItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.foodItem.id === item.id);
      if (existing && existing.quantity > 1) {
        return prev.map((c) => (c.foodItem.id === item.id ? { ...c, quantity: c.quantity - 1 } : c));
      }
      return prev.filter((c) => c.foodItem.id !== item.id);
    });
  };

  const isFav = useMemo(() => {
    return (favouriteRestaurantsList || []).some(
      (f: any) => f.id === restaurant.id || f.restaurantId === restaurant.id
    );
  }, [favouriteRestaurantsList, restaurant.id]);

  const handleToggleFav = () => {
    toggleFavourite(restaurant.id);
    if (Platform.OS === 'android') {
      ToastAndroid.show(
        isFav ? 'Removed from favorites' : `Added ${restaurant.name} to favorites`,
        ToastAndroid.SHORT
      );
    }
  };

  // Filtered Food Items List
  const filteredFoodItems = useMemo(() => {
    return foodItems.filter((item) => {
      // 1. Search Query
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim();
        const itemName = item.name.toLowerCase();
        const itemCat = item.category.toLowerCase();
        const directMatch = itemName.includes(q) || itemCat.includes(q);

        const words = q.split(/\s+/).filter((w) => w.length > 2);
        const wordMatch = words.length > 0 && words.some((w) => itemName.includes(w) || itemCat.includes(w));

        if (!directMatch && !wordMatch) {
          return false;
        }
      }
      // 2. Diet Filter
      if (selectedDiet === 'veg' && !item.isVeg) return false;
      if (selectedDiet === 'nonveg' && item.isVeg) return false;
      if (selectedDiet === 'eatright' && !item.isEatRight) return false;

      // 3. Ratings Filter
      if (isRatingsFilterActive && item.rating < 4.0) return false;

      return true;
    });
  }, [foodItems, searchQuery, selectedDiet, isRatingsFilterActive]);

  // Dynamic Top Picks Slice
  const dynamicTopPicks = useMemo(() => {
    if (filteredFoodItems.length === 0) return [];
    const list = filteredFoodItems.filter(f => f.bestseller || f.rating >= 4.5 || f.category.toLowerCase().includes('top'));
    return list.length > 0 ? list.slice(0, 6) : filteredFoodItems.slice(0, 4);
  }, [filteredFoodItems]);

  // Dynamic 99 Store Slice
  const dynamic99StoreItems = useMemo(() => {
    if (filteredFoodItems.length === 0) return [];
    const list = filteredFoodItems.filter(
      f => f.price <= 180 || f.category.toLowerCase().includes('99') || f.category.toLowerCase().includes('store') || f.category.toLowerCase().includes('snack') || f.category.toLowerCase().includes('roll')
    );
    return list.length > 0 ? list.slice(0, 4) : filteredFoodItems.slice(0, 2);
  }, [filteredFoodItems]);

  // Dynamic Recommended Slice
  const dynamicRecommendedItems = useMemo(() => {
    if (filteredFoodItems.length === 0) return [];
    const list = filteredFoodItems.filter(
      f => f.category.toLowerCase().includes('recommended') || f.rating >= 4.3 || f.bestseller
    );
    return list.length > 0 ? list.slice(0, 6) : filteredFoodItems.slice(0, 4);
  }, [filteredFoodItems]);

  // Dynamic Pairing Items derived from actual restaurant menu
  const dynamicPairingList: SimFoodItem[] = useMemo(() => {
    if (filteredFoodItems.length === 0) return [];
    const pairs = filteredFoodItems.filter(f =>
      /bread|roti|naan|paratha|drink|beverage|side|chaat|tikka|dessert|accompaniment|dip|sauce/i.test(f.category || '') ||
      /bread|roti|naan|paratha|coke|shake|chaat|tikka|kulcha|raita|chutney/i.test(f.name || '')
    );
    if (pairs.length >= 2) {
      return pairs.slice(0, 4);
    }
    return filteredFoodItems.slice(0, 4);
  }, [filteredFoodItems]);

  // Group items by category dynamically
  const menuCategories = useMemo(() => {
    const map = new Map<string, SimFoodItem[]>();
    filteredFoodItems.forEach((item) => {
      const cat = item.category || 'Specialties';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    });
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  }, [filteredFoodItems]);

  const totalCartCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  const totalCartPrice = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.foodItem.price * item.quantity, 0);
  }, [cart]);

  // Remaining for FLAT300 discount offer
  const remainingForFlat300 = useMemo(() => {
    return Math.max(0, 500 - totalCartPrice);
  }, [totalCartPrice]);

  // ── Customization Modal Derived Options (Dynamically from actual item and menu) ─────────────
  const currentVariants = useMemo(() => {
    if (!selectedDishForCustomization) return [];
    if (selectedDishForCustomization.variants && selectedDishForCustomization.variants.length > 0) {
      return selectedDishForCustomization.variants.map((v: any, idx: number) => ({
        id: v.id || `var_${idx}`,
        name: v.variantName || v.name || v.portionSize || 'Regular',
        price: typeof v.price === 'number' ? (v.price > 1000 ? Math.round(v.price / 100) : v.price) : selectedDishForCustomization.price,
        serves: v.portionSize || v.variantName || v.name || 'Regular',
      }));
    }
    return [
      {
        id: (selectedDishForCustomization as any).variantId || selectedDishForCustomization.id || 'default',
        name: 'Regular',
        price: selectedDishForCustomization.price,
        serves: 'Regular',
      },
    ];
  }, [selectedDishForCustomization]);

  const currentAddonsList: DishAddon[] = useMemo(() => {
    if (!selectedDishForCustomization) return [];
    return foodItems
      .filter(f => f.id !== selectedDishForCustomization.id)
      .slice(0, 4)
      .map(f => ({
        id: f.id,
        name: f.name,
        price: f.price,
        isVeg: f.isVeg,
        tag: f.bestseller ? 'Bestseller' : (f.rating >= 4.5 ? 'Chef Special' : undefined),
      }));
  }, [selectedDishForCustomization, foodItems]);

  const modalSelectedVariant = currentVariants[selectedVariantIndex] || currentVariants[0];

  const modalAddonsCost = useMemo(() => {
    return selectedAddonIds.reduce((sum, id) => {
      const match = currentAddonsList.find(a => a.id === id);
      return sum + (match ? match.price : 0);
    }, 0);
  }, [selectedAddonIds, currentAddonsList]);

  const modalSingleItemTotal = useMemo(() => {
    if (!modalSelectedVariant) return 0;
    return Math.round(modalSelectedVariant.price + modalAddonsCost);
  }, [modalSelectedVariant, modalAddonsCost]);

  const modalGrandTotal = useMemo(() => {
    return modalSingleItemTotal * modalQuantity;
  }, [modalSingleItemTotal, modalQuantity]);

  const handleToggleAddon = (id: string) => {
    setSelectedAddonIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter(item => item !== id);
      }
      if (prev.length >= 3) {
        if (Platform.OS === 'android') {
          ToastAndroid.show('You can select maximum 3 items', ToastAndroid.SHORT);
        }
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleConfirmCustomization = () => {
    if (!selectedDishForCustomization || !modalSelectedVariant) return;

    const extras = selectedAddonIds.map(id => {
      const match = currentAddonsList.find(a => a.id === id);
      return {
        name: match ? match.name : id,
        price: match ? Math.round(match.price) : 0,
        id,
      };
    });

    const customizedItem: SimCartItem = {
      foodItem: {
        ...selectedDishForCustomization,
        price: modalSingleItemTotal,
      },
      quantity: modalQuantity,
      customization: {
        size: {
          name: modalSelectedVariant.name,
          price: modalSelectedVariant.price,
          id: modalSelectedVariant.id,
        },
        extras: extras,
      },
    };

    setCart(prev => {
      return [...prev, customizedItem];
    });

    if (Platform.OS === 'android') {
      ToastAndroid.show(`Added ${selectedDishForCustomization.name} to cart`, ToastAndroid.SHORT);
    }

    setSelectedDishForCustomization(null);
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" translucent={false} />

      {/* ════════════════════════════════════════════════════════════════════════
          [1] TOP NAVIGATION BAR (Fixed at the very top)
          ════════════════════════════════════════════════════════════════════════ */}
      <View style={[styles.topNavBar, { paddingTop: getSafeTopPadding(insets.top, 6) }]}>
        <TouchableOpacity
          style={styles.navBackBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
          onPress={() => {
            if (onBack) onBack();
          }}
        >
          <Image source={imgImage22} style={styles.navBackImg} />
        </TouchableOpacity>

        <View style={styles.navRightActions}>
          <TouchableOpacity
            style={styles.navProfileBtn}
            activeOpacity={0.8}
            onPress={() => {
              if (Platform.OS === 'android') {
                ToastAndroid.show('MyQuro Gold Member Active', ToastAndroid.SHORT);
              }
            }}
          >
            <Image source={imgImage21} style={styles.navProfileImg} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navMoreBtn}
            activeOpacity={0.8}
            onPress={() => setShowMoreMenu(true)}
          >
            <Image source={imgImage20} style={styles.navMoreImg} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[1]}
      >
        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 0] MAIN RESTAURANT CARD CONTAINER (Scrolls away)
            ════════════════════════════════════════════════════════════════════════ */}
        <View>
          {/* Oscillating Hanging "Currently CLOSED" Sign — rendered strictly for offline kitchens */}
          {isOfflineKitchen && <OscillatingClosedSign />}

          <View style={[styles.mainCardContainer, isOfflineKitchen && styles.mainCardContainerOffline]}>
            {isOfflineKitchen ? (
              <View style={styles.offlineNoticeBlock}>
                <Text style={styles.offlineNoticeText}>{offlineReopenMessage}</Text>
              </View>
            ) : isOrderingBlocked ? (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                borderWidth: 1,
                borderColor: 'rgba(239, 68, 68, 0.45)',
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
              }}>
                <AlertTriangle size={16} color="#F87171" style={{ marginRight: 8 }} />
                <Text style={{ color: '#FCA5A5', fontSize: 12, fontWeight: '600', flex: 1 }}>
                  {serviceability.reason}
                </Text>
              </View>
            ) : null}
          {/* Card Header: Gourmet badge + Seal + Rating Badge */}
          <View style={styles.cardHeaderRow}>
            <View style={styles.gourmetSealWrap}>
              <Text style={styles.gourmetText}>
                {restaurant.category ? restaurant.category.toLowerCase() : 'gourmet'}
              </Text>
              <View style={styles.sealRow}>
                <Image source={imgImage19} style={styles.sealIcon} />
                <Text style={styles.sealText}>My Quro Seal</Text>
              </View>
              {(restaurant.isPureVeg || /pure\s*veg|vegetarian/i.test((restaurant as any).restaurantType || restaurant.category || '')) && (
                <View style={{ backgroundColor: '#051A0E', borderWidth: 1, borderColor: '#00A352', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 8 }}>
                  <Text style={{ color: '#00D06C', fontSize: 10 * SCALE, fontFamily: 'Urbanist-Bold' }}>PURE VEG</Text>
                </View>
              )}
            </View>

            <View style={styles.ratingColumn}>
              <View style={styles.ratingPill}>
                <Text style={styles.ratingNumber}>
                  {Number(restaurant.rating) > 0 ? Number(restaurant.rating).toFixed(1) : 'NEW'}
                </Text>
                {Number(restaurant.rating) > 0 && <Image source={imgImage18} style={styles.ratingStarImg} />}
              </View>
              <Text style={styles.ratingCountText}>
                {Number(restaurant.reviewCount) > 0
                  ? (Number(restaurant.reviewCount) >= 1000
                      ? `${formatRatingCount(restaurant.reviewCount)} ratings`
                      : `${Number(restaurant.reviewCount)} rating${Number(restaurant.reviewCount) > 1 ? 's' : ''}`)
                  : 'No ratings yet'}
              </Text>
            </View>
          </View>

          {/* Dynamic Restaurant Title */}
          <Text style={styles.restaurantTitle} numberOfLines={1}>
            {restaurant.name || 'Street Foods By Punjab Grill'}
          </Text>

          {/* Dynamic Delivery ETA & Location */}
          <TouchableOpacity
            style={styles.etaLocationRow}
            activeOpacity={0.8}
            onPress={() => {
              if (Platform.OS === 'android') {
                ToastAndroid.show(`${restaurant.address || restaurant.name}`, ToastAndroid.SHORT);
              }
            }}
          >
            <Text style={styles.etaLocationText}>
              {restaurant.deliveryTime || 35}–{(restaurant.deliveryTime || 35) + 5} mins • {restaurant.address?.split(',')[0] || restaurant.name}
            </Text>
            <Image source={imgImage17} style={styles.downChevronImg} />
          </TouchableOpacity>

          {/* Offer Banner Carousel Row (shown only when restaurant has active DB offers) */}
          {restaurantOffers.length > 0 && (
            <>
              <Image source={imgBackground9} style={styles.cardDividerImg} />

              <TouchableOpacity
                style={styles.offerBannerRow}
                activeOpacity={0.8}
                onPress={handleNextOffer}
              >
                <View style={styles.offerBadgeBox}>
                  <Image source={imgBackground8} style={styles.offerBadgeStarburst} />
                  <Text style={styles.offerBadgePercentText}>
                    {restaurantOffers[currentOfferIndex]?.badge || '%'}
                  </Text>
                </View>

                <Animated.View style={[styles.offerInfoCol, { opacity: offerFadeAnim }]}>
                  <Text style={styles.offerTitleText} numberOfLines={1}>
                    {restaurantOffers[currentOfferIndex]?.title}
                  </Text>
                  <Text style={styles.offerCouponCodeText} numberOfLines={1}>
                    {restaurantOffers[currentOfferIndex]?.code}
                  </Text>
                </Animated.View>

                <View style={styles.offerPaginationCol}>
                  <Text style={styles.offerPageCountText}>
                    {currentOfferIndex + 1}/{restaurantOffers.length}
                  </Text>
                  <View style={styles.offerDotsRow}>
                    {restaurantOffers.map((_, dotIdx) => (
                      <View
                        key={`offer-dot-${dotIdx}`}
                        style={[
                          styles.offerDotCustom,
                          dotIdx === currentOfferIndex && styles.offerDotCustomActive,
                        ]}
                      />
                    ))}
                  </View>
                </View>
              </TouchableOpacity>
            </>
          )}

          {/* Card Divider Line 2 */}
          <Image source={imgBackground3} style={styles.cardDividerImg} />

          {/* One Free Delivery Banner Row */}
          <View style={styles.oneFreeDeliveryRow}>
            <View style={styles.oneFreeLeft}>
              <Image source={imgImage16} style={styles.scooterIcon} />
              <Text style={styles.oneFreeText}>Free delivery on orders above ₹299 (&lt; 3 km)</Text>
            </View>

            <View style={styles.oneGoldBadge}>
              <Image source={quroBadgeImg} style={styles.quroDetailBadgeImg} resizeMode="contain" />
            </View>
          </View>
          </View>
        </View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 1] STICKY COMBINED SEARCH BAR & FILTER PILLS WRAPPER
            ════════════════════════════════════════════════════════════════════════ */}
        <View style={styles.stickySearchFilterWrapper}>
          {/* Search Dishes Input */}
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Image source={imgImage15} style={styles.searchGlassIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder={`Search in ${restaurant.name?.split(' ')[0] || 'Menu'}...`}
                placeholderTextColor="#505050"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{ marginRight: 8, padding: 2 }}
                >
                  <X size={16} color="#8E8A80" />
                </TouchableOpacity>
              )}
              <Image source={imgBackground2} style={styles.searchDividerImg} />
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  if (Platform.OS === 'android') {
                    ToastAndroid.show('Voice search ready — speak dish name', ToastAndroid.SHORT);
                  }
                }}
              >
                <Image source={imgImage14} style={styles.yellowMicIcon} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Filter Pills (VEG, NON-VEG, EatRight, Ratings 4.0+) */}
          <View style={styles.filterPillsRow}>
            {/* 1. VEG */}
            <TouchableOpacity
              style={[styles.filterPill, selectedDiet === 'veg' && styles.filterPillActive]}
              activeOpacity={0.85}
              onPress={() => setSelectedDiet(selectedDiet === 'veg' ? 'all' : 'veg')}
            >
              <Image source={imgImage13} style={styles.vegDotIcon} />
              <Text style={[styles.filterPillText, selectedDiet === 'veg' && styles.filterPillTextActive]}>
                VEG
              </Text>
            </TouchableOpacity>

            {/* 2. NON-VEG */}
            <TouchableOpacity
              style={[styles.filterPill, selectedDiet === 'nonveg' && styles.filterPillActive]}
              activeOpacity={0.85}
              onPress={() => setSelectedDiet(selectedDiet === 'nonveg' ? 'all' : 'nonveg')}
            >
              <Image source={imgImage12} style={styles.nonVegTriangleIcon} />
              <Text style={[styles.filterPillText, selectedDiet === 'nonveg' && styles.filterPillTextActive]}>
                NON-VEG
              </Text>
            </TouchableOpacity>

            {/* 3. EatRight */}
            <TouchableOpacity
              style={[styles.filterPill, selectedDiet === 'eatright' && styles.filterPillActive]}
              activeOpacity={0.85}
              onPress={() => setSelectedDiet(selectedDiet === 'eatright' ? 'all' : 'eatright')}
            >
              <Image source={imgImage11} style={styles.eatRightHeartIcon} />
              <Text style={[styles.filterPillText, selectedDiet === 'eatright' && styles.filterPillTextActive]}>
                EatRight
              </Text>
            </TouchableOpacity>

            {/* 4. Ratings 4.0+ */}
            <TouchableOpacity
              style={[styles.filterPill, isRatingsFilterActive && styles.filterPillActive]}
              activeOpacity={0.85}
              onPress={() => setIsRatingsFilterActive(!isRatingsFilterActive)}
            >
              <Text style={[styles.filterPillText, isRatingsFilterActive && styles.filterPillTextActive]}>
                Ratings 4.0+
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 2] SCROLLING CONTENT BODY
            ════════════════════════════════════════════════════════════════════════ */}
        <View style={styles.mainContentWrapper}>
          {/* Section Separator */}
          <Image source={imgBackground1} style={styles.sectionSeparatorImg} />

          {/* ════════════════════════════════════════════════════════════════════════
              [5] "TOP PICKS" SECTION (DYNAMIC)
              ════════════════════════════════════════════════════════════════════════ */}
          {dynamicTopPicks.length > 0 && (
            <View style={styles.topPicksContainer}>
              <View style={styles.topPicksHeader}>
                <Text style={styles.topPicksTitle}>Top Picks</Text>
                <TouchableOpacity
                  style={styles.viewAllRow}
                  activeOpacity={0.8}
                  onPress={() => {
                    if (Platform.OS === 'android') {
                      ToastAndroid.show('Showing all Chef Recommended Top Picks', ToastAndroid.SHORT);
                    }
                  }}
                >
                  <Text style={styles.viewAllText}>View all</Text>
                  <Image source={imgImage10} style={styles.viewAllChevron} />
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.topPicksScroll}
              >
                {dynamicTopPicks.map((pick) => {
                  const qty = getQuantityInCart(pick.id);
                  return (
                    <View key={`top-pick-${pick.id}`} style={styles.topPickCard}>
                      <Image source={{ uri: pick.image }} style={styles.topPickImg} />
                      
                      <View style={styles.topPickBadgeTopLeft}>
                        <Image
                          source={pick.isVeg ? imgImage9 : imgImage7}
                          style={styles.topPickVegIcon}
                        />
                      </View>

                      <View style={styles.topPickOverlay}>
                        <Text style={styles.topPickName} numberOfLines={1}>
                          {pick.name}
                        </Text>
                        <View style={styles.topPickPriceBtnRow}>
                          <Text style={styles.topPickPriceText}>₹{pick.price}</Text>
                          
                          {qty === 0 ? (
                            <TouchableOpacity
                              style={styles.addBtnPill}
                              activeOpacity={0.85}
                              onPress={() => handleOpenCustomization(pick)}
                            >
                              <Text style={styles.addBtnText}>ADD</Text>
                            </TouchableOpacity>
                          ) : (
                            <View style={styles.qtyControlBox}>
                              <TouchableOpacity
                                onPress={() => handleRemoveItem(pick)}
                                style={styles.qtyBtn}
                              >
                                <Minus size={11} color="#CBA143" strokeWidth={3} />
                              </TouchableOpacity>
                              <Text style={styles.qtyCountText}>{qty}</Text>
                              <TouchableOpacity
                                onPress={() => handleAddItemDirect(pick)}
                                style={styles.qtyBtn}
                              >
                                <Plus size={11} color="#CBA143" strokeWidth={3} />
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Section Separator */}
          <Image source={imgBackground} style={styles.sectionSeparatorImg} />

          {/* ════════════════════════════════════════════════════════════════════════
              [6] "99 STORE" SECTION (DYNAMIC FIGMA 3026:989)
              ════════════════════════════════════════════════════════════════════════ */}
          {dynamic99StoreItems.length > 0 && (
            <View style={styles.storeSectionContainer}>
              <TouchableOpacity
                style={styles.sectionAccordionHeader}
                activeOpacity={0.8}
                onPress={() => setIs99StoreExpanded(!is99StoreExpanded)}
              >
                <View style={styles.storeHeaderLeft}>
                  <Image source={contImg22} style={styles.store99Logo} />
                  <Text style={styles.store99TitleMain}>STORE</Text>
                </View>
                <ChevronUp
                  size={20 * SCALE}
                  color="#AFAFAF"
                  style={{ transform: [{ rotate: is99StoreExpanded ? '0deg' : '180deg' }] }}
                />
              </TouchableOpacity>

              <View style={styles.freeDeliveryPill99}>
                <Image source={contImg20} style={styles.ticketIcon} />
                <Text style={styles.freeDeliveryText99}>Free delivery above ₹299 (&lt; 3 km)</Text>
              </View>

              {is99StoreExpanded && (
                <View style={styles.grid2Col}>
                  {dynamic99StoreItems.map((item) => {
                    const qty = getQuantityInCart(item.id);
                    const strikePrice = item.mrp || Math.round(item.price * 1.25);
                    return (
                      <View key={`store-99-${item.id}`} style={styles.gridCard}>
                        <View style={styles.gridImgWrap}>
                          <Image source={{ uri: item.image }} style={styles.gridDishImg} />
                          <View style={styles.gridVegTopLeft}>
                            <Image
                              source={item.isVeg ? contImg19 : contImg15}
                              style={styles.gridVegIcon}
                            />
                          </View>
                        </View>

                        <View style={styles.gridCardDetails}>
                          <View style={styles.bestsellerRatingRow}>
                            {item.bestseller ? (
                              <View style={styles.bestsellerBadge}>
                                <Image source={contImg17} style={styles.starIconSmall} />
                                <Text style={styles.bestsellerText}>Bestseller</Text>
                              </View>
                            ) : (
                              <View style={styles.nonVegPillSmall}>
                                <Image
                                  source={item.isVeg ? contImg19 : contImg13}
                                  style={styles.redTriangleSmall}
                                />
                              </View>
                            )}
                            <View style={styles.greenRatingPill}>
                              <Image source={contImg16} style={styles.greenStarIcon} />
                              <Text style={styles.greenRatingText}>
                                {Number(item.rating) > 0 ? Number(item.rating).toFixed(1) : 'NEW'}
                                {formatRatingCount(item.ratingCount) ? `(${formatRatingCount(item.ratingCount)})` : ''}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.gridDishTitle} numberOfLines={1}>
                            {item.name}
                          </Text>

                          <View style={styles.priceAddRow}>
                            <View style={styles.priceStack}>
                              <Text style={styles.strikePrice}>{strikePrice}</Text>
                              <View style={styles.dealPriceBadge}>
                                <Text style={styles.dealPriceText}>₹{item.price}</Text>
                              </View>
                            </View>

                            {qty === 0 ? (
                              <TouchableOpacity
                                style={styles.goldAddBtn}
                                activeOpacity={0.85}
                                onPress={() => handleOpenCustomization(item)}
                              >
                                <Text style={styles.goldAddBtnText}>ADD</Text>
                              </TouchableOpacity>
                            ) : (
                              <View style={styles.qtyControlBoxSmall}>
                                <TouchableOpacity
                                  onPress={() => handleRemoveItem(item)}
                                  style={styles.qtyBtn}
                                >
                                  <Minus size={10} color="#CBA143" strokeWidth={3} />
                                </TouchableOpacity>
                                <Text style={styles.qtyCountTextSmall}>{qty}</Text>
                                <TouchableOpacity
                                  onPress={() => handleAddItemDirect(item)}
                                  style={styles.qtyBtn}
                                >
                                  <Plus size={10} color="#CBA143" strokeWidth={3} />
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* Section Separator */}
          <Image source={imgBackground} style={styles.sectionSeparatorImg} />

          {/* ════════════════════════════════════════════════════════════════════════
              [7] "RECOMMENDED" SECTION (DYNAMIC FIGMA 3026:989)
              ════════════════════════════════════════════════════════════════════════ */}
          {dynamicRecommendedItems.length > 0 && (
            <View style={styles.recommendedSectionContainer}>
              <TouchableOpacity
                style={styles.sectionAccordionHeader}
                activeOpacity={0.8}
                onPress={() => setIsRecommendedExpanded(!isRecommendedExpanded)}
              >
                <Text style={styles.recommendedTitle}>
                  Recommended ({dynamicRecommendedItems.length})
                </Text>
                <ChevronUp
                  size={20 * SCALE}
                  color="#AFAFAF"
                  style={{ transform: [{ rotate: isRecommendedExpanded ? '0deg' : '180deg' }] }}
                />
              </TouchableOpacity>

              {isRecommendedExpanded && (
                <View style={styles.grid2Col}>
                  {dynamicRecommendedItems.slice(0, 2).map((item) => {
                    const qty = getQuantityInCart(item.id);
                    return (
                      <View key={`rec-${item.id}`} style={styles.gridCard}>
                        <View style={styles.gridImgWrap}>
                          <Image source={{ uri: item.image }} style={styles.gridDishImg} />
                          <View style={styles.gridVegTopLeft}>
                            <Image
                              source={item.isVeg ? contImg10 : contImg15}
                              style={styles.gridVegIcon}
                            />
                          </View>
                        </View>

                        <View style={styles.gridCardDetails}>
                          <View style={styles.bestsellerRatingRow}>
                            <View style={styles.greenRatingPill}>
                              <Image source={contImg8} style={styles.greenStarIcon} />
                              <Text style={styles.greenRatingText}>
                                {Number(item.rating) > 0 ? Number(item.rating).toFixed(1) : 'NEW'}
                                {formatRatingCount(item.ratingCount) ? ` (${formatRatingCount(item.ratingCount)})` : ''}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.gridDishTitle} numberOfLines={1}>
                            {item.name}
                          </Text>

                          <View style={styles.priceAddRow}>
                            <Text style={styles.recommendedPrice}>₹{item.price}</Text>

                            {qty === 0 ? (
                              <TouchableOpacity
                                style={styles.goldAddBtn}
                                activeOpacity={0.85}
                                onPress={() => handleOpenCustomization(item)}
                              >
                                <Text style={styles.goldAddBtnText}>ADD</Text>
                              </TouchableOpacity>
                            ) : (
                              <View style={styles.qtyControlBoxSmall}>
                                <TouchableOpacity
                                  onPress={() => handleRemoveItem(item)}
                                  style={styles.qtyBtn}
                                >
                                  <Minus size={10} color="#CBA143" strokeWidth={3} />
                                </TouchableOpacity>
                                <Text style={styles.qtyCountTextSmall}>{qty}</Text>
                                <TouchableOpacity
                                  onPress={() => handleAddItemDirect(item)}
                                  style={styles.qtyBtn}
                                >
                                  <Plus size={10} color="#CBA143" strokeWidth={3} />
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* ════════════════════════════════════════════════════════════════════════
              [8] "PEOPLE USUALLY PAIR THIS WITH" SECTION (FIGMA NODE 3027:1416)
              ════════════════════════════════════════════════════════════════════════ */}
          <View style={styles.pairSectionContainer}>
            <TouchableOpacity
              style={styles.sectionAccordionHeader}
              activeOpacity={0.8}
              onPress={() => setIsPairingExpanded(!isPairingExpanded)}
            >
              <Text style={styles.pairSectionTitle}>People usually pair this with</Text>
              <ChevronUp
                size={18 * SCALE}
                color="#AFAFAF"
                style={{ transform: [{ rotate: isPairingExpanded ? '0deg' : '180deg' }] }}
              />
            </TouchableOpacity>

            {isPairingExpanded && (
              <View style={styles.pairGrid2x2}>
                {dynamicPairingList.map((dish) => {
                  const qty = getQuantityInCart(dish.id);
                  return (
                    <View key={`pair-${dish.id}`} style={styles.pairCard}>
                      {/* Left: Veg/Non-Veg + Title + Price + Rating */}
                      <View style={styles.pairCardLeft}>
                        <Image
                          source={dish.isVeg ? imgImage13 : imgImage12}
                          style={styles.pairDietIcon}
                        />
                        <Text style={styles.pairDishName} numberOfLines={2}>
                          {dish.name}
                        </Text>
                        <View style={styles.pairPriceRatingRow}>
                          <Text style={styles.pairPriceText}>₹{dish.price}</Text>
                          <View style={styles.pairRatingPill}>
                            <Image source={starGreenSmall} style={styles.pairStarIcon} />
                            <Text style={styles.pairRatingText}>
                              {Number(dish.rating) > 0 ? Number(dish.rating).toFixed(1) : 'NEW'}
                              {formatRatingCount(dish.ratingCount) ? `(${formatRatingCount(dish.ratingCount)})` : ''}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Right: Dish Image + '+' / '-' Qty Controls */}
                      <View style={styles.pairCardRight}>
                        <Image source={{ uri: dish.image }} style={styles.pairDishImg} />
                        
                        {qty === 0 ? (
                          <TouchableOpacity
                            style={styles.pairPlusBtn}
                            activeOpacity={0.85}
                            onPress={() => handleAddItemDirect(dish)}
                          >
                            <Plus size={14 * SCALE} color="#D8A635" strokeWidth={3} />
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.pairQtyBox}>
                            <TouchableOpacity
                              onPress={() => handleRemoveItem(dish)}
                              style={styles.pairQtyBtn}
                            >
                              <Minus size={10 * SCALE} color="#D8A635" strokeWidth={3} />
                            </TouchableOpacity>
                            <Text style={styles.pairQtyCountText}>{qty}</Text>
                            <TouchableOpacity
                              onPress={() => handleAddItemDirect(dish)}
                              style={styles.pairQtyBtn}
                            >
                              <Plus size={10 * SCALE} color="#D8A635" strokeWidth={3} />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Section Separator */}
          <Image source={imgBackground} style={styles.sectionSeparatorImg} />

          {/* ════════════════════════════════════════════════════════════════════════
              [9] COMPLETE CATEGORIZED MENU (DYNAMIC)
              ════════════════════════════════════════════════════════════════════════ */}
          <View style={styles.menuCategoriesWrapper}>
            {isMenuLoading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color="#CBA143" />
                <Text style={styles.loadingText}>Loading culinary selections...</Text>
              </View>
            ) : menuCategories.length > 0 ? (
              menuCategories.map((cat) => (
                <View key={cat.name} style={styles.categoryBlock}>
                  <View style={styles.categoryHeader}>
                    <Text style={styles.categoryHeaderTitle}>{cat.name}</Text>
                    <Text style={styles.categoryHeaderCount}>({cat.items.length})</Text>
                  </View>

                  {cat.items.map((item, idx) => {
                    const qty = getQuantityInCart(item.id);
                    const isTargetDish = Boolean(
                      targetDishName &&
                      (item.name.toLowerCase().includes(targetDishName.toLowerCase().trim()) ||
                       targetDishName.toLowerCase().trim().includes(item.name.toLowerCase()))
                    );
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.foodItemCard,
                          idx < cat.items.length - 1 && styles.foodItemCardBorder,
                          isTargetDish && styles.targetDishHighlightCard,
                        ]}
                      >
                        {/* Left: Info */}
                        <View style={styles.foodItemInfo}>
                          <View style={styles.foodItemDietRow}>
                            <Image
                              source={item.isVeg ? imgImage13 : imgImage12}
                              style={styles.dietIconSmall}
                            />
                            {item.bestseller && (
                              <View style={styles.bestsellerTag}>
                                <Text style={styles.bestsellerTagText}>BESTSELLER</Text>
                              </View>
                            )}
                            {isTargetDish && (
                              <View style={styles.selectedFromSearchBadge}>
                                <Sparkles size={10} color="#000000" />
                                <Text style={styles.selectedFromSearchBadgeText}>SEARCH MATCH</Text>
                              </View>
                            )}
                          </View>

                          <Text style={styles.foodItemTitle} numberOfLines={2} ellipsizeMode="tail">
                            {item.name}
                          </Text>
                          
                          <View style={styles.foodItemPriceRow}>
                            <Text style={styles.foodItemPrice}>₹{item.price}</Text>
                            {item.mrp && item.mrp > item.price && (
                              <Text style={styles.foodItemMrpStrike}>₹{item.mrp}</Text>
                            )}
                          </View>

                          <Text style={styles.foodItemDesc} numberOfLines={2}>
                            {item.description}
                          </Text>
                        </View>

                        {/* Right: Dish Photo + Add Button */}
                        <View style={styles.foodItemRightBox}>
                          <Image
                            source={{ uri: item.image }}
                            style={styles.foodItemImg}
                          />

                          <View style={styles.foodItemAddContainer}>
                            {item.isAvailable === false ? (
                              <View
                                style={[
                                  styles.foodItemAddBtn,
                                  { backgroundColor: '#1F1C17', borderColor: '#3A3228' },
                                ]}
                              >
                                <Text style={[styles.foodItemAddText, { color: '#EF4444', fontSize: 10 }]}>
                                  OUT OF STOCK
                                </Text>
                              </View>
                            ) : qty === 0 ? (
                              <TouchableOpacity
                                style={styles.foodItemAddBtn}
                                activeOpacity={0.85}
                                onPress={() => handleOpenCustomization(item)}
                              >
                                <Text style={styles.foodItemAddText}>ADD</Text>
                              </TouchableOpacity>
                            ) : (
                              <View style={styles.foodItemQtyBox}>
                                <TouchableOpacity
                                  style={styles.foodItemQtyBtn}
                                  onPress={() => handleRemoveItem(item)}
                                >
                                  <Minus size={11} color="#CBA143" strokeWidth={3} />
                                </TouchableOpacity>
                                <Text style={styles.foodItemQtyText}>{qty}</Text>
                                <TouchableOpacity
                                  style={styles.foodItemQtyBtn}
                                  onPress={() => handleAddItemDirect(item)}
                                >
                                  <Plus size={11} color="#CBA143" strokeWidth={3} />
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No dishes match your active filter.</Text>
                <TouchableOpacity
                  style={styles.resetFiltersBtn}
                  onPress={() => {
                    setSelectedDiet('all');
                    setIsRatingsFilterActive(false);
                    setSearchQuery('');
                  }}
                >
                  <Text style={styles.resetFiltersText}>Reset Filters</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* FSSAI info footer bar */}
          <View style={styles.trustFooterBar}>
            <Text style={styles.trustFooterLic}>MyQuro • FSSAI Lic. 10019022003488</Text>
          </View>
        </View>
      </ScrollView>


      <Modal
        visible={showMoreMenu}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowMoreMenu(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowMoreMenu(false)}
        >
          <View style={styles.moreMenuCard}>
            <TouchableOpacity
              style={styles.moreMenuItem}
              onPress={() => {
                handleToggleFav();
                setShowMoreMenu(false);
              }}
            >
              <Heart
                size={18}
                color={isFav ? '#FF334B' : '#FFFFFF'}
                fill={isFav ? '#FF334B' : 'transparent'}
              />
              <Text style={styles.moreMenuText}>
                {isFav ? 'Remove from Favourites' : 'Add to Favourites'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.moreMenuItem}
              onPress={() => {
                Clipboard.setString(`Check out ${restaurant.name} on MyQuro!`);
                if (Platform.OS === 'android') {
                  ToastAndroid.show('Restaurant link copied to clipboard', ToastAndroid.SHORT);
                }
                setShowMoreMenu(false);
              }}
            >
              <Share2 size={18} color="#FFFFFF" />
              <Text style={styles.moreMenuText}>Share Restaurant</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.moreMenuItem}
              onPress={() => {
                notifyCustomer(`Address: ${restaurant.address}\nCuisine: ${restaurant.cuisine}\nRating: ${Number(restaurant.rating) > 0 ? `${Number(restaurant.rating).toFixed(1)} ★ (${formatRatingCount(restaurant.reviewCount, '0')} ratings)` : 'New on My Quro'}`);
                setShowMoreMenu(false);
              }}
            >
              <Info size={18} color="#FFFFFF" />
              <Text style={styles.moreMenuText}>Restaurant Info & License</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════════════
          [13] DISH CUSTOMIZATION POP-UP MODAL (FIGMA NODE 3027:1105)
          ════════════════════════════════════════════════════════════════════════ */}
      <Modal
        visible={!!selectedDishForCustomization}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setSelectedDishForCustomization(null)}
      >
        <View style={styles.customModalOverlay}>
          <TouchableOpacity
            style={styles.customModalBackdropDismiss}
            activeOpacity={1}
            onPress={() => setSelectedDishForCustomization(null)}
          />

          <View style={styles.customModalCard}>
            {/* Header: Thumbnail + Dish Title + Close Button */}
            <View style={styles.customModalHeader}>
              <View style={styles.customModalHeaderLeft}>
                {selectedDishForCustomization?.image ? (
                  <Image
                    source={{ uri: selectedDishForCustomization.image }}
                    style={styles.customModalDishThumb}
                  />
                ) : (
                  <View style={styles.customModalDishThumbFallback} />
                )}
                <Text style={styles.customModalDishTitle} numberOfLines={1}>
                  {selectedDishForCustomization?.name || 'Dish Details'}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.customModalCloseBtn}
                activeOpacity={0.8}
                onPress={() => setSelectedDishForCustomization(null)}
              >
                <Image source={modalClose} style={styles.customModalCloseImg} />
              </TouchableOpacity>
            </View>

            {/* Scrollable Customization Content */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={styles.customModalScroll}
              keyboardShouldPersistTaps="handled"
            >
              {/* Mascot Speech Bubble Row */}
              <View style={styles.mascotSpeechRow}>
                <Image source={modalMascot} style={styles.mascotImg} />
                <View style={styles.speechBubbleCard}>
                  <Text style={styles.speechBubbleText}>
                    {`Customize your order with available choices and add-ons.`}
                  </Text>
                </View>
              </View>

              {/* Section 1: "Choose From Variant" */}
              {currentVariants.length > 1 && (
                <View style={styles.customSectionWrap}>
                  <Text style={styles.customSectionTitle}>Choose From Variant</Text>
                  <Text style={styles.customSectionSubtitle}>Select any 1</Text>

                  <View style={styles.variantsBox}>
                    {currentVariants.map((variant, index) => {
                      const isSelected = selectedVariantIndex === index;
                      return (
                        <React.Fragment key={`variant-${variant.id || index}`}>
                          <TouchableOpacity
                            style={styles.variantRow}
                            activeOpacity={0.7}
                            delayPressIn={0}
                            onPress={() => setSelectedVariantIndex(index)}
                          >
                            <View style={styles.variantLeft}>
                              <Image
                                source={selectedDishForCustomization?.isVeg ? imgImage13 : imgImage12}
                                style={styles.dietIconSmall}
                              />
                              <Text style={styles.variantNameText}>{variant.name}</Text>
                            </View>

                            <View style={styles.variantRight}>
                              <Text style={styles.variantPriceText}>₹{variant.price}</Text>
                              <View style={[styles.radioCircleOutline, isSelected && styles.radioCircleActive]}>
                                {isSelected && <View style={styles.radioCircleInner} />}
                              </View>
                            </View>
                          </TouchableOpacity>
                          {index < currentVariants.length - 1 && (
                            <View style={styles.variantDivider} />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Section 2: "Add-ons & Extras" (Only if other dishes in menu exist) */}
              {currentAddonsList.length > 0 && (
                <View style={styles.customSectionWrap}>
                  <Text style={styles.customSectionTitle}>
                    Add-ons & Recommended Extras
                  </Text>
                  <Text style={styles.customSectionSubtitle}>Select up to 3</Text>

                  <View style={styles.addonsBox}>
                    {currentAddonsList.map((addon, index) => {
                      const isChecked = selectedAddonIds.includes(addon.id);
                      return (
                        <React.Fragment key={`addon-${addon.id}`}>
                          <TouchableOpacity
                            style={styles.addonRow}
                            activeOpacity={0.7}
                            delayPressIn={0}
                            onPress={() => handleToggleAddon(addon.id)}
                          >
                            <View style={styles.addonLeft}>
                              <Image
                                source={addon.isVeg ? imgImage13 : imgImage12}
                                style={styles.dietIconSmall}
                              />
                              <View style={styles.addonTitleWrap}>
                                {addon.tag && (
                                  <View style={styles.addonTagPill}>
                                    <Text style={styles.addonTagText}>{addon.tag}</Text>
                                  </View>
                                )}
                                <Text style={styles.addonNameText} numberOfLines={1}>
                                  {addon.name}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.addonRight}>
                              <Text style={styles.addonPriceText}>+ ₹{addon.price.toFixed(2)}</Text>
                              <View style={[styles.checkboxOutline, isChecked && styles.checkboxActive]}>
                                {isChecked && <Check size={13} color="#000000" strokeWidth={3.5} />}
                              </View>
                            </View>
                          </TouchableOpacity>
                          {index < currentAddonsList.length - 1 && (
                            <View style={styles.variantDivider} />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Bottom Sticky Action Row: Quantity Stepper + Add Item Button */}
            <View style={[styles.customModalBottomBar, { paddingBottom: getSafeBottomPadding(insets.bottom, 16) }]}>
              {/* Stepper (- 1 +) */}
              <View style={styles.modalStepperBox}>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => setModalQuantity(Math.max(1, modalQuantity - 1))}
                >
                  <Minus size={14} color="#D8A635" strokeWidth={3} />
                </TouchableOpacity>

                <Text style={styles.stepperCountText}>{modalQuantity}</Text>

                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => setModalQuantity(modalQuantity + 1)}
                >
                  <Plus size={14} color="#D8A635" strokeWidth={3} />
                </TouchableOpacity>
              </View>

              {/* Add Item Button */}
              <TouchableOpacity
                style={styles.modalAddCtaBtn}
                activeOpacity={0.88}
                onPress={handleConfirmCustomization}
              >
                <Text style={styles.modalAddCtaText}>Add Item</Text>
                <Text style={styles.modalAddCtaPipe}>|</Text>
                <Text style={styles.modalAddCtaPrice}>₹{modalGrandTotal}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── SWIGGY-STYLE "ORDERING FROM YOUR FAR AWAY FAVOURITE!" BOTTOM SHEET MODAL ── */}
      <Modal
        visible={showFarAwayWarningModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowFarAwayWarningModal(false)}
      >
        <TouchableOpacity
          style={styles.farAwayModalOverlay}
          activeOpacity={1}
          onPress={() => setShowFarAwayWarningModal(false)}
        >
          <TouchableOpacity
            style={[styles.farAwayModalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 10 }]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Top Avatar Row: Delivery Partner Mascot Illustration with Pin Badge */}
            <View style={styles.farAwayAvatarWrapper}>
              <View style={styles.farAwayAvatarCircle}>
                <Svg width={54 * SCALE} height={54 * SCALE} viewBox="0 0 54 54" fill="none">
                  {/* Lavender Background */}
                  <Circle cx="27" cy="27" r="27" fill="#ECE7FA" />

                  {/* Background City Skyline */}
                  <Rect x="7" y="16" width="9" height="26" rx="1" fill="#DDD6F4" />
                  <Rect x="10" y="20" width="2.5" height="2.5" rx="0.5" fill="#ECE7FA" />
                  <Rect x="10" y="25" width="2.5" height="2.5" rx="0.5" fill="#ECE7FA" />
                  <Rect x="38" y="14" width="9" height="28" rx="1" fill="#DDD6F4" />
                  <Rect x="41.5" y="18" width="2.5" height="2.5" rx="0.5" fill="#ECE7FA" />
                  <Rect x="41.5" y="23" width="2.5" height="2.5" rx="0.5" fill="#ECE7FA" />

                  {/* Body & Orange Uniform Shirt */}
                  <Path d="M15 52C15 41 20 36 27 36C34 36 39 41 39 52H15Z" fill="#FC8019" />
                  <Path d="M24 36L27 40L30 36" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Neck */}
                  <Rect x="25" y="32" width="4" height="5" fill="#FDBA74" />

                  {/* Head & Hair */}
                  <Path d="M20 27C19 21 22 17 27 17C32 17 35 21 34 27" fill="#5D2E17" />
                  <Circle cx="27" cy="25.5" r="7.5" fill="#FED7AA" />
                  <Circle cx="19.5" cy="25.5" r="1.5" fill="#FED7AA" />
                  <Circle cx="34.5" cy="25.5" r="1.5" fill="#FED7AA" />
                  <Circle cx="24.5" cy="25" r="1.1" fill="#2E180B" />
                  <Circle cx="29.5" cy="25" r="1.1" fill="#2E180B" />
                  <Path d="M23 23C24 22.5 25.5 22.5 26 23" stroke="#5D2E17" strokeWidth="0.8" strokeLinecap="round" />
                  <Path d="M28 23C28.5 22.5 30 22.5 31 23" stroke="#5D2E17" strokeWidth="0.8" strokeLinecap="round" />
                  <Path d="M25 28C26 29.5 28 29.5 29 28" stroke="#C2410C" strokeWidth="1.2" strokeLinecap="round" fill="none" />

                  {/* Cap with Visor */}
                  <Path d="M18 22C18 16 22 13 27 13C32 13 36 16 36 22H18Z" fill="#FC8019" />
                  <Path d="M32 20C34 20 39 21.5 41 23C41 23.5 35 23 32 22V20Z" fill="#E65100" />
                  <Path d="M19 21.5H35" stroke="#E65100" strokeWidth="1.2" />

                  {/* Thumbs Up Hand Gesture */}
                  <Path d="M14 43L18 37" stroke="#FC8019" strokeWidth="4.5" strokeLinecap="round" />
                  <Path d="M17 33C17 31 18.5 30.5 19 31.5C19.5 32.5 19 34.5 18 36" fill="#FED7AA" stroke="#E08B70" strokeWidth="0.8" />
                  <Circle cx="19" cy="35" r="2.8" fill="#FED7AA" />
                </Svg>
              </View>

              {/* Speed Pin Badge on bottom right of Avatar */}
              <View style={styles.farAwayPinBadge}>
                <Svg width={22 * SCALE} height={22 * SCALE} viewBox="0 0 22 22" fill="none">
                  <Circle cx="11" cy="11" r="10" fill="#5F2EEA" stroke="#FFFFFF" strokeWidth="1.6" />
                  {/* Motion Speed Lines */}
                  <Path d="M4.5 8.5H7M3.5 11H6M4.5 13.5H7" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" />
                  {/* Location Pin */}
                  <Path d="M13.5 5.5C11.5 5.5 10 7 10 9C10 11.8 13.5 15.5 13.5 15.5C13.5 15.5 17 11.8 17 9C17 7 15.5 5.5 13.5 5.5Z" fill="#FFFFFF" />
                  <Circle cx="13.5" cy="9" r="1.3" fill="#5F2EEA" />
                </Svg>
              </View>
            </View>

            {/* Title */}
            <Text style={styles.farAwaySheetTitle}>
              Ordering from your far away favourite!
            </Text>

            {/* Notice Row with Steaming Food Bowl Icon */}
            <View style={styles.farAwayNoticeRow}>
              <Text style={styles.farAwayNoticeEmoji}>🍜</Text>
              <Text style={styles.farAwayNoticeText}>
                Far away orders generally take longer and may impact the food temperature
              </Text>
            </View>

            {/* Primary Orange "Got it!" Action Button */}
            <TouchableOpacity
              style={styles.farAwayGotItBtn}
              activeOpacity={0.88}
              onPress={() => setShowFarAwayWarningModal(false)}
            >
              <Text style={styles.farAwayGotItText}>Got it!</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

// ─── Pixel-Perfect Responsive Styles Matching Nodes 3026:889, 3026:989, 3027:1105 & 3027:1416 ──────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollContent: {
    paddingBottom: 170,
    backgroundColor: '#000000',
    width: '100%',
    maxWidth: isTablet ? 720 : undefined,
    alignSelf: 'center',
  },

  // ── 1. TOP NAV BAR ─────────────────────────────────────────────
  topNavBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 4 : 8,
    paddingBottom: 10,
    backgroundColor: '#000000',
    zIndex: 100,
    elevation: 8,
  },
  navBackBtn: {
    padding: 8,
    zIndex: 101,
  },
  navBackImg: {
    width: 20 * SCALE,
    height: 18 * SCALE,
    resizeMode: 'contain',
  },
  navRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12 * SCALE,
  },
  navProfileBtn: {
    padding: 4,
  },
  navProfileImg: {
    width: 32 * SCALE,
    height: 32 * SCALE,
    resizeMode: 'contain',
  },
  navMoreBtn: {
    padding: 4,
  },
  navMoreImg: {
    width: 5 * SCALE,
    height: 18 * SCALE,
    resizeMode: 'contain',
  },

  // ── 2. MAIN RESTAURANT CARD ────────────────────────────────────
  mainCardContainer: {
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: 14,
    backgroundColor: '#080808',
    borderWidth: 1,
    borderColor: '#121212',
    borderRadius: 26 * SCALE,
    padding: 16 * SCALE,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  gourmetSealWrap: {
    gap: 3,
  },
  gourmetText: {
    fontFamily: 'Georgia',
    fontStyle: 'italic',
    fontSize: 17 * SCALE,
    color: '#BABABA',
  },
  sealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
  },
  sealIcon: {
    width: 14 * SCALE,
    height: 15 * SCALE,
    resizeMode: 'contain',
  },
  sealText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#A68135',
  },
  ratingColumn: {
    alignItems: 'flex-end',
    gap: 2,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#010A03',
    borderWidth: 1,
    borderColor: '#2D4E40',
    borderRadius: 10 * SCALE,
    paddingHorizontal: 8 * SCALE,
    paddingVertical: 3 * SCALE,
    gap: 4 * SCALE,
  },
  ratingNumber: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#54AA8B',
  },
  ratingStarImg: {
    width: 11 * SCALE,
    height: 10 * SCALE,
    resizeMode: 'contain',
  },
  ratingCountText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 10.5 * SCALE,
    color: '#6D6D6D',
  },
  restaurantTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 21 * SCALE,
    color: '#D7D7D7',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  etaLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5 * SCALE,
    marginBottom: 12,
  },
  etaLocationText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13.5 * SCALE,
    color: '#8D8D8D',
  },
  downChevronImg: {
    width: 8 * SCALE,
    height: 5 * SCALE,
    resizeMode: 'contain',
  },
  cardDividerImg: {
    width: '100%',
    height: 1.5,
    resizeMode: 'stretch',
    marginVertical: 10,
  },
  offerBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  offerBadgeBox: {
    width: 36 * SCALE,
    height: 36 * SCALE,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  offerBadgeStarburst: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  offerBadgePercentText: {
    position: 'absolute',
    fontFamily: 'Urbanist-Bold',
    fontSize: 14 * SCALE,
    color: '#51350D',
  },
  offerInfoCol: {
    flex: 1,
  },
  offerTitleText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#CACACA',
    lineHeight: 16 * SCALE,
  },
  offerCouponCodeText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 10.5 * SCALE,
    color: '#707070',
    marginTop: 2,
  },
  offerPaginationCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  offerPageCountText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13 * SCALE,
    color: '#B28936',
  },
  offerDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  offerDotCustom: {
    width: 4 * SCALE,
    height: 4 * SCALE,
    borderRadius: 2 * SCALE,
    backgroundColor: '#3A3830',
  },
  offerDotCustomActive: {
    width: 10 * SCALE,
    backgroundColor: '#DEA430',
  },
  offerDotActive: {
    width: 6 * SCALE,
    height: 6 * SCALE,
    resizeMode: 'contain',
  },
  offerDotInactive: {
    width: 5 * SCALE,
    height: 5 * SCALE,
    resizeMode: 'contain',
  },
  oneFreeDeliveryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  oneFreeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8 * SCALE,
  },
  scooterIcon: {
    width: 18 * SCALE,
    height: 15 * SCALE,
    resizeMode: 'contain',
  },
  oneFreeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5 * SCALE,
    color: '#C1C1C1',
  },
  oneGoldBadge: {
    backgroundColor: 'rgba(14, 11, 6, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    borderRadius: 8 * SCALE,
    paddingHorizontal: 7 * SCALE,
    paddingVertical: 3 * SCALE,
  },
  quroDetailBadgeImg: {
    width: 44 * SCALE,
    height: 15 * SCALE,
  },

  // ── 3 & 4. STICKY SEARCH BAR + FILTER PILLS COMBINED WRAPPER ───
  stickySearchFilterWrapper: {
    backgroundColor: '#000000',
    paddingTop: 4,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#141414',
    zIndex: 50,
  },
  searchContainer: {
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090909',
    borderWidth: 1,
    borderColor: '#212121',
    borderRadius: 20 * SCALE,
    height: 48 * SCALE,
    paddingHorizontal: 14,
  },
  searchGlassIcon: {
    width: 16 * SCALE,
    height: 16 * SCALE,
    resizeMode: 'contain',
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Urbanist-Regular',
    fontSize: 13.5 * SCALE,
    color: '#E5E2E1',
    paddingVertical: 0,
  },
  searchDividerImg: {
    width: 1,
    height: 20 * SCALE,
    resizeMode: 'contain',
    marginHorizontal: 8,
  },
  yellowMicIcon: {
    width: 14 * SCALE,
    height: 18 * SCALE,
    resizeMode: 'contain',
  },
  filterPillsRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 7 * SCALE,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#060606',
    borderWidth: 1,
    borderColor: '#232323',
    borderRadius: 14 * SCALE,
    paddingHorizontal: 10 * SCALE,
    paddingVertical: 7 * SCALE,
    gap: 5 * SCALE,
  },
  filterPillActive: {
    borderColor: '#CBA143',
    backgroundColor: '#12100A',
  },
  vegDotIcon: {
    width: 12 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },
  nonVegTriangleIcon: {
    width: 12 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },
  eatRightHeartIcon: {
    width: 12 * SCALE,
    height: 11 * SCALE,
    resizeMode: 'contain',
  },
  filterPillText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5 * SCALE,
    color: '#9C9C9C',
  },
  filterPillTextActive: {
    color: '#CBA143',
    fontFamily: 'Urbanist-Bold',
  },

  // ── SCROLLING CONTENT WRAPPER ──────────────────────────────────
  mainContentWrapper: {
    paddingTop: 12,
  },
  sectionSeparatorImg: {
    width: '92%',
    height: 1.5,
    resizeMode: 'stretch',
    alignSelf: 'center',
    marginBottom: 14,
  },

  // ── 5. TOP PICKS SECTION ───────────────────────────────────────
  topPicksContainer: {
    marginBottom: 6,
  },
  topPicksHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  topPicksTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 18 * SCALE,
    color: '#CFCFCF',
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
  },
  viewAllText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13 * SCALE,
    color: '#896B30',
  },
  viewAllChevron: {
    width: 6 * SCALE,
    height: 10 * SCALE,
    resizeMode: 'contain',
  },
  topPicksScroll: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12 * SCALE,
  },
  topPickCard: {
    width: 176 * SCALE,
    height: 236 * SCALE,
    borderRadius: 20 * SCALE,
    overflow: 'hidden',
    backgroundColor: '#0A0A0A',
    borderWidth: 1,
    borderColor: '#181818',
    position: 'relative',
  },
  topPickImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  topPickBadgeTopLeft: {
    position: 'absolute',
    top: 10 * SCALE,
    left: 10 * SCALE,
    zIndex: 5,
  },
  topPickVegIcon: {
    width: 16 * SCALE,
    height: 16 * SCALE,
    resizeMode: 'contain',
  },
  topPickOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.78)',
    paddingHorizontal: 10 * SCALE,
    paddingVertical: 10 * SCALE,
  },
  topPickName: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13 * SCALE,
    color: '#B0B0B0',
    marginBottom: 6,
  },
  topPickPriceBtnRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topPickPriceText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 14 * SCALE,
    color: '#969696',
  },
  addBtnPill: {
    backgroundColor: '#000001',
    borderWidth: 1,
    borderColor: '#A36B22',
    borderRadius: 12 * SCALE,
    paddingHorizontal: 16 * SCALE,
    paddingVertical: 5 * SCALE,
  },
  addBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13 * SCALE,
    color: '#A78033',
  },
  qtyControlBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: '#A36B22',
    borderRadius: 12 * SCALE,
    paddingHorizontal: 6 * SCALE,
    paddingVertical: 3 * SCALE,
    gap: 8 * SCALE,
  },
  qtyBtn: {
    padding: 2,
  },
  qtyCountText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#CBA143',
  },

  // ── 6. "99 STORE" GRID SECTION (FIGMA 3026:989) ────────────────
  storeSectionContainer: {
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  sectionAccordionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  storeHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6 * SCALE,
  },
  store99Logo: {
    width: 26 * SCALE,
    height: 24 * SCALE,
    resizeMode: 'contain',
  },
  store99TitleMain: {
    fontFamily: 'Urbanist-Black',
    fontSize: 18 * SCALE,
    color: '#D4A115',
    letterSpacing: 0.5,
  },
  freeDeliveryPill99: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#050604',
    borderWidth: 1,
    borderColor: '#201B12',
    borderRadius: 12 * SCALE,
    paddingHorizontal: 10 * SCALE,
    paddingVertical: 5 * SCALE,
    alignSelf: 'flex-start',
    gap: 6 * SCALE,
    marginTop: 4,
    marginBottom: 12,
  },
  ticketIcon: {
    width: 14 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },
  freeDeliveryText99: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5 * SCALE,
    color: '#937525',
  },
  grid2Col: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12 * SCALE,
  },
  gridCard: {
    width: (SCREEN_WIDTH - 28 - 12 * SCALE) / 2,
    backgroundColor: '#070909',
    borderWidth: 1,
    borderColor: '#171716',
    borderRadius: 18 * SCALE,
    overflow: 'hidden',
    marginBottom: 4,
  },
  gridImgWrap: {
    width: '100%',
    height: 135 * SCALE,
    position: 'relative',
    backgroundColor: '#121212',
  },
  gridDishImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  gridVegTopLeft: {
    position: 'absolute',
    top: 8 * SCALE,
    left: 8 * SCALE,
    zIndex: 5,
  },
  gridVegIcon: {
    width: 14 * SCALE,
    height: 14 * SCALE,
    resizeMode: 'contain',
  },
  gridCardDetails: {
    padding: 10 * SCALE,
  },
  bestsellerRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6 * SCALE,
    marginBottom: 6,
  },
  bestsellerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  starIconSmall: {
    width: 11 * SCALE,
    height: 11 * SCALE,
    resizeMode: 'contain',
  },
  bestsellerText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 10.5 * SCALE,
    color: '#A48232',
  },
  nonVegPillSmall: {
    padding: 1,
  },
  redTriangleSmall: {
    width: 12 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },
  greenRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1D13',
    borderWidth: 1,
    borderColor: '#171D17',
    borderRadius: 8 * SCALE,
    paddingHorizontal: 6 * SCALE,
    paddingVertical: 2,
    gap: 3,
  },
  greenStarIcon: {
    width: 9 * SCALE,
    height: 9 * SCALE,
    resizeMode: 'contain',
  },
  greenRatingText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10.5 * SCALE,
    color: '#29814E',
  },
  gridDishTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#BCBDBD',
    marginBottom: 8,
    minHeight: 18 * SCALE,
  },
  priceAddRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceStack: {
    gap: 2,
  },
  strikePrice: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11.5 * SCALE,
    color: '#727272',
    textDecorationLine: 'line-through',
  },
  dealPriceBadge: {
    backgroundColor: '#F3AB07',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dealPriceText: {
    fontFamily: 'Urbanist-Black',
    fontSize: 12.5 * SCALE,
    color: '#523707',
  },
  goldAddBtn: {
    backgroundColor: '#000001',
    borderWidth: 1,
    borderColor: '#B1701A',
    borderRadius: 10 * SCALE,
    paddingHorizontal: 14 * SCALE,
    paddingVertical: 5 * SCALE,
  },
  goldAddBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#AB821E',
  },
  qtyControlBoxSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#000001',
    borderWidth: 1,
    borderColor: '#B1701A',
    borderRadius: 10 * SCALE,
    paddingHorizontal: 5 * SCALE,
    paddingVertical: 3 * SCALE,
    gap: 6 * SCALE,
  },
  qtyCountTextSmall: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11 * SCALE,
    color: '#CBA143',
  },

  // ── 7. RECOMMENDED GRID SECTION (FIGMA 3026:989) ───────────────
  recommendedSectionContainer: {
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  recommendedTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 17 * SCALE,
    color: '#BCBCBC',
  },
  recommendedPrice: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14 * SCALE,
    color: '#E5E2E1',
  },

  // ── 8. "PEOPLE USUALLY PAIR THIS WITH" (FIGMA NODE 3027:1416) ───
  pairSectionContainer: {
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  pairSectionTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16 * SCALE,
    color: '#BEBEBE',
  },
  pairGrid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10 * SCALE,
    marginTop: 6,
  },
  pairCard: {
    width: (SCREEN_WIDTH - 28 - 10 * SCALE) / 2,
    backgroundColor: '#090909',
    borderWidth: 1,
    borderColor: '#181715',
    borderRadius: 18 * SCALE,
    flexDirection: 'row',
    overflow: 'hidden',
    height: 106 * SCALE,
  },
  pairCardLeft: {
    flex: 1,
    padding: 8 * SCALE,
    justifyContent: 'space-between',
  },
  pairDietIcon: {
    width: 12 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },
  pairDishName: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5 * SCALE,
    color: '#BABABA',
    lineHeight: 15 * SCALE,
    flexShrink: 1,
  },
  pairPriceRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5 * SCALE,
  },
  pairPriceText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#757471',
  },
  pairRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#08160F',
    borderRadius: 6 * SCALE,
    paddingHorizontal: 4 * SCALE,
    paddingVertical: 1.5,
    gap: 2,
  },
  pairStarIcon: {
    width: 8 * SCALE,
    height: 8 * SCALE,
    resizeMode: 'contain',
  },
  pairRatingText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 9.5 * SCALE,
    color: '#196E40',
  },
  pairCardRight: {
    width: 78 * SCALE,
    height: '100%',
    position: 'relative',
    backgroundColor: '#121212',
  },
  pairDishImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  pairPlusBtn: {
    position: 'absolute',
    bottom: 6 * SCALE,
    right: 6 * SCALE,
    width: 26 * SCALE,
    height: 26 * SCALE,
    borderRadius: 6 * SCALE,
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#7E6325',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 3,
  },
  pairQtyBox: {
    position: 'absolute',
    bottom: 6 * SCALE,
    right: 6 * SCALE,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#7E6325',
    borderRadius: 6 * SCALE,
    paddingHorizontal: 4 * SCALE,
    paddingVertical: 2 * SCALE,
    gap: 4 * SCALE,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 3,
  },
  pairQtyBtn: {
    padding: 2,
  },
  pairQtyCountText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10 * SCALE,
    color: '#D8A635',
  },

  // ── 9. MENU CATEGORIES & FOOD ITEMS ────────────────────────────
  menuCategoriesWrapper: {
    paddingHorizontal: 14,
    gap: 16 * SCALE,
  },
  categoryBlock: {
    backgroundColor: '#060606',
    borderWidth: 1,
    borderColor: '#141414',
    borderRadius: 20 * SCALE,
    padding: 12 * SCALE,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6 * SCALE,
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1A1A1A',
  },
  categoryHeaderTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16 * SCALE,
    color: '#D4D4D4',
  },
  categoryHeaderCount: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13 * SCALE,
    color: '#737373',
  },
  foodItemCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12 * SCALE,
    gap: 12 * SCALE,
  },
  foodItemCardBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#121212',
  },
  foodItemInfo: {
    flex: 1,
    flexShrink: 1,
    marginRight: 8 * SCALE,
  },
  foodItemDietRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6 * SCALE,
    marginBottom: 4,
  },
  dietIconSmall: {
    width: 14 * SCALE,
    height: 14 * SCALE,
    resizeMode: 'contain',
  },
  bestsellerTag: {
    backgroundColor: '#2A1F0D',
    borderWidth: 1,
    borderColor: '#634718',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  bestsellerTagText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 8.5 * SCALE,
    color: '#CBA143',
  },
  foodItemTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14.5 * SCALE,
    color: '#DDDDDD',
    marginBottom: 4,
    flexShrink: 1,
  },
  foodItemPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6 * SCALE,
    marginBottom: 6,
  },
  foodItemPrice: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14 * SCALE,
    color: '#E5E2E1',
  },
  foodItemMrpStrike: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12 * SCALE,
    color: '#666666',
    textDecorationLine: 'line-through',
  },
  foodItemDesc: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5 * SCALE,
    color: '#777777',
    lineHeight: 16 * SCALE,
  },
  foodItemRightBox: {
    width: 104 * SCALE,
    height: 104 * SCALE,
    borderRadius: 16 * SCALE,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#161616',
    flexShrink: 0,
  },
  foodItemImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  foodItemAddContainer: {
    position: 'absolute',
    bottom: 6 * SCALE,
    alignSelf: 'center',
  },
  foodItemAddBtn: {
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#CBA143',
    borderRadius: 10 * SCALE,
    paddingHorizontal: 16 * SCALE,
    paddingVertical: 4 * SCALE,
  },
  foodItemAddText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#CBA143',
  },
  foodItemQtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#CBA143',
    borderRadius: 10 * SCALE,
    paddingHorizontal: 6 * SCALE,
    paddingVertical: 3 * SCALE,
    gap: 8 * SCALE,
  },
  foodItemQtyBtn: {
    padding: 2,
  },
  foodItemQtyText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11 * SCALE,
    color: '#CBA143',
  },

  // ── 10. FLOATING CIRCULAR ITEMS BUTTON (FIGMA 3026:989) ────────
  itemsFloatingCircle: {
    position: 'absolute',
    bottom: 24,
    right: 18,
    width: 66 * SCALE,
    height: 66 * SCALE,
    borderRadius: 33 * SCALE,
    backgroundColor: '#050605',
    borderWidth: 1.5,
    borderColor: '#CBA143',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#CBA143',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 8,
    zIndex: 100,
  },
  itemsFloatingCircleWithCart: {
    bottom: 128 * SCALE,
  },
  floatingBagIcon: {
    width: 19 * SCALE,
    height: 22 * SCALE,
    resizeMode: 'contain',
    marginBottom: 2,
  },
  floatingItemsText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10 * SCALE,
    color: '#D4A115',
    letterSpacing: 0.4,
  },
  floatingBadgeCount: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#DEA430',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  floatingBadgeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11,
    color: '#34230B',
  },

  // ── 11. STICKY BOTTOM "VIEW CART" BAR & UPSELL (FIGMA NODE 3027:1416) ──
  stickyBottomCartContainer: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 22 : 14,
    left: 14,
    right: 14,
    gap: 8 * SCALE,
    zIndex: 90,
  },
  upsellDiscountCard: {
    backgroundColor: '#090909',
    borderWidth: 1,
    borderColor: '#1F1F1D',
    borderRadius: 18 * SCALE,
    paddingHorizontal: 12 * SCALE,
    paddingVertical: 9 * SCALE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10 * SCALE,
  },
  discountPercentImg: {
    width: 28 * SCALE,
    height: 26 * SCALE,
    resizeMode: 'contain',
  },
  upsellTextWrap: {
    flex: 1,
  },
  upsellTextLine1: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12 * SCALE,
    color: '#B2B2B2',
  },
  upsellGoldHighlight: {
    fontFamily: 'Urbanist-Bold',
    color: '#B18A3B',
  },
  upsellTextLine2: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11 * SCALE,
    color: '#8E8E8E',
    marginTop: 1,
  },
  viewCartBarMain: {
    backgroundColor: '#090909',
    borderWidth: 1,
    borderColor: '#58482A',
    borderRadius: 20 * SCALE,
    paddingHorizontal: 14 * SCALE,
    paddingVertical: 8 * SCALE,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#58482A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  viewCartLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8 * SCALE,
  },
  greenCheckmarkImg: {
    width: 18 * SCALE,
    height: 18 * SCALE,
    resizeMode: 'contain',
  },
  viewCartCountText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#C4C4C4',
  },
  viewCartCtaBtn: {
    backgroundColor: '#E6A827',
    borderWidth: 1,
    borderColor: '#BB8F36',
    borderRadius: 16 * SCALE,
    paddingHorizontal: 18 * SCALE,
    paddingVertical: 10 * SCALE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6 * SCALE,
  },
  viewCartCtaText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14.5 * SCALE,
    color: '#422909',
  },
  viewCartChevronImg: {
    width: 8 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },

  // ── 12. MORE ACTIONS MODAL ─────────────────────────────────────
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 60,
    paddingRight: 16,
  },
  moreMenuCard: {
    width: 230 * SCALE,
    backgroundColor: '#0E0E0E',
    borderWidth: 1,
    borderColor: '#242424',
    borderRadius: 16 * SCALE,
    padding: 8 * SCALE,
    gap: 4,
  },
  moreMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10 * SCALE,
    paddingVertical: 10 * SCALE,
    paddingHorizontal: 10 * SCALE,
    borderRadius: 8,
  },
  moreMenuText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13 * SCALE,
    color: '#DDDDDD',
  },

  // ── 13. DISH CUSTOMIZATION POP-UP MODAL (FIGMA NODE 3027:1105) ──
  customModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  customModalBackdropDismiss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  customModalCard: {
    backgroundColor: '#0A0A08',
    borderTopLeftRadius: 28 * SCALE,
    borderTopRightRadius: 28 * SCALE,
    borderWidth: 1,
    borderColor: '#22201D',
    maxHeight: SCREEN_HEIGHT * 0.88,
    paddingTop: 16 * SCALE,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
  },
  customModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18 * SCALE,
    paddingBottom: 14 * SCALE,
    borderBottomWidth: 1,
    borderBottomColor: '#171715',
  },
  customModalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12 * SCALE,
    flex: 1,
  },
  customModalDishThumb: {
    width: 44 * SCALE,
    height: 44 * SCALE,
    borderRadius: 12 * SCALE,
    resizeMode: 'cover',
  },
  customModalDishThumbFallback: {
    width: 44 * SCALE,
    height: 44 * SCALE,
    borderRadius: 12 * SCALE,
    backgroundColor: '#1E1E1C',
  },
  customModalDishTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 18 * SCALE,
    color: '#E5E2E1',
    flex: 1,
  },
  customModalCloseBtn: {
    padding: 6,
  },
  customModalCloseImg: {
    width: 18 * SCALE,
    height: 18 * SCALE,
    resizeMode: 'contain',
  },
  customModalScroll: {
    paddingHorizontal: 16 * SCALE,
    paddingVertical: 12 * SCALE,
  },
  mascotSpeechRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10 * SCALE,
    marginBottom: 18 * SCALE,
  },
  mascotImg: {
    width: 58 * SCALE,
    height: 72 * SCALE,
    resizeMode: 'contain',
  },
  speechBubbleCard: {
    flex: 1,
    backgroundColor: '#13100B',
    borderWidth: 1,
    borderColor: '#342C1B',
    borderRadius: 18 * SCALE,
    paddingHorizontal: 14 * SCALE,
    paddingVertical: 10 * SCALE,
  },
  speechBubbleText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12.5 * SCALE,
    color: '#C5B496',
    lineHeight: 17 * SCALE,
  },
  customSectionWrap: {
    marginBottom: 20 * SCALE,
  },
  customSectionTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15.5 * SCALE,
    color: '#D4D4D4',
    marginBottom: 2,
  },
  customSectionSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12 * SCALE,
    color: '#777777',
    marginBottom: 10 * SCALE,
  },
  variantsBox: {
    backgroundColor: '#070806',
    borderWidth: 1,
    borderColor: '#1E1E1B',
    borderRadius: 18 * SCALE,
    overflow: 'hidden',
  },
  variantRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14 * SCALE,
    paddingVertical: 14 * SCALE,
  },
  variantLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10 * SCALE,
    flex: 1,
  },
  variantNameText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 14 * SCALE,
    color: '#CCCCCC',
  },
  variantRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12 * SCALE,
  },
  variantPriceText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14 * SCALE,
    color: '#CCCCCC',
  },
  radioCircleOutline: {
    width: 20 * SCALE,
    height: 20 * SCALE,
    borderRadius: 10 * SCALE,
    borderWidth: 2,
    borderColor: '#666666',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  radioCircleActive: {
    borderColor: '#DEA430',
  },
  radioCircleInner: {
    width: 10 * SCALE,
    height: 10 * SCALE,
    borderRadius: 5 * SCALE,
    backgroundColor: '#DEA430',
  },
  radioImg: {
    width: 20 * SCALE,
    height: 20 * SCALE,
    resizeMode: 'contain',
  },
  variantDivider: {
    height: 1,
    backgroundColor: '#171715',
    marginHorizontal: 14 * SCALE,
  },
  addonsBox: {
    backgroundColor: '#070806',
    borderWidth: 1,
    borderColor: '#201E1A',
    borderRadius: 18 * SCALE,
    overflow: 'hidden',
  },
  addonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14 * SCALE,
    paddingVertical: 13 * SCALE,
  },
  addonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8 * SCALE,
    flex: 1,
  },
  addonTitleWrap: {
    flex: 1,
    gap: 3,
  },
  addonTagPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#1E190D',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  addonTagText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 9 * SCALE,
    color: '#947A34',
  },
  addonNameText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13.5 * SCALE,
    color: '#CCCCCC',
  },
  addonRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10 * SCALE,
  },
  addonPriceText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5 * SCALE,
    color: '#888888',
  },
  checkboxOutline: {
    width: 20 * SCALE,
    height: 20 * SCALE,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#666666',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  checkboxActive: {
    borderColor: '#DEA430',
    backgroundColor: '#DEA430',
  },
  customModalBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16 * SCALE,
    paddingTop: 12 * SCALE,
    gap: 12 * SCALE,
    borderTopWidth: 1,
    borderTopColor: '#171715',
  },
  modalStepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: '#7F6D36',
    borderRadius: 16 * SCALE,
    height: 50 * SCALE,
    paddingHorizontal: 12 * SCALE,
    gap: 16 * SCALE,
  },
  stepperBtn: {
    padding: 6,
  },
  stepperCountText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16 * SCALE,
    color: '#FFFFFF',
  },
  modalAddCtaBtn: {
    flex: 1,
    height: 50 * SCALE,
    backgroundColor: '#D8A635',
    borderRadius: 16 * SCALE,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8 * SCALE,
  },
  modalAddCtaText: {
    fontFamily: 'Urbanist-Black',
    fontSize: 15.5 * SCALE,
    color: '#2E1F07',
  },
  modalAddCtaPipe: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15.5 * SCALE,
    color: '#3E2904',
  },
  modalAddCtaPrice: {
    fontFamily: 'Urbanist-Black',
    fontSize: 15.5 * SCALE,
    color: '#2E1F07',
  },

  // ── 14. COMMON UTILITIES ───────────────────────────────────────
  loadingBox: {
    paddingVertical: 30,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12.5 * SCALE,
    color: '#777777',
  },
  emptyBox: {
    paddingVertical: 30,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13 * SCALE,
    color: '#777777',
  },
  resetFiltersBtn: {
    backgroundColor: '#14110B',
    borderWidth: 1,
    borderColor: '#CBA143',
    borderRadius: 12 * SCALE,
    paddingHorizontal: 14 * SCALE,
    paddingVertical: 6 * SCALE,
  },
  resetFiltersText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#CBA143',
  },
  trustFooterBar: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  trustFooterLic: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11 * SCALE,
    color: '#555555',
  },
  targetDishHighlightCard: {
    backgroundColor: '#18150F',
    borderWidth: 1.5,
    borderColor: '#DEA430',
    borderRadius: 14,
    padding: 8,
    marginVertical: 4,
  },
  selectedFromSearchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DEA430',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  selectedFromSearchBadgeText: {
    fontSize: 9.5,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '800',
    color: '#000000',
    letterSpacing: 0.3,
  },
  hangingClosedWrapper: {
    alignItems: 'center',
    marginTop: 6 * SCALE,
    marginBottom: -14 * SCALE,
    zIndex: 20,
    elevation: 10,
    position: 'relative',
  },
  hangingNailDot: {
    position: 'absolute',
    top: -3.5 * SCALE,
    width: 7 * SCALE,
    height: 7 * SCALE,
    borderRadius: 3.5 * SCALE,
    backgroundColor: '#D4D4D8',
    borderWidth: 1,
    borderColor: '#52525B',
    zIndex: 25,
  },
  hangingSwingAssembly: {
    alignItems: 'center',
    height: SIGN_STRING_HEIGHT + SIGN_BOARD_HEIGHT,
  },
  closedBoardOuter: {
    backgroundColor: '#E86A17',
    borderRadius: 12 * SCALE,
    height: SIGN_BOARD_HEIGHT,
    padding: 3.5 * SCALE,
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 8,
  },
  closedBoardInner: {
    flex: 1,
    justifyContent: 'center',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 247, 237, 0.72)',
    borderRadius: 9 * SCALE,
    paddingHorizontal: 18 * SCALE,
    alignItems: 'center',
  },
  closedBoardCurrentlyText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 11 * SCALE,
    color: '#FFF7ED',
    lineHeight: 13 * SCALE,
  },
  closedBoardClosedText: {
    fontFamily: 'Urbanist-Black',
    fontSize: 17 * SCALE,
    color: '#FFFFFF',
    letterSpacing: 1.1,
    lineHeight: 20 * SCALE,
  },
  mainCardContainerOffline: {
    paddingTop: 24 * SCALE,
    borderColor: '#27272A',
  },
  offlineNoticeBlock: {
    paddingBottom: 12 * SCALE,
    marginBottom: 12 * SCALE,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E22',
  },
  offlineNoticeText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 13.5 * SCALE,
    lineHeight: 19 * SCALE,
    color: '#F97316',
  },

  // ── Swiggy-Style "Far Away Favourite" Bottom Sheet Modal Styles ──
  farAwayModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  farAwayModalSheet: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28 * SCALE,
    borderTopRightRadius: 28 * SCALE,
    paddingHorizontal: 22 * SCALE,
    paddingTop: 24 * SCALE,
  },
  farAwayAvatarWrapper: {
    width: 58 * SCALE,
    height: 58 * SCALE,
    position: 'relative',
    marginBottom: 16 * SCALE,
  },
  farAwayAvatarCircle: {
    width: 54 * SCALE,
    height: 54 * SCALE,
    borderRadius: 27 * SCALE,
    overflow: 'hidden',
    backgroundColor: '#ECE7FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  farAwayPinBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    zIndex: 3,
    width: 22 * SCALE,
    height: 22 * SCALE,
  },
  farAwaySheetTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 23 * SCALE,
    color: '#18181B',
    lineHeight: 29 * SCALE,
    letterSpacing: -0.3,
    marginBottom: 18 * SCALE,
  },
  farAwayNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 26 * SCALE,
  },
  farAwayNoticeEmoji: {
    fontSize: 24 * SCALE,
    marginRight: 12 * SCALE,
  },
  farAwayNoticeText: {
    flex: 1,
    fontFamily: 'Urbanist-Medium',
    fontSize: 14.5 * SCALE,
    color: '#4B5563',
    lineHeight: 21 * SCALE,
  },
  farAwayGotItBtn: {
    backgroundColor: '#FC8019', // Swiggy Orange
    borderRadius: 14 * SCALE,
    paddingVertical: 15 * SCALE,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FC8019',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  farAwayGotItText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16.5 * SCALE,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
});
