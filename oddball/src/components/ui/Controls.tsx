'use client';

import { motion } from 'framer-motion';
import { clsx } from 'clsx';
import { useId, type ReactNode } from 'react';

interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

interface SegmentedProps<T extends string | number> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}

/** Radio-group style segmented control with a sliding highlight. */
export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className,
  size = 'md',
}: SegmentedProps<T>) {
  const group = useId();
  const enabled = options.filter((o) => !o.disabled);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={clsx('inline-flex rounded-xl border-2 border-line bg-paper-2 p-1', className)}
      onKeyDown={(e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        const idx = enabled.findIndex((o) => o.value === value);
        const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
        const next = enabled[(idx + dir + enabled.length) % enabled.length];
        if (next) {
          onChange(next.value);
          const btn = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(
            `[data-value="${String(next.value)}"]`,
          );
          btn?.focus();
        }
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            data-value={String(o.value)}
            tabIndex={active ? 0 : -1}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={clsx(
              'relative flex-1 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:opacity-40',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
              active ? 'text-paper' : 'text-ink-soft hover:text-ink',
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${group}`}
                className="absolute inset-0 rounded-lg bg-ink"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                aria-hidden
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export function Switch({ checked, onChange, label, description, disabled, id }: SwitchProps) {
  const auto = useId();
  const switchId = id ?? auto;
  const descId = `${switchId}-desc`;
  return (
    <div className={clsx('flex items-center justify-between gap-6', disabled && 'opacity-50')}>
      <div className="min-w-0">
        <label htmlFor={switchId} className="block font-semibold">
          {label}
        </label>
        {description && (
          <p id={descId} className="mt-0.5 text-sm text-muted">
            {description}
          </p>
        )}
      </div>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={clsx(
          'relative h-8 w-14 shrink-0 rounded-full border-2 border-line transition-colors',
          checked ? 'bg-coral' : 'bg-paper-2',
        )}
      >
        <motion.span
          className="absolute top-[3px] left-[3px] size-[22px] rounded-full border-2 border-line bg-card"
          animate={{ x: checked ? 24 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 32 }}
          aria-hidden
        />
      </button>
    </div>
  );
}
