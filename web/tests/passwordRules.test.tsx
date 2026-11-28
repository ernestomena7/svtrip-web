// Feature 026, US2 — the rules and the match line, state by state (contracts/form-behaviour.md).
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@svtrip/core/i18n';
import { PasswordMatch, PasswordRules } from '../src/components/PasswordRules';

afterEach(cleanup);

const rule = () => screen.getByTestId('password-rule');

describe('PasswordRules', () => {
  it('shows every rule with ZERO keystrokes, unmet (SC-005)', () => {
    render(<PasswordRules password="" id="r" />);
    expect(rule().getAttribute('data-met')).toBe('false');
    expect(rule().textContent).toContain('8 caracteres o más');
  });

  it('changes state on the same render as the keystroke: 5 unmet, 8 met, 7 unmet again', () => {
    const { rerender } = render(<PasswordRules password="abcde" id="r" />);
    expect(rule().getAttribute('data-met')).toBe('false');
    rerender(<PasswordRules password="abcdefgh" id="r" />);
    expect(rule().getAttribute('data-met')).toBe('true');
    rerender(<PasswordRules password="abcdefg" id="r" />);
    expect(rule().getAttribute('data-met')).toBe('false');
  });

  it('says its state in WORDS for assistive technology, not only by color (FR-012)', () => {
    const { rerender } = render(<PasswordRules password="" id="r" />);
    expect(rule().textContent).toContain('no cumple');
    rerender(<PasswordRules password="abcdefgh" id="r" />);
    expect(rule().textContent).toContain('cumple');
    expect(rule().textContent).not.toContain('no cumple');
    // and by SHAPE: an icon is drawn in both states
    expect(rule().querySelector('svg')).not.toBeNull();
  });

  it('is a real list the input can point at (aria-describedby target), and is NOT a live region', () => {
    render(<PasswordRules password="" id="rules-1" />);
    const list = screen.getByTestId('password-rules');
    expect(list.tagName).toBe('UL');
    expect(list.id).toBe('rules-1');
    expect(list.getAttribute('aria-live')).toBeNull();
    expect(list.getAttribute('role')).toBeNull();
  });

  it('never uses text below the 14 px floor', () => {
    render(<PasswordRules password="" id="r" />);
    expect(rule().className).toContain('text-sm');
    expect(rule().className).not.toContain('text-xs');
  });
});

describe('PasswordMatch', () => {
  it('has a status region from the start, empty, so a later message is announced', () => {
    render(<PasswordMatch password="abcdefgh" confirm="" />);
    const region = screen.getByTestId('password-match');
    expect(region.getAttribute('role')).toBe('status');
    expect(region.textContent).toBe('');
  });

  it('says nothing until the confirmation has a character (the first keystroke is not an error)', () => {
    render(<PasswordMatch password="" confirm="" />);
    expect(screen.queryByText(/coinciden/)).toBeNull();
  });

  it('says they differ without submitting, and that they match once equal', () => {
    const { rerender } = render(<PasswordMatch password="abcdefgh" confirm="abc" />);
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy();
    rerender(<PasswordMatch password="abcdefgh" confirm="abcdefgh" />);
    expect(screen.getByText('Las contraseñas coinciden.')).toBeTruthy();
  });

  it('goes back to "differ" when the password is edited afterwards', () => {
    const { rerender } = render(<PasswordMatch password="abcdefgh" confirm="abcdefgh" />);
    expect(screen.getByText('Las contraseñas coinciden.')).toBeTruthy();
    rerender(<PasswordMatch password="abcdefgh1" confirm="abcdefgh" />);
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy();
  });
});
