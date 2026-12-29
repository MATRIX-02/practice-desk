import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { AlertTriangle, ArrowLeft, Check, CodeXml, Download, FileCode2, GitCommitHorizontal, Loader2, Maximize2, Minimize2, Plus, Save, Trash2, Upload } from 'lucide-react'
import { useAuth } from '../data/auth'
import { useApp } from '../data/AppData'
import { AttemptPanel, SavedText } from '../components/TaskParts'
import { viewTask } from '../components/taskDisplay'
import { CODING_EXERCISES, PROJECT_EXERCISES } from '../domain/content'
import { formatMinutes } from '../domain/dates'
import type { Task } from '../domain/types'
import { Dialog, Empty, ResourceLink, StatusBadge, cx } from '../ui/ui'
import { useSelection } from '../ui/motion'
import { Editor } from './Editor'
import { useGit } from './Connection'
import { isCodeTask } from '../domain/codeTasks'
import { checkFiles, maxBytes, type SourceFile } from './github'

export default function WorkspacePage() {
  const { taskId } = useParams()
  const { taskById } = useApp()
  const task = taskId && taskById.get(taskId)
  const [params] = useSearchParams()
  const [anyway, setAnyway] = useState(false)
  if (!task) return <div className="page page-body"><Empty title="Task unavailable" /></div>
  if (!isCodeTask(task) && !anyway)
    return (
      <div className="page page-body">
      <Empty title="This task doesn't involve code" icon={<CodeXml size={16} aria-hidden />} action={
        <div className="flex flex-wrap gap-2">
          <Link className="btn btn-primary" to={'/practice/' + task.id}>Open the task</Link>
          <button className="btn" onClick={() => setAnyway(true)}>Use the code workspace anyway</button>
        </div>
      }>
        It's a lesson, a diagram, a write-up or a talk, so there's nothing to save to GitHub. Open the task to take notes and mark it done.
      </Empty>
      </div>
    )
  return <Workspace key={task.id + ':' + (params.get('review') ?? '')} task={task} />
}

