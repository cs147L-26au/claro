import { dateLabel, validDate } from './model.ts';

export type DeadlineSelection = { mode: 'none' | 'date' | 'range'; start: string; end: string };
export const noDeadline = (): DeadlineSelection => ({ mode: 'none', start: '', end: '' });

export function validDeadlineSelection(value: DeadlineSelection): boolean {
  if (value.mode === 'none') return !value.start && !value.end;
  if (!value.end || !validDate(value.end)) return false;
  return value.mode === 'date' ? !value.start : Boolean(value.start && validDate(value.start) && value.start <= value.end);
}
export function selectDeadlineDay(value: DeadlineSelection, date: string): DeadlineSelection {
  if (!date || !validDate(date)) throw new Error('Choose a day from the calendar.');
  if (value.mode !== 'range') return { mode: 'date', start: '', end: date };
  if (!value.start || value.end) return { mode: 'range', start: date, end: '' };
  return { mode: 'range', start: date < value.start ? date : value.start, end: date < value.start ? value.start : date };
}
export function deadlineSelectionLabel(value: DeadlineSelection): string {
  if (value.mode === 'none') return 'No deadline';
  if (value.mode === 'range') return value.start && value.end ? `${dateLabel(value.start)} – ${dateLabel(value.end)}` : 'Choose a date range';
  return value.end ? dateLabel(value.end) : 'Choose a date';
}
export function calendarMonthDays(month: string): (string | null)[] {
  const [year, number] = month.split('-').map(Number);
  const first = new Date(year, number - 1, 1, 12);
  const count = new Date(year, number, 0, 12).getDate();
  return Array.from({ length: Math.ceil((first.getDay() + count) / 7) * 7 }, (_, index) => {
    const day = index - first.getDay() + 1;
    return day < 1 || day > count ? null : `${month}-${String(day).padStart(2, '0')}`;
  });
}
export function shiftCalendarMonth(month: string, offset: number): string {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(year, number - 1 + offset, 1, 12);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// A flexible finish window is a readable task constraint, stored with the existing
// description. The existing due_date remains the latest acceptable finish date.
// Keeping the constraint in the description preserves it in saved plan snapshots
// and ensures any window change invalidates an earlier recommendation.
export function readDeadlineSelection(notes: string, dueDate: string): { description: string; selection: DeadlineSelection } {
  const match = notes.match(/\n\nPreferred completion window: (\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})\.$/);
  const selection: DeadlineSelection = match ? { mode: 'range', start: match[1], end: match[2] } : noDeadline();
  if (match && selection.end === dueDate && validDeadlineSelection(selection)) return { description: notes.slice(0, match.index), selection };
  return { description: notes, selection: dueDate ? { mode: 'date', start: '', end: dueDate } : noDeadline() };
}
export function descriptionWithDeadline(description: string, selection: DeadlineSelection): string {
  if (!validDeadlineSelection(selection)) throw new Error('Choose a complete date or date range.');
  const notes = description.trim() + (selection.mode === 'range' ? `\n\nPreferred completion window: ${selection.start} to ${selection.end}.` : '');
  if (notes.length > 2000) throw new Error('Shorten your description slightly to leave room for the selected completion window.');
  return notes;
}
export function earliestCompletion(notes: string, dueDate: string): string {
  return readDeadlineSelection(notes, dueDate).selection.start;
}
export function suggestedPlanStart(notes: string, dueDate: string, today: string, durationDays = 1): string {
  const earliest = earliestCompletion(notes, dueDate);
  if (!earliest) return today;
  const start = new Date(`${earliest}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - Math.max(0, durationDays - 1));
  const date = start.toISOString().slice(0, 10);
  return date > today ? date : today;
}
