import { Pressable, Text, View } from 'react-native';
import type { Factor } from '../lib/model';
import VerticalPrioritySlider from './VerticalPrioritySlider';
import { PriorityChart } from './PriorityChart';
import { Icon, s, theme } from './ui';

export function PrioritySliders({ factors, disabled, onChange, title, onExplain, onManageFactors }: {
  factors: Factor[]; disabled?: boolean; onChange: (id: string, weight: number) => void; title: string;
  showLegend?: boolean; onExplain?: (factor: Factor) => void;
  onManageFactors?: () => void;
}) {
  const columns = factors.length <= 5 ? factors.length : 4;
  return <View style={[s.card, { paddingHorizontal: 8, gap: 16 }]}>
    <PriorityChart factors={factors} large centerLabel={title} showLegend={false} />

    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 20 }}>
    {factors.map(f => <View key={f.id} style={{ width: `${100 / columns}%`, alignItems: 'center', gap: 8 }}>
      <Text style={s.small}>High</Text>
      <VerticalPrioritySlider label={`${f.name} importance`} value={f.weight} color={f.color} disabled={disabled} onChange={value => onChange(f.id, value)} />
      <Text style={s.small}>Low</Text>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: f.color }} />
      <Text style={{ alignSelf: 'stretch', minHeight: 32, color: theme.ink, fontSize: 11, lineHeight: 16, fontWeight: '600', textAlign: 'center', paddingHorizontal: 2 }}>
        {f.name === 'Sustainability' ? 'Sustain\u00adability' : f.name}
      </Text>
      {onExplain && <Pressable accessibilityRole="button" accessibilityLabel={`Why we suggest ${f.name}`}
        disabled={disabled} onPress={() => onExplain(f)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={[s.small, { color: theme.teal }]}>Why?</Text>
      </Pressable>}
    </View>)}
    </View>
    {onManageFactors && <Pressable accessibilityRole="button" accessibilityLabel="Add or edit task factors" disabled={disabled}
      onPress={onManageFactors} style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
        minHeight: 44, paddingHorizontal: 12, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
      <Icon name="plus" size={16} /><Text style={[s.label, { color: theme.teal }]}>Add factors</Text>
    </Pressable>}
  </View>;
}
