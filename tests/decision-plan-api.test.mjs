import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateDecisionPlan } from '../server/decision-plan.mjs';
import { parseDecisionPlan } from '../src/lib/decision-plan.ts';

const productUrl = 'https://supplier.example/product';
const contactUrl = 'https://supplier.example/contact';
const sources = [
  { title: 'Official product', url: productUrl },
  { title: 'Contact supplier', url: contactUrl },
  { title: 'Unused research', url: 'https://other.example/' },
];
const input = {
  title: 'Choose a counter lamp', description: 'Buy an efficient lamp for a small shop counter in Palo Alto for under 40 dollars.',
  dueDate: '', startDate: '2026-11-30', context: '',
  factors: [
    { id: 'cost', name: 'Cost', description: 'Stay within budget.', weight: 60 },
    { id: 'lighting', name: 'Lighting', description: 'Reliable light.', weight: 40 },
  ],
};
const ready = () => ({
  status: 'ready', questions: [], durationDays: 1, scheduleReason: 'Check availability before ordering.',
  recommendation: {
    name: 'Counter lamp', headline: 'Choose the counter lamp', reason: 'It fits the stated requirements.',
    tradeoff: 'Availability needs confirmation.', website: productUrl,
    contacts: [{ label: 'Contact form', kind: 'link', value: contactUrl, sourceUrl: contactUrl }],
    specs: [{ label: 'Power', value: '5 W', sourceUrl: productUrl }],
  },
  days: [{ day: 1, actions: [{ title: 'Check stock', details: 'Ask the supplier about stock before ordering.',
    resources: [{ label: 'Product page', kind: 'link', value: productUrl, sourceUrl: productUrl }],
  }] }],
  assumptions: [],
});
const clarification = () => ({ status: 'needs_info', questions: ['What is the required brightness?'],
  recommendation: null, durationDays: 0, scheduleReason: '', days: [], assumptions: [] });

const flexible = () => ({ ...ready(), scheduleVersion: 2, durationDays: 28,
  days: [[1, 3], [7, 10], [24, 28]].map(([day, endDay]) => ({ day, endDay, actions: [{
    ...ready().days[0].actions[0], effort: '30–45 minutes',
    waiting: 'Allow 3–5 business days for a reply; follow up once if delayed.',
  }] })),
});

test('flexible plans use a few work windows across multiple weeks with explicit effort and waiting', async () => {
  const plan = await generateDecisionPlan(input, provider(flexible(), { inspect(request) {
    const schema = request.response_format.json_schema.schema;
    assert.equal(schema.properties.durationDays.maximum, 90);
    assert.equal(schema.properties.days.maxItems, 6);
    assert.ok(schema.properties.days.items.required.includes('endDay'));
    assert.ok(schema.properties.days.items.properties.actions.items.required.includes('waiting'));
    assert.match(request.messages[0].content, /3–5 meaningful actions TOTAL/);
    assert.match(request.messages[0].content, /do not assume someone responds on Monday/);
    assert.match(request.messages[0].content, /2–3 short work sessions per week/);
    assert.match(request.messages[0].content, /at least two task-free days/);
    assert.match(request.messages[0].content, /weekend work requires stated availability/);
    assert.doesNotMatch(request.messages[0].content, /EVERY consecutive day/);
  } }));
  assert.equal(plan.days.length, 3);
  assert.equal(plan.durationDays, 28);
  assert.equal(plan.days[1].day, 7);
  assert.equal(plan.days[1].endDay, 10);
  assert.equal(plan.days[0].actions[0].effort, '30–45 minutes');
  assert.deepEqual(parseDecisionPlan(plan), plan);
  await assert.rejects(generateDecisionPlan({ ...input, dueDate: '2026-12-05' }, provider(flexible())), /deadline/);
});

test('flexible windows reject malformed, unordered, incomplete, or overwhelming schedules', async () => {
  for (const mutate of [
    p => { p.days[1].endDay = 6; },
    p => { p.days[1].day = 1; },
    p => { p.days[1].day = 7.5; },
    p => { p.days[2].endDay = 29; },
    p => { p.days[2].endDay = 27; },
    p => { p.days[0].actions[0].effort = ''; },
    p => { p.days[0].actions[0].waiting = 'x'.repeat(241); },
    p => { p.durationDays = 91; p.days[2].endDay = 91; },
    p => { p.days = Array.from({ length: 5 }, (_, i) => ({ day: i + 1, endDay: i === 4 ? 28 : i + 1,
      actions: [structuredClone(p.days[0].actions[0]), structuredClone(p.days[0].actions[0])] })); },
  ]) {
    const value = flexible(); mutate(value);
    await assert.rejects(generateDecisionPlan(input, provider(value)), e => e.status === 502);
  }
});

