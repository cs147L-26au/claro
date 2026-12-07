import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { usePostDecisionTasks } from '../lib/followups';
import { useAcceptedTaskPlans } from '../lib/decision-plans';
import { useStore } from '../lib/store';
import { groupCalendarActions } from '../lib/calendar-actions';
import { dateWindowLabel, planDayLabel, scheduledActionMap } from '../lib/plan-timing';
import { dateLabel } from '../lib/model';
import { ChecklistStack } from './ChecklistStack';
import { Heading, Icon, Notice, s, theme } from './ui';

export function UpcomingFollowUps({ showEmpty = false }: { showEmpty?: boolean }) {
  const followups = usePostDecisionTasks();
  const plans = useAcceptedTaskPlans();
  const { data } = useStore();
  const groups = useMemo(() => groupCalendarActions(followups.data, plans.data, data.tasks, data.decisions),
    [followups.data, plans.data, data.tasks, data.decisions]);
  const scheduled = useMemo(() => scheduledActionMap(plans.data), [plans.data]);
  const [openDecisionId, setOpenDecisionId] = useState('');
  const [busyId, setBusyId] = useState('');
  const writing = useRef(false);
  const [error, setError] = useState('');
  async function toggle(id: string, done: boolean) {
    if (writing.current) return;
    writing.current = true; setBusyId(id); setError('');
    try { await followups.setDone(id, done); await followups.refresh(); }
    catch (e) { setError((e as { message?: string })?.message || 'Could not update this step. Please try again.'); }
    finally { writing.current = false; setBusyId(''); }
  }
  return <>
    <Heading>Post-decision tasks</Heading>
    {followups.error || plans.error || error ? <Notice error>{error || followups.error || plans.error}</Notice> : null}
    {followups.loading && !groups.length ? <ActivityIndicator color={theme.teal} accessibilityLabel="Loading checklist" /> : null}
    {showEmpty && !followups.loading && !plans.loading && !followups.error && !plans.error && !groups.length && <View style={{ gap: 6 }}><Text style={s.label}>No follow-up steps yet</Text><Text style={s.body}>Once you add a decision plan to your calendar, its next steps will appear here.</Text></View>}
    {groups.map(group => {
      const saved = plans.data.find(plan => plan.decisionId === group.decisionId);
      const open = openDecisionId === group.decisionId;
      const toggleStack = () => setOpenDecisionId(current => current === group.decisionId ? '' : group.decisionId);
      return <View key={group.decisionId} style={{ gap: 8 }}>
        <ChecklistStack title={group.title} completed={group.completed} open={open} cards={group.steps.map(row => {
          const detail = scheduled.get(row.id);
          return <View key={row.id} style={[s.card, { gap: 6, paddingVertical: 14 }]}>
            {group.steps.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={`${open ? 'Fold' : 'Unfold'} tasks for ${group.title}`}
              accessibilityState={{ expanded: open }} onPress={toggleStack}
              style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 22 }} />}
            <View pointerEvents="none" style={s.between}>
              <Text style={[s.small, { flex: 1, color: theme.teal, fontWeight: '600' }]}>{detail
                ? `${planDayLabel(detail.day)} · ${dateWindowLabel(detail.start, detail.end)}` : dateLabel(row.due_date)}</Text>
              {group.steps.length > 1 && <Icon name={open ? 'close' : 'layers'} size={18} />}
            </View>
            <View pointerEvents="box-none" style={[s.row, { gap: 6 }]}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={`${row.done ? 'Reopen' : 'Complete'} ${row.title}`}
                accessibilityState={{ checked: row.done, disabled: Boolean(busyId) }} disabled={Boolean(busyId)}
                onPress={() => void toggle(row.id, !row.done)} style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}>
                {busyId === row.id ? <ActivityIndicator color={theme.teal} /> : <View style={{ width: 24, height: 24, borderWidth: 1.5, borderColor: theme.teal,
                  borderRadius: 7, backgroundColor: row.done ? theme.teal : theme.white, alignItems: 'center', justifyContent: 'center' }}>
                  {row.done && <Icon name="check" size={16} color="white" />}
                </View>}
              </Pressable>
              <Text pointerEvents="none" style={[s.label, { flex: 1, lineHeight: 22 }, row.done && { textDecorationLine: 'line-through' }]}>{row.title}</Text>
            </View>
          </View>;
        })} />
        <Pressable accessibilityRole="button" onPress={() => saved ? router.push({ pathname: '/task/[id]/decision', params: { id: saved.taskId } })
          : router.push({ pathname: '/calendar', params: { date: group.steps[0].due_date } })} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={[s.label, { color: theme.teal }]}>View full plan</Text>
        </Pressable>
      </View>;
    })}
  </>;
}
