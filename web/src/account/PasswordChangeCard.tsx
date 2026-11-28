// Changing the password of a signed-in account (feature 011, FR-015/FR-016).
//
// Only rendered when the account actually has a password — a Google account has
// none of the product's own, so "current password" would have nothing to mean.
// The caller decides that with `hasPasswordProvider`; this component assumes it
// has already been asked.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { changePassword } from '@svtrip/core/auth/authService';
import {
  MAX_PASSWORD_BYTES,
  isPasswordLongEnough,
  isPasswordTooLong,
  mapPasswordChangeError,
  mapPasswordRefusal,
} from '@svtrip/core/auth/authErrors';
import { PasswordField } from '../components/PasswordField';
import { PasswordMatch, PasswordRules } from '../components/PasswordRules';
import { Button, Card } from '../components/ui';

export function PasswordChangeCard() {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const canSubmit = current && isPasswordLongEnough(next) && confirm && next === confirm && !busy;

  async function submit() {
    setError(null);
    setDone(false);
    // Checked here rather than server-side because there is nothing to ask the
    // server: two strings either match or they do not (FR-016).
    if (next !== confirm) {
      setError(t('account.errors.passwordMismatch'));
      return;
    }
    if (isPasswordTooLong(next)) {
      // Named, never truncated or sent (026 FR-014).
      setError(t('auth.errors.passwordTooLong', { max: MAX_PASSWORD_BYTES }));
      return;
    }
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(true);
    } catch (err) {
      // Through the mapper, never the raw Firebase code — the rule
      // `authErrors.ts` exists to enforce. This mapper is the password-change
      // one, which may safely say "that current password is wrong" because the
      // traveler is already signed in; the sign-in mapper deliberately may not.
      // A refusal of the NEW password names its reason (026); everything else keeps the change mapper.
      const changed = mapPasswordChangeError(err);
      const mapped = changed.code === 'weak_password' ? mapPasswordRefusal(err) : changed;
      setError(t(mapped.messageKey, mapped.params));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      {/* A real <form>: the eye hides a revealed password on every submit ATTEMPT (026 R8), and a form is
          what that event comes from. It also gives the card Enter-to-submit. */}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) void submit();
        }}
      >
      <p className="text-sm font-bold text-muted">{t('account.changePassword')}</p>

      <div className="grid gap-3 md:grid-cols-3">
        <PasswordField
          label={t('account.currentPassword')}
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
        />
        <PasswordField
          label={t('account.newPassword')}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          autoComplete="new-password"
          aria-describedby="change-password-rules"
        />
        <PasswordField
          label={t('account.confirmPassword')}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
        />
      </div>

      <PasswordRules password={next} id="change-password-rules" />
      <PasswordMatch password={next} confirm={confirm} />

      {error && <p className="text-sm font-bold text-primary">{error}</p>}
      {done && <p className="text-sm font-bold text-text">{t('account.passwordChanged')}</p>}

      <Button type="submit" variant="secondary" disabled={!canSubmit}>
        {t('account.savePassword')}
      </Button>
      </form>
    </Card>
  );
}
