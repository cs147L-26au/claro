import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Body, Button, Card, Chip, Empty, Field, Heading, Icon, IconButton, Notice, Page, Sheet, s, theme } from '../../components/ui';
import { PlanResources } from '../../components/DecisionPlanDetails';
import { usePostDecisionTasks } from '../../lib/followups';
import { useAcceptedTaskPlans } from '../../lib/decision-plans';
import { dateWindowLabel, planDayLabel, scheduledActionMap } from '../../lib/plan-timing';
import { ActionDetails } from '../../components/ActionDetails';
import { ChecklistStack } from '../../components/ChecklistStack';
import { useStore } from '../../lib/store';
import { dateLabel, today, uid, validDate } from '../../lib/model';
import { calendarMonthDays } from '../../lib/deadline-selection';
import { groupCalendarActions, splitFinishedGroups, type CalendarActionGroup } from '../../lib/calendar-actions';

export default function Calendar() {
  const { date, addedTaskId, noticeId } = useLocalSearchParams<{ date?: string; addedTaskId?: string; addedTaskTitle?: string; noticeId?: string }>();
  const [selected, setSelected] = useState(today);
  useEffect(() => { if (date && validDate(date)) setSelected(date); }, [date]);
  const [year, month] = selected.split('-').map(Number);
  const days = new Date(year, month, 0).getDate();
  const prefix = selected.slice(0, 7);
  const monthDays = calendarMonthDays(prefix);
  const followups = usePostDecisionTasks();
  const { data } = useStore();
  const plans = useAcceptedTaskPlans();
  const plannedActions = useMemo(() => scheduledActionMap(plans.data), [plans.data]);
  const [openDecisionId, setOpenDecisionId] = useState('');
  const shownNotices = useRef(new Set<string>());
  const [banner, setBanner] = useState('');
  useEffect(() => {
    if (!noticeId || !addedTaskId || shownNotices.current.has(noticeId)) return;
    const saved = plans.data.find(plan => plan.taskId === addedTaskId && plan.status === 'accepted');
    if (!saved) return;
    const taskTitle = data.tasks.find(task => task.id === saved.taskId)?.title || saved.input.title;
    shownNotices.current.add(noticeId);
    setBanner(`${taskTitle} has been added to your calendar.`);
    router.setParams({ addedTaskId: undefined, addedTaskTitle: undefined, noticeId: undefined });
  }, [noticeId, addedTaskId, plans.data, data.tasks]);
  function openDecision(id: string) {
    const saved = plans.data.find(plan => plan.decisionId === id);
    if (saved) router.push({ pathname: '/task/[id]/decision', params: { id: saved.taskId } });
    else router.push({ pathname: '/decision/[id]', params: { id } });
  }
  const [adding, setAdding] = useState(false);
  const [decisionId, setDecisionId] = useState('');
  // The goal the new step belongs to, when added from that goal (skips choosing a decision).
  const [addingFor, setAddingFor] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState(selected);
  const [newId, setNewId] = useState(uid);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const groups = useMemo(() => groupCalendarActions(followups.data, plans.data, data.tasks, data.decisions),
    [followups.data, plans.data, data.tasks, data.decisions]);
  const [showAllDates, setShowAllDates] = useState(false);
  const visibleGroups = groups.flatMap(group => {
    const steps = showAllDates ? group.steps : group.steps.filter(step => {
      const timing = plannedActions.get(step.id);
      return timing ? selected >= timing.start && selected <= timing.end : selected === step.due_date;
    });
    return steps.length ? [{ ...group, steps, completed: steps.filter(step => step.done).length }] : [];
  });
  const { active: activeGroups, finished: finishedGroups } = splitFinishedGroups(visibleGroups);
  const deadlineCounts = new Map<string, number>();
  groups.filter(group => group.deadline).forEach(group => deadlineCounts.set(group.deadline, (deadlineCounts.get(group.deadline) || 0) + 1));
  const selectedDeadlines = groups.filter(group => group.deadline === selected);
  function refresh() { void followups.refresh(); void plans.refresh(); }
  const counts = new Map<string, number>();
  followups.data.filter(row => !row.done).forEach(row => {
    const timing = plannedActions.get(row.id);
    // Mark the whole suggested window, rather than presenting its first day as a deadline.
    for (let day = 1; day <= days; day++) {
      const date = `${prefix}-${String(day).padStart(2, '0')}`;
      if (date >= (timing?.start || row.due_date) && date <= (timing?.end || row.due_date)) counts.set(date, (counts.get(date) || 0) + 1);
    }
  });
  function moveMonth(delta: number) {
    const next = new Date(year, month - 1 + delta, 1);
    setSelected(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`);
  }
  async function save() {
    setBusy(true); setError('');
    try {
      await followups.create(decisionId, [{ id: newId, title, notes, dueDate }]);
      setSelected(dueDate); setAdding(false);
    } catch (e) { setError((e as { message?: string })?.message || 'Could not save this follow-up.'); }
    finally { setBusy(false); }
  }
  // The overarching goal: bolder and a step larger than its task titles (17). The list's count uses the same style.
  const goalTitle = { fontSize: 20, lineHeight: 26, fontWeight: '800' as const, color: theme.ink, letterSpacing: -0.3 };
  const renderGroup = (group: CalendarActionGroup) => <View key={group.decisionId} style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={goalTitle}>{group.title}</Text>
        <Text style={s.small}>{group.completed} of {group.steps.length} {showAllDates ? "steps complete" : "steps complete for this date"}</Text>
        <Text style={[s.label, { color: theme.teal }]}>{group.deadline ? `Finish by ${dateLabel(group.deadline)}`
          : plans.loading ? 'Loading plan deadline…' : plans.error ? 'Plan deadline unavailable' : 'No overall deadline set'}</Text>
      </View>
      <ChecklistStack title={group.title} showTitle={false} open={openDecisionId === group.decisionId} cards={group.steps.map(row => {
      const timing = plannedActions.get(row.id);
      const action = timing?.action;
      const stackOpen = openDecisionId === group.decisionId;
      const titleStyle = [s.title, { flex: 1 }, row.done && { textDecorationLine: 'line-through' as const, color: theme.ink }];
      return <View key={row.id} style={s.card}>
        {group.steps.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={`${stackOpen ? 'Fold' : 'Unfold'} tasks for ${group.title}`}
          accessibilityState={{ expanded: stackOpen }}
          onPress={() => setOpenDecisionId(current => current === group.decisionId ? '' : group.decisionId)}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 22 }} />}
        <View pointerEvents="box-none" style={s.row}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={`${row.done ? 'Reopen' : 'Complete'} ${row.title}`} accessibilityState={{ checked: row.done, disabled: busy }} disabled={busy}
            onPress={async () => { setBusy(true); setError(''); try { await followups.setDone(row.id, !row.done); } catch (e) { setError((e as { message?: string })?.message || 'Could not update follow-up.'); } finally { setBusy(false); } }}
            style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}>
            {/* Same checkbox as the Tasks screen. */}
            <View style={{ width: 25, height: 25, borderRadius: 8, borderWidth: 1.5, borderColor: theme.teal, backgroundColor: row.done ? theme.teal : 'white', alignItems: 'center', justifyContent: 'center' }}>
              {row.done && <Icon name="check" color="white" size={17} />}
            </View>
          </Pressable>
          <Text pointerEvents="none" style={titleStyle}>{row.title}</Text>
          {group.steps.length > 1 && <View pointerEvents="none"><Icon name={stackOpen ? 'close' : 'layers'} size={17} /></View>}
        </View>
        <Text pointerEvents="none" style={s.small}>{timing ? `${planDayLabel(timing.day)} · ${dateWindowLabel(timing.start, timing.end)}` : `Due date · ${dateLabel(row.due_date)}`}</Text>
        {action ? <><View pointerEvents="none"><ActionDetails action={action} /></View><PlanResources resources={action.resources} /></>
          : row.notes ? <View pointerEvents="none"><Body>{row.notes}</Body></View> : null}
      </View>;
      })} />
      <Pressable accessibilityRole="button" accessibilityLabel="View decision and plan" onPress={() => openDecision(group.decisionId)} style={{ minHeight: 36, justifyContent: 'center' }}>
        <Text style={[s.small, { color: theme.teal }]}>View decision & plan</Text>
      </Pressable>
      <Button secondary icon="plus" label={`Add a step to ${group.title} process`} onPress={() => openAdd(group.decisionId, group.title)} />
  </View>;
  function openAdd(id: string, goal: string) {
    setNewId(uid()); setDecisionId(id); setAddingFor(goal); setTitle(''); setNotes(''); setDueDate(selected); setError(''); setAdding(true);
  }
  return <Page title="Calendar" action={<IconButton name="history" label="Refresh actions and deadlines" onPress={refresh} />}>
    {banner ? <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[s.card, s.soft, s.row, { paddingVertical: 10 }]}>
      <Icon name="check" size={20} />
      <Text style={[s.label, { flex: 1, color: theme.teal }]}>{banner}</Text>
      <IconButton name="close" label="Dismiss calendar confirmation" onPress={() => setBanner('')} />
    </View> : null}
    <Heading>Calendar overview</Heading>

    <Card>
      <View style={s.between}>
        <IconButton name="back" label="Previous month" onPress={() => moveMonth(-1)} />
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[s.title, { flex: 1, textAlign: 'center', color: theme.teal }]}>{new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
        <IconButton name="arrow" label="Next month" onPress={() => moveMonth(1)} />
      </View>
      <View style={{ flexDirection: 'row' }}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => <Text key={i} style={[s.small, { flex: 1, minWidth: 0, textAlign: 'center' }]}>{day}</Text>)}</View>
      <View>
        {Array.from({ length: monthDays.length / 7 }, (_, week) => <View key={week} style={{ flexDirection: 'row' }}>
          {monthDays.slice(week * 7, week * 7 + 7).map((date, column) => {
            if (!date) return <View key={column} style={{ flex: 1, minWidth: 0 }} />;
            const active = selected === date;
            return <Pressable key={date} accessibilityRole="button" accessibilityLabel={`${dateLabel(date)}, ${counts.get(date) || 0} open actions, ${deadlineCounts.get(date) || 0} plan deadlines`}
              accessibilityState={{ selected: active }} onPress={() => { setSelected(date); setShowAllDates(false); }}
              style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 16, backgroundColor: active ? theme.teal : date === today() ? theme.soft : 'transparent', gap: 4 }}>
              <Text style={[s.label, { color: active ? theme.white : theme.ink }]}>{Number(date.slice(-2))}</Text>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: counts.has(date) ? active ? theme.white : theme.teal : 'transparent' }} />
                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: deadlineCounts.has(date) ? theme.gold : 'transparent' }} />
              </View>
            </Pressable>;
          })}
        </View>)}
      </View>
      <View style={[s.row, { justifyContent: 'center', flexWrap: 'wrap' }]}>
        <Text style={[s.small, { color: theme.teal }]}>● Action dates</Text>
        <Text style={s.small}><Text style={{ color: theme.gold }}>●</Text> Plan deadlines</Text>
      </View>
      <View style={{ alignItems: 'center' }}><Chip label="Today" onPress={() => setSelected(today())} /></View>
    </Card>
    <Heading>{dateLabel(selected)}</Heading>
    {selectedDeadlines.map(group => <Card key={`deadline-${group.decisionId}`} soft>
      <Text style={s.label}>Plan deadline · {group.title}</Text>
      <Body>{group.completed === group.steps.length ? 'All actions complete.' : `${group.steps.length - group.completed} action${group.steps.length - group.completed === 1 ? '' : 's'} remaining.`}</Body>
      <Button secondary label="View decision & plan" onPress={() => openDecision(group.decisionId)} />
    </Card>)}
    <View style={s.wrap}><Chip label="Selected date" selected={!showAllDates} onPress={() => setShowAllDates(false)} /><Chip label="All dates" selected={showAllDates} onPress={() => setShowAllDates(true)} /></View>
    <Body>{showAllDates ? "All steps across all dates." : "Steps for this date. Complete each step once within its suggested date range."}</Body>
    <Heading>{showAllDates ? "All planned steps" : "Steps for this date"}{activeGroups.length > 0 && <Text style={goalTitle}> ({activeGroups.length})</Text>}</Heading>
    {followups.loading && <ActivityIndicator accessibilityLabel="Loading follow-ups" color={theme.teal} />}
    {followups.error ? <><Notice error>{followups.error}</Notice><Button secondary label="Try again" onPress={followups.refresh} /></> : null}
    {plans.error ? <><Notice error>{plans.error}</Notice><Button secondary label="Reload plan details" onPress={plans.refresh} /></> : null}
    {!adding && error ? <Notice error>{error}</Notice> : null}
    {activeGroups.map(renderGroup)}
    {!followups.loading && !plans.loading && !followups.error && !plans.error && !activeGroups.length && <Empty icon="check"
      title={finishedGroups.length ? 'All steps complete' : showAllDates ? 'No actions yet' : 'No steps scheduled for this date'}
       />}
    {finishedGroups.length > 0 && <Button secondary label={showCompleted ? 'Hide completed actions' : `Show completed actions (${finishedGroups.length})`}
      onPress={() => setShowCompleted(value => !value)} />}
    {showCompleted && finishedGroups.map(renderGroup)}
    {/* Steps are normally added from their goal; this covers saved decisions with no ongoing goal here. */}
    {!activeGroups.length && data.decisions.length > 0 && <Button secondary icon="plus" label="Add a step to a saved decision" onPress={() => openAdd('', '')} />}
    <Sheet visible={adding} title={addingFor ? `Add a step to ${addingFor} process` : 'Add a step'} close={() => { if (!busy) setAdding(false); }}>
      {!addingFor && <><Heading>Which saved decision?</Heading>
      {data.decisions.length ? <View style={s.wrap}>{data.decisions.map(d => <Chip key={d.id} label={d.title} selected={decisionId === d.id} onPress={() => { if (!busy) setDecisionId(d.id); }} />)}</View> : <Body>Save a decision first, then add its steps here.</Body>}</>}
      <Field label="Step *" value={title} onChangeText={setTitle} maxLength={120} editable={!busy}  />
      <Field label="Due date *" value={dueDate} onChangeText={setDueDate} maxLength={10} editable={!busy}  />
      <Field label="Notes" value={notes} onChangeText={setNotes} maxLength={2000} multiline editable={!busy} />
      {error ? <Notice error>{error}</Notice> : null}
      <Button label="Save step" busy={busy} disabled={!decisionId || !title.trim()} onPress={save} />
    </Sheet>
  </Page>;
}
