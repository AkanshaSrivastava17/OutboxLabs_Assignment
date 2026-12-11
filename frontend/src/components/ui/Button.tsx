import type { ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';
import { Spinner } from './Spinner';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'soft' | 'secondary' | 'ghost';
  pill?: boolean;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  pill = false,
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex cursor-pointer items-center justify-center gap-2 px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50',
        pill ? 'rounded-full' : 'rounded-lg',
        variant === 'primary' && 'bg-brand text-white hover:bg-brand-dark',
        variant === 'outline' &&
          'border border-brand bg-white text-brand hover:bg-brand-soft',
        variant === 'soft' &&
          'bg-brand-soft text-ink hover:bg-brand-soft-hover',
        variant === 'secondary' &&
          'border border-border-subtle bg-white text-ink hover:bg-surface-subtle',
        variant === 'ghost' && 'text-muted hover:bg-surface hover:text-ink',
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}
