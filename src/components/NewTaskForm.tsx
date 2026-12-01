import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Body, Button, Field, Heading, Notice, Page, s } from './ui';
import { TaskPriorityCard } from './TaskPriorityCard';
import { DeadlineField, useDeadlineInput } from './DeadlineField';
import { validateDecisionBrief } from '../lib/decision-ai';
import { uid, validateFactors } from '../lib/model';
import type { Factor } from '../lib/model';
import { useAuth } from '../lib/auth';
import { useStore } from '../lib/store';
import { createTaskWithPriorities, getEffectivePriorities, saveTaskPriorities } from '../lib/priorities';

/**
 * Add a task in one screen. Priorities start preset from the account (set in onboarding or on the
 * Priorities tab), so owners never wait for them; "Edit priorities" adjusts them for this task only.
 */
export function NewTaskForm() {
  const { session } = useAuth();
  const { data, refresh, save } = useStore();
  const [newId] = useState(uid);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const { text: dueDate, setText: setDueDate, result: deadline } = useDeadlineInput();
  const [draft, setDraft] = useState<Factor[]>(() => data.factors.map(f => ({ ...f })));
  const [customized, setCustomized] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const created = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  // Follow account priorities that load or change while this screen is open, until the owner customizes them.
  useEffect(() => { if (!customized && !created.current) setDraft(data.factors.map(f => ({ ...f }))); }, [data.factors, customized]);
  // Coming back from the decision screen: show what was saved for this task.
  useFocusEffect(useCallback(() => {
    if (!created.current) return;
    getEffectivePriorities(newId).then(factors => { if (active.current) setDraft(factors); }).catch(() => {});
  }, [newId]));

  async function decide() {
    if (savingRef.current) return;
    setError('');
    if (deadline.date === null) { setError(deadline.error); return; }
    let brief;
    try { brief = validateDecisionBrief({ title, description, dueDate: deadline.date }); }
    catch (e) { setError((e as Error).message); return; }
    if (!validateFactors(draft)) { setError('Keep 2–8 priorities rated from 0 to 100.'); return; }
    if (!session) { setError('Sign in again before saving your decision.'); return; }
    Keyboard.dismiss();
    savingRef.current = true; setSaving(true);
    try {
      const record = { id: newId, title: brief.title, notes: brief.description, dueDate: brief.dueDate, done: false };
      // Unchanged priorities keep following the account's; edited ones are saved for this task only.
      const factors = customized ? draft : undefined;
      if (created.current) {
        await save(d => {
          if (!d.tasks.some(task => task.id === newId)) throw new Error('This task is no longer available. Return to Tasks and reopen it.');
          return { ...d, tasks: d.tasks.map(task => task.id === newId ? { ...task, title: record.title, notes: record.notes, dueDate: record.dueDate } : task) };
        });
        if (factors) await saveTaskPriorities(newId, factors);
      } else {
        await createTaskWithPriorities(record, factors, session.user.id);
        created.current = true;
      }
      await refresh();
      if (active.current) router.push({ pathname: '/task/[id]/decision', params: { id: newId, generate: '1' } });
    } catch (e) {
      if (active.current) setError((e as { message?: string })?.message || 'Could not save this decision. Please try again.');
    } finally {
      savingRef.current = false;
      if (active.current) setSaving(false);
    }
  }

  return <Page title="Add a task" back>
    <Heading>What are you deciding?</Heading>
    <Body>Tell us your goals, options, and constraints.</Body>
    <Field label="Decision name *" placeholder="e.g. Choose a coffee supplier" value={title} onChangeText={value => { setTitle(value); setError(''); }} maxLength={120} editable={!saving} />
    <Field label="Description *" placeholder="What are your goals, choices, and constraints? e.g. I need reliable weekly deliveries for my café, within a $600 budget, without lowering coffee quality." multiline value={description} onChangeText={value => { setDescription(value); setError(''); }} maxLength={2000} editable={!saving} />
    <Text style={[s.small, { marginTop: -12 }]}>{description.length}/2,000</Text>
    <DeadlineField value={dueDate} result={deadline} onChangeText={value => { setDueDate(value); setError(''); }} editable={!saving} />
    <Text style={s.label}>Your priorities</Text>
    {editing && <TaskPriorityCard factors={draft} title={title.trim() || 'This decision'} disabled={saving} universalFactors={data.factors}
      onChange={next => { setDraft(next); setCustomized(true); setError(''); }} />}
    <Button secondary icon={editing ? 'check' : 'edit'} label={editing ? 'Done editing priorities' : 'Edit priorities'} disabled={saving} onPress={() => setEditing(!editing)} />
    {error ? <Notice error>{error}</Notice> : null}
    <Button icon="sparkles" label={saving ? 'Preparing your decision…' : 'Help me make a decision'} busy={saving} onPress={decide} />
  </Page>;
}
