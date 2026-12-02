/**
 * HomeScreen.tsx — MyQuro Customer App
 * 
 * 100% Fully Functional & Dynamic Implementation of Figma Node 3019:288 + Node 3023:477
 * Connected to ViewModel state, live filters, database, favorites, location, search, and navigation.
 */

import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  Animated,
  Easing,
  Dimensions,
  StatusBar,
  Platform,
  RefreshControl,
  ToastAndroid,
  Modal,
  Share,
} from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, RadialGradient, Stop, Rect } from 'react-native-svg';
import {
  Heart,
  MoreVertical,
  Sparkles,
  User,
  Settings,
  ShoppingBag,
  Utensils,
  Share2,
  X,
  Star,
  MapPin,
  Clock,
  Search,
  Mic,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useViewModel } from '../state/MainViewModel';
import { cleanLocationLabel } from '../services/LocationService';
import { LocationSelectorSheet } from './LocationSelectorSheet';
import { isValidCoordPair, MAX_DELIVERY_RADIUS_KM } from '../utils/serviceability';
import { formatRatingCount } from '../utils/ratingFormat';
import { TopSearchSheetOverlay } from '../components/TopSearchSheetOverlay';
import { Top10CarouselSection } from '../components/Top10CarouselSection';
import { NewlyLaunchedCarouselSection } from '../components/NewlyLaunchedCarouselSection';
import { SurpriseFreebieSection } from '../components/SurpriseFreebieSection';
import { DiningPricesHeroBanner } from '../components/DiningPricesHeroBanner';
import { TopGoldBackdrop, CategoryTileGradient, TOP_GOLD_STATUS_COLOR } from '../components/TopSectionTheme';
import { UnserviceableLocationView } from '../components/UnserviceableLocationView';
import { Restaurant } from '../types';
import {
  SCALE,
  scale,
  moderateScale,
  isTablet,
  isSmallDevice,
  SCREEN_WIDTH,
  MAX_CONTENT_WIDTH,
} from '../utils/responsive';

const BANNER_WIDTH = Math.min(SCREEN_WIDTH - 28, isTablet ? 640 : SCREEN_WIDTH - 28);
const BANNER_HEIGHT = BANNER_WIDTH * (941 / 1672);

// ─── Direct Figma Asset Imports (Node 3019:288) ────────────────────────────────
const imgImage44 = require('../assets/home/figma/imgImage44.png'); // Gold Chevron
const imgImage40 = require('../assets/home/figma/imgImage40.png'); // Gold Location Pin
const imgImage43 = require('../assets/home/figma/imgImage43.png'); // Scooter Graphic
const imgImage42 = require('../assets/home/figma/imgImage42.png'); // Yellow Profile Pin
const imgImage41 = require('../assets/home/figma/imgImage41.png'); // Hamburger 3 Lines

// Category Tiles Assets
const imgImage39 = require('../assets/home/figma/imgImage39.png'); // Food Burger
const imgImage38 = require('../assets/home/figma/imgImage38.png'); // Instamart Bag
const imgImage37 = require('../assets/home/figma/imgImage37.png'); // Dineout Cloche
const imgImage36 = require('../assets/home/figma/imgImage36.png'); // Wine Stores Bottle/Glass

// Search & Veg Assets
const imgImage35 = require('../assets/home/figma/imgImage35.png'); // Search Glass
const imgImage34 = require('../assets/home/figma/imgImage34.png'); // Yellow Mic
const imgBackground11 = require('../assets/home/figma/imgBackground11.png'); // Divider

// Deals Row Assets
const imgImage22 = require('../assets/home/deal_delightful_70off.png'); // Delightful Deals (70% Off Badge)
const imgImage21 = require('../assets/home/deal_free_treat.png'); // Get A Free Treat (Gulab Jamun + Shake)
const imgImage20 = require('../assets/home/deal_min200_pizza.png'); // Min. ₹200 OFF (Whole Pizza)

// Reorder Restaurant Cards Icons
const imgImage17 = require('../assets/home/figma/imgImage17.png'); // Star icon
const imgImage14 = require('../assets/home/figma/imgImage14.png'); // Star icon
const imgImage11 = require('../assets/home/figma/imgImage11.png'); // Star icon

// ─── "WHAT'S ON YOUR MIND?" Food Category Assets ──────────────────────────────
const catImgSpecials = require('../assets/categories/cat_specials.png');
const catImgBiryani = require('../assets/categories/cat_biryani.png');
const catImgPizzas = require('../assets/categories/cat_pizzas.png');
const catImgBurgers = require('../assets/categories/cat_burgers.png');
const catImgRolls = require('../assets/categories/cat_rolls.png');
const catImgNorthIndian = require('../assets/categories/cat_north_indian.png');
const catImgChinese = require('../assets/categories/cat_chinese.png');
const catImgSouthIndian = require('../assets/categories/cat_south_indian.png');
const catImgDesserts = require('../assets/categories/cat_desserts.png');
const catImgBeverages = require('../assets/categories/cat_beverages.png');
const catImgChaat = require('../assets/categories/cat_chaat.png');
const catImgHealthy = require('../assets/categories/cat_healthy.png');
const catImgMomos = require('../assets/categories/cat_momos.png');
const catImgThali = require('../assets/categories/cat_thali.png');

// Vertical Cards Icons
const expImg18 = require('../assets/home/figma_explore/imgImage18.png'); // Truck icon
const expImg19 = require('../assets/home/figma_explore/imgImage19.png'); // Green Star icon
const expImg13 = require('../assets/home/figma_explore/imgImage13.png'); // Truck icon
const expImg14 = require('../assets/home/figma_explore/imgImage14.png'); // Green Star icon
const expImg8 = require('../assets/home/figma_explore/imgImage8.png');  // Truck icon
// QURO Gold Badge
const quroBadgeImg = require('../assets/images/quro_badge.png');

