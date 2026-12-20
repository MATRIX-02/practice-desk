import { defineConfig, devices } from '@playwright/test'

// End-to-end tests run against the Firebase Auth + Firestore emulators (no real account needed):
//   npm run test:e2e        → firebase emulators:exec … "playwright test"
// The dev server is started with VITE_USE_EMULATORS=true on port 5174.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5174', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx vite --port 5174 --strictPort --bypass-lock',
    url: 'http://localhost:5174',
    reuseExistingServer: false,
    // Process env overrides .env.local, so tests never reach a real Firebase project.
    env: { VITE_USE_EMULATORS: 'true', VITE_DEMO_MODE: 'false', VITE_FIREBASE_API_KEY: '', VITE_FIREBASE_AUTH_DOMAIN: '', VITE_FIREBASE_PROJECT_ID: '', VITE_FIREBASE_APP_ID: '' },
    timeout: 60_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } }],
})
