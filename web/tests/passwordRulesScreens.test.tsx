// Feature 026, US2 — the rules on every screen that CREATES or CHANGES a password, and not on sign-in.
//
// Presence is tested on all four (registration, the merchant's Step 1, reset, change). The submit-level
// consequences are tested on the two screens with no profile fields (reset and change), so this file does
// not depend on how the profile form asks for an age or a date of birth.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { cleanup, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@svtrip/core/i18n';

const render = (ui: React.ReactElement, route = '/') => rtlRender(<MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>);

const completePasswordReset = vi.fn((_code: string, _password: string) => Promise.resolve());
const changePassword = vi.fn((_current: string, _next: string) => Promise.resolve());
const registerWithEmail = vi.fn((_e: string, _p: string) => Promise.resolve());

vi.mock('@svtrip/core/auth/authService', () => ({
  completePasswordReset: (c: string, p: string) => completePasswordReset(c, p),
  verifyResetCode: () => Promise.resolve('someone@example.com'),
  changePassword: (c: string, n: string) => changePassword(c, n),
  registerWithEmail: (e: string, p: string) => registerWithEmail(e, p),
  signInWithEmail: vi.fn(() => Promise.resolve()),
  signInWithGoogle: vi.fn(() => Promise.resolve()),
}));
vi.mock('@svtrip/core/auth/userProfile', () => ({
  saveProfileFields: vi.fn(() => Promise.resolve()),
  recordTermsAcceptance: vi.fn(() => Promise.resolve()),
  updatePreferences: vi.fn(() => Promise.resolve()),
}));
vi.mock('@svtrip/core/supabase', () => ({ auth: { currentUser: { uid: 'u1' } }, supabase: {} }));

const { RegisterScreen } = await import('../src/auth/RegisterScreen');
const { Step1Account } = await import('../src/signup/Step1Account');
const { ResetPasswordScreen } = await import('../src/auth/ResetPasswordScreen');
const { PasswordChangeCard } = await import('../src/account/PasswordChangeCard');
const { SignInScreen } = await import('../src/auth/SignInScreen');

afterEach(cleanup);
beforeEach(() => {
  completePasswordReset.mockClear();
  changePassword.mockClear();
  registerWithEmail.mockClear();
});

const ctx = { origin: 'direct', lang: 'es' as const };
const screens: Array<[string, () => void]> = [
  ['registration', () => void render(<RegisterScreen />)],
  ['the merchant Step 1', () => void render(<Step1Account mode="new" ctx={ctx} onDone={() => {}} />)],
  ['reset', () => void render(<ResetPasswordScreen />, '/reset-password?oobCode=abc')],
  ['change', () => void render(<PasswordChangeCard />)],
];

const input = (label: string) => screen.getByText(label).parentElement!.querySelector('input') as HTMLInputElement;
const type = (el: HTMLInputElement, value: string) => fireEvent.change(el, { target: { value } });

describe.each(screens)('%s', (_name, mount) => {
  it('shows the rule with ZERO keystrokes (SC-005)', async () => {
    mount();
    // reset renders after its code check resolves
    expect((await screen.findAllByTestId('password-rule'))[0].getAttribute('data-met')).toBe('false');
    expect(screen.getAllByTestId('password-rule')[0].textContent).toContain('8 caracteres o más');
  });

  it('flips on the same keystroke: 5 characters unmet, 8 met, 7 unmet again', async () => {
    mount();
    await screen.findAllByTestId('password-rule');
    const field = document.querySelector('[autocomplete="new-password"]') as HTMLInputElement;
    const met = () => screen.getAllByTestId('password-rule')[0].getAttribute('data-met');
    type(field, 'abcde');
    expect(met()).toBe('false');
    type(field, 'abcdefgh');
    expect(met()).toBe('true');
    type(field, 'abcdefg');
    expect(met()).toBe('false');
  });

  it('points the password input at the rules list (aria-describedby)', async () => {
    mount();
    const list = (await screen.findAllByTestId('password-rules'))[0];
    const field = document.querySelector('[autocomplete="new-password"]') as HTMLInputElement;
    expect(field.getAttribute('aria-describedby')).toBe(list.id);
  });
});

