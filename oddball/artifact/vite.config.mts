/**
 * Builds the game as a static single-page bundle for a Claude artifact:
 *   npm run build:artifact   →  artifact/dist/
 * The same components as the Next.js app; next/link and next/navigation are
 * swapped for hash-routing stand-ins, and every asset path is relative.
 */
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const here = import.meta.dirname;

/** Load the bundle as a classic deferred script, without CORS-mode requests, for the sandboxed viewer. */
function classicScript(): Plugin {
  return {
    name: 'oddball-classic-script',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html
          .replace(/<script type="module" crossorigin src=/g, '<script defer src=')
          .replace(/<link rel="stylesheet" crossorigin href=/g, '<link rel="stylesheet" href='),
    },
  };
}

export default defineConfig({
  root: here,
  plugins: [classicScript()],
  base: './',
  publicDir: false,
  resolve: {
    alias: [
      { find: /^next\/link$/, replacement: path.join(here, 'shims/link.tsx') },
      { find: /^next\/navigation$/, replacement: path.join(here, 'shims/navigation.ts') },
      { find: /^@\//, replacement: path.join(here, '../src') + '/' },
    ],
  },
  define: {
    'process.env.NEXT_PUBLIC_ODDBALL_ARTIFACT': JSON.stringify('1'),
  },
  css: {
    postcss: path.join(here, '..'),
  },
  build: {
    outDir: path.join(here, 'dist'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    cssCodeSplit: false,
    rollupOptions: {
      output: { format: 'iife' },
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return;
        warn(warning);
      },
    },
  },
});
