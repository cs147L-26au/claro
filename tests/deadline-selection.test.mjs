import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarMonthDays, descriptionWithDeadline, earliestCompletion, noDeadline, readDeadlineSelection,
  selectDeadlineDay, shiftCalendarMonth, suggestedPlanStart, validDeadlineSelection } from '../src/lib/deadline-selection.ts';
import { planInputKey } from '../src/lib/decision-plan.ts';

test('calendar dates support single days and inclusive ranges selected in either order', () => {
  assert.deepEqual(selectDeadlineDay(noDeadline(), '2026-12-15'), { mode: 'date', start: '', end: '2026-12-15' });
  const start = selectDeadlineDay({ mode: 'range', start: '', end: '' }, '2026-12-20');
  assert.equal(validDeadlineSelection(start), false);
  const range = selectDeadlineDay(start, '2026-12-15');
  assert.deepEqual(range, { mode: 'range', start: '2026-12-15', end: '2026-12-20' });
  assert.equal(validDeadlineSelection(range), true);
  assert.equal(selectDeadlineDay(range, '2026-12-22').end, '');
  assert.equal(selectDeadlineDay(start, '2026-12-20').end, '2026-12-20');
  assert.throws(() => selectDeadlineDay(noDeadline(), '2026-02-30'));
});
test('calendar grids and month navigation handle leap days and year boundaries', () => {
  assert.equal(calendarMonthDays('2028-02').filter(Boolean).length, 29);
  assert.equal(calendarMonthDays('2026-02').filter(Boolean).length, 28);
  assert.equal(calendarMonthDays('2026-11')[0], '2026-11-01');
  assert.equal(calendarMonthDays('2026-08')[0], null);
  assert.equal(shiftCalendarMonth('2026-12', 1), '2027-01');
  assert.equal(shiftCalendarMonth('2027-01', -1), '2026-12');
});
test('completion windows survive existing task storage and edit/reopen without changing the description', () => {
  const description = 'Choose a coffee supplier for reliable weekly deliveries.';
  const selection = { mode: 'range', start: '2026-12-10', end: '2026-12-18' };
  const notes = descriptionWithDeadline(description, selection);
  assert.deepEqual(readDeadlineSelection(notes, selection.end), { description, selection });
  assert.equal(descriptionWithDeadline(readDeadlineSelection(notes, selection.end).description, noDeadline()), description);
  assert.equal(readDeadlineSelection(description, '2026-12-18').description, description);
  assert.equal(readDeadlineSelection(notes, '2026-12-19').selection.mode, 'date', 'Do not reinterpret a mismatched date constraint.');
  assert.throws(() => descriptionWithDeadline('x'.repeat(2000), selection), /Shorten/);
  assert.throws(() => descriptionWithDeadline(description, { ...selection, end: '' }), /complete/);
});
test('finish-window constraints reach research and invalidate saved recommendations when changed', () => {
  const selection = { mode: 'range', start: '2026-12-10', end: '2026-12-18' };
  const notes = descriptionWithDeadline('Choose a supplier.', selection);
  assert.equal(earliestCompletion(notes, selection.end), '2026-12-10');
  assert.equal(suggestedPlanStart(notes, selection.end, '2026-12-01'), '2026-12-10');
  assert.equal(suggestedPlanStart(notes, selection.end, '2026-12-12'), '2026-12-12');
  assert.equal(suggestedPlanStart(notes, selection.end, '2026-12-01', 5), '2026-12-06', 'Work may start before the completion window.');
  const input = { title: 'Supplier', description: notes, dueDate: selection.end, context: '', factors: [] };
  assert.notEqual(planInputKey(input), planInputKey({ ...input, description: descriptionWithDeadline('Choose a supplier.', { ...selection, start: '2026-12-11' }) }));
});
