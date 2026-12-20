import React, { useState, useRef, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Screen from '../src/components/Screen';
import { Card, PrimaryButton } from '../src/components/ui';
import { useAuth } from '../src/context/AuthContext';
import { ROLES } from '../src/config/constants';
import { colors, spacing, radii } from '../src/theme';
import { ActionButton } from '../src/components/ActionButton';
export default function AddPersonScreen() {
  const router = useRouter();
  const { api } = useAuth();
  const [loading, setLoading] = useState(false);

  // Form Fields State Elements
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [designation, setDesignation] = useState('');
  const [role, setRole] = useState('Technician');

  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleCreateProfile = async () => {
    if (!name.trim() || !email.trim() || !password.trim() || !designation.trim()) {
      Alert.alert('Incomplete Form', 'Please complete all available input parameters before submitting.');
      return;
    }

    setLoading(true);
    try {
      await api.provisionUser({
        name: name.trim(),
        email: email.trim(),
        password: password.trim(),
        designation: designation.trim(),
        role: role
      });

      Alert.alert('Success 🎉', `Account created successfully for ${name}!`);
      router.back();
    } catch (err) {
      Alert.alert('Provisioning Rejected', err.message || 'Failed to communicate with authorization server.');
    } finally {
      setLoading(false);
    }
  };

  const getRoleIcon = (roleName) => {
    switch(roleName) {
      case 'Admin': return 'shield-checkmark';
      case 'Manager': return 'people';
      case 'Technician': return 'construct';
      default: return 'person';
    }
  };

  const getRoleColor = (roleName) => {
    switch(roleName) {
      case 'Admin': return colors.admin || colors.admin;
      case 'Manager': return colors.warning || colors.amber;
      case 'Technician': return colors.success || colors.emerald;
      default: return colors.primary;
    }
  };

  return (
    <Screen>
      {/* Back Button - Clean Minimal */}
      <TouchableOpacity 
        style={styles.backButton}
        onPress={() => router.back()}
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-back-outline" size={24} color={colors.text} />
      </TouchableOpacity>

      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View 
          style={[
            styles.centeredContainer,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }
          ]}
        >
          <View style={styles.headerSection}>
            <View style={styles.headerIcon}>
              <Ionicons name="person-add-outline" size={32} color={colors.primary} />
            </View>
            <Text style={styles.headerTitle}>Add Team Member</Text>
            <Text style={styles.headerSubtitle}>Provision a new user account in the system</Text>
          </View>

          <View style={styles.formContainer}>
            <Card style={styles.formCard}>
              <View style={styles.innerForm}>
                {/* FULL LEGAL NAME INPUT */}
                <View style={styles.inputWrapper}>
                  <View style={styles.inputLabelRow}>
                    <Ionicons name="person-outline" size={16} color={colors.primary} />
                    <Text style={styles.fieldLabel}>Full Name</Text>
                  </View>
                  <TextInput 
                    style={styles.textInput} 
                    placeholder="Enter full name"
                    placeholderTextColor={colors.textMuted}
                    value={name}
                    onChangeText={setName}
                  />
                </View>

                {/* INSTITUTIONAL EMAIL */}
                <View style={styles.inputWrapper}>
                  <View style={styles.inputLabelRow}>
                    <Ionicons name="mail-outline" size={16} color={colors.primary} />
                    <Text style={styles.fieldLabel}>Email Address</Text>
                  </View>
                  <TextInput 
                    style={styles.textInput} 
                    placeholder="Enter email address"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={setEmail}
                  />
                </View>

                {/* MASTER INITIAL PASSWORD */}
                <View style={styles.inputWrapper}>
                  <View style={styles.inputLabelRow}>
                    <Ionicons name="lock-closed-outline" size={16} color={colors.primary} />
                    <Text style={styles.fieldLabel}>Password</Text>
                  </View>
                  <TextInput 
                    style={styles.textInput} 
                    placeholder="Enter password"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                    autoCapitalize="none"
                    value={password}
                    onChangeText={setPassword}
                  />
                </View>

                {/* DESIGNATION */}
                <View style={styles.inputWrapper}>
                  <View style={styles.inputLabelRow}>
                    <Ionicons name="briefcase-outline" size={16} color={colors.primary} />
                    <Text style={styles.fieldLabel}>Professional Designation</Text>
                  </View>
                  <TextInput 
                    style={styles.textInput} 
                    placeholder="Enter designation"
                    placeholderTextColor={colors.textMuted}
                    value={designation}
                    onChangeText={setDesignation}
                  />
                </View>

                {/* CLEARANCE LEVEL SELECTOR */}
                <View style={styles.inputWrapper}>
                  <View style={styles.inputLabelRow}>
                    <Ionicons name="key-outline" size={16} color={colors.primary} />
                    <Text style={styles.fieldLabel}>System Clearance Authority Role</Text>
                  </View>
                  <View style={styles.roleGroupRow}>
                    {ROLES.map((r) => {
                      const isActive = role === r;
                      const roleColor = getRoleColor(r);
                      return (
                        <TouchableOpacity
                          key={r}
                          style={[
                            styles.roleTab,
                            isActive && styles.activeRoleTab,
                            isActive && { backgroundColor: roleColor }
                          ]}
                          onPress={() => setRole(r)}
                          activeOpacity={0.7}
                        >
                          <Ionicons 
                            name={getRoleIcon(r)} 
                            size={14} 
                            color={isActive ? colors.white : colors.textSecondary} 
                          />
                          <Text style={[styles.roleTabText, isActive && styles.activeRoleTabText]}>
                            {r}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* SUBMIT BUTTON */}
                <View style={styles.buttonWrapper}>
                  <PrimaryButton 
                    title={loading ? "Provisioning..." : "Add Person"}
                    onPress={handleCreateProfile}
                    loading={loading}
                    icon="person-add-outline"
                  />
                </View>
              </View>
            </Card>
          </View>
        </Animated.View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  centeredContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  backButton: {
    position: 'absolute',
    top: spacing.md + 8,
    left: spacing.md,
    width: 44,
    height: 44,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  headerIcon: {
    width: 72,
    height: 72,
    borderRadius: radii.xl,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
    borderWidth: 2,
    borderColor: colors.primary + '20',
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  formContainer: {
    width: '100%',
    maxWidth: 400,
  },
  formCard: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
    borderRadius: radii.xl,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
  },
  innerForm: {
    width: '100%',
    gap: spacing.md,
  },
  inputWrapper: {
    width: '100%',
  },
  inputLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  fieldLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  textInput: {
    width: '100%',
    height: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.text,
    marginBottom: 0,
  },
  roleGroupRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 40,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  activeRoleTab: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  roleTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  activeRoleTabText: {
    color: colors.white,
  },
  buttonWrapper: {
    width: '100%',
    marginTop: spacing.xs,
  },
});