function Workspace({ task }: { task: Task }) {
  const { states, actions, journal, profile } = useApp()
  const { user } = useAuth()
  const { saveToGitHub, syncStatus } = useGit()
  const autoSave = profile?.preferences?.github
  const sync = syncStatus[task.id]
  const [params] = useSearchParams()
  const reviewId = params.get('review') ?? undefined
  const s = states[task.id]
  const v = viewTask(task, s)
  const exercise = CODING_EXERCISES.find(c => c.id === task.id)
  const project = PROJECT_EXERCISES.find(c => c.id === task.id)
  const storageKey = 'pd:code:' + user!.uid + ':' + task.id + (reviewId ? ':' + reviewId : '')
  const [files, setFiles] = useState<SourceFile[]>(() => {
    try {
      const old = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (Array.isArray(old) && old.length && old.every(f => typeof f?.path === 'string' && typeof f?.content === 'string')) return old
    } catch { /* The workspace is still usable without storage. */ }
    const name = task.problemSlug ?? task.id
    const js = /javascript|react|typescript/i.test(task.topic)
    return [{ path: name + (js ? '/index.js' : '/Solution.java'), content: reviewId ? '' : s?.scratchpad ?? '' }]
  })
  const [saved, setSaved] = useState(true)
  const [active, setActive] = useState(0)
  const [version, setVersion] = useState(0)
  const [remove, setRemove] = useState(false)
  const [error, setError] = useState('')
  const [wide, setWide] = useState(false)
  const [tab, setTab] = useState('Task')
  const tabs = useSelection<HTMLDivElement>(tab)
  const input = useRef<HTMLInputElement>(null)
  const file = files[active]
  const back = '/practice/' + task.id + (reviewId ? '?review=' + encodeURIComponent(reviewId) : '')
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(files))
      setSaved(true)
    } catch { setSaved(false) }
  }, [files, storageKey])
  // Save: the draft already lives in this browser; Save also queues a GitHub commit when auto-save is on.
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(files))
      setSaved(true)
    } catch {
      setSaved(false)
    }
    saveToGitHub(task, files)
  }
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        saveRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  function append(extra: SourceFile[]) {
    setError('')
    if (files.length + extra.length > 12) return setError('Keep up to 12 files per workspace.')
    setFiles([...files, ...extra])
    setActive(files.length)
  }
  async function upload(items: File[]) {
    if (!items.length) return
    try {
      if (items.length + files.length > 12 || items.some(item => item.size > maxBytes)) throw new Error('Use up to 12 files, each at most 100 KB.')
      const imported = await Promise.all(items.map(async item => ({
        path: item.name, content: new TextDecoder('utf-8', { fatal: true }).decode(await item.arrayBuffer()),
      })))
      checkFiles(imported)
      append(imported)
    } catch (e) { setError(e instanceof Error ? e.message : 'Choose a UTF-8 text file.') }
  }
  function download() {
    const a = document.createElement('a')
    a.download = file.path.split('/').pop() || 'solution.txt'
    a.href = URL.createObjectURL(new Blob([file.content], { type: 'text/plain' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const linked = journal.filter(e => e.taskId === task.id && e.kind === 'commit')
  return (
    <div className="page page-body code-workspace">
      <div className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link to={back} className="btn btn-ghost"><ArrowLeft size={15} /> Session</Link>
        <span className="flex items-center gap-2 text-[1.1rem] font-bold"><CodeXml size={19} className="text-primary-ink" /> Code workspace</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" onClick={save} title="Save (Ctrl/Cmd+S)"><Save size={15} /> Save</button>
          <button className="btn btn-icon" title="Toggle full width" aria-label="Toggle full width" aria-pressed={wide} onClick={() => setWide(!wide)}>
            {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>
      <div className={cx('grid grid-cols-[minmax(0,1fr)] gap-6', !wide && 'xl:grid-cols-[minmax(305px,0.8fr)_minmax(0,1.5fr)]')}>
        <section hidden={wide} className="code-task min-w-0 overflow-auto pb-4">
          <div className="segmented sliding-nav" role="tablist" aria-label="Exercise" ref={tabs}>
            {['Task', 'Notes', 'Outcome'].map(t => <button key={t} className="tab" aria-selected={tab === t} role="tab" onClick={() => setTab(t)}>{t}</button>)}
          </div>
          <div className="panel mt-4 space-y-4" hidden={tab !== 'Task'}>
            <h1 className="heading">{v.heading}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2"><StatusBadge status={s?.status ?? 'todo'} />{task.topic} · {formatMinutes(task.minutes)}</div>
            {task.pattern && <span className="tag">{task.pattern}</span>}
            {v.lines.map((line, i) => <p key={i}>{line}</p>)}
            {exercise && <><p>{exercise.statement}</p>{exercise.examples.map(example => <pre key={example} className="rounded-md bg-sunk p-4 font-mono text-sm whitespace-pre-wrap">{example}</pre>)}</>}
            {project && <><p>{project.deliverable}</p><ul className="list-disc space-y-2 pl-4">{project.criteria.map(c => <li key={c}>{c}</li>)}</ul></>}
            {v.url && <ResourceLink url={v.url}>{v.actionLabel}</ResourceLink>}
            {v.boundary && <p className="rounded-md bg-sunk px-4 py-3 font-medium whitespace-pre-wrap">{s?.swap?.boundary || task.stopAt}</p>}
            <p className="text-sm text-ink-2">{v.requirement}</p>
            <p className="hint border-t border-rule pt-3">Run and test in your IDE or on the exercise site. Use Outcome to record your result.</p>
            {linked.map(e => <a href={e.url} target="_blank" rel="noreferrer" key={e.id} className="link block break-words text-sm"><GitCommitHorizontal size={14} className="mr-1 inline" />{e.message || e.url?.split('/').pop()?.slice(0, 8)}</a>)}
          </div>
          <div hidden={tab !== 'Notes'} className="panel mt-4 space-y-4">
            <SavedText task={task} field="notes" label="Notes" rows={8} />
            <SavedText task={task} field="outline" label="Approach and complexity" rows={6} />
          </div>
          <div hidden={tab !== 'Outcome'} className="mt-5">
            {task.kind === 'practice' ? <AttemptPanel task={task} reviewId={reviewId} /> :
              <button className="btn btn-primary" onClick={() => actions.toggle(task.id, s?.status !== 'done')}>{s?.status === 'done' ? 'Reopen task' : 'Mark done'}</button>}
          </div>
        </section>
        <section className="source-panel" aria-label="Code editor">
          <div className="flex min-w-0 items-center border-b border-night-rule">
            <div className="flex min-w-0 flex-1 overflow-x-auto">
              {files.map((f, i) => <button key={i} onClick={() => setActive(i)} className="file-tab" title={f.path} aria-pressed={i === active}>
                <FileCode2 size={14} /><span className="max-w-40 truncate">{f.path.split('/').pop() || 'Untitled'}</span>
              </button>)}
            </div>
            <button title="New file" className="grid size-11 place-items-center" aria-label="New file" onClick={() => append([{ path: 'File' + (files.length + 1) + '.java', content: '' }])}><Plus size={16} /></button>
            <button title="Remove file" className="grid size-11 place-items-center" aria-label="Remove file" onClick={() => setRemove(true)}><Trash2 size={15} /></button>
          </div>
          <Editor key={version + '-' + active} file={file} change={f => setFiles(files.map((item,i) => active === i ? f : item))} />
          <div className="flex flex-wrap items-center gap-2 border-t border-night-rule p-3">
            <input ref={input} multiple type="file" hidden onChange={e => { void upload(Array.from(e.target.files ?? [])); e.target.value = '' }} />
            <button className="btn btn-sm" onClick={() => input.current?.click()}><Upload size={14} /> Upload</button>
            <button className="btn btn-sm" onClick={download}><Download size={14} /> Download</button>
            <span className="ml-auto flex items-center gap-1 text-sm text-night-muted" role="status">{saved ? <><Check size={14} className="text-glow" /> Saved in this browser</> : 'Draft not saved. Download your work.'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-night-rule px-3 py-2 text-sm text-night-muted" role="status" aria-live="polite">
            {!autoSave?.enabled ? (
              <span>Auto-save to GitHub is off. <Link className="underline underline-offset-2" to="/settings#github">Turn it on in Settings</Link></span>
            ) : !sync ? (
              <span className="inline-flex items-center gap-1.5"><GitCommitHorizontal size={13} /> Press Save (Ctrl/Cmd+S) to save to {autoSave.repo}</span>
            ) : sync.state === 'queued' || sync.state === 'syncing' ? (
              <span className="inline-flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Saving to {autoSave.repo}…</span>
            ) : sync.state === 'done' ? (
              sync.result.status === 'unchanged' ? (
                <span className="inline-flex items-center gap-1.5"><Check size={13} /> Already up to date on GitHub</span>
              ) : (
                <span className="inline-flex items-center gap-1.5"><Check size={13} className="text-glow" /> Saved to GitHub · <a className="underline underline-offset-2" href={sync.result.url} target="_blank" rel="noreferrer">{sync.result.sha?.slice(0, 7)}</a></span>
              )
            ) : sync.state === 'error' ? (
              <span className="inline-flex flex-wrap items-center gap-1.5 text-amber"><AlertTriangle size={13} /> {sync.message} <button className="underline underline-offset-2" onClick={sync.retry}>Retry</button></span>
            ) : null}
          </div>
          {error && <p role="alert" className="p-3 text-sm text-amber">{error}</p>}
        </section>
      </div>
      {remove && <Dialog open title="Remove local draft?" onClose={() => setRemove(false)} footer={<>
        <button className="btn" onClick={() => setRemove(false)}>Cancel</button>
        <button className="btn btn-danger" onClick={() => {
          setFiles(files.length > 1 ? files.filter((_,i) => i !== active) : [{ ...file, content: '' }])
          setVersion(v => v + 1)
          setActive(0)
          setRemove(false)
        }}>Remove</button>
      </>}>This clears {file.path} from the browser workspace. GitHub stays unchanged.</Dialog>}
      </div>
    </div>
  )
}
