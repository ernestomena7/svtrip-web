// Feature 026, US1 — the date-of-birth rules, as pure functions with `today` always injected.
//
// The corpus is the point: leap years (the Gregorian rule, not "divisible by 4"), impossible days,
// the birthday boundary (the day before, the day, the day after), the 13 and 120 bounds, and the year
// list moving with `today`. A date that is "probably right" is how a person gets refused on their own
// birthday, so every boundary is a case.
import { describe, it, expect } from 'vitest';
import {
  MAX_AGE,
  MIN_AGE,
  ageOf,
  ageOn,
  birthDateOrder,
  birthDateProblem,
  birthPartsToIso,
  dayCount,
  EMPTY_BIRTH_PARTS,
  isoToBirthParts,
  daysInMonth,
  eligibleYears,
  isRealDate,
  isValidBirthDate,
  isoToParts,
  localTodayIso,
  monthNames,
  partsToIso,
} from '../src/index';

describe('daysInMonth — the Gregorian leap rule', () => {
  it('has the right length for every month of a common year', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => daysInMonth(2023, m))).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
  });

  it('29 February exists in 2000 (divisible by 400) and 2024, not in 1900 or 2100 (divisible by 100, not 400) or 2023', () => {
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2023, 2)).toBe(28);
  });
});

describe('isRealDate — nothing rolls over into the next month', () => {
  it.each([
    [2023, 2, 29],
    [2023, 2, 30],
    [2023, 2, 31],
    [2023, 4, 31],
    [2023, 6, 31],
    [2023, 9, 31],
    [2023, 11, 31],
    [1900, 2, 29],
    [2023, 13, 1],
    [2023, 0, 1],
    [2023, 1, 0],
  ])('%i-%i-%i is not a real date', (y, m, d) => {
    expect(isRealDate(y, m, d)).toBe(false);
  });

  it.each([
    [2000, 2, 29],
    [2024, 2, 29],
    [2023, 12, 31],
    [2023, 1, 1],
  ])('%i-%i-%i is a real date', (y, m, d) => {
    expect(isRealDate(y, m, d)).toBe(true);
  });
});

describe('partsToIso / isoToParts', () => {
  it('round-trips and zero-pads', () => {
    expect(partsToIso(1990, 3, 5)).toBe('1990-03-05');
    expect(isoToParts('1990-03-05')).toEqual({ year: 1990, month: 3, day: 5 });
  });

  it('refuses anything that is not YYYY-MM-DD, and an impossible date, with undefined', () => {
    for (const bad of ['', 'abc', '1990-3-5', '1990/03/05', '1990-13-01', '2023-02-29', '1990-03-05T00:00:00Z']) {
      expect(isoToParts(bad), bad).toBeUndefined();
    }
  });
});

describe('ageOn — correct on the birthday, the day before and the day after', () => {
  // Born 15 March 1990.
  const born = '1990-03-15';
  it('is one year less the day BEFORE the birthday', () => expect(ageOn(born, '2023-03-14')).toBe(32));
  it('turns on the birthday itself', () => expect(ageOn(born, '2023-03-15')).toBe(33));
  it('stays after the birthday', () => expect(ageOn(born, '2023-03-16')).toBe(33));

  it('is never one year off at a year boundary (born 31 December)', () => {
    expect(ageOn('1990-12-31', '2023-12-30')).toBe(32);
    expect(ageOn('1990-12-31', '2023-12-31')).toBe(33);
    expect(ageOn('1990-12-31', '2024-01-01')).toBe(33);
  });

  it('a 29 February birthday: the person turns a year older on 1 March in a common year', () => {
    expect(ageOn('2000-02-29', '2023-02-28')).toBe(22);
    expect(ageOn('2000-02-29', '2023-03-01')).toBe(23);
    expect(ageOn('2000-02-29', '2024-02-29')).toBe(24);
  });

  it('is 0 on the day of birth and undefined for a birth date after today or a malformed one', () => {
    expect(ageOn('2023-05-01', '2023-05-01')).toBe(0);
    expect(ageOn('2023-05-02', '2023-05-01')).toBeUndefined();
    expect(ageOn('nope', '2023-05-01')).toBeUndefined();
  });
});

