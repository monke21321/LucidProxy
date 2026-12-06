import { clsx } from 'clsx';
import type { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: 'card' | 'paper' | 'ink' | 'coral';
  shadow?: 'none' | 'sm' | 'md' | 'lg';
}

const tones = {
  card: 'bg-card text-ink',
  paper: 'bg-paper-2 text-ink',
  ink: 'bg-ink text-paper',
  coral: 'bg-coral text-[#17150f]',
};

const shadows = {
  none: '',
  sm: 'shadow-hard-sm',
  md: 'shadow-hard',
  lg: 'shadow-hard-lg',
};

export function Card({ tone = 'card', shadow = 'md', className, ...rest }: CardProps) {
  return (
    <div className={clsx('rounded-2xl border-2 border-line', tones[tone], shadows[shadow], className)} {...rest} />
  );
}

export function Eyebrow({ className, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={clsx('font-mono text-[11px] font-semibold tracking-[0.14em] text-muted uppercase', className)}
      {...rest}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-xl bg-ink/[0.07]', className)} aria-hidden />;
}
