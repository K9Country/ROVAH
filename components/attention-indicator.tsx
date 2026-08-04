import { useEffect } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type AttentionIndicatorProps = {
  active: boolean;
  label: string;
  style?: StyleProp<ViewStyle>;
};

/** A high-contrast, motion-based indicator for a new actionable item. */
export function AttentionIndicator({ active, label, style }: AttentionIndicatorProps) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(pulse);
    pulse.value = active
      ? withRepeat(
          withSequence(withTiming(1, { duration: 650 }), withTiming(0, { duration: 650 })),
          -1,
          false,
        )
      : withTiming(0, { duration: 120 });

    return () => cancelAnimation(pulse);
  }, [active, pulse]);

  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(pulse.value, [0, 1], ['#A31515', '#FF4B4B']),
    opacity: 0.58 + pulse.value * 0.42,
    transform: [{ scale: 0.85 + pulse.value * 0.3 }],
  }));

  if (!active) return null;

  return (
    <Animated.View
      accessibilityLabel={label}
      accessibilityRole="image"
      style={[styles.dot, animatedStyle, style]}
    />
  );
}

const styles = StyleSheet.create({
  dot: {
    borderColor: '#FFFDF8',
    borderRadius: 10,
    borderWidth: 2,
    height: 18,
    position: 'absolute',
    right: -5,
    top: -5,
    width: 18,
    zIndex: 2,
  },
});
