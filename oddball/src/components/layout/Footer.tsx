import Link from 'next/link';
import { LogoMark } from '@/components/Logo';

const links = [
  { href: '/how-to-play', label: 'How to play' },
  { href: '/archive', label: 'Archive' },
  { href: '/collection', label: 'Collection' },
  { href: '/settings', label: 'Settings' },
];

export function Footer() {
  return (
    <footer className="mt-20 border-t-2 border-line bg-paper-2/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <LogoMark className="h-7 text-ink" />
          <p className="text-sm text-muted">
            <span className="font-display font-bold text-ink">Oddball</span> — the trivia game where the obvious answer
            scores least.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-ink-soft hover:text-ink hover:underline">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
