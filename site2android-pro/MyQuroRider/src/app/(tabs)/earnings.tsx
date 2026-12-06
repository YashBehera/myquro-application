import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRider } from '../../context/RiderContext';
import { BACKEND_URL } from '../../config';

interface WeeklyTripItem {
  id: string;
  restaurantName: string;
  distanceKm: number;
  riderEarning: number;
  deliveredAt?: string;
}

function formatWeekRange(weekOffset: number): string {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = (day + 6) % 7;
  const mon = new Date(now);
  mon.setDate(now.getDate() - diffToMonday + weekOffset * 7);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(mon.getDate()).padStart(2, '0')} ${months[mon.getMonth()]} – ${String(sun.getDate()).padStart(2, '0')} ${months[sun.getMonth()]}`;
}

export default function EarningsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [weekOffset, setWeekOffset] = useState(0);
  const selectedWeek = useMemo(() => formatWeekRange(weekOffset), [weekOffset]);
  const { weeklyEarnings, driverProfile, tripHistory, sessionToken } = useRider();
  const hasBankDetails = Boolean(driverProfile?.bankAccount);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [fetchedWeekEarnings, setFetchedWeekEarnings] = useState<number | null>(null);
  const [fetchedTrips, setFetchedTrips] = useState<WeeklyTripItem[] | null>(null);

  const loadWeeklyHistory = useCallback(async (offset: number) => {
    if (!sessionToken) return;
    setHistoryLoading(true);
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/delivery/rider/earnings-history?weekOffset=${offset}`,
        { headers: { Authorization: `Bearer ${sessionToken}` } }
      );
      if (res.ok) {
        const data = await res.json();
        setFetchedWeekEarnings(Number(data.weekEarnings || 0));
        setFetchedTrips(Array.isArray(data.trips) ? data.trips : []);
      } else {
        setFetchedWeekEarnings(null);
        setFetchedTrips(null);
      }
    } catch {
      setFetchedWeekEarnings(null);
      setFetchedTrips(null);
    } finally {
      setHistoryLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void loadWeeklyHistory(weekOffset);
  }, [weekOffset, loadWeeklyHistory]);

  const displayWeeklyEarnings =
    fetchedWeekEarnings !== null
      ? fetchedWeekEarnings
      : weekOffset === 0
      ? Number(weeklyEarnings || 0)
      : 0;

  const displayTrips: WeeklyTripItem[] = useMemo(() => {
    if (fetchedTrips !== null) return fetchedTrips;
    if (weekOffset === 0) {
      return tripHistory.map((t) => ({
        id: t.id,
        restaurantName: t.pickupAddress?.split(',')[0] || 'Delivery Trip',
        distanceKm: Number(t.distanceKm || 0),
        riderEarning: Number(t.riderEarning || 0),
      }));
    }
    return [];
  }, [fetchedTrips, weekOffset, tripHistory]);

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 12) }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0E0C0A" translucent />

      {/* SCROLLABLE EARNINGS CONTENT */}
      <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 1. ADD BANK DETAILS CARD (Only shown if bank account is not yet configured) */}
        {!hasBankDetails && (
          <View style={styles.addBankCard}>
            <View style={styles.addBankTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.addBankTitle}>Add Bank details</Text>
                <Text style={styles.addBankSubtext}>to unlock earnings</Text>
              </View>

              <Image
                source={require('../../../assets/images/image copy 3.png')}
                style={styles.addBankGraphic}
                resizeMode="contain"
              />
            </View>

            <TouchableOpacity
              onPress={() => router.push('/bank-details')}
              style={styles.addNowBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.addNowBtnText}>Add now</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 2. WEEKLY DATE RANGE SELECTOR & EARNINGS HEADER */}
        <View style={styles.weeklyHeaderSection}>
          {/* Date Selector Row */}
          <View style={styles.dateSelectorRow}>
            <TouchableOpacity
              onPress={() => setWeekOffset((w) => w - 1)}
              style={styles.dateChevronBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="chevron-back" size={16} color="#F2CA50" />
            </TouchableOpacity>

            <Text style={styles.dateRangeText}>{selectedWeek}</Text>

            <TouchableOpacity
              onPress={() => setWeekOffset((w) => Math.min(0, w + 1))}
              disabled={weekOffset === 0}
              style={[styles.dateChevronBtn, weekOffset === 0 && { opacity: 0.4 }]}
              activeOpacity={0.8}
            >
              <Ionicons name="chevron-forward" size={16} color="#F2CA50" />
            </TouchableOpacity>
          </View>

          {/* Amount & Lock Badge */}
          <View style={styles.earningsAmountRow}>
            <Text style={styles.earningsAmountText}>
              ₹{displayWeeklyEarnings.toFixed(2)}
            </Text>
            {!hasBankDetails && (
              <Image
                source={require('../../../assets/images/3d_gold_lock_icon.png')}
                style={styles.goldLockImage}
                resizeMode="contain"
              />
            )}
          </View>

          {/* Subtitle Label */}
          <Text style={styles.weeklyEarningsSubLabel}>YOUR WEEKLY EARNINGS</Text>
        </View>

        {/* 3. OFFER ZONE & PAYOUTS CARDS ROW */}
        <View style={styles.twoCardsRow}>
          {/* Left Card: Ways to Earn */}
          <TouchableOpacity
            onPress={() => router.push('/ways-to-earn')}
            style={styles.quickCard}
            activeOpacity={0.85}
          >
            <View style={styles.quickCardLeft}>
              <Image
                source={require('../../../assets/images/image copy.png')}
                style={styles.quickCardIcon}
                resizeMode="contain"
              />
              <Text style={styles.quickCardTitle}>Offer zone</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#F2CA50" />
          </TouchableOpacity>

          {/* Right Card: Payouts */}
          <TouchableOpacity
            onPress={() => router.push('/payouts')}
            style={styles.quickCard}
            activeOpacity={0.85}
          >
            <View style={styles.quickCardLeft}>
              <Image
                source={require('../../../assets/images/image copy 2.png')}
                style={styles.quickCardIcon}
                resizeMode="contain"
              />
              <Text style={styles.quickCardTitle}>Payouts</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#F2CA50" />
          </TouchableOpacity>
        </View>

        {/* 4. WEEKLY EARNINGS HISTORY CARD */}
        <View style={styles.historyCard}>
          <View style={styles.historyHeaderRow}>
            <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
              <Text style={styles.historySectionHeader}>WEEKLY EARNINGS HISTORY</Text>
              <Text style={styles.historySubHeader} numberOfLines={1}>
                {selectedWeek} • {displayTrips.length} {displayTrips.length === 1 ? 'trip' : 'trips'}
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => router.push('/payouts')}
              style={styles.allDetailsBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.allDetailsBtnText}>All Details</Text>
              <Ionicons name="chevron-forward" size={13} color="#F2CA50" />
            </TouchableOpacity>
          </View>

          {historyLoading ? (
            <View style={{ paddingVertical: 32, alignItems: 'center', gap: 8 }}>
              <ActivityIndicator size="small" color="#F2CA50" />
              <Text style={{ color: '#A6A6A6', fontSize: 12, fontFamily: 'Urbanist-Regular' }}>
                Loading weekly trips...
              </Text>
            </View>
          ) : displayTrips.length > 0 ? (
            <>
              {/* Weekly Summary Strip */}
              <View style={styles.summaryStrip}>
                <View style={styles.summaryStatBox}>
                  <Text style={styles.summaryStatLabel}>TRIPS</Text>
                  <Text style={styles.summaryStatValue}>{displayTrips.length}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryStatBox}>
                  <Text style={styles.summaryStatLabel}>DISTANCE</Text>
                  <Text style={styles.summaryStatValue}>
                    {displayTrips.reduce((s, t) => s + Number(t.distanceKm || 0), 0).toFixed(1)} km
                  </Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryStatBox}>
                  <Text style={styles.summaryStatLabel}>AVG / TRIP</Text>
                  <Text style={[styles.summaryStatValue, { color: '#10B981' }]}>
                    ₹{(displayWeeklyEarnings / displayTrips.length).toFixed(0)}
                  </Text>
                </View>
              </View>

              {/* Trip Rows */}
              <View style={{ marginTop: 12 }}>
                {displayTrips.map((trip, idx) => {
                  const isLast = idx === displayTrips.length - 1;
                  const dateLabel = trip.deliveredAt
                    ? new Date(trip.deliveredAt).toLocaleDateString([], { day: 'numeric', month: 'short' })
                    : '';
                  const timeLabel = trip.deliveredAt
                    ? new Date(trip.deliveredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : '';

                  return (
                    <View
                      key={trip.id}
                      style={[styles.tripHistoryRow, !isLast && styles.tripHistoryRowBorder]}
                    >
                      <View style={styles.tripIconBadge}>
                        <Ionicons name="checkmark-done" size={16} color="#10B981" />
                      </View>

                      <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                        <Text style={styles.tripRestaurantText} numberOfLines={1}>
                          {trip.restaurantName}
                        </Text>
                        <View style={styles.tripMetaRow}>
                          <Ionicons name="navigate-outline" size={11} color="#8D8D8D" />
                          <Text style={styles.tripMetaText} numberOfLines={1}>
                            {trip.distanceKm ? `${Number(trip.distanceKm).toFixed(1)} km` : 'Delivered'}
                            {dateLabel ? ` • ${dateLabel}` : ''}
                            {timeLabel ? `, ${timeLabel}` : ''}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.tripEarningPill}>
                        <Text style={styles.tripEarningText}>
                          +₹{Number(trip.riderEarning || 0).toFixed(2)}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </>
          ) : (
            <View style={styles.emptyStateSection}>
              <Image
                source={require('../../../assets/images/image copy 4.png')}
                style={styles.firstOrderGraphic}
                resizeMode="contain"
              />

              <Text style={styles.letsDeliverTitle}>
                {weekOffset === 0 ? 'Let’s deliver' : 'No completed trips'}
              </Text>
              <Text style={styles.letsDeliverSubtext}>
                {weekOffset === 0 ? 'your next order of the week!' : `in ${selectedWeek}`}
              </Text>
            </View>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0E0C0A',
  },
  topNoticeBar: {
    paddingVertical: 9,
    backgroundColor: '#0E0C0A',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#1A1815',
  },
  topNoticeText: {
    fontSize: 14,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  addBankCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#F2CA50',
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
  },
  addBankTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  addBankTitle: {
    fontSize: 19,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
  },
  addBankSubtext: {
    fontSize: 13,
    fontFamily: 'Urbanist-Regular',
    fontWeight: '400',
    color: '#A6A6A6',
    marginTop: 2,
  },
  addBankGraphic: {
    width: 60,
    height: 44,
  },
  addNowBtn: {
    backgroundColor: '#F2CA50',
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addNowBtnText: {
    fontSize: 16,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#000000',
  },
  weeklyHeaderSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  dateSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 10,
  },
  dateChevronBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1E1B18',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dateRangeText: {
    fontSize: 14,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  earningsAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  earningsAmountText: {
    fontSize: 40,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  goldLockImage: {
    width: 28,
    height: 32,
  },
  weeklyEarningsSubLabel: {
    fontSize: 10,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#A6A6A6',
    letterSpacing: 1.5,
  },
  twoCardsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  quickCard: {
    flex: 1,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickCardIcon: {
    width: 28,
    height: 28,
  },
  quickCardTitle: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  historyCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  historySectionHeader: {
    fontSize: 11,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 0.8,
  },
  historySubHeader: {
    fontSize: 12,
    fontFamily: 'Urbanist-Regular',
    color: '#A6A6A6',
    marginTop: 2,
  },
  allDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.5)',
    backgroundColor: 'rgba(242, 202, 80, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexShrink: 0,
  },
  allDetailsBtnText: {
    fontSize: 12,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#11100E',
    borderWidth: 1,
    borderColor: '#26221C',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  summaryStatBox: {
    flex: 1,
    alignItems: 'center',
  },
  summaryStatLabel: {
    fontSize: 10,
    fontFamily: 'Urbanist-Bold',
    color: '#8D8D8D',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  summaryStatValue: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  summaryDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#26221C',
  },
  tripHistoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 10,
  },
  tripHistoryRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#26221C',
  },
  tripIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.28)',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  tripRestaurantText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '600',
  },
  tripMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  tripMetaText: {
    color: '#8D8D8D',
    fontSize: 12,
    fontFamily: 'Urbanist-Regular',
    flexShrink: 1,
  },
  tripEarningPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    flexShrink: 0,
  },
  tripEarningText: {
    color: '#10B981',
    fontSize: 13,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
  },
  emptyStateSection: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  firstOrderGraphic: {
    width: 200,
    height: 125,
    marginBottom: 14,
  },
  letsDeliverTitle: {
    fontSize: 24,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
    marginBottom: 3,
    textAlign: 'center',
  },
  letsDeliverSubtext: {
    fontSize: 15,
    fontFamily: 'Urbanist-Regular',
    fontWeight: '400',
    color: '#A6A6A6',
    textAlign: 'center',
  },
});
