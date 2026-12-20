import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { demoMode } from './env'
import { getFirebase } from './firebase'
import { kvDelete } from '../pwa/pwa'
import { tokenStore } from '../code/githubAuth'

export interface AuthUser {
  uid: string
  email: string | null
  displayName: string | null
  provider: 'password' | 'google' | 'demo'
}

export interface AuthApi {
  user: AuthUser | null
  loading: boolean
  demo: boolean
  signInWithGoogle(): Promise<void>
  signIn(email: string, password: string): Promise<void>
  register(name: string, email: string, password: string): Promise<void>
  resetPassword(email: string): Promise<void>
  logout(): Promise<void>
}

const Ctx = createContext<AuthApi | null>(null)

export function useAuth(): AuthApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}

/** Map Firebase error codes to messages that name the problem and the way out. */
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-credential': 'That email and password do not match. Check both, or reset your password.',
    'auth/wrong-password': 'That email and password do not match. Check both, or reset your password.',
    'auth/user-not-found': 'No account uses that email. Create an account instead.',
    'auth/email-already-in-use': 'An account already uses that email. Sign in, or reset the password.',
    'auth/weak-password': 'Use a password with at least 8 characters.',
    'auth/invalid-email': 'That email address is not valid.',
    'auth/too-many-requests': 'Too many attempts. Wait a minute, then try again or reset your password.',
    'auth/network-request-failed': 'No connection to the sign-in service. Check your network and try again.',
    'auth/popup-closed-by-user': 'The Google window was closed before sign-in finished.',
    'auth/popup-blocked': 'The browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled in the Firebase project. See README → Authentication.',
    'auth/unauthorized-domain': 'This domain is not authorised for sign-in. Add it under Firebase → Authentication → Settings → Authorised domains.',
  }
  if (map[code]) return map[code]
  return (e as Error)?.message || 'Something went wrong. Try again.'
}

// ---------- Demo auth (development only) ----------
const DEMO_USERS = 'pd-demo:users'
const DEMO_SESSION = 'pd-demo:session'
type DemoRecord = { uid: string; email: string; name: string; password: string }

function demoUsers(): DemoRecord[] {
  try {
    return JSON.parse(localStorage.getItem(DEMO_USERS) || '[]')
  } catch {
    return []
  }
}

function useDemoAuth(): AuthApi {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => {
      const uid = localStorage.getItem(DEMO_SESSION)
      const rec = demoUsers().find((u) => u.uid === uid)
      setUser(rec ? { uid: rec.uid, email: rec.email, displayName: rec.name, provider: 'demo' } : null)
      setLoading(false)
    }, 150)
    return () => clearTimeout(t)
  }, [])
  const fail = (code: string) => Object.assign(new Error(code), { code })
  return {
    user,
    loading,
    demo: true,
    async signInWithGoogle() {
      const email = 'google-demo@example.test'
      let rec = demoUsers().find((u) => u.email === email)
      if (!rec) {
        rec = { uid: 'demo-google', email, name: 'Demo Google user', password: '' }
        localStorage.setItem(DEMO_USERS, JSON.stringify([...demoUsers(), rec]))
      }
      localStorage.setItem(DEMO_SESSION, rec.uid)
      setUser({ uid: rec.uid, email, displayName: rec.name, provider: 'demo' })
    },
    async signIn(email, password) {
      await new Promise((r) => setTimeout(r, 200))
      const rec = demoUsers().find((u) => u.email.toLowerCase() === email.toLowerCase())
      if (!rec) throw fail('auth/user-not-found')
      if (rec.password !== password) throw fail('auth/invalid-credential')
      localStorage.setItem(DEMO_SESSION, rec.uid)
      setUser({ uid: rec.uid, email: rec.email, displayName: rec.name, provider: 'demo' })
    },
    async register(name, email, password) {
      await new Promise((r) => setTimeout(r, 200))
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw fail('auth/invalid-email')
      if (password.length < 8) throw fail('auth/weak-password')
      if (demoUsers().some((u) => u.email.toLowerCase() === email.toLowerCase())) throw fail('auth/email-already-in-use')
      const rec = { uid: 'demo-' + Math.random().toString(36).slice(2, 10), email, name, password }
      localStorage.setItem(DEMO_USERS, JSON.stringify([...demoUsers(), rec]))
      localStorage.setItem(DEMO_SESSION, rec.uid)
      setUser({ uid: rec.uid, email, displayName: name, provider: 'demo' })
    },
    async resetPassword(email) {
      await new Promise((r) => setTimeout(r, 200))
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw fail('auth/invalid-email')
      // Demo mode sends nothing; the UI says so.
    },
    async logout() {
      localStorage.removeItem(DEMO_SESSION)
      tokenStore.clearAll()
      await kvDelete('reminder')
      setUser(null)
    },
  }
}

// ---------- Firebase auth ----------
function useFirebaseAuth(): AuthApi {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const { auth } = getFirebase()
    return onAuthStateChanged(auth, (u) => {
      setUser(
        u
          ? { uid: u.uid, email: u.email, displayName: u.displayName, provider: u.providerData.some((p) => p.providerId === 'google.com') ? 'google' : 'password' }
          : null,
      )
      setLoading(false)
    })
  }, [])
  return useMemo(
    () => ({
      user,
      loading,
      demo: false,
      async signInWithGoogle() {
        const { auth } = getFirebase()
        await signInWithPopup(auth, new GoogleAuthProvider())
      },
      async signIn(email, password) {
        await signInWithEmailAndPassword(getFirebase().auth, email, password)
      },
      async register(name, email, password) {
        const cred = await createUserWithEmailAndPassword(getFirebase().auth, email, password)
        if (name) {
          await updateProfile(cred.user, { displayName: name })
          setUser((u) => (u ? { ...u, displayName: name } : u))
        }
      },
      async resetPassword(email) {
        await sendPasswordResetEmail(getFirebase().auth, email)
      },
      async logout() {
        tokenStore.clearAll()
        await kvDelete('reminder')
        await signOut(getFirebase().auth)
      },
    }),
    [user, loading],
  )
}

function DemoAuthProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useDemoAuth()}>{children}</Ctx.Provider>
}
function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useFirebaseAuth()}>{children}</Ctx.Provider>
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return demoMode ? <DemoAuthProvider>{children}</DemoAuthProvider> : <FirebaseAuthProvider>{children}</FirebaseAuthProvider>
}
