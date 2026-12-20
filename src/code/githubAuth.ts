import { GithubAuthProvider, linkWithPopup, reauthenticateWithPopup } from 'firebase/auth'
import { getFirebase } from '../data/firebase'

// One-click GitHub connection through Firebase Authentication (free, no server of our own).
// Firebase holds the GitHub OAuth app's secret and returns an access token to this tab.

export type GitHubAccess = 'public' | 'all'
export type TokenSource = 'oauth' | 'pat'
export interface SavedToken {
  token: string
  source: TokenSource
  access?: GitHubAccess
  savedAt: number
}

const PREFIX = 'pd:github:'
const key = (uid: string) => PREFIX + uid
const TOKEN_RE = /^(gho_|ghu_|github_pat_)[A-Za-z0-9_]{20,}$/

/** Remembered connection for this account on this device (never synced to Firestore). */
export const tokenStore = {
  load(uid: string): SavedToken | null {
    try {
      const v = JSON.parse(localStorage.getItem(key(uid)) || 'null')
      return v && typeof v.token === 'string' && TOKEN_RE.test(v.token) && (v.source === 'oauth' || v.source === 'pat') ? v : null
    } catch {
      return null
    }
  },
  save(uid: string, value: Omit<SavedToken, 'savedAt'>) {
    if (!TOKEN_RE.test(value.token)) return
    try {
      localStorage.setItem(key(uid), JSON.stringify({ ...value, savedAt: Date.now() }))
    } catch {
      /* storage unavailable: stays connected for this tab only */
    }
  },
  clear(uid: string) {
    try {
      localStorage.removeItem(key(uid))
    } catch {
      /* ignore */
    }
  },
  /** Called on sign-out: removes every remembered GitHub token on this device. */
  clearAll() {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
    } catch {
      /* ignore */
    }
  },
}

export function scopeFor(access: GitHubAccess) {
  return access === 'all' ? 'repo' : 'public_repo'
}

export function githubAuthMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/operation-not-allowed': 'GitHub sign-in is not turned on in Firebase yet. See README → GitHub connection (5-minute setup).',
    'auth/credential-already-in-use': 'This GitHub account is already linked to a different Practice Desk account. Sign in with that account, or use another GitHub account.',
    'auth/account-exists-with-different-credential': 'This GitHub account is already linked to a different Practice Desk account.',
    'auth/user-mismatch': 'That is a different GitHub account from the one linked here. Choose the linked account, or disconnect it in Settings first.',
    'auth/popup-blocked': 'The browser blocked the GitHub window. Allow pop-ups for this site and try again.',
    'auth/popup-closed-by-user': 'The GitHub window was closed before connecting finished.',
    'auth/cancelled-popup-request': 'The GitHub window was closed before connecting finished.',
    'auth/unauthorized-domain': 'This site is not an authorised domain in Firebase. Add it under Authentication → Settings → Authorised domains.',
    'auth/network-request-failed': 'No connection to GitHub. Check your network and try again.',
  }
  return map[code] || (e as Error)?.message || 'Could not connect to GitHub. Try again.'
}

/**
 * Open GitHub's approval page in a popup and return an access token.
 * Links GitHub to the signed-in account the first time; afterwards re-authenticates to get a fresh token.
 */
export async function connectWithFirebase(access: GitHubAccess): Promise<string> {
  const { auth } = getFirebase()
  const user = auth.currentUser
  if (!user) throw new Error('Sign in to Practice Desk first.')
  const provider = new GithubAuthProvider()
  provider.addScope(scopeFor(access))
  provider.setCustomParameters({ allow_signup: 'false' })
  const linked = user.providerData.some((p) => p.providerId === 'github.com')
  let result
  try {
    result = linked ? await reauthenticateWithPopup(user, provider) : await linkWithPopup(user, provider)
  } catch (e) {
    if ((e as { code?: string })?.code === 'auth/provider-already-linked') result = await reauthenticateWithPopup(user, provider)
    else throw e
  }
  const token = GithubAuthProvider.credentialFromResult(result)?.accessToken
  if (!token) throw new Error('GitHub did not return an access token. Try again.')
  return token
}
