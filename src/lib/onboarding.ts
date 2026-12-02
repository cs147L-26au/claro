import type { Factor } from './model.ts';
import type { BusinessProfile as Business } from './business-data.ts';

// The onboarding conversation's topics. The AI covers them adaptively; guided mode (no AI) asks them in order.
export type Topic = 'about' | 'goals' | 'challenge' | 'values';
export type PlanDraft = { summary: string; goals: string[]; factors: Factor[]; reasons: Record<string, string> };

const industryOpenings: Record<string, { question: string; replies: string[] }> = {
  'café or restaurant': {
    question: 'What food or drinks do you offer, and who do you usually serve?',
    replies: ['We run a café', 'We run a restaurant', 'We offer takeaway or catering'],
  },
  'retail shop': {
    question: 'What does your shop sell, and who typically shops with you?',
    replies: ['We sell everyday essentials', 'We sell specialty products', 'We sell handmade goods'],
  },
  services: {
    question: 'What services do you offer, and who do you help?',
    replies: ['We help individuals', 'We work with businesses', 'We serve both'],
  },
  'online store': {
    question: 'What do you sell online, and who are you hoping to reach?',
    replies: ['We sell physical products online', 'We sell digital products', 'We offer online services'],
  },
  trades: {
    question: 'What kind of trade work do you do, and who are your clients?',
    replies: ['We help homeowners', 'We work on commercial projects', 'We serve both'],
  },
};
function industryOpening(business: Business) {
  return industryOpenings[business.industry.trim().toLowerCase()];
}
export function greeting(business: Business) {
  const hi = business.ownerName ? `Hi ${business.ownerName}!` : 'Hi!';
  const industry = business.industry.trim();
  const context = industry && industry.toLowerCase() !== 'other' ? `You selected “${industry}” for ${business.name}. ` : '';
  const question = industryOpening(business)?.question || `What does ${business.name} offer, and who are your customers?`;
  return `${hi} I’m Claro. Let’s shape a plan for ${business.name} together. I’ll ask a few questions, draft something, and you edit it until it feels right. It’s your plan.\n\n${context}${question}`;
}
export function aboutReplies(business: Business): string[] {
  const opening = industryOpening(business);
  if (opening) return [...opening.replies];
  const industry = business.industry.trim();
  return industry && industry.toLowerCase() !== 'other'
    ? [`We specialize in ${industry}`, 'We serve individuals', 'We work with businesses']
    : ['We sell products', 'We provide services', 'We’re still exploring'];
}

/** Context comes from what the owner has shared, never from other tasks or decisions. */
export function businessPriorityContext(business: Business, answers: string[] = []): string {
  const details = [
    `Business: ${business.name}`, business.industry && `Industry: ${business.industry}`,
    business.stage && `Stage: ${business.stage}`,
    ...(answers.length ? answers.map(answer => answer.trim()).filter(Boolean)
      : [business.plan?.summary || '', ...(business.plan?.goals || [])]),
  ].filter(Boolean);
  return details.join('\n').slice(0, 2000);
}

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
