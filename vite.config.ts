/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'

/** Emit precache-manifest.json listing the built shell for the service worker (public/sw.js). */
function precacheManifest(): Plugin {
  const extra = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/curriculum/engineering-40w-v1.json', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']
  return {
    name: 'pd-precache-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        // The 3D view's chunk is cached on first use instead of at install.
        .filter((f) => !f.endsWith('.map') && f !== 'index.html' && !/^assets\/(three|StudyTerrain)-/.test(f))
        .map((f) => '/' + f)
      this.emitFile({ type: 'asset', fileName: 'precache-manifest.json', source: JSON.stringify([...extra, ...files]) })
    },
  }
}

export default defineConfig({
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
            { name: 'three', test: /node_modules[\\/](three|gsap)[\\/]/ },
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
