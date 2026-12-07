import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { Factor, validateFactors } from './model';
import type { BusinessProfile } from './business-data';
import { DecisionBrief, requestDecisionPriorities } from './decision-ai';
import type { DecisionPlanInput } from './decision-plan';
import { requestDecisionPlan } from './decision-plan-client';
import { resolveApiUrl } from './api-url';
import { requestTranscription } from './transcription';
import { requireSupabase } from './supabase';
import { createAuthenticatedFetch } from './authenticated-fetch';
const apiFetch = createAuthenticatedFetch(async () => {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error) throw error;
  return data.session?.access_token;
});
export type Suggestion = { summary: string; factors: { id: string; weight: number; reason: string }[] };
function apiUrl() {
  return resolveApiUrl({
    configuredUrl: process.env.EXPO_PUBLIC_API_URL,
    development: __DEV__,
    platform: Platform.OS,
    browserHostname: Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hostname : undefined,
    expoHostUri: Constants.expoConfig?.hostUri,
  });
}
export function suggestDecisionPriorities(brief: DecisionBrief, signal?: AbortSignal) {
  return requestDecisionPriorities(apiUrl(), brief, { signal, fetchImpl: apiFetch });
}
export function generateTaskDecisionPlan(input: DecisionPlanInput, signal?: AbortSignal) {
  return requestDecisionPlan(apiUrl(), input, signal, apiFetch);
}
export async function transcribeVoiceMessage(uri: string, signal: AbortSignal) {
  const file = Platform.OS === 'web'
    ? await (await fetch(uri, { signal })).blob()
    : { uri, name: 'message.m4a', type: 'audio/mp4' };
  return requestTranscription(apiUrl(), file, signal, apiFetch);
}
export async function suggestPriorities(context: string, factors: Factor[]): Promise<Suggestion> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await apiFetch(`${apiUrl()}/api/priorities`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context, factors: factors.map(({ id, name, description, weight }) => ({ id, name, description, weight })) }),
      signal: controller.signal,
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Recommendations are unavailable. Please try again.');
    if (!body || typeof body.summary !== 'string' || !Array.isArray(body.factors) || body.factors.length !== factors.length ||
      new Set(body.factors.map((f: { id: string }) => f.id)).size !== factors.length ||
      !body.factors.every((f: { id: string; reason: string }) => factors.some(x => x.id === f.id) && typeof f.reason === 'string') ||
      !validateFactors(factors.map(f => ({ ...f, weight: body.factors.find((r: { id: string }) => r.id === f.id)?.weight })))) {
      throw new Error('The response was incomplete. Please try again.');
    }
    return body;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('The request took too long. Please try again.');
    if (error instanceof TypeError) throw new Error('Cannot reach Claro. Check your connection and try again.');
    throw error;
  } finally { clearTimeout(timeout); }
}

export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type OnboardingTurn = { reply: string; quickReplies: string[]; plan: (Suggestion & { goals: string[] }) | null };
/** One turn of the onboarding co-creation chat. Only the chat, business profile, factors, and draft are sent. */
export async function onboardingTurn(business: BusinessProfile, messages: ChatMessage[], factors: Factor[], plan: { summary: string; goals: string[] } | null): Promise<OnboardingTurn> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await apiFetch(`${apiUrl()}/api/onboarding`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({
        business: { name: business.name, ownerName: business.ownerName, industry: business.industry, stage: business.stage },
        messages: messages.slice(-40), factors: factors.map(({ id, name, description, weight }) => ({ id, name, description, weight })), plan,
      }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Claro is unavailable right now. Please try again.');
    const weights = body?.plan?.factors;
    if (!body || typeof body.reply !== 'string' || !Array.isArray(body.quickReplies) || (body.plan !== null && (
      typeof body.plan?.summary !== 'string' || !Array.isArray(body.plan.goals) || !Array.isArray(weights) || weights.length !== factors.length ||
      new Set(weights.map((f: { id: string }) => f.id)).size !== factors.length ||
      !validateFactors(factors.map(f => ({ ...f, weight: weights.find((r: { id: string }) => r.id === f.id)?.weight })))))) {
      throw new Error('Claro’s reply was incomplete. Please try again.');
    }
    return body;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('Claro took too long to respond. Please try again.');
    if (error instanceof TypeError) throw new Error('Cannot reach Claro. Check your connection and try again.');
    throw error;
  } finally { clearTimeout(timeout); }
}

export async function askAboutPlan(context: string, messages: ChatMessage[], signal: AbortSignal): Promise<string> {
  const response = await apiFetch(`${apiUrl()}/api/plan-discussion`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ context, messages: messages.slice(-9) }),
  });
  const body = await response.json();
  if (!response.ok || typeof body?.reply !== 'string' || !body.reply.trim()) {
    throw new Error(body?.error || 'Could not get a reply. Please try again.');
  }
  return body.reply;
}
