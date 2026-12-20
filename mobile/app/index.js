import React, { useState, useRef, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, Animated, ActivityIndicator, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import Screen from '../src/components/Screen';
import { Card, StatusBanner } from '../src/components/ui';
import { useAuth } from '../src/context/AuthContext';
import { canManageInventory } from '../src/config/constants';
import { colors, spacing, radii } from '../src/theme';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

export default function HomeScreen() {
  const router = useRouter();
  const { api, apiUrl, user } = useAuth();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  
  // Adjusted array sizing buffer up to 8 to comfortably accommodate new cards safely
  const cardAnimations = useRef([...Array(8)].map(() => new Animated.Value(0.5))).current;
  const gearRotate = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Main entrance animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();

    // Staggered card animations
    cardAnimations.forEach((anim, index) => {
      Animated.delay(index * 100).start(() => {
        Animated.spring(anim, {
          toValue: 1,
          friction: 6,
          tension: 50,
          useNativeDriver: true,
        }).start();
      });
    });

    // Rotate gear animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(gearRotate, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(gearRotate, {
          toValue: 0,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const canManage = canManageInventory(user);
  const displayName = user?.name || user?.email?.split('@')[0] || 'Operator';
  const shortApiUrl = apiUrl?.replace('http://', '').replace('https://', '') || 'unknown-host';

  // 🎴 MATRIX UTILITY CARDS DESIGN BLOCK
  const functionalCards = [
    {
      title: 'Inventory Lookup',
      subtitle: 'Search assets, check stock, or lock tools.',
      icon: 'search-outline',
      color: colors.primary,
      route: '/LookupScreen',
      show: true,
    },
    {
      title: 'Active Custody',
      subtitle: 'Review and release active hardware locks.',
      icon: 'lock-closed-outline',
      color: '#FF9800',
      route: '/CartScreen',
      show: true,
    },
    {
      title: 'Order History',
      subtitle: 'Log incoming supply shipments and upload documentation.',
      icon: 'receipt-outline',
      color: colors.emerald, // Emerald green theme for logistics and supply pipelines
      route: '/OrderHistoryScreen', // Points directly to your expo-router view file target
      show: true,
    },
    {
      title: 'Create New Asset',
      subtitle: 'Provision new tracking units into the schema.',
      icon: 'add-circle-outline',
      color: '#4CAF50',
      route: '/CreateItemScreen',
      show: canManage, 
    },
    {
      title: 'Metrics & Analytics',
      subtitle: 'View global dashboard performance distributions.',
      icon: 'bar-chart-outline',
      color: '#9C27B0',
      route: '/DashboardScreen',
      show: canManage,
    },
  ];

  async function handleHealthCheck() {
    setLoading(true);
    setStatus(null);
    try {
      const result = await api.checkHealth();
      setStatus({
        type: 'success',
        message: `Connected — database ${result.database || 'online'}`,
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message || 'Could not reach the API.',
      });
    } finally {
      setLoading(false);
    }
  }

  // Gear rotation interpolation
  const spin = gearRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Screen style={styles.container}>
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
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
          {/* WELCOME CARD WITH SETTINGS GEAR */}
          <View style={styles.welcomeCard}>
            <View style={styles.welcomeHeader}>
              <View style={styles.welcomeLeft}>
                <View style={styles.welcomeIconWrapper}>
                  <View style={styles.welcomeIconRing}>
                    <Ionicons name="flask" size={28} color={colors.primary} />
                  </View>
                </View>
                <View style={styles.welcomeTextContainer}>
                  <Text style={styles.welcomeGreeting}>Welcome back</Text>
                  <Text style={styles.welcomeName}>{displayName}</Text>
                  <View style={[styles.roleBadge, { backgroundColor: getRoleColor(user?.role) + '15' }]}>
                    <Ionicons name={getRoleIcon(user?.role)} size={12} color={getRoleColor(user?.role)} />
                    <Text style={[styles.roleBadgeText, { color: getRoleColor(user?.role) }]}>
                      {user?.role || 'Technician'} • Active Session
                    </Text>
                  </View>
                </View>
              </View>
              
              {/* Settings Gear Icon */}
              <TouchableOpacity 
                style={styles.settingsButton}
                onPress={() => router.push('/SettingsScreen')}
                activeOpacity={0.7}
              >
                <Animated.View style={{ transform: [{ rotate: spin }] }}>
                  <Ionicons name="settings-outline" size={28} color={colors.text || '#333'} />
                </Animated.View>
              </TouchableOpacity>
            </View>

            {user?.role === 'Admin' && (
              <TouchableOpacity 
                style={styles.addPersonBtn}
                onPress={() => router.push('/AddPersonScreen')}
                activeOpacity={0.8}
              >
                <Ionicons name="person-add-outline" size={18} color={colors.white} />
                <Text style={styles.addPersonBtnText}>Add Person</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* SECTION TITLE */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLine} />
            <Text style={styles.sectionHeaderTitle}>Quick Actions</Text>
            <View style={styles.sectionHeaderLine} />
          </View>

          {/* GRID CARDS */}
          <View style={styles.gridContainer}>
            {functionalCards
              .filter(card => card.show)
              .map((card, idx) => {
                const cardAnim = cardAnimations[idx] || new Animated.Value(1);
                return (
                  <Animated.View
                    key={idx}
                    style={[
                      styles.menuCardWrapper,
                      {
                        opacity: cardAnim,
                        transform: [{ scale: cardAnim }],
                      }
                    ]}
                  >
                    <TouchableOpacity
                      style={styles.menuCard}
                      onPress={() => router.push(card.route)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.cardIconWrapper, { backgroundColor: card.color + '12' }]}>
                        <Ionicons name={card.icon} size={24} color={card.color} />
                      </View>
                      <View style={styles.cardTextContent}>
                        <Text style={styles.cardTitle}>{card.title}</Text>
                        <Text style={styles.cardSubtitle}>{card.subtitle}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  </Animated.View>
                );
              })}
          </View>

          {/* SYSTEM CONNECTION CARD */}
          {/* <Card style={styles.connectionCard}>
            <View style={styles.connectionHeader}>
              <View style={styles.connectionIconWrapper}>
                <Ionicons name="server-outline" size={20} color={colors.primary} />
              </View>
              <View>
                <Text style={styles.connectionTitle}>System Connection</Text>
                <View style={styles.endpointRow}>
                  <Ionicons name="cloud-outline" size={14} color={colors.textMuted} />
                  <Text style={styles.endpointText} numberOfLines={1}>{shortApiUrl}</Text>
                </View>
              </View>
              <View style={styles.statusDot} />
            </View>

            <StatusBanner type={status?.type} message={status?.message} />
            
            <TouchableOpacity 
              style={[styles.healthButton, loading && styles.healthButtonLoading]}
              onPress={handleHealthCheck}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.loadingText}>Testing Connection...</Text>
                </View>
              ) : (
                <>
                  <Ionicons name="sync-outline" size={16} color={colors.primary} />
                  <Text style={styles.healthButtonText}>Test Connection</Text>
                </>
              )}
            </TouchableOpacity>
          </Card> */}

          {/* VERSION FOOTER */}
          <View style={styles.versionFooter}>
            <Text style={styles.versionText}>LIMS v1.0B</Text>
            <Text style={styles.versionSubtext}>Electronics Interconnect Engineering</Text>
          </View>
        </Animated.View>
      </ScrollView>
    </Screen>
  );
}

