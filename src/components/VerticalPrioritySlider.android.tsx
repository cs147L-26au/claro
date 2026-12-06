import { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import type { VerticalPrioritySliderProps } from './VerticalPrioritySlider';
import { importanceLabel } from '../lib/priority-display';
import { theme } from './ui';

const HEIGHT = 164;
const THUMB = 26;
const TRAVEL = HEIGHT - THUMB;
const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

// Use a vertical touch surface on Android instead of rotating a horizontal SeekBar.
export default function VerticalPrioritySlider({ label, value, color, disabled, onChange }: VerticalPrioritySliderProps) {
  const latest = useRef({ disabled, onChange });
  latest.current = { disabled, onChange };
  const startY = useRef(0);
  const responder = useMemo(() => {
    const update = (y: number) => {
      if (!latest.current.disabled) latest.current.onChange(clamp((1 - (y - THUMB / 2) / TRAVEL) * 100));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => !latest.current.disabled,
      onPanResponderGrant: event => {
        startY.current = event.nativeEvent.locationY;
        update(startY.current);
      },
      onPanResponderMove: (_event, gesture) => update(startY.current + gesture.dy),
      // Keep a drag that started on the slider from scrolling its parent page.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    });
  }, []);
  const current = clamp(value);
  return <View {...responder.panHandlers} accessible accessibilityRole="adjustable"
    accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
    accessibilityValue={{ min: 0, max: 100, now: current, text: importanceLabel(current) }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={({ nativeEvent }) => {
      if (disabled) return;
      if (nativeEvent.actionName === 'increment') onChange(clamp(current + 5));
      if (nativeEvent.actionName === 'decrement') onChange(clamp(current - 5));
    }}
    style={{ width: 44, height: HEIGHT, opacity: disabled ? 0.5 : 1 }}>
    <View pointerEvents="none" style={{ position: 'absolute', top: THUMB / 2, bottom: THUMB / 2, left: 18, width: 8, borderRadius: 4, backgroundColor: theme.soft }} />
    <View pointerEvents="none" style={{ position: 'absolute', bottom: THUMB / 2, left: 18, width: 8, height: TRAVEL * current / 100, borderRadius: 4, backgroundColor: color }} />
    <View pointerEvents="none" style={{ position: 'absolute', top: TRAVEL * (1 - current / 100), left: 9, width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 3, borderColor: theme.white, backgroundColor: color }} />
  </View>;
}
