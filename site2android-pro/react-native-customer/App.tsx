/**
 * Main Application Entrance for React Native.
 * Connects OAuth/viewModel states, handles onboarding stage,
 * and builds a custom bottom navigation menu designed from Material 3 values.
 *
 * Original Java/Kotlin Path:
 * - /app/src/main/java/com/example/MainActivity.kt
 */

import React, { useState, useEffect, useRef } from 'react';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets, initialWindowMetrics } from 'react-native-safe-area-context';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  StatusBar,
  Dimensions,
  Image,
  ActivityIndicator,
  Platform,
  BackHandler,
  Animated,
  Easing,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  useFonts,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  Urbanist_800ExtraBold,
  Urbanist_900Black,
} from '@expo-google-fonts/urbanist';
import { ViewModelProvider, useViewModel } from './src/state/MainViewModel';
import { THEME, COLORS } from './src/theme/Theme';
import { moderateScale, scale, isTablet, isSmallDevice, SCREEN_WIDTH } from './src/utils/responsive';
import { BACKEND_URL } from './src/config';
import { initBackendKeepAlive } from './src/utils/backendKeepAlive';
import {
  ensureCustomerNotificationChannels,
  subscribeCustomerNotifications,
} from './src/services/pushNotifications';
import { isValidCoordPair } from './src/utils/serviceability';

// Screen Imports
import { SplashScreen } from './src/screens/SplashScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ExploreScreen } from './src/screens/ExploreScreen';
import { FavouritesScreen } from './src/screens/FavouritesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { RestaurantDetailScreen } from './src/screens/RestaurantDetailScreen';
import { CartScreen } from './src/screens/CartScreen';
import { CheckoutScreen, SimCartItem } from './src/screens/CheckoutScreen';
import { DiningOutScreen } from './src/screens/DiningOutScreen';
import { TrackingScreen } from './src/screens/TrackingScreen';
import { ReorderScreen } from './src/screens/ReorderScreen';
import { DelightfulDealsScreen } from './src/screens/DelightfulDealsScreen';
import { FreeTreatScreen } from './src/screens/FreeTreatScreen';
import { Min200OffScreen } from './src/screens/Min200OffScreen';
import { InstamartScreen } from './src/screens/InstamartScreen';
import { DiningCategoryScreen, DiningMoodKey } from './src/screens/DiningCategoryScreen';

import {
  ShoppingBag,
  ChevronRight,
  X,
} from 'lucide-react-native';

type ScreenId = 'home' | 'explore' | 'favourites' | 'profile' | 'login' | 'search' | 'restaurant-detail' | 'cart' | 'checkout' | 'dining' | 'tracking' | 'reorder' | 'delightful-deals' | 'free-treat' | 'min-200' | 'instamart' | 'dining-category';

// Direct Figma Bottom Nav Assets
const navFoodImg     = require('./src/assets/home/figma/imgImage7.png');
const navBoltImg     = require('./src/assets/home/figma/imgImage6.png');
const navStoreImg    = require('./src/assets/home/figma/imgImage5.png');
const navEatRightImg = require('./src/assets/home/figma/imgImage2.png');
const navReorderImg  = require('./src/assets/home/figma/imgImage1.png');

