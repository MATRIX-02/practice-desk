import { useRef, useState } from 'react'
import { AlertTriangle, Check, ExternalLink, Loader2 } from 'lucide-react'
import { useApp } from '../data/AppData'
import { demoMode } from '../data/env'
import type { GitHubSyncPrefs } from '../domain/types'
import { useGit } from './Connection'
import { connectWithFirebase, githubAuthMessage, type GitHubAccess } from './githubAuth'

const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/

/** Settings → GitHub: connect this device, then turn auto-save on for one repository. */
export function GitHubSettings() {
  const { connection } = useGit()
  return (
    <section id="github" className="scroll-mt-20 border-b border-rule py-6" aria-labelledby="github-h">
      <h2 id="github-h" className="mb-1 text-[15px] font-semibold">
        GitHub
      </h2>
      <p className="mb-4 max-w-prose text-[13px] text-ink-2">
        Turn on auto-save, and every time you press Save in the code workspace, that task's code goes to your own repository, neatly organised, with notes and an index.
      </p>
      <ConnectPanel />
      {connection && <AutoSavePanel />}
    </section>
  )
}

function ConnectPanel() {
  const { connection, connect, disconnect, restoring } = useGit()
  const [access, setAccess] = useState<GitHubAccess>('public')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const token = useRef<HTMLInputElement>(null)

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message || 'Could not connect to GitHub.')
    } finally {
      setBusy(false)
    }
  }

  if (restoring && !connection) return <p className="text-[13px] text-ink-2" role="status">Reconnecting to GitHub…</p>
  if (connection)
    return (
      <div className="flex flex-wrap items-center gap-3 text-[13px]">
        <span className="inline-flex items-center gap-1.5">
          <Check size={14} aria-hidden /> Connected as <strong className="font-semibold">@{connection.login}</strong> on this device
        </span>
        <button className="btn btn-ghost btn-sm" onClick={disconnect} title="Removes the token from this device. To revoke access fully: GitHub → Settings → Applications.">
          Disconnect
        </button>
      </div>
    )

  return (
    <div className="space-y-4">
      {!demoMode && (
        <div className="flex flex-wrap items-end gap-4">
          <fieldset>
            <legend className="label">Access</legend>
            <div className="segmented">
              <button type="button" className="tab" aria-pressed={access === 'public'} onClick={() => setAccess('public')}>
                Public repos
              </button>
              <button type="button" className="tab" aria-pressed={access === 'all'} onClick={() => setAccess('all')}>
                Public and private
              </button>
            </div>
          </fieldset>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                let value: string
                try {
                  value = await connectWithFirebase(access)
                } catch (e) {
                  throw new Error(githubAuthMessage(e))
                }
                await connect(value, { source: 'oauth', access, remember })
              })
            }
          >
            <GitHubMark /> {busy ? 'Connecting…' : 'Connect with GitHub'}
          </button>
        </div>
      )}
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" className="size-4 accent-[var(--ink)]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Remember on this device (stays connected after refresh)
      </label>
      <details open={demoMode} className="text-[13px]">
        <summary className="link cursor-pointer">{demoMode ? 'Connect with a personal access token' : 'Use a personal access token instead (limit access to one repository)'}</summary>
        <form
          className="mt-3 max-w-md space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              const value = token.current!.value.trim()
              if (!value.startsWith('github_pat_')) throw new Error('Use a fine-grained GitHub personal access token.')
              await connect(value, { source: 'pat', remember })
            })
          }}
        >
          {demoMode && <p className="text-ink-2">One-click connect needs Firebase, so demo mode uses a token.</p>}
          <a className="link inline-flex items-center gap-1" target="_blank" rel="noreferrer" href="https://github.com/settings/personal-access-tokens/new">
            Create a fine-grained token <ExternalLink size={13} />
          </a>
          <p className="text-ink-2">Under Contents choose Read and write. A token limited to one repository can only save to that repository.</p>
          <label className="block">
            GitHub token
            <input required type="password" className="field mt-1" autoComplete="off" ref={token} placeholder="github_pat_…" />
          </label>
          <button className="btn" disabled={busy}>
            {busy ? 'Connecting…' : 'Connect with token'}
          </button>
        </form>
      </details>
      {error && (
        <p role="alert" className="flex items-start gap-2 text-[13px] text-danger">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {error}
        </p>
      )}
      <p className="hint">Requests go straight from your browser to GitHub. The token is never saved to your Practice Desk account.</p>
    </div>
  )
}