test('a preferred completion window is enforced at both ends without padding the plan', async () => {
  const range = { ...input, description: `${input.description}\n\nPreferred completion window: 2026-12-10 to 2026-12-18.`, dueDate: '2026-12-18' };
  assert.equal((await generateDecisionPlan({ ...range, startDate: '2026-12-09' }, provider(ready()))).durationDays, 1, 'A short plan can be scheduled later rather than padded.');
  const result = await generateDecisionPlan({ ...range, startDate: '2026-12-10' }, provider(ready()));
  assert.equal(result.durationDays, 1);
  await assert.rejects(generateDecisionPlan({ ...range, startDate: '2026-12-19' }, provider(ready())), /deadline/);
});

function provider(result, { evidence = sources, inspect = () => {} } = {}) {
  let calls = 0;
  return {
    key: 'test-only',
    fetchImpl: async (url, options) => {
      calls++;
      if (url.endsWith('/responses')) return Response.json({ status: 'completed', output: [
        { type: 'web_search_call', action: { sources: evidence } },
        { type: 'message', content: [{ type: 'output_text', text: 'The official product page lists a 5 W counter lamp. No public email or phone was found.', annotations: [] }] },
      ] });
      assert.ok(url.endsWith('/chat/completions'));
      assert.ok(calls <= 3, 'At most one repair, without repeating research.');
      inspect(JSON.parse(options.body));
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(Array.isArray(result) ? result[calls - 2] : result) } }] });
    },
  };
}

test('recommendations assemble all used citations from research without a generated source list', async () => {
  const result = await generateDecisionPlan(input, provider(ready(), { inspect(request) {
    const schema = request.response_format.json_schema.schema;
    assert.deepEqual(schema.$defs.sourceUrl.enum, sources.map(source => source.url));
    assert.equal(schema.properties.sources, undefined);
    const recommendation = schema.properties.recommendation.anyOf[0];
    const reasonPattern = new RegExp(recommendation.properties.reason.pattern);
    assert.equal(reasonPattern.test('a'.repeat(700)), true);
    assert.equal(reasonPattern.test('a'.repeat(701)), false);
    assert.equal(reasonPattern.test(''), false);
    assert.deepEqual(recommendation.properties.website, { $ref: '#/$defs/sourceUrl' });
    const link = recommendation.properties.contacts.items.anyOf[0];
    assert.deepEqual(link.properties.kind.enum, ['link']);
    assert.deepEqual(link.properties.value, { $ref: '#/$defs/sourceUrl' });
  } }));
  assert.deepEqual(result.sources, sources.slice(0, 2));
  assert.deepEqual(parseDecisionPlan(result), result, 'The returned plan passes the phone client parser.');
});

test('an invented contact link still fails even when the model supplies its own fake citation', async () => {
  const result = ready();
  const invented = 'https://supplier.example/unresearched-contact';
  result.recommendation.contacts[0].value = invented;
  result.sources = [...sources, { title: 'Invented citation', url: invented }];
  await assert.rejects(generateDecisionPlan(input, provider(result)), e => e.status === 502);
});

test('invented action links and spec sources cannot be laundered through a retrieved product page', async () => {
  for (const mutate of [
    plan => { plan.days[0].actions[0].resources[0].value = 'https://supplier.example/guessed-accessory'; },
    plan => { plan.recommendation.specs[0].sourceUrl = 'https://supplier.example/guessed-specs'; },
  ]) {
    const result = ready(); mutate(result);
    await assert.rejects(generateDecisionPlan(input, provider(result)), e => e.status === 502);
  }
});

test('contact evidence checks remain enforced after source assembly', async () => {
  for (const contact of [
    { label: 'Email', kind: 'email', value: 'invented@supplier.example', sourceUrl: contactUrl },
    { label: 'Phone', kind: 'phone', value: '+1 555 555 0100', sourceUrl: contactUrl },
    { label: 'Address', kind: 'text', value: '123 Invented Street', sourceUrl: contactUrl },
  ]) {
    const result = ready(); result.recommendation.contacts = [contact];
    await assert.rejects(generateDecisionPlan(input, provider(result)), e => e.status === 502 && /contact detail/.test(e.message));
  }
});

test('user-supplied contacts can still be included without claiming a researched source', async () => {
  const result = ready();
  result.recommendation.contacts = [{ label: 'My contact', kind: 'email', value: 'owner@supplier.example', sourceUrl: '' }];
  const plan = await generateDecisionPlan({ ...input, context: 'My supplier contact is owner@supplier.example.' }, provider(result));
  assert.equal(plan.status, 'ready');
  assert.deepEqual(plan.sources, [sources[0]]);
});

test('source-free research can ask for clarification with no broken schema references', async () => {
  const result = await generateDecisionPlan(input, provider(clarification(), { evidence: [], inspect(request) {
    const schema = request.response_format.json_schema.schema;
    assert.deepEqual(schema.properties.status.enum, ['needs_info']);
    assert.deepEqual(schema.properties.recommendation, { type: 'null' });
    assert.equal(JSON.stringify(schema).includes('$ref'), false);
  } }));
  assert.deepEqual(result, { ...clarification(), sources: [] });
});

