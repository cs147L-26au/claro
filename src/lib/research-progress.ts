import { dateLabel } from './model.ts';

type ProgressInput = { title: string; description: string; dueDate: string };
type ProgressFactor = { name: string; weight: number };

/** What the decision is about, without the leading verb: "Choose a T-shirt supplier" → "a T-shirt supplier". */
export function decisionTopic(title: string) {
  const topic = title.trim().replace(/[.!?]+$/, '')
    .replace(/^(?:help me |i need to |i want to |we need to )?(?:choose|chose|find|pick|select|decide on|decide|hire|buy|get|compare|switch to|look for)\s+/i, '');
  return topic || title.trim();
}

/**
 * Short, specific status lines shown while the plan is researched, built from the owner's own task
 * details so they show what Claro is weighing. No extra AI calls: the research request is one call.
 */
export function researchProgressLines(input: ProgressInput, priorities: ProgressFactor[]): string[] {
  const topic = decisionTopic(input.title);
  const budget = `${input.title} ${input.description}`.match(/\$\s?\d[\d,]*(?:\.\d+)?\s?[kK]?/)?.[0].replace(/\s/g, '');
  const top = [...priorities].filter(f => f.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 2);
  const lines = [
    `Reading “${input.title.trim()}”`,
    `Searching the web for ${topic}`,
    ...(budget ? [`Checking options that fit ${budget}`] : []),
    ...top.map(f => `Weighing ${f.name.toLowerCase()} · you rated it ${f.weight}`),
    'Comparing sources side by side',
    input.dueDate ? `Planning steps before ${dateLabel(input.dueDate)}` : 'Choosing a realistic pace',
    'Picking the strongest match',
    'Drafting your next steps',
  ];
  // The last line stays up until the plan arrives, so it must stay true for as long as it shows.
  return [...lines, 'Double-checking links and details'];
}
