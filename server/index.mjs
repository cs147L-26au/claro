import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { ApiError, generatePriorities } from './priorities.mjs';
import { generateDecisionPriorities } from './decision-priorities.mjs';
import { generateDecisionPlan } from './decision-plan.mjs';
import { discussPlan } from './plan-discussion.mjs';
import { aiStatus } from './ai-provider.mjs';
import { generateOnboardingTurn } from './onboarding.mjs';
import { MAX_AUDIO_BYTES, transcribeRecording, validateRecording } from './transcription.mjs';
import { createAuthenticator } from './auth.mjs';

export function createApi({ authenticate = createAuthenticator(), generate = generatePriorities, generateDecision = generateDecisionPriorities, generatePlan = generateDecisionPlan, onboard = generateOnboardingTurn, transcribe = transcribeRecording, allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:8081,http://localhost:8082,http://localhost:8083,http://127.0.0.1:8081').split(',').map(value => value.trim()).filter(Boolean) } = {}) {
  const requests = new Map();
  return http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (status, body) => { res.writeHead(status); res.end(JSON.stringify(body)); };
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) return send(403, { error: 'This origin is not allowed.' });
    if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (req.url === '/health' && req.method === 'GET') return send(200, { ok: true, ...aiStatus() });
    const audio = req.url === '/api/transcription';
    const generateRequest = audio ? transcribe : req.url === '/api/priorities' ? generate : req.url === '/api/decision-priorities' ? generateDecision : req.url === '/api/decision-plan' ? generatePlan : req.url === '/api/plan-discussion' ? discussPlan : req.url === '/api/onboarding' ? onboard : null;
    if (!generateRequest) return send(404, { error: 'Not found.' });
    if (req.method !== 'POST') return send(405, { error: 'Use POST.' });
    const contentType = req.headers['content-type'] || '';
    if (!contentType.startsWith(audio ? 'multipart/form-data' : 'application/json')) return send(415, { error: audio ? 'Send a recording as multipart/form-data.' : 'Use application/json.' });
    let userId;
    try { userId = await authenticate(req); }
    catch (error) { return send(error instanceof ApiError ? error.status : 503,
      { error: error instanceof ApiError ? error.message : 'Sign-in verification is temporarily unavailable. Please try again.' }); }
    const now = Date.now();
    for (const [key, entry] of requests) if (entry.reset <= now) requests.delete(key);
    // The onboarding chat gets its own per-minute budget so a conversation can't starve other AI features.
    // A hosting proxy can share one IP across every caller. Limit verified accounts instead.
    const rateKey = audio ? `${userId} transcription` : req.url === '/api/onboarding' ? `${userId} onboarding` : userId;
    const entry = requests.get(rateKey) || { count: 0, reset: now + 60000 };
    if (++entry.count > (req.url === '/api/onboarding' ? 20 : 10)) { res.setHeader('Retry-After', '60'); return send(429, { error: 'Please wait a minute before asking again.' }); }
    requests.set(rateKey, entry);
    try {
      const chunks = []; let size = 0;
      // Decision context can contain thousands of multi-byte characters.
      const bodyLimit = audio ? MAX_AUDIO_BYTES + 16384 : req.url === '/api/plan-discussion' ? 384000 : req.url === '/api/decision-plan' ? 49152 : req.url === '/api/onboarding' ? 65536 : 16384;
      if (Number(req.headers['content-length']) > bodyLimit) throw new ApiError(413, 'The request is too large.');
      for await (const chunk of req) {
        size += chunk.length;
        if (size > bodyLimit) throw new ApiError(413, 'The request is too large.');
        chunks.push(chunk);
      }
      let body;
      if (audio) {
        let form;
        try { form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': contentType } }).formData(); }
        catch { throw new ApiError(400, 'Could not read the recording. Please try again.'); }
        body = form.get('file');
        validateRecording(body);
      } else {
        try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw new ApiError(400, 'Send valid JSON.'); }
      }
      const controller = new AbortController();
      const cancel = () => { if (!res.writableEnded) controller.abort(); };
      res.once('close', cancel);
      try {
        const result = await generateRequest(body, { signal: controller.signal });
        if (!res.destroyed) send(200, result);
      } finally { res.removeListener('close', cancel); }
    } catch (error) { if (!res.destroyed && !res.headersSent) send(error instanceof ApiError ? error.status : 500, { error: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.' }); }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.API_HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
  const port = Number(process.env.PORT || process.env.API_PORT || 8787);
  const server = createApi();
  server.requestTimeout = 110000;
  server.listen(port, host, () => {
    console.log(`Claro AI service: http://${host}:${port}`);
    const status = aiStatus();
    console.log(status.configured ? `${status.provider} configured (${status.model}).` : 'No AI provider key configured. Add OPENAI_API_KEY or GROQ_API_KEY to the server environment.');
  });
}
