// Firebase auth error -> one closed set of app-level codes (T005).
//
// This module exists for a security reason, not tidiness. FR-008 requires a
// wrong password and an unregistered email to be INDISTINGUISHABLE: if a screen
// branched on the raw Firebase code, an attacker could enumerate which addresses
// have accounts. Screens render `messageKey` and MUST NOT inspect raw codes.
//
// The platform does most of the work — `emailPrivacyConfig.enableImprovedEmailPrivacy`
// is enabled on this project, so Firebase already collapses both failures into
// `auth/invalid-credential` (verified, see validation-results.md T001-T003).
// This mapping makes that guarantee explicit and testable rather than implicit.

export type AuthErrorCode =
  | 'invalid_credentials'
  | 'registration_failed'
  | 'weak_password'
  | 'password_pwned'
  | 'password_too_short'
  | 'password_too_long'
  | 'invalid_email'
  | 'reset_link_expired'
  | 'reset_link_invalid'
  | 'wrong_current_password'
  | 'requires_recent_login'
  | 'rate_limited'
  | 'network'
  | 'unknown';

export interface MappedAuthError {
  code: AuthErrorCode;
  /** i18n key the screen renders. Ships in both locales in the same change. */
  messageKey: string;
  /** i18n interpolation values for the message (feature 026), when it names a number. */
  params?: Record<string, number>;
}

/** Minimum password length. Also enforced by the project policy, so the rule
 *  cannot be bypassed by calling the REST API directly (FR-004). */
export const MIN_PASSWORD_LENGTH = 8;

const MAP: Record<string, MappedAuthError> = {
  // FR-008 — every credential failure collapses here. Never split these.
  'auth/invalid-credential': { code: 'invalid_credentials', messageKey: 'auth.errors.invalidCredentials' },
  'auth/wrong-password': { code: 'invalid_credentials', messageKey: 'auth.errors.invalidCredentials' },
  'auth/user-not-found': { code: 'invalid_credentials', messageKey: 'auth.errors.invalidCredentials' },
  'auth/invalid-login-credentials': { code: 'invalid_credentials', messageKey: 'auth.errors.invalidCredentials' },

  // FR-003 — Firebase still reveals existence here; the neutral copy is the
  // mitigation. See research R3 for why this is a copy problem, not a technical one.
  'auth/email-already-in-use': { code: 'registration_failed', messageKey: 'auth.errors.registrationFailed' },

  'auth/weak-password': { code: 'weak_password', messageKey: 'auth.errors.weakPassword' },
  'auth/password-does-not-meet-requirements': { code: 'weak_password', messageKey: 'auth.errors.weakPassword' },
  'auth/invalid-email': { code: 'invalid_email', messageKey: 'auth.errors.invalidEmail' },

  // FR-017 — expired and already-used/superseded links.
  'auth/expired-action-code': { code: 'reset_link_expired', messageKey: 'auth.errors.resetLinkExpired' },
  'auth/invalid-action-code': { code: 'reset_link_invalid', messageKey: 'auth.errors.resetLinkInvalid' },

  'auth/too-many-requests': { code: 'rate_limited', messageKey: 'auth.errors.rateLimited' },
  'auth/network-request-failed': { code: 'network', messageKey: 'auth.errors.network' },

  // Supabase Auth's codes (feature 023), folded into the SAME outcomes. The enumeration rule holds:
  // "email exists" maps to the generic registration failure exactly as `auth/email-already-in-use`
  // did, and every wrong-credential shape collapses into one message.
  invalid_credentials: { code: 'invalid_credentials', messageKey: 'auth.errors.invalidCredentials' },
  user_not_found: { code: 'invalid_credentials', messageKey: 'auth.errors.invalidCredentials' },
  user_already_exists: { code: 'registration_failed', messageKey: 'auth.errors.registrationFailed' },
  email_exists: { code: 'registration_failed', messageKey: 'auth.errors.registrationFailed' },
  weak_password: { code: 'weak_password', messageKey: 'auth.errors.weakPassword' },
  email_address_invalid: { code: 'invalid_email', messageKey: 'auth.errors.invalidEmail' },
  otp_expired: { code: 'reset_link_expired', messageKey: 'auth.errors.resetLinkExpired' },
  bad_code_verifier: { code: 'reset_link_invalid', messageKey: 'auth.errors.resetLinkInvalid' },
  flow_state_expired: { code: 'reset_link_expired', messageKey: 'auth.errors.resetLinkExpired' },
  over_request_rate_limit: { code: 'rate_limited', messageKey: 'auth.errors.rateLimited' },
  over_email_send_rate_limit: { code: 'rate_limited', messageKey: 'auth.errors.rateLimited' },
};

/** supabase-js reports a network failure as an AuthRetryableFetchError with no code. */
function supabaseNetworkError(err: unknown): boolean {
  return (err as { name?: unknown })?.name === 'AuthRetryableFetchError';
}

const UNKNOWN: MappedAuthError = { code: 'unknown', messageKey: 'common.somethingWrong' };

/**
 * Normalize any thrown auth error. Unrecognized codes fall back to a generic
 * message so raw provider text can never reach the UI.
 */
export function mapAuthError(err: unknown): MappedAuthError {
  if (supabaseNetworkError(err)) return { code: 'network', messageKey: 'auth.errors.network' };
  const raw = (err as { code?: unknown })?.code;
  if (typeof raw !== 'string') return UNKNOWN;
  return MAP[raw] ?? UNKNOWN;
}

