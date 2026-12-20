import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../data/auth'
import { useApp } from '../data/AppData'
import { github, type Repository, type SourceFile } from './github'
import { syncTask, type SyncResult } from './autosave'
import type { Task } from '../domain/types'
import { tokenStore, type GitHubAccess, type TokenSource } from './githubAuth'

// Owned by the authenticated shell. The token lives in memory, and in this device's storage only
// when the learner chooses "Remember on this device". Never in Firestore or route state.
export type Connection = { client: ReturnType<typeof github>; login: string; repos: Repository[]; repo: string; branch: string; source: TokenSource }

interface GitApi {
  connection: Connection | null
  setConnection: (value: Connection | null) => void
  /** Validate a token, load repositories and connect. Saves it on this device when remember is true. */
  connect: (token: string, opts: { source: TokenSource; access?: GitHubAccess; remember: boolean }) => Promise<void>
  disconnect: () => void
  restoring: boolean
  /** Auto-save: queue a commit of this task's files (quick repeated saves are combined). */
  saveToGitHub: (task: Task, files: SourceFile[]) => void
  syncStatus: Record<string, SyncStatus>
}

export type SyncStatus =
  | { state: 'queued' | 'syncing' }
  | { state: 'done'; result: SyncResult; at: number }
  | { state: 'error'; message: string; retry: () => void }

const GitContext = createContext<GitApi | null>(null)

async function loadRepos(client: ReturnType<typeof github>) {
  const repos: Repository[] = []
  for (let page = 1; page <= 10; page++) {
    const part = await client.repos(page)
    repos.push(...part)
    if (part.length < 100) break
  }
  return repos
}

export function GitProvider({ children }: { children: ReactNode }) {
  const uid = useAuth().user!.uid
  const { profile, states, attempts, today, actions } = useApp()
  const [connection, setConnection] = useState<Connection | null>(null)
  const [restoring, setRestoring] = useState(() => !!tokenStore.load(uid))
  const repoUrl = useRef(profile?.repoUrl)
  repoUrl.current = profile?.repoUrl

  const connect = useCallback<GitApi['connect']>(
    async (token, { source, access, remember }) => {
      const client = github(token)
      const { login } = await client.user()
      const repos = await loadRepos(client)
      if (!repos.length) throw new Error(source === 'pat' ? 'No repositories available for this token.' : 'No repositories found. Create one on GitHub first.')
      const preferred = repos.find((r) => repoUrl.current === 'https://github.com/' + r.full_name)
      setConnection({ client, login, repos, repo: preferred?.full_name ?? '', branch: preferred?.default_branch ?? '', source })
      if (remember) tokenStore.save(uid, { token, source, access })
      else tokenStore.clear(uid)
    },
    [uid],
  )

  // ---------- Auto-save queue ----------
  const [syncStatus, setSyncStatus] = useState<Record<string, SyncStatus>>({})
  const pending = useRef(new Map<string, { task: Task; files: SourceFile[]; timer: ReturnType<typeof setTimeout> }>())
  const latest = useRef({ connection, prefs: profile?.preferences?.github, states, attempts, today, actions })
  latest.current = { connection, prefs: profile?.preferences?.github, states, attempts, today, actions }

  const runSync = useCallback(async (task: Task, files: SourceFile[]) => {
    const { connection: conn, prefs, states: st, attempts: at, today: day, actions: act } = latest.current
    const set = (v: SyncStatus) => setSyncStatus((m) => ({ ...m, [task.id]: v }))
    const retry = () => runSync(task, files)
    if (!prefs?.enabled || !prefs.repo) return
    if (!conn) return set({ state: 'error', message: 'Saved in this browser. Connect GitHub in Settings to sync it.', retry })
    set({ state: 'syncing' })
    try {
      const key = task.problemSlug ?? task.id
      const result = await syncTask({ client: conn.client, prefs, task, files, state: st[task.id], attempts: at.filter((a) => a.problemId === key || a.taskId === task.id), today: day })
      if (result.status === 'committed' && result.url) await act.attachCommit(task.id, result.url, result.message ?? '', result.files)
      set({ state: 'done', result, at: Date.now() })
    } catch (e) {
      set({ state: 'error', message: 'Saved in this browser, but GitHub sync failed: ' + ((e as Error).message || 'unknown error'), retry })
    }
  }, [])

  const saveToGitHub = useCallback<GitApi['saveToGitHub']>(
    (task, files) => {
      const prefs = latest.current.prefs
      if (!prefs?.enabled) return
      const prev = pending.current.get(task.id)
      if (prev) clearTimeout(prev.timer)
      setSyncStatus((m) => ({ ...m, [task.id]: { state: 'queued' } }))
      const timer = setTimeout(() => {
        pending.current.delete(task.id)
        void runSync(task, files)
      }, 2500)
      pending.current.set(task.id, { task, files, timer })
    },
    [runSync],
  )

  const disconnect = useCallback(() => {
    setConnection(null)
    tokenStore.clear(uid)
  }, [uid])

  // Reconnect automatically after a refresh when the learner chose to stay connected.
  useEffect(() => {
    const saved = tokenStore.load(uid)
    if (!saved) return setRestoring(false)
    let cancelled = false
    setRestoring(true)
    connect(saved.token, { source: saved.source, access: saved.access, remember: true })
      .catch((e: Error) => {
        // A revoked or expired token is forgotten; a network error keeps it for next time.
        if (/valid, unexpired token|401/.test(e.message)) tokenStore.clear(uid)
      })
      .finally(() => !cancelled && setRestoring(false))
    return () => {
      cancelled = true
      setConnection(null)
    }
  }, [uid, connect])

  return <GitContext.Provider value={{ connection, setConnection, connect, disconnect, restoring, saveToGitHub, syncStatus }}>{children}</GitContext.Provider>
}

export function useGit() {
  return useContext(GitContext)!
}
