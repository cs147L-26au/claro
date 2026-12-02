import { addPlanDays, type PlanAction, type PlanDay } from './decision-plan.ts';
import { dateLabel } from './model.ts';
import type { SavedDecisionPlan } from './decision-plan-service.ts';

export function planDayLabel(day: PlanDay): string {
  return day.endDay && day.endDay !== day.day ? `Days ${day.day}–${day.endDay}` : `Day ${day.day}`;
}
export function planDateWindow(day: PlanDay, startDate: string) {
  return { start: addPlanDays(startDate, day.day - 1), end: addPlanDays(startDate, (day.endDay ?? day.day) - 1) };
}
export function dateWindowLabel(start: string, end: string): string {
  return start === end ? dateLabel(start) : `${dateLabel(start)} – ${dateLabel(end)}`;
}
export type ScheduledAction = { action: PlanAction; day: PlanDay; start: string; end: string; flexible: boolean };
/** Match persisted IDs instead of titles, which may be duplicated or edited. */
export function scheduledActionMap(plans: SavedDecisionPlan[]) {
  const result = new Map<string, ScheduledAction>();
  for (const saved of plans) {
    if (saved.status !== 'accepted' || !saved.decisionId || !saved.startDate) continue;
    for (const day of saved.plan.days) for (const [index, action] of day.actions.entries()) {
      result.set(`${saved.decisionId}-${day.day}-${index + 1}`, {
        action, day, ...planDateWindow(day, saved.startDate), flexible: saved.plan.scheduleVersion === 2,
      });
    }
  }
  return result;
}
