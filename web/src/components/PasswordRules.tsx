// Feature 026, US2: the password rules, shown while the person types.
//
// The list comes from ONE definition (`PASSWORD_RULES` in core), so what is shown is what is checked
// (FR-014). Every row says its state in three ways — an icon SHAPE (check vs minus), a bolder weight, and
// visually hidden text ("cumple" / "no cumple") — so it never rests on color alone (FR-012), which also
// matters because the product's token mirror has no semantic palette: met reads as navy, unmet as muted.
//
// Deliberately NOT a live region: a rule flipping on every keystroke would be announced every keystroke.
// The password input points at the list with `aria-describedby` instead. The MATCH line is different — it
// changes rarely and the person needs to hear it — so that one is `role="status"`.
//
// Text is `text-sm` (14 px): the design system's floor for muted helper text (022 had to raise its links).
import { useTranslation } from 'react-i18next';
import { Icon } from '@svtrip/core/Icon';
import { passwordRuleStates } from '@svtrip/core/auth/authErrors';
import { cx } from './ui';

export function PasswordRules({ password, id }: { password: string; id: string }) {
  const { t } = useTranslation();
  return (
    <ul id={id} className="space-y-1" data-testid="password-rules">
      {passwordRuleStates(password).map((rule) => (
        <li
          key={rule.id}
          data-testid="password-rule"
          data-met={rule.met ? 'true' : 'false'}
          className={cx('flex items-center gap-2 text-sm', rule.met ? 'font-bold text-navy' : 'text-muted')}
        >
          <Icon name={rule.met ? 'check' : 'minus'} size={16} />
          <span>{t(rule.messageKey, rule.params)}</span>
          <span className="sr-only">, {t(rule.met ? 'auth.rules.met' : 'auth.rules.notMet')}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Whether the confirmation matches, before submit. Nothing until the person has typed in the
 * confirmation (the first keystroke is not an error). The wrapper is ALWAYS in the document so a
 * screen reader has a live region to announce into when the text appears.
 */
export function PasswordMatch({ password, confirm }: { password: string; confirm: string }) {
  const { t } = useTranslation();
  const matches = confirm === password;
  return (
    <div role="status" data-testid="password-match">
      {confirm !== '' && (
        <p className={cx('text-sm font-bold', matches ? 'text-navy' : 'text-primary')}>
          {t(matches ? 'auth.passwordMatch.matches' : 'auth.passwordMatch.differs')}
        </p>
      )}
    </div>
  );
}
