import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { dateLabel, today } from '../lib/model';
import { calendarMonthDays, deadlineSelectionLabel, noDeadline, selectDeadlineDay, shiftCalendarMonth, validDeadlineSelection } from '../lib/deadline-selection';
import type { DeadlineSelection } from '../lib/deadline-selection';
import { Button, Chip, Icon, IconButton, Sheet, s, theme } from './ui';

export function DeadlineField({ value, onChange, editable = true }: {
  value: DeadlineSelection; onChange: (value: DeadlineSelection) => void; editable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DeadlineSelection>(value);
  const [month, setMonth] = useState(today().slice(0, 7));
  const currentDay = today();
  const monthDays = calendarMonthDays(month);
  const ready = validDeadlineSelection(draft) && (draft.mode === 'none' || draft.end >= currentDay && (!draft.start || draft.start >= currentDay));
  function show() {
    setDraft(value.mode === 'none' ? { mode: 'date', start: '', end: '' } : value);
    const anchor = value.start || value.end;
    setMonth((anchor && anchor >= currentDay ? anchor : currentDay).slice(0, 7));
    setOpen(true);
  }
  return <>
    <View style={{ gap: 8 }}>
      <Text style={s.label}>When would you like to finish? (optional)</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Choose completion date. ${deadlineSelectionLabel(value)}`} disabled={!editable} onPress={show}
        style={[s.input, s.between, { opacity: editable ? 1 : 0.5 }]}>
        <Text style={[s.body, { flex: 1, color: theme.ink }]}>{value.mode === 'none' ? 'Choose a date or date range' : deadlineSelectionLabel(value)}</Text>
        <Icon name="calendar" />
      </Pressable>

    </View>
    <Sheet visible={open} title="Choose your timing" close={() => setOpen(false)}>
      <View style={s.wrap}>
        <Chip label="By a date" selected={draft.mode === 'date'} onPress={() => setDraft({ mode: 'date', start: '', end: draft.end })} />
        <Chip label="Finish between" selected={draft.mode === 'range'} onPress={() => setDraft({ mode: 'range', start: '', end: '' })} />
        <Chip label="No deadline" selected={draft.mode === 'none'} onPress={() => setDraft(noDeadline())} />
      </View>

      {draft.mode !== 'none' && <View style={[s.card, { paddingHorizontal: 10 }]}>
        <View style={s.row}>
          <IconButton name="back" label="Previous month" disabled={month <= currentDay.slice(0, 7)} onPress={() => setMonth(shiftCalendarMonth(month, -1))} />
          <Text accessibilityRole="header" style={[s.title, { flex: 1, textAlign: 'center' }]}>{new Date(`${month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
          <IconButton name="arrow" label="Next month" onPress={() => setMonth(shiftCalendarMonth(month, 1))} />
        </View>
        <View style={{ flexDirection: 'row' }}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <Text key={day} style={[s.small, { flex: 1, minWidth: 0, textAlign: 'center' }]}>{day}</Text>)}</View>
        <View>
          {Array.from({ length: monthDays.length / 7 }, (_, week) => <View key={week} style={{ flexDirection: 'row' }}>
            {monthDays.slice(week * 7, week * 7 + 7).map((date, index) => {
              if (!date) return <View key={`empty-${index}`} style={{ flex: 1, minWidth: 0, height: 44 }} />;
              const endpoint = date === draft.start || date === draft.end;
              const within = draft.mode === 'range' && !!draft.start && !!draft.end && date >= draft.start && date <= draft.end;
              const past = date < currentDay;
              return <Pressable key={date} accessibilityRole="button" accessibilityLabel={dateLabel(date)} accessibilityState={{ selected: endpoint || within, disabled: past }}
                disabled={past} onPress={() => setDraft(selectDeadlineDay(draft, date))}
                style={{ flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: endpoint ? 22 : 0,
                  backgroundColor: endpoint ? theme.teal : within ? theme.soft : 'transparent', opacity: past ? 0.3 : 1 }}>
                <Text style={[s.label, { color: endpoint ? 'white' : theme.ink }]}>{Number(date.slice(-2))}</Text>
              </Pressable>;
            })}
          </View>)}
        </View>
        <Text accessibilityLiveRegion="polite" style={[s.small, { textAlign: 'center', color: theme.teal }]}>{draft.mode === 'range' && !draft.end
          ? draft.start ? `Earliest: ${dateLabel(draft.start)}. Now choose the latest date.` : 'Choose the earliest finish date.'
          : deadlineSelectionLabel(draft)}</Text>
      </View>}
      <Button label={draft.mode === 'none' ? 'Keep timing open' : draft.mode === 'range' ? 'Use this date range' : 'Use this date'} disabled={!ready}
        onPress={() => { onChange(draft); setOpen(false); }} />
    </Sheet>
  </>;
}
