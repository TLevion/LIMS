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
      case 'Admin': return '#7C3AED'; // Deep purple matching Figma
      case 'Manager': return '#F59E0B'; // Amber matching Figma
      case 'Technician': return '#10B981'; // Emerald matching Figma
      default: return colors.primary || '#3B82F6';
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
              <Ionicons name="settings-outline" size={24} color="#475569" style={styles.headerIcon} />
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
                  <Ionicons name="person-outline" size={18} color="#94A3B8" style={styles.gridIcon} />
                  <View style={styles.fieldContent}>
                    <Text style={styles.fieldLabel}>Full Name</Text>
                    <Text style={styles.fieldValue}>{user?.name || 'N/A'}</Text>
                  </View>
                </View>

                {/* Row 2: Email Address */}
                <View style={styles.gridItem}>
                  <Ionicons name="mail-outline" size={18} color="#94A3B8" style={styles.gridIcon} />
                  <View style={styles.fieldContent}>
                    <Text style={styles.fieldLabel}>Email Address</Text>
                    <Text style={styles.fieldValue}>{user?.email || 'N/A'}</Text>
                  </View>
                </View>

                {/* Row 3: System Role Badge Entry */}
                <View style={styles.gridItem}>
                  <Ionicons name="shield-checkmark-outline" size={18} color="#94A3B8" style={styles.gridIcon} />
                  <View style={styles.fieldContent}>
                    <Text style={styles.fieldLabel}>System Role</Text>
                    <View style={[styles.roleBadge, { backgroundColor: roleColor + '15' }]}>
                      <Text style={[styles.roleBadgeText, { color: roleColor }]}>{user?.role || 'User'}</Text>
                    </View>
                  </View>
                </View>

                {/* Row 4: Designation */}
                <View style={styles.gridItem}>
                  <Ionicons name="briefcase-outline" size={18} color="#94A3B8" style={styles.gridIcon} />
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
              <Ionicons name="log-out-outline" size={16} color="#fff" />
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
    backgroundColor: '#F8FAFC', // Crisp slate layout container canvas background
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
    color: '#0F172A',
  },
  headerSubtext: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 2,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.xxl || 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
    marginBottom: 24,
  },
  avatarBanner: {
    backgroundColor: '#F8FAFC',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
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
    shadowColor: '#4338CA',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#4338CA',
  },
  avatarMetadata: {
    flex: 1,
  },
  userName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  userDesignation: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  cardContentBody: {
    padding: 24,
  },
  cardSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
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
    color: '#64748B',
    marginBottom: 2,
  },
  fieldValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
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
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FFE4E6',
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
    color: '#BE123C',
    opacity: 0.8,
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E11D48',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radii.xl || 12,
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  logoutBtnText: {
    color: '#FFFFFF',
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
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  versionSubtext: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
    textAlign: 'center',
  },
});