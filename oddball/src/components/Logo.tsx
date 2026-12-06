import { clsx } from 'clsx';

/** Original mark: a tidy rack of ink dots, and one coral ball that broke away. */
export function LogoMark({ className, animated = false }: { className?: string; animated?: boolean }) {
  const dots: [number, number][] = [
    [8, 26],
    [16, 26],
    [24, 26],
    [12, 19],
    [20, 19],
    [16, 12],
  ];
  return (
    <svg viewBox="0 0 40 34" className={clsx('shrink-0', className)} aria-hidden>
      {dots.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.4" fill="currentColor" />
      ))}
      <circle
        cx="32.5"
        cy="9"
        r="5.2"
        fill="var(--coral)"
        stroke="currentColor"
        strokeWidth="1.6"
        className={animated ? 'origin-center animate-[bob_2.6s_ease-in-out_infinite]' : undefined}
      />
    </svg>
  );
}

export function Logo({ className, size = 'md' }: { className?: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 text-ink', className)}>
      <LogoMark className={size === 'lg' ? 'h-10' : size === 'sm' ? 'h-6' : 'h-7'} />
      <span
        className={clsx(
          'font-display leading-none font-extrabold tracking-tight',
          size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-xl' : 'text-2xl',
        )}
      >
        oddball
      </span>
    </span>
  );
}
