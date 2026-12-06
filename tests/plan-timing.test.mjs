import test from 'node:test';
import assert from 'node:assert/strict';
import { planDayLabel, planDateWindow, scheduledActionMap } from '../src/lib/plan-timing.ts';

test('date windows cross weeks, months, years and weekends without pretending each day is work', () => {
  assert.equal(planDayLabel({ day: 1, endDay: 3 }), 'Days 1–3');
  assert.equal(planDayLabel({ day: 8 }), 'Day 8');
  assert.deepEqual(planDateWindow({ day: 6, endDay: 12 }, '2026-12-26'), { start: '2026-12-31', end: '2027-01-06' });
  assert.deepEqual(planDateWindow({ day: 1, endDay: 3 }, '2026-12-04'), { start: '2026-12-04', end: '2026-12-06' });
});

test('persisted action IDs map to windows; legacy plans retain their single-day dates', () => {
  const action = { title: 'Same title', details: 'Do the work', resources: [] };
  const plans = [{ status: 'accepted', decisionId: 'new', startDate: '2026-12-01',
    plan: { scheduleVersion: 2, days: [{ day: 1, endDay: 4, actions: [action] }, { day: 10, endDay: 14, actions: [action] }] } },
  { status: 'accepted', decisionId: 'legacy', startDate: '2026-12-01', plan: { days: [{ day: 1, actions: [action] }] } },
  { status: 'draft', decisionId: null, startDate: null }];
  const map = scheduledActionMap(plans);
  assert.equal(map.size, 3);
  assert.equal(map.get('new-10-1').end, '2026-12-14');
  assert.equal(map.get('legacy-1-1').start, map.get('legacy-1-1').end);
  assert.equal(map.get('legacy-1-1').flexible, false);
});
