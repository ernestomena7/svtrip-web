// Feature 026: fill the date-of-birth selects in a test. One helper, so no suite repeats the three
// `fireEvent.change` calls — and so a change to how the control is labelled is a one-place edit.
// Spanish labels (the default language of the test environment).
import { fireEvent, screen } from '@testing-library/react';

export function chooseBirthDate(day: string, month: string, year: string): void {
  // Year and month first: choosing them sizes the day list, and a day chosen against the wrong list is
  // exactly what the field clears.
  fireEvent.change(screen.getByRole('combobox', { name: 'Año' }), { target: { value: year } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Mes' }), { target: { value: month } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Día' }), { target: { value: day } });
}

export const BIRTH = { day: '15', month: '3', year: '1990', iso: '1990-03-15' } as const;
