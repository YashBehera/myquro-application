import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Dimensions,
  Share,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Svg, { Rect, Line, Text as SvgText, G } from 'react-native-svg';
import { apiClient } from '../services/apiClient';

const { width } = Dimensions.get('window');
const CHART_WIDTH = Math.max(240, width - 64);
const CHART_HEIGHT = 160;

type TimeRange = '7d' | '30d' | '90d' | 'ytd';

interface ChartBarData {
  day: string;
  date: string;
  revenue: number;
  orders: number;
}

interface TopDishItem {
  id: string;
  rank: number;
  name: string;
  orders: number;
  revenue: number;
  portion: string;
}

const normalizeRupees = (val: unknown): number => {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n >= 1000 && n % 100 === 0 ? Math.round(n / 100) : Math.round(n);
};

export default function AnalyticsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [selectedBarIndex, setSelectedBarIndex] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [restaurantName, setRestaurantName] = useState('');
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalOrders, setTotalOrders] = useState(0);
  const [growthPercent, setGrowthPercent] = useState<number | null>(null);
  const [chartData, setChartData] = useState<ChartBarData[]>([]);
  const [topDishes, setTopDishes] = useState<TopDishItem[]>([]);
  const [rushSlots, setRushSlots] = useState<{
    lunch: { pct: number; count: number };
    dinner: { pct: number; count: number };
    evening: { pct: number; count: number };
  }>({
    lunch: { pct: 0, count: 0 },
    dinner: { pct: 0, count: 0 },
    evening: { pct: 0, count: 0 },
  });
  const [customerMetrics, setCustomerMetrics] = useState({
    repeatPct: 0,
    newPct: 0,
    totalCustomers: 0,
  });

  const [scorecard, setScorecard] = useState({
    acceptanceRate: 0,
    onTimeRate: 0,
    lostSales: 0,
    cancelledCount: 0,
    totalOrders: 0,
    period: 'Last 7 Days',
  });

  const fetchAnalytics = useCallback(async (range: TimeRange) => {
    try {
      const restRes = await apiClient.get('/restaurants/my-restaurant');
      const restObj = restRes.data?.restaurant || restRes.data;
      const restId = restObj?.id;
      if (restObj?.restaurantName) {
        setRestaurantName(restObj.restaurantName);
      }
      if (!restId) return;

      const apiPeriod = range === '7d' ? 'week' : range === 'ytd' ? 'year' : 'month';
      const settlePeriod = range === '7d' ? 'this_week' : 'this_month';

      const [scoreRes, analyticsRes, settleRes] = await Promise.all([
        apiClient.get(`/restaurants/${restId}/scorecard`).catch(() => null),
        apiClient.get(`/analytics/${restId}/analytics`, { params: { period: apiPeriod } }).catch(() => null),
        apiClient.get(`/restaurants/${restId}/settlements`, { params: { period: settlePeriod } }).catch(() => null),
      ]);

      if (scoreRes?.data?.scorecard) {
        setScorecard(scoreRes.data.scorecard);
      }

      const aData = analyticsRes?.data || {};
      const sSummary = settleRes?.data?.summary;

      const analyticsRev = normalizeRupees(aData?.sales?.totalRevenue);
      const analyticsOrders = Number(aData?.sales?.totalOrders || 0);
      const settleRev = Number(sSummary?.grossSales || 0);
      const settleOrders = Number(sSummary?.totalOrders || 0);

      setTotalRevenue(Math.max(analyticsRev, settleRev));
      setTotalOrders(Math.max(analyticsOrders, settleOrders));
      setGrowthPercent(typeof sSummary?.growthPercent === 'number' ? sSummary.growthPercent : null);

      // Daily sales trend
      const rawDaily: any[] = Array.isArray(aData?.sales?.dailySales) ? aData.sales.dailySales : [];
      const mappedDaily: ChartBarData[] = rawDaily.slice(-7).map((d) => {
        const dt = new Date(d.date);
        const dayStr = !isNaN(dt.getTime())
          ? dt.toLocaleDateString('en-US', { weekday: 'short' })
          : String(d.date).slice(0, 3);
        const dateStr = !isNaN(dt.getTime())
          ? dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
          : String(d.date);
        return {
          day: dayStr,
          date: dateStr,
          revenue: normalizeRupees(d.totalAmount ?? d.revenue),
          orders: Number(d.orders || 0),
        };
      });
      setChartData(mappedDaily);
      if (mappedDaily.length > 0) {
        setSelectedBarIndex(mappedDaily.length - 1);
      }

      // Top dishes
      const rawTop: any[] = Array.isArray(aData?.items?.topItems) ? aData.items.topItems : [];
      const topTotalRev = rawTop.reduce((acc, item) => acc + normalizeRupees(item.revenue), 0);
      setTopDishes(
        rawTop.slice(0, 5).map((item, idx) => {
          const rev = normalizeRupees(item.revenue);
          const pct = topTotalRev > 0 ? Math.round((rev / topTotalRev) * 100) : 0;
          return {
            id: `dish_${idx}`,
            rank: idx + 1,
            name: item.name || 'Menu Item',
            orders: Number(item.quantity || item.orders || 0),
            revenue: rev,
            portion: `${pct}% of top sales`,
          };
        })
      );

      // Hourly distribution -> Lunch (12-15), Evening (16-18), Dinner (19-23)
      const hourly: { hour: number; orderCount: number }[] = Array.isArray(aData?.peak?.hourlyDistribution)
        ? aData.peak.hourlyDistribution
        : [];
      const sumHours = (minH: number, maxH: number) =>
        hourly
          .filter((h) => Number(h.hour) >= minH && Number(h.hour) <= maxH)
          .reduce((s, h) => s + Number(h.orderCount || 0), 0);
      const lunchCount = sumHours(12, 15);
      const eveningCount = sumHours(16, 18);
      const dinnerCount = sumHours(19, 23);
      const slotTotal = lunchCount + eveningCount + dinnerCount;
      setRushSlots({
        lunch: { pct: slotTotal > 0 ? Math.round((lunchCount / slotTotal) * 100) : 0, count: lunchCount },
        dinner: { pct: slotTotal > 0 ? Math.round((dinnerCount / slotTotal) * 100) : 0, count: dinnerCount },
        evening: { pct: slotTotal > 0 ? Math.round((eveningCount / slotTotal) * 100) : 0, count: eveningCount },
      });

      // Customer metrics
      const totCust = Number(aData?.customers?.totalCustomers || 0);
      const retCust = Number(aData?.customers?.returningCustomers || 0);
      const repeatPct = totCust > 0 ? Math.round((retCust / totCust) * 100) : 0;
      setCustomerMetrics({
        repeatPct,
        newPct: totCust > 0 ? Math.max(0, 100 - repeatPct) : 0,
        totalCustomers: totCust,
      });
    } catch (e) {
      console.warn('Error fetching live analytics:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void fetchAnalytics(timeRange);
  }, [timeRange, fetchAnalytics]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchAnalytics(timeRange);
  };

  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const activeBar = chartData[selectedBarIndex] || null;
  const maxRevenue = useMemo(
    () => Math.max(1, ...chartData.map((d) => d.revenue)),
    [chartData]
  );

  const handleShareReport = async () => {
    try {
      const topDishText = topDishes[0]
        ? `\nTop Dish: ${topDishes[0].name} (${topDishes[0].orders} ordered)`
        : '';
      await Share.share({
        title: 'MyQuro_Sales_Analytics_Report',
        message: `MyQuro Restaurant Performance Report\nOutlet: ${restaurantName || 'Restaurant'}\nTotal Revenue: ₹${totalRevenue.toLocaleString('en-IN')}\nOrders Tracked: ${totalOrders}\nAverage Order Value: ₹${avgOrderValue}\nAcceptance Rate: ${scorecard.acceptanceRate}%${topDishText}`,
      });
    } catch (_) {
      Alert.alert('Report Exported', 'Sales analytics report has been generated.');
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0E0C0A" translucent />

      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* TOP HEADER */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            activeOpacity={0.75}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="arrow-back" size={20} color="#F2CA50" />
          </TouchableOpacity>

          <View style={styles.headerTitleWrapper}>
            <Text style={styles.headerTitle} numberOfLines={1}>Business Analytics</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {restaurantName ? `${restaurantName} • ` : ''}Live Sales & Velocity
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleShareReport}
            style={styles.exportReportBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="share-outline" size={16} color="#0E0C0A" style={{ marginRight: 4 }} />
            <Text style={styles.exportReportBtnText}>Export</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollContent}
          contentContainerStyle={[
            styles.scrollInner,
            { paddingBottom: Math.max(insets.bottom, 20) + 40 },
          ]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#F2CA50" />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* 1. TIME RANGE FILTER TABS */}
          <View style={styles.timeRangeContainer}>
            {[
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: '90d', label: '90 Days' },
              { id: 'ytd', label: 'This Year' },
            ].map((item) => {
              const isSelected = timeRange === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => setTimeRange(item.id as TimeRange)}
                  style={[styles.rangeTab, isSelected && styles.rangeTabActive]}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.rangeTabText, isSelected && styles.rangeTabTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {loading ? (
            <View style={{ paddingVertical: 48, alignItems: 'center' }}>
              <ActivityIndicator size="large" color="#F2CA50" />
              <Text style={{ color: '#A6A6A6', fontSize: 13, marginTop: 10 }}>
                Loading live analytics...
              </Text>
            </View>
          ) : (
            <>
              {/* 2. 4-GRID KEY PERFORMANCE METRIC CARDS */}
              <View style={styles.kpiGrid}>
                <View style={styles.kpiCard}>
                  <View style={styles.kpiIconRow}>
                    <View style={styles.kpiIconBadge}>
                      <Ionicons name="wallet-outline" size={18} color="#F2CA50" />
                    </View>
                    {growthPercent !== null && (
                      <View style={styles.trendPillGreen}>
                        <Ionicons
                          name={growthPercent >= 0 ? 'arrow-up' : 'arrow-down'}
                          size={10}
                          color={growthPercent >= 0 ? '#10B981' : '#EF4444'}
                        />
                        <Text
                          style={[
                            styles.trendTextGreen,
                            growthPercent < 0 && { color: '#EF4444' },
                          ]}
                        >
                          {growthPercent >= 0 ? `+${growthPercent}%` : `${growthPercent}%`}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.kpiLabel}>Total Revenue</Text>
                  <Text style={styles.kpiValue}>₹{totalRevenue.toLocaleString('en-IN')}</Text>
                </View>

                <View style={styles.kpiCard}>
                  <View style={styles.kpiIconRow}>
                    <View style={styles.kpiIconBadge}>
                      <Ionicons name="bag-handle-outline" size={18} color="#F2CA50" />
                    </View>
                  </View>
                  <Text style={styles.kpiLabel}>Orders Tracked</Text>
                  <Text style={styles.kpiValue}>{totalOrders}</Text>
                </View>

                <View style={styles.kpiCard}>
                  <View style={styles.kpiIconRow}>
                    <View style={styles.kpiIconBadge}>
                      <Ionicons name="receipt-outline" size={18} color="#F2CA50" />
                    </View>
                  </View>
                  <Text style={styles.kpiLabel}>Avg Order Value</Text>
                  <Text style={styles.kpiValue}>₹{avgOrderValue}</Text>
                </View>

                <View style={styles.kpiCard}>
                  <View style={styles.kpiIconRow}>
                    <View style={styles.kpiIconBadge}>
                      <Ionicons name="checkmark-done-outline" size={18} color="#10B981" />
                    </View>
                  </View>
                  <Text style={styles.kpiLabel}>On-Time Prep</Text>
                  <Text style={styles.kpiValue}>{scorecard.onTimeRate}%</Text>
                </View>
              </View>

              {/* 3. OPERATIONAL SCORECARD & LOST SALES */}
              <View style={styles.scorecardContainer}>
                <View style={styles.scorecardHeaderRow}>
                  <View style={styles.scorecardTitleBadge}>
                    <Ionicons name="shield-checkmark" size={16} color="#F2CA50" />
                    <Text style={styles.scorecardTitleText}>Operational Scorecard</Text>
                  </View>
                  <View style={styles.partnerTierPill}>
                    <Text style={styles.partnerTierText}>{scorecard.period}</Text>
                  </View>
                </View>
                <Text style={styles.scorecardSubtext}>
                  Live order acceptance reliability & lost revenue analysis
                </Text>

                <View style={styles.scorecardGrid}>
                  <View style={styles.scorecardItem}>
                    <View style={styles.scorecardItemTop}>
                      <Text style={styles.scorecardMetricLabel}>Acceptance Rate</Text>
                      <Ionicons
                        name={scorecard.acceptanceRate >= 95 ? 'checkmark-circle' : 'alert-circle'}
                        size={14}
                        color={scorecard.acceptanceRate >= 95 ? '#10B981' : '#F2CA50'}
                      />
                    </View>
                    <Text
                      style={[
                        styles.scorecardMetricVal,
                        { color: scorecard.acceptanceRate >= 95 ? '#10B981' : '#F2CA50' },
                      ]}
                    >
                      {scorecard.acceptanceRate}%
                    </Text>
                    <Text style={styles.scorecardTargetHint}>Target: &gt;98%</Text>
                  </View>

                  <View style={styles.scorecardItem}>
                    <View style={styles.scorecardItemTop}>
                      <Text style={styles.scorecardMetricLabel}>Food Prep On-Time</Text>
                      <Ionicons name="timer-outline" size={14} color="#38BDF8" />
                    </View>
                    <Text style={[styles.scorecardMetricVal, { color: '#38BDF8' }]}>
                      {scorecard.onTimeRate}%
                    </Text>
                    <Text style={styles.scorecardTargetHint}>Target: &gt;95%</Text>
                  </View>

                  <View style={[styles.scorecardItem, scorecard.lostSales > 0 && styles.scorecardItemAlert]}>
                    <View style={styles.scorecardItemTop}>
                      <Text style={styles.scorecardMetricLabel}>Lost Sales</Text>
                      <Ionicons
                        name={scorecard.lostSales > 0 ? 'trending-down' : 'checkmark-circle'}
                        size={14}
                        color={scorecard.lostSales > 0 ? '#EF4444' : '#10B981'}
                      />
                    </View>
                    <Text
                      style={[
                        styles.scorecardMetricVal,
                        { color: scorecard.lostSales > 0 ? '#EF4444' : '#10B981' },
                      ]}
                    >
                      ₹{scorecard.lostSales}
                    </Text>
                    <Text style={styles.scorecardTargetHint}>
                      {scorecard.cancelledCount} rejected {scorecard.cancelledCount === 1 ? 'order' : 'orders'}
                    </Text>
                  </View>

                  <View style={styles.scorecardItem}>
                    <View style={styles.scorecardItemTop}>
                      <Text style={styles.scorecardMetricLabel}>Total Evaluated</Text>
                      <Ionicons name="layers-outline" size={14} color="#F2CA50" />
                    </View>
                    <Text style={[styles.scorecardMetricVal, { color: '#FFFFFF' }]}>
                      {scorecard.totalOrders}
                    </Text>
                    <Text style={styles.scorecardTargetHint}>Orders tracked</Text>
                  </View>
                </View>
              </View>

              {/* 4. REVENUE TREND BAR CHART */}
              <View style={styles.chartCard}>
                <View style={styles.chartHeaderRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.chartTitle}>Revenue Trend</Text>
                    <Text style={styles.chartSubtitle}>
                      {chartData.length > 0
                        ? 'Tap any bar to inspect daily breakdown'
                        : 'No settled payment trend data for this period yet'}
                    </Text>
                  </View>

                  {activeBar && (
                    <View style={styles.selectedDayBadge}>
                      <Text style={styles.selectedDayText}>
                        {activeBar.day}, {activeBar.date}:{' '}
                        <Text style={styles.selectedDayAmount}>
                          ₹{activeBar.revenue.toLocaleString('en-IN')}
                        </Text>
                      </Text>
                    </View>
                  )}
                </View>

                {chartData.length > 0 && (
                  <View style={styles.svgChartWrapper}>
                    <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
                      {[0.25, 0.5, 0.75, 1.0].map((ratio, idx) => {
                        const y = CHART_HEIGHT - ratio * (CHART_HEIGHT - 35) - 20;
                        return (
                          <Line
                            key={idx}
                            x1={0}
                            y1={y}
                            x2={CHART_WIDTH}
                            y2={y}
                            stroke="#26221C"
                            strokeDasharray="4 4"
                            strokeWidth={1}
                          />
                        );
                      })}

                      {chartData.map((item, index) => {
                        const barCount = chartData.length;
                        const slotWidth = CHART_WIDTH / barCount;
                        const barWidth = Math.min(28, Math.max(14, slotWidth * 0.45));
                        const x = index * slotWidth + (slotWidth - barWidth) / 2;

                        const availableHeight = CHART_HEIGHT - 45;
                        const barHeight = Math.max(8, (item.revenue / maxRevenue) * availableHeight);
                        const y = CHART_HEIGHT - barHeight - 22;
                        const isSelected = selectedBarIndex === index;

                        return (
                          <G key={`${item.date}_${index}`} onPress={() => setSelectedBarIndex(index)}>
                            <Rect
                              x={x}
                              y={y}
                              width={barWidth}
                              height={barHeight}
                              rx={6}
                              fill={isSelected ? '#F2CA50' : '#2E2923'}
                            />
                            <SvgText
                              x={x + barWidth / 2}
                              y={CHART_HEIGHT - 4}
                              fontSize="11"
                              fontWeight={isSelected ? '700' : '400'}
                              fontFamily="Urbanist-SemiBold"
                              fill={isSelected ? '#F2CA50' : '#8D8D8D'}
                              textAnchor="middle"
                            >
                              {item.day}
                            </SvgText>
                          </G>
                        );
                      })}
                    </Svg>
                  </View>
                )}
              </View>

              {/* 5. ORDER VOLUME BY TIME OF DAY */}
              <View style={styles.rushCard}>
                <View style={styles.rushHeaderRow}>
                  <View style={styles.rushIconBadge}>
                    <Ionicons name="flame" size={18} color="#F2CA50" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rushTitle}>Order Volume by Time of Day</Text>
                    <Text style={styles.rushSubtitle}>Live order distribution across meal slots</Text>
                  </View>
                </View>

                {[
                  { label: 'Lunch Peak (12:00 PM – 03:30 PM)', ...rushSlots.lunch, color: '#F2CA50' },
                  { label: 'Dinner Rush (07:00 PM – 11:30 PM)', ...rushSlots.dinner, color: '#F2CA50' },
                  { label: 'Evening Snacks (04:00 PM – 06:30 PM)', ...rushSlots.evening, color: '#8D8D8D' },
                ].map((slot) => (
                  <View key={slot.label} style={styles.rushSlotRow}>
                    <View style={styles.rushSlotHeader}>
                      <Text style={styles.rushSlotName}>{slot.label}</Text>
                      <Text style={styles.rushSlotPercent}>
                        {slot.pct}% ({slot.count})
                      </Text>
                    </View>
                    <View style={styles.rushProgressBarBg}>
                      <View
                        style={[
                          styles.rushProgressBarFill,
                          { width: `${Math.min(100, slot.pct)}%`, backgroundColor: slot.color },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>

              {/* 6. TOP PERFORMING DISHES RANKING */}
              <View style={styles.dishesCard}>
                <View style={styles.dishesHeaderRow}>
                  <Text style={styles.dishesTitle}>Top Bestselling Dishes</Text>
                  <TouchableOpacity
                    onPress={() => router.push('/menu-management' as any)}
                    style={styles.manageMenuLink}
                  >
                    <Text style={styles.manageMenuLinkText}>Menu Stock</Text>
                    <Ionicons name="chevron-forward" size={14} color="#F2CA50" />
                  </TouchableOpacity>
                </View>

                {topDishes.length === 0 ? (
                  <Text style={{ color: '#8D8D8D', fontSize: 13, paddingVertical: 12 }}>
                    No dish sales recorded for this period yet.
                  </Text>
                ) : (
                  topDishes.map((dish, index) => {
                    const isLast = index === topDishes.length - 1;
                    return (
                      <View key={dish.id}>
                        <View style={styles.dishRow}>
                          <View style={[styles.rankCircle, dish.rank === 1 && styles.rankCircleGold]}>
                            <Text style={[styles.rankText, dish.rank === 1 && styles.rankTextGold]}>
                              #{dish.rank}
                            </Text>
                          </View>

                          <View style={styles.dishInfoCol}>
                            <Text style={styles.dishNameText} numberOfLines={1}>
                              {dish.name}
                            </Text>
                            <Text style={styles.dishCategoryText}>{dish.portion}</Text>
                          </View>

                          <View style={styles.dishRevenueCol}>
                            <Text style={styles.dishRevenueText}>
                              ₹{dish.revenue.toLocaleString('en-IN')}
                            </Text>
                            <Text style={styles.dishOrdersText}>{dish.orders} ordered</Text>
                          </View>
                        </View>
                        {!isLast && <View style={styles.dishDivider} />}
                      </View>
                    );
                  })
                )}
              </View>

              {/* 7. CUSTOMER LOYALTY & FULFILLMENT */}
              <View style={styles.loyaltyCard}>
                <Text style={styles.loyaltyTitle}>Customer Loyalty & Fulfillment</Text>

                <View style={styles.loyaltyRow}>
                  <View style={styles.loyaltyCol}>
                    <View style={styles.loyaltyMetricHeader}>
                      <Text style={styles.loyaltyLabel}>Repeat Diners</Text>
                      <Text style={styles.loyaltyValueGold}>{customerMetrics.repeatPct}%</Text>
                    </View>
                    <View style={styles.loyaltyBarBg}>
                      <View style={[styles.loyaltyBarFill, { width: `${customerMetrics.repeatPct}%` }]} />
                    </View>
                    <Text style={styles.loyaltySubtext}>
                      {customerMetrics.newPct}% new customers ({customerMetrics.totalCustomers} total)
                    </Text>
                  </View>

                  <View style={styles.loyaltyDivider} />

                  <View style={styles.loyaltyCol}>
                    <View style={styles.loyaltyMetricHeader}>
                      <Text style={styles.loyaltyLabel}>Acceptance</Text>
                      <Text style={[styles.loyaltyValueGold, { color: '#10B981' }]}>
                        {scorecard.acceptanceRate}%
                      </Text>
                    </View>
                    <View style={styles.loyaltyBarBg}>
                      <View
                        style={[
                          styles.loyaltyBarFill,
                          { width: `${Math.min(100, scorecard.acceptanceRate)}%`, backgroundColor: '#10B981' },
                        ]}
                      />
                    </View>
                    <Text style={styles.loyaltySubtext}>
                      {scorecard.cancelledCount} cancelled in {scorecard.period.toLowerCase()}
                    </Text>
                  </View>
                </View>
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0E0C0A',
  },
  safeArea: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#26221C',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerTitleWrapper: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  headerTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 20,
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#A6A6A6',
    marginTop: 1,
  },
  exportReportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2CA50',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexShrink: 0,
  },
  exportReportBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5,
    color: '#0E0C0A',
  },
  scrollContent: {
    flex: 1,
  },
  scrollInner: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  timeRangeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  rangeTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
  },
  rangeTabActive: {
    backgroundColor: 'rgba(242, 202, 80, 0.14)',
    borderColor: '#F2CA50',
  },
  rangeTabText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 12,
    color: '#A6A6A6',
  },
  rangeTabTextActive: {
    fontFamily: 'Urbanist-Bold',
    color: '#F2CA50',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 18,
    padding: 14,
  },
  kpiIconRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  kpiIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#2E2923',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendPillGreen: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 2,
  },
  trendTextGreen: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11,
    color: '#10B981',
  },
  kpiLabel: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#A6A6A6',
  },
  kpiValue: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 20,
    color: '#FFFFFF',
    marginTop: 2,
  },
  scorecardContainer: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  scorecardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  scorecardTitleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scorecardTitleText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15.5,
    color: '#FFFFFF',
  },
  partnerTierPill: {
    backgroundColor: 'rgba(242, 202, 80, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.35)',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  partnerTierText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11,
    color: '#F2CA50',
  },
  scorecardSubtext: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#A6A6A6',
    marginBottom: 14,
  },
  scorecardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  scorecardItem: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#11100E',
    borderWidth: 1,
    borderColor: '#26221C',
    borderRadius: 14,
    padding: 12,
  },
  scorecardItemAlert: {
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  scorecardItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scorecardMetricLabel: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 11.5,
    color: '#A6A6A6',
  },
  scorecardMetricVal: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 20,
    marginTop: 6,
  },
  scorecardTargetHint: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11,
    color: '#8D8D8D',
    marginTop: 2,
  },
  chartCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 10,
  },
  chartTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16,
    color: '#FFFFFF',
  },
  chartSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#A6A6A6',
    marginTop: 2,
  },
  selectedDayBadge: {
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  selectedDayText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#A6A6A6',
  },
  selectedDayAmount: {
    fontFamily: 'Urbanist-Bold',
    color: '#F2CA50',
  },
  svgChartWrapper: {
    alignItems: 'center',
    marginTop: 4,
  },
  rushCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  rushHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  rushIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#2E2923',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rushTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15.5,
    color: '#FFFFFF',
  },
  rushSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#A6A6A6',
  },
  rushSlotRow: {
    marginBottom: 12,
  },
  rushSlotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  rushSlotName: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 12.5,
    color: '#EAE1D4',
    flex: 1,
    paddingRight: 8,
  },
  rushSlotPercent: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
    color: '#F2CA50',
  },
  rushProgressBarBg: {
    height: 6,
    backgroundColor: '#11100E',
    borderRadius: 3,
    overflow: 'hidden',
  },
  rushProgressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  dishesCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  dishesHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dishesTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 16,
    color: '#FFFFFF',
  },
  manageMenuLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  manageMenuLinkText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12.5,
    color: '#F2CA50',
  },
  dishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  rankCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#2E2923',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rankCircleGold: {
    borderColor: '#F2CA50',
    backgroundColor: 'rgba(242, 202, 80, 0.14)',
  },
  rankText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
    color: '#A6A6A6',
  },
  rankTextGold: {
    color: '#F2CA50',
  },
  dishInfoCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  dishNameText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14,
    color: '#FFFFFF',
  },
  dishCategoryText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#A6A6A6',
    marginTop: 2,
  },
  dishRevenueCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  dishRevenueText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14.5,
    color: '#F2CA50',
  },
  dishOrdersText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#8D8D8D',
    marginTop: 1,
  },
  dishDivider: {
    height: 1,
    backgroundColor: '#26221C',
  },
  loyaltyCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
  },
  loyaltyTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15.5,
    color: '#FFFFFF',
    marginBottom: 14,
  },
  loyaltyRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loyaltyCol: {
    flex: 1,
  },
  loyaltyMetricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  loyaltyLabel: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 12,
    color: '#A6A6A6',
  },
  loyaltyValueGold: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15,
    color: '#F2CA50',
  },
  loyaltyBarBg: {
    height: 6,
    backgroundColor: '#11100E',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },
  loyaltyBarFill: {
    height: '100%',
    backgroundColor: '#F2CA50',
    borderRadius: 3,
  },
  loyaltySubtext: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11,
    color: '#8D8D8D',
  },
  loyaltyDivider: {
    width: 1,
    height: 44,
    backgroundColor: '#26221C',
    marginHorizontal: 14,
  },
});
