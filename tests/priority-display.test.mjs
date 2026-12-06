import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prioritySegments } from '../src/lib/priority-display.ts';
import { defaultFactors, setImportance } from '../src/lib/model.ts';

test('independent sliders change only one rating while the donut reflects their ratios', () => {
  const factors = defaultFactors.slice(0, 3).map((f, i) => ({ ...f, weight: [20, 40, 40][i] }));
  const changed = setImportance(factors, factors[0].id, 80);
  assert.deepEqual(changed.map(f => f.weight), [80, 40, 40]);
  assert.deepEqual(prioritySegments(changed).map(f => f.share), [0.5, 0.25, 0.25]);
  assert.deepEqual(prioritySegments(changed).map(f => f.start), [0, 0.5, 0.75]);
  assert.deepEqual(factors.map(f => f.weight), [20, 40, 40]);
});
test('zero ratings never invent proportions or produce invalid chart geometry', () => {
  assert.deepEqual(prioritySegments(defaultFactors.map(f => ({ ...f, weight: 0 }))), []);
  const segments = prioritySegments(defaultFactors.map((f, i) => ({ ...f, weight: i === 0 ? 100 : 0 })));
  assert.equal(segments.length, 1); assert.equal(segments[0].share, 1);
});
