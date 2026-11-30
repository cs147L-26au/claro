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
      assert.equal(calls, 2, 'One research call and one formatting call; no hidden retries.');
      inspect(JSON.parse(options.body));
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] });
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
