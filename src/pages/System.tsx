import { AlertTriangle, Loader2 } from 'lucide-react'
import { Link } from 'react-router'
import { formatIssue, type ValidationIssue } from '../domain/curriculum'
import { Wordmark } from '../layout/Wordmark'
import { PageHead } from '../ui/PageHead'

export function SessionLoading({ label, error }: { label: string; error?: string }) {
  return (
    <div className="ground grid place-items-center p-6">
      <div className="flex flex-col items-center gap-4 text-center" role="status" aria-live="polite">
        <Wordmark />
        <div className="flex items-center gap-2 text-ink-2">
          {error ? <AlertTriangle size={16} className="text-danger" aria-hidden /> : <Loader2 size={16} className="animate-spin" aria-hidden />}
          {label}
        </div>
        {error && (
          <div className="max-w-md space-y-3">
            <p className="text-sm text-ink-2">{error}</p>
            <button className="btn" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function ImportErrorPage({ message, issues }: { message: string; issues: ValidationIssue[] }) {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <Wordmark />
      <h1 className="display mt-10 flex items-center gap-3 text-[2rem]">
        <AlertTriangle className="text-danger" aria-hidden /> Curriculum import failed
      </h1>
      <p className="mt-2 text-ink-2">{message} Your saved progress is untouched. Fix the source file and reload.</p>
      {issues.length > 0 && (
        <div className="panel mt-6 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Block</th>
                <th>Field</th>
                <th>Problem</th>
              </tr>
            </thead>
            <tbody>
              {issues.slice(0, 200).map((i, n) => (
                <tr key={n}>
                  <td className="tabular-nums">{i.day ?? '—'}</td>
                  <td className="mono text-xs">{i.blockId ?? '—'}</td>
                  <td className="mono text-xs">{i.field}</td>
                  <td>{i.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <details className="mt-4 text-sm text-ink-3">
        <summary>Plain-text report</summary>
        <pre className="mono mt-2 text-xs whitespace-pre-wrap">{issues.map(formatIssue).join('\n')}</pre>
      </details>
    </main>
  )
}

export function SetupErrorPage() {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <Wordmark />
      <h1 className="display mt-10 text-[2rem]">Firebase is not configured</h1>
      <p className="mt-2 text-ink-2">
        This production build has no Firebase web configuration. Copy <code className="mono">.env.example</code> to <code className="mono">.env.local</code>, add your project's web config and rebuild. See README → Firebase setup.
      </p>
    </main>
  )
}

export function NotFoundPage() {
  return (
    <div className="page">
      <PageHead place="tower" title="Nothing here" sub="That page does not exist. Dates use the form /day/2026-12-24." />
      <div className="page-body">
        <Link className="btn btn-primary" to="/">
          Back to Quests
        </Link>
      </div>
    </div>
  )
}