describe('sign-in shows NO rules (FR-015)', () => {
  it('has a password box and no rules list', () => {
    render(<SignInScreen />);
    expect(document.querySelector('input[type="password"]')).not.toBeNull();
    expect(screen.queryByTestId('password-rules')).toBeNull();
  });
});

describe('the match line, before submit', () => {
  it('registration: a differing confirmation is flagged and the button waits', () => {
    render(<RegisterScreen />);
    type(input('Contraseña'), 'abcdefgh');
    type(input('Confirmar contraseña'), 'abcdefg');
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect((screen.getByRole('button', { name: /^Crear cuenta$/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('change: a matching confirmation is announced', () => {
    render(<PasswordChangeCard />);
    type(input('Contraseña actual'), 'oldpassword');
    type(input('Contraseña nueva'), 'abcdefgh');
    type(input('Confirmar contraseña'), 'abcdefgh');
    expect(screen.getByText('Las contraseñas coinciden.')).toBeTruthy();
  });
});

describe('SC-007 — what the form shows is what it checks (a refusal at submit cannot come from the form)', () => {
  it('reset: a password that meets every shown rule is sent, whole', async () => {
    render(<ResetPasswordScreen />, '/reset-password?oobCode=abc');
    await screen.findAllByTestId('password-rule');
    const p = 'meets-every-rule-1';
    type(document.querySelector('[autocomplete="new-password"]') as HTMLInputElement, p);
    expect(screen.getAllByTestId('password-rule').every((r) => r.getAttribute('data-met') === 'true')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/ }));
    await waitFor(() => expect(completePasswordReset).toHaveBeenCalledWith('abc', p));
  });

  it('reset: the button is disabled while a shown rule is unmet', async () => {
    render(<ResetPasswordScreen />, '/reset-password?oobCode=abc');
    await screen.findAllByTestId('password-rule');
    type(document.querySelector('[autocomplete="new-password"]') as HTMLInputElement, 'short');
    expect((screen.getByRole('button', { name: /Guardar contraseña/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('refusals the form did not predict are NAMED (G1), and the password is never altered', () => {
  it('a password over the maximum is explained with the limit and is NOT sent', async () => {
    render(<ResetPasswordScreen />, '/reset-password?oobCode=abc');
    await screen.findAllByTestId('password-rule');
    type(document.querySelector('[autocomplete="new-password"]') as HTMLInputElement, 'a'.repeat(73));
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/ }));
    expect(await screen.findByText(/demasiado larga \(máximo 72 caracteres\)/)).toBeTruthy();
    expect(completePasswordReset).not.toHaveBeenCalled();
  });

  it('a breached password gets its own message, not the generic "weak"', async () => {
    completePasswordReset.mockRejectedValueOnce(Object.assign(new Error('weak'), { code: 'weak_password', reasons: ['pwned'] }));
    render(<ResetPasswordScreen />, '/reset-password?oobCode=abc');
    await screen.findAllByTestId('password-rule');
    type(document.querySelector('[autocomplete="new-password"]') as HTMLInputElement, 'password123');
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/ }));
    expect(await screen.findByText(/apareció en filtraciones conocidas/)).toBeTruthy();
  });

  it('change: the same refusal reaches the new-password field with its reason', async () => {
    changePassword.mockRejectedValueOnce(Object.assign(new Error('weak'), { code: 'weak_password', reasons: ['pwned'] }));
    render(<PasswordChangeCard />);
    type(input('Contraseña actual'), 'oldpassword');
    type(input('Contraseña nueva'), 'password123');
    type(input('Confirmar contraseña'), 'password123');
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/ }));
    expect(await screen.findByText(/apareció en filtraciones conocidas/)).toBeTruthy();
    // the password reached the account system exactly as typed
    expect(changePassword).toHaveBeenCalledWith('oldpassword', 'password123');
  });
});
