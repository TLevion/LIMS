import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  Field,
  PrimaryButton,
  RoleCard,
  StatusBanner,
} from '../src/components/ui';
import { ROLE_META, ROLES } from '../src/config/constants';
import { useAuth } from '../src/context/AuthContext';
import { colors, radii, spacing } from '../src/theme';
import { ActionButton } from '../src/components/ActionButton';
export default function AuthScreen() {
  const { apiUrl, setApiUrl, login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Technician');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // Animation values
  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const slideAnim = React.useRef(new Animated.Value(30)).current;

  useEffect(() => {
    // Entry animation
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
    ]).start();
  }, []);

  async function handleSubmit() {
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Email and password are required.');
      return;
    }

    if (!apiUrl) {
      setError('Server address is not configured. Set EXPO_PUBLIC_API_URL and restart the app.');
      return;
    }

    setLoading(true);

    try {
      await setApiUrl(apiUrl);
      await login(trimmedEmail, password, role);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View 
            style={[
              styles.hero,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              }
            ]}
          >
            <View style={styles.logoRing}>
              <View style={styles.logoWrap}>
                <Ionicons name="flask" size={36} color={colors.textOnPrimary} />
              </View>
            </View>
            <Text style={styles.brand}>LIMS</Text>
            <Text style={styles.tagline}>Laboratory Inventory Management System</Text>
            <View style={styles.decorativeLine} />
          </Animated.View>

          <Animated.View 
            style={[
              styles.formCard,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              }
            ]}
          >
    

            <StatusBanner type="error" message={error} />

            <View style={styles.fieldsContainer}>
              <Field
                label="Email Address"
                value={email}
                onChangeText={setEmail}
                placeholder="Enter your email"
                autoCapitalize="none"
                keyboardType="email-address"
                icon="mail-outline"
              />
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password"
                secureTextEntry
                icon="lock-closed-outline"
              />
            </View>

            <Text style={styles.sectionLabel}>Select your access role</Text>
            <View style={styles.rolesContainer}>
              {ROLES.map((r) => (
                <RoleCard
                  key={r}
                  role={r}
                  meta={ROLE_META[r]}
                  selected={role === r}
                  onPress={() => setRole(r)}
                />
              ))}
            </View>

            <PrimaryButton
              title="Sign In"
              onPress={handleSubmit}
              loading={loading}
            />

            <View style={styles.infoBox}>
              <View style={styles.infoIcon}>
                <Ionicons name="information-circle" size={18} color={colors.info} />
              </View>
              <Text style={styles.infoText}>
                New users must be provisioned by an administrator
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.headerGradientEnd,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingBottom: spacing.xl,
  },
  hero: {
    alignItems: 'center',
    paddingTop: spacing.xl + 20,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  logoRing: {
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  logoWrap: {
    width: 80,
    height: 80,
    borderRadius: radii.xl,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.25)',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  brand: {
    fontSize: 38,
    fontWeight: '800',
    color: colors.textOnPrimary,
    letterSpacing: 2,
    marginTop: spacing.xs,
  },
  tagline: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    marginTop: spacing.xs,
    fontWeight: '500',
  },
  decorativeLine: {
    width: 60,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 2,
    marginTop: spacing.md,
  },
  formCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    padding: spacing.lg,
    paddingTop: spacing.xl,
    minHeight: 450,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  formSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
  },
  fieldsContainer: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  rolesContainer: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.infoBg,
    borderRadius: radii.md,
    padding: spacing.md,
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  infoIcon: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    backgroundColor: colors.info + '20',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: colors.info,
    fontWeight: '500',
    lineHeight: 16,
  },
});