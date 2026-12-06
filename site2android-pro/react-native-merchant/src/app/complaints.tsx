import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useComplaintStore } from '../state/complaintStore';
import { ComplaintPriority, ComplaintStatus } from '../types/complaint';

const STATUS_TABS: { key: 'ALL' | ComplaintStatus; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'OPEN', label: 'Open' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'RESOLVED', label: 'Resolved' },
];

export default function ComplaintsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const {
    complaints,
    isLoading,
    loadComplaints,
    searchQuery,
    setSearchQuery,
    selectedStatusTab,
    setSelectedStatusTab,
    getActiveComplaintsCount,
    getFilteredComplaints,
    getComplaintStats,
  } = useComplaintStore();

  useEffect(() => {
    loadComplaints();
    const interval = setInterval(() => {
      loadComplaints(undefined, true);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const activeCount = getActiveComplaintsCount();
  const stats = getComplaintStats();
  const filteredList = getFilteredComplaints();

  const formatTimeAgo = (isoString: string) => {
    try {
      const diffMs = Date.now() - new Date(isoString).getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return 'Just Now';
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    } catch {
      return '';
    }
  };

  const getPriorityBadge = (priority: ComplaintPriority) => {
    switch (priority) {
      case 'CRITICAL':
        return { label: 'CRITICAL', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.14)', icon: 'flame' };
      case 'HIGH':
        return { label: 'HIGH', color: '#F97316', bg: 'rgba(249, 115, 22, 0.14)', icon: 'alert-circle' };
      case 'LOW':
        return { label: 'LOW', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.14)', icon: 'information-circle-outline' };
      default:
        return { label: 'MEDIUM', color: '#F2CA50', bg: 'rgba(242, 202, 80, 0.14)', icon: 'time-outline' };
    }
  };

  const getStatusBadge = (status: ComplaintStatus) => {
    switch (status) {
      case 'OPEN':
        return { label: 'Open', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)' };
      case 'IN_PROGRESS':
        return { label: 'In Progress', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.12)' };
      case 'AWAITING_CUSTOMER':
        return { label: 'Awaiting Customer', color: '#F2CA50', bg: 'rgba(242, 202, 80, 0.12)' };
      case 'ESCALATED':
        return { label: 'Escalated', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.16)' };
      case 'RESOLVED':
        return { label: 'Resolved', color: '#10B981', bg: 'rgba(16, 185, 129, 0.12)' };
      case 'REOPENED':
        return { label: 'Reopened', color: '#EC4899', bg: 'rgba(236, 72, 153, 0.14)' };
      default:
        return { label: status, color: '#F2CA50', bg: 'rgba(242, 202, 80, 0.12)' };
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
          <Text style={styles.headerTitle} numberOfLines={1}>Complaints</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>Customer issue resolution</Text>
        </View>

        <View style={[styles.activeCounterPill, activeCount === 0 && styles.activeCounterPillZero]}>
          <View style={[styles.activeDot, activeCount === 0 && styles.activeDotZero]} />
          <Text style={[styles.activeCounterText, activeCount === 0 && styles.activeCounterTextZero]}>
            {activeCount} Active
          </Text>
        </View>
      </View>

      {/* SCROLLABLE CONTENT */}
      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 80 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Compact 3-Stat Summary Strip */}
        <View style={styles.summaryStrip}>
          <View style={styles.summaryStatBox}>
            <Text style={styles.summaryStatLabel}>ACTIVE</Text>
            <Text style={[styles.summaryStatValue, { color: '#F2CA50' }]}>{stats.activeComplaints}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStatBox}>
            <Text style={styles.summaryStatLabel}>RESOLVED</Text>
            <Text style={[styles.summaryStatValue, { color: '#10B981' }]}>{stats.resolvedCount}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStatBox}>
            <Text style={styles.summaryStatLabel}>RATE</Text>
            <Text style={styles.summaryStatValue}>{stats.resolutionRatePercent}%</Text>
          </View>
        </View>

        {/* Repeated Issue Callout (only when present) */}
        {stats.repeatedInsights.length > 0 && (
          <View style={styles.repeatedInsightBox}>
            <View style={styles.insightIconCircle}>
              <Ionicons name="warning-outline" size={16} color="#F2CA50" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.repeatedInsightTitle}>REPEATED ISSUE</Text>
              <Text style={styles.repeatedInsightText} numberOfLines={2}>
                "{stats.repeatedInsights[0].itemName}" • {stats.repeatedInsights[0].primaryReason}
              </Text>
            </View>
          </View>
        )}

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={17} color="#F2CA50" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search order # or customer..."
            placeholderTextColor="#8D8D8D"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color="#8D8D8D" />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Clean Filter Tabs */}
        <View style={styles.statusTabsRow}>
          {STATUS_TABS.map((tab) => {
            const isActive = selectedStatusTab === tab.key;
            const count =
              tab.key === 'ALL'
                ? complaints.length
                : complaints.filter((c) => c.status === tab.key).length;

            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.statusTab, isActive && styles.statusTabActive]}
                onPress={() => setSelectedStatusTab(tab.key)}
                activeOpacity={0.8}
              >
                <Text style={[styles.statusTabText, isActive && styles.statusTabTextActive]}>
                  {tab.label} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Complaints List / Empty State */}
        {isLoading && complaints.length === 0 ? (
          <View style={styles.emptyStateContainer}>
            <ActivityIndicator size="large" color="#F2CA50" />
          </View>
        ) : filteredList.length === 0 ? (
          <View style={styles.emptyStateContainer}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="checkmark-done-circle" size={40} color="#10B981" />
            </View>
            <Text style={styles.emptyStateTitle}>You're All Clear!</Text>
            <Text style={styles.emptyStateSubtitle}>
              {selectedStatusTab === 'ALL'
                ? 'No customer complaints found. All orders are running smoothly!'
                : `No complaints in ${selectedStatusTab.replace('_', ' ')} status.`}
            </Text>
          </View>
        ) : (
          filteredList.map((complaint) => {
            const priorityBadge = getPriorityBadge(complaint.priority);
            const statusBadge = getStatusBadge(complaint.status);
            const isUnresolved = complaint.status !== 'RESOLVED';

            return (
              <TouchableOpacity
                key={complaint.id}
                style={[styles.complaintCard, isUnresolved && styles.complaintCardUnresolved]}
                onPress={() => router.push(`/complaint-details?id=${complaint.id}`)}
                activeOpacity={0.85}
              >
                {/* Card Header */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.customerRow}>
                    {complaint.customerAvatar ? (
                      <Image source={{ uri: complaint.customerAvatar }} style={styles.customerAvatar} />
                    ) : (
                      <View style={styles.customerAvatarPlaceholder}>
                        <Text style={styles.customerInitials}>
                          {complaint.customerName.charAt(0)}
                        </Text>
                      </View>
                    )}
                    <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                      <Text style={styles.customerNameText} numberOfLines={1}>
                        {complaint.customerName}
                      </Text>
                      <Text style={styles.orderNumberText} numberOfLines={1}>
                        {complaint.orderNumber} • ₹{complaint.orderAmount}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.priorityPill, { backgroundColor: priorityBadge.bg }]}>
                    <Ionicons name={priorityBadge.icon as any} size={11} color={priorityBadge.color} />
                    <Text style={[styles.priorityPillText, { color: priorityBadge.color }]}>
                      {priorityBadge.label}
                    </Text>
                  </View>
                </View>

                {/* Category & Reason */}
                <View style={styles.reasonBadgeRow}>
                  <View style={styles.categoryTag}>
                    <Text style={styles.categoryTagText}>{complaint.categoryLabel}</Text>
                  </View>
                  <Text style={styles.reasonTitleText} numberOfLines={1}>
                    {complaint.reason}
                  </Text>
                </View>

                {/* Description Snippet */}
                <Text style={styles.descriptionSnippet} numberOfLines={2}>
                  "{complaint.description}"
                </Text>

                {/* Divider */}
                <View style={styles.cardDivider} />

                {/* Card Footer */}
                <View style={styles.cardFooterRow}>
                  <View style={styles.statusWithTime}>
                    <View style={[styles.statusPill, { backgroundColor: statusBadge.bg }]}>
                      <View style={[styles.statusDot, { backgroundColor: statusBadge.color }]} />
                      <Text style={[styles.statusPillText, { color: statusBadge.color }]}>
                        {statusBadge.label}
                      </Text>
                    </View>
                    <Text style={styles.timeAgoText}>{formatTimeAgo(complaint.createdAt)}</Text>
                  </View>

                  <View style={styles.viewActionBtn}>
                    <Text style={styles.viewActionBtnText}>Resolve</Text>
                    <Ionicons name="chevron-forward" size={14} color="#F2CA50" />
                  </View>
                </View>
              </TouchableOpacity>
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
    paddingRight: 8,
  },
  headerTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#A6A6A6',
    marginTop: 1,
  },
  activeCounterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
    flexShrink: 0,
  },
  activeCounterPillZero: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EF4444',
  },
  activeDotZero: {
    backgroundColor: '#10B981',
  },
  activeCounterText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11.5,
    fontWeight: '700',
    color: '#EF4444',
  },
  activeCounterTextZero: {
    color: '#10B981',
  },

  mainScroll: {
    flex: 1,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 14,
  },
  summaryStatBox: {
    flex: 1,
    alignItems: 'center',
  },
  summaryStatLabel: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10,
    color: '#8D8D8D',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  summaryStatValue: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 17,
    fontWeight: '700',
    color: '#EAE1D4',
  },
  summaryDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#26221C',
  },

  repeatedInsightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderLeftWidth: 3,
    borderLeftColor: '#F2CA50',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  insightIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1F1C17',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  repeatedInsightTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10,
    fontWeight: '700',
    color: '#F2CA50',
    letterSpacing: 0.8,
  },
  repeatedInsightText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12.5,
    color: '#EAE1D4',
    marginTop: 2,
  },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141210',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Urbanist-Regular',
    fontSize: 13.5,
    color: '#FFFFFF',
    marginLeft: 8,
  },
  statusTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  statusTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
  },
  statusTabActive: {
    backgroundColor: 'rgba(242, 202, 80, 0.14)',
    borderColor: '#F2CA50',
  },
  statusTabText: {
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 12,
    color: '#A6A6A6',
  },
  statusTabTextActive: {
    fontFamily: 'Urbanist-Bold',
    fontWeight: '700',
    color: '#F2CA50',
  },

  emptyStateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    paddingHorizontal: 20,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyStateTitle: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyStateSubtitle: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 13,
    color: '#A6A6A6',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },

  complaintCard: {
    backgroundColor: '#191715',
    borderWidth: 1,
    borderColor: '#2E2923',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  complaintCardUnresolved: {
    borderColor: 'rgba(242, 202, 80, 0.35)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  customerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  customerAvatarPlaceholder: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1F1C17',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  customerInitials: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 15,
    fontWeight: '700',
    color: '#F2CA50',
  },
  customerNameText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  orderNumberText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12,
    color: '#A6A6A6',
    marginTop: 1,
  },
  priorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
    flexShrink: 0,
  },
  priorityPillText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10,
    fontWeight: '700',
  },

  reasonBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  categoryTag: {
    backgroundColor: 'rgba(242, 202, 80, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexShrink: 0,
  },
  categoryTagText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 10.5,
    fontWeight: '700',
    color: '#F2CA50',
  },
  reasonTitleText: {
    flex: 1,
    fontFamily: 'Urbanist-SemiBold',
    fontSize: 13,
    fontWeight: '600',
    color: '#EAE1D4',
  },
  descriptionSnippet: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 12.5,
    color: '#A6A6A6',
    marginTop: 8,
    lineHeight: 18,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#26221C',
    marginVertical: 12,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusWithTime: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 11,
    fontWeight: '700',
  },
  timeAgoText: {
    fontFamily: 'Urbanist-Regular',
    fontSize: 11.5,
    color: '#8D8D8D',
  },
  viewActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(242, 202, 80, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(242, 202, 80, 0.35)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  viewActionBtnText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 12,
    fontWeight: '700',
    color: '#F2CA50',
  },
});