// Helper to safely extract restaurant image source
const getRestaurantImageSource = (restaurant: Restaurant) => {
  if (!restaurant?.image) {
    return { uri: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&q=80' };
  }
  return typeof restaurant.image === 'string' ? { uri: restaurant.image } : restaurant.image;
};

// ─── Extended Food Categories for "WHAT'S ON YOUR MIND?" ──────────────────
export const WHATS_ON_MIND_CATEGORIES = [
  { id: 'Specials', label: 'Specials', img: catImgSpecials, regex: /.*/ },
  { id: 'Biryani', label: 'Biryani', img: catImgBiryani, regex: /biryani|dum|pulao|hyderabadi/i },
  { id: 'Pizzas', label: 'Pizzas', img: catImgPizzas, regex: /pizza|italian|pasta|crust|cheese/i },
  { id: 'Burgers', label: 'Burgers', img: catImgBurgers, regex: /burger|sandwich|patty|slider/i },
  { id: 'Rolls', label: 'Rolls & Wraps', img: catImgRolls, regex: /roll|kathi|shawarma|wrap|frankie/i },
  { id: 'North Indian', label: 'North Indian', img: catImgNorthIndian, regex: /north indian|curry|punjabi|mughlai|paneer|dal|roti|tandoori|butter chicken/i },
  { id: 'Chinese', label: 'Chinese', img: catImgChinese, regex: /chinese|asian|noodle|manchurian|fried rice|dimsum|momo|schezwan|hakka/i },
  { id: 'South Indian', label: 'South Indian', img: catImgSouthIndian, regex: /south indian|dosa|idli|sambhar|vada|uttapam|chennai/i },
  { id: 'Desserts', label: 'Desserts', img: catImgDesserts, regex: /dessert|sweet|cake|ice cream|pastry|waffle|bakery|halwa|gulab jamun|mithai/i },
  { id: 'Beverages', label: 'Beverages', img: catImgBeverages, regex: /beverage|drink|juice|shake|coffee|tea|smoothie|soda|mocktail|cold coffee/i },
  { id: 'Chaat', label: 'Chaat & Snacks', img: catImgChaat, regex: /chaat|street food|samosa|pani puri|kachori|snack|pav bhaji|tikki|golgappe/i },
  { id: 'Healthy', label: 'Healthy & Salads', img: catImgHealthy, regex: /healthy|salad|diet|bowl|keto|vegan|greens|protein/i },
  { id: 'Momos', label: 'Momos', img: catImgMomos, regex: /momo|dim sum|dumpling|tibetan|steamed momo/i },
  { id: 'Thali', label: 'Grand Thali', img: catImgThali, regex: /thali|meal|combo|platter|lunch box/i },
];

export const HomeScreen = ({
  onNavigateToExplore,
  onNavigateToFavourites,
  onNavigateToProfile,
  onNavigateToSearch,
  onNavigateToRestaurant,
  onNavigateToCart,
  onNavigateToDining,
  onNavigateToDelightfulDeals,
  onNavigateToFreeTreat,
  onNavigateToMin200,
  onNavigateToInstamart,
  navigation,
}: any) => {
  const insets = useSafeAreaInsets();
  const {
    allRestaurants,
    restaurantsList,
    currentLocation,
    setCurrentLocation,
    toggleFavourite,
    favouriteRestaurantsList,
    foodItems = [],
    userOrders = [],
    refreshUserOrders,
    refreshData,
    isVegMode,
    toggleVegMode,
    savedAddresses = [],
    isLoading,
    cartItems = [],
    addToCart,
    updateCartQuantity,
  } = useViewModel();

  const [showLocationSheet, setShowLocationSheet] = useState(false);
  const [isSearchSheetOpen, setIsSearchSheetOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSegment, setActiveSegment] = useState<'reorder' | 'food15'>('reorder');
  const [activeExploreCat, setActiveExploreCat] = useState('Specials');
  const [activeDealOffer, setActiveDealOffer] = useState<string | null>(null);
  const [isNewlyLaunchedVisible, setIsNewlyLaunchedVisible] = useState(false);
  const newlyLaunchedTopYRef = useRef<number>(Number.MAX_SAFE_INTEGER);
  const homeScrollY = useRef(new Animated.Value(0)).current;
  const [restaurantMenuAnchor, setRestaurantMenuAnchor] = useState<{
    restaurant: Restaurant;
    top: number;
    right: number;
  } | null>(null);

  // Safe area top padding calculation ensuring status bar & notch are never collided
  const safeTopPadding = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 44
  ) + (Platform.OS === 'android' ? 8 : 4);

  // Adaptive top offset for sticky header below Dynamic Island (iPhone 15+) or Android status bar
  const safeStickyTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 44
  );

  // ─── Cinematic Ambient & Interactive Animations ───
  const glowAnim = useRef(new Animated.Value(0.4)).current;

  // Staggered Entrance Animations
  const headerAnim = useRef(new Animated.Value(0)).current;
  const categoryTilesAnim = useRef(new Animated.Value(0)).current;
  const searchRowAnim = useRef(new Animated.Value(0)).current;
  const heroBannerAnim = useRef(new Animated.Value(0)).current;
  const dealsRowAnim = useRef(new Animated.Value(0)).current;
  const categoriesAnim = useRef(new Animated.Value(0)).current;
  const restaurantsAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Ambient Gold Radiance Pulsing Loop
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 0.9,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0.35,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // 3. Staggered Cinematic Page Entrance
    Animated.stagger(70, [
      Animated.timing(headerAnim, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(categoryTilesAnim, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(searchRowAnim, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(heroBannerAnim, {
        toValue: 1,
        friction: 7,
        tension: 42,
        useNativeDriver: true,
      }),
      Animated.timing(dealsRowAnim, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(categoriesAnim, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(restaurantsAnim, {
        toValue: 1,
        duration: 350,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [glowAnim, headerAnim, categoryTilesAnim, searchRowAnim, heroBannerAnim, dealsRowAnim, categoriesAnim, restaurantsAnim]);

  const isFav = useCallback(
    (id: string) => {
      return (favouriteRestaurantsList || []).some(
        (f: any) => f.id === id || f.restaurantId === id
      );
    },
    [favouriteRestaurantsList]
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        refreshData ? refreshData() : Promise.resolve(),
        refreshUserOrders ? refreshUserOrders() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshData, refreshUserOrders]);

  const onSelectRestaurant = (id: string, targetDishName?: string) => {
    if (onNavigateToRestaurant) {
      onNavigateToRestaurant(id, null, false, targetDishName, isVegMode ? 'veg' : undefined);
    } else if (navigation?.navigate) {
      navigation.navigate('RestaurantDetail', { id, targetDishName, initialDiet: isVegMode ? 'veg' : undefined });
    }
  };

  const handleToggleFav = (id: string, name?: string) => {
    toggleFavourite(id);
    const added = !isFav(id);
    if (Platform.OS === 'android') {
      ToastAndroid.show(
        added ? `Added ${name || 'restaurant'} to favorites` : `Removed from favorites`,
        ToastAndroid.SHORT
      );
    }
  };

  // Helper to accurately classify if a restaurant qualifies for the Pure Veg filter
  const isPureVegRestaurant = useCallback((res: Restaurant): boolean => {
    // 1. Check if model already classified it as pure veg
    if (res.isPureVeg === true) {
      return true;
    }

    const rType = (res.restaurantType || (res as any).restaurant_type || res.category || '').toLowerCase();
    const fullText = `${res.name} ${rType} ${res.cuisine || ''} ${res.dishesCategory || ''} ${res.description || ''} ${(res.tags || []).join(' ')}`.toLowerCase();

    // 2. Explicit non-veg disqualifiers (meats, poultry, seafood, mughlai, kebabs, etc.)
    if (/chicken|mutton|fish|meat|beef|pork|prawn|kebab|mughlai|bbq|barbeque|seafood|non\s*veg|non-veg/i.test(fullText)) {
      return false;
    }

    // 3. Explicit pure veg / vegetarian type or name
    if (/pure\s*veg|purely\s*veg|100%\s*veg|vegetarian|jain/i.test(rType) || /pure\s*veg|purely\s*veg|100%\s*veg|vegetarian|jain/i.test(res.name)) {
      return true;
    }

    if (rType === 'veg' || res.category?.toLowerCase() === 'veg') {
      return true;
    }

    // 4. Check foodItems menu items if loaded: ALL items must be veg and AT LEAST ONE veg item
    if (foodItems && foodItems.length > 0) {
      const restDishes = foodItems.filter((f: any) => f.restaurantId === res.id || f.restaurantName === res.name);
      if (restDishes.length > 0) {
        const hasVeg = restDishes.some((d: any) => d.isVeg === true || d.isVeg === 'true' || d.isVeg === 1);
        const hasNonVeg = restDishes.some((d: any) => d.isVeg === false || d.isVeg === 'false' || d.isVeg === 0);
        if (hasVeg && !hasNonVeg) return true;
        if (hasNonVeg) return false;
      }
    }

    return false;
  }, [foodItems]);

  // Helper to accurately classify if a restaurant qualifies for Veg Mode
  // (Pure Veg restaurants OR multi-cuisine restaurants that serve vegetarian dishes)
  const servesVegFood = useCallback((res: Restaurant): boolean => {
    // 1. If explicitly pure veg, always qualifies
    if (res.isPureVeg === true || isPureVegRestaurant(res)) {
      return true;
    }

    // 2. If dishes are loaded, check if restaurant has ANY vegetarian item
    if (foodItems && foodItems.length > 0) {
      const restDishes = foodItems.filter((f: any) => f.restaurantId === res.id || f.restaurantName === res.name);
      if (restDishes.length > 0) {
        return restDishes.some((d: any) => d.isVeg === true || d.isVeg === 'true' || d.isVeg === 1);
      }
    }

    // 3. Exclude only strictly meat-only raw butcher / meat markets
    const rType = (res.restaurantType || (res as any).restaurant_type || res.category || '').toLowerCase();
    const fullText = `${res.name} ${rType} ${res.cuisine || ''}`.toLowerCase();
    if (/raw\s*meat|butcher|fish\s*market|raw\s*chicken|pork\s*ribs\s*only/i.test(fullText)) {
      return false;
    }

    // Standard restaurants (North Indian, South Indian, Pizza, Chinese, Fast Food, Dhabas) serve veg dishes
    return true;
  }, [isPureVegRestaurant, foodItems]);

  const handleToggleVeg = () => {
    const nextState = !isVegMode;
    toggleVegMode();
    if (Platform.OS === 'android') {
      ToastAndroid.show(
        nextState ? '🌿 Veg Mode ON — Showing vegetarian options & pure veg' : 'Veg Mode OFF — Showing all restaurants',
        ToastAndroid.SHORT
      );
    }
  };

  const hasValidLocation = isValidCoordPair(currentLocation?.latitude, currentLocation?.longitude);

  // Detect if user location is completely outside platform delivery radius (Swiggy Style Unserviceable Zone)
  const isLocationUnserviceable = useMemo(() => {
    if (isLoading) return false;
    if (!hasValidLocation) return false;
    const hasServiceableInArea = restaurantsList && restaurantsList.length > 0;
    const hasAnyRegisteredOutlets = allRestaurants && allRestaurants.length > 0;
    return !hasServiceableInArea && Boolean(hasAnyRegisteredOutlets);
  }, [isLoading, hasValidLocation, restaurantsList, allRestaurants]);

  // Base list of restaurants: enforce radius-filtered restaurantsList whenever user GPS is known
  const sourceRestaurants = useMemo(() => {
    if (hasValidLocation) return restaurantsList || [];
    if (restaurantsList && restaurantsList.length > 0) return restaurantsList;
    if (allRestaurants && allRestaurants.length > 0) return allRestaurants;
    return [];
  }, [hasValidLocation, allRestaurants, restaurantsList]);

  // Dynamic filtering based on all active user selections
  const filteredRestaurants = useMemo(() => {
    let list = sourceRestaurants.filter((res) => {
      // 1. Veg Mode: Show pure veg + restaurants that serve vegetarian food
      if (isVegMode) {
        if (!servesVegFood(res)) return false;
      }

      // 2. Category Filter (Specials, Biryani, Pizzas, Burgers, Rolls, etc.)
      if (activeExploreCat && activeExploreCat !== 'Specials') {
        const catDef = WHATS_ON_MIND_CATEGORIES.find(c => c.id === activeExploreCat);
        const targetRegex = catDef?.regex || new RegExp(activeExploreCat, 'i');
        const resText = `${res.cuisine || ''} ${res.dishesCategory || ''} ${res.name || ''} ${res.category || ''}`;
        const directMatch = targetRegex.test(resText);

        const dishMatch = foodItems && foodItems.length > 0
          ? foodItems.some((f: any) => (f.restaurantId === res.id || f.restaurantName === res.name) && targetRegex.test(`${f.name || ''} ${f.category || ''} ${f.description || ''}`))
          : false;

        if (!directMatch && !dishMatch) return false;
      }

      // 3. Deal Filter
      if (activeDealOffer === '70OFF') {
        const has70 = Boolean(res.offer?.includes('70%') || res.rating >= 4.0);
        if (!has70) return false;
      } else if (activeDealOffer === 'MIN200') {
        const has200 = res.rating >= 4.2;
        if (!has200) return false;
      }

      return true;
    });

    // In Veg Mode: Boost Pure Veg restaurants to the top, followed by veg-friendly restaurants
    if (isVegMode) {
      list = [...list].sort((a, b) => {
        const aPure = a.isPureVeg || isPureVegRestaurant(a);
        const bPure = b.isPureVeg || isPureVegRestaurant(b);
        if (aPure && !bPure) return -1;
        if (!aPure && bPure) return 1;
        return 0;
      });
    }

    return list;
  }, [sourceRestaurants, isVegMode, servesVegFood, isPureVegRestaurant, activeExploreCat, activeDealOffer, foodItems]);

  const isRestaurantOffline = useCallback((res: Restaurant): boolean => {
    if (res.isClosed === true || res.isOpen === false) return true;
    if (res.snoozedUntil && new Date(res.snoozedUntil).getTime() > Date.now()) return true;
    if (res.autoPausedUntil && new Date(res.autoPausedUntil).getTime() > Date.now()) return true;
    if (res.restaurantStatus && String(res.restaurantStatus).toLowerCase() !== 'active') return true;
    return false;
  }, []);

  // Separate currently open restaurants from offline ones while keeping active filters
  const { onlineRestaurants, offlineRestaurants } = useMemo(() => {
    const online: Restaurant[] = [];
    const offline: Restaurant[] = [];
    for (const res of filteredRestaurants) {
      if (isRestaurantOffline(res)) {
        offline.push(res);
      } else {
        online.push(res);
      }
    }
    return { onlineRestaurants: online, offlineRestaurants: offline };
  }, [filteredRestaurants, isRestaurantOffline]);

  // Horizontal cards based on active segment (Reorder vs Food in 15 mins)
  const horizontalCardList = useMemo(() => {
    let baseList = sourceRestaurants;
    if (isVegMode) {
      baseList = baseList.filter(servesVegFood);
    }
    if (activeSegment === 'food15') {
      return baseList
        .filter((r) => !isRestaurantOffline(r) && r.deliveryTime && r.deliveryTime <= 25)
        .slice(0, 5);
    }
    // Reorder: Prioritize restaurants from real past orders in database!
    if (userOrders && userOrders.length > 0) {
      const orderedRestIds = Array.from(new Set(userOrders.map((o: any) => o.restaurantId).filter(Boolean)));
      const orderedRestaurants = orderedRestIds
        .map(id => baseList.find(r => r.id === id))
        .filter(Boolean) as Restaurant[];
      const otherPlaces = baseList.filter(
        r => !orderedRestIds.includes(r.id) && !isRestaurantOffline(r) && (isFav(r.id) || r.rating >= 4.0)
      );
      return [...orderedRestaurants, ...otherPlaces].slice(0, 5);
    }
    // Fallback: Favorite and highly rated places (online kitchens first)
    return baseList
      .filter((r) => !isRestaurantOffline(r) && (isFav(r.id) || r.rating >= 4.0))
      .slice(0, 5);
  }, [sourceRestaurants, isVegMode, servesVegFood, activeSegment, favouriteRestaurantsList, isFav, userOrders]);

  const handleHeroBannerPress = () => {
    if (onNavigateToDelightfulDeals) {
      onNavigateToDelightfulDeals();
    } else {
      setActiveDealOffer('DELIGHT');
      if (Platform.OS === 'android') {
        ToastAndroid.show('Exploring Curated Signatures!', ToastAndroid.SHORT);
      }
    }
  };

  const handleDealPress = (dealType: string, title: string) => {
    if (dealType === 'DELIGHT' && onNavigateToDelightfulDeals) {
      onNavigateToDelightfulDeals();
      return;
    }
    if (dealType === 'FREETREAT' && onNavigateToFreeTreat) {
      onNavigateToFreeTreat();
      return;
    }
    if (dealType === 'MIN200' && onNavigateToMin200) {
      onNavigateToMin200();
      return;
    }
    setActiveDealOffer(dealType);
    if (Platform.OS === 'android') {
      ToastAndroid.show(`Applied offer: ${title}`, ToastAndroid.SHORT);
    }
  };

  const handleOpenActionMenu = (restaurant: Restaurant, e: any) => {
    const pageY = e?.nativeEvent?.pageY;
    const pageX = e?.nativeEvent?.pageX;
    if (pageY !== undefined && pageX !== undefined) {
      setRestaurantMenuAnchor({
        restaurant,
        top: Math.min(pageY + 12, Dimensions.get('window').height - 150),
        right: Math.max(16, SCREEN_WIDTH - pageX - 10),
      });
    } else {
      setRestaurantMenuAnchor({
        restaurant,
        top: 250,
        right: 20,
      });
    }
  };

  const renderVerticalRestaurantCard = (restaurant: Restaurant, isOffline: boolean) => {
    const resImg = getRestaurantImageSource(restaurant);

    return (
      <TouchableOpacity
        key={restaurant.id}
        style={[styles.vResCard, isOffline && styles.vResCardOffline]}
        activeOpacity={isOffline ? 0.8 : 0.92}
        onPress={() => onSelectRestaurant(restaurant.id)}
      >
        {/* Left Photo & Badges */}
        <View style={styles.vResImgBox}>
          <Image
            source={resImg}
            style={[styles.vResImg, isOffline && { opacity: 0.42 }]}
          />

          {/* Interactive Favorite Heart */}
          <TouchableOpacity
            style={styles.vResHeartBtn}
            activeOpacity={0.7}
            onPress={() => handleToggleFav(restaurant.id, restaurant.name)}
          >
            <Heart
              size={14 * SCALE}
              color={isFav(restaurant.id) ? '#FF334B' : '#FFFFFF'}
              fill={isFav(restaurant.id) ? '#FF334B' : 'rgba(0,0,0,0.3)'}
            />
          </TouchableOpacity>

          {isOffline ? (
            <View style={styles.vResImgOfflineOverlay}>
              <View style={styles.vResOfflineBadge}>
                <Clock size={11 * SCALE} color="#D4D4D8" />
                <Text style={styles.vResOfflineBadgeText}>OFFLINE</Text>
              </View>
            </View>
          ) : restaurant.offer ? (
            <View style={styles.vResOfferBox}>
              <Text style={styles.vResOffer70} numberOfLines={1}>
                {restaurant.offer.split(' ')[0]}
              </Text>
              <Text style={styles.vResOfferUpto} numberOfLines={1}>
                {restaurant.offer.split(' ').slice(1).join(' ')}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Right Info Column */}
        <View style={[styles.vResInfoBox, isOffline && { opacity: 0.72 }]}>
          <View style={styles.vResHeaderRow}>
            <Text style={[styles.vResTitleText, isOffline && { color: '#9CA3AF' }]} numberOfLines={1}>
              {restaurant.name}
            </Text>

            {/* 3 Dots Action Button */}
            <TouchableOpacity
              activeOpacity={0.6}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              onPress={(e) => handleOpenActionMenu(restaurant, e)}
            >
              <MoreVertical size={16 * SCALE} color="#777777" />
            </TouchableOpacity>
          </View>

          <View style={styles.vResRatingRow}>
            <Image source={expImg19} style={[styles.vResGreenStar, isOffline && { opacity: 0.55 }]} />
            <Text style={styles.vResRatingText}>
              {Number(restaurant.rating) > 0 ? Number(restaurant.rating).toFixed(1) : 'NEW'}{formatRatingCount(restaurant.reviewCount) ? ` (${formatRatingCount(restaurant.reviewCount)})` : ''}{!isOffline && restaurant.deliveryTime ? ` • ${restaurant.deliveryTime} mins` : ''}
            </Text>
            {isPureVegRestaurant(restaurant) ? (
              <View style={{ backgroundColor: '#051A0E', borderWidth: 1, borderColor: isOffline ? '#3F3F46' : '#00A352', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginLeft: 6 }}>
                <Text style={{ color: isOffline ? '#9CA3AF' : '#00D06C', fontSize: 9 * SCALE, fontFamily: 'Urbanist-Bold' }}>PURE VEG</Text>
              </View>
            ) : isVegMode ? (
              <View style={{ backgroundColor: '#051A0E', borderWidth: 1, borderColor: '#16A34A', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginLeft: 6 }}>
                <Text style={{ color: '#4ADE80', fontSize: 9 * SCALE, fontFamily: 'Urbanist-Bold' }}>VEG OPTIONS</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.vResCuisineText} numberOfLines={1}>
            {restaurant.cuisine}
          </Text>
          <Text style={styles.vResLocationText} numberOfLines={1}>
            {restaurant.address || restaurant.city || ''} {restaurant.distance ? `• ${restaurant.distance} km` : ''}
          </Text>

          {isOffline ? (
            <View style={styles.vResOfflineStatusPill}>
              <Clock size={12 * SCALE} color="#9CA3AF" />
              <Text style={styles.vResOfflineStatusText} numberOfLines={1}>
                Uh-oh! Outlet closed • Should be back soon
              </Text>
            </View>
          ) : (
            <View style={styles.vResDeliveryPill}>
              <View style={styles.vResDeliveryLeft}>
                <Image source={expImg18} style={styles.vResTruckIcon} />
                <Text style={styles.vResFreeDeliveryText}>FREE DELIVERY</Text>
              </View>
              <View style={styles.vResPillDivider} />
              <View style={styles.vResOneBenefitsRight}>
                <Image source={quroBadgeImg} style={styles.vResQuroBadgeImg} resizeMode="contain" />
                <Text style={styles.vResBenefitsText}>BENEFITS</Text>
              </View>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (isLocationUnserviceable) {
    return (
      <View style={styles.root}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" translucent={false} />

        {/* Solid Black Top Safe Area Inset / Dynamic Island Header */}
        <View style={{ height: safeStickyTop, backgroundColor: '#000000', width: '100%' }} />

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 0] TOP HEADER (Original Home Header: Location on left, Free Delivery + Profile on right)
            ════════════════════════════════════════════════════════════════════════ */}
        <View style={[styles.header, { paddingTop: Platform.OS === 'android' ? 8 : 4 }]}>
          {/* Left Column: Home label + Location Address */}
          <View style={styles.headerLeftCol}>
            <TouchableOpacity
              style={styles.homeLabelRow}
              activeOpacity={0.75}
              onPress={() => setShowLocationSheet(true)}
            >
              <Text style={styles.homeText} numberOfLines={1} ellipsizeMode="tail">
                {cleanLocationLabel(currentLocation?.label) || 'Home'}
              </Text>
              <Image source={imgImage44} style={styles.goldChevronImg} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.addressRow}
              activeOpacity={0.75}
              onPress={() => setShowLocationSheet(true)}
            >
              <Image source={imgImage40} style={styles.locationPinImg} />
              <Text style={styles.addressText} numberOfLines={1} ellipsizeMode="tail">
                {currentLocation?.address || 'Select your delivery location'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Right Column: Free Delivery Pill + Profile/Menu Pill */}
          <View style={styles.headerRightCol}>
            <TouchableOpacity
              style={styles.freeDeliveryPill}
              activeOpacity={0.85}
              onPress={() => {
                if (Platform.OS === 'android') {
                  ToastAndroid.show('FREE DELIVERY is active on all orders with one', ToastAndroid.SHORT);
                }
              }}
            >
              <Text style={styles.freeText}>FREE</Text>
              <Text style={styles.deliveryText}>DELIVERY</Text>
              <Image source={imgImage43} style={styles.scooterImg} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileMenuPill}
              activeOpacity={0.85}
              onPress={() => onNavigateToProfile && onNavigateToProfile()}
            >
              <Image source={imgImage42} style={styles.profilePinImg} />
              <Image source={imgImage41} style={styles.hamburgerImg} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Unserviceable Body View */}
        <UnserviceableLocationView />

        <LocationSelectorSheet
          visible={showLocationSheet}
          onClose={() => setShowLocationSheet(false)}
          onLocationSelected={setCurrentLocation}
        />
      </View>
    );
  }

  const topBackdropHeight = safeStickyTop + Math.round(776 * SCALE);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={TOP_GOLD_STATUS_COLOR} translucent={false} />

      {/* Continuous Bright Royal Gold Backdrop starting from very top of screen through Surprise Freebie */}
      <TopGoldBackdrop height={topBackdropHeight} scrollY={homeScrollY} idPrefix="home" />

      {/* Transparent Top Safe Area Inset so continuous top gold gradient reaches under notch */}
      <View style={{ height: safeStickyTop, backgroundColor: 'transparent', width: '100%', zIndex: 1 }} />

      <Animated.ScrollView
        style={{ zIndex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[8]}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: homeScrollY } } }],
          {
            useNativeDriver: true,
            listener: (e: any) => {
              if (isNewlyLaunchedVisible) return;
              const scrollY = e?.nativeEvent?.contentOffset?.y ?? 0;
              const viewH = e?.nativeEvent?.layoutMeasurement?.height ?? 0;
              if (scrollY + viewH >= newlyLaunchedTopYRef.current + 120 * SCALE) {
                setIsNewlyLaunchedVisible(true);
              }
            },
          }
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#D4AF37"
            colors={['#D4AF37']}
            progressBackgroundColor="#000000"
          />
        }
      >
        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 0] TOP HEADER (Location on left, Free Delivery + Profile on right)
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={[
            styles.header,
            {
              paddingTop: Platform.OS === 'android' ? 8 : 4,
              opacity: headerAnim,
              transform: [
                {
                  translateY: headerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-16, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Left Column: Home label + Location Address */}
          <View style={styles.headerLeftCol}>
            <TouchableOpacity
              style={styles.homeLabelRow}
              activeOpacity={0.75}
              onPress={() => setShowLocationSheet(true)}
            >
              <Text style={styles.homeText} numberOfLines={1} ellipsizeMode="tail">
                {cleanLocationLabel(currentLocation?.label) || 'Home'}
              </Text>
              <Image source={imgImage44} style={styles.goldChevronImg} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.addressRow}
              activeOpacity={0.75}
              onPress={() => setShowLocationSheet(true)}
            >
              <Image source={imgImage40} style={styles.locationPinImg} />
              <Text style={styles.addressText} numberOfLines={1} ellipsizeMode="tail">
                {currentLocation?.address || 'Select your delivery location'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Right Column: Free Delivery Pill + Profile/Menu Pill */}
          <View style={styles.headerRightCol}>
            <TouchableOpacity
              style={styles.freeDeliveryPill}
              activeOpacity={0.85}
              onPress={() => {
                if (Platform.OS === 'android') {
                  ToastAndroid.show('FREE DELIVERY is active on all orders with one', ToastAndroid.SHORT);
                }
              }}
            >
              <Text style={styles.freeText}>FREE</Text>
              <Text style={styles.deliveryText}>DELIVERY</Text>
              <Image source={imgImage43} style={styles.scooterImg} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileMenuPill}
              activeOpacity={0.85}
              onPress={() => onNavigateToProfile && onNavigateToProfile()}
            >
              <Image source={imgImage42} style={styles.profilePinImg} />
              <Image source={imgImage41} style={styles.hamburgerImg} />
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 1] CATEGORY TILES (Food, Instamart, Dineout, Wine Stores)
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={[
            styles.categoryRow,
            {
              opacity: categoryTilesAnim,
              transform: [
                {
                  scale: categoryTilesAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.94, 1],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Tile 1: Food (Active Highlight) */}
          <TouchableOpacity
            style={[styles.catTile, styles.catTileActive]}
            activeOpacity={0.85}
            onPress={() => {
              setActiveExploreCat('Specials');
              setActiveDealOffer(null);
            }}
          >
            <CategoryTileGradient active gradId="homeFoodGrad" />
            <Image source={imgImage39} style={styles.catBurgerImg} />
            <Text style={[styles.catTileLabel, styles.catTileLabelActive]}>
              Food
            </Text>
          </TouchableOpacity>

          {/* Tile 2: Instamart */}
          <TouchableOpacity
            style={styles.catTile}
            activeOpacity={0.85}
            onPress={() => onNavigateToInstamart && onNavigateToInstamart()}
          >
            <CategoryTileGradient gradId="homeInstaGrad" />
            <View style={styles.instamartImgWrap}>
              <Image source={imgImage38} style={styles.catInstamartImg} />
              <View style={styles.minsBadge}>
                <Text style={styles.minsBadgeText}>4 MINS</Text>
              </View>
            </View>
            <Text style={styles.catTileLabel}>Instamart</Text>
          </TouchableOpacity>

          {/* Tile 3: Dineout */}
          <TouchableOpacity
            style={styles.catTile}
            activeOpacity={0.85}
            onPress={() => onNavigateToDining && onNavigateToDining()}
          >
            <CategoryTileGradient gradId="homeDineGrad" />
            <Image source={imgImage37} style={styles.catDineoutImg} />
            <Text style={styles.catTileLabel}>Dineout</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 2] DINING PRICES BIRYANI HERO BANNER
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={{
            position: 'relative',
            opacity: heroBannerAnim,
            transform: [
              {
                scale: heroBannerAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.96, 1],
                }),
              },
            ],
          }}
        >
          <DiningPricesHeroBanner onPress={handleHeroBannerPress} />
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 3] SEARCH BAR & FUNCTIONAL VEG TOGGLE
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={[
            styles.searchRow,
            {
              opacity: searchRowAnim,
              transform: [
                {
                  translateY: searchRowAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Search Input Bar */}
          <TouchableOpacity
            style={styles.searchBar}
            activeOpacity={0.9}
            onPress={() => setIsSearchSheetOpen(true)}
          >
            <Search size={17 * SCALE} color="#4A3208" strokeWidth={2.3} style={styles.searchGlassIcon} />
            <Text style={styles.searchPlaceholderText} numberOfLines={1}>
              Search for 'Pizza' or 'Biryani'
            </Text>
            <View style={styles.searchDividerLine} />
            <Mic size={17 * SCALE} color="#A66905" strokeWidth={2.2} />
          </TouchableOpacity>

          {/* Functional Responsive VEG Toggle Button */}
          <TouchableOpacity
            style={[styles.vegBtn, isVegMode && styles.vegBtnActive]}
            activeOpacity={0.7}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            onPress={handleToggleVeg}
          >
            <Text style={[styles.vegBtnText, isVegMode && styles.vegBtnTextActive]}>VEG</Text>
            <View style={[styles.vegTrack, isVegMode && styles.vegTrackActive]}>
              <View style={[styles.vegThumb, isVegMode && styles.vegThumbActive]} />
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 4] SURPRISE FREEBIE TOP CAROUSEL
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={{
            position: 'relative',
            opacity: heroBannerAnim,
            transform: [
              {
                scale: heroBannerAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.96, 1],
                }),
              },
            ],
          }}
        >
          <SurpriseFreebieSection
            foodItems={foodItems}
            restaurants={sourceRestaurants}
            isVegMode={isVegMode}
            cartItems={cartItems}
            onAddToCart={addToCart}
            onUpdateCartQuantity={updateCartQuantity}
            onSelectRestaurant={onSelectRestaurant}
          />
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 5] QURO PERKS (Asymmetric Obsidian Editorial Cards)
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={[
            styles.dealsRow,
            {
              opacity: dealsRowAnim,
              transform: [
                {
                  translateY: dealsRowAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [14, 0],
                  }),
                },
              ],
            },
          ]}
        >
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 6] FEATURED KITCHENS SECTION HEADER (Replaces duplicate mode bar)
            ════════════════════════════════════════════════════════════════════════ */}
        <View style={styles.featuredHeaderRow}>
          <View style={styles.curatedHeadingRow}>
            <View style={styles.curatedAccentBar} />
            <Text style={styles.whatsOnMindTitle}>FEATURED KITCHENS</Text>
          </View>
          <Text style={styles.featuredSubtitlePill}>Handpicked</Text>
        </View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 7] RESTAURANT HORIZONTAL CARDS (Dynamically mapped from list)
            ════════════════════════════════════════════════════════════════════════ */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.resCardsScroll}
        >
          {horizontalCardList.map((restaurant) => {
            const cardImg = getRestaurantImageSource(restaurant);
            const cardOffline = isRestaurantOffline(restaurant);

            return (
              <TouchableOpacity
                key={restaurant.id}
                style={[styles.resCard, cardOffline && { opacity: 0.72 }]}
                activeOpacity={0.9}
                onPress={() => onSelectRestaurant(restaurant.id)}
              >
                <View style={styles.resCardImgBox}>
                  <Image
                    source={cardImg}
                    style={[styles.resCardImg, cardOffline && { opacity: 0.45 }]}
                  />

                  {/* Crisp QURO Badge */}
                  <View style={styles.quroBadgeContainer}>
                    <Image source={quroBadgeImg} style={styles.quroBadgeImg} resizeMode="contain" />
                  </View>

                  {/* Working Interactive Favourites Button */}
                  <TouchableOpacity
                    style={styles.favBtn}
                    activeOpacity={0.7}
                    onPress={() => handleToggleFav(restaurant.id, restaurant.name)}
                  >
                    <Heart
                      size={14 * SCALE}
                      color={isFav(restaurant.id) ? '#FF334B' : '#FFFFFF'}
                      fill={isFav(restaurant.id) ? '#FF334B' : 'rgba(0,0,0,0.3)'}
                    />
                  </TouchableOpacity>

                  {/* Offline Badge or Offer Overlay */}
                  {cardOffline ? (
                    <View style={styles.resOfferOverlay}>
                      <Text style={[styles.resOfferMainText, { color: '#D4D4D8' }]} numberOfLines={1}>
                        OFFLINE
                      </Text>
                      <Text style={[styles.resOfferSubText, { color: '#9CA3AF' }]} numberOfLines={1}>
                        {restaurant.closedReason || 'Currently closed'}
                      </Text>
                    </View>
                  ) : restaurant.offer ? (
                    <View style={styles.resOfferOverlay}>
                      <Text style={styles.resOfferMainText} numberOfLines={1}>
                        {restaurant.offer.split(' ')[0]}
                      </Text>
                      <Text style={styles.resOfferSubText} numberOfLines={1}>
                        {restaurant.offer.split(' ').slice(1).join(' ')}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.resCardInfo}>
                  <Text style={styles.resNameText} numberOfLines={1}>
                    {restaurant.name}
                  </Text>
                  <View style={styles.resMetaRow}>
                    <Image source={imgImage17} style={styles.resStarImg} />
                    <Text style={styles.resMetaText}>
                      {Number(restaurant.rating) > 0 ? Number(restaurant.rating).toFixed(1) : 'NEW'} • {restaurant.deliveryTime || 25} mins
                    </Text>
                  </View>
                  <Text style={styles.resCuisineText} numberOfLines={1}>
                    {restaurant.cuisine}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 8 - NATIVELY STICKY] "CURATED CRAVINGS" EDITORIAL CATEGORY BAR
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={[
            styles.whatsOnMindStickyContainer,
            {
              opacity: categoriesAnim,
              transform: [
                {
                  translateY: categoriesAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [16, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.whatsOnMindHeader}>
            <View style={styles.curatedHeadingRow}>
              <View style={styles.curatedAccentBar} />
              <Text style={styles.whatsOnMindTitle}>CURATED CRAVINGS</Text>
            </View>
            {activeExploreCat !== 'Specials' && (
              <TouchableOpacity
                onPress={() => setActiveExploreCat('Specials')}
                style={styles.clearFilterBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.clearFilterText}>Show All</Text>
              </TouchableOpacity>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.expCategoriesScroll}
          >
            {WHATS_ON_MIND_CATEGORIES.map((cat) => {
              const active = activeExploreCat === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.expCatCard, active && styles.expCatCardActive]}
                  activeOpacity={0.8}
                  onPress={() => {
                    if (active && cat.id !== 'Specials') {
                      setActiveExploreCat('Specials');
                    } else {
                      setActiveExploreCat(cat.id);
                    }
                    if (Platform.OS === 'android') {
                      ToastAndroid.show(active ? 'Showing all restaurants' : `Filtering by ${cat.label}`, ToastAndroid.SHORT);
                    }
                  }}
                >
                  <View style={[styles.expCatImgWrapper, active && styles.expCatImgWrapperActive]}>
                    <Image source={cat.img} style={styles.expCatImg} />
                  </View>
                  <Text style={[styles.expCatLabel, active && styles.expCatLabelActive]} numberOfLines={1}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* Bistro-Style MYQURO TOP 10 Scrolling Carousel */}
        <Top10CarouselSection
          foodItems={foodItems}
          restaurants={sourceRestaurants}
          isVegMode={isVegMode}
          cartItems={cartItems}
          onAddToCart={addToCart}
          onUpdateCartQuantity={updateCartQuantity}
          onSelectRestaurant={onSelectRestaurant}
        />

        {/* Bistro-Style NEWLY LAUNCHED Cloche Dish Reveal Carousel */}
        <View
          onLayout={(e) => {
            const y = e.nativeEvent.layout.y;
            newlyLaunchedTopYRef.current = y;
            if (!isNewlyLaunchedVisible && y + 120 * SCALE <= Dimensions.get('window').height) {
              setIsNewlyLaunchedVisible(true);
            }
          }}
        >
          <NewlyLaunchedCarouselSection
            foodItems={foodItems}
            restaurants={sourceRestaurants}
            isVegMode={isVegMode}
            cartItems={cartItems}
            isSectionInView={isNewlyLaunchedVisible}
            onAddToCart={addToCart}
            onUpdateCartQuantity={updateCartQuantity}
            onSelectRestaurant={onSelectRestaurant}
          />
        </View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 9] SECTION HEADER: "Top {count} restaurants to explore"
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={[
            styles.exploreSectionHeader,
            {
              opacity: restaurantsAnim,
              transform: [
                {
                  translateY: restaurantsAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [18, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={styles.exploreTitleMain}>
            <Text style={styles.exploreTitleTop}>Top </Text>
            <Text style={styles.exploreTitleGold}>
              {onlineRestaurants.length}{' '}
            </Text>
            <Text style={styles.exploreTitleMain}>restaurants to explore</Text>
          </Text>
          <Text style={styles.exploreSubtitle}>
            {activeExploreCat !== 'Specials'
              ? `Featured ${activeExploreCat} Restaurants`
              : 'Featured Restaurants'}
          </Text>
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 10] VERTICAL RESTAURANT CARDS (100% Dynamically Mapped)
            ════════════════════════════════════════════════════════════════════════ */}
        <Animated.View
          style={[
            styles.verticalCardsContainer,
            {
              opacity: restaurantsAnim,
              transform: [
                {
                  translateY: restaurantsAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [20, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {onlineRestaurants.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                {offlineRestaurants.length > 0
                  ? 'All nearby restaurants are currently offline. Check back soon or browse below.'
                  : hasValidLocation && (!restaurantsList || restaurantsList.length === 0)
                    ? `No restaurants deliver to ${cleanLocationLabel(currentLocation?.label) || 'this location'} (within ${MAX_DELIVERY_RADIUS_KM} km) right now.`
                    : 'No open restaurants found matching active filters.'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                {hasValidLocation && (!restaurantsList || restaurantsList.length === 0) && (
                  <TouchableOpacity
                    style={styles.resetFiltersBtn}
                    onPress={() => setShowLocationSheet(true)}
                  >
                    <Text style={styles.resetFiltersText}>Change Location</Text>
                  </TouchableOpacity>
                )}
                {(isVegMode || activeExploreCat !== 'Specials' || activeDealOffer !== null) && (
                  <TouchableOpacity
                    style={styles.resetFiltersBtn}
                    onPress={() => {
                      if (isVegMode) toggleVegMode();
                      setActiveExploreCat('Specials');
                      setActiveDealOffer(null);
                    }}
                  >
                    <Text style={styles.resetFiltersText}>Reset All Filters</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ) : (
            onlineRestaurants.map((restaurant) => renderVerticalRestaurantCard(restaurant, false))
          )}
        </Animated.View>

        {/* ════════════════════════════════════════════════════════════════════════
            [CHILD 11] RESTAURANTS CURRENTLY OFFLINE (Below Top Restaurants to Explore)
            ════════════════════════════════════════════════════════════════════════ */}
        {offlineRestaurants.length > 0 && (
          <Animated.View
            style={[
              styles.offlineSectionWrapper,
              {
                opacity: restaurantsAnim,
              },
            ]}
          >
            <View style={styles.offlineSectionHeader}>
              <View style={styles.offlineHeaderTitleRow}>
                <Text style={styles.offlineTitleMain}>Restaurants currently offline</Text>
                <View style={styles.offlineCountBadge}>
                  <Text style={styles.offlineCountText}>{offlineRestaurants.length}</Text>
                </View>
              </View>
              <Text style={styles.offlineSubtitle}>
                Temporarily closed or paused from accepting online orders
              </Text>
            </View>

            <View style={styles.verticalCardsContainer}>
              {offlineRestaurants.map((restaurant) => renderVerticalRestaurantCard(restaurant, true))}
            </View>
          </Animated.View>
        )}
      </Animated.ScrollView>



      {/* ── ANCHORED MINI RESTAURANT DROPDOWN MODAL ── */}
      <Modal
        visible={!!restaurantMenuAnchor}
        transparent
        animationType="none"
        onRequestClose={() => setRestaurantMenuAnchor(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdropTransparent}
          activeOpacity={1}
          onPress={() => setRestaurantMenuAnchor(null)}
        >
          {restaurantMenuAnchor && (
            <View
              style={[
                styles.miniDropdownFloatingCard,
                {
                  top: restaurantMenuAnchor.top,
                  right: restaurantMenuAnchor.right,
                },
              ]}
            >
              {/* Option 1: Favorite */}
              <TouchableOpacity
                style={styles.miniDropdownItem}
                activeOpacity={0.7}
                onPress={() => {
                  const r = restaurantMenuAnchor.restaurant;
                  setRestaurantMenuAnchor(null);
                  handleToggleFav(r.id, r.name);
                }}
              >
                <Heart
                  size={13 * SCALE}
                  color={isFav(restaurantMenuAnchor.restaurant.id) ? '#FF334B' : '#DEA430'}
                  fill={isFav(restaurantMenuAnchor.restaurant.id) ? '#FF334B' : 'transparent'}
                  style={{ marginRight: 8 * SCALE }}
                />
                <Text style={styles.miniDropdownText} numberOfLines={1}>
                  {isFav(restaurantMenuAnchor.restaurant.id) ? 'Favorited' : 'Favorite'}
                </Text>
              </TouchableOpacity>

              {/* Option 2: View Menu */}
              <TouchableOpacity
                style={styles.miniDropdownItem}
                activeOpacity={0.7}
                onPress={() => {
                  const r = restaurantMenuAnchor.restaurant;
                  setRestaurantMenuAnchor(null);
                  onSelectRestaurant(r.id);
                }}
              >
                <Utensils size={13 * SCALE} color="#DEA430" style={{ marginRight: 8 * SCALE }} />
                <Text style={styles.miniDropdownText} numberOfLines={1}>
                  View Menu
                </Text>
              </TouchableOpacity>

              {/* Option 3: Share */}
              <TouchableOpacity
                style={[styles.miniDropdownItem, { borderBottomWidth: 0 }]}
                activeOpacity={0.7}
                onPress={async () => {
                  const r = restaurantMenuAnchor.restaurant;
                  setRestaurantMenuAnchor(null);
                  try {
                    await Share.share({
                      message: `Check out ${r.name} (${r.cuisine}) on MyQuro!`,
                    });
                  } catch (e) { }
                }}
              >
                <Share2 size={13 * SCALE} color="#DEA430" style={{ marginRight: 8 * SCALE }} />
                <Text style={styles.miniDropdownText} numberOfLines={1}>
                  Share
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </TouchableOpacity>
      </Modal>

      {/* ── LOCATION SELECTOR MODAL ── */}
      <LocationSelectorSheet
        visible={showLocationSheet}
        onClose={() => setShowLocationSheet(false)}
        onLocationSelected={setCurrentLocation}
      />

      {/* ── SEARCH OVERLAY SHEET ── */}
      <TopSearchSheetOverlay
        visible={isSearchSheetOpen}
        onClose={() => setIsSearchSheetOpen(false)}
        onSelectRestaurant={(id, targetDishName) => {
          onSelectRestaurant(id, targetDishName);
          setIsSearchSheetOpen(false);
        }}
        onNavigateToSearchScreen={(q) => {
          onNavigateToSearch && onNavigateToSearch(q);
          setIsSearchSheetOpen(false);
        }}
      />
    </View>
  );
};

// ─── Pixel-Perfect Responsive Styles ──────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollContent: {
    paddingBottom: 110,
    backgroundColor: 'transparent',
    width: '100%',
    maxWidth: isTablet ? 720 : undefined,
    alignSelf: 'center',
  },

  // ── 1. HEADER ──────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: 'transparent',
  },
  headerLeftCol: {
    flex: 1,
    paddingRight: 10,
  },
  homeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
    maxWidth: '100%',
  },
  homeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 18 * SCALE,
    color: '#FFFFFF',
    marginRight: 6,
    letterSpacing: -0.2,
    flexShrink: 1,
    textShadowColor: 'rgba(42, 26, 0, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  goldChevronImg: {
    width: 9 * SCALE,
    height: 13 * SCALE,
    resizeMode: 'contain',
    tintColor: '#FFF8DE',
    flexShrink: 0,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationPinImg: {
    width: 11 * SCALE,
    height: 13 * SCALE,
    resizeMode: 'contain',
    tintColor: '#FFE598',
    marginRight: 5,
  },
  addressText: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 12 * SCALE,
    color: '#FFF4D2',
    flex: 1,
  },
  headerRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  freeDeliveryPill: {
    backgroundColor: 'rgba(54, 34, 3, 0.38)',
    borderWidth: 1,
    borderColor: 'rgba(255, 228, 150, 0.45)',
    borderRadius: 22,
    paddingHorizontal: 10 * SCALE,
    paddingVertical: 5 * SCALE,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 54 * SCALE,
  },
  freeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 9.5 * SCALE,
    color: '#FFF8DF',
    lineHeight: 11 * SCALE,
  },
  deliveryText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 7 * SCALE,
    color: '#FFE08A',
    letterSpacing: 0.3,
    lineHeight: 9 * SCALE,
    marginBottom: 2,
  },
  scooterImg: {
    width: 22 * SCALE,
    height: 14 * SCALE,
    resizeMode: 'contain',
    tintColor: '#FFE496',
  },
  profileMenuPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(54, 34, 3, 0.38)',
    borderWidth: 1,
    borderColor: 'rgba(255, 228, 150, 0.45)',
    borderRadius: 20,
    paddingHorizontal: 10 * SCALE,
    paddingVertical: 9 * SCALE,
    gap: 8 * SCALE,
  },
  profilePinImg: {
    width: 18 * SCALE,
    height: 18 * SCALE,
    resizeMode: 'contain',
  },
  hamburgerImg: {
    width: 14 * SCALE,
    height: 10 * SCALE,
    resizeMode: 'contain',
    tintColor: '#FFF8DF',
  },

  // ── 2. CATEGORY TILES ──────────────────────────────────────────
  categoryRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
    backgroundColor: 'transparent',
  },
  catTile: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderTopLeftRadius: 22 * SCALE,
    borderTopRightRadius: 22 * SCALE,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    paddingVertical: 9 * SCALE,
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: 86 * SCALE,
  },
  catTileActive: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  catBurgerImg: {
    width: 48 * SCALE,
    height: 44 * SCALE,
    resizeMode: 'contain',
    marginBottom: 5,
  },
  instamartImgWrap: {
    position: 'relative',
    alignItems: 'center',
    marginBottom: 5,
  },
  catInstamartImg: {
    width: 44 * SCALE,
    height: 44 * SCALE,
    resizeMode: 'contain',
  },
  minsBadge: {
    position: 'absolute',
    bottom: -2,
    left: -4,
    backgroundColor: '#FFE082',
    borderWidth: 1,
    borderColor: '#B57B0A',
    borderRadius: 4,
    paddingHorizontal: 3.5,
    paddingVertical: 1,
  },
  minsBadgeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 7.5 * SCALE,
    color: '#3A2300',
  },
  catDineoutImg: {
    width: 46 * SCALE,
    height: 44 * SCALE,
    resizeMode: 'contain',
    marginBottom: 5,
  },
  catWineImg: {
    width: 42 * SCALE,
    height: 44 * SCALE,
    resizeMode: 'contain',
    marginBottom: 5,
  },
  catTileLabel: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 11.5 * SCALE,
    color: '#F7E5B4',
    textAlign: 'center',
  },
  catTileLabelActive: {
    fontFamily: 'Urbanist-Bold',
    color: '#FFFFFF',
  },

  // ── 3. SEARCH & VEG ────────────────────────────────────────────
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 8,
    marginTop: -8 * SCALE,
    gap: 8,
    backgroundColor: 'transparent',
    zIndex: 4,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF5D6',
    borderWidth: 1,
    borderColor: 'rgba(255, 250, 232, 0.90)',
    borderRadius: 16 * SCALE,
    height: 46 * SCALE,
    paddingHorizontal: 14,
    shadowColor: '#3A2200',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  searchGlassIcon: {
    marginRight: 10,
  },
  searchPlaceholderText: {
    flex: 1,
    fontFamily: 'Urbanist-Medium',
    fontSize: 13.5 * SCALE,
    color: '#5C400A',
  },
  searchDividerLine: {
    width: 1,
    height: 20 * SCALE,
    backgroundColor: 'rgba(92, 64, 10, 0.20)',
    marginHorizontal: 10,
  },
  vegBtn: {
    backgroundColor: '#FFF5D6',
    borderWidth: 1,
    borderColor: 'rgba(255, 250, 232, 0.90)',
    borderRadius: 16 * SCALE,
    paddingHorizontal: 8 * SCALE,
    alignItems: 'center',
    justifyContent: 'center',
    height: 46 * SCALE,
    minWidth: 54 * SCALE,
    shadowColor: '#3A2200',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  vegBtnActive: {
    borderColor: '#16A34A',
    backgroundColor: '#ECFDF3',
  },
  vegBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10 * SCALE,
    color: '#4A3208',
    marginBottom: 3,
    letterSpacing: 0.3,
  },
  vegBtnTextActive: {
    color: '#15803D',
  },
  vegTrack: {
    width: 26 * SCALE,
    height: 14 * SCALE,
    borderRadius: 7 * SCALE,
    backgroundColor: '#E8D8AB',
    borderWidth: 1,
    borderColor: '#C9B172',
    padding: 1.5,
    justifyContent: 'center',
  },
  vegTrackActive: {
    backgroundColor: '#16A34A',
    borderColor: '#15803D',
  },
  vegThumb: {
    width: 9 * SCALE,
    height: 9 * SCALE,
    borderRadius: 4.5 * SCALE,
    backgroundColor: '#6D5016',
  },
  vegThumbActive: {
    alignSelf: 'flex-end',
    backgroundColor: '#FFFFFF',
  },
  vegModeBanner: {
    marginHorizontal: 14 * SCALE,
    marginTop: 8 * SCALE,
    marginBottom: 4 * SCALE,
    backgroundColor: '#051A0E',
    borderWidth: 1,
    borderColor: '#00A352',
    borderRadius: 12 * SCALE,
    paddingHorizontal: 12 * SCALE,
    paddingVertical: 8 * SCALE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  vegModeBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8 * SCALE,
  },
  vegModeDot: {
    width: 8 * SCALE,
    height: 8 * SCALE,
    borderRadius: 4 * SCALE,
    backgroundColor: '#00D06C',
    marginRight: 8 * SCALE,
  },
  vegModeBannerTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#00D06C',
  },
  vegModeBannerSubtitle: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 10 * SCALE,
    color: '#9CA3AF',
    marginTop: 1,
  },
  vegModeBannerDismiss: {
    backgroundColor: '#0A2E19',
    borderWidth: 1,
    borderColor: '#00A352',
    borderRadius: 8 * SCALE,
    paddingHorizontal: 10 * SCALE,
    paddingVertical: 4 * SCALE,
  },
  vegModeBannerDismissText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10 * SCALE,
    color: '#00D06C',
  },

  // ── 4. 70% OFF HERO BANNER ─────────────────────────────────────
  heroAmbientGlow: {
    position: 'absolute',
    top: -15 * SCALE,
    left: 4 * SCALE,
    right: 4 * SCALE,
    bottom: -15 * SCALE,
    zIndex: 0,
  },
  heroBanner: {
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 12,
    backgroundColor: '#060605',
    borderWidth: 1,
    borderColor: '#161615',
    borderTopLeftRadius: 18 * SCALE,
    borderTopRightRadius: 36 * SCALE,
    borderBottomLeftRadius: 14 * SCALE,
    borderBottomRightRadius: 28 * SCALE,
    height: BANNER_HEIGHT,
    position: 'relative',
    overflow: 'visible',
    zIndex: 1,
  },
  heroBgWrapper: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 18 * SCALE,
    borderTopRightRadius: 36 * SCALE,
    borderBottomLeftRadius: 14 * SCALE,
    borderBottomRightRadius: 28 * SCALE,
    overflow: 'hidden',
  },
  heroCenterBg: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  absolutePizzaLeft: {
    position: 'absolute',
    left: -BANNER_WIDTH * 0.02,
    top: BANNER_HEIGHT * 0.2,
    width: BANNER_HEIGHT * 0.52,
    height: BANNER_HEIGHT * 0.52,
    resizeMode: 'contain',
  },
  absoluteBurgerRight: {
    position: 'absolute',
    right: -BANNER_WIDTH * 0.04,
    top: BANNER_HEIGHT * 0.05,
    width: BANNER_HEIGHT * 0.58,
    height: BANNER_HEIGHT * 0.58,
    resizeMode: 'contain',
  },

  // ── 6. QURO PERKS (ASYMMETRIC EDITORIAL ROW) ───────────────────
  dealsRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    marginBottom: 14,
    gap: 10,
  },
  perkHeroCard: {
    flex: 1.25,
    backgroundColor: '#0E0B06',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.22)',
    borderRadius: 20 * SCALE,
    paddingTop: 12 * SCALE,
    paddingHorizontal: 12 * SCALE,
    height: 132 * SCALE,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-start',
  },
  perkBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: 'rgba(184, 130, 18, 0.20)',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.34)',
    borderRadius: 99,
    paddingHorizontal: 7 * SCALE,
    paddingVertical: 2.5 * SCALE,
    marginBottom: 6 * SCALE,
  },
  perkBadgeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 8.5 * SCALE,
    color: '#FFE082',
    letterSpacing: 0.7,
  },
  perkHeroTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16 * SCALE,
    color: '#FFFBEB',
    lineHeight: 18 * SCALE,
  },
  perkHeroGold: {
    fontFamily: 'Urbanist-ExtraBold',
    fontSize: 16 * SCALE,
    color: '#F5C451',
    lineHeight: 19 * SCALE,
    marginBottom: 3 * SCALE,
  },
  perkHeroSub: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 10 * SCALE,
    color: '#9C9484',
    maxWidth: '75%',
  },
  perkRightCol: {
    flex: 1,
    height: 132 * SCALE,
    gap: 8 * SCALE,
  },
  perkMiniCard: {
    flex: 1,
    backgroundColor: '#0D0B07',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.16)',
    borderRadius: 16 * SCALE,
    paddingHorizontal: 11 * SCALE,
    paddingVertical: 8 * SCALE,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  perkMiniKicker: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 8 * SCALE,
    color: '#8E8573',
    letterSpacing: 0.8,
    marginBottom: 1,
  },
  dealCardActive: {
    borderColor: '#FFE082',
    backgroundColor: '#171209',
  },
  dealTextWrap: {
    zIndex: 2,
    maxWidth: '68%',
  },
  dealTitle1: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#F7F2E7',
    lineHeight: 16 * SCALE,
  },
  dealTitleGold: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#F5C451',
    lineHeight: 16 * SCALE,
  },
  dealRingImg: {
    position: 'absolute',
    right: -34 * SCALE,
    bottom: -14 * SCALE,
    width: 118 * SCALE,
    height: 82 * SCALE,
    resizeMode: 'contain',
  },
  dealTreatImg: {
    position: 'absolute',
    right: -8 * SCALE,
    bottom: -8 * SCALE,
    width: 62 * SCALE,
    height: 62 * SCALE,
    resizeMode: 'contain',
  },
  dealPizzaImg: {
    position: 'absolute',
    right: -10 * SCALE,
    bottom: -10 * SCALE,
    width: 66 * SCALE,
    height: 66 * SCALE,
    resizeMode: 'contain',
  },

  // ── 7. FEATURED KITCHENS HEADER ────────────────────────────────
  featuredHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
  },
  featuredSubtitlePill: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10.5 * SCALE,
    color: '#FFE082',
    backgroundColor: 'rgba(184, 130, 18, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.30)',
    borderRadius: 99,
    paddingHorizontal: 9 * SCALE,
    paddingVertical: 3 * SCALE,
    overflow: 'hidden',
  },

  // ── 8. RESTAURANT HORIZONTAL CARDS ─────────────────────────────
  resCardsScroll: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
  },
  resCard: {
    width: 176 * SCALE,
    backgroundColor: '#0D0B07',
    borderRadius: 20 * SCALE,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.16)',
  },
  resCardImgBox: {
    width: '100%',
    height: 136 * SCALE,
    position: 'relative',
    backgroundColor: '#16130D',
  },
  resCardImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  quroBadgeContainer: {
    position: 'absolute',
    top: 8 * SCALE,
    left: 8 * SCALE,
    backgroundColor: 'rgba(10, 8, 4, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.45)',
    borderRadius: 8 * SCALE,
    paddingHorizontal: 6 * SCALE,
    paddingVertical: 3 * SCALE,
    zIndex: 10,
  },
  quroBadgeImg: {
    width: 44 * SCALE,
    height: 15 * SCALE,
  },
  favBtn: {
    position: 'absolute',
    top: 8 * SCALE,
    right: 8 * SCALE,
    width: 28 * SCALE,
    height: 28 * SCALE,
    borderRadius: 14 * SCALE,
    backgroundColor: 'rgba(10, 8, 4, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  resOfferOverlay: {
    position: 'absolute',
    bottom: 8 * SCALE,
    left: 8 * SCALE,
    paddingHorizontal: 9 * SCALE,
    paddingVertical: 4 * SCALE,
    borderRadius: 10 * SCALE,
    backgroundColor: 'rgba(12, 9, 4, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.35)',
  },
  resOfferMainText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11.5 * SCALE,
    color: '#FFE082',
    lineHeight: 14 * SCALE,
  },
  resOfferSubText: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 9.5 * SCALE,
    color: '#D6CEBE',
  },
  resCardInfo: {
    padding: 10 * SCALE,
  },
  resNameText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#FFFBEB',
    marginBottom: 3,
  },
  resMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  resStarImg: {
    width: 12 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },
  resMetaText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 11 * SCALE,
    color: '#D4AF37',
  },
  resCuisineText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11 * SCALE,
    color: '#8D8576',
  },

  // ── 9. "CURATED CRAVINGS" SECTION (NATIVELY STICKY) ────────────
  whatsOnMindStickyContainer: {
    backgroundColor: '#050402',
    paddingTop: 10 * SCALE,
    paddingBottom: 6 * SCALE,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 224, 130, 0.14)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 99,
  },
  whatsOnMindHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  curatedHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  curatedAccentBar: {
    width: 3 * SCALE,
    height: 14 * SCALE,
    borderRadius: 2,
    backgroundColor: '#F5C451',
  },
  whatsOnMindTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13.5 * SCALE,
    color: '#F7E7C0',
    letterSpacing: 1.4,
  },
  clearFilterBtn: {
    backgroundColor: 'rgba(184, 130, 18, 0.18)',
    borderWidth: 1,
    borderColor: '#FFE082',
    paddingHorizontal: 10 * SCALE,
    paddingVertical: 3 * SCALE,
    borderRadius: 12 * SCALE,
  },
  clearFilterText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11 * SCALE,
    color: '#FFE082',
  },
  expCategoriesScroll: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 6,
    gap: 8 * SCALE,
  },
  expCatCard: {
    flexDirection: 'row',
    backgroundColor: '#0D0B07',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.15)',
    borderRadius: 16 * SCALE,
    paddingVertical: 6 * SCALE,
    paddingLeft: 6 * SCALE,
    paddingRight: 12 * SCALE,
    alignItems: 'center',
    gap: 8 * SCALE,
  },
  expCatCardActive: {
    backgroundColor: 'rgba(184, 130, 18, 0.22)',
    borderColor: '#FFE082',
    shadowColor: '#D4AF37',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  expCatImgWrapper: {
    width: 34 * SCALE,
    height: 34 * SCALE,
    borderRadius: 11 * SCALE,
    backgroundColor: '#16130C',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  expCatImgWrapperActive: {
    backgroundColor: '#261D09',
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  expCatImg: {
    width: 30 * SCALE,
    height: 30 * SCALE,
    borderRadius: 9 * SCALE,
    resizeMode: 'contain',
  },
  expCatLabel: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 12 * SCALE,
    color: '#CFC6B4',
  },
  expCatLabelActive: {
    color: '#FFF5D6',
    fontFamily: 'Urbanist-Bold',
  },

  // ── 10. EXPLORE SECTION HEADER ─────────────────────────────────
  exploreSectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: '#000000',
  },
  exploreTitleMain: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 20 * SCALE,
    color: '#C9C9C9',
    letterSpacing: -0.3,
  },
  exploreTitleTop: {
    color: '#CDCDCD',
  },
  exploreTitleGold: {
    color: '#CBA143',
    fontFamily: 'Urbanist-ExtraBold',
  },
  exploreSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12.5 * SCALE,
    color: '#737373',
    marginTop: 2,
  },

  // ── 11. VERTICAL RESTAURANT CARDS ──────────────────────────────
  verticalCardsContainer: {
    paddingHorizontal: 14,
    gap: 14,
    backgroundColor: '#000000',
    marginTop: 4,
  },
  vResCard: {
    flexDirection: 'row',
    backgroundColor: '#050605',
    borderWidth: 1,
    borderColor: '#121212',
    borderRadius: 18 * SCALE,
    padding: 10 * SCALE,
    gap: 12 * SCALE,
    alignItems: 'center',
  },
  vResImgBox: {
    width: 128 * SCALE,
    height: 140 * SCALE,
    borderRadius: 16 * SCALE,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#111111',
  },
  vResImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  vResHeartBtn: {
    position: 'absolute',
    top: 6 * SCALE,
    right: 6 * SCALE,
    width: 26 * SCALE,
    height: 26 * SCALE,
    borderRadius: 13 * SCALE,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  vResOfferBox: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6 * SCALE,
    paddingVertical: 4 * SCALE,
  },
  vResOffer70: {
    fontFamily: 'Urbanist-Black',
    fontSize: 15 * SCALE,
    color: '#DDDCD8',
    lineHeight: 18 * SCALE,
  },
  vResOfferUpto: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 9.5 * SCALE,
    color: '#9B7D3D',
    letterSpacing: 0.2,
  },
  vResInfoBox: {
    flex: 1,
    justifyContent: 'center',
  },
  vResHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 18 * SCALE,
    marginBottom: 2,
  },
  vResGourmetTag: {
    fontFamily: 'Georgia',
    fontStyle: 'italic',
    fontSize: 13 * SCALE,
    color: '#ADADAC',
  },
  vResTitleText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15 * SCALE,
    color: '#CACACA',
    marginBottom: 3,
    flex: 1,
    flexShrink: 1,
    marginRight: 6 * SCALE,
  },
  vResRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  vResGreenStar: {
    width: 13 * SCALE,
    height: 13 * SCALE,
    resizeMode: 'contain',
  },
  vResRatingText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12 * SCALE,
    color: '#888888',
  },
  vResCuisineText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5 * SCALE,
    color: '#737373',
    marginBottom: 2,
  },
  vResLocationText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5 * SCALE,
    color: '#6F6F6F',
    marginBottom: 8 * SCALE,
  },
  vResDeliveryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#030303',
    borderWidth: 1,
    borderColor: '#392D19',
    borderRadius: 9 * SCALE,
    paddingHorizontal: 8 * SCALE,
    paddingVertical: 5 * SCALE,
    justifyContent: 'space-between',
    flexShrink: 1,
  },
  vResDeliveryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
    flexShrink: 1,
  },
  vResTruckIcon: {
    width: 14 * SCALE,
    height: 12 * SCALE,
    resizeMode: 'contain',
  },
  vResFreeDeliveryText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 9.5 * SCALE,
    color: '#AB883D',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  vResPillDivider: {
    width: 1,
    height: 12 * SCALE,
    backgroundColor: '#392D19',
    marginHorizontal: 4 * SCALE,
  },
  vResOneBenefitsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  vResQuroBadgeImg: {
    width: 36 * SCALE,
    height: 12 * SCALE,
    marginRight: 2 * SCALE,
  },
  vResBenefitsText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 7.5 * SCALE,
    color: '#937C3E',
    letterSpacing: 0.3,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 14 * SCALE,
    color: '#777777',
    marginBottom: 12,
  },
  resetFiltersBtn: {
    backgroundColor: '#14110B',
    borderWidth: 1,
    borderColor: '#CBA143',
    borderRadius: 16 * SCALE,
    paddingHorizontal: 16 * SCALE,
    paddingVertical: 8 * SCALE,
  },
  resetFiltersText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13 * SCALE,
    color: '#CBA143',
  },



  modalBackdropTransparent: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
    zIndex: 99999,
  },
  miniDropdownFloatingCard: {
    position: 'absolute',
    width: 140 * SCALE,
    backgroundColor: '#16171B',
    borderRadius: 12 * SCALE,
    borderWidth: 1.2,
    borderColor: 'rgba(222, 164, 48, 0.4)',
    paddingVertical: 3 * SCALE,
    zIndex: 999999,
    elevation: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.75,
    shadowRadius: 12,
  },
  miniDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11 * SCALE,
    paddingVertical: 10 * SCALE,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  miniDropdownText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 12.5 * SCALE,
    color: '#E4E4E7',
    flex: 1,
  },
  offlineSectionWrapper: {
    marginTop: 18,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#141414',
    backgroundColor: '#000000',
  },
  offlineSectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  offlineHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlineTitleMain: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 18 * SCALE,
    color: '#9CA3AF',
    letterSpacing: -0.2,
  },
  offlineCountBadge: {
    backgroundColor: '#161618',
    borderWidth: 1,
    borderColor: '#2A2A2D',
    borderRadius: 10 * SCALE,
    paddingHorizontal: 8 * SCALE,
    paddingVertical: 2 * SCALE,
  },
  offlineCountText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11 * SCALE,
    color: '#9CA3AF',
  },
  offlineSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12 * SCALE,
    color: '#6B7280',
    marginTop: 3,
  },
  vResCardOffline: {
    borderColor: '#18181B',
    backgroundColor: '#070708',
  },
  vResImgOfflineOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8 * SCALE,
  },
  vResOfflineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
    backgroundColor: 'rgba(15, 15, 18, 0.92)',
    borderWidth: 1,
    borderColor: '#3F3F46',
    borderRadius: 8 * SCALE,
    paddingHorizontal: 8 * SCALE,
    paddingVertical: 4 * SCALE,
  },
  vResOfflineBadgeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10 * SCALE,
    color: '#D4D4D8',
    letterSpacing: 0.6,
  },
  vResOfflineStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5 * SCALE,
    backgroundColor: '#101012',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 9 * SCALE,
    paddingHorizontal: 9 * SCALE,
    paddingVertical: 6 * SCALE,
  },
  vResOfflineStatusText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 10.5 * SCALE,
    color: '#9CA3AF',
    flexShrink: 1,
  },
});
