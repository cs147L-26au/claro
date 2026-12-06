import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { researchProgressLines } from '../lib/research-progress';
import { Icon, s, theme } from './ui';

/** About the time it takes to say a short line aloud. */
const LINE_MS = 2800;

/** Shows, one at a time, what Claro is working on while a plan is researched. Done lines stay ticked. */
export function ResearchProgress({ input, priorities }: {
  input: { title: string; description: string; dueDate: string }; priorities: { name: string; weight: number }[];
}) {
  const lines = useMemo(() => researchProgressLines(input, priorities), [input, priorities]);
  const [shown, setShown] = useState(1);
  useEffect(() => {
    if (shown >= lines.length) return;
    const timer = setTimeout(() => setShown(count => count + 1), LINE_MS);
    return () => clearTimeout(timer);
  }, [shown, lines.length]);
  const visible = lines.slice(Math.max(0, shown - 4), shown);
  return <View style={{ gap: 8 }} accessibilityLiveRegion="polite" accessibilityLabel={`${lines[shown - 1]}…`}>
    {visible.map((line, i) => {
      const current = i === visible.length - 1;
      return <View key={shown - visible.length + i} style={[s.row, { gap: 10, opacity: current ? 1 : 0.55 }]}>
        <View style={{ width: 18, alignItems: 'center' }}>{current ? <Text style={{ color: theme.gold, fontSize: 16 }}>●</Text> : <Icon name="check" size={16} />}</View>
        <Text style={[current ? s.label : s.small, { flex: 1 }, current && { color: theme.teal }]}>{line}{current ? '…' : ''}</Text>
      </View>;
    })}
  </View>;
}
