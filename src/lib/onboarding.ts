import type { Factor } from './model.ts';
import type { BusinessProfile as Business } from './business-data.ts';

// The onboarding conversation's topics. The AI covers them adaptively; guided mode (no AI) asks them in order.
export type Topic = 'about' | 'goals' | 'challenge' | 'values';
export type PlanDraft = { summary: string; goals: string[]; factors: Factor[]; reasons: Record<string, string> };

export function greeting(business: Business) {
  const hi = business.ownerName ? `Hi ${business.ownerName}!` : 'Hi!';
  return `${hi} I’m Claro. Let’s shape a plan for ${business.name} together. I’ll ask a few questions, draft something, and you edit it until it feels right. It’s your plan.\n\nTo start: what does ${business.name} do, and who are your customers?`;
}
export const aboutReplies = (business: Business) => business.industry ? [`We’re a ${business.industry.toLowerCase()}`] : [];

export const guidedQuestions: { topic: Exclude<Topic, 'about'>; ask: string; quickReplies: string[] }[] = [
  { topic: 'goals', ask: 'Thanks. What are the 1–3 goals you most want to reach in the next year? Put each on its own line or separate them with commas.', quickReplies: ['Grow sales', 'Get more regular customers', 'Free up my time'] },
  { topic: 'challenge', ask: 'What’s the biggest challenge or constraint standing in the way right now? Money, time, staff, suppliers, something else?', quickReplies: ['Tight budget', 'Not enough time', 'Hard to hire'] },
  { topic: 'values', ask: 'Last one. When you have to make a tough call, what will you not compromise on?', quickReplies: ['Quality', 'Reliability', 'Treating people fairly'] },
];

export function splitGoals(text: string) {
  return text.split(/\n|;|,(?![^(]*\))/).map(g => g.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(g => g.length > 1).slice(0, 5)
    .map(g => g[0].toUpperCase() + g.slice(1));
}

function mentions(text: string, factor: Factor) {
  const haystack = text.toLowerCase();
  const words = [factor.name, ...factor.description.split(/\W+/)].map(w => w.toLowerCase()).filter(w => w.length > 3 && !['and', 'with', 'risk', 'term', 'long'].includes(w));
  return words.some(w => haystack.includes(w.slice(0, Math.max(4, w.length - 2))));
}

// Without AI, build an honest first draft straight from the owner's own words; the owner then edits it.
export function guidedPlan(business: Business, answers: Partial<Record<Topic, string>>, factors: Factor[]): PlanDraft {
  const goals = splitGoals(answers.goals || '');
  const parts = [`${business.name}${answers.about ? `: ${answers.about.trim().replace(/[.!]+$/, '')}` : ''}.`];
  if (answers.challenge) parts.push(`The main challenge right now: ${answers.challenge.trim().replace(/[.!]+$/, '')}.`);
  if (answers.values) parts.push(`Not up for compromise: ${answers.values.trim().replace(/[.!]+$/, '')}.`);
  const reasons: Record<string, string> = {};
  const weighted = factors.map(f => {
    const valued = mentions(answers.values || '', f), pressured = mentions(answers.challenge || '', f);
    reasons[f.id] = valued ? 'You said you won’t compromise on this.' : pressured ? 'Part of your biggest challenge.' : 'Your current rating.';
    // Ratings are independent 0–100 scores: raise what the owner named, leave the rest exactly as they set it.
    return { ...f, weight: valued ? Math.max(f.weight, 90) : pressured ? Math.max(f.weight, 75) : f.weight };
  });
  return { summary: parts.join(' '), goals: goals.length ? goals : [''], factors: weighted, reasons };
}
