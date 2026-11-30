import { useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Body, Button, Empty, Field, Heading, Notice, Page } from '../../components/ui';
import { useStore } from '../../lib/store';
import { DeadlineField, useDeadlineInput } from '../../components/DeadlineField';
import { TaskPrioritiesEntry } from '../../components/TaskPrioritiesEntry';
import { NewTaskForm } from '../../components/NewTaskForm';
import { useAcceptedTaskPlans } from '../../lib/decision-plans';
import { validateDecisionBrief } from '../../lib/decision-ai';

export default function TaskForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id === 'new' ? <NewTaskForm /> : <EditTaskForm key={id} id={id} />;
}

function EditTaskForm({ id }: { id: string }) {
  const { data, save } = useStore(); const task = data.tasks.find(t => t.id === id);
  const plans = useAcceptedTaskPlans();
  const hasPlan = plans.data.some(plan => plan.taskId === id);
  const [title, setTitle] = useState(task?.title || ''); const [notes, setNotes] = useState(task?.notes || '');
  const { text: dueDate, setText: setDueDate, result: deadline } = useDeadlineInput(task?.dueDate || '');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const saving = useRef(false);
  if (!task) return <Page title="Task" back><Empty title="Task not found" text="Return to Tasks to find your next step." /></Page>;
  async function submit(done = task?.done || false, continueToDecision = true) {
    if (!task || saving.current) return;
    if (!title.trim()) { setError('Give your task a title.'); return; }
    if (deadline.date === null) { setError(deadline.error); return; }
    if (continueToDecision && !hasPlan) {
      try { validateDecisionBrief({ title, description: notes, dueDate: deadline.date }); }
      catch (e) { setError((e as Error).message); return; }
    }
    saving.current = true;
    setBusy(true); setError('');
    const record = { id: task.id, title: title.trim(), notes: notes.trim(), dueDate: deadline.date, done };
    try {
      await save(d => ({ ...d, tasks: d.tasks.map(t => t.id === task.id ? record : t) }));
      if (continueToDecision) {
        router.push({ pathname: '/task/[id]/decision', params: { id: task.id, generate: '1' } });
      } else router.replace('/tasks');
    }
    catch (e) { setError((e as { message?: string })?.message || 'Could not save this task. Please try again.'); } finally { saving.current = false; setBusy(false); }
  }
  return <Page title="Your task" back><Heading>What are you deciding?</Heading><Body>Give this decision a name and describe what you need.</Body>
    {hasPlan && <Button label="View decision & plan" icon="decision" onPress={() => router.push({ pathname: '/task/[id]/decision', params: { id } })} />}
    <Field label="Decision name *" placeholder="e.g. Choose a coffee supplier" value={title} onChangeText={setTitle} maxLength={120} editable={!busy} />
    <Field label="Description" placeholder="Your goals, constraints, and anything to consider" multiline value={notes} onChangeText={setNotes} maxLength={2000} editable={!busy} />
    <DeadlineField value={dueDate} result={deadline} onChangeText={value => { setDueDate(value); setError(''); }} editable={!busy} />
    <TaskPrioritiesEntry taskId={task.id} />
    {error ? <Notice error>{error}</Notice> : null}
    <Button label={hasPlan ? 'Save & view plan' : 'Continue to decision'} icon="arrow" busy={busy} onPress={() => submit()} />
    <Button secondary label={task.done ? 'Mark as to do' : 'Mark as complete'} disabled={busy} onPress={() => submit(!task.done, false)} />
  </Page>;
}
