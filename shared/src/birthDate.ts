// Feature 026: the date-of-birth rules. Pure, no DOM, and `today` is ALWAYS a parameter, so every
// birthday-boundary case is a test with an injected day, not a test that waits for a date.
//
// Why not `Date`: `new Date('2026-02-31')` silently becomes 3 March (and `new Date('2026-10-12T')` is
// `NaN` — feature 016's measured lesson with the same family of parser). A date the calendar does not
// have must be REFUSED, never rolled into the next month, so validity is an explicit calendar check.
//
// A date is `YYYY-MM-DD` — a calendar day with no time and no zone. That is also what the database's
// `date` column stores, so nothing is ever converted through an instant.

/** Age bounds. 120 is above the verified maximum human lifespan, so it rejects
 *  typos without rejecting anyone real. 13 is a product default for
 *  self-registration — NOT a compliance position; if this product ever needs one
 *  legally, that is a separate decision with different inputs. Both bound a date of
 *  birth too (feature 026), measured on the person's own day. */
export const MIN_AGE = 13;
export const MAX_AGE = 120;

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

/** The Gregorian rule: divisible by 4, except centuries, except centuries divisible by 400. */
function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Days in a month (1-12) of a year; 0 for a month that does not exist. */
export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) return 0;
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Whether the calendar has this day. 31 February, 29 February of a common year, month 13: no. */
export function isRealDate(year: number, month: number, day: number): boolean {
  if (![year, month, day].every(Number.isInteger)) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

const pad = (n: number, width: number) => String(n).padStart(width, '0');

export function partsToIso(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** `YYYY-MM-DD` -> parts, or `undefined` for anything else, including an impossible date. */
export function isoToParts(iso: string): DateParts | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return undefined;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  return isRealDate(year, month, day) ? { year, month, day } : undefined;
}

/**
 * Whole years between a birth date and `today`, counted on the BIRTHDAY: one year less the day before,
 * one more on the day itself. A 29 February birthday turns a year older on 1 March of a common year.
 * `undefined` for a malformed date or a birth date after today.
 */
export function ageOn(birthIso: string, todayIso: string): number | undefined {
  const b = isoToParts(birthIso);
  const t = isoToParts(todayIso);
  if (!b || !t) return undefined;
  if (birthIso > todayIso) return undefined; // ISO dates compare correctly as strings
  let age = t.year - b.year;
  if (t.month < b.month || (t.month === b.month && t.day < b.day)) age -= 1;
  return age;
}

/** A real date, not in the future, for a person aged MIN_AGE to MAX_AGE (inclusive) on `today`. */
export function isValidBirthDate(birthIso: string, todayIso: string): boolean {
  const age = ageOn(birthIso, todayIso);
  return age !== undefined && age >= MIN_AGE && age <= MAX_AGE;
}

/**
 * The years to offer, latest first: from `thisYear - MIN_AGE` back to `thisYear - MAX_AGE - 1`.
 *
 * The lower end is one more than MAX_AGE on purpose: someone born in December 1905 is still 120 on
 * 28 November 2026 (their 121st birthday is a month away), so 1905 must be offered or that person is
 * locked out. A year's early dates may still fail `isValidBirthDate`; the form says so instead of hiding
 * the year. The list moves forward by itself each January — nothing to release.
 */
export function eligibleYears(todayIso: string): number[] {
  const today = isoToParts(todayIso);
  if (!today) return [];
  const years: number[] = [];
  for (let y = today.year - MIN_AGE; y >= today.year - MAX_AGE - 1; y--) years.push(y);
  return years;
}

/**
 * The age the product uses for a profile, on `today`:
 *   a date of birth  ->  computed from it (never stale),
 *   else a stored age ->  that number (an account that predates the date),
 *   else unknown.
 * The date WINS: an old stored age is never a second truth beside it.
 */
export function ageOf(
  profile: { birthDate?: string | null; age?: number | null },
  todayIso: string,
): number | undefined {
  if (profile.birthDate) {
    const fromDate = ageOn(profile.birthDate, todayIso);
    if (fromDate !== undefined) return fromDate;
  }
  return typeof profile.age === 'number' ? profile.age : undefined;
}

/** The person's own calendar day, from the device — NOT El Salvador's. The form is exact on it. */
export function localTodayIso(now: Date = new Date()): string {
  return partsToIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

// ── Presentation rules the two surfaces must AGREE on (so they live here, not per surface) ───────────

export type BirthPart = 'day' | 'month' | 'year';

/**
 * The order of the three choices follows the display language: Spanish día · mes · año; English
 * month · day · year (an English reader expects the month first). One constant, so the web app and the
 * phone cannot disagree (`/speckit-analyze` U2).
 */
export function birthDateOrder(language: string): BirthPart[] {
  return language === 'en' ? ['month', 'day', 'year'] : ['day', 'month', 'year'];
}

/**
 * The twelve month names in the display language, January first. From the platform's own
 * `Intl.DateTimeFormat`, so no month name enters the locale files (the same idiom `Intl.DisplayNames`
 * uses for countries). Spanish stays lowercase ("septiembre"); English is sentence case ("September").
 */
export function monthNames(language: string): string[] {
  const lang = language === 'en' ? 'en' : 'es';
  const fmt = new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, i) => {
    const name = fmt.format(new Date(Date.UTC(2000, i, 1)));
    return lang === 'en' ? name.charAt(0).toUpperCase() + name.slice(1) : name;
  });
}

