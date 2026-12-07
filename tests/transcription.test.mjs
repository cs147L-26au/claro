import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../server/index.mjs';
import { MAX_AUDIO_BYTES, transcribeRecording, validateRecording } from '../server/transcription.mjs';
import { requestTranscription } from '../src/lib/transcription.ts';

const recording = () => new Blob(['test audio bytes'], { type: 'audio/mp4' });

test('transcription forwards audio only, with a server-side key and sanitized filename', async () => {
  const result = await transcribeRecording(recording(), { key: 'server-key', fetchImpl: async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
    assert.equal(options.headers.Authorization, 'Bearer server-key');
    assert.equal(options.body.get('model'), 'gpt-transcribe');
    assert.equal(options.body.get('file').name, 'message.m4a');
    assert.equal(await options.body.get('file').text(), 'test audio bytes');
    assert.deepEqual([...options.body.keys()], ['file', 'model']);
    return Response.json({ text: ' I run a neighborhood café. ' });
  } });
  assert.deepEqual(result, { text: 'I run a neighborhood café.' });
});

test('recordings reject empty, unsupported and oversized uploads before calling the provider', () => {
  for (const file of [null, 'not a file', new Blob([])]) assert.throws(() => validateRecording(file), e => e.status === 400);
  assert.throws(() => validateRecording(new Blob(['text'], { type: 'text/plain' })), e => e.status === 415);
  assert.throws(() => validateRecording(new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)], { type: 'audio/webm' })), e => e.status === 413);
  assert.equal(validateRecording(new Blob(['webm'], { type: 'audio/webm;codecs=opus' })), 'webm');
});

test('provider failures and empty transcripts are actionable and never expose upstream diagnostics', async () => {
  await assert.rejects(transcribeRecording(recording(), { key: '' }), e => e.status === 503);
  for (const [status, expected] of [[401, 503], [403, 503], [429, 429], [500, 502]]) {
    await assert.rejects(transcribeRecording(recording(), { key: 'test', fetchImpl: async () => new Response('private diagnostics', { status }) }),
      e => e.status === expected && !e.message.includes('private'));
  }
  for (const result of [{}, { text: '' }, { text: '   ' }]) await assert.rejects(transcribeRecording(recording(), {
    key: 'test', fetchImpl: async () => Response.json(result),
  }), e => e.status === 422);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(transcribeRecording(recording(), { key: 'test', signal: controller.signal, fetchImpl: async (_url, options) => {
    assert.equal(options.signal.aborted, true); throw new Error('private diagnostics');
  } }), e => e.status === 502 && !e.message.includes('private'));
});

test('client and HTTP route transcribe multipart audio, preserve JSON routes, reject invalid uploads and rate-limit audio separately', async t => {
  let calls = 0;
  const server = createApi({ authenticate: async () => 'test-user',
    transcribe: async file => { calls++; assert.equal(await file.text(), 'test audio bytes'); return { text: 'I run a café.' }; },
    onboard: async () => ({ reply: 'Tell me more.' }),
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal(await requestTranscription(base, recording()), 'I run a café.');
  const upload = () => { const form = new FormData(); form.append('file', recording(), 'recording.m4a'); return form; };
  assert.equal((await fetch(`${base}/api/transcription`, { method: 'POST', headers: { Origin: 'https://untrusted.example' }, body: upload() })).status, 403);
  assert.equal((await fetch(`${base}/api/transcription`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 415);
  assert.equal((await fetch(`${base}/api/transcription`, { method: 'POST', body: new FormData() })).status, 400);
  assert.equal(calls, 1);
  for (let i = 0; i < 8; i++) assert.equal(await requestTranscription(base, recording()), 'I run a café.');
  await assert.rejects(requestTranscription(base, recording()), /Please wait a minute/);
  const chat = await fetch(`${base}/api/onboarding`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(chat.status, 200);
  assert.deepEqual(await chat.json(), { reply: 'Tell me more.' });
});

test('client cancellation and provider errors do not produce a transcript', async t => {
  const server = createApi({ authenticate: async () => 'test-user', transcribe: async () => ({ text: '' }) });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  await assert.rejects(requestTranscription(base, recording()), /No speech was detected/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(requestTranscription(base, recording(), controller.signal), /Transcription canceled/);
});
