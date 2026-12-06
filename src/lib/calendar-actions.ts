import type { Task, Decision } from './model.ts';
import type { SavedDecisionPlan } from './decision-plan-service.ts';
import type { PostDecisionTaskRow } from './priorities/database.types.ts';

export type CalendarActionGroup = {
  decisionId: string; title: string; deadline: string;
  steps: PostDecisionTaskRow[]; completed: number;
};

/** The action list spans all dates; calendar navigation must never hide work. */
export function groupCalendarActions(rows: PostDecisionTaskRow[],
  plans: Pick<SavedDecisionPlan, 'status' | 'decisionId' | 'taskId' | 'input'>[],
  tasks: Pick<Task, 'id' | 'title' | 'dueDate'>[], decisions: Pick<Decision, 'id' | 'title'>[]): CalendarActionGroup[] {
  const accepted = new Map(plans.filter(plan => plan.status === 'accepted' && plan.decisionId)
    .map(plan => [plan.decisionId, plan]));
  const taskById = new Map(tasks.map(task => [task.id, task]));
  const decisionById = new Map(decisions.map(decision => [decision.id, decision]));
  const groups = new Map<string, CalendarActionGroup>();
  for (const row of rows) {
    let group = groups.get(row.decision_id);
    if (!group) {
      const plan = accepted.get(row.decision_id);
      const task = plan ? taskById.get(plan.taskId) : undefined;
      group = { decisionId: row.decision_id,
        title: task?.title || plan?.input.title || decisionById.get(row.decision_id)?.title || 'Saved decision',
        deadline: task ? task.dueDate : plan?.input.dueDate || '', steps: [], completed: 0 };
      groups.set(row.decision_id, group);
    }
    group.steps.push(row);
    if (row.done) group.completed++;
  }
  for (const group of groups.values()) group.steps.sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id.localeCompare(b.id));
  return [...groups.values()].sort((a, b) =>
    (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31') || a.title.localeCompare(b.title));
}

/** A plan stays in the action list (checked steps included) until every step is done, then it moves to completed. */
export function splitFinishedGroups(groups: CalendarActionGroup[]) {
  const finished = (group: CalendarActionGroup) => group.steps.length > 0 && group.completed === group.steps.length;
  return { active: groups.filter(group => !finished(group)), finished: groups.filter(finished) };
}
