import React, { useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, RefreshControl, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import Screen from '../src/components/Screen';
import { useAuth } from '../src/context/AuthContext';
import { colors, spacing, radii } from '../src/theme';
import { Card, PageHeader } from '../src/components/ui';
import { ActionButton } from '../src/components/ActionButton';
export default function CartScreen() {
  const { api, user } = useAuth();
  const [activeCustody, setActiveCustody] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [releasingItemId, setReleasingItemId] = useState(null);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const fetchUserCustody = async () => {
    if (!refreshing) setLoading(true);

    if (!api) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    
    try {
      const data = await api.getUserCustody(); 
      const list = data?.custody || data || [];
      setActiveCustody(list);
      
      // Animate entrance
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();
    } catch (err) {
      Alert.alert("Sync Error", "Could not connect to custody server records.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchUserCustody();
      return () => {
        fadeAnim.setValue(0);
      };
    }, [api])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchUserCustody();
  };

  const handleReleaseCustody = async (itemRecord) => {
    const releasingId = itemRecord.checkout_id || itemRecord.id;
    setReleasingItemId(releasingId);
    setActionLoading(true);
    
    const targetItemId = itemRecord.item_id || itemRecord.id;
    const targetCheckoutId = itemRecord.checkout_id;
    const actualReleasedQuantity = Number(itemRecord.quantity_taken || 1);

    try {
      await api.logStockMovement({
        item_id: targetItemId,
        checkout_id: targetCheckoutId, 
        movement_type: 'CHECK_IN', 
        quantity_changed: actualReleasedQuantity,
        notes: `Tool asset released back into storage node circulation by ${user?.name || user?.email}`
      });

      Alert.alert("Asset Restocked ✓", `"${itemRecord.name || 'Tool'}" has been unlocked and made available.`);
      fetchUserCustody(); 
    } catch (err) {
      Alert.alert("Release Failed", err.message || "Unable to update tool lock states.");
    } finally {
      setActionLoading(false);
      setReleasingItemId(null);
    }
  };

  if (loading) {
    return (
      <Screen style={styles.centerContainer}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading custody data...</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        <PageHeader 
          title="Active Tool Custody" 
          subtitle={`You currently have custody of ${activeCustody.length} tool asset${activeCustody.length !== 1 ? 's' : ''}`}
        />

        {activeCustody.length === 0 ? (
          <Animated.View style={[styles.emptyContainer, { opacity: fadeAnim }]}>
            <Card style={styles.emptyCard}>
              <View style={styles.emptyStateBox}>
                <View style={styles.emptyIconRing}>
                  <Ionicons name="shield-checkmark-outline" size={56} color={colors.success} />
                </View>
                <Text style={styles.emptyTitle}>No Active Custody</Text>
                <Text style={styles.emptySubtitle}>
                  You aren't currently holding any tools. Browse the inventory in the Lookup tab and use "Take & Lock" to check out equipment.
                </Text>
              </View>
            </Card>
          </Animated.View>
        ) : (
          <Animated.View style={{ opacity: fadeAnim }}>
            <View style={styles.statsBar}>
              <View style={styles.statItem}>
                <Ionicons name="cube-outline" size={20} color={colors.primary} />
                <Text style={styles.statNumber}>{activeCustody.length}</Text>
                <Text style={styles.statLabel}>Active Items</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Ionicons name="time-outline" size={20} color={colors.warning} />
                <Text style={styles.statLabel}>Pending Return</Text>
              </View>
            </View>
            
            {activeCustody.map((item, idx) => {
              const uniqueRowRef = `custody-row-${item.checkout_id}-${idx}`;
              const isReleasing = releasingItemId === (item.checkout_id || item.id);

              return (
                <Card key={uniqueRowRef} style={styles.cartItemCard}>
                  <View style={styles.statusIndicator}>
                    <View style={styles.statusDotActive} />
                    <Text style={styles.statusText}>Active Custody</Text>
                  </View>
                  
                  <View style={styles.cartItemHeader}>
                    <View style={styles.itemIcon}>
                      <Ionicons name="construct-outline" size={28} color={colors.primary} />
                    </View>
                    <View style={styles.itemInfoBox}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      <View style={styles.itemMetaRow}>
                        <View style={styles.partNumberBadge}>
                          <Ionicons name="barcode-outline" size={12} color={colors.primary} />
                          <Text style={styles.partNumber}>{item.part_number || 'N/A'}</Text>
                        </View>
                        <View style={styles.quantityBadge}>
                          <Text style={styles.quantityText}>{item.quantity_taken || 1} unit(s)</Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  <View style={styles.custodySection}>
                    <View style={styles.sectionHeader}>
                      <Ionicons name="lock-closed" size={14} color={colors.warning} />
                      <Text style={styles.custodyHeaderTitle}>System Lock Active</Text>
                    </View>
                    <Text style={styles.cleanStatusText}>
                      This tool is securely checked out under your account. Other users cannot claim it until you release it back to inventory.
                    </Text>
                  </View>

                  <View style={styles.cartItemFooter}>
                    {isReleasing ? (
                      <View style={styles.releasingContainer}>
                        <ActivityIndicator size="small" color={colors.error} />
                        <Text style={styles.releasingText}>Releasing asset...</Text>
                      </View>
                    ) : (
                      <TouchableOpacity 
                        style={styles.releaseBtn}
                        onPress={() => handleReleaseCustody(item)}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="return-up-back-outline" size={18} color={colors.white} />
                        <Text style={styles.releaseBtnText}>Release & Restock</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </Card>
              );
            })}
          </Animated.View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerContainer: { 
    justifyContent: 'center', 
    alignItems: 'center', 
    flex: 1 
  },
  loadingContainer: {
    alignItems: 'center',
    gap: spacing.md,
  },
  loadingText: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  scrollContent: {
    paddingBottom: spacing.xl + 20,
  },
  emptyContainer: {
    marginHorizontal: spacing.md,
    marginTop: spacing.xl,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    overflow: 'hidden',
  },
  emptyStateBox: { 
    alignItems: 'center', 
    paddingVertical: spacing.xl * 1.5,
    paddingHorizontal: spacing.lg,
  },
  emptyIconRing: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.success + '12',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.success + '30',
  },
  emptyTitle: { 
    fontSize: 20, 
    fontWeight: '700', 
    color: colors.text, 
    marginTop: spacing.sm, 
    textAlign: 'center' 
  },
  emptySubtitle: { 
    fontSize: 14, 
    color: colors.textMuted, 
    marginTop: spacing.sm, 
    textAlign: 'center', 
    lineHeight: 22, 
    paddingHorizontal: spacing.md 
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: colors.surface,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  statItem: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
  },
  statLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: colors.border,
  },
  cartItemCard: { 
    marginHorizontal: spacing.md, 
    marginBottom: spacing.md,
    borderRadius: radii.xl,
    overflow: 'hidden',
    padding: 0,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.warning + '12',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.warning + '20',
  },
  statusDotActive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.warning,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.warning,
    letterSpacing: 0.5,
  },
  cartItemHeader: { 
    flexDirection: 'row', 
    padding: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  itemIcon: {
    width: 52,
    height: 52,
    borderRadius: radii.lg,
    backgroundColor: colors.primary + '10',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfoBox: { 
    flex: 1,
    justifyContent: 'center',
  },
  itemName: { 
    fontSize: 16, 
    fontWeight: '700', 
    color: colors.text, 
    marginBottom: spacing.xs,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  partNumberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary + '08',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  partNumber: { 
    fontSize: 11, 
    color: colors.primary, 
    fontFamily: 'monospace',
    fontWeight: '500',
  },
  quantityBadge: {
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  quantityText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  custodySection: { 
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: colors.warning + '08',
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.warning + '20',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  custodyHeaderTitle: { 
    fontSize: 11, 
    fontWeight: '700', 
    color: colors.warning,
    letterSpacing: 0.5,
  },
  cleanStatusText: { 
    fontSize: 12, 
    color: colors.text, 
    lineHeight: 18,
  },
  cartItemFooter: { 
    padding: spacing.md,
    paddingTop: 0,
  },
  releaseBtn: { 
    backgroundColor: colors.error,
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    shadowColor: colors.error,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  releaseBtnText: { 
    color: colors.white, 
    fontSize: 14, 
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  releasingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.lg,
  },
  releasingText: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});