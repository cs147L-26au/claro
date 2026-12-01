import { Pressable, Text, View } from 'react-native';
import type { Factor } from '../lib/model';
import Slider from '@react-native-community/slider';
import { Icon, s, theme } from './ui';

export function PrioritySliders({ factors, disabled, onChange, onExplain, onManageFactors }: {
  factors: Factor[]; disabled?: boolean; onChange: (id: string, weight: number) => void; title: string;
  showLegend?: boolean; onExplain?: (factor: Factor) => void;
  onManageFactors?: () => void;
}) {
  return <View style={s.card}>
    <Text style={s.small}>Rate each priority from 0 to 100.</Text>
    {factors.map(f => <View key={f.id} style={{ gap: 4 }}>
      <View style={s.between}>
        <Text style={[s.label, { flex: 1 }]}>{f.name}</Text>
        <Text style={[s.label, { color: theme.teal }]}>{f.weight} / 100</Text>
      </View>
      <Slider accessibilityLabel={f.name} minimumValue={0} maximumValue={100} step={1}
        value={f.weight} disabled={disabled} onValueChange={value => onChange(f.id, value)}
        minimumTrackTintColor={theme.teal} maximumTrackTintColor={theme.border} thumbTintColor={theme.teal} style={{ height: 44 }} />
      {onExplain && <Pressable accessibilityRole="button" accessibilityLabel={`Why we suggest ${f.name}`}
        disabled={disabled} onPress={() => onExplain(f)} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
        <Text style={[s.small, { color: theme.teal }]}>Why?</Text>
      </Pressable>}
    </View>)}
    {onManageFactors && <Pressable accessibilityRole="button" accessibilityLabel="Add or edit task factors" disabled={disabled}
      onPress={onManageFactors} style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
        minHeight: 44, paddingHorizontal: 12, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
      <Icon name="plus" size={16} /><Text style={[s.label, { color: theme.teal }]}>Add factors</Text>
    </Pressable>}
  </View>;
}
