import React, { useEffect, useRef } from 'react';
import { 
  TouchableOpacity, 
  Text, 
  StyleSheet, 
  Animated, 
  Easing,
  View
} from 'react-native';
import { colors } from '../theme';

export const ActionButton = ({
  title,
  loadingTitle = 'Loading',
  isLoading,
  onPress,
  variant = 'primary',
  disabled = false
}) => {
  // Continuous rotation driver for the spinner
  const spinValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isLoading) {
      // Setup the continuous loop matching the Figma variant timings
      Animated.loop(
        Animated.timing(spinValue, {
          toValue: 1,
          duration: 1000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ).start();
    } else {
      spinValue.setValue(0);
    }
  }, [isLoading]);

  // Interpolate degrees for the rotating circle matching the video frames
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  // Dynamically assign style backgrounds based on context actions
  const getVariantStyle = () => {
    switch (variant) {
      case 'danger': return styles.btnDanger;    // Lose item screen
      case 'archive': return styles.btnArchive;  // Order History archive
      case 'success': return styles.btnSuccess;  // Commit assets/add person
      default: return styles.btnPrimary;         // Generic Search lookup
    }
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isLoading || disabled}
      style={[styles.button, getVariantStyle(), (isLoading || disabled) && styles.disabledContainer]}
      activeOpacity={0.8}
    >
      {isLoading ? (
        <View style={styles.loadingContentFrame}>
          {/* Animated Spinner Ring */}
          <Animated.View style={[styles.spinnerRing, { transform: [{ rotate: spin }] }]}>
            <View style={styles.spinnerGradientSegment} />
          </Animated.View>
          <Text style={styles.buttonText}>{loadingTitle}</Text>
        </View>
      ) : (
        <Text style={styles.buttonText}>{title}</Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 48,
    borderRadius: 24, // Gives that pill-shape style from the video clip
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    marginVertical: 8,
    flexDirection: 'row',
  },
  btnPrimary: { backgroundColor: colors.gray800 }, // Custom dark aesthetic
  btnDanger: { backgroundColor: colors.red500 },
  btnArchive: { backgroundColor: colors.gray600 },
  btnSuccess: { backgroundColor: colors.emerald },
  disabledContainer: { opacity: 0.85 },
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  loadingContentFrame: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinnerRing: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    borderTopColor: colors.gray100, // Glowing edge
    borderRightColor: colors.gray100,
    marginRight: 10,
  },
  spinnerGradientSegment: {
    position: 'absolute',
    top: -2,
    left: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    borderBottomColor: 'rgba(243, 244, 246, 0.2)', // Faded out trail segment
  }
});