function AutoSavePanel() {
  const { profile, actions } = useApp()
  const { connection } = useGit()
  const prefs = profile?.preferences?.github
  const [name, setName] = useState(prefs?.repo.split('/')[1] ?? '')
  const [layout, setLayout] = useState<GitHubSyncPrefs['layout']>(prefs?.layout ?? 'topic')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [exists, setExists] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)
  if (!connection) return null
  const login = connection.login
  const full = `${login}/${name.trim()}`
  const on = !!prefs?.enabled

  const save = (next: GitHubSyncPrefs) => actions.updateProfile({ preferences: { ...(profile?.preferences ?? {}), github: next } })

  async function turnOn(confirmExisting = false) {
    setError('')
    setCreated(null)
    const repoName = name.trim()
    if (!REPO_NAME.test(repoName)) return setError('Use a repository name with letters, numbers, dots, dashes or underscores.')
    setBusy(true)
    try {
      const repo = await connection!.client.getRepo(full)
      if (repo && !confirmExisting) {
        setExists(repo.html_url)
        return
      }
      if (!repo) {
        const made = await connection!.client.createRepo(repoName, 'My practice work, saved automatically from Practice Desk.', false)
        setCreated(made.html_url)
      }
      setExists(null)
      await save({ enabled: true, repo: full, layout })
    } catch (e) {
      const msg = (e as Error).message
      setError(/403|permissions/i.test(msg) ? 'GitHub did not allow this. A one-repository token cannot create repositories: create it on GitHub first, or connect with GitHub.' : msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-5 max-w-2xl space-y-4 border-t border-rule pt-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[14px] font-semibold">Auto-save to GitHub</p>
          <p className="text-[12.5px] text-ink-3">{on ? `On · saving to ${prefs!.repo}` : 'Off. Turn it on to save code from Practice Desk to a repository.'}</p>
        </div>
        {on && (
          <button className="btn" onClick={() => save({ ...prefs!, enabled: false })}>
            Turn off
          </button>
        )}
      </div>

      {on ? (
        <div className="space-y-3 text-[13px]">
          <a className="link inline-flex items-center gap-1" href={`https://github.com/${prefs!.repo}`} target="_blank" rel="noreferrer">
            Open {prefs!.repo} <ExternalLink size={13} />
          </a>
          <LayoutChoice value={prefs!.layout} onChange={(l) => save({ ...prefs!, layout: l })} />
          <p className="hint">Changing the layout affects future saves; files already in the repository stay where they are.</p>
          {created && (
            <p role="status" className="flex items-center gap-1.5">
              <Check size={14} aria-hidden /> Created a new public repository.
            </p>
          )}
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void turnOn()
          }}
        >
          <div>
            <label className="label" htmlFor="gh-repo">
              Repository name
            </label>
            <div className="flex max-w-md items-center gap-2">
              <span className="mono shrink-0 text-[13px] text-ink-3">{login}/</span>
              <input id="gh-repo" className="field" placeholder="dsa-practice" value={name} onChange={(e) => (setName(e.target.value), setExists(null), setError(''))} autoComplete="off" />
            </div>
            <p className="hint mt-1">If it doesn't exist, Practice Desk creates it as a public repository.</p>
          </div>
          <LayoutChoice value={layout} onChange={setLayout} />
          {exists ? (
            <div role="alert" className="rounded-md border border-amber-rich p-3 text-[13px]">
              <p className="flex items-start gap-2">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span>
                  <a className="link font-semibold" href={exists} target="_blank" rel="noreferrer">
                    {full}
                  </a>{' '}
                  already exists. Practice Desk will add task folders and rewrite its root README.md as an index. It never deletes files. Use it anyway?
                </span>
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void turnOn(true)}>
                  Use this repository
                </button>
                <button type="button" className="btn" onClick={() => (setExists(null), setName(''))}>
                  Choose another name
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn-primary" disabled={busy || !name.trim()}>
              {busy && <Loader2 size={14} className="animate-spin" aria-hidden />} Turn on auto-save
            </button>
          )}
          {error && (
            <p role="alert" className="flex items-start gap-2 text-[13px] text-danger">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}

function LayoutChoice({ value, onChange }: { value: GitHubSyncPrefs['layout']; onChange: (l: GitHubSyncPrefs['layout']) => void }) {
  return (
    <fieldset>
      <legend className="label">Organise files</legend>
      <div className="segmented">
        <button type="button" className="tab" aria-pressed={value === 'topic'} onClick={() => onChange('topic')}>
          By topic
        </button>
        <button type="button" className="tab" aria-pressed={value === 'week'} onClick={() => onChange('week')}>
          By week and day
        </button>
      </div>
      <p className="hint mt-1 font-mono text-[11.5px]">
        {value === 'topic' ? 'dsa/hashing/contains-duplicate/Solution.java · java/day-004-use-hashset-add…/' : 'week-01/day-004-contains-duplicate/Solution.java'}
      </p>
    </fieldset>
  )
}

function GitHubMark() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}
