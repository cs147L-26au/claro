import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createApi } from '../server/index.mjs';
import { createAuthenticator } from '../server/auth.mjs';
import { createAuthenticatedFetch } from '../src/lib/authenticated-fetch.ts';

const url = 'https://claro-test.supabase.co';
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwks = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'ES256', use: 'sig' }] };
const authenticate = createAuthenticator({ url, jwks });
function token(claims = {}) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const data = `${encode({ alg: 'ES256', kid: 'test-key' })}.${encode({
    sub: '00000000-0000-4000-8000-000000000001', role: 'authenticated', aud: 'authenticated',
    iss: `${url}/auth/v1`, exp: Math.floor(Date.now() / 1000) + 300, ...claims,
  })}`;
  return `${data}.${sign('sha256', Buffer.from(data), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
const request = value => ({ headers: { authorization: `Bearer ${value}` } });

test('API verifies signatures, expiry, issuer, audience, and authenticated role', async () => {
  assert.equal(await authenticate(request(token())), '00000000-0000-4000-8000-000000000001');
  const valid = token();
  for (const invalid of ['not-a-token', valid.slice(0, -5) + 'AAAAA', token({ exp: 1 }),
    token({ iss: 'https://another-project.supabase.co/auth/v1' }), token({ aud: 'anon' }), token({ role: 'service_role' })]) {
    await assert.rejects(authenticate(request(invalid)), e => e.status === 401);
  }
  await assert.rejects(authenticate({ headers: {} }), e => e.status === 401);
});

test('every AI route requires login; preflight and health remain accessible; limits are per account', async t => {
  let calls = 0;
  const server = createApi({ authenticate, generate: async () => { calls++; return { ok: true }; } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const route of ['priorities', 'decision-priorities', 'decision-plan', 'plan-discussion', 'onboarding', 'transcription']) {
    const r = await fetch(`${base}/api/${route}`, { method: 'POST', headers: { 'Content-Type': route === 'transcription' ? 'multipart/form-data; boundary=test' : 'application/json' }, body: '{}' });
    assert.equal(r.status, 401, route);
  }
  assert.equal(calls, 0);
  assert.equal((await fetch(base + '/health')).status, 200);
  const preflight = await fetch(base + '/api/priorities', { method: 'OPTIONS', headers: { Origin: 'http://localhost:8081', 'Access-Control-Request-Headers': 'authorization,content-type' } });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/);
  const post = userToken => fetch(base + '/api/priorities', { method: 'POST', headers: { Authorization: `Bearer ${userToken}`, 'Content-Type': 'application/json' }, body: '{}' });
  const alice = token();
  for (let i = 0; i < 10; i++) assert.equal((await post(alice)).status, 200);
  assert.equal((await post(alice)).status, 429);
  assert.equal((await post(token({ sub: '00000000-0000-4000-8000-000000000002' }))).status, 200);
  assert.equal(calls, 11);
});

test('API fetch uses the current token and preserves JSON, audio boundaries, and cancellation', async () => {
  let currentToken = 'first';
  const requests = [];
  const fetchApi = createAuthenticatedFetch(async () => currentToken, async (url, init) => {
    requests.push(init); return Response.json({ ok: true });
  });
  const signal = new AbortController().signal;
  await fetchApi('https://api.example/api/priorities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal });
  assert.equal(requests[0].headers.get('Authorization'), 'Bearer first');
  assert.equal(requests[0].headers.get('Content-Type'), 'application/json');
  assert.equal(requests[0].signal, signal);
  currentToken = 'refreshed';
  const body = new FormData(); body.append('file', new Blob(['audio']));
  await fetchApi('https://api.example/api/transcription', { method: 'POST', body });
  assert.equal(requests[1].headers.get('Authorization'), 'Bearer refreshed');
  assert.equal(requests[1].headers.has('Content-Type'), false);
  assert.equal(requests[1].body, body);
  currentToken = undefined;
  await assert.rejects(fetchApi('https://api.example/api/priorities'), /Sign in/);
  assert.equal(requests.length, 2);
});
