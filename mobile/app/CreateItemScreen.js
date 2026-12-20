import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, Modal, TouchableOpacity, Alert, Platform, Animated } from 'react-native'; 
import { Ionicons } from '@expo/vector-icons';
import Screen from '../src/components/Screen';
import { Card, Field, PageHeader, PrimaryButton, StatusBanner } from '../src/components/ui';
import { useAuth } from '../src/context/AuthContext';
import { canManageInventory } from '../src/config/constants';
import { colors, radii, spacing } from '../src/theme';
import { ActionButton } from '../src/components/ActionButton';
export default function CreateItemScreen() {
  const { api, user, setCart } = useAuth();
  const [form, setForm] = useState({ name: '', part_number: '', quantity: '', barcode_sku: '', category: 'Component' });
  const [locations, setLocations] = useState([]);
  
  const [selectedCab, setSelectedCab] = useState(null);
  const [selectedShelf, setSelectedShelf] = useState(null);
  const [selectedBin, setSelectedBin] = useState(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [activeType, setActiveType] = useState('Cabinet'); 
  const [newNodeName, setNewNodeName] = useState('');
  
  const [status, setStatus] = useState({ type: null, message: null });
  const [isSubmitting, setIsSubmitting] = useState(false); 
  const canManage = canManageInventory(user);

  // Animation values
  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const slideAnim = React.useRef(new Animated.Value(20)).current;

  useEffect(() => { 
    loadTree();
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  }, []);

  const loadTree = async () => {
    try {
      const res = await api.getLocationTree();
      setLocations(res.locations || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateNode = async () => {
    if (!newNodeName.trim()) return;
    try {
      let parent_id = null;
      if (activeType === 'Shelf') parent_id = selectedCab?.id;
      if (activeType === 'Bin') parent_id = selectedShelf?.id;

      await api.createLocation({ name: newNodeName, type: activeType, parent_id });
      setNewNodeName('');
      setModalVisible(false);
      await loadTree();
      
      if (Platform.OS === 'web') {
        window.alert(`${activeType} logged into schema mapping successfully!`);
      } else {
        Alert.alert('Success', `${activeType} logged into schema mapping successfully!`);
      }
    } catch (err) {
      if (Platform.OS === 'web') {
        window.alert(`Execution Denied: ${err.message}`);
      } else {
        Alert.alert('Execution Denied', err.message);
      }
    }
  };

  const handleRestockAlternative = async (existingItem, incomingQuantity) => {
    try {
      setStatus({ type: 'info', message: 'Processing restock tracking entry...' });
      
      await api.logStockMovement({
        item_id: existingItem.id,
        movement_type: 'CHECK_IN',
        quantity_changed: incomingQuantity,
        notes: `Supplemental restock batch entry via creation override loop.`
      });

      const baselineQuantity = Number(existingItem.quantity || existingItem.total_quantity || 0);

      // 🛡️ CRITICAL SECURITY CHECK: Only stage to Custody Cart if it is a physical tool asset
      if (setCart && existingItem.category === 'Tool') {
        setCart((prevCart) => {
          const itemExists = prevCart.find(i => i.id === existingItem.id);
          if (itemExists) {
            return prevCart.map(i => 
              i.id === existingItem.id ? { ...i, qtyToTake: Number(i.qtyToTake || 1) + incomingQuantity } : i
            );
          }
          return [...prevCart, {
            id: existingItem.id,
            name: existingItem.name,
            part_number: existingItem.part_number,
            category: 'Tool',
            quantity: baselineQuantity + incomingQuantity, 
            qtyToTake: incomingQuantity,
            active_holders: existingItem.active_holders || []
          }];
        });
      }

      setStatus({ type: 'success', message: `Successfully appended ${incomingQuantity} units to existing asset database record!` });
      setForm({ name: '', part_number: '', quantity: '', barcode_sku: '', category: 'Component' });
    } catch (err) {
      setStatus({ type: 'error', message: `Restock allocation execution failed: ${err.message}` });
    } finally {
      setIsSubmitting(false); 
    }
  };

  const handleSaveItem = async () => {
    if (isSubmitting) return; 

    const finalId = selectedBin?.id || selectedShelf?.id || selectedCab?.id;

    if (!finalId) {
      setStatus({ 
        type: 'error', 
        message: 'Validation Failure: An inventory item must point to a specific storage grid location ID.' 
      });
      return;
    }

    if (!form.name || !form.part_number || !form.quantity) {
      setStatus({ type: 'error', message: 'Please fill out all required profile details fields.' });
      return;
    }

    setIsSubmitting(true);
    setStatus({ type: null, message: null });

    try {
      const itemData = { 
        ...form, 
        quantity: Number(form.quantity), 
        location_id: finalId 
      };
      
      const itemResponse = await api.createItem(itemData);
      const createdItem = itemResponse?.item;
      
      if (createdItem) {
        await api.logStockMovement({
          item_id: createdItem.id,
          movement_type: 'CHECK_IN',
          quantity_changed: Number(form.quantity),
          notes: `Initial allocation batch log entry.`
        });

        // 🛡️ CRITICAL SECURITY CHECK: Only stage to Custody Cart if it is a physical tool asset
        if (setCart && (createdItem.category === 'Tool' || form.category === 'Tool')) {
          setCart((prevCart) => [
            ...prevCart,
            {
              id: createdItem.id,
              name: createdItem.name || form.name,
              part_number: createdItem.part_number || form.part_number,
              category: 'Tool',
              quantity: Number(createdItem.quantity || form.quantity),
              qtyToTake: Number(form.quantity),
              active_holders: [] 
            }
          ]);
        }
      }
      
      setStatus({ type: 'success', message: 'Asset database entry created successfully!' });
      setForm({ name: '', part_number: '', quantity: '', barcode_sku: '', category: 'Component' });
      setIsSubmitting(false);

    } catch (err) {
      console.log("Captured Create Item Exception:", err.status, err.data);

      if (err.status === 409) {
        const targetConflictItem = err.data?.existingItem;
        const alertTitle = "Item Already Exists";
        const alertMessage = `Part number "${form.part_number.toUpperCase().trim()}" is already registered. Would you like to process this as an additional restock check-in entry instead?`;

        if (Platform.OS === 'web') {
          const confirmWebRestock = window.confirm(`${alertTitle}\n\n${alertMessage}`);
          if (confirmWebRestock) {
            if (targetConflictItem && targetConflictItem.id) {
              await handleRestockAlternative(targetConflictItem, Number(form.quantity));
            } else {
              try {
                const searchRes = await api.searchItems(form.part_number.trim());
                const matchedItems = searchRes.results || [];
                const matched = matchedItems.find(i => 
                  String(i.part_number).trim().toUpperCase() === String(form.part_number).trim().toUpperCase()
                );
                
                if (matched) {
                  await handleRestockAlternative(matched, Number(form.quantity));
                } else {
                  setStatus({ type: 'error', message: 'Could not resolve item reference details.' });
                  setIsSubmitting(false);
                }
              } catch (fallbackErr) {
                setStatus({ type: 'error', message: `Fallback lookup failed: ${fallbackErr.message}` });
                setIsSubmitting(false);
              }
            }
          } else {
            setIsSubmitting(false); 
          }
        } else {
          Alert.alert(
            alertTitle,
            alertMessage,
            [
              { text: "Cancel", style: "cancel", onPress: () => setIsSubmitting(false) },
              { text: "Yes, Restock It", onPress: async () => {
                  if (targetConflictItem && targetConflictItem.id) {
                    await handleRestockAlternative(targetConflictItem, Number(form.quantity));
                  } else {
                    try {
                      const searchRes = await api.searchItems(form.part_number.trim());
                      const matchedItems = searchRes.results || [];
                      const matched = matchedItems.find(i => 
                        String(i.part_number).trim().toUpperCase() === String(form.part_number).trim().toUpperCase()
                      );
                      
                      if (matched) {
                        await handleRestockAlternative(matched, Number(form.quantity));
                      } else {
                        setStatus({ type: 'error', message: 'Could not resolve item reference details.' });
                        setIsSubmitting(false);
                      }
                    } catch (fallbackErr) {
                      setStatus({ type: 'error', message: `Fallback lookup failed: ${fallbackErr.message}` });
                      setIsSubmitting(false);
                    }
                  }
                }
              }
            ]
          );
        }
      } else {
        setIsSubmitting(false); 
        setStatus({ type: 'error', message: err.message || 'An unexpected error occurred.' });
      }
    }
  };

  const getLocationIcon = (type) => {
    switch(type) {
      case 'Cabinet': return 'archive-outline';
      case 'Shelf': return 'layers-outline';
      case 'Bin': return 'cube-outline';
      default: return 'folder-outline';
    }
  };

  // Get category color based on category type
  const getCategoryColor = (category) => {
    switch(category) {
      case 'Component': return colors.emerald; // Green
      case 'Prototype': return colors.blue500; // Blue
      case 'Tool': return '#f5740b'; // Yellow/Orange
      default: return colors.primary;
    }
  };

  // Get category icon based on category type
  const getCategoryIconName = (category) => {
    switch(category) {
      case 'Tool': return 'build-outline';
      case 'Prototype': return 'bulb-outline';
      case 'Component': return 'cube-outline';
      default: return 'cube-outline';
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          <PageHeader 
            title="Stock Allocation Manager" 
            subtitle="Register system nodes and inventory profiles"
            icon="add-circle-outline"
          />
          <StatusBanner type={status.type} message={status.message} />

          <Card title="Storage Location Hierarchy" icon="map-outline">
            <View style={styles.locationStep}>
              <View style={styles.stepIndicator}>
                <View style={[styles.stepDot, selectedCab && styles.stepDotActive]} />
                <View style={[styles.stepLine, selectedCab && styles.stepLineActive]} />
              </View>
              <Text style={styles.treeLabel}>1. Select Cabinet</Text>
              <View style={styles.chipGrid}>
                {locations.filter(l => l.type === 'Cabinet').map(c => (
                  <TouchableOpacity 
                    key={c.id} 
                    style={[styles.chip, selectedCab?.id === c.id && styles.activeChip]} 
                    onPress={() => { setSelectedCab(c); setSelectedShelf(null); setSelectedBin(null); }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name={getLocationIcon(c.type)} size={14} color={selectedCab?.id === c.id ? colors.white : colors.primary} />
                    <Text style={selectedCab?.id === c.id ? styles.activeText : styles.text}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
                {canManage && (
                  <TouchableOpacity style={[styles.chip, styles.dashBtn]} onPress={() => { setActiveType('Cabinet'); setModalVisible(true); }}>
                    <Ionicons name="add" size={16} color={colors.primary} />
                    <Text style={styles.dashText}>Cabinet</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {selectedCab && (
              <View style={styles.locationStep}>
                <View style={styles.stepIndicator}>
                  <View style={[styles.stepDot, selectedShelf && styles.stepDotActive]} />
                  <View style={[styles.stepLine, selectedShelf && styles.stepLineActive]} />
                </View>
                <Text style={styles.treeLabel}>2. Select Shelf in {selectedCab.name}</Text>
                <View style={styles.chipGrid}>
                  {locations.filter(l => l.type === 'Shelf' && l.parent_id === selectedCab.id).map(s => (
                    <TouchableOpacity 
                      key={s.id} 
                      style={[styles.chip, selectedShelf?.id === s.id && styles.activeChip]} 
                      onPress={() => { setSelectedShelf(s); setSelectedBin(null); }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name={getLocationIcon(s.type)} size={14} color={selectedShelf?.id === s.id ? colors.white : colors.primary} />
                      <Text style={selectedShelf?.id === s.id ? styles.activeText : styles.text}>{s.name}</Text>
                    </TouchableOpacity>
                  ))}
                  {canManage && (
                    <TouchableOpacity style={[styles.chip, styles.dashBtn]} onPress={() => { setActiveType('Shelf'); setModalVisible(true); }}>
                      <Ionicons name="add" size={16} color={colors.primary} />
                      <Text style={styles.dashText}>Shelf</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {selectedShelf && (
              <View style={styles.locationStep}>
                <View style={styles.stepIndicator}>
                  <View style={[styles.stepDot, selectedBin && styles.stepDotActive]} />
                </View>
                <Text style={styles.treeLabel}>3. Select Bin in {selectedShelf.name}</Text>
                <View style={styles.chipGrid}>
                  {locations.filter(l => l.type === 'Bin' && l.parent_id === selectedShelf.id).map(b => (
                    <TouchableOpacity 
                      key={b.id} 
                      style={[styles.chip, selectedBin?.id === b.id && styles.activeChip]} 
                      onPress={() => setSelectedBin(b)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name={getLocationIcon(b.type)} size={14} color={selectedBin?.id === b.id ? colors.white : colors.primary} />
                      <Text style={selectedBin?.id === b.id ? styles.activeText : styles.text}>{b.name}</Text>
                    </TouchableOpacity>
                  ))}
                  {canManage && (
                    <TouchableOpacity style={[styles.chip, styles.dashBtn]} onPress={() => { setActiveType('Bin'); setModalVisible(true); }}>
                      <Ionicons name="add" size={16} color={colors.primary} />
                      <Text style={styles.dashText}>Bin</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {(selectedBin || selectedShelf || selectedCab) && (
              <View style={styles.urnBox}>
                <View style={styles.urnHeader}>
                  <Ionicons name="finger-print" size={16} color={colors.primary} />
                  <Text style={styles.urnHeading}>Location Identifier</Text>
                </View>
                <Text style={styles.urnToken}>{selectedBin?.unique_locator_id || selectedShelf?.unique_locator_id || selectedCab?.unique_locator_id}</Text>
              </View>
            )}
          </Card>

          <Card title="Item Details" icon="document-text-outline">
            <Text style={styles.treeLabel}>Asset Classification</Text>
            <View style={styles.categoryGrid}>
              {['Component', 'Prototype', 'Tool'].map((cat) => {
                const isActive = form.category === cat;
                const categoryColor = getCategoryColor(cat);
                const iconName = getCategoryIconName(cat);
                
                return (
                  <TouchableOpacity 
                    key={cat} 
                    style={[
                      styles.categoryChip,
                      isActive && styles.activeCategoryChip,
                      isActive && { backgroundColor: categoryColor, borderColor: categoryColor }
                    ]} 
                    onPress={() => setForm({ ...form, category: cat })}
                    activeOpacity={0.7}
                  >
                    <Ionicons 
                      name={iconName} 
                      size={16} 
                      color={isActive ? colors.white : categoryColor} 
                    />
                    <Text style={[
                      styles.categoryText,
                      isActive && styles.activeCategoryText,
                      isActive && { color: colors.white }
                    ]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Field 
              label="Item Name" 
              value={form.name} 
              onChangeText={v => setForm({...form, name: v})} 
              placeholder="e.g., Sterile Petri Dishes"
              icon="pricetag-outline"
            />
            <Field 
              label="Part Number" 
              value={form.part_number} 
              onChangeText={v => setForm({...form, part_number: v})} 
              placeholder="e.g., PT-96-DIS"
              icon="barcode-outline"
            />
            <Field 
              label="Initial Quantity" 
              value={form.quantity} 
              onChangeText={v => setForm({...form, quantity: v})} 
              placeholder="0"
              keyboardType="numeric"
              icon="layers-outline"
            />
            
            <PrimaryButton 
              title={isSubmitting ? "Processing Transaction..." : "Commit Asset to Database"} 
              onPress={handleSaveItem} 
              disabled={isSubmitting}
              loading={isSubmitting}
            />
          </Card>
        </Animated.View>
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIcon}>
                <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
              </View>
              <Text style={styles.modalTitle}>Create New {activeType}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalClose}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Field 
              label={`${activeType} Name`} 
              value={newNodeName} 
              onChangeText={setNewNodeName} 
              placeholder={`e.g., ${activeType}-Alpha`}
              icon={getLocationIcon(activeType)}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, styles.modalBtnCancel]} onPress={() => setModalVisible(false)}>
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, styles.modalBtnCreate]} onPress={handleCreateNode}>
                <Ionicons name="checkmark" size={18} color={colors.white} />
                <Text style={styles.modalBtnCreateText}>Create {activeType}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: { 
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xl + 20,
  },
  locationStep: {
    marginBottom: spacing.md,
  },
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
    marginRight: spacing.xs,
  },
  stepDotActive: {
    backgroundColor: colors.success,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: colors.border,
    marginLeft: spacing.xs,
  },
  stepLineActive: {
    backgroundColor: colors.success,
  },
  treeLabel: { 
    fontSize: 12, 
    fontWeight: '600', 
    color: colors.textSecondary, 
    marginBottom: spacing.sm,
    letterSpacing: 0.3,
  },
  chipGrid: { 
    flexDirection: 'row', 
    flexWrap: 'wrap', 
    gap: spacing.sm, 
    marginBottom: spacing.xs,
  },
  chip: { 
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md, 
    paddingVertical: spacing.sm, 
    borderRadius: radii.lg, 
    backgroundColor: colors.surface, 
    borderWidth: 1, 
    borderColor: colors.border,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  activeChip: { 
    backgroundColor: colors.primary, 
    borderColor: colors.primary,
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  text: { 
    color: colors.text, 
    fontSize: 13, 
    fontWeight: '500' 
  },
  activeText: { 
    color: colors.white, 
    fontSize: 13, 
    fontWeight: '600' 
  },
  dashBtn: { 
    borderStyle: 'dashed', 
    backgroundColor: 'transparent', 
    borderColor: colors.primary,
    gap: 2,
  },
  dashText: { 
    color: colors.primary, 
    fontSize: 13, 
    fontWeight: '500' 
  },
  urnBox: { 
    marginTop: spacing.md, 
    padding: spacing.md, 
    backgroundColor: colors.primary + '06', 
    borderRadius: radii.lg, 
    borderWidth: 1, 
    borderColor: colors.primary + '20',
  },
  urnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  urnHeading: { 
    fontSize: 11, 
    fontWeight: '600', 
    color: colors.textMuted, 
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  urnToken: { 
    fontSize: 13, 
    fontFamily: 'monospace', 
    fontWeight: '600', 
    color: colors.primary, 
    letterSpacing: 0.5,
  },
  categoryGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  categoryChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  activeCategoryChip: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  activeCategoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.white,
  },
  modalOverlay: { 
    flex: 1, 
    backgroundColor: 'rgba(0,0,0,0.5)', 
    justifyContent: 'center', 
    padding: spacing.xl 
  },
  modalContent: { 
    backgroundColor: colors.surface, 
    borderRadius: radii.xl, 
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  modalIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { 
    flex: 1,
    fontSize: 18, 
    fontWeight: '700', 
    color: colors.text,
  },
  modalClose: {
    padding: spacing.xs,
  },
  modalButtons: { 
    flexDirection: 'row', 
    gap: spacing.md, 
    marginTop: spacing.lg,
  },
  modalBtn: { 
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md, 
    borderRadius: radii.lg,
  },
  modalBtnCancel: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalBtnCancelText: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  modalBtnCreate: {
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  modalBtnCreateText: {
    color: colors.white,
    fontWeight: '700',
  },
});