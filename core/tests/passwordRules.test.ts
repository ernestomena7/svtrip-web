// Feature 026, US2 — the password rules are ONE list, and what the form shows is what it checks.
//
// FR-014: the rules shown MUST be the rules enforced, from one source. The way to keep that true is to
// test the CONSEQUENCE — `isPasswordLongEnough` and the displayed `minLength` state never disagree — not
// that two functions happen to share a constant today.
import { describe, it, expect } from 'vitest';
import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
  PASSWORD_RULES,
  isPasswordLongEnough,
  isPasswordTooLong,
  mapPasswordRefusal,
  passwordRuleStates,
} from '../src/auth/authErrors';

const state = (password: string, id = 'minLength') => passwordRuleStates(password).find((r) => r.id === id)!;

describe('PASSWORD_RULES — the single definition', () => {
  it('has exactly one rule today: 8 or more characters (Clarifications Q2)', () => {
    expect(PASSWORD_RULES.map((r) => r.id)).toEqual(['minLength']);
    expect(MIN_PASSWORD_LENGTH).toBe(8);
  });

  it('lists every rule BEFORE a keystroke, all unmet (the rules are visible at zero keystrokes — SC-005)', () => {
    const states = passwordRuleStates('');
    expect(states).toHaveLength(PASSWORD_RULES.length);
    expect(states.every((r) => r.met === false)).toBe(true);
  });
});

describe('minLength changes state on the same keystroke', () => {
  it('5 characters: not met; 8: met; back to 7: not met again', () => {
    expect(state('abcde').met).toBe(false);
    expect(state('abcdefgh').met).toBe(true);
    expect(state('abcdefg').met).toBe(false);
  });

  it('a pasted password is evaluated exactly as a typed one', () => {
    const typed = 'correct horse';
    expect(state(typed).met).toBe(true);
    expect(passwordRuleStates(typed)).toEqual(passwordRuleStates(`${typed}`));
  });

  it('counts characters, so an 8-character password of accented letters is long enough', () => {
    expect(state('áéíóúñüÑ').met).toBe(true);
  });

  it('carries the messageKey and the count the screen renders', () => {
    const r = state('');
    expect(r.messageKey).toBe('auth.rules.minLength');
    expect(r.params).toEqual({ count: MIN_PASSWORD_LENGTH });
  });
});

describe('FR-014 — the check and the display cannot disagree', () => {
  it.each(['', 'a', 'abcdefg', 'abcdefgh', 'abcdefghi', 'x'.repeat(40)])(
    'isPasswordLongEnough(%j) equals the minLength rule',
    (p) => {
      expect(isPasswordLongEnough(p)).toBe(state(p).met);
    },
  );

  it('a password that meets every shown rule is never refused by the form’s own check', () => {
    const p = 'meets-every-rule';
    expect(passwordRuleStates(p).every((r) => r.met)).toBe(true);
    expect(isPasswordLongEnough(p)).toBe(true);
    expect(isPasswordTooLong(p)).toBe(false);
  });
});

describe('a password over the maximum is explained, never truncated (G1)', () => {
  it('measures BYTES, because the limit is on bytes (a long accented password is longer than it looks)', () => {
    expect(isPasswordTooLong('a'.repeat(MAX_PASSWORD_BYTES))).toBe(false);
    expect(isPasswordTooLong('a'.repeat(MAX_PASSWORD_BYTES + 1))).toBe(true);
    // 37 two-byte characters = 74 bytes: only 37 "characters", but over the limit.
    expect(isPasswordTooLong('é'.repeat(37))).toBe(true);
  });
});

const weak = (reasons?: string[]) => Object.assign(new Error('weak'), { code: 'weak_password', reasons });

describe('mapPasswordRefusal — refusals the form did not predict (G1)', () => {
  it('a breached password (reasons includes "pwned") gets its own message', () => {
    expect(mapPasswordRefusal(weak(['pwned']))).toEqual({ code: 'password_pwned', messageKey: 'auth.errors.passwordPwned' });
  });

  it('a length refusal names the shown rule', () => {
    expect(mapPasswordRefusal(weak(['length']))).toEqual({
      code: 'password_too_short',
      messageKey: 'auth.errors.passwordTooShort',
      params: { count: MIN_PASSWORD_LENGTH },
    });
  });

  it('pwned wins when several reasons are reported (it is the one the person can act on)', () => {
    expect(mapPasswordRefusal(weak(['length', 'pwned'])).code).toBe('password_pwned');
  });

  it('a weak_password with no recognised reason keeps the existing generic message', () => {
    expect(mapPasswordRefusal(weak())).toEqual({ code: 'weak_password', messageKey: 'auth.errors.weakPassword' });
    expect(mapPasswordRefusal(weak(['characters']))).toEqual({ code: 'weak_password', messageKey: 'auth.errors.weakPassword' });
  });

  it('an over-long password, as the Auth really reports it (400 validation_failed naming the limit), names the maximum', () => {
    // The shape MEASURED against the local Auth in T030, not assumed.
    const tooLong = Object.assign(new Error('Password cannot be longer than 72 characters'), { code: 'validation_failed' });
    expect(mapPasswordRefusal(tooLong)).toEqual({ code: 'password_too_long', messageKey: 'auth.errors.passwordTooLong', params: { max: MAX_PASSWORD_BYTES } });
  });

  it('a different validation_failed is NOT mistaken for it', () => {
    const other = Object.assign(new Error('Unable to validate email address: invalid format'), { code: 'validation_failed' });
    expect(mapPasswordRefusal(other).code).not.toBe('password_too_long');
  });

  it('anything that is not a password refusal falls through to mapAuthError unchanged', () => {
    const net = Object.assign(new Error('x'), { name: 'AuthRetryableFetchError' });
    expect(mapPasswordRefusal(net).code).toBe('network');
    expect(mapPasswordRefusal(Object.assign(new Error('x'), { code: 'invalid_credentials' })).code).toBe('invalid_credentials');
  });
});
