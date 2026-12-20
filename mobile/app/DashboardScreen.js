import React, { useState, useCallback, useRef } from 'react';
import { StyleSheet, Text, View, ActivityIndicator, RefreshControl, TouchableOpacity, Animated, ScrollView, Dimensions, Easing } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context'; // 🌟 SAFE AREA ENFORCED
import { useAuth } from '../src/context/AuthContext';
import { colors, spacing, radii } from '../src/theme';

const { width } = Dimensions.get('window');
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function DashboardScreen() {
  const { api } = useAuth();
  const [report, setReport] = useState({ 
    summary: {}, 
    low_stock_items: [], 
    recent_movements: [], 
    tools_held: [] 
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  
  // Base Layout Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const cardAnimations = useRef([...Array(5)].map(() => new Animated.Value(0.5))).current;

  // Trim-Path Animation Values
  const inStockProgress = useRef(new Animated.Value(0)).current;
  const lowStockProgress = useRef(new Animated.Value(0)).current;

  // Local state to display counting numbers
  const [displayInStock, setDisplayInStock] = useState(0);
  const [displayLowStock, setDisplayLowStock] = useState(0);

  const fetchDashboardData = useCallback(async () => {
    try {
      setError(null);
      const data = await api.getDashboardReport();
      
      const summary = data?.summary || {};
      setReport({
        summary,
        low_stock_items: data?.low_stock_items || [],
        recent_movements: data?.recent_movements || [],
        tools_held: data?.tools_held || []
      });

      const rawTotal = Number(summary.total_items) || 0;
      const rawLowStock = Number(summary.low_stock_alerts) || 0;
      const rawInStock = Math.max(0, rawTotal - rawLowStock);

      // Reset animations for rewrite effect on reload
      inStockProgress.setValue(0);
      lowStockProgress.setValue(0);
      setDisplayInStock(0);
      setDisplayLowStock(0);

      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, friction: 8, tension: 40, useNativeDriver: true }),
        
        Animated.timing(inStockProgress, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(lowStockProgress, {
          toValue: 1,
          duration: 1200,
          delay: 200, 
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        })
      ]).start();

      inStockProgress.addListener(({ value }) => {
        setDisplayInStock(Math.round(value * rawInStock));
      });
      lowStockProgress.addListener(({ value }) => {
        setDisplayLowStock(Math.round(value * rawLowStock));
      });

      cardAnimations.forEach((anim, index) => {
        Animated.delay(index * 150).start(() => {
          Animated.spring(anim, {
            toValue: 1,
            friction: 6,
            tension: 50,
            useNativeDriver: true,
          }).start();
        });
      });
    } catch (err) {
      console.error('Dashboard fetch error:', err);
      setError(err.message || 'Failed to load dashboard data');
      setReport({ summary: {}, low_stock_items: [], recent_movements: [], tools_held: [] });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]); 

  useFocusEffect(
    useCallback(() => {
      fetchDashboardData();
      return () => {
        fadeAnim.setValue(0);
        slideAnim.setValue(20);
        scaleAnim.setValue(0.95);
        cardAnimations.forEach(anim => anim.setValue(0.5));
        inStockProgress.removeAllListeners();
        lowStockProgress.removeAllListeners();
      };
    }, [fetchDashboardData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchDashboardData();
  };

  const activeToolLocks = report.tools_held || [];

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centerContainer]} edges={['top', 'bottom']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading dashboard analytics...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ========================================================
  // 📐 GEOMETRIC & MATH COMPUTATIONS FOR SVG TRIMS
  // ========================================================
  const rawTotal = Number(report?.summary?.total_items) || 0;
  const rawLowStock = Number(report?.summary?.low_stock_alerts) || 0;
  const rawInStock = Math.max(0, rawTotal - rawLowStock);

  const radiusOuter = 75;
  const radiusInner = 55;
  const strokeWidth = 12;
  const svgSize = 180;
  const centerPoint = svgSize / 2;

  const circumferenceOuter = 2 * Math.PI * radiusOuter;
  const circumferenceInner = 2 * Math.PI * radiusInner;

  const inStockRatio = rawTotal > 0 ? rawInStock / rawTotal : 0;
  const lowStockRatio = rawTotal > 0 ? rawLowStock / rawTotal : 0;

  const finalOuterOffset = circumferenceOuter - (circumferenceOuter * inStockRatio);
  const finalInnerOffset = circumferenceInner - (circumferenceInner * lowStockRatio);

  const strokeDashoffsetOuter = inStockProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [circumferenceOuter, finalOuterOffset],
  });

  const strokeDashoffsetInner = lowStockProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [circumferenceInner, finalInnerOffset],
  });

  const criticalCount = report.low_stock_items?.length || 0;
  const hasCriticalItems = criticalCount > 0;

  return (
    // 🌟 SafeAreaView used here with 'top' edge to cleanly shield the layout from status bars/notches
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
        showsVerticalScrollIndicator={false}
      >
        <Animated.View 
          style={[
            styles.content,
            {
              opacity: fadeAnim,
              transform: [
                { translateY: slideAnim },
                { scale: scaleAnim }
              ],
            }
          ]}
        >
          {/* Header */}
          <Animated.View 
            style={[
              styles.headerSection,
              {
                opacity: cardAnimations[0],
                transform: [{ scale: cardAnimations[0] }],
              }
            ]}
          >
            <Text style={styles.headerTitle}>System Dashboard</Text>
            <Text style={styles.headerSubtitle}>Overview of inventory and system activity</Text>
          </Animated.View>

          {error && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={20} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={fetchDashboardData}>
                <Ionicons name="refresh" size={18} color={colors.primary} />
              </TouchableOpacity>
            </View>
          )}

          {/* Low Stock Alerts */}
          {hasCriticalItems && (
            <Animated.View 
              style={[
                styles.alertContainer,
                {
                  opacity: cardAnimations[1],
                  transform: [{ scale: cardAnimations[1] }],
                }
              ]}
            >
              <View style={styles.alertHeaderRow}>
                <Ionicons name="alert-circle" size={20} color={colors.rose700} />
                <Text style={styles.alertTitle}>Low Stock Alerts</Text>
              </View>
              <View style={styles.alertGrid}>
                {report.low_stock_items.slice(0, 6).map((item) => (
                  <View key={item.id} style={styles.alertItem}>
                    <View style={styles.alertItemLeft}>
                      <Text style={styles.alertItemName}>{item.name}</Text>
                      <Text style={styles.alertItemPart}>{item.part_number || 'N/A'}</Text>
                    </View>
                    <View style={[
                      styles.alertBadge,
                      item.quantity === 0 ? styles.alertBadgeDanger : styles.alertBadgeWarning
                    ]}>
                      <Text style={styles.alertBadgeText}>{item.quantity} left</Text>
                    </View>
                  </View>
                ))}
              </View>
            </Animated.View>
          )}

          {/* Main Grid */}
          <View style={styles.mainGrid}>
            {/* Left Column */}
            <View style={styles.leftColumn}>
              
              {/* Inventory Breakdown Card */}
              <Animated.View 
                style={[
                  styles.chartCard,
                  {
                    opacity: cardAnimations[2],
                    transform: [{ scale: cardAnimations[2] }],
                  }
                ]}
              >
                <Text style={styles.cardTitle}>Inventory Breakdown</Text>
                
                <View style={styles.chartContainer}>
                  <View style={styles.svgWrapper}>
                    <Svg width={svgSize} height={svgSize} style={styles.svgRotate}>
                      {/* Outer Gray Track */}
                      <Circle
                        cx={centerPoint}
                        cy={centerPoint}
                        r={radiusOuter}
                        stroke={colors.background}
                        strokeWidth={strokeWidth}
                        fill="transparent"
                      />
                      {/* Vibrant Outer Fill: In Stock (#6366f1) */}
                      <AnimatedCircle
                        cx={centerPoint}
                        cy={centerPoint}
                        r={radiusOuter}
                        stroke={colors.indigo}
                        strokeWidth={strokeWidth}
                        fill="transparent"
                        strokeDasharray={`${circumferenceOuter} ${circumferenceOuter}`}
                        strokeDashoffset={strokeDashoffsetOuter}
                        strokeLinecap="round"
                      />

                      {/* Inner Gray Track */}
                      <Circle
                        cx={centerPoint}
                        cy={centerPoint}
                        r={radiusInner}
                        stroke={colors.background}
                        strokeWidth={strokeWidth}
                        fill="transparent"
                      />
                      {/* Vibrant Inner Fill: Low Stock (#f59e0b) */}
                      <AnimatedCircle
                        cx={centerPoint}
                        cy={centerPoint}
                        r={radiusInner}
                        stroke={colors.amber}
                        strokeWidth={strokeWidth}
                        fill="transparent"
                        strokeDasharray={`${circumferenceInner} ${circumferenceInner}`}
                        strokeDashoffset={strokeDashoffsetInner}
                        strokeLinecap="round"
                      />
                    </Svg>

                    <View style={styles.svgCenterLabelContainer}>
                      <Text style={styles.svgCenterTotalNumber}>{rawTotal}</Text>
                      <Text style={styles.svgCenterTotalLabel}>Total Units</Text>
                    </View>
                  </View>

                  {/* Synchronized Vibrant Legend */}
                  <View style={styles.chartLegend}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: colors.indigo }]} />
                      <Text style={styles.legendText}>In Stock ({displayInStock})</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: colors.amber }]} />
                      <Text style={styles.legendText}>Low Stock ({displayLowStock})</Text>
                    </View>
                  </View>
                </View>
              </Animated.View>

              {/* Items in Custody */}
              <Animated.View 
                style={[
                  styles.custodyCard,
                  {
                    opacity: cardAnimations[3] || cardAnimations[2],
                    transform: [{ scale: cardAnimations[3] || cardAnimations[2] }],
                  }
                ]}
              >
                <View style={styles.custodyHeader}>
                  <View style={styles.custodyHeaderLeft}>
                    <Ionicons name="briefcase" size={20} color={colors.indigo} />
                    <Text style={styles.cardTitle}>Items in Custody</Text>
                  </View>
                </View>
                <View style={styles.custodyList}>
                  {activeToolLocks.length === 0 ? (
                    <Text style={styles.noDataText}>No items currently held.</Text>
                  ) : (
                    activeToolLocks.slice(0, 4).map((lock, index) => (
                      <View key={index} style={styles.custodyItem}>
                        <View style={styles.custodyItemLeft}>
                          <Text style={styles.custodyItemName}>{lock.tool_name}</Text>
                          <Text style={styles.custodyItemUser}>held by {lock.user_email || 'Unknown'}</Text>
                        </View>
                        <View style={styles.custodyItemBadge}>
                          <Text style={styles.custodyItemBadgeText}>x{Number(lock.quantity_taken || 1)}</Text>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              </Animated.View>
            </View>

            {/* Right Column - Recent Activity Feed */}
            <View style={styles.activityCard}>
              <View style={styles.activityHeader}>
                <Ionicons name="analytics-outline" size={20} color={colors.emerald} />
                <Text style={styles.cardTitle}>Recent Activity</Text>
              </View>
              
              {report.recent_movements && report.recent_movements.length > 0 ? (
                <ScrollView 
                  style={styles.activityScrollView}
                  showsVerticalScrollIndicator={true}
                  contentContainerStyle={styles.activityListContent}
                >
                  {report.recent_movements.map((item, index) => {
                    const userIdentifier = item.processed_by || 'System';
                    return (
                      <View key={item.id || index} style={styles.activityItem}>
                        <View style={styles.activityTimeline}>
                          {index !== report.recent_movements.length - 1 && (
                            <View style={styles.activityLine} />
                          )}
                          <View style={[
                            styles.activityDot,
                            { 
                              backgroundColor: item.movement_type === 'CHECK_OUT' || item.movement_type === 'CUSTODY_TAKE' || item.movement_type === 'CONSUME'
                                ? colors.indigo50 
                                : colors.successBg,
                              borderColor: item.movement_type === 'CHECK_OUT' || item.movement_type === 'CUSTODY_TAKE' || item.movement_type === 'CONSUME'
                                ? colors.indigo 
                                : colors.emerald
                            }
                          ]}>
                            <Ionicons 
                              name={item.movement_type === 'CHECK_OUT' || item.movement_type === 'CUSTODY_TAKE' || item.movement_type === 'CONSUME' ? 'arrow-down' : 'arrow-up'} 
                              size={12} 
                              color={item.movement_type === 'CHECK_OUT' || item.movement_type === 'CUSTODY_TAKE' || item.movement_type === 'CONSUME' ? colors.indigo : colors.emerald} 
                            />
                          </View>
                        </View>
                        
                        <View style={styles.activityContent}>
                          <Text style={styles.activityText}>
                            {item.movement_type === 'CHECK_OUT' || item.movement_type === 'CUSTODY_TAKE' ? 'Checked out ' : item.movement_type === 'CONSUME' ? 'Consumed ' : 'Checked in '} 
                            <Text style={styles.activityItemNameHighlight}>{item.item_name}</Text>
                          </Text>
                          
                          <View style={styles.activityMetaRow}>
                            <Text style={styles.activityEmailTag}>by {userIdentifier}</Text>
                            <Text style={styles.activityDotDivider}>•</Text>
                            <Text style={styles.activityTime}>
                              {new Date(item.created_at).toLocaleDateString()} at {new Date(item.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              ) : (
                <View style={styles.noDataContainer}>
                  <Text style={styles.noDataText}>No recent activity.</Text>
                </View>
              )}
            </View>
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.slate50 },
  scrollView: { flex: 1 },
  scrollContent: { paddingBottom: (spacing?.xl || 24) + 20 },
  content: { flex: 1, paddingHorizontal: spacing?.md || 16 },
  centerContainer: { justifyContent: 'center', alignItems: 'center', flex: 1 },
  loadingContainer: { alignItems: 'center', gap: spacing?.md || 16 },
  loadingText: { fontSize: 14, color: colors?.textMuted || colors.gray500, marginTop: spacing?.sm || 8 },
  // 🌟 Clean Centered Alignment for Title Header Section
  headerSection: { 
    marginTop: spacing?.sm || 12, 
    marginBottom: spacing?.lg || 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 24, fontWeight: '800', color: colors.text, textAlign: 'center' },
  headerSubtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },
  errorBanner: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: (colors?.error || colors.red500) + '10', 
    borderWidth: 1,
    borderColor: (colors?.error || colors.red500) + '30',
    padding: spacing?.md || 16, 
    borderRadius: radii?.lg || 12, 
    marginBottom: spacing?.md || 16,
    gap: spacing?.sm || 8 
  },
  errorText: { color: colors?.error || colors.red500, fontWeight: '600', fontSize: 13, flex: 1 },
  alertContainer: {
    backgroundColor: colors.rose50,
    borderWidth: 1,
    borderColor: colors.rose200,
    borderRadius: radii?.xl || 16,
    padding: spacing?.md || 16,
    marginBottom: spacing?.md || 16,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  alertHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing?.sm || 8, marginBottom: spacing?.sm || 8 },
  alertTitle: { fontSize: 16, fontWeight: '700', color: colors.rose700 },
  alertGrid: { gap: spacing?.sm || 8 },
  alertItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii?.lg || 12,
    padding: spacing?.sm || 8,
    borderWidth: 1,
    borderColor: colors.rose200,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  alertItemLeft: { flex: 1 },
  alertItemName: { fontSize: 14, fontWeight: '600', color: colors.text },
  alertItemPart: { fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  alertBadge: { paddingHorizontal: spacing?.sm || 8, paddingVertical: 4, borderRadius: radii?.full || 999 },
  alertBadgeWarning: { backgroundColor: '#FEF3C7' },
  alertBadgeDanger: { backgroundColor: colors.errorBg },
  alertBadgeText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  mainGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing?.md || 16 },
  leftColumn: { flex: 1, minWidth: width > 600 ? '48%' : '100%', gap: spacing?.md || 16 },
  chartCard: {
    backgroundColor: colors.white,
    borderRadius: radii?.xl || 16,
    padding: spacing?.lg || 20,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 12 },
  chartContainer: { alignItems: 'center', paddingVertical: spacing?.md || 16 },
  
  svgWrapper: {
    width: 180,
    height: 180,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  svgRotate: {
    transform: [{ rotate: '-90deg' }], 
  },
  svgCenterLabelContainer: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  svgCenterTotalNumber: { fontSize: 28, fontWeight: '800', color: colors.text },
  svgCenterTotalLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: '600', marginTop: 2 },

  chartLegend: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing?.md || 16, marginTop: spacing?.xl || 24 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendText: { fontSize: 12, color: colors.slate600, fontWeight: '500' },
  
  custodyCard: {
    backgroundColor: colors.white,
    borderRadius: radii?.xl || 16,
    padding: spacing?.lg || 20,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  custodyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing?.md || 16 },
  custodyHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing?.sm || 8 },
  custodyList: { gap: spacing?.sm || 8 },
  custodyItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing?.sm || 8, borderBottomWidth: 1, borderBottomColor: colors.background },
  custodyItemLeft: { flex: 1 },
  custodyItemName: { fontSize: 14, fontWeight: '600', color: colors.text },
  custodyItemUser: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  custodyItemBadge: { backgroundColor: colors.indigo50, paddingHorizontal: spacing?.sm || 8, paddingVertical: 4, borderRadius: radii?.md || 8 },
  custodyItemBadgeText: { fontSize: 12, fontWeight: '700', color: colors.indigo },
  activityCard: {
    flex: 1,
    minWidth: width > 600 ? '48%' : '100%',
    backgroundColor: colors.white,
    borderRadius: radii?.xl || 16,
    padding: spacing?.lg || 20,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
    height: 420,
  },
  activityHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing?.sm || 8, marginBottom: spacing?.sm || 8 },
  activityScrollView: { flex: 1 },
  activityListContent: { paddingBottom: spacing?.sm || 8 },
  activityItem: { flexDirection: 'row', paddingVertical: spacing?.sm || 8, borderBottomWidth: 1, borderBottomColor: colors.background },
  activityTimeline: { alignItems: 'center', marginRight: spacing?.md || 16, position: 'relative' },
  activityLine: { position: 'absolute', top: 20, bottom: -12, width: 1, backgroundColor: colors.border },
  activityDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  activityContent: { flex: 1 },
  activityText: { fontSize: 14, color: colors.text, lineHeight: 20 },
  activityItemNameHighlight: { fontWeight: '700', color: colors.slate800 },
  activityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 6,
  },
  activityEmailTag: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate600,
  },
  activityDotDivider: {
    fontSize: 11,
    color: colors.textMuted,
  },
  activityTime: { 
    fontSize: 11, 
    color: colors.textMuted,
  },
  noDataContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  noDataText: { fontSize: 14, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing?.lg || 20 },
});