import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from 'react-native';
import { Icon, s } from './ui';

export function PlanStep({ title, open, onToggle, children, leading, done = false }: {
  title: string; open: boolean; onToggle: () => void; children: ReactNode; leading?: ReactNode; done?: boolean;
}) {
  const [mounted, setMounted] = useState(open);
  const [contentHeight, setContentHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const height = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (open) setMounted(true);
    const animation = Animated.parallel([
      Animated.timing(height, { toValue: open ? contentHeight : 0, duration: reduceMotion ? 0 : 240, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      Animated.timing(progress, { toValue: open ? 1 : 0, duration: reduceMotion ? 0 : 240, useNativeDriver: false }),
    ]);
    animation.start(({ finished }) => { if (finished && !open) setMounted(false); });
    return () => animation.stop();
  }, [open, contentHeight, reduceMotion, height, progress]);

  return <View>
    <View style={[s.row, { gap: 4 }]}>
    {leading}
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={onToggle}
      style={({ pressed }) => [s.between, { flex: 1, minHeight: 48, paddingVertical: 8, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[s.label, { flex: 1, lineHeight: 22 }, done && { textDecorationLine: 'line-through' }]}>{title}</Text>
      <Animated.View style={{ transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }}>
        <Icon name="plus" size={18} />
      </Animated.View>
    </Pressable>
    </View>
    <Animated.View style={{ height, overflow: 'hidden' }} pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
      {mounted && <View onLayout={event => setContentHeight(event.nativeEvent.layout.height)}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 4, paddingBottom: 14, gap: 12 }}>
        {children}
      </View>}
    </Animated.View>
  </View>;
}
