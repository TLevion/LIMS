import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView, Image, ActivityIndicator, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import Screen from '../src/components/Screen';
import { Card, PageHeader } from '../src/components/ui';
import { useAuth } from '../src/context/AuthContext';
import { colors, radii, spacing } from '../src/theme';
import { ActionButton } from '../src/components/ActionButton';
export default function OrderHistoryScreen() {
  const { api } = useAuth(); // Assumes api helper mapping contains your endpoints
  
  // Form State Nodes
  const [projectName, setProjectName] = useState('');
  const [orderedFor, setOrderedFor] = useState('');
  const [originSource, setOriginSource] = useState('');
  const [imageUri, setImageUri] = useState(null);
  // Layout Management State
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const primaryColor = colors?.primary || colors.blue500;

  const fetchHistoryLedger = async () => {
    setLoading(true);
    try {
      const res = (await api.getOrders()) || { history: [] };
      setOrders(res.history || []);
    } catch (err) {
      console.error("Could not load registry:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistoryLedger();
  }, []);

  const pickDocumentationImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (permissionResult.granted === false) {
      Alert.alert("Permission Refused", "Access to camera roll permissions is required to attach slips.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7, // Compress down to optimize payloads
    });

    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
    }
  };

  const handleCreateOrder = async () => {
    if (!projectName.trim() || !orderedFor.trim() || !originSource.trim()) {
      Alert.alert("Invalid Input", "Please fill out all core location and structural parameters.");
      return;
    }

    setSubmitting(true);
    try {
      let finalImageUrl = null;

      // 🛠️ DEV PIPELINE NOTICE: If you have an imageUri, you would upload it to your 
      // S3 or Cloud Binary block here to get a string URL. For now, we pass the local string reference.
      if (imageUri) {
        finalImageUrl = imageUri; 
      }

      const payload = {
        project_name: projectName.trim(),
        ordered_for: orderedFor.trim(),
        origin_source: originSource.trim(),
        document_image_url: finalImageUrl
      };

      await api.createOrder(payload);
      
      Alert.alert("Success ✓", "Order logged into system history repository.");
      
      // Reset Form Inputs
      setProjectName('');
      setOrderedFor('');
      setOriginSource('');
      setImageUri(null);
      
      // Refresh list elements
      fetchHistoryLedger();
    } catch (err) {
      Alert.alert("Transmission Failure", err.message || "Failed to commit record.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title="Logistics & Order History" />

        {/* Entry Submission Panel */}
        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>Log New Supply Shipment</Text>
          
          <TextInput
            style={styles.inputField}
            placeholder="Project Destination Name (e.g., LIMS Refit)"
            value={projectName}
            onChangeText={setProjectName}
            placeholderTextColor={colors.gray400}
          />

          <TextInput
            style={styles.inputField}
            placeholder="Recipient / Allocation Unit (Ordered For)"
            value={orderedFor}
            onChangeText={setOrderedFor}
            placeholderTextColor={colors.gray400}
          />

          <TextInput
            style={styles.inputField}
            placeholder="Source Hub Origin (e.g., China, College Road)"
            value={originSource}
            onChangeText={setOriginSource}
            placeholderTextColor={colors.gray400}
          />

          {/* Attachment Preview Matrix */}
          <TouchableOpacity style={styles.imagePickerBtn} onPress={pickDocumentationImage}>
            <Ionicons name="camera-outline" size={18} color={primaryColor} />
            <Text style={[styles.imagePickerText, { color: primaryColor }]}>
              {imageUri ? "Update Attached Doc Slip" : "Attach Documentation Receipt Picture"}
            </Text>
          </TouchableOpacity>

          {imageUri && (
            <View style={styles.previewContainer}>
              <Image source={{ uri: imageUri }} style={styles.attachedPreviewImage} />
              <TouchableOpacity style={styles.removeImageBadge} onPress={() => setImageUri(null)}>
                <Ionicons name="close-circle" size={20} color={colors?.error || colors.red500} />
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity 
            style={[styles.submitButton, submitting && styles.disabledBtn]} 
            onPress={handleCreateOrder}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={colors.white} size="small" />
            ) : (
              <Text style={styles.submitBtnText}>Archive Order Node</Text>
            )}
          </TouchableOpacity>
        </Card>

        {/* History Display Ledger List */}
        <Text style={styles.listHeaderTitle}>Historical Registry Logs</Text>
        
        {loading ? (
          <ActivityIndicator size="large" color={primaryColor} style={{ marginTop: 20 }} />
        ) : (
          orders.map((item) => (
            <View key={item.id} style={styles.historyCard}>
              <View style={styles.historyHeader}>
                <Text style={styles.projectTextTitle}>{item.project_name}</Text>
                <Text style={styles.dateStampText}>
                  {item.created_at ? new Date(item.created_at).toLocaleDateString() : 'Recent'}
                </Text>
              </View>

              <View style={styles.dataMetricsGrid}>
                <View style={styles.metricRow}>
                  <Ionicons name="person-outline" size={14} color={colors.gray500} />
                  <Text style={styles.metricLabel}>Ordered For:</Text>
                  <Text style={styles.metricValue}>{item.ordered_for}</Text>
                </View>

                <View style={styles.metricRow}>
                  <Ionicons name="location-outline" size={14} color={colors.gray500} />
                  <Text style={styles.metricLabel}>Origin Node:</Text>
                  <Text style={styles.metricValue}>{item.origin_source}</Text>
                </View>
              </View>

              {item.document_image_url && (
                <View style={styles.outputDocContainer}>
                  <Text style={styles.docLabelText}>Attached Verification Manifest:</Text>
                  <Image source={{ uri: item.document_image_url }} style={styles.finalRecordImage} />
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: spacing?.xl || 30,
    paddingHorizontal: spacing?.md || 16,
  },
  formCard: {
    padding: spacing?.md || 16,
    marginBottom: spacing?.lg || 20,
    backgroundColor: colors.white,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.gray800,
    marginBottom: 12,
  },
  inputField: {
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: radii?.md || 8,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: colors.gray800,
    marginBottom: 12,
    backgroundColor: colors.gray50,
  },
  imagePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderStyle: 'dashed',
    borderRadius: radii?.md || 8,
    marginBottom: 12,
  },
  imagePickerText: {
    fontSize: 13,
    fontWeight: '600',
  },
  previewContainer: {
    position: 'relative',
    alignItems: 'center',
    marginBottom: 14,
  },
  attachedPreviewImage: {
    width: '100%',
    height: 150,
    borderRadius: radii?.md || 8,
    resizeMode: 'cover',
  },
  removeImageBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: colors.white,
    borderRadius: 10,
  },
  submitButton: {
    backgroundColor: colors.blue500,
    height: 44,
    borderRadius: radii?.md || 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
  listHeaderTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.gray600,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  historyCard: {
    backgroundColor: colors.white,
    borderRadius: radii?.lg || 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 10,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
    paddingBottom: 6,
    marginBottom: 8,
  },
  projectTextTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.gray800,
  },
  dateStampText: {
    fontSize: 11,
    color: colors.gray400,
  },
  dataMetricsGrid: {
    gap: 6,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricLabel: {
    fontSize: 12,
    color: colors.gray500,
    width: 80,
  },
  metricValue: {
    fontSize: 12,
    color: colors.gray800,
    fontWeight: '500',
  },
  outputDocContainer: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.gray100,
  },
  docLabelText: {
    fontSize: 11,
    color: colors.gray500,
    marginBottom: 6,
  },
  finalRecordImage: {
    width: '100%',
    height: 120,
    borderRadius: radii?.sm || 6,
    resizeMode: 'cover',
  },
});