import { ApiError } from './api-error.mjs';
import { generateStructuredResult } from './ai-provider.mjs';

export async function discussPlan(body, options = {}) {
  const { context, messages } = body || {};
  if (typeof context !== 'string' || !context.trim() || context.length > 80000 ||
      !Array.isArray(messages) || !messages.length || messages.length > 9 ||
      messages.some(m => !['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string' ||
        !m.content.trim() || m.content.length > 2000) || messages.at(-1).role !== 'user') {
    throw new ApiError(400, 'Send a question about the current plan.');
  }
  const result = await generateStructuredResult({
    schemaName: 'plan_discussion', maxTokens: 850,
    schema: { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'], additionalProperties: false },
    messages: [
      { role: 'system', content: 'Discuss the supplied Claro plan with its owner. Use the plan as background data. Answer the latest question directly in plain language, referencing the relevant step, priority or tradeoff. Suggest alternatives when asked. You cannot edit the plan or calendar. Never claim to have verified new facts. Default to one or two short sentences. Offer more detail only if the owner asks for it.' },
      { role: 'user', content: 'Plan for discussion:\n' + context },
      ...messages.map(({ role, content }) => ({ role, content })),
    ],
  }, options);
  if (typeof result?.reply !== 'string' || !result.reply.trim() || result.reply.length > 2000) {
    throw new ApiError(502, 'Claro’s reply was incomplete. Please try again.');
  }
  return { reply: result.reply.trim() };
}
