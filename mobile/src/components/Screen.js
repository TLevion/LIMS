import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme';

export default function Screen({ children, scroll = true, padded = true }) {
  // Use scrollContent if padded is true, otherwise use explicit full flex configurations
  const contentStyle = padded 
    ? styles.scrollContent 
    : (scroll ? styles.scrollContentFlush : styles.viewContentFlush);

  const content = scroll ? (
    <ScrollView
      contentContainerStyle={contentStyle}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={contentStyle}>{children}</View>
  );

  return (
    // 🌟 FIXED: Restored 'top' edge validation to automatically push content safely beneath the device notch/status bar
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background || colors.gray50,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: 48,
  },
  scrollContentFlush: {
    flexGrow: 1,
  },
  // 🌟 FIXED: Created an explicit expanded flex frame block for non-scrollable layout screens
  viewContentFlush: {
    flex: 1,
  },
});