describe('isValidBirthDate — 13 to 120 on the person’s own day', () => {
  const today = '2026-11-28';
  it('accepts a person who turns 13 TODAY', () => expect(isValidBirthDate('2013-11-28', today)).toBe(true));
  it('refuses a person who turns 13 TOMORROW', () => expect(isValidBirthDate('2013-11-29', today)).toBe(false));
  it('accepts a person who turns 120 today and refuses one who turned 121 yesterday', () => {
    expect(isValidBirthDate('1906-11-28', today)).toBe(true);
    expect(isValidBirthDate('1905-11-27', today)).toBe(false);
  });
  it('refuses a future date', () => expect(isValidBirthDate('2026-11-29', today)).toBe(false));
  it('refuses an impossible or malformed date', () => {
    expect(isValidBirthDate('2023-02-31', today)).toBe(false);
    expect(isValidBirthDate('', today)).toBe(false);
  });
  it('uses the SAME bounds the age field enforced', () => {
    expect(MIN_AGE).toBe(13);
    expect(MAX_AGE).toBe(120);
  });
});

describe('eligibleYears — the list moves with today and never offers an impossible year', () => {
  it('starts at the latest year that can still be 13 and runs back to the earliest year that can still be 120', () => {
    const years = eligibleYears('2026-11-28');
    expect(years[0]).toBe(2013); // 2026 - 13: someone born early in 2013 is 13 today
    // 2026 - 121: someone born in December 1905 is still 120 on 28 November 2026 (their 121st birthday is
    // a month away), so the year MUST be offered — stopping at 1906 would lock that person out.
    expect(years[years.length - 1]).toBe(1905);
    expect(years).toHaveLength(MAX_AGE - MIN_AGE + 2);
  });

  it('every offered year contains at least one valid date, and the years just outside contain none', () => {
    const today = '2026-11-28';
    const years = eligibleYears(today);
    const anyValid = (y: number) => Array.from({ length: 12 }, (_, i) => i + 1).some((m) => Array.from({ length: daysInMonth(y, m) }, (_, i) => i + 1).some((d) => isValidBirthDate(partsToIso(y, m, d), today)));
    expect(years.every(anyValid)).toBe(true);
    expect(anyValid(years[0] + 1)).toBe(false); // 2014: nobody born then is 13 yet
    expect(anyValid(years[years.length - 1] - 1)).toBe(false); // 1904: everybody is 121 or more
  });

  it('is descending and has no duplicates', () => {
    const years = eligibleYears('2026-11-28');
    expect([...years].sort((a, b) => b - a)).toEqual(years);
    expect(new Set(years).size).toBe(years.length);
  });

  it('moves forward by itself on 1 January (no release needed)', () => {
    expect(eligibleYears('2026-12-31')[0]).toBe(2013);
    expect(eligibleYears('2027-01-01')[0]).toBe(2014);
  });
});

describe('ageOf — the age the product uses (FR-005, SC-004)', () => {
  const today = '2026-11-28';
  it('computes from the date of birth, on the day it is read', () => {
    expect(ageOf({ birthDate: '1990-03-15' }, today)).toBe(36);
    expect(ageOf({ birthDate: '1990-03-15' }, '2027-03-14')).toBe(36); // the day before the birthday
    expect(ageOf({ birthDate: '1990-03-15' }, '2027-03-15')).toBe(37); // the day itself
  });

  it('the DATE WINS over a stored age — an old age is never a second truth', () => {
    expect(ageOf({ birthDate: '1990-03-15', age: 50 }, today)).toBe(36);
  });

  it('a legacy account (age, no date) keeps its age', () => {
    expect(ageOf({ age: 33 }, today)).toBe(33);
    expect(ageOf({ birthDate: null, age: 33 }, today)).toBe(33);
  });

  it('is unknown when there is neither', () => {
    expect(ageOf({}, today)).toBeUndefined();
  });

  it('falls back to the stored age if the stored date is malformed, rather than reporting nonsense', () => {
    expect(ageOf({ birthDate: '2026-02-31', age: 33 }, today)).toBe(33);
  });
});

