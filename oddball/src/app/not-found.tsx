import type { Metadata } from 'next';
import { Home, Play } from 'lucide-react';
import { LogoMark } from '@/components/Logo';
import { LinkButton } from '@/components/ui/Button';

export const metadata: Metadata = {
  title: 'Not found',
};

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 pt-16 pb-10 text-center sm:pt-24">
      <LogoMark animated className="h-20 text-ink" />
      <p className="mt-6 font-mono text-sm font-semibold tracking-[0.14em] text-coral-ink uppercase">404</p>
      <h1 className="mt-2 font-display text-5xl leading-none font-extrabold">That’s a bit too obscure</h1>
      <p className="mt-4 text-lg text-ink-soft">This page isn’t on the board. Check the address, or head back.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <LinkButton href="/" icon={<Home className="size-4" />}>
          Home
        </LinkButton>
        <LinkButton href="/daily" variant="secondary" icon={<Play className="size-4" />}>
          Today’s set
        </LinkButton>
      </div>
    </div>
  );
}
