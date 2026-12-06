import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRider } from '../context/RiderContext';
import { BACKEND_URL } from '../config';

function formatWeekLabel(weekOffset: number): string {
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

export default function PayoutsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { sessionToken, weeklyEarnings, walletBalance, driverProfile, cashoutBalance } = useRider();
  const [weekOffset, setWeekOffset] = useState(0);
  const selectedWeek = useMemo(() => formatWeekLabel(weekOffset), [weekOffset]);
  const [cashInHand, setCashInHand] = useState<number>(0);
  const [cashLimit, setCashLimit] = useState<number>(0);
  const [bankPayouts, setBankPayouts] = useState<any[]>([]);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [payoutFeedback, setPayoutFeedback] = useState<string | null>(null);

  const loadPayoutData = () => {
    if (!sessionToken) return;
    fetch(`${BACKEND_URL}/api/delivery/rider/floating-cash`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setCashInHand(Number(data.currentBalance ?? data.pendingSettlement ?? 0));
          setCashLimit(Number(data.cashLimit ?? 0));
        }
      })
      .catch(() => {});

    fetch(`${BACKEND_URL}/api/delivery/rider/payouts`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.payouts)) {
          setBankPayouts(data.payouts);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadPayoutData();
  }, [sessionToken]);

  const handleWithdrawToBank = async () => {
    if (!driverProfile?.bankAccount) {
      router.push('/add-bank-account');
      return;
    }
    setPayoutFeedback(null);
    setIsWithdrawing(true);
    const res = await cashoutBalance();
    setIsWithdrawing(false);
    setPayoutFeedback(res.message || (res.success ? 'Withdrawal initiated.' : 'Unable to withdraw.'));
    if (res.success) {
      loadPayoutData();
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/earnings');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 12) }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0E0C0A" translucent />

      {/* TOP HEADER BAR */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payouts</Text>
      </View>

      {/* SCROLLABLE PAYOUTS CONTENT */}
      <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* WEEKLY DATE RANGE SELECTOR */}
        <View style={styles.dateSelectorRow}>
          <TouchableOpacity onPress={() => setWeekOffset((w) => w - 1)} style={styles.dateChevronBtn} activeOpacity={0.8}>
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

        {/* WITHDRAWABLE BANK PAYOUT CARD */}
        <View style={{ backgroundColor: '#171411', borderRadius: 16, borderWidth: 1, borderColor: '#2E2922', padding: 16, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <View>
              <Text style={{ color: '#9CA3AF', fontSize: 11, fontFamily: 'Urbanist-Bold', letterSpacing: 0.6 }}>WITHDRAWABLE EARNINGS</Text>
              <Text style={{ color: '#F2CA50', fontSize: 26, fontFamily: 'Urbanist-Bold', marginTop: 2 }}>
                ₹{Number(walletBalance || 0).toLocaleString('en-IN')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleWithdrawToBank}
              disabled={isWithdrawing}
              activeOpacity={0.85}
              style={{ backgroundColor: '#F2CA50', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, opacity: isWithdrawing ? 0.6 : 1 }}
            >
              <Text style={{ color: '#000000', fontSize: 13, fontFamily: 'Urbanist-Bold' }}>
                {isWithdrawing ? 'Processing...' : driverProfile?.bankAccount ? 'Withdraw to Bank' : 'Add Bank'}
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={{ color: '#D1D5DB', fontSize: 12 }}>
            {driverProfile?.bankAccount
              ? `Bank: ••••${String(driverProfile.bankAccount).slice(-4)} (${driverProfile.bankIfsc || 'IFSC verified'})`
              : 'Link your bank account to receive instant IMPS payouts (min ₹100).'}
          </Text>
          {payoutFeedback ? (
            <Text style={{ color: '#F2CA50', fontSize: 12, marginTop: 8 }}>{payoutFeedback}</Text>
          ) : null}
          {bankPayouts.length > 0 && (
            <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#2A2620', paddingTop: 10, gap: 6 }}>
              {bankPayouts.slice(0, 3).map((p) => (
                <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: '#D1D5DB', fontSize: 12 }}>
                    ₹{Number(p.amount).toLocaleString('en-IN')} • {String(p.status || 'processing').toUpperCase()}
                  </Text>
                  <Text style={{ color: '#8D8D8D', fontSize: 11 }}>{p.utr || p.id}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* CASH LIMIT HEADER PILL */}
        <View style={styles.limitPillContainer}>
          <View style={styles.limitPillBox}>
            <Text style={styles.limitPillLabel}>
              Available cash limit : <Text style={styles.limitPillValue}>₹{Math.max(0, cashLimit - cashInHand).toLocaleString('en-IN')}</Text>
            </Text>
          </View>
        </View>

        {/* 1. CASH LEFT WITH YOU CARD */}
        <View style={styles.cashCard}>
          {/* Top Cash Graphic */}
          <View style={styles.cashGraphicRow}>
            <Image
              source={require('../../assets/images/image copy 2.png')}
              style={styles.cashGraphicImage}
              resizeMode="contain"
            />
          </View>

          {/* Cash Left Label & Amount */}
          <Text style={styles.cashLeftLabel}>CASH LEFT WITH YOU</Text>
          <Text style={styles.cashLeftAmountText}>₹{cashInHand.toLocaleString('en-IN')}</Text>

          {/* Divider Line */}
          <View style={styles.cardDividerLine} />

          {/* Golden Deposit Now Button */}
          <TouchableOpacity onPress={() => router.push('/floating-cash')} style={styles.depositBtn} activeOpacity={0.85}>
            <Text style={styles.depositBtnText}>Deposit now</Text>
          </TouchableOpacity>
        </View>

        {/* 2. BANK TRANSFERS SUMMARY CARD */}
        <View style={styles.noTransfersCard}>
          <View style={styles.noTransfersTextGroup}>
            <Text style={styles.noTransfersDateLabel}>{selectedWeek}</Text>
            <Text style={styles.noTransfersNoticeText}>
              {weekOffset === 0 && weeklyEarnings > 0
                ? `Current week earnings: ₹${Number(weeklyEarnings).toFixed(2)}`
                : 'No bank transfers this week'}
            </Text>
          </View>

          <Image
            source={require('../../assets/images/3d_cash_padlock.png')}
            style={styles.cashPadlockImage}
            resizeMode="contain"
          />
        </View>

        {/* 3. HAVEN'T SEEN YOU MASCOT EMPTY STATE SECTION */}
        <View style={styles.mascotEmptyStateSection}>
          {/* Speech Bubble */}
          <View style={styles.speechBubbleContainer}>
            <Text style={styles.speechTitleText}>Haven’t seen you</Text>
            <Text style={styles.speechSubtext}>this week!</Text>
            {/* Sparkle Icon */}
            <Ionicons name="sparkles" size={14} color="#F2CA50" style={styles.sparkleIcon} />
          </View>

          {/* Delivery Dost Mascot Portrait */}
          <Image
            source={require('../../assets/images/delivery_dost_mascot_portrait.png')}
            style={styles.mascotPortraitImage}
            resizeMode="contain"
          />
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 16,
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  dateSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 20,
  },
  dateChevronBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1E1B18',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dateRangeText: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  limitPillContainer: {
    alignItems: 'center',
    marginBottom: -1,
    zIndex: 10,
  },
  limitPillBox: {
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#F2CA50',
    borderBottomWidth: 0,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  limitPillLabel: {
    fontSize: 13,
    fontFamily: 'Urbanist-Regular',
    fontWeight: '400',
    color: '#FFFFFF',
  },
  limitPillValue: {
    fontSize: 14,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
  },
  cashCard: {
    backgroundColor: '#161412',
    borderWidth: 1,
    borderColor: '#F2CA50',
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
  },
  cashGraphicRow: {
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  cashGraphicImage: {
    width: 70,
    height: 55,
  },
  cashLeftLabel: {
    fontSize: 11,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#A6A6A6',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  cashLeftAmountText: {
    fontSize: 42,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
    marginBottom: 14,
  },
  cardDividerLine: {
    height: 1,
    backgroundColor: '#2A2620',
    marginBottom: 16,
  },
  audioControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 18,
  },
  audioPlayBtn: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sliderTrackLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#3A352F',
    justifyContent: 'center',
    position: 'relative',
  },
  sliderHandleDot: {
    position: 'absolute',
    left: '15%',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#F2CA50',
  },
  translatePill: {
    backgroundColor: '#1E1B18',
    borderWidth: 1,
    borderColor: '#F2CA50',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  translatePillText: {
    fontSize: 13,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#EAE1D4',
  },
  depositBtn: {
    backgroundColor: '#F2CA50',
    height: 50,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  depositBtnText: {
    fontSize: 17,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#000000',
  },
  noTransfersCard: {
    backgroundColor: '#161412',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  noTransfersTextGroup: {
    flex: 1,
  },
  noTransfersDateLabel: {
    fontSize: 13,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
    marginBottom: 4,
  },
  noTransfersNoticeText: {
    fontSize: 15,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cashPadlockImage: {
    width: 65,
    height: 50,
  },
  mascotEmptyStateSection: {
    alignItems: 'center',
    position: 'relative',
    marginTop: 10,
  },
  speechBubbleContainer: {
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#F2CA50',
    borderRadius: 36,
    paddingHorizontal: 36,
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
    width: '94%',
    position: 'relative',
    marginBottom: -16,
    zIndex: 10,
  },
  speechTitleText: {
    fontSize: 26,
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  speechSubtext: {
    fontSize: 18,
    fontFamily: 'Urbanist-Regular',
    fontWeight: '400',
    color: '#A6A6A6',
  },
  sparkleIcon: {
    position: 'absolute',
    bottom: -6,
    right: 40,
  },
  mascotPortraitImage: {
    width: '100%',
    height: 260,
  },
});
