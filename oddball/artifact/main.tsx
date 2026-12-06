/**
 * Single-page entry for the artifact build: the same views as the Next.js app,
 * routed on location.hash (see routes.ts).
 */
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/jetbrains-mono';
import '@/app/globals.css';
import { Fragment, StrictMode, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Providers } from '@/components/Providers';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { HomeView } from '@/components/views/HomeView';
import { DailyView } from '@/components/views/DailyView';
import { FreePlayView } from '@/components/views/FreePlayView';
import { PartyView } from '@/components/views/PartyView';
import { ArchiveView } from '@/components/views/ArchiveView';
import { ArchiveGameView } from '@/components/views/ArchiveGameView';
import { CollectionView } from '@/components/views/CollectionView';
import { StatsView } from '@/components/views/StatsView';
import { SettingsView } from '@/components/views/SettingsView';
import HowToPlayPage from '@/app/how-to-play/page';
import NotFound from '@/app/not-found';
import { currentPath, subscribe } from './routes';

const PAGES: Record<string, { title: string; view: () => ReactNode }> = {
  '/': { title: '', view: () => <HomeView /> },
  '/daily': { title: 'Daily set', view: () => <DailyView /> },
  '/play': { title: 'Free play', view: () => <FreePlayView /> },
  '/party': { title: 'Party mode', view: () => <PartyView /> },
  '/archive': { title: 'Archive', view: () => <ArchiveView /> },
  '/collection': { title: 'Collection', view: () => <CollectionView /> },
  '/stats': { title: 'Stats', view: () => <StatsView /> },
  '/settings': { title: 'Settings', view: () => <SettingsView /> },
  '/how-to-play': { title: 'How to play', view: () => <HowToPlayPage /> },
};

function resolve(path: string): { title: string; view: ReactNode } {
  const page = PAGES[path];
  if (page) return { title: page.title, view: page.view() };
  const match = /^\/archive\/(\d{1,5})$/.exec(path);
  const day = match ? Number(match[1]) : 0;
  if (day >= 1) return { title: `Archive set #${day}`, view: <ArchiveGameView day={day} /> };
  return { title: 'Not found', view: <NotFound /> };
}

function App() {
  const path = useSyncExternalStore(subscribe, currentPath, currentPath);
  const { title, view } = resolve(path);

  useEffect(() => {
    document.title = title ? `${title} · Oddball` : 'Oddball trivia';
    window.scrollTo({ top: 0 });
  }, [path, title]);

  return (
    <Providers>
      <button
        type="button"
        onClick={() => document.getElementById('main')?.focus()}
        className="sr-only z-[200] rounded-lg bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </button>
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Fragment key={path}>{view}</Fragment>
      </main>
      <Footer />
    </Providers>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
