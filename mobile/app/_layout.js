import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { colors } from '../src/theme';

function RouteGuard() {
  const { isReady, isAuthenticated } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;

    const onAuthScreen = segments[0] === 'AuthScreen';

    if (!isAuthenticated && !onAuthScreen) {
      router.replace('/AuthScreen');
    } else if (isAuthenticated && onAuthScreen) {
      router.replace('/');
    }
  }, [isReady, isAuthenticated, segments]);

  if (!isReady) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color={colors.primary || '#1E3A8A'} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AuthScreen" />
      <Stack.Screen name="index" /> 
      <Stack.Screen name="LookupScreen" />
      <Stack.Screen name="CartScreen" />
      <Stack.Screen name="CreateItemScreen" />
      <Stack.Screen name="DashboardScreen" />
      <Stack.Screen name="SettingsScreen" />
      <Stack.Screen name="AddPersonScreen" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <RouteGuard />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
});