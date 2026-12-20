import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, Alert, TextInput, ActivityIndicator, Animated } from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import Screen from '../src/components/Screen';
import { Card, PageHeader, StatusBanner } from '../src/components/ui';
import { useAuth } from '../src/context/AuthContext';
import { canManageInventory } from '../src/config/constants';
import { colors, radii, spacing } from '../src/theme';
import { ActionButton } from '../src/components/ActionButton';
import AwesomeButton from '@rcaferati/react-native-awesome-button';
export default function LookupScreen() {
  const { api, user, setCart } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]); 
  const [itemActionLoading, setItemActionLoading] = useState({});
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const [manifest, setManifest] = useState([]);
  const [showManifest, setShowManifest] = useState(false);
  
  const [selectedQuantities, setSelectedQuantities] = useState({});

  const canManage = canManageInventory(user);
  
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(12)).current;

  const primaryColor = colors?.primary || colors.blue500;
  const warningColor = colors?.warning || colors.amber;
  const errorColor = colors?.error || colors.red500;

  const loadManifestGrid = async () => {
    if (!canManage) return;
    try {
      const res = await api.getLocationsManifest();
      if (res && res.manifest) {
        setManifest(res.manifest);
      } else if (Array.isArray(res)) {
        setManifest(res);
      } else {
        setManifest([]);
      }
    } catch (err) {
      console.error("Error updating system configuration map sheet:", err);
    }
  };

  useEffect(() => {
    loadManifestGrid();
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]).start();
  }, []);

  const handleInventorySearch = async () => {
    const trimmedQuery = searchQuery.trim();
    if (!trimmedQuery) return;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const res = await api.searchItems(trimmedQuery); 
      const itemsFound = res.results || res.items || (Array.isArray(res) ? res : []);
      setSearchResults(itemsFound);
      
      const initialQtyMap = {};
      itemsFound.forEach(item => {
        initialQtyMap[item.id] = 1;
      });
      setSelectedQuantities(initialQtyMap);
    } catch (err) {
      setError(err.message || 'No corresponding records matched this query target.');
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSliderValueChange = (itemId, val) => {
    setSelectedQuantities(prev => ({
      ...prev,
      [itemId]: Math.floor(val)
    }));
  };

  const handleTakeAction = async (item) => {
  const currentStock = item.total_quantity !== undefined ? Number(item.total_quantity) : 0;
  const itemCategory = item.category ? item.category.trim() : 'Component';
  const isTool = itemCategory === 'Tool';
  
  const quantityToDeduct = selectedQuantities[item.id] || 1;

  if (currentStock <= 0) {
    Alert.alert("Asset Depleted", "No available units left in storage nodes.");
    return;
  }

  if (quantityToDeduct > currentStock) {
    Alert.alert("Allocation Error", `Requested allocation exceeds available balance.`);
    return;
  }

  // 🌟 START ANIMATION: Mark this specific item ID as loading
  setItemActionLoading(prev => ({ ...prev, [item.id]: true }));

  try {
    if (isTool) {
      await api.logStockMovement({
        item_id: item.id,
        movement_type: 'CHECK_OUT', 
        quantity_changed: quantityToDeduct,
        notes: `${quantityToDeduct} durable tool asset(s) locked under custody of ${user?.name || user?.email}`
      });

      setCart((prevCart) => {
        const existing = prevCart.find(c => c.id === item.id);
        if (existing) {
          return prevCart.map(c => c.id === item.id ? { ...c, qtyToTake: c.qtyToTake + quantityToDeduct } : c);
        }
        return [...prevCart, {
          id: item.id,
          name: item.item_name || item.name,
          part_number: item.part_number,
          category: 'Tool',
          qtyToTake: quantityToDeduct,
          active_holders: [{ user_id: user?.id || 'Self', user_email: user?.email, quantity_held: quantityToDeduct }]
        }];
      });

      Alert.alert("Custody Locked 🔒", `${quantityToDeduct} tool unit(s) registered to terminal.`);
    } else {
      await api.logStockMovement({
        item_id: item.id,
        movement_type: 'CHECK_OUT',
        quantity_changed: quantityToDeduct,
        notes: `${quantityToDeduct} unit(s) permanently consumed by ${user?.name || user?.email}`
      });
      
      Alert.alert("Items Removed", `${quantityToDeduct} unit(s) permanently taken.`);
    }
    
    await handleInventorySearch();
  } catch (err) {
    Alert.alert("Action Refused", err.message || "Could not complete allocation.");
  } finally {
    // 🌟 STOP ANIMATION: Clear the loading state for this specific item ID
    setItemActionLoading(prev => ({ ...prev, [item.id]: false }));
  }
};

  const handlePurgeItem = (item) => {
    Alert.alert(
      "Dangerous Operation",
      `Are you sure you want to permanently delete "${item.item_name || item.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Erase Asset", 
          style: "destructive",
          onPress: async () => {
            try {
              await api.deleteItem(item.id);
              Alert.alert("Success ✓", "Asset profile purged.");
              handleInventorySearch();
            } catch (err) {
              Alert.alert("Refused", err.message || "Failed to remove reference.");
            }
          }
        }
      ]
    );
  };

  const handleRemoveNode = (id, label) => {
    Alert.alert(
      "Confirm Node Removal",
      `Are you sure you want to completely erase "${label}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Node",
          style: "destructive",
          onPress: async () => {
            try {
              const response = await api.deleteLocation(id);
              if (response && response.success === true) {
                Alert.alert("Success ✓", "Node uninstalled.");
                setSearchResults([]);
                setHasSearched(false);
                setTimeout(async () => { await loadManifestGrid(); }, 500);
              } else {
                Alert.alert("Action Refused", response?.error || "Could not drop node.");
              }
            } catch (err) {
              Alert.alert("Action Refused", err.message || "Failed to clear target.");
            }
          }
        }
      ]
    );
  };

  const getCategoryIcon = (category) => {
    switch(category) {
      case 'Tool': return 'construct-outline';
      case 'Component': return 'cube-outline';
      case 'Prototype': return 'bulb-outline';
      default: return 'document-outline';
    }
  };

  const getCategoryColor = (category) => {
    switch(category) {
      case 'Tool': return warningColor;
      case 'Component': return colors?.info || colors.blue500;
      case 'Prototype': return colors?.success || colors.emerald;
      default: return primaryColor;
    }
  };
 return (
    <Screen>
      <ScrollView 
        contentContainerStyle={styles.scrollContent} 
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          
          <PageHeader title="Inventory Search" />

          {canManage && (
            <Card style={styles.manifestCard}>
              <TouchableOpacity 
                style={[styles.manifestToggle, showManifest && styles.manifestToggleActive]} 
                onPress={() => setShowManifest(!showManifest)}
                activeOpacity={0.7}
              >
                <Ionicons name={showManifest ? "eye-off-outline" : "eye-outline"} size={18} color={primaryColor} />
                <Text style={styles.manifestToggleText}>
                  {showManifest ? "Hide Facility Infrastructure" : "Location Infrastructure Grid"}
                </Text>
              </TouchableOpacity>
              
              {showManifest && (
                <View style={styles.table}>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.headerCell, { flex: 1 }]}>Node</Text>
                    <Text style={[styles.headerCell, { flex: 0.7 }]}>Type</Text>
                    <Text style={[styles.headerCell, { flex: 1.5 }]}>Locator ID</Text>
                    <Text style={[styles.headerCell, { flex: 0.4, textAlign: 'center' }]}>Act</Text>
                  </View>
                  {manifest.map(node => (
                    <View key={node.id} style={styles.tableRow}>
                      <Text style={[styles.cell, { flex: 1, fontWeight: '600' }]} numberOfLines={1}>{node.name}</Text>
                      <Text style={[styles.cell, { flex: 0.7, color: colors?.textMuted || colors.gray500 }]} numberOfLines={1}>{node.type}</Text>
                      <Text style={[styles.cell, { flex: 1.5, fontFamily: 'monospace', color: primaryColor, fontSize: 11 }]} numberOfLines={1}>
                        {node.unique_locator_id}
                      </Text>
                      <TouchableOpacity style={[styles.cell, { flex: 0.4, alignItems: 'center' }]} onPress={() => handleRemoveNode(node.id, node.name)}>
                        <Ionicons name="trash-outline" size={16} color={errorColor} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </Card>
          )}
<Card style={styles.searchContainerCard}>
            {error && <StatusBanner type="error" message={error} style={styles.errorBanner} />}
            
            <View style={styles.searchInputContainer}>
              <Ionicons name="search-outline" size={20} color={colors?.textMuted || colors.gray500} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search name, ID, or Serial..."
                placeholderTextColor={colors?.textMuted || colors.gray500}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleInventorySearch}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearIcon} hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                  <Ionicons name="close-circle" size={18} color={colors?.textMuted || colors.gray500} />
                </TouchableOpacity>
              )}
            </View>

            {/* 🌟 UNIFIED MATCHING SEARCH BUTTON (Premium Slate Tech Aesthetic) */}
            <AwesomeButton
              height={44}
              stretch={true}
              borderRadius={12} // Clean modern corner radius to match your cards
              raiseLevel={3} // Exact same physical press dynamics
              backgroundColor={colors.text} // Deep premium slate charcoal body
              backgroundActive={colors.slate800} 
              backgroundDarker={colors.slate950} // Smooth tonal shadow line
              springRelease={true}
              activityColor={colors.white}
              progress={loading}
              onPress={async () => {
                if (loading) return; 
                await handleInventorySearch();
              }}
              style={{
                shadowColor: colors.text,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.1,
                shadowRadius: 6,
                elevation: 2,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {!loading && <Ionicons name="search-outline" size={15} color={colors.white} />}
                <Text style={{
                  fontSize: 14,
                  fontWeight: '600', 
                  color: colors.white,
                  letterSpacing: 0.1
                }}>
                  {loading ? "Searching..." : "Search Inventory"}
                </Text>
              </View>
            </AwesomeButton>
          </Card>

          {/* Results Area */}
          {hasSearched && !loading && (
            <View style={styles.resultsSection}>
              <View style={styles.resultsHeader}>
                <Text style={styles.resultsTitle}>
                  Found {searchResults.length} Match{searchResults.length !== 1 ? 'es' : ''}
                </Text>
                {searchResults.length > 0 && (
                  <TouchableOpacity onPress={() => {
                    setSearchResults([]);
                    setHasSearched(false);
                    setSearchQuery('');
                    setSelectedQuantities({});
                  }}>
                    <Text style={styles.resultsClear}>Clear Grid</Text>
                  </TouchableOpacity>
                )}
              </View>
              
              {searchResults.map((item, index) => {
                const availableUnits = item.total_quantity !== undefined ? Number(item.total_quantity) : 0;
                const isAvailable = availableUnits > 0;
                const itemCategory = item.category ? item.category.trim() : 'Component';
                const isTool = itemCategory === 'Tool';
                const categoryColor = getCategoryColor(itemCategory);
                
                const currentGliderQty = selectedQuantities[item.id] || 1;
                const maxSliderLimit = Math.min(availableUnits, 50);
                const isItemCurrentlyProcessing = !!itemActionLoading[item.id];

                return (
                  <View key={item.id || index} style={styles.resultItemCard}>
                    <View style={styles.cardHeader}>
                      <View style={[styles.categoryBadge, { backgroundColor: categoryColor + '12' }]}>
                        <Ionicons name={getCategoryIcon(itemCategory)} size={13} color={categoryColor} />
                        <Text style={[styles.categoryText, { color: categoryColor }]}>{itemCategory}</Text>
                      </View>
                      <View style={[styles.stockBadge, { backgroundColor: isAvailable ? `${colors.emerald}12` : errorColor + '12' }]}>
                        <Ionicons name={isAvailable ? "checkmark-circle" : "close-circle"} size={12} color={isAvailable ? colors.emerald : errorColor} />
                        <Text style={[styles.stockText, { color: isAvailable ? colors.emerald : errorColor }]}>
                          {isAvailable ? 'Available' : 'Depleted'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.itemName}>{item.item_name || item.name}</Text>
                    
                    <View style={styles.detailsBox}>
                      <View style={styles.readoutRow}>
                        <Text style={styles.readoutLabel}>Part Serial</Text>
                        <Text style={styles.partNumberText}>{item.part_number || 'N/A'}</Text>
                      </View>
                      
                      <View style={styles.readoutRow}>
                        <Text style={styles.readoutLabel}>Stock Registry</Text>
                        <Text style={[styles.readoutVal, { fontWeight: '700', color: isAvailable ? colors.emerald : errorColor }]}>
                          {availableUnits} units
                        </Text>
                      </View>

                      {(item.unique_locator_id || item.location_id || item.location || item.location_name) && (
                        <View style={[styles.readoutRow, { marginTop: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: `${colors.borderLight}30` }]}>
                          <Text style={styles.readoutLabel}>Location ID</Text>
                          <Text style={styles.locationText}>
                            {item.unique_locator_id || 
                              item.location_id || 
                              (typeof item.location === 'object' ? (item.location?.unique_locator_id || item.location?.id) : item.location) || 
                              item.location_name}
                          </Text>
                        </View>
                      )}
                    </View>

                    {isAvailable && (
                      <View style={styles.gliderWorkspace}>
                        <View style={styles.gliderHeaderRow}>
                          <Text style={styles.gliderLabel}>Allocation Quantity</Text>
                          <View style={[styles.quantityIndicatorBadge, { backgroundColor: isTool ? warningColor : primaryColor }]}>
                            <Text style={styles.quantityIndicatorText}>{currentGliderQty} Unit{currentGliderQty !== 1 ? 's' : ''}</Text>
                          </View>
                        </View>
                        
                        <View style={styles.gliderControlTrack}>
                          <Slider
                            style={styles.actualSliderComponent}
                            minimumValue={1}
                            maximumValue={maxSliderLimit || 1}
                            step={1}
                            value={currentGliderQty}
                            minimumTrackTintColor={isTool ? warningColor : primaryColor}
                            maximumTrackTintColor={colors?.border || colors.borderLight}
                            thumbTintColor={isTool ? warningColor : primaryColor}
                            onValueChange={(val) => handleSliderValueChange(item.id, val)}
                          />
                        </View>
                      </View>
                    )}
{/* 🌟 MODERN ROW ACTION SECTION */}
                    <View style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      marginTop: 16,
                      gap: 12, 
                      width: '100%'
                    }}>
                      <View style={{ flex: 1 }}>
                        <AwesomeButton
                          progress={isItemCurrentlyProcessing}
                          disabled={!isAvailable}
                          onPress={async () => {
                            if (isItemCurrentlyProcessing) return;
                            await handleTakeAction(item);
                          }}
                          
                          height={44} 
                          stretch={true} 
                          borderRadius={12} 
                          raiseLevel={3} 
                          activityColor={colors.white}
                          
                          // 🌟 CHIC TECH PALETTE (Minimalist Charcoal & Deep Indigo)
                          backgroundColor={!isAvailable 
                            ? '#27272A' 
                            : (isTool ? colors.blue500 : colors.text)} // Vibrant Tech Blue for Tools / Deep Slate for Assets
                          backgroundActive={isTool ? colors.manager : colors.slate800}
                          backgroundDarker={isTool ? '#1D4ED8' : colors.slate950} 
                          backgroundDisabled="#1C1C1E"
                          style={{
                            shadowColor: !isAvailable ? colors.black : (isTool ? colors.blue500 : colors.text),
                            shadowOffset: { width: 0, height: 4 },
                            shadowOpacity: isAvailable ? 0.1 : 0,
                            shadowRadius: 6,
                            elevation: isAvailable ? 2 : 0,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            {!isItemCurrentlyProcessing && isAvailable && (
                              <Ionicons 
                                name={isTool ? "build-outline" : "cube-outline"} 
                                size={15} 
                                color={colors.white} 
                              />
                            )}
                            <Text style={{
                              fontSize: 14,
                              fontWeight: '600',
                              color: !isAvailable ? '#52525B' : colors.white,
                              letterSpacing: 0.1,
                            }}>
                              {isItemCurrentlyProcessing 
                                ? (isTool ? "Securing..." : "Processing...") 
                                : (isAvailable ? (isTool ? "Checkout Tool" : "Consume Asset") : "Out of Stock")}
                            </Text>
                          </View>
                        </AwesomeButton>
                      </View>

                      {/* 🌟 STEALTH OBSIDIAN TRASH BUTTON */}
                      {canManage && (
                        <AwesomeButton
                          height={44}
                          width={44}
                          borderRadius={12}
                          raiseLevel={3}
                          backgroundColor={colors.text} // Blends beautifully with dark layouts
                          backgroundActive={colors.slate800} 
                          backgroundDarker={colors.slate950} 
                          onPress={async () => {
                            await handlePurgeItem(item);
                          }}
                          containerStyle={{ 
                            width: 44, 
                            height: 44,
                            backgroundColor: 'transparent' 
                          }}
                          style={{ 
                            width: 44, 
                            height: 44, 
                            justifyContent: 'center', 
                            alignItems: 'center'
                          }}
                        >
                          <Ionicons 
                            name="trash-outline" 
                            size={16} 
                            color={colors.white} // Soft rose tint that doesn't scream 1990s red
                            style={{ textAlign: 'center', alignSelf: 'center' }} 
                          />
                        </AwesomeButton>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          {/* Empty Layout States */}
          {!hasSearched && !loading && (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconRing}>
                <Ionicons name="search-outline" size={32} color={primaryColor} />
              </View>
              <Text style={styles.emptyTitle}>Awaiting Ledger Input</Text>
              <Text style={styles.emptySubtitle}>
                Provide reference strings or asset descriptors above to locate resources.
              </Text>
            </View>
          )}

          {hasSearched && !loading && searchResults.length === 0 && (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconRing}>
                <Ionicons name="alert-circle-outline" size={32} color={colors?.textMuted || colors.gray500} />
              </View>
              <Text style={styles.emptyTitle}>Zero Matches Located</Text>
              <Text style={styles.emptySubtitle}>
                No entries conform to the supplied query criteria. Verify exact structural spelling.
              </Text>
            </View>
          )}
        </Animated.View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: (spacing?.xl || 24) + 20,
    paddingHorizontal: spacing?.md || 16,
  },
  
  manifestCard: { 
    marginBottom: spacing?.md || 16,
    padding: spacing?.sm || 12,
  },
  searchContainerCard: { 
    backgroundColor: colors?.surface || colors.white,
    padding: spacing?.md || 16,
    marginBottom: spacing?.md || 16,
  },
  errorBanner: {
    marginBottom: spacing?.sm || 12,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors?.surfaceAlt || colors.gray50,
    borderRadius: radii?.md || 8,
    borderWidth: 1,
    borderColor: colors?.border || colors.borderLight,
    paddingHorizontal: spacing?.sm || 12,
    marginBottom: spacing?.sm || 12,
    height: 46,
  },
  searchIcon: {
    marginRight: spacing?.xs || 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors?.text || colors.gray800,
  },
  clearIcon: {
    padding: spacing?.xs || 4,
  },
 
  searchButtonDisabled: {
    opacity: 0.6,
  },

  manifestToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors?.surfaceAlt || colors.gray50,
    height: 44,
    borderRadius: radii?.md || 8,
    borderWidth: 1,
    borderColor: colors?.border || colors.borderLight,
  },
  manifestToggleActive: {
    backgroundColor: `${colors.blue500}08`,
    borderColor: colors?.primary || colors.blue500,
  },
  manifestToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors?.primary || colors.blue500,
  },
  table: { 
    marginTop: spacing?.sm || 12, 
    borderWidth: 1, 
    borderColor: colors?.border || colors.borderLight, 
    borderRadius: radii?.md || 8, 
    overflow: 'hidden' 
  },
  tableHeader: { 
    flexDirection: 'row', 
    backgroundColor: colors?.surfaceAlt || colors.gray50, 
    padding: spacing?.sm || 10, 
    borderBottomWidth: 1, 
    borderBottomColor: colors?.border || colors.borderLight 
  },
  headerCell: { 
    fontSize: 10, 
    fontWeight: '700', 
    color: colors?.textSecondary || colors.gray600, 
  },
  tableRow: { 
    flexDirection: 'row', 
    padding: spacing?.sm || 10, 
    backgroundColor: colors?.surface || colors.white, 
    borderBottomWidth: 1, 
    borderBottomColor: colors?.border || colors.borderLight, 
    alignItems: 'center' 
  },
  cell: { 
    fontSize: 12, 
    color: colors?.text || colors.gray800 
  },
  resultsSection: {
    marginTop: spacing?.xs || 4,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing?.sm || 12,
  },
  resultsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors?.textSecondary || colors.gray600,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  resultsClear: {
    fontSize: 12,
    color: colors?.primary || colors.blue500,
    fontWeight: '600',
  },
  resultItemCard: {
    backgroundColor: colors?.surface || colors.white,
    borderRadius: radii?.lg || 12,
    padding: spacing?.md || 16,
    marginBottom: spacing?.sm || 12,
    borderWidth: 1,
    borderColor: colors?.border || colors.borderLight,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing?.sm || 10,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii?.sm || 4,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: '600',
  },
  stockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii?.sm || 4,
  },
  stockText: {
    fontSize: 11,
    fontWeight: '600',
  },
  itemName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors?.text || colors.gray800,
    marginBottom: spacing?.sm || 10,
  },
  detailsBox: { 
    backgroundColor: colors?.surfaceAlt || colors.gray50, 
    borderRadius: radii?.md || 8, 
    padding: spacing?.sm || 10, 
    gap: 6,
    marginBottom: spacing?.sm || 12,
    borderWidth: 1,
    borderColor: `${colors.borderLight}70`,
  },
  readoutRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center' 
  },
  readoutLabel: { 
    fontSize: 12, 
    color: colors?.textMuted || colors.gray500 
  },
  readoutVal: { 
    fontSize: 12, 
    color: colors?.text || colors.gray800 
  },
  partNumberText: { 
    fontSize: 12, 
    color: colors?.primary || colors.blue500, 
    fontFamily: 'monospace', 
    fontWeight: '600' 
  },
  locationText: {
    fontSize: 12,
    color: colors?.textSecondary || colors.gray600,
    fontWeight: '500',
  },
  gliderWorkspace: { 
    padding: spacing?.sm || 10, 
    backgroundColor: colors?.surfaceAlt || colors.gray50, 
    borderRadius: radii?.md || 8, 
    borderWidth: 1, 
    borderColor: colors?.border || colors.borderLight,
    marginBottom: spacing?.sm || 12,
  },
  gliderHeaderRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 4,
  },
  gliderLabel: { 
    fontSize: 12, 
    fontWeight: '600', 
    color: colors?.textSecondary || colors.gray600 
  },
  quantityIndicatorBadge: { 
    paddingHorizontal: 8, 
    paddingVertical: 3, 
    borderRadius: 6,
  },
  quantityIndicatorText: { 
    color: colors.white, 
    fontSize: 11, 
    fontWeight: '700' 
  },
  gliderControlTrack: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginTop: 4,
    height: 40,
  },
  actualSliderComponent: { 
    flex: 1, 
    height: 40,
    width: '100%',
  },
  actionStripContainer: { 
    flexDirection: 'row', 
    gap: 8, 
    marginTop: spacing?.xs || 6, 
    paddingTop: spacing?.sm || 12, 
    borderTopWidth: 1, 
    borderTopColor: colors?.border || colors.borderLight 
  },
  actionBtn: { 
    flex: 1, 
    height: 40, 
    borderRadius: radii?.md || 8, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnDisabledContainer: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionBtnDisabled: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionBtnText: { 
    color: colors.white, 
    fontSize: 13, 
    fontWeight: '600' 
  },
  actionBtnTextDisabled: {
    color: colors.textMuted,
    fontWeight: '500',
  },
  purgeBtn: { 
    backgroundColor: colors?.error || colors.red500, 
    width: 40, 
    height: 40, 
    borderRadius: radii?.md || 8, 
    alignItems: 'center', 
    justifyContent: 'center',
  },
 
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing?.xl || 40,
    gap: spacing?.xs || 6,
  },
  emptyIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors?.surfaceAlt || colors.gray50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors?.border || colors.borderLight,
    marginBottom: spacing?.xs || 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors?.textSecondary || colors.gray600,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors?.textMuted || colors.gray500,
    textAlign: 'center',
    paddingHorizontal: spacing?.lg || 24,
  },
});