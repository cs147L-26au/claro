import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('decision plans upgrade existing tasks, isolate owners, and accept atomically and once', async () => {
  const db = new PGlite();
  const alice = '00000000-0000-4000-8000-000000000001';
  const bob = '00000000-0000-4000-8000-000000000002';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
      grant usage on schema auth, public to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;`);
    const directory = new URL('../supabase/migrations/', import.meta.url);
    for (const name of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
      if (name === '202611200001_task_decision_plans.sql') {
        await db.query('insert into auth.users values ($1), ($2)', [alice, bob]);
        await db.query("insert into tasks(id,user_id,title,notes,due_date) values ('plan-task',$1,'Choose supplier','Get quotes','2026-12-10')", [alice]);
      }
      await db.exec(await readFile(new URL(name, directory), 'utf8'));
    }
    const priorities = (await db.query('select claro_plan_current_priorities($1,$2) as value', ['plan-task', alice])).rows[0].value;
    const input = { title: 'Choose supplier', description: 'Get quotes', context: '', dueDate: '2026-12-10' };
    const plan = {
      status: 'ready', questions: [], durationDays: 2, scheduleReason: 'Compare then confirm.',
      sources: [{ title: 'Supplier', url: 'https://example.com' }], assumptions: [],
      recommendation: { name: 'Supplier', headline: 'Choose this supplier', reason: 'Meets priorities.',
        tradeoff: 'Longer delivery.', website: 'https://example.com', specs: [],
        contacts: [{ kind: 'link', label: 'Website', value: 'https://example.com', sourceUrl: '' }] },
      days: [1, 2].map(day => ({ day, actions: [{ title: `Step ${day}`, details: 'Contact supplier.', resources: [] }] })),
    };
    await db.exec('set role authenticated');
    const login = id => db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    const save = (value = plan, expected = alice) => db.query(
      'select save_task_decision_plan($1,$2,$3,$4,$5,$6)',
      ['plan-task', 'input-key', JSON.stringify(input), JSON.stringify(priorities), JSON.stringify(value), expected]);
    const accept = date => db.query('select accept_task_decision_plan($1,$2,$3,$4) as value', ['plan-task', 'input-key', date, alice]);
    await login(alice);
    await assert.rejects(save({ ...plan, days: [] }), /incomplete/);
    await assert.rejects(save(plan, bob), /account changed/);
    await save();
    await assert.rejects(db.query("update task_decision_plans set status='accepted'"), /permission denied/);
    await assert.rejects(accept('2026-12-10'), /after your deadline/);
    assert.equal((await db.query('select * from decisions')).rows.length, 0);
    assert.equal((await db.query('select * from post_decision_tasks')).rows.length, 0);
    await db.exec("update tasks set title='Changed' where id='plan-task'");
    await assert.rejects(accept('2026-12-01'), /changed/);
    await db.exec("update tasks set title='Choose supplier' where id='plan-task'");
    await login(bob);
    assert.equal((await db.query('select * from task_decision_plans')).rows.length, 0);
    await assert.rejects(save(plan, bob), /Task not found/);
    await login(alice);
    assert.equal((await accept('2026-12-01')).rows[0].value.alreadyAccepted, false);
    assert.equal((await accept('2026-12-01')).rows[0].value.alreadyAccepted, true);
    assert.equal((await db.query('select * from decisions')).rows.length, 1);
    const followups = (await db.query('select title, due_date::text as date from post_decision_tasks order by due_date')).rows;
    assert.deepEqual(followups, [{ title: 'Step 1', date: '2026-12-01' }, { title: 'Step 2', date: '2026-12-02' }]);
    await assert.rejects(save(), /already on your calendar/);
    await db.query("insert into tasks(id,user_id,title,notes,due_date) values ('window-task',$1,'Choose supplier','Get quotes','2027-03-01')", [alice]);
    const windowInput = { ...input, dueDate: '2027-03-01' };
    const windowPlan = { ...plan, scheduleVersion: 2, durationDays: 42,
      days: [[1, 3], [6, 10], [22, 42]].map(([day, endDay]) => ({ day, endDay,
        actions: [{ title: `Window ${day}`, details: 'Request quotes, then compare confirmed responses.',
          effort: '30–45 minutes', waiting: 'Allow 3–5 business days for replies.', resources: [] }] })),
    };
    const saveWindow = value => db.query('select save_task_decision_plan($1,$2,$3,$4,$5,$6)',
      ['window-task', 'window-key', JSON.stringify(windowInput), JSON.stringify(priorities), JSON.stringify(value), alice]);
    for (const mutate of [
      p => { p.days[1].endDay = 5; }, p => { p.days[1].day = 1; },
      p => { p.days[1].day = 6.5; }, p => { p.days[2].endDay = 43; },
      p => { p.days[0].actions[0].effort = ''; }, p => { p.days[2].endDay = 41; },
    ]) {
      const bad = structuredClone(windowPlan); mutate(bad);
      await assert.rejects(saveWindow(bad), /incomplete/);
    }
    await saveWindow(windowPlan);
    const receipt = (await db.query('select accept_task_decision_plan($1,$2,$3,$4) as value',
      ['window-task', 'window-key', '2026-12-01', alice])).rows[0].value;
    const windows = (await db.query('select id, due_date::text as date, notes from post_decision_tasks where decision_id=$1 order by due_date', [receipt.decisionId])).rows;
    assert.deepEqual(windows.map(row => row.date), ['2026-12-01', '2026-12-06', '2026-12-22']);
    assert.match(windows[0].notes, /Estimated effort: 30–45 minutes/);
    assert.match(windows[0].notes, /Waiting: Allow 3–5 business days/);
    assert.equal((await db.query('select review_date::text as date from decisions where id=$1', [receipt.decisionId])).rows[0].date, '2027-01-11');
    const savedWindows = (await db.query("select plan from task_decision_plans where task_id='window-task'")).rows[0].plan;
    assert.deepEqual(savedWindows.days, windowPlan.days, 'Full windows persist, including gaps and multiweek duration.');
    await db.query('update post_decision_tasks set done=true where id=$1', [windows[0].id]);
    assert.equal((await db.query('select done from post_decision_tasks where id=$1', [windows[0].id])).rows[0].done, true);
    await db.query('update post_decision_tasks set done=false where id=$1', [windows[0].id]);
    assert.equal((await db.query('select done from post_decision_tasks where id=$1', [windows[0].id])).rows[0].done, false);
    await db.exec('reset role; set role anon');
    await assert.rejects(db.query('select * from task_decision_plans'), /permission denied/);
    await assert.rejects(accept('2026-12-01'), /permission denied/);
  } finally { await db.close(); }
});
