// Feature 026, US1 — BirthDateField, state by state (contracts/form-behaviour.md, "BirthDateField").
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import i18n from '@svtrip/core/i18n';
import { EMPTY_BIRTH_PARTS, type BirthParts } from '@svtrip/shared';
import { BirthDateField } from '../src/account/BirthDateField';

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('es');
});

const TODAY = '2026-11-28';

function Harness({ language = 'es', initial = EMPTY_BIRTH_PARTS, legacyAge, submitted = false }: { language?: string; initial?: BirthParts; legacyAge?: number; submitted?: boolean }) {
  const [value, setValue] = useState<BirthParts>(initial);
  return <BirthDateField value={value} onChange={setValue} language={language} legacyAge={legacyAge} submitted={submitted} today={TODAY} />;
}

const select = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement;
const pick = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
const options = (name: string) => within(select(name)).getAllByRole('option').map((o) => (o as HTMLOptionElement).value);

describe('the group', () => {
  it('is a fieldset with a legend, three labelled selects, each with a placeholder option', () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Fecha de nacimiento' })).toBeTruthy();
    for (const name of ['Día', 'Mes', 'Año']) expect(select(name).value).toBe('');
  });

  it('follows the language: Spanish día · mes · año, English month · day · year', async () => {
    const { unmount } = render(<Harness language="es" />);
    expect(screen.getAllByRole('combobox').map((c) => c.getAttribute('data-part'))).toEqual(['day', 'month', 'year']);
    unmount();
    await i18n.changeLanguage('en');
    render(<Harness language="en" />);
    expect(screen.getAllByRole('combobox').map((c) => c.getAttribute('data-part'))).toEqual(['month', 'day', 'year']);
  });

  it('re-orders on a language switch WITHOUT losing the chosen values', async () => {
    function Switch() {
      const [language, setLanguage] = useState('es');
      const [value, setValue] = useState<BirthParts>({ day: '15', month: '3', year: '1990' });
      return (
        <>
          <button onClick={() => setLanguage('en')}>en</button>
          <BirthDateField value={value} onChange={setValue} language={language} today={TODAY} />
        </>
      );
    }
    render(<Switch />);
    await i18n.changeLanguage('en');
    fireEvent.click(screen.getByText('en'));
    expect(screen.getAllByRole('combobox').map((c) => c.getAttribute('data-part'))).toEqual(['month', 'day', 'year']);
    expect(select('Month').value).toBe('3');
    expect(select('Day').value).toBe('15');
    expect(select('Year').value).toBe('1990');
  });
});

describe('the lists', () => {
  it('years run from 13 years ago down to 121 years ago (late-December 1905 is still 120)', () => {
    render(<Harness />);
    const years = options('Año').slice(1).map(Number);
    expect(years[0]).toBe(2013);
    expect(years[years.length - 1]).toBe(1905);
  });

  it('months are the twelve names in the display language', () => {
    render(<Harness />);
    const names = within(select('Mes')).getAllByRole('option').slice(1).map((o) => o.textContent);
    expect(names).toHaveLength(12);
    expect(names[0]).toBe('enero');
    expect(names[8]).toBe('septiembre');
  });

  it('English months are sentence case', async () => {
    await i18n.changeLanguage('en');
    render(<Harness language="en" />);
    expect(within(select('Month')).getAllByRole('option')[9].textContent).toBe('September');
  });

  it('offers 1-31 before a month is chosen, and sizes the days by month and year', () => {
    render(<Harness />);
    expect(options('Día').slice(1)).toHaveLength(31);
    pick('Mes', '4');
    expect(options('Día').slice(1)).toHaveLength(30);
    pick('Mes', '2');
    expect(options('Día').slice(1)).toHaveLength(29); // leap-permissive until a year is chosen
    pick('Año', '2011'); // the list ends at 2013: 2011 is the nearest common year it offers
    expect(options('Día').slice(1)).toHaveLength(28);
    pick('Año', '2000');
    expect(options('Día').slice(1)).toHaveLength(29);
  });
});

