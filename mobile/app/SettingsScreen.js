import React, { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context'; // 🌟 SAFE AREA ENFORCED
import { useAuth } from '../src/context/AuthContext';
import { colors, spacing, radii } from '../src/theme';

export default function SettingsScreen() {
  const { user, logout } = useAuth();
  
  // Animation values preserved perfectly
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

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
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  if (!user) return null;

  const getRoleColor = (role) => {
    switch(role) {
      case 'Admin': return colors.admin; // Deep purple matching Figma
      case 'Manager': return colors.amber; // Amber matching Figma
      case 'Technician': return colors.emerald; // Emerald matching Figma
      default: return colors.primary || colors.blue500;
    }
  };

  const getRoleIcon = (role) => {
    switch(role) {
      case 'Admin': return 'shield-checkmark';
      case 'Manager': return 'people';
      case 'Technician': return 'construct';
      default: return 'person';
    }
  };

  const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : 
                       user?.email ? user.email.charAt(0).toUpperCase() : 'U';
  const roleColor = getRoleColor(user?.role);
  const roleIcon = getRoleIcon(user?.role);

  return (
    // 🌟 Wrapped in SafeAreaView with 'top' edge specified to keep layout clean below the camera notch
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View 
          style={[
            styles.mainContentWrapper,
            {
              opacity: fadeAnim,
              transform: [
                { translateY: slideAnim },
                { scale: scaleAnim }
              ],
            }
          ]}
        >
          {/* PAGE HEADER SECTOR */}
          <View style={styles.headerSection}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="settings-outline" size={24} color={colors.slate600} style={styles.headerIcon} />
              <Text style={styles.headerText}>Settings</Text>
            </View>
            <Text style={styles.headerSubtext}>Manage your account details and preferences</Text>
          </View>

          {/* CORE DETAILS CARD COMPONENT */}
          <View style={styles.profileCard}>
            {/* Avatar Profile Masthead Banner */}
            <View style={styles.avatarBanner}>
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarText}>{userInitial}</Text>
              </View>
              <View style={styles.avatarMetadata}>
                <Text style={styles.userName}>{user?.name || 'Operator Name'}</Text>
                <Text style={styles.userDesignation}>{user?.designation || 'Unassigned Role'}</Text>
              </View>
            </View>
            
            {/* Account Details Form Body Block */}
            <View style={styles.cardContentBody}>
              <Text style={styles.cardSectionTitle}>Account Details</Text>
              
              <View style={styles.detailsGrid}>
                {/* Row 1: Full Name */}
                <View style={styles.gridItem}>
                  <Ionicons name="person-outline" size={18} color={colors.textMuted} style={styles.gridIcon} />
                  <View style={styles.fieldContent}>
                    <Text style={styles.fieldLabel}>Full Name</Text>
                    <Text style={styles.fieldValue}>{user?.name || 'N/A'}</Text>
                  </View>
                </View>

                {/* Row 2: Email Address */}
                <View style={styles.gridItem}>
                  <Ionicons name="mail-outline" size={18} color={colors.textMuted} style={styles.gridIcon} />
                  <View style={styles.fieldContent}>
                    <Text style={styles.fieldLabel}>Email Address</Text>
                    <Text style={styles.fieldValue}>{user?.email || 'N/A'}</Text>
                  </View>
                </View>

                {/* Row 3: System Role Badge Entry */}
                <View style={styles.gridItem}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.textMuted} style={styles.gridIcon} />
                  <View style={styles.fieldContent}>
                    <Text style={styles.fieldLabel}>System Role</Text>
                    <View style={[styles.roleBadge, { backgroundColor: roleColor + '15' }]}>
                      <Text style={[styles.roleBadgeText, { color: roleColor }]}>{user?.role || 'User'}</Text>
                    </View>
                  </View>
                </View>

                {/* Row 4: Designation */}
                <View style={styles.gridItem}>
                  <Ionicons name="briefcase-outline" size={18} color={colors.textMuted} style={styles.gridIcon} />
                  <View style={styles.fieldContent}>
                    <Text style={styles.fieldLabel}>Designation</Text>
                    <Text style={styles.fieldValue}>{user?.designation || 'N/A'}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* SECURE DE-PROVISIONING / SIGNOUT SECTOR */}
          <View style={styles.logoutCard}>
            <View style={styles.logoutTextContainer}>
              <Text style={styles.logoutCardTitle}>Sign Out</Text>
              <Text style={styles.logoutCardSubtitle}>End your current session securely</Text>
            </View>
            <TouchableOpacity style={styles.logoutBtn} onPress={logout} activeOpacity={0.8}>
              <Ionicons name="log-out-outline" size={16} color={colors.white} />
              <Text style={styles.logoutBtnText}>Sign Out</Text>
            </TouchableOpacity>
          </View>

          {/* SYSTEM VERSION FOOTER */}
          <View style={styles.versionContainer}>
            <Text style={styles.versionText}>LIMS v2.0.0</Text>
            <Text style={styles.versionSubtext}>Laboratory Inventory Management System</Text>
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.slate50, // Crisp slate layout container canvas background
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.md || 16,
    paddingVertical: spacing.xl || 24,
    alignItems: 'center',
  },
  mainContentWrapper: {
    width: '100%',
    maxWidth: 640, // Elegant layout limits matching desktop presentation profile bounds
  },
  headerSection: {
    marginBottom: 24,
    alignSelf: 'flex-start',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  headerIcon: {
    marginRight: 12,
  },
  headerText: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
  },
  headerSubtext: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 2,
  },
  profileCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xxl || 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
    marginBottom: 24,
  },
  avatarBanner: {
    backgroundColor: colors.slate50,
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: colors.background,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E0E7FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 20,
    shadowColor: colors.indigo700,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.indigo700,
  },
  avatarMetadata: {
    flex: 1,
  },
  userName: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  userDesignation: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  cardContentBody: {
    padding: 24,
  },
  cardSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate800,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 20,
  },
  detailsGrid: {
    rowGap: 20,
  },
  gridItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gridIcon: {
    marginTop: 2,
    marginRight: 12,
  },
  fieldContent: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
    marginBottom: 2,
  },
  fieldValue: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 2,
  },
  roleBadgeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  logoutCard: {
    backgroundColor: colors.rose50,
    borderWidth: 1,
    borderColor: colors.rose100,
    borderRadius: radii.xxl || 16,
    padding: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 16,
  },
  logoutTextContainer: {
    flex: 1,
    minWidth: 200,
  },
  logoutCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#9F1239',
  },
  logoutCardSubtitle: {
    fontSize: 14,
    color: colors.rose700,
    opacity: 0.8,
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.rose600,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radii.xl || 12,
    shadowColor: colors.rose600,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  logoutBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '500',
  },
  versionContainer: {
    marginTop: 32,
    alignItems: 'center',
    width: '100%',
  },
  versionText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    letterSpacing: 0.5,
  },
  versionSubtext: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
});