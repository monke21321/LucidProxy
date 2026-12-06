import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/Card';

export function PageHeader({
  eyebrow,
  title,
  lede,
  actions,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="font-mono text-xs font-semibold tracking-[0.14em] text-coral-ink uppercase">{eyebrow}</p>
        )}
        <h1 className="mt-1 font-display text-4xl leading-[1.02] font-extrabold text-balance sm:text-5xl">{title}</h1>
        {lede && <p className="mt-3 text-lg text-ink-soft">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}

export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('mx-auto w-full max-w-6xl px-4 pt-8 pb-10 sm:px-6 sm:pt-12', className)}>{children}</div>;
}

export function PageLoading({ label = 'Loading your game…' }: { label?: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-10 sm:px-6" role="status" aria-label={label}>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-4 h-10 w-3/4" />
      <Skeleton className="mt-8 h-64 w-full rounded-2xl" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
