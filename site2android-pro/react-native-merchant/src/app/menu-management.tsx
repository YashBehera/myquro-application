import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMenuStore } from '../state/menuStore';
import { Dish } from '../types/menu';

export default function MenuManagementScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const {
    categories,
    dishes,
    isLoading,
    loadMenu,
    setDishStockStatus,
  } = useMenuStore();

  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<{ [id: string]: boolean }>({});

  useEffect(() => {
    loadMenu();
  }, []);

  const dishesByCategoryMap = useMemo(() => {
    const map = new Map<string, Dish[]>();
    categories.forEach((cat) => {
      const catDishes = dishes
        .filter((d) => d.categoryId === cat.id)
        .sort((a, b) => a.displayOrder - b.displayOrder);
      map.set(cat.id, catDishes);
    });
    return map;
  }, [categories, dishes]);

  const toggleCollapseCategory = (catId: string) => {
    setCollapsedCategoryIds((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const handleToggleStock = async (dish: Dish) => {
    await setDishStockStatus(dish.id, dish.isAvailable ? 'out_of_stock' : 'in_stock');
  };

  const getDietaryBadge = (type: string) => {
    switch (type) {
      case 'veg':
        return { color: '#10B981', label: 'Veg' };
      case 'non-veg':
        return { color: '#EF4444', label: 'Non-Veg' };
      case 'egg':
        return { color: '#F2CA50', label: 'Egg' };
      case 'vegan':
        return { color: '#06B6D4', label: 'Vegan' };
      default:
        return { color: '#10B981', label: 'Veg' };
    }
  };

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 12) }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0E0C0A" translucent />

      {/* TOP HEADER BAR */}
      <View style={styles.topBar}>
        {router.canGoBack() && (
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.8}>
            <Ionicons name="arrow-back" size={18} color="#F2CA50" />
          </TouchableOpacity>
        )}

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle} numberOfLines={1}>Menu Stock</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>Toggle item availability (In Stock / Out of Stock)</Text>
        </View>
      </View>

      {/* Categories & Dishes List */}
      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 90 }}
        showsVerticalScrollIndicator={false}
      >
        {isLoading && categories.length === 0 ? (
          <View style={styles.emptyCategoriesView}>
            <ActivityIndicator size="large" color="#F2CA50" />
          </View>
        ) : categories.length === 0 ? (
          <View style={styles.emptyCategoriesView}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="fast-food-outline" size={42} color="#F2CA50" />
            </View>
            <Text style={styles.emptyCategoriesTitle}>No Menu Items Found</Text>
            <Text style={styles.emptyCategoriesSubtitle}>
              Your restaurant menu items will appear here once synced.
            </Text>
          </View>
        ) : (
          categories
            .slice()
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map((cat) => {
              const catDishes = dishesByCategoryMap.get(cat.id) || [];
              const isCollapsed = !!collapsedCategoryIds[cat.id];

              return (
                <View key={cat.id} style={styles.categoryCard}>
                  {/* Category Header Row */}
                  <TouchableOpacity
                    style={styles.categoryHeader}
                    onPress={() => toggleCollapseCategory(cat.id)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.catEmojiBox}>
                      <Text style={styles.catEmoji}>{cat.icon || '📁'}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, marginLeft: 10 }}>
                      <Text style={styles.catName} numberOfLines={1}>{cat.name}</Text>
                      <Text style={styles.catDishCount}>
                        {catDishes.length} {catDishes.length === 1 ? 'Dish' : 'Dishes'}
                      </Text>
                    </View>
                    <View style={styles.chevronCircle}>
                      <Ionicons
                        name={isCollapsed ? 'chevron-down' : 'chevron-up'}
                        size={16}
                        color="#F2CA50"
                      />
                    </View>
                  </TouchableOpacity>

                  {/* Category Dishes List */}
                  {!isCollapsed && (
                    <View style={styles.dishesListWrapper}>
                      {catDishes.length === 0 ? (
                        <View style={styles.emptyDishesBox}>
                          <Text style={styles.emptyDishesText}>No dishes in {cat.name}</Text>
                        </View>
                      ) : (
                        catDishes.map((dish) => {
                          const dietaryBadge = getDietaryBadge(dish.dietaryType);

                          return (
                            <View
                              key={dish.id}
                              style={[
                                styles.dishItemCard,
                                !dish.isAvailable && styles.dishItemCardUnavailable,
                              ]}
                            >
                              {dish.image ? (
                                <Image
                                  source={{ uri: dish.image }}
                                  style={styles.dishThumb}
                                  resizeMode="cover"
                                />
                              ) : (
                                <View style={styles.dishThumbPlaceholder}>
                                  <Ionicons name="restaurant-outline" size={20} color="#F2CA50" />
                                </View>
                              )}

                              <View style={styles.dishDetailsColumn}>
                                <View style={styles.dishTitleRow}>
                                  <View
                                    style={[
                                      styles.dietaryMiniSquare,
                                      { borderColor: dietaryBadge.color },
                                    ]}
                                  >
                                    <View
                                      style={[
                                        styles.dietaryMiniDot,
                                        { backgroundColor: dietaryBadge.color },
                                      ]}
                                    />
                                  </View>
                                  <Text style={styles.dishItemName} numberOfLines={2}>
                                    {dish.name}
                                  </Text>
                                </View>

                                <View style={styles.dishPriceBadgesRow}>
                                  <Text style={styles.dishItemPrice}>
                                    {dish.hasVariants && dish.variants.length > 0
                                      ? `From ₹${Math.min(...dish.variants.map((v) => v.price))}`
                                      : `₹${dish.basePrice}`}
                                  </Text>

                                  {dish.hasVariants && dish.variants.length > 0 && (
                                    <View style={styles.variantBadgePill}>
                                      <Text style={styles.variantBadgePillText}>
                                        {dish.variants.length} Var
                                      </Text>
                                    </View>
                                  )}

                                  {dish.customizationGroups.length > 0 && (
                                    <View style={styles.addonBadgePill}>
                                      <Text style={styles.addonBadgePillText}>
                                        {dish.customizationGroups.reduce(
                                          (acc, g) => acc + g.addOns.length,
                                          0
                                        )}{' '}
                                        Addons
                                      </Text>
                                    </View>
                                  )}
                                </View>
                              </View>

                              {/* In Stock / Out of Stock Toggle */}
                              <TouchableOpacity
                                style={styles.dishStockSwitchCol}
                                onPress={() => handleToggleStock(dish)}
                                activeOpacity={0.8}
                              >
                                <View
                                  style={[
                                    styles.quickAvailTrack,
                                    dish.isAvailable
                                      ? styles.quickAvailTrackActive
                                      : styles.quickAvailTrackInactive,
                                  ]}
                                >
                                  <View
                                    style={[
                                      styles.quickAvailThumb,
                                      dish.isAvailable
                                        ? styles.quickAvailThumbActive
                                        : styles.quickAvailThumbInactive,
                                    ]}
                                  />
                                </View>
                                <Text
                                  style={[
                                    styles.quickAvailLabel,
                                    dish.isAvailable
                                      ? styles.quickAvailLabelActive
                                      : styles.quickAvailLabelInactive,
                                  ]}
                                >
                                  {dish.isAvailable ? 'In Stock' : 'Out of Stock'}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          );
                        })
                      )}
                    </View>
                  )}
                </View>
              );
            })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0E0C0A',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#26221C',
    backgroundColor: '#0E0C0A',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    flexShrink: 0,
  },
  headerTitleContainer: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    fontWeight: '400',
    color: '#A6A6A6',
    marginTop: 2,
  },
  mainScroll: {
    flex: 1,
    paddingTop: 12,
  },
  emptyCategoriesView: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(242, 202, 80, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyCategoriesTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyCategoriesSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13,
    color: '#A6A6A6',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  categoryCard: {
    backgroundColor: '#191715',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#2E2923',
    marginBottom: 14,
    overflow: 'hidden',
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141210',
    padding: 14,
    borderBottomWidth: 1,
    borderColor: '#26221C',
  },
  catEmojiBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  catEmoji: {
    fontSize: 20,
  },
  catName: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15.5,
    fontWeight: '700',
    color: '#EAE1D4',
  },
  catDishCount: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#A6A6A6',
    marginTop: 2,
  },
  chevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  dishesListWrapper: {
    padding: 10,
    gap: 8,
  },
  emptyDishesBox: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  emptyDishesText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12.5,
    color: '#8D8D8D',
  },
  dishItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#11100E',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#26221C',
    padding: 12,
  },
  dishItemCardUnavailable: {
    opacity: 0.65,
  },
  dishThumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
    flexShrink: 0,
  },
  dishThumbPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  dishDetailsColumn: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 10,
  },
  dishTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dietaryMiniSquare: {
    width: 12,
    height: 12,
    borderWidth: 1.5,
    borderRadius: 3,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
    flexShrink: 0,
  },
  dietaryMiniDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  dishItemName: {
    flex: 1,
    fontFamily: 'Urbanist-Bold',
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dishPriceBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 5,
  },
  dishItemPrice: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14,
    fontWeight: '700',
    color: '#F2CA50',
  },
  variantBadgePill: {
    backgroundColor: 'rgba(242, 202, 80, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  variantBadgePillText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10,
    fontWeight: '700',
    color: '#F2CA50',
  },
  addonBadgePill: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  addonBadgePillText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10,
    fontWeight: '700',
    color: '#38BDF8',
  },
  dishStockSwitchCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
    marginLeft: 6,
  },
  quickAvailTrack: {
    width: 42,
    height: 24,
    borderRadius: 12,
    padding: 2,
    justifyContent: 'center',
  },
  quickAvailTrackActive: {
    backgroundColor: '#10B981',
  },
  quickAvailTrackInactive: {
    backgroundColor: 'rgba(239, 68, 68, 0.35)',
  },
  quickAvailThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  quickAvailThumbActive: {
    alignSelf: 'flex-end',
  },
  quickAvailThumbInactive: {
    alignSelf: 'flex-start',
  },
  quickAvailLabel: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 4,
  },
  quickAvailLabelActive: {
    color: '#10B981',
  },
  quickAvailLabelInactive: {
    color: '#EF4444',
  },
});
