// Feature 026, US3 — the eye on a password box (contracts/form-behaviour.md, "PasswordField").
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import i18n from '@svtrip/core/i18n';
import { PasswordField } from '../src/components/PasswordField';

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('es');
});

const box = (label = 'Contraseña') => screen.getByLabelText(label) as HTMLInputElement;
const eye = () => screen.getByRole('button', { name: /(Mostrar|Ocultar) contraseña/ });

describe('PasswordField', () => {
  it('is hidden by default, with a button that offers to show it', () => {
    render(<PasswordField label="Contraseña" />);
    expect(box().type).toBe('password');
    expect(eye().getAttribute('aria-label')).toBe('Mostrar contraseña');
    expect(eye().getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the text when activated, hides it again when activated again', () => {
    render(<PasswordField label="Contraseña" defaultValue="secreta123" />);
    fireEvent.click(eye());
    expect(box().type).toBe('text');
    expect(eye().getAttribute('aria-label')).toBe('Ocultar contraseña');
    expect(eye().getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(eye());
    expect(box().type).toBe('password');
  });

  it('names the ACTION in English too (FR-017), and re-reads when the language switches', async () => {
    await i18n.changeLanguage('en');
    render(<PasswordField label="Password" />);
    expect(screen.getByRole('button', { name: 'Show password' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByRole('button', { name: 'Hide password' })).toBeTruthy();
  });

  it('is a button that can never submit the form, and sits AFTER the input in the tab order', () => {
    render(<PasswordField label="Contraseña" />);
    expect(eye().getAttribute('type')).toBe('button');
    expect(box().compareDocumentPosition(eye()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('does not fold the button into the input’s accessible name (the label is the label)', () => {
    render(<PasswordField label="Contraseña" />);
    // getByLabelText('Contraseña') resolving to exactly the input proves the button is not inside the label
    expect(box().tagName).toBe('INPUT');
    expect(screen.getAllByLabelText(/Contraseña/).filter((el) => el.tagName === 'INPUT')).toHaveLength(1);
  });

  it('keeps focus in the input when the pointer activates the eye', () => {
    render(<PasswordField label="Contraseña" />);
    const prevented = !fireEvent.mouseDown(eye());
    expect(prevented).toBe(true); // preventDefault() on mousedown is what stops the focus move
  });

  it('two boxes reveal independently', () => {
    render(
      <>
        <PasswordField label="Contraseña" />
        <PasswordField label="Confirmar contraseña" />
      </>,
    );
    const [first] = screen.getAllByRole('button', { name: 'Mostrar contraseña' });
    fireEvent.click(first);
    expect(box('Contraseña').type).toBe('text');
    expect(box('Confirmar contraseña').type).toBe('password');
  });

  it('a remount is hidden again (reveal is never remembered)', () => {
    const { unmount } = render(<PasswordField label="Contraseña" />);
    fireEvent.click(eye());
    expect(box().type).toBe('text');
    unmount();
    render(<PasswordField label="Contraseña" />);
    expect(box().type).toBe('password');
  });

  it('a REFUSED submit that keeps the form mounted hides the password at the moment of the attempt (U1)', () => {
    function RefusingForm() {
      const [error, setError] = useState('');
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault(); // the form refuses and STAYS MOUNTED — it never unmounts
            setError('refused');
          }}
        >
          <PasswordField label="Contraseña" />
          <button type="submit">Enviar</button>
          {error && <p>{error}</p>}
        </form>
      );
    }
    render(<RefusingForm />);
    fireEvent.click(eye());
    expect(box().type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(screen.getByText('refused')).toBeTruthy(); // still mounted, still showing an error...
    expect(box().type).toBe('password'); // ...and the password is hidden again
    expect(eye().getAttribute('aria-pressed')).toBe('false');
  });

  it('leaves autofill and paste alone: the value is untouched by toggling', () => {
    render(<PasswordField label="Contraseña" />);
    fireEvent.change(box(), { target: { value: 'pegada-desde-gestor' } });
    fireEvent.click(eye());
    expect(box().value).toBe('pegada-desde-gestor');
  });

  it('draws the eye (hidden) and the crossed eye (shown): the icon is the action available', () => {
    render(<PasswordField label="Contraseña" />);
    const before = eye().innerHTML;
    fireEvent.click(eye());
    expect(eye().innerHTML).not.toBe(before);
  });

  it('passes the other input attributes through (autocomplete, aria-describedby, required)', () => {
    render(<PasswordField label="Contraseña" autoComplete="new-password" aria-describedby="rules" required />);
    expect(box().getAttribute('autocomplete')).toBe('new-password');
    expect(box().getAttribute('aria-describedby')).toBe('rules');
    expect(box().required).toBe(true);
  });
});
