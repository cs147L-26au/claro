import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupCalendarActions, splitFinishedGroups } from '../src/lib/calendar-actions.ts';

const row = (id, decisionId, dueDate, done = false) => ({ id, decision_id: decisionId,
  due_date: dueDate, done, user_id: 'account', title: id, notes: '', created_at: '2026-11-30T12:00:00Z' });
const plan = (decisionId, taskId, dueDate) => ({ status: 'accepted', decisionId, taskId,
  input: { title: `Plan ${decisionId}`, description: 'A decision', dueDate, context: '' } });

test('all action dates stay in the list, including earlier and later months', () => {
  const rows = [row('later', 'a', '2027-01-10'), row('earlier', 'a', '2026-11-30'), row('middle', 'a', '2026-12-02')];
  const originalOrder = rows.map(row => row.id);
  const [group] = groupCalendarActions(rows, [plan('a', 'task-a', '2027-01-15')], [], []);
  assert.deepEqual(group.steps.map(step => step.id), ['earlier', 'middle', 'later']);
  assert.deepEqual(rows.map(row => row.id), originalOrder, 'Grouping does not mutate source data.');
  assert.equal(group.deadline, '2027-01-15', 'The overall deadline is separate from suggested action dates.');
});

test('current task deadlines and titles take precedence over accepted-plan snapshots', () => {
  const [group] = groupCalendarActions([row('step', 'a', '2026-12-01')], [plan('a', 'task-a', '2026-12-05')],
    [{ id: 'task-a', title: 'Updated task', dueDate: '2026-12-10' }], []);
  assert.equal(group.title, 'Updated task');
  assert.equal(group.deadline, '2026-12-10');
  const [withoutDeadline] = groupCalendarActions(group.steps, [plan('a', 'task-a', '2026-12-05')],
    [{ id: 'task-a', title: 'Updated task', dueDate: '' }], []);
  assert.equal(withoutDeadline.deadline, '', 'Removing a deadline does not resurrect the old deadline.');
});

test('completed future actions count immediately and can be reopened independently of dates', () => {
  const rows = [row('one', 'a', '2026-12-01', true), row('two', 'a', '2027-01-01', true)];
  const [complete] = groupCalendarActions(rows, [], [], []);
  assert.equal(complete.completed, 2);
  assert.equal(complete.steps.length, 2, 'Completed actions are retained for the show-completed control.');
  const [reopened] = groupCalendarActions(rows.map(step => step.id === 'two' ? { ...step, done: false } : step), [], [], []);
  assert.equal(reopened.completed, 1);
  assert.equal(reopened.steps.find(step => !step.done).id, 'two');
});

test('separate decisions group by deadline without inventing deadlines for manual follow-ups', () => {
  const groups = groupCalendarActions([row('manual', 'm', '2026-12-01'), row('b', 'b', '2026-12-01'), row('a', 'a', '2026-12-01')],
    [plan('b', 'task-b', '2026-12-20'), plan('a', 'task-a', '2026-12-10')], [], [{ id: 'm', title: 'Manual decision' }]);
  assert.deepEqual(groups.map(group => group.decisionId), ['a', 'b', 'm']);
  assert.equal(groups[2].title, 'Manual decision');
  assert.equal(groups[2].deadline, '');
  assert.equal(groups[2].steps[0].due_date, '2026-12-01');
  assert.deepEqual(groupCalendarActions([], [], [], []), []);
});

test('checked steps stay with their plan until every step is done, then the plan moves to completed', () => {
  const groups = groupCalendarActions([row('a1', 'a', '2026-12-01', true), row('a2', 'a', '2026-12-02'),
    row('b1', 'b', '2026-12-01', true), row('b2', 'b', '2026-12-03', true)], [plan('a', 'task-a', '2026-12-10'), plan('b', 'task-b', '2026-12-11')], [], []);
  const { active, finished } = splitFinishedGroups(groups);
  assert.deepEqual(active.map(g => g.decisionId), ['a']);
  assert.deepEqual(active[0].steps.map(r => [r.id, r.done]), [['a1', true], ['a2', false]]);
  assert.deepEqual(finished.map(g => g.decisionId), ['b']);
});
