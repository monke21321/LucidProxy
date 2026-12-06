import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';
import { Providers } from '@/components/Providers';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';

export const metadata: Metadata = {
  title: {
    default: 'Oddball — the trivia game where the obvious answer scores least',
    template: '%s · Oddball',
  },
  description:
    'Open-ended trivia with a twist: name an answer nobody else would think of. Six prompts a day, free play and pass-and-play party mode.',
  applicationName: 'Oddball',
};

export const viewport: Viewport = {
  themeColor: '#f5f1e8',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

/** Applies the saved theme before first paint so there is no flash. */
const themeScript = `(function(){try{var s=JSON.parse(localStorage.getItem('oddball-store')||'{}');var p=(s.state&&s.state.settings)||{};var t=p.theme||'system';if(t==='system'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var r=document.documentElement;if(t==='dark'){r.classList.add('dark')}r.style.colorScheme=t;var m=p.motion||'system';if(m==='reduce'||(m==='system'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)){r.classList.add('reduce-motion')}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <Providers>
          <a
            href="#main"
            className="sr-only z-[200] rounded-lg bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            Skip to content
          </a>
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
