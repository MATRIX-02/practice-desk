/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'
import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** Emit precache-manifest.json listing the built shell for the service worker (public/sw.js). */
function precacheManifest(): Plugin {
  let base = '/'
  const extra = ['', 'index.html', 'manifest.webmanifest', 'favicon.svg', 'curriculum/engineering-40w-v1.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png']
  return {
    name: 'pd-precache-manifest',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        // The 3D dial's chunk is cached on first use instead of at install.
        .filter((f) => !f.endsWith('.map') && f !== 'index.html' && f !== '404.html' && !/^assets\/(three|dialScene)-/.test(f))
      this.emitFile({ type: 'asset', fileName: 'precache-manifest.json', source: JSON.stringify([...extra, ...files].map((f) => base + f)) })
    },
    // GitHub Pages has no rewrites: serve the app shell for deep links such as /practice-desk/day/2026-12-24.
    writeBundle(options) {
      const dir = options.dir ?? 'dist'
      copyFileSync(resolve(dir, 'index.html'), resolve(dir, '404.html'))
    },
  }
}

export default defineConfig({
  // "/" locally and on Firebase Hosting; GitHub Pages builds set BASE_PATH=/practice-desk/.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss(), precacheManifest()],
  server: { port: 5173, strictPort: true },
  build: {
    // Firestore + Auth are ~650 kB minified on their own; everything else is split per route.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'firebase', test: /node_modules[\\/](@firebase|firebase)/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'grammars', test: /node_modules[\\/](@lezer[\\/](cpp|java|javascript|python)|@codemirror[\\/]lang-\w+)[\\/]/, priority: 5 },
            { name: 'editor', test: /node_modules[\\/](@codemirror|codemirror|@lezer)[\\/]/ },
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
  },
})