// Helper functions
function getRoleColor(role) {
  switch(role) {
    case 'Admin': return colors.admin;
    case 'Manager': return colors.amber;
    case 'Technician': return colors.emerald;
    default: return colors.primary;
  }
}

function getRoleIcon(role) {
  switch(role) {
    case 'Admin': return 'shield-checkmark';
    case 'Manager': return 'people';
    case 'Technician': return 'construct';
    default: return 'person';
  }
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: colors.slate50 
  },
  scrollContent: { 
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  content: { 
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  welcomeCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  welcomeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  welcomeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  welcomeIconWrapper: {
    flexShrink: 0,
  },
  welcomeIconRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary + '10',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.primary + '20',
  },
  welcomeTextContainer: {
    flex: 1,
  },
  welcomeGreeting: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '500',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  welcomeName: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.nearBlack,
    marginBottom: 4,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  settingsButton: {
    width: 48,
    height: 48,
    borderRadius: radii.full,
    backgroundColor: '#F1F4F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    flexShrink: 0,
  },
  addPersonBtn: {
    backgroundColor: colors.admin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    marginTop: spacing.md,
    shadowColor: colors.admin,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  addPersonBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  sectionHeaderLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E9F0',
  },
  sectionHeaderTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  gridContainer: {
    width: '100%',
    maxWidth: 420,
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  menuCardWrapper: {
    width: '100%',
  },
  menuCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  cardIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    flexShrink: 0,
  },
  cardTextContent: {
    flex: 1,
    marginRight: spacing.sm,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.nearBlack,
    marginBottom: 2,
  },
  cardSubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 16,
  },
  versionFooter: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginTop: spacing.xs,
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
  },
});