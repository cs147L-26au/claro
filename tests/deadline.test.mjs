import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDeadline } from '../src/lib/deadline.ts';
import { validateDecisionBrief } from '../src/lib/decision-ai.ts';
import { validateDecisionRequest } from '../server/decision-priorities.mjs';
import { validDate } from '../src/lib/model.ts';

const reference = new Date(2026, 10, 30, 23, 45);

test('written, numeric and ISO deadlines normalize to the same stored date', () => {
  for (const text of ['2026-12-15', '2026/12/15', '12/15/2026', '15/12/2026', '12.15.2026',
    '12-15-26', 'December 15, 2026', '15th December 2026', 'Dec 15', '  by Dec 15  ', 'due on Dec 15', 'deadline: Dec 15']) {
    assert.equal(parseDeadline(text, reference).date, '2026-12-15', text);
  }
  assert.equal(parseDeadline('2026-2-3', reference).date, '2026-02-03');
});

test('relative deadlines resolve to explicit calendar days', () => {
  for (const [text, date] of [
    ['today', '2026-11-30'], ['tomorrow', '2026-12-01'], ['next week', '2026-12-07'],
    ['in two weeks', '2026-12-14'], ['in 3 days', '2026-12-03'], ['Friday', '2026-12-04'],
    ['next Friday', '2026-12-11'], ['end of the month', '2026-11-30'], ['EOD', '2026-11-30'],
    ['next month', '2026-12-30'], ['in a year', '2027-11-30'],
  ]) assert.equal(parseDeadline(text, reference).date, date, text);
});

test('date-only parsing handles year rollover, leap days and daylight-saving boundaries', () => {
  assert.equal(parseDeadline('tomorrow', new Date(2026, 11, 31, 23, 59)).date, '2027-01-01');
  assert.equal(parseDeadline('Feb 29, 2028', reference).date, '2028-02-29');
  assert.equal(parseDeadline('in two days', new Date(2027, 2, 13, 23, 59)).date, '2027-03-15');
  assert.equal(parseDeadline('tomorrow', new Date(2026, 10, 1, 0, 15)).date, '2026-11-02');
  assert.equal(parseDeadline('January 5', reference).date, '2027-01-05');
});

test('ambiguous numeric dates disclose month/day interpretation', () => {
  assert.deepEqual(parseDeadline('12/05/2026', reference), { date: '2026-12-05', error: null, monthFirst: true });
  assert.equal(parseDeadline('15/12/2026', reference).monthFirst, false);
});

test('invalid dates, ranges, multiple dates and partial matches are not silently accepted', () => {
  for (const text of ['2026-02-29', '2026-04-31', '2026-13-02', '02/30/2027', 'February 30, 2027',
    'January 32, 2027', 'January 32', '32 January', 'Dec 35', 'not tomorrow', 'tomorrow or Friday',
    'Dec 1–Dec 4', 'Dec 15 nonsense', '4pm', 'x'.repeat(121)]) {
    const result = parseDeadline(text, reference);
    assert.equal(result.date, null, text);
    assert.ok(result.error, text);
  }
});

test('optional deadlines remain optional', () => {
  for (const text of ['', '   ', 'none', 'No deadline', 'no date', 'not sure', 'Not sure yet', 'idk', 'flexible', 'someday', '?', 'up to the AI']) {
    assert.equal(parseDeadline(text, reference).date, '');
  }
});

test('normalized natural language passes existing client and server contracts without loosening storage validation', () => {
  const deadline = parseDeadline('next week', reference);
  const brief = { title: 'Choose a supplier', description: 'Choose a supplier with reliable weekly deliveries.', dueDate: deadline.date };
  assert.equal(validateDecisionBrief(brief).dueDate, '2026-12-07');
  assert.equal(validateDecisionRequest(brief).dueDate, '2026-12-07');
  assert.equal(validDate('next week'), false);
  assert.throws(() => validateDecisionRequest({ ...brief, dueDate: 'next week' }));
});
