// Runtime configuration. Firebase web config values are public identifiers, not secrets.
const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
}

export const useEmulators = env.VITE_USE_EMULATORS === 'true'
const hasConfig = !!(firebaseConfig.apiKey && firebaseConfig.projectId && !firebaseConfig.apiKey.startsWith('your-'))

/**
 * Demo mode is development-only. It turns on when explicitly requested, or in `vite dev`
 * when no Firebase config exists. Production builds without config show a setup error instead.
 */
export const demoMode = env.VITE_DEMO_MODE === 'true' || (!hasConfig && !useEmulators && env.DEV)
export const firebaseReady = hasConfig || useEmulators