describe('an impossible day is CLEARED, never rolled over', () => {
  it('29 February chosen first, then a non-leap year: the day is cleared and the field flagged', () => {
    render(<Harness />);
    pick('Mes', '2');
    pick('Día', '29');
    pick('Año', '2000');
    expect(select('Día').value).toBe('29');
    pick('Año', '2011');
    expect(select('Día').value).toBe(''); // not 1 March
    expect(screen.getByTestId('birth-error').textContent).toBe('Elegí el día, el mes y el año.');
  });

  it('31 chosen, then April: cleared', () => {
    render(<Harness />);
    pick('Día', '31');
    pick('Mes', '4');
    expect(select('Día').value).toBe('');
  });
});

describe('what is said, and when', () => {
  it('says nothing on the first selection (one or two chosen is not an error yet)', () => {
    render(<Harness />);
    pick('Mes', '3');
    expect(screen.queryByTestId('birth-error')).toBeNull();
    pick('Día', '15');
    expect(screen.queryByTestId('birth-error')).toBeNull();
  });

  it('flags an incomplete date once focus LEAVES the group', () => {
    render(<Harness />);
    pick('Mes', '3');
    fireEvent.blur(screen.getByRole('group'), { relatedTarget: document.body });
    expect(screen.getByTestId('birth-error').textContent).toBe('Elegí el día, el mes y el año.');
  });

  it('does NOT flag when focus moves between the three selects', () => {
    render(<Harness />);
    pick('Mes', '3');
    fireEvent.blur(select('Mes'), { relatedTarget: select('Año') });
    expect(screen.queryByTestId('birth-error')).toBeNull();
  });

  it('says a person under 13 must be 13 or older, at once, when all three are chosen', () => {
    render(<Harness />);
    pick('Año', '2013');
    pick('Mes', '12');
    pick('Día', '1');
    expect(screen.getByTestId('birth-error').textContent).toBe('Tenés que tener 13 años o más.');
  });

  it('accepts the person who turns 13 today', () => {
    render(<Harness />);
    pick('Año', '2013');
    pick('Mes', '11');
    pick('Día', '28');
    expect(screen.queryByTestId('birth-error')).toBeNull();
  });

  it('flags over-120 as invalid', () => {
    render(<Harness />);
    pick('Año', '1905');
    pick('Mes', '3');
    pick('Día', '3');
    expect(screen.getByTestId('birth-error').textContent).toBe('Elegí una fecha de nacimiento válida.');
  });

  it('an EMPTY field is flagged only after the form was submitted', () => {
    const { rerender } = render(<Harness />);
    expect(screen.queryByTestId('birth-error')).toBeNull();
    rerender(<Harness submitted />);
    expect(screen.getByTestId('birth-error')).toBeTruthy();
  });

  it('marks the flagged selects invalid and ties them to the message', () => {
    render(<Harness />);
    pick('Año', '2013');
    pick('Mes', '12');
    pick('Día', '1');
    const err = screen.getByTestId('birth-error');
    expect(select('Año').getAttribute('aria-invalid')).toBe('true');
    expect(select('Año').getAttribute('aria-describedby')).toBe(err.id);
  });
});

describe('a legacy account (an age and no date)', () => {
  it('sees its age as the reason to add a date, and is never required to', () => {
    render(<Harness legacyAge={33} />);
    expect(screen.getByTestId('birth-legacy-age').textContent).toBe('Tu edad actual es 33. Agregá tu fecha de nacimiento.');
    expect(screen.queryByTestId('birth-error')).toBeNull();
  });

  it('stops showing the age line once a date is started', () => {
    render(<Harness legacyAge={33} />);
    pick('Año', '1990');
    expect(screen.queryByTestId('birth-legacy-age')).toBeNull();
  });

  it('shows no age line for an account that has none', () => {
    render(<Harness />);
    expect(screen.queryByTestId('birth-legacy-age')).toBeNull();
  });
});

describe('the date in the three selects is what was chosen', () => {
  it('holds the three choices as strings, ready for birthPartsToIso', () => {
    render(<Harness />);
    pick('Año', '1990');
    pick('Mes', '3');
    pick('Día', '15');
    expect([select('Día').value, select('Mes').value, select('Año').value]).toEqual(['15', '3', '1990']);
  });
});
