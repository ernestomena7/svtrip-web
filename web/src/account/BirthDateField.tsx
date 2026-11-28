// Feature 026, US1: the date of birth, chosen as DAY, MONTH and YEAR directly.
//
// Three native `<select>`s on the `Select` feature 011 introduced for the country, not a month-grid
// calendar (paging back month by month to reach 1990), not `type="date"` (a different control in every
// browser, no say over how it reads in Spanish) and not a typed mask (day/month confusion between our two
// languages). The platform picker gives keyboard type-ahead on desktop ("1990"), the phone's own wheel, and
// screen-reader semantics for free; the pure rules live in `@svtrip/shared` so the phone agrees.
//
// Controlled from outside, like `ProfileFieldsForm`: it renders the three choices and reports changes.
//
// Behaviours that are the point (contracts/form-behaviour.md):
//   - the ORDER follows the language (día · mes · año / month · day · year), and re-orders on a switch
//     without losing the choices;
//   - the day list is sized by the month and year, and a day that stops existing is CLEARED and flagged,
//     never rolled into the next month;
//   - a problem with all three chosen shows at once; "incomplete" waits until the person leaves the group
//     (or submits), so the first selection is never an error;
//   - an account that has only an age (one that predates the date) sees it, and is never required to
//     provide a date.
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MIN_AGE,
  birthDateOrder,
  birthDateProblem,
  dayCount,
  eligibleYears,
  localTodayIso,
  monthNames,
  type BirthPart,
  type BirthParts,
} from '@svtrip/shared';
import { Select, cx } from '../components/ui';

// Month gets the widest column: "septiembre" is the longest name and must not be clipped at 360 px.
const COLUMNS: Record<string, string> = {
  es: 'grid-cols-[1fr_1.5fr_1fr]', // día · mes · año
  en: 'grid-cols-[1.5fr_1fr_1fr]', // month · day · year
};

// The date selects trade the control's right padding for room: the three share one row on a phone.
const SELECT_FIT = '!pl-3 !pr-2';

export function BirthDateField({
  value,
  onChange,
  language,
  legacyAge,
  submitted = false,
  today,
}: {
  value: BirthParts;
  onChange: (next: BirthParts) => void;
  language: string;
  /** The stored age of an account that has no date yet, offered as the reason to add one. */
  legacyAge?: number;
  /** The form was submitted: an empty or incomplete date is now worth flagging. */
  submitted?: boolean;
  /** The person's own calendar day. Injected in tests; the device's day otherwise. */
  today?: string;
}) {
  const { t } = useTranslation();
  const todayIso = today ?? localTodayIso();
  const errId = useId();
  const [left, setLeft] = useState(false); // the person has moved focus out of the group
  const [cleared, setCleared] = useState(false); // a month/year change removed the chosen day

  const order = birthDateOrder(language);
  const months = monthNames(language);
  const years = eligibleYears(todayIso);
  const days = Array.from({ length: dayCount(value) }, (_, i) => i + 1);

  const problem = birthDateProblem(value, todayIso);
  const empty = value.day === '' && value.month === '' && value.year === '';
  // All three chosen: say so at once. Fewer than three: only once the person has left the group, cleared a
  // day, or submitted — never on the first selection.
  const shown =
    problem === 'under' || problem === 'invalid'
      ? problem
      : problem === 'incomplete' && (left || cleared || submitted)
        ? 'incomplete'
        : empty && submitted
          ? 'incomplete'
          : null;
  const errorText =
    shown === 'under'
      ? t('account.errors.birthDateUnder', { min: MIN_AGE })
      : shown === 'invalid'
        ? t('account.errors.birthDateInvalid')
        : shown === 'incomplete'
          ? t('account.errors.birthDateIncomplete')
          : null;

  function choose(part: BirthPart, v: string) {
    const next: BirthParts = { ...value, [part]: v };
    if (part !== 'day' && next.day !== '' && Number(next.day) > dayCount(next)) {
      next.day = ''; // 31 February must not survive a change of month or year — and must not roll over
      setCleared(true);
    }
    onChange(next);
  }

  const label = (part: BirthPart) => t(`account.birthDate.${part}`);
  const flagged = (part: BirthPart) =>
    shown !== null && (shown === 'incomplete' ? value[part] === '' : true);

  const control = (part: BirthPart) => (
    <Select
      key={part}
      aria-label={label(part)}
      aria-invalid={flagged(part) || undefined}
      aria-describedby={errorText ? errId : undefined}
      value={value[part]}
      onChange={(e) => choose(part, e.target.value)}
      className={cx(SELECT_FIT, flagged(part) && 'border-primary')}
      data-part={part}
    >
      <option value="">{label(part)}</option>
      {part === 'day' && days.map((d) => <option key={d} value={String(d)}>{d}</option>)}
      {part === 'month' && months.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
      {part === 'year' && years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
    </Select>
  );

  return (
    <fieldset
      className="space-y-1.5"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setLeft(true);
      }}
    >
      <legend className="mb-1.5 text-sm font-bold text-muted">{t('account.birthDate.legend')}</legend>
      {legacyAge !== undefined && empty && (
        <p className="text-sm text-muted" data-testid="birth-legacy-age">
          {t('account.birthDate.legacyAge', { age: legacyAge })}
        </p>
      )}
      <div className={cx('grid gap-2', COLUMNS[language === 'en' ? 'en' : 'es'])}>{order.map(control)}</div>
      {errorText && (
        <p id={errId} className="text-sm text-primary" data-testid="birth-error">
          {errorText}
        </p>
      )}
    </fieldset>
  );
}
