import { casual } from 'chrono-node/en';
import { validDate } from './model.ts';

export type DeadlineResult = { date: string; error: null; monthFirst: boolean } | { date: null; error: string; monthFirst: false };
const error = (): DeadlineResult => ({ date: null, error: 'Enter one valid deadline, such as Dec 15, 12/15/2026, or next week.', monthFirst: false });
const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const invalidNamedDay = new RegExp(`(?:\\b${month}\\.?\\s+(3[2-9]|[4-9]\\d)\\b|\\b(3[2-9]|[4-9]\\d)(?:st|nd|rd|th)?\\s+${month}\\b)`, 'i');

/** Interpret entry text locally, keeping API/database dates strictly YYYY-MM-DD. */
export function parseDeadline(value: string, reference = new Date()): DeadlineResult {
  let input = value.trim().replace(/\s+/g, ' ');
  if (!input || /^(?:none|no deadline|no date)$/i.test(input)) return { date: '', error: null, monthFirst: false };
  if (input.length > 120 || !Number.isFinite(reference.getTime())) return error();
  input = input.replace(/^(?:(?:due(?: date)?|deadline)(?: is)?\s*:?\s+|by\s+|on\s+)+/i, '').replace(/[.!]$/, '').trim();
  if (/^(?:eod|end of (?:the )?day)$/i.test(input)) input = 'today';
  if (/^eow$/i.test(input)) input = 'end of this week';
  if (invalidNamedDay.test(input)) return error();

  // Explicit ISO dates never fall through to a permissive text interpretation.
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(input)) {
    const [year, month, day] = input.split('-');
    const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    return validDate(date) ? { date, error: null, monthFirst: false } : error();
  }
  try {
    // A deadline is a calendar day: noon avoids time-only forward-rollovers and
    // local date components avoid UTC shifts near midnight or daylight saving.
    const anchor = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate(), 12);
    const results = casual.parse(input, anchor, { forwardDate: true });
    if (results.length !== 1) return error();
    const result = results[0];
    if (result.index !== 0 || result.text.length !== input.length || result.end ||
        !(['day', 'month', 'year', 'weekday'] as const).some(part => result.start.isCertain(part))) return error();
    const year = result.start.get('year');
    const month = result.start.get('month');
    const day = result.start.get('day');
    if (year === null || month === null || day === null) return error();
    const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (!validDate(date)) return error();
    const numeric = input.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-]\d{2,4})?$/);
    const monthFirst = Boolean(numeric && Number(numeric[1]) <= 12 && Number(numeric[2]) <= 12 && numeric[1] !== numeric[2]);
    return { date, error: null, monthFirst };
  } catch { return error(); }
}
