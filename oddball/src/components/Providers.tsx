'use client';

import { MotionConfig } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ToastProvider } from '@/components/ui/Toast';
import { listenForOtherTabs, startHydration } from '@/lib/store';
import { onStorageFailure, storageFailed } from '@/lib/store/storage';
import { useReducedMotionPref, useResolvedTheme } from '@/lib/hooks';

function ThemeSync() {
  const theme = useResolvedTheme();
  const reduce = useReducedMotionPref();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121110' : '#f5f1e8');
    try {
      localStorage.setItem('oddball-theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduce);
  }, [reduce]);
  return null;
}

function StorageWarning() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setFailed(storageFailed()), 0);
    const off = onStorageFailure(setFailed);
    return () => {
      window.clearTimeout(t);
      off();
    };
  }, []);
  if (!failed) return null;
  return (
    <div role="alert" className="border-b-2 border-line bg-[#ffe08a] px-4 py-2 text-center text-sm font-medium text-[#17150f]">
      <AlertTriangle className="mr-1.5 inline size-4 align-[-3px]" aria-hidden />
      Your browser is blocking storage, so progress will be lost when you close this tab.
    </div>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const reduce = useReducedMotionPref();
  useEffect(() => {
    startHydration();
    return listenForOtherTabs();
  }, []);
  return (
    <MotionConfig reducedMotion={reduce ? 'always' : 'never'}>
      <ToastProvider>
        <ThemeSync />
        <StorageWarning />
        {children}
      </ToastProvider>
    </MotionConfig>
  );
}
