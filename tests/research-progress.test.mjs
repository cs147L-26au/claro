import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decisionTopic, researchProgressLines } from '../src/lib/research-progress.ts';

test('progress lines are built from the task’s own details', () => {
  const lines = researchProgressLines({ title: 'Choose a T-shirt supplier', description: 'High quality and eco-friendly, under $600.', dueDate: '' },
    [{ name: 'Cost', weight: 53 }, { name: 'Quality', weight: 61 }, { name: 'Delivery', weight: 8 }]);
  assert.equal(lines[0], 'Reading “Choose a T-shirt supplier”');
  assert.ok(lines.includes('Searching the web for a T-shirt supplier'));
  assert.ok(lines.includes('Checking options that fit $600'));
  assert.deepEqual(lines.filter(l => l.startsWith('Weighing')), ['Weighing quality · you rated it 61', 'Weighing cost · you rated it 53']);
  assert.ok(lines.includes('Choosing a realistic pace'));
  assert.equal(lines.at(-1), 'Double-checking links and details');
  assert.equal(new Set(lines).size, lines.length);
});
test('a deadline replaces the pacing line, and titles without a verb are kept whole', () => {
  const lines = researchProgressLines({ title: 'New espresso machine', description: 'Something reliable.', dueDate: '2026-12-15' }, []);
  assert.ok(lines.some(l => l.startsWith('Planning steps before ')));
  assert.ok(!lines.some(l => l.startsWith('Checking options that fit')));
  assert.equal(decisionTopic('New espresso machine'), 'New espresso machine');
  assert.equal(decisionTopic('Find a bookkeeper.'), 'a bookkeeper');
});
