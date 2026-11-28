// Feature 026, US3: a password box with an eye that shows and hides what is typed.
//
// Built from `TextInput` (the design system's field anatomy: 14 px radius, 1.5 px border, focus border) with
// a TRAILING icon button inside it — the DS puts its leading icon in the pill; a trailing action is the same
// anatomy mirrored. The button is a sibling of the input, never inside the `<label>`: inside it, the
// button's name would be folded into the input's accessible name ("Contraseña Mostrar contraseña").
//
// Reveal is component state and nothing else (R8): never persisted, reset by unmount, and reset on every
// SUBMIT ATTEMPT of the enclosing form — accepted or refused. A refused submit keeps the form mounted, so
// "unmount resets it" is not enough; a revealed password must never stay on screen behind an error.
// The field listens for its own form's `submit` event, so no screen has to remember to.
//
// The input stays a plain `<input>` whose `type` toggles `password` <-> `text`: autofill and paste are
// untouched (FR-018), and the button is `type="button"` so it can never submit the form.
import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@svtrip/core/Icon';
import { TextInput, cx } from './ui';

export function PasswordField({
  label,
  className,
  ...input
}: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const form = wrap.current?.querySelector('input')?.form;
    if (!form) return;
    const hide = () => setShown(false);
    form.addEventListener('submit', hide);
    return () => form.removeEventListener('submit', hide);
  }, []);

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-bold text-muted">
        {label}
      </label>
      <div ref={wrap} className="relative">
        <TextInput {...input} id={id} type={shown ? 'text' : 'password'} className={cx('pr-12', className)} />
        <button
          type="button"
          aria-pressed={shown}
          aria-label={t(shown ? 'auth.hidePassword' : 'auth.showPassword')}
          // Pointer activation must not pull focus out of the input (the person is mid-typing); a keyboard
          // user reaches the button by Tab, so focus is already on it and is left alone.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShown((s) => !s)}
          className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:text-text focus-visible:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary active:scale-90"
        >
          <Icon name={shown ? 'eye-off' : 'eye'} size={20} />
        </button>
      </div>
    </div>
  );
}
