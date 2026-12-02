import type { Factor } from './model.ts';

export function importanceLabel(value: number): string {
  return value <= 0 ? 'Off' : value < 34 ? 'Low' : value < 67 ? 'Medium' : 'High';
}

/** Chart proportions come from independent slider ratings; saved ratings never rebalance. */
export function prioritySegments(factors: Factor[]) {
  const ratings = factors.map(f => ({ ...f, rating: Number.isFinite(f.weight) ? Math.max(0, f.weight) : 0 }));
  const total = ratings.reduce((sum, f) => sum + f.rating, 0);
  let start = 0;
  return ratings.map(f => {
    const share = total ? f.rating / total : 0;
    const segment = { ...f, start, share };
    start += share;
    return segment;
  }).filter(f => f.share > 0);
}