/**
 * Normalize an error from changing the password of a SIGNED-IN account
 * (feature 011).
 *
 * A separate mapper, and the separation is the whole point. `MAP` above collapses
 * `auth/wrong-password` into the generic credential failure and says "never
 * split these" — correct at SIGN-IN, where distinguishing "wrong password" from
 * "no such user" tells an attacker which emails have accounts.
 *
 * Changing your own password is not that situation. The traveler is already
 * signed in and has already proved they own the account, so naming the actual
 * problem leaks nothing and saves them guessing which of three fields is wrong.
 * Re-pointing `auth/wrong-password` globally would have been the tempting fix
 * and would have quietly reopened the sign-in oracle.
 */
export function mapPasswordChangeError(err: unknown): MappedAuthError {
  const raw = (err as { code?: unknown })?.code;
  if (typeof raw !== 'string') return UNKNOWN;
  switch (raw) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'invalid_credentials': // Supabase (feature 023): the current-password check is a sign-in
      return { code: 'wrong_current_password', messageKey: 'auth.errors.wrongCurrentPassword' };
    case 'reauthentication_needed':
    case 'auth/requires-recent-login':
      // The reauthentication above should prevent this, but a session can still
      // age out between the two calls. Telling them to sign in again is the only
      // honest instruction.
      return { code: 'requires_recent_login', messageKey: 'auth.errors.requiresRecentLogin' };
    default:
      return mapAuthError(err);
  }
}

// ── Feature 026: the password rules are ONE list ─────────────────────────────────────────────────
//
// Every screen that creates or changes a password renders its rules from this array, and
// `isPasswordLongEnough` is built on it, so what the form SHOWS and what it CHECKS cannot disagree
// (FR-014). Adding a rule later is a one-place change. Today there is exactly one — 8 or more
// characters — by the product owner's choice (spec Clarifications, Q2): no composition rules.

export interface PasswordRule {
  id: string;
  test: (password: string) => boolean;
  /** i18n key, in both locales. */
  messageKey: string;
  params: Record<string, number>;
}

export interface PasswordRuleState {
  id: string;
  met: boolean;
  messageKey: string;
  params: Record<string, number>;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'minLength',
    test: (password) => password.length >= MIN_PASSWORD_LENGTH,
    messageKey: 'auth.rules.minLength',
    params: { count: MIN_PASSWORD_LENGTH },
  },
];

/** Every rule with whether `password` meets it. Pure; the empty string is a valid input (all unmet). */
export function passwordRuleStates(password: string): PasswordRuleState[] {
  return PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    met: rule.test(password),
    messageKey: rule.messageKey,
    params: rule.params,
  }));
}

/** Client-side password check so the traveler gets an immediate, localized message. Built on the rule
 *  list, so it is the rule the form shows (FR-014). */
export function isPasswordLongEnough(password: string): boolean {
  return PASSWORD_RULES.find((r) => r.id === 'minLength')!.test(password);
}

/**
 * The longest password the account system accepts, in BYTES (bcrypt's limit — a long accented password is
 * longer than it looks). MEASURED against the local Auth (feature 026, T030): 72 ASCII characters and 36
 * two-byte characters (72 bytes) are accepted; 73 and 37 (74 bytes) are refused with 400
 * `validation_failed` "Password cannot be longer than 72 characters" — whose text says "characters" but
 * counts bytes. It is not a "shown rule" (nobody is told to stay under it up front); it is the reason a
 * refusal NAMES instead of saying "weak".
 */
export const MAX_PASSWORD_BYTES = 72;

export function isPasswordTooLong(password: string): boolean {
  return new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES;
}

/**
 * A refusal of a NEW password, with the reason the form did not predict (feature 026, G1).
 *
 * `supabase-js` raises an AuthWeakPasswordError whose `reasons` is a list (`length`, `characters`,
 * `pwned`). Before this, every one of them collapsed into the generic "weak password". A breached
 * password is the one the person can act on, so it wins when several are reported. Anything that is not a
 * password refusal falls through to `mapAuthError`, unchanged — including the anti-enumeration collapse.
 * The password itself never passes through here: nothing in this function can alter what was typed.
 */
export function mapPasswordRefusal(err: unknown): MappedAuthError {
  const raw = (err as { code?: unknown })?.code;
  // The measured shape of an over-long password (T030): 400 `validation_failed` whose text names the limit.
  // Only reachable if a client bypassed `isPasswordTooLong`, but then the person still gets the real reason.
  if (raw === 'validation_failed' && /longer than \d+/i.test(String((err as { message?: unknown })?.message ?? ''))) {
    return { code: 'password_too_long', messageKey: 'auth.errors.passwordTooLong', params: { max: MAX_PASSWORD_BYTES } };
  }
  if (raw === 'weak_password' || raw === 'auth/weak-password' || raw === 'auth/password-does-not-meet-requirements') {
    const reasons = (err as { reasons?: unknown })?.reasons;
    if (Array.isArray(reasons)) {
      if (reasons.includes('pwned')) return { code: 'password_pwned', messageKey: 'auth.errors.passwordPwned' };
      if (reasons.includes('length')) {
        return { code: 'password_too_short', messageKey: 'auth.errors.passwordTooShort', params: { count: MIN_PASSWORD_LENGTH } };
      }
    }
  }
  return mapAuthError(err);
}
