import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, View } from 'react-native';
import { s, theme } from './ui';

/** Fold the task cards as a group; individual tasks have no disclosure controls. */
export function ChecklistStack({ title, completed, cards, open, showTitle = true }: {
  title: string; completed?: number; cards: ReactNode[]; open: boolean; showTitle?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const height = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const canFold = cards.length > 1;
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (open) setMounted(true);
    const options = { duration: reduceMotion ? 0 : 260, easing: Easing.inOut(Easing.cubic), useNativeDriver: false };
    const animation = Animated.parallel([
      Animated.timing(height, { ...options, toValue: open ? contentHeight : 0 }),
      Animated.timing(progress, { ...options, toValue: open ? 1 : 0 }),
    ]);
    animation.start(({ finished }) => { if (finished && !open) setMounted(false); });
    return () => animation.stop();
  }, [open, contentHeight, reduceMotion, height, progress]);
  return <View style={{ gap: 8 }}>
    {showTitle && <Text style={s.title}>{title}</Text>}
    {completed !== undefined && <Text style={s.small}>{completed}/{cards.length} complete</Text>}
    <View>
      <View>
        {canFold && <Animated.View pointerEvents="none" accessible={false} style={{ position: 'absolute', top: 12, bottom: -12, left: 12, right: 12,
          borderRadius: 22, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.soft,
          opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }} />}
        {canFold && <Animated.View pointerEvents="none" accessible={false} style={{ position: 'absolute', top: 6, bottom: -6, left: 6, right: 6,
          borderRadius: 22, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.white,
          opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }} />}
        {cards[0]}
      </View>
      <Animated.View style={{ height, overflow: 'hidden' }} pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
        {mounted && <View onLayout={event => setContentHeight(event.nativeEvent.layout.height)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 12, gap: 12 }}>
          {cards.slice(1)}
        </View>}
      </Animated.View>
      {canFold && <Animated.View style={{ height: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }} />}
    </View>
  </View>;
}