const MainAppContent: React.FC = () => {
  const insets = useSafeAreaInsets();
  const {
    isDarkMode,
    authState,
    cartItems,
    allRestaurants,
    restaurantsList,
    currentLocation,
    isLoading,
    syncCartItems,
    refreshUserOrders,
  } = useViewModel();
  const theme = isDarkMode ? THEME.dark : THEME.light;

  // Unserviceable check to hide bottom navigation & cart bar
  const hasValidLocation = isValidCoordPair(currentLocation?.latitude, currentLocation?.longitude);
  const isLocationUnserviceable =
    !isLoading &&
    hasValidLocation &&
    (!restaurantsList || restaurantsList.length === 0) &&
    Boolean(allRestaurants && allRestaurants.length > 0);

  const [isAppReady, setIsAppReady] = useState(false);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(true);
  const [showSplash, setShowSplash] = useState(true);

  interface NavigationFrame {
    screen: ScreenId;
    selectedRestaurantId?: string | null;
    activeOrderId?: string | null;
    autoOpenCheckout?: boolean;
    checkoutCart?: SimCartItem[];
    checkoutRestaurantId?: string | null;
    activeMoodKey?: DiningMoodKey;
    searchQuery?: string;
    targetDishName?: string | null;
    initialDiet?: 'all' | 'veg' | 'nonveg' | 'eatright' | null;
  }

  const [navStack, setNavStack] = useState<NavigationFrame[]>([
    { screen: 'home' }
  ]);

  const currentNav = navStack[navStack.length - 1] || { screen: 'home' };
  const activeScreen = currentNav.screen;
  const selectedRestaurantId = currentNav.selectedRestaurantId || null;
  const activeOrderId = currentNav.activeOrderId || null;
  const autoOpenCheckout = !!currentNav.autoOpenCheckout;
  const checkoutCart = currentNav.checkoutCart || [];
  const checkoutRestaurantId = currentNav.checkoutRestaurantId || null;
  const activeMoodKey = currentNav.activeMoodKey || 'ROOFTOP';
  const searchQuery = currentNav.searchQuery || '';
  const targetDishName = currentNav.targetDishName || null;
  const initialDiet = currentNav.initialDiet || null;

  const pushScreen = (screen: ScreenId, extra?: Partial<NavigationFrame>) => {
    setNavStack(prev => [...prev, { screen, ...extra }]);
  };

  const goBack = () => {
    setNavStack(prev => {
      if (prev.length > 1) {
        return prev.slice(0, prev.length - 1);
      }
      return prev;
    });
  };

  const switchTab = (screen: ScreenId, extra?: Partial<NavigationFrame>) => {
    setNavStack([{ screen, ...extra }]);
  };

  useEffect(() => {
    const onHardwareBack = () => {
      if (navStack.length > 1) {
        goBack();
        return true;
      }
      return false;
    };
    const backSub = BackHandler.addEventListener('hardwareBackPress', onHardwareBack);
    return () => backSub.remove();
  }, [navStack.length]);

  // ─── Smooth Screen Transition Physics ───
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const screenTranslateY = useRef(new Animated.Value(0)).current;
  const screenScale = useRef(new Animated.Value(1)).current;
  const prevScreenRef = useRef<ScreenId>(activeScreen);

  useEffect(() => {
    const prev = prevScreenRef.current;
    prevScreenRef.current = activeScreen;

    // Bottom tab switching or closing checkout should be instantaneous without transition delay
    const isInstantSwitch =
      prev === 'checkout' ||
      ((prev === 'home' || prev === 'explore' || prev === 'reorder') &&
        (activeScreen === 'home' || activeScreen === 'explore' || activeScreen === 'reorder'));

    if (isInstantSwitch) {
      screenOpacity.setValue(1);
      screenTranslateY.setValue(0);
      screenScale.setValue(1);
      return;
    }

    // For screen pushes, perform a smooth entrance without harsh opacity drops
    screenOpacity.setValue(0.9);
    screenTranslateY.setValue(4);
    screenScale.setValue(0.995);

    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(screenTranslateY, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(screenScale, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeScreen, selectedRestaurantId, activeOrderId, activeMoodKey]);

  useEffect(() => {
    const checkAppInit = async () => {
      try {
        const onboarded = await AsyncStorage.getItem('@has_completed_onboarding');
        if (onboarded === 'true') {
          setHasSeenOnboarding(true);
        } else {
          setHasSeenOnboarding(false);
        }
      } catch (e) {
        console.warn('Error reading onboarding status:', e);
      } finally {
        setIsAppReady(true);
      }
    };
    checkAppInit();
  }, []);

  const navigateToRestaurant = (
    id: string,
    orderId?: string | null,
    openCheckout?: boolean,
    dishName?: string | null,
    diet?: 'all' | 'veg' | 'nonveg' | 'eatright' | null
  ) => {
    pushScreen('restaurant-detail', {
      selectedRestaurantId: id,
      activeOrderId: orderId || null,
      autoOpenCheckout: !!openCheckout,
      targetDishName: dishName || null,
      initialDiet: diet || null,
    });
  };

  const navigateToCheckout = (cartData?: SimCartItem[], rId?: string) => {
    pushScreen('checkout', {
      checkoutCart: cartData || [],
      checkoutRestaurantId: rId || null,
    });
  };

  const navigateToTracking = (orderId: string) => {
    pushScreen('tracking', {
      activeOrderId: orderId,
    });
  };

  const pendingPushOrderIdRef = useRef<string | null>(null);

  useEffect(() => {
    void ensureCustomerNotificationChannels();
    return subscribeCustomerNotifications({
      onForegroundUpdate: () => {
        void refreshUserOrders();
      },
      onNotificationTap: (data) => {
        if (data?.orderId) {
          pendingPushOrderIdRef.current = String(data.orderId);
          void refreshUserOrders();
        }
      },
    });
  }, []);

  useEffect(() => {
    if (
      pendingPushOrderIdRef.current &&
      isAppReady &&
      !showSplash &&
      hasSeenOnboarding &&
      authState.type === 'Authenticated'
    ) {
      const targetOrderId = pendingPushOrderIdRef.current;
      pendingPushOrderIdRef.current = null;
      navigateToTracking(targetOrderId);
    }
  }, [isAppReady, showSplash, hasSeenOnboarding, authState.type]);

  const navigateToSearch = (query?: string) => {
    pushScreen('search', {
      searchQuery: query || '',
    });
  };

  // 1. Show SplashScreen FIRST (eliminates any screen flashing)
  if (showSplash) {
    return <SplashScreen onAnimationEnd={() => setShowSplash(false)} />;
  }

  // 2. Wait until initial app state and auth storage are resolved
  if (!isAppReady || authState.type === 'Loading') {
    return <View style={{ flex: 1, backgroundColor: '#000000' }} />;
  }

  // 3. First time app open after installation -> Show onboarding
  if (!hasSeenOnboarding) {
    return (
      <OnboardingScreen
        onFinished={async () => {
          setHasSeenOnboarding(true);
          try {
            await AsyncStorage.setItem('@has_completed_onboarding', 'true');
          } catch (e) {
            console.warn('Error saving onboarding status:', e);
          }
        }}
      />
    );
  }

  // 4. If user is not authenticated -> Show login
  if (authState.type !== 'Authenticated') {
    return <LoginScreen onBack={goBack} />;
  }

  const isHomeInStack = navStack.some((f) => f.screen === 'home');

  const renderScreen = () => {
    switch (activeScreen) {
      case 'login':
        return <LoginScreen onBack={goBack} />;
      case 'home':
        return null;
      case 'explore':
        return (
          <ExploreScreen
            onNavigateToDining={(restaurantId) => {
              pushScreen('dining', { selectedRestaurantId: restaurantId });
            }}
          />
        );
      case 'favourites':
        return (
          <FavouritesScreen
            onNavigateToExplore={() => pushScreen('explore')}
            onNavigateToRestaurant={navigateToRestaurant}
          />
        );
      case 'profile':
        return (
          <ProfileScreen
            onBackToHome={goBack}
            onNavigateToTracking={(orderId) => {
              navigateToTracking(orderId);
            }}
            onNavigateToCart={() => pushScreen('cart')}
            onNavigateToRestaurant={navigateToRestaurant}
          />
        );
      case 'search':
        return (
          <SearchScreen
            initialQuery={searchQuery}
            onBack={goBack}
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToCart={() => pushScreen('cart')}
          />
        );
      case 'restaurant-detail':
        return (
          <RestaurantDetailScreen
            restaurantId={selectedRestaurantId}
            onBack={goBack}
            initialActiveOrderId={activeOrderId}
            initialAutoOpenCheckout={autoOpenCheckout}
            initialSearchQuery={targetDishName || undefined}
            targetDishName={targetDishName || undefined}
            initialDiet={initialDiet || undefined}
            onNavigateToTracking={navigateToTracking}
            onNavigateToCheckout={navigateToCheckout}
          />
        );
      case 'checkout':
        const activeRestId = checkoutRestaurantId || selectedRestaurantId || (cartItems && cartItems.length > 0 ? cartItems[0].restaurantId : null);
        const currentRest = allRestaurants.find(r => r.id === activeRestId);
        return (
          <CheckoutScreen
            cart={checkoutCart.length > 0 ? checkoutCart : (cartItems as any)}
            setCart={(newCart) => {
              setNavStack(prev => {
                const copy = [...prev];
                if (copy.length > 0) {
                  const lastFrame = copy[copy.length - 1];
                  const currentCart = lastFrame.checkoutCart || [];
                  const resolvedCart = typeof newCart === 'function' ? (newCart as any)(currentCart) : newCart;
                  copy[copy.length - 1] = {
                    ...lastFrame,
                    checkoutCart: resolvedCart,
                  };
                }
                return copy;
              });
            }}
            restaurantId={activeRestId || undefined}
            restaurantName={currentRest?.name || (cartItems && cartItems.length > 0 ? cartItems[0].restaurantName : 'Restaurant')}
            restaurantDistance={currentRest?.distance ? `${currentRest.distance} km` : '2.0 km'}
            onBack={goBack}
            onConfirmPay={(finalTotal, orderId) => {
              if (orderId) {
                pushScreen('tracking', { activeOrderId: orderId });
              } else {
                switchTab('home');
              }
            }}
          />
        );
      case 'cart':
        return (
          <CartScreen
            onBack={goBack}
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToTracking={navigateToTracking}
          />
        );
      case 'tracking':
        return (
          <TrackingScreen
            orderId={activeOrderId}
            onBack={goBack}
          />
        );
      case 'reorder':
        return (
          <ReorderScreen
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToCheckout={navigateToCheckout}
            onNavigateToHome={() => switchTab('home')}
            onNavigateToProfile={() => pushScreen('profile')}
            onNavigateToSearch={navigateToSearch}
          />
        );
      case 'dining':
        return (
          <DiningOutScreen
            onBack={goBack}
            onNavigateToRestaurant={navigateToRestaurant}
            initialRestaurantId={selectedRestaurantId}
            onNavigateToHome={() => switchTab('home')}
            onNavigateToSearch={navigateToSearch}
            onNavigateToProfile={() => pushScreen('profile')}
            onNavigateToDelivery={() => switchTab('home')}
            onNavigateToPickup={() => switchTab('home')}
            onNavigateToInstamart={() => {
              pushScreen('instamart');
            }}
          />
        );
      case 'delightful-deals':
        return (
          <DelightfulDealsScreen
            onBack={goBack}
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToSearch={navigateToSearch}
          />
        );
      case 'free-treat':
        return (
          <FreeTreatScreen
            onBack={goBack}
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToSearch={navigateToSearch}
          />
        );
      case 'min-200':
        return (
          <Min200OffScreen
            onBack={goBack}
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToSearch={navigateToSearch}
          />
        );
      case 'instamart':
        return (
          <InstamartScreen
            onBack={goBack}
            onNavigateToSearch={navigateToSearch}
          />
        );
      case 'dining-category':
        return (
          <DiningCategoryScreen
            moodKey={activeMoodKey}
            onBack={goBack}
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToSearch={navigateToSearch}
          />
        );
      default:
        return (
          <HomeScreen
            onNavigateToExplore={() => pushScreen('explore')}
            onNavigateToFavourites={() => pushScreen('favourites')}
            onNavigateToProfile={() => pushScreen('profile')}
            onNavigateToSearch={navigateToSearch}
            onNavigateToRestaurant={navigateToRestaurant}
            onNavigateToCart={() => pushScreen('cart')}
            onNavigateToDining={() => {
              pushScreen('dining', { selectedRestaurantId: null });
            }}
            onNavigateToDelightfulDeals={() => {
              pushScreen('delightful-deals');
            }}
            onNavigateToFreeTreat={() => {
              pushScreen('free-treat');
            }}
            onNavigateToMin200={() => {
              pushScreen('min-200');
            }}
            onNavigateToInstamart={() => {
              pushScreen('instamart');
            }}
          />
        );
    }
  };

  return (
    <SafeAreaView
      style={[styles.mainContainer, { backgroundColor: '#000000' }]}
      edges={['left', 'right']}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />

      {/* Screen Viewport with Smooth Native Transition */}
      <Animated.View
        style={[
          styles.viewport,
          {
            opacity: screenOpacity,
            transform: [
              { translateY: screenTranslateY },
              { scale: screenScale },
            ],
          },
        ]}
      >
        {/* Keep HomeScreen laid out underneath with zero display:none layout thrash */}
        {isHomeInStack && (
          <View
            pointerEvents={activeScreen === 'home' ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: activeScreen === 'home' ? 1 : 0,
                zIndex: activeScreen === 'home' ? 2 : 0,
              },
            ]}
          >
            <HomeScreen
              onNavigateToExplore={() => pushScreen('explore')}
              onNavigateToFavourites={() => pushScreen('favourites')}
              onNavigateToProfile={() => pushScreen('profile')}
              onNavigateToSearch={navigateToSearch}
              onNavigateToRestaurant={navigateToRestaurant}
              onNavigateToCart={() => pushScreen('cart')}
              onNavigateToDining={() => {
                pushScreen('dining', { selectedRestaurantId: null });
              }}
              onNavigateToDelightfulDeals={() => {
                pushScreen('delightful-deals');
              }}
              onNavigateToFreeTreat={() => {
                pushScreen('free-treat');
              }}
              onNavigateToMin200={() => {
                pushScreen('min-200');
              }}
              onNavigateToInstamart={() => {
                pushScreen('instamart');
              }}
            />
          </View>
        )}
        {activeScreen !== 'home' && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000000', zIndex: 5 }]}>
            {renderScreen()}
          </View>
        )}
      </Animated.View>

      {/* ── FIGMA BOTTOM NAV BAR ── (node 3019:296–316) */}
      {!(activeScreen === 'home' && isLocationUnserviceable) &&
        activeScreen !== 'restaurant-detail' &&
        activeScreen !== 'checkout' &&
        activeScreen !== 'cart' &&
        activeScreen !== 'search' &&
        activeScreen !== 'dining' &&
        activeScreen !== 'tracking' &&
        activeScreen !== 'profile' &&
        activeScreen !== 'delightful-deals' &&
        activeScreen !== 'free-treat' &&
        activeScreen !== 'min-200' &&
        activeScreen !== 'instamart' &&
        activeScreen !== 'dining-category' && (
        <View style={[styles.bottomNavBar, { bottom: Math.max(insets.bottom, 14) }]}>
          {/* Food */}
          <TouchableOpacity
            style={[styles.navItem, activeScreen === 'home' && styles.navItemActive]}
            activeOpacity={0.85}
            onPress={() => switchTab('home')}
            accessibilityRole="tab"
            accessibilityLabel="Food delivery home tab"
            accessibilityState={{ selected: activeScreen === 'home' }}
          >
            <Image
              source={navFoodImg}
              style={[styles.navIconFood, activeScreen !== 'home' && styles.navIconInactive]}
            />
            <Text style={[styles.navLabel, activeScreen === 'home' && styles.navLabelActive]}>
              Food
            </Text>
          </TouchableOpacity>

          {/* Bolt */}
          <TouchableOpacity
            style={[styles.navItem, activeScreen === 'explore' && styles.navItemActive]}
            activeOpacity={0.85}
            onPress={() => switchTab('explore')}
            accessibilityRole="tab"
            accessibilityLabel="Bolt quick delivery tab"
            accessibilityState={{ selected: activeScreen === 'explore' }}
          >
            <Image
              source={navBoltImg}
              style={[styles.navIconBolt, activeScreen !== 'explore' && styles.navIconInactive]}
            />
            <Text style={[styles.navLabel, activeScreen === 'explore' && styles.navLabelActive]}>
              Bolt
            </Text>
          </TouchableOpacity>

          {/* Reorder */}
          <TouchableOpacity
            style={[styles.navItem, activeScreen === 'reorder' && styles.navItemActive]}
            activeOpacity={0.85}
            onPress={() => switchTab('reorder')}
            accessibilityRole="tab"
            accessibilityLabel="Reorder past meals tab"
            accessibilityState={{ selected: activeScreen === 'reorder' }}
          >
            <Image
              source={navReorderImg}
              style={[
                styles.navIconReorder,
                activeScreen === 'reorder'
                  ? { tintColor: '#FFE082' }
                  : styles.navIconInactive,
              ]}
            />
            <Text style={[styles.navLabel, activeScreen === 'reorder' && styles.navLabelActive]}>
              Reorder
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Floating Cart Summary Bar with Upsell Banner on Top */}
      {cartItems.length > 0 &&
        !(activeScreen === 'home' && isLocationUnserviceable) &&
        activeScreen !== 'checkout' &&
        activeScreen !== 'cart' &&
        activeScreen !== 'login' &&
        activeScreen !== 'dining' &&
        activeScreen !== 'profile' &&
        activeScreen !== 'tracking' &&
        activeScreen !== 'reorder' &&
        activeScreen !== 'dining-category' && (
        <View
          style={[
            styles.fcWrapper,
            {
              bottom:
                activeScreen === 'restaurant-detail' || activeScreen === 'search'
                  ? Math.max(insets.bottom + 12, 20)
                  : 66 + Math.max(insets.bottom, 14) + 10,
            },
          ]}
        >

          {/* Global Floating View Cart Bar */}
          <View style={styles.fcContainer}>
            <TouchableOpacity
              style={styles.fcTouchable}
              onPress={() => {
                const restId = cartItems[0]?.restaurantId || selectedRestaurantId;
                navigateToCheckout(
                  cartItems.map((c) => ({
                    foodItem: {
                      id: c.id,
                      name: c.name,
                      price: c.price,
                      rating: (c as any).rating ? Number((c as any).rating) : 0,
                      ratingCount: (c as any).ratingCount || 0,
                      category: 'Dishes',
                      isVeg: c.isVeg,
                      isEatRight: false,
                      image: c.image,
                      description: c.description,
                    },
                    quantity: c.quantity,
                    variantId: c.variantId,
                    customization: c.customization || undefined,
                  })),
                  restId || undefined
                );
              }}
              activeOpacity={0.9}
            >
              {(() => {
                 const currentRestro = allRestaurants.find(r => r.id === cartItems[0]?.restaurantId) || allRestaurants.find(r => r.id === selectedRestaurantId);
                 const restroName = currentRestro?.name || cartItems[0]?.restaurantName || 'Restaurant';
                 const restroImg = currentRestro?.image || 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&q=80';
                 const totalQty = cartItems.reduce((acc, i) => acc + i.quantity, 0);
                 const cartTotalPrice = cartItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                 return (
                   <>
                     <Image source={{ uri: restroImg }} style={styles.fcImage} />
                     
                     <View style={styles.fcTextCol}>
                       <Text style={styles.fcTitle} numberOfLines={1}>{restroName}</Text>
                       <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                         <Text style={styles.fcSubtitle}>View Cart</Text>
                         <ChevronRight size={14} color="rgba(255,255,255,0.84)" />
                       </View>
                     </View>
                     
                     <View style={styles.fcRightWrap}>
                       <View style={styles.fcCartBtn}>
                         <Text style={styles.fcCartBtnText}>View Cart</Text>
                         <Text style={styles.fcCartBtnSubText}>{totalQty} {totalQty === 1 ? 'item' : 'items'} • ₹{cartTotalPrice}</Text>
                       </View>
                       
                       <TouchableOpacity
                         style={styles.fcCloseBtn}
                         onPress={(e) => {
                           e.stopPropagation();
                           syncCartItems([]);
                         }}
                       >
                         <X size={20} color="rgba(255,255,255,0.6)" />
                       </TouchableOpacity>
                     </View>
                   </>
                 );
              })()}
            </TouchableOpacity>
          </View>
        </View>
      )}

    </SafeAreaView>
  );
};

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('💥 [ErrorBoundary] Uncaught application error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, backgroundColor: '#000000', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <StatusBar barStyle="light-content" backgroundColor="#000000" />
          <Text style={{ color: '#E8C547', fontSize: 20, fontWeight: 'bold', marginBottom: 12 }}>
            Something went wrong
          </Text>
          <Text style={{ color: '#A0A0A0', fontSize: 13, textAlign: 'center', marginBottom: 20 }}>
            {this.state.error?.message || 'An unexpected error occurred.'}
          </Text>
          <TouchableOpacity
            style={{ backgroundColor: '#E8C547', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 }}
            onPress={() => this.setState({ hasError: false, error: null })}
          >
            <Text style={{ color: '#000000', fontWeight: 'bold', fontSize: 14 }}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  useEffect(() => {
    const cleanup = initBackendKeepAlive(BACKEND_URL);
    return cleanup;
  }, []);

  const [fontsLoaded, fontError] = useFonts({
    'Urbanist-Regular': require('./src/assets/fonts/Urbanist-Regular.ttf'),
    'Urbanist-SemiBold': require('./src/assets/fonts/Urbanist-SemiBold.ttf'),
    'Urbanist-Bold': require('./src/assets/fonts/Urbanist-Bold.ttf'),
    'Urbanist-ExtraBold': require('./src/assets/fonts/Urbanist-ExtraBold.ttf'),
    'Urbanist-Medium': Urbanist_500Medium,
    'Urbanist-Black': Urbanist_900Black,
    'Fasthand-Regular': require('./src/assets/fonts/Fasthand-Regular.ttf'),
    'BebasNeue-Regular': require('./src/assets/fonts/BebasNeue-Regular.ttf'),
    'Ultra-Regular': require('./src/assets/fonts/Ultra-Regular.ttf'),
    Urbanist_400Regular,
    Urbanist_500Medium,
    Urbanist_600SemiBold,
    Urbanist_700Bold,
    Urbanist_800ExtraBold,
    Urbanist_900Black,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000000', justifyContent: 'center', alignItems: 'center' }}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <ActivityIndicator size="large" color="#E8C547" />
      </View>
    );
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={{ flex: 1, backgroundColor: '#000000' }}>
      <ErrorBoundary>
        <ViewModelProvider>
          <MainAppContent />
        </ViewModelProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  viewport: {
    flex: 1,
    backgroundColor: '#000000',
  },

  // ── FIGMA BOTTOM NAV ──────────────────────────────────────────
  // ── FIGMA BOTTOM NAV ──────────────────────────────────────────
  bottomNavBar: {
    position: 'absolute',
    left: 24,
    right: 24,
    maxWidth: isTablet ? 440 : undefined,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(14, 12, 8, 0.94)',
    borderWidth: 1.1,
    borderColor: 'rgba(255, 224, 130, 0.24)',
    height: 62,
    padding: 5,
    gap: 5,
    borderRadius: 31,
    elevation: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    zIndex: 100,
  },
  navItem: {
    flex: 1,
    height: '100%',
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  navItemActive: {
    backgroundColor: 'rgba(184, 130, 18, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 130, 0.42)',
  },
  navIconInactive: {
    opacity: 0.72,
  },
  navIconFood: {
    width: 24,
    height: 20,
    resizeMode: 'contain',
    marginBottom: 2,
  },
  navIconBolt: {
    width: 22,
    height: 20,
    resizeMode: 'contain',
    marginBottom: 2,
  },
  navIconStore: {
    width: 26,
    height: 22,
    resizeMode: 'contain',
    marginBottom: 4,
  },
  navEatRightWrap: {
    position: 'relative',
    alignItems: 'center',
    marginBottom: 4,
  },
  navIconEatRight: {
    width: 26,
    height: 22,
    resizeMode: 'contain',
  },
  navNewBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: '#B29645',
    borderRadius: 3,
    paddingHorizontal: 2.5,
    paddingVertical: 0.5,
  },
  navNewBadgeText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 6.5,
    color: '#000000',
  },
  navIconReorder: {
    width: 22,
    height: 20,
    resizeMode: 'contain',
    marginBottom: 2,
  },
  navLabel: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 10.5,
    color: '#9A9486',
    textAlign: 'center',
    lineHeight: 13,
  },
  navLabelActive: {
    color: '#FFE082',
    fontFamily: 'Urbanist-Bold',
  },

  fcWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: isTablet ? 580 : undefined,
    alignSelf: 'center',
    zIndex: 25,
    gap: 8,
  },
  fcUpsellCard: {
    backgroundColor: '#12110D',
    borderWidth: 1.2,
    borderColor: '#3D3216',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 8,
  },
  fcDiscountBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#35270A',
    borderWidth: 1,
    borderColor: '#DEA430',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  fcDiscountBadgePercent: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 13,
    color: '#E8C547',
  },
  fcUpsellTextWrap: {
    flex: 1,
  },
  fcUpsellTextLine1: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  fcUpsellGoldHighlight: {
    color: '#E8C547',
    fontFamily: 'Urbanist-Bold',
  },
  fcUpsellTextLine2: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 10.5,
    color: '#8E8E8E',
    marginTop: 1,
  },
  fcContainer: {
    backgroundColor: '#191919',
    borderRadius: 20,
    minHeight: 64,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  fcTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  fcImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 10,
  },
  fcTextCol: {
    flex: 1,
    justifyContent: 'center',
    paddingRight: 8,
  },
  fcTitle: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    color: '#FFF',
  },
  fcSubtitle: {
    fontSize: 12.5,
    fontFamily: 'Urbanist-Medium',
    color: 'rgba(255,255,255,0.7)',
  },
  fcRightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fcCartBtn: {
    backgroundColor: '#E8C547',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fcCartBtnText: {
    fontSize: 12,
    fontFamily: 'Urbanist-Bold',
    color: '#000000',
  },
  fcCartBtnSubText: {
    fontSize: 10,
    fontFamily: 'Urbanist-Medium',
    color: 'rgba(0,0,0,0.7)',
  },
  fcCloseBtn: {
    padding: 6,
  },
});