test('incomplete schedules, invalid fields, and impossible deadlines still fail', async () => {
  const tooLong = ready(); tooLong.recommendation.reason = 'a'.repeat(701);
  for (const result of [null, {}, { ...ready(), durationDays: 2 }, { ...ready(), days: [] }, tooLong]) {
    await assert.rejects(generateDecisionPlan(input, provider(result)), e => e.status === 502);
  }
  const result = ready(); result.durationDays = 2;
  result.days.push({ ...structuredClone(result.days[0]), day: 2 });
  await assert.rejects(generateDecisionPlan({ ...input, dueDate: input.startDate }, provider(result)),
    e => e.status === 502 && /deadline/.test(e.message));
});

test('source assembly normalizes and deduplicates repeated URL references', async () => {
  const result = ready();
  result.recommendation.website = 'https://supplier.example';
  result.recommendation.contacts = [{ label: 'Official page', kind: 'link', value: 'https://supplier.example/', sourceUrl: 'https://supplier.example' }];
  const plan = await generateDecisionPlan(input, provider(result, { evidence: [...sources, { title: 'Supplier', url: 'https://supplier.example' }] }));
  assert.equal(plan.sources.filter(source => source.url === 'https://supplier.example/').length, 1);
  assert.deepEqual(parseDecisionPlan(plan), plan);
});

test('a business question returns a concrete preparation plan without requiring supplier contacts', async () => {
  const guidance = { title: 'Official business guidance', url: 'https://agency.example/business-structures' };
  const result = ready();
  result.recommendation = { name: 'Prepare a business structure comparison',
    headline: 'Build a comparison using your business facts',
    reason: 'A documented comparison makes the remaining questions clear before choosing.',
    tradeoff: 'A personalized choice requires more details.', website: guidance.url,
    contacts: [{ label: 'Business structure guidance', kind: 'link', value: guidance.url, sourceUrl: guidance.url }],
    specs: [],
  };
  result.days = [{ day: 1, actions: [{ title: 'Create your comparison worksheet',
    details: 'Record your jurisdiction, owners, current structure, and actual financial estimates. List missing information and write three specific questions for an adviser. Finish with a one-page worksheet and consultation agenda.',
    resources: [{ label: 'Official guidance', kind: 'link', value: guidance.url, sourceUrl: guidance.url }],
  }] }];
  const plan = await generateDecisionPlan({ ...input, title: 'LLCs and S corporations',
    description: 'Explain LLCs and S corporations and how to think about these concepts for a small business.',
  }, provider(result, { evidence: [guidance] }));
  assert.deepEqual(plan.sources, [guidance]);
  assert.deepEqual(plan.recommendation.contacts, result.recommendation.contacts);
  assert.equal(plan.durationDays, 1);
  assert.match(plan.days[0].actions[0].details, /one-page worksheet and consultation agenda/);
  assert.deepEqual(parseDecisionPlan(plan), plan);
});


test('a recoverable invalid result is repaired once without asking the user to retry', async () => {
  const invalid = ready(); invalid.days = [];
  const plan = await generateDecisionPlan(input, provider([invalid, ready()]));
  assert.equal(plan.status, 'ready');
  assert.equal(plan.days.length, 1);
});

test('natural supplier naming and pronouns do not require duplicated exact metadata', async () => {
  const result = ready();
  result.recommendation.name = 'Contact Counter Coffee for a quote';
  result.days[0].actions[0].details = 'Ask them for sample availability and a written delivered quote before ordering.';
  const plan = await generateDecisionPlan({ ...input, title: 'Find a coffee supplier' }, provider(result));
  assert.equal(plan.status, 'ready');
  assert.equal(plan.decisionBasis, undefined);
});

test('repair can return targeted clarification when evidence cannot support a recommendation', async () => {
  const invalid = ready(); invalid.days = [];
  const plan = await generateDecisionPlan(input, provider([invalid, clarification()]));
  assert.equal(plan.status, 'needs_info');
  assert.equal(plan.days.length, 0);
});


test('the screenshot regression is automatically corrected instead of returning research homework', async () => {
  const generic = ready();
  generic.recommendation.name = 'Engage local Shenzhen roasters';
  generic.days[0].actions[0].title = 'Identify and contact local coffee roasters or distributors in Shenzhen';
  generic.days[0].actions[0].details = 'Research and list at least 3 local coffee roasters or distributors.';
  const corrected = ready();
  corrected.recommendation.name = 'Contact Counter Coffee';
  corrected.days[0].actions[0].title = 'Contact Counter Coffee for a quote';
  corrected.days[0].actions[0].details = 'Ask about sample orders and delivery to Shenzhen.';
  const plan = await generateDecisionPlan({ ...input, title: 'Finding a new coffee supplier for my cafe in Shenzhen' }, provider([generic, corrected]));
  assert.equal(plan.recommendation.name, 'Contact Counter Coffee');
  assert.equal(plan.days[0].actions[0].title, 'Contact Counter Coffee for a quote');
});

test('explicit supplier evaluation guidance is not mistaken for a selection request', async () => {
  const guidance = ready();
  guidance.days[0].actions[0].title = 'Research suppliers using your evaluation checklist';
  const plan = await generateDecisionPlan({ ...input, title: 'Supplier evaluation checklist' }, provider(guidance));
  assert.equal(plan.status, 'ready');
});
