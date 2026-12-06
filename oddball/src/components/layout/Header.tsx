'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { clsx } from 'clsx';
import {
  BarChart3,
  CalendarDays,
  CircleHelp,
  LayoutGrid,
  Menu,
  Monitor,
  Moon,
  Settings,
  Shuffle,
  Sun,
  Users,
  X,
  Archive,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo } from '@/components/Logo';
import { useStore, type ThemePref } from '@/lib/store';
import { useHydrated } from '@/lib/hooks';

export const NAV = [
  { href: '/daily', label: 'Daily', icon: CalendarDays },
  { href: '/play', label: 'Free play', icon: Shuffle },
  { href: '/party', label: 'Party', icon: Users },
  { href: '/archive', label: 'Archive', icon: Archive },
  { href: '/collection', label: 'Collection', icon: LayoutGrid },
  { href: '/stats', label: 'Stats', icon: BarChart3 },
] as const;

const THEME_CYCLE: ThemePref[] = ['system', 'light', 'dark'];
const THEME_ICON = { system: Monitor, light: Sun, dark: Moon };
const THEME_LABEL = { system: 'Theme: match system', light: 'Theme: light', dark: 'Theme: dark' };

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function ThemeButton({ className }: { className?: string }) {
  const theme = useStore((s) => s.settings.theme);
  const update = useStore((s) => s.updateSettings);
  const hydrated = useHydrated();
  const Icon = THEME_ICON[hydrated ? theme : 'system'];
  const next = THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length]!;
  return (
    <button
      type="button"
      onClick={() => update({ theme: next })}
      className={clsx('rounded-xl p-2.5 text-ink hover:bg-ink/[0.07]', className)}
      aria-label={`${THEME_LABEL[theme]}. Switch to ${next}.`}
      title={THEME_LABEL[theme]}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          className="block"
          initial={{ rotate: -90, opacity: 0 }}
          animate={{ rotate: 0, opacity: 1 }}
          exit={{ rotate: 90, opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <Icon className="size-5" />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <header
        className={clsx(
          'sticky top-0 z-50 border-b-2 transition-colors duration-200',
          scrolled || open ? 'border-line bg-paper/95 backdrop-blur' : 'border-transparent bg-paper/0',
        )}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="rounded-lg" aria-label="Oddball home" onClick={() => setOpen(false)}>
            <Logo />
          </Link>

          <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'relative rounded-lg px-3 py-2 text-[15px] font-semibold transition-colors',
                    active ? 'text-ink' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-pill"
                      className="absolute inset-x-2 -bottom-[3px] h-[3px] rounded-full bg-coral"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    />
                  )}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/how-to-play"
              className={clsx(
                'rounded-xl p-2.5 hover:bg-ink/[0.07]',
                isActive(pathname, '/how-to-play') && 'bg-ink/[0.07]',
              )}
              aria-label="How to play"
              title="How to play"
            >
              <CircleHelp className="size-5" />
            </Link>
            <Link
              href="/settings"
              className={clsx(
                'rounded-xl p-2.5 hover:bg-ink/[0.07]',
                isActive(pathname, '/settings') && 'bg-ink/[0.07]',
              )}
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="size-5" />
            </Link>
            <ThemeButton className="hidden sm:block" />
            <button
              type="button"
              className="ml-1 rounded-xl border-2 border-line bg-card p-2 shadow-hard-sm lg:hidden"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Rendered outside <header>: its backdrop-filter would otherwise become the
          containing block for this fixed panel and collapse it to the header's height. */}
      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t-2 border-line bg-paper lg:hidden"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <nav aria-label="Mobile" className="mx-auto flex max-w-6xl flex-col gap-2 p-4">
              {NAV.map((item, i) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.href}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.03 * i }}
                  >
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={clsx(
                        'flex items-center gap-3 rounded-xl border-2 border-line px-4 py-3.5 font-display text-lg font-bold',
                        active ? 'bg-ink text-paper' : 'bg-card shadow-hard-sm',
                      )}
                    >
                      <Icon className="size-5" />
                      {item.label}
                    </Link>
                  </motion.div>
                );
              })}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Link
                  href="/how-to-play"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-3 font-semibold hover:bg-ink/5"
                >
                  <CircleHelp className="size-5" /> How to play
                </Link>
                <Link
                  href="/settings"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-3 font-semibold hover:bg-ink/5"
                >
                  <Settings className="size-5" /> Settings
                </Link>
              </div>
              <div className="flex items-center justify-between rounded-xl px-3 py-2">
                <span className="font-semibold">Theme</span>
                <ThemeButton />
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