/** The three choices as the form holds them: strings, `''` meaning "not chosen yet". */
export interface BirthParts {
  day: string;
  month: string;
  year: string;
}

export const EMPTY_BIRTH_PARTS: BirthParts = { day: '', month: '', year: '' };

/** What is wrong with what has been chosen so far, if anything. */
export type BirthDateProblem = 'incomplete' | 'invalid' | 'under' | null;

const chosenCount = (p: BirthParts) => [p.day, p.month, p.year].filter((v) => v !== '').length;

/**
 * Judges the three choices on `todayIso`.
 *   nothing chosen  -> null (ABSENCE is layer one's question — `missingProfileFields` — not a problem here)
 *   one or two      -> 'incomplete'
 *   all three       -> 'invalid' (not a real date, in the future, or over 120), 'under' (under 13), or null
 */
export function birthDateProblem(parts: BirthParts, todayIso: string): BirthDateProblem {
  const n = chosenCount(parts);
  if (n === 0) return null;
  if (n < 3) return 'incomplete';
  const iso = partsToIso(Number(parts.year), Number(parts.month), Number(parts.day));
  if (!isoToParts(iso)) return 'invalid';
  const age = ageOn(iso, todayIso);
  if (age === undefined) return 'invalid'; // in the future
  if (age < MIN_AGE) return 'under';
  if (age > MAX_AGE) return 'invalid';
  return null;
}

/** `YYYY-MM-DD` when all three are chosen and form a valid date; otherwise `undefined`. */
export function birthPartsToIso(parts: BirthParts, todayIso: string): string | undefined {
  if (chosenCount(parts) < 3 || birthDateProblem(parts, todayIso) !== null) return undefined;
  return partsToIso(Number(parts.year), Number(parts.month), Number(parts.day));
}

/** `YYYY-MM-DD` -> the three strings (all `''` for anything that is not a date). */
export function isoToBirthParts(iso: string | undefined | null): BirthParts {
  const p = iso ? isoToParts(iso) : undefined;
  return p ? { day: String(p.day), month: String(p.month), year: String(p.year) } : { ...EMPTY_BIRTH_PARTS };
}

/**
 * The day list for what is chosen so far: before a month is chosen, 31; before a year is chosen, February
 * is offered as 29 (leap-permissive) so a person is never blocked from a 29 February birthday by the order
 * they chose in — a later year that is not leap clears the day instead.
 */
export function dayCount(parts: Pick<BirthParts, 'month' | 'year'>): number {
  const month = parts.month === '' ? 0 : Number(parts.month);
  if (month === 0) return 31;
  const year = parts.year === '' ? 2000 : Number(parts.year);
  return daysInMonth(year, month);
}