describe('localTodayIso — the person’s own calendar day', () => {
  it('uses the device’s local date parts, zero-padded', () => {
    expect(localTodayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localTodayIso(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });
});

describe('birthDateOrder — the order follows the language, in ONE place (analyze U2)', () => {
  it('Spanish: día, mes, año', () => expect(birthDateOrder('es')).toEqual(['day', 'month', 'year']));
  it('English: month, day, year', () => expect(birthDateOrder('en')).toEqual(['month', 'day', 'year']));
  it('anything else falls back to the primary language, Spanish', () => expect(birthDateOrder('fr')).toEqual(['day', 'month', 'year']));
});

describe('monthNames — from the platform, not the locale files', () => {
  it('Spanish: twelve lowercase names, January first', () => {
    const es = monthNames('es');
    expect(es).toHaveLength(12);
    expect(es[0]).toBe('enero');
    expect(es[8]).toBe('septiembre');
  });

  it('English: twelve sentence-case names', () => {
    const en = monthNames('en');
    expect(en[0]).toBe('January');
    expect(en[8]).toBe('September');
  });
});

describe('birthDateProblem — what is wrong with the choices so far', () => {
  const today = '2026-11-28';
  const p = (day: string, month: string, year: string) => ({ day, month, year });

  it('nothing chosen is NOT a problem here (absence is layer one’s question)', () => {
    expect(birthDateProblem(EMPTY_BIRTH_PARTS, today)).toBeNull();
  });

  it('one or two chosen is incomplete', () => {
    expect(birthDateProblem(p('', '3', ''), today)).toBe('incomplete');
    expect(birthDateProblem(p('15', '3', ''), today)).toBe('incomplete');
  });

  it('all three, a valid person: no problem', () => {
    expect(birthDateProblem(p('15', '3', '1990'), today)).toBeNull();
  });

  it('under 13 is its own problem, with a day of precision', () => {
    expect(birthDateProblem(p('28', '11', '2013'), today)).toBeNull(); // turns 13 today
    expect(birthDateProblem(p('29', '11', '2013'), today)).toBe('under'); // tomorrow
  });

  it('an impossible date, the future and over 120 are invalid', () => {
    expect(birthDateProblem(p('31', '2', '1990'), today)).toBe('invalid');
    expect(birthDateProblem(p('29', '2', '1900'), today)).toBe('invalid');
    expect(birthDateProblem(p('27', '11', '1905'), today)).toBe('invalid'); // 121
    expect(birthDateProblem(p('31', '12', '1905'), today)).toBeNull(); // still 120: the year MUST be offered
  });
});

describe('birthPartsToIso / isoToBirthParts', () => {
  const today = '2026-11-28';
  it('turns three valid choices into the ISO date, and refuses anything else', () => {
    expect(birthPartsToIso({ day: '5', month: '3', year: '1990' }, today)).toBe('1990-03-05');
    expect(birthPartsToIso({ day: '31', month: '2', year: '1990' }, today)).toBeUndefined();
    expect(birthPartsToIso({ day: '', month: '3', year: '1990' }, today)).toBeUndefined();
  });

  it('round-trips a stored date back into the three choices, and an absent one into three empties', () => {
    expect(isoToBirthParts('1990-03-05')).toEqual({ day: '5', month: '3', year: '1990' });
    expect(isoToBirthParts(undefined)).toEqual(EMPTY_BIRTH_PARTS);
    expect(isoToBirthParts('nope')).toEqual(EMPTY_BIRTH_PARTS);
  });
});

describe('dayCount — never offers a day the month does not have', () => {
  it('offers 31 until a month is chosen', () => expect(dayCount({ month: '', year: '' })).toBe(31));
  it('sizes by month', () => {
    expect(dayCount({ month: '4', year: '2023' })).toBe(30);
    expect(dayCount({ month: '1', year: '' })).toBe(31);
  });
  it('February is 29 before a year is chosen (leap-permissive), then by the year', () => {
    expect(dayCount({ month: '2', year: '' })).toBe(29);
    expect(dayCount({ month: '2', year: '2000' })).toBe(29);
    expect(dayCount({ month: '2', year: '2023' })).toBe(28);
    expect(dayCount({ month: '2', year: '1900' })).toBe(28);
  });
});
