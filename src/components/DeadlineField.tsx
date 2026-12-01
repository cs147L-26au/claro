import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { parseDeadline } from '../lib/deadline';
import type { DeadlineResult } from '../lib/deadline';
import { Field, s, theme } from './ui';

export function useDeadlineInput(initial = '') {
  const [text, setText] = useState(initial);
  // Resolve relative text against the day this form opened. Preview and submit
  // share this result, even if the form stays open across midnight.
  const [reference] = useState(() => new Date());
  const result = useMemo(() => parseDeadline(text, reference), [text, reference]);
  return { text, setText, result };
}

export function DeadlineField({ value, onChangeText, result, editable = true }: {
  value: string; onChangeText: (value: string) => void; result: DeadlineResult; editable?: boolean;
}) {
  const preview = result.date ? new Date(`${result.date}T12:00:00`).toLocaleDateString(undefined,
    { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';
  return <View style={{ gap: 8 }}>
    <Field label="Decision deadline (optional)" placeholder="e.g. next week, Dec 15, or not sure"
      value={value} onChangeText={onChangeText} maxLength={120} editable={editable} autoCapitalize="none" autoCorrect={false} />
    <Text accessibilityLiveRegion="polite" style={[s.small, preview ? { color: theme.teal } : undefined]}>
      {preview ? `Deadline: ${preview}${result.monthFirst ? ' · Month/day order' : ''}`
        : value.trim() && result.date === '' ? 'No deadline. Claro will suggest a pace.' : 'Try tomorrow, in two weeks, Dec 15, or not sure.'}
    </Text>
  </View>;
}
