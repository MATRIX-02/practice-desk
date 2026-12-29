import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AlertTriangle, Ban, Check, ChevronDown, HelpCircle, Pin, PinOff, Plus, Replace, Search, SkipForward, Sparkles } from 'lucide-react'
import { useSelection } from '../ui/motion'
import { useApp } from '../data/AppData'
import { practiceModeOf, type PracticeMode } from '../domain/content'
import { problemName, titleLines } from '../domain/curriculum'
import { formatDate, formatMinutes } from '../domain/dates'
import { bucketLabel, recommend, type RecResult } from '../domain/recommend'
import { RESULT_LABEL } from '../domain/reviews'
import { CATALOG_TOPICS, resolveTopic, subtopicsByTopic, taskSubtopic } from '../domain/topics'
import type { Task } from '../domain/types'
import { MinutesPicker } from '../components/PlanBuilder'
import { DiffView, useProposal } from '../components/SchedulePreview'
import { Dialog, Empty, StatusBadge } from '../ui/ui'
import { PageHead } from '../ui/PageHead'
import { taskXp } from '../domain/power'
import { GatePicture } from '../art/Scene'

export default function PracticePage() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState<'session' | 'library'>(params.get('tab') === 'library' ? 'library' : 'session')
  const tabs = useSelection<HTMLDivElement>(tab)
  return (
    <div className="page">
      <PageHead place="training" title="Training" sub="Extra practice, whenever you want it. Pick topics and minutes, or browse every exercise." />
      <div className="page-body">
        <div className="segmented sliding-nav" ref={tabs} role="tablist" aria-label="Training view">
          <button role="tab" className="tab" aria-selected={tab === 'session'} onClick={() => setTab('session')}>
            <Sparkles size={17} aria-hidden /> Build a session
          </button>
          <button role="tab" className="tab" aria-selected={tab === 'library'} onClick={() => setTab('library')}>
            <Search size={17} aria-hidden /> Library
          </button>
        </div>
      {tab === 'session' ? <SessionBuilder /> : <Library />}
      </div>
    </div>
  )
}

function useInitialTopics(): string[] {
  const [params] = useSearchParams()
  const t = params.get('topic')
  return t ? [t] : []
}

function SessionBuilder() {
  const app = useApp()
  const { tasks, states, attempts, reviews, schedule, profile, topics: customTopics, today, resources, taskById } = app
  const [params] = useSearchParams()
  const initial = useInitialTopics()
  const [topics, setTopics] = useState<string[]>(initial.length ? initial : [])
  const [subtopics, setSubtopics] = useState<string[]>(params.get('subtopic') ? [params.get('subtopic')!] : [])
  const [budget, setBudget] = useState(60)
  const [kinds, setKinds] = useState<Task['kind'][]>([])
  const [supplemental, setSupplemental] = useState(true)
  const [pinned, setPinned] = useState<string[]>([])
  const [excluded, setExcluded] = useState<string[]>([])
  const [why, setWhy] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [addToday, setAddToday] = useState(false)
  const subsBy = useMemo(() => subtopicsByTopic(tasks.filter((t) => t.origin === 'workbook')), [tasks])

  const result: RecResult = useMemo(
    () =>
      recommend({
        today,
        budget,
        topics,
        subtopics,
        tasks,
        states,
        attempts,
        reviews,
        scheduledDate: schedule?.dateOf,
        levels: profile?.levels,
        waivers: profile?.waivers,
        customTopics,
        customResources: resources,
        excludedTopics: customTopics.filter((t) => t.state && t.state !== 'active').map((t) => t.name),
        excludedTaskIds: excluded,
        pinned,
        kinds,
        includeSupplemental: supplemental,
        priorities: app.plan?.priorities,
      }),
    [today, budget, topics, subtopics, tasks, states, attempts, reviews, schedule, profile, customTopics, resources, excluded, pinned, kinds, supplemental, app.plan?.priorities],
  )

  const addTopic = () => {
    const q = query.trim()
    if (!q) return
    const m = resolveTopic(q, customTopics)
    if (m.length === 0) setTopics((t) => [...new Set([...t, q])])
    else {
      setTopics((t) => [...new Set([...t, m[0].topic])])
      if (m[0].subtopic) setSubtopics((s) => [...new Set([...s, m[0].subtopic!])])
    }
    setQuery('')
  }
  const matches = query.trim().length >= 2 ? resolveTopic(query, customTopics) : []
  const allTopics = [...CATALOG_TOPICS, ...customTopics.filter((t) => t.state === 'active' || !t.state).map((t) => t.name)]

  return (
    <div className="mt-3 grid items-start gap-4 lg:grid-cols-[minmax(17rem,1fr)_minmax(0,1.7fr)]">
      <section aria-label="Session settings" className="panel space-y-6">
        <div>
          <p className="label">Topics</p>
          <div className="flex flex-wrap gap-1.5">
            {allTopics.map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={topics.includes(t)} onClick={() => setTopics((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]))}>
                {topics.includes(t) && <Check size={12} aria-hidden />}
                {t}
              </button>
            ))}
            {topics
              .filter((t) => !allTopics.includes(t))
              .map((t) => (
                <button key={t} type="button" className="chip" aria-pressed onClick={() => setTopics((s) => s.filter((x) => x !== t))}>
                  <Check size={12} aria-hidden /> {t}
                </button>
              ))}
          </div>
          <div className="mt-2 flex gap-2">
            <label htmlFor="topic-q" className="sr-only">
              Find or add a topic
            </label>
            <input id="topic-q" className="field" placeholder="Type a topic: Springboot, hashing, Rust…" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTopic())} />
            <button className="btn" onClick={addTopic} disabled={!query.trim()}>
              <Plus size={14} aria-hidden /> Add
            </button>
          </div>
          {query.trim().length >= 2 && (
            <p className="hint mt-1">{matches.length ? `Matches ${matches.map((m) => m.topic + (m.subtopic ? ` › ${m.subtopic}` : '')).join(', ')}` : 'No seeded track. Adding it will show what is missing.'}</p>
          )}
          <p className="hint mt-1">No topic selected means all active topics.</p>
        </div>
        {topics.filter((t) => subsBy[t]?.length).map((t) => (
          <details key={t} open={subtopics.some((s) => subsBy[t].includes(s))}>
            <summary className="cursor-pointer text-sm font-medium">
              {t} subtopics <span className="font-normal text-ink-3">({subtopics.filter((s) => subsBy[t].includes(s)).length || 'all'})</span>
            </summary>
            <div className="mt-2 flex flex-wrap gap-1">
              {subsBy[t].map((s) => (
                <button key={s} type="button" className="chip" aria-pressed={subtopics.includes(s)} onClick={() => setSubtopics((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))}>
                  {s}
                </button>
              ))}
            </div>
          </details>
        ))}
        <MinutesPicker value={budget} onChange={setBudget} idPrefix="ps" />
        <fieldset>
          <legend className="label">Resource type</legend>
          <div className="flex flex-wrap gap-1.5">
            {(['practice', 'lesson', 'build'] as const).map((k) => (
              <button key={k} type="button" className="chip capitalize" aria-pressed={kinds.includes(k)} onClick={() => setKinds((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))}>
                {k}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" checked={supplemental} onChange={(e) => setSupplemental(e.target.checked)} />
          Include supplemental exercises (labelled, not part of the workbook)
        </label>
      </section>

      <section aria-labelledby="set-h" className="panel">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="set-h" className="heading">
            Training set
          </h2>
          <p className="text-sm tabular-nums" role="status">
            <span className="font-semibold">{formatMinutes(result.totalMinutes)}</span> <span className="text-ink-3">of {formatMinutes(budget)}</span>{result.items.length > 0 && <span className="sys-chip ml-3">+{result.items.reduce((n, it) => n + it.minutes, 0)} XP</span>}
          </p>
        </div>
        <div className="mt-3 space-y-3">
          {result.gaps.map((g) => (
            <div key={g.topic} className="bg-amber-wash p-5">
              <p className="flex items-center gap-2 font-semibold">
                <span className="gold-chip"><AlertTriangle size={11} aria-hidden /> Content gap</span> {g.topic}
              </p>
              <p className="mt-1 text-ink-2">{g.message}</p>
              {g.diagnostic && (
                <div className="mt-3">
                  <p className="font-medium">Diagnostic question</p>
                  <p className="text-ink-2">{g.diagnostic}</p>
                </div>
              )}
              {g.outline && (
                <div className="mt-3">
                  <p className="font-medium">
                    Suggested outline <span className="tag ml-1">Unsourced suggestion</span>
                  </p>
                  <ol className="mt-1 list-decimal pl-5 text-ink-2">
                    {g.outline.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ol>
                </div>
              )}
              <Link className="btn btn-sm mt-3" to={`/settings?addResource=${encodeURIComponent(g.topic)}#resources`}>
                <Plus size={13} aria-hidden /> Add resource for {g.topic}
              </Link>
            </div>
          ))}
          {result.blocked.length > 0 && (
            <div className="inset p-5">
              <p className="font-semibold">Prerequisites first</p>
              <ul className="mt-1 space-y-2">
                {result.blocked.map((b) => (
                  <li key={b.topic + b.prereq} className="flex flex-wrap items-center gap-2">
                    <span className="flex-1 text-ink-2">
                      <strong className="font-medium text-ink">{b.topic}</strong> builds on {b.prereq}: {b.done} of {b.needed} tasks done. {b.why}
                    </span>
                    <button className="btn btn-sm" onClick={() => setTopics((t) => [...new Set([...t, b.prereq])])}>
                      Practise {b.prereq}
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => app.actions.updateProfile({ waivers: { ...(profile?.waivers ?? {}), [b.prereq]: true } })}>
                      I know this: waive
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.items.length === 0 && result.gaps.length === 0 && (
            <Empty bare title="Nothing fits this budget">
              {result.noFit ? (
                <>
                  The shortest valid task is <strong>{titleLines(taskById.get(result.noFit.taskId)?.title ?? '').head}</strong> ({result.noFit.minutes} min). It needs {result.noFit.extra} more minutes. Tasks are never split without a real chapter boundary.
                </>
              ) : (
                'Everything in these topics is done and no rematches are due.'
              )}
            </Empty>
          )}
          {result.items.length > 0 && (
            <ol className="grid gap-3">
              {result.items.map((it) => {
                const t = taskById.get(it.taskId)!
                const isPinned = pinned.includes(it.taskId)
                return (
                  <li key={it.taskId} className="quest trial" data-kind={t.kind}>
                    <div className="quest-gate">
                      <GatePicture look={it.reviewId ? 'rematch' : t.kind} />
                      <p className="quest-gain"><span>+{it.minutes} XP</span></p>
                    </div>
                    <div className="quest-body">
                      <div className="min-w-0">
                        <Link to={`/practice/${t.id}${it.reviewId ? `?review=${encodeURIComponent(it.reviewId)}` : ''}`} className="quest-title !mt-0 block hover:underline">
                          {t.problemSlug ? problemName(t) : titleLines(t.title).head}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-3">
                          <span className={it.bucket === 'retry' || it.bucket === 'recall' ? 'gold-chip' : 'tag'}>{bucketLabel(it.bucket)}</span>
                          <span className="tabular-nums">{formatMinutes(it.minutes)}</span>
                          <span>· {t.topic}</span>
                          {t.origin === 'supplemental' && <span className="tag">Supplemental</span>}
                        </div>
                        {t.stopAt && t.kind === 'lesson' && <p className="text-sm text-ink-2">{t.stopAt.replace('\n', ' · ')}</p>}
                        <p className="mt-1 text-sm text-ink-2">{it.reason}</p>
                        {why === it.taskId && (
                          <div className="mt-2 rounded-md bg-sunk px-4 py-3 text-sm text-ink-2">
                            <p>
                              <strong>Bucket:</strong> {bucketLabel(it.bucket)}. Order: pinned, due retries, recall checks, unfinished work, weak areas, then new material in plan order.
                            </p>
                            <p className="mt-1">
                              <strong>Fit:</strong> {it.minutes} min of the {budget} min budget. Alternatives that fit this slot: {it.alternatives.length ? it.alternatives.map((a) => titleLines(taskById.get(a)?.title ?? a).head).join(', ') : 'none in this topic'}.
                            </p>
                          </div>
                        )}
                      </div>
                    <div className="mt-3 -ml-2 flex flex-wrap gap-1">
                      <button className="btn btn-ghost btn-sm" onClick={() => setExcluded((e) => [...e, it.taskId])} disabled={isPinned}>
                        <SkipForward size={13} aria-hidden /> Skip
                      </button>
                      <button className="btn btn-ghost btn-sm" disabled={isPinned || it.alternatives.length === 0} onClick={() => setExcluded((e) => [...e, it.taskId])} title={it.alternatives.length ? `Replace with ${titleLines(taskById.get(it.alternatives[0])?.title ?? '').head}` : 'No alternative fits'}>
                        <Replace size={13} aria-hidden /> Replace
                      </button>
                      <button className="btn btn-ghost btn-sm" aria-pressed={isPinned} onClick={() => setPinned((p) => (isPinned ? p.filter((x) => x !== it.taskId) : [...p, it.taskId]))}>
                        {isPinned ? <PinOff size={13} aria-hidden /> : <Pin size={13} aria-hidden />} {isPinned ? 'Unpin' : 'Pin'}
                      </button>
                      <button className="btn btn-ghost btn-sm" aria-expanded={why === it.taskId} onClick={() => setWhy(why === it.taskId ? null : it.taskId)}>
                        <HelpCircle size={13} aria-hidden /> Why this?
                      </button>
                    </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {excluded.length > 0 && (
              <button className="btn btn-ghost btn-sm" onClick={() => setExcluded([])}>
                <Ban size={13} aria-hidden /> Restore {excluded.length} skipped
              </button>
            )}
            {result.items.length > 0 && (
              <button className="btn btn-sm" onClick={() => setAddToday(true)}>
                Add to today's quests…
              </button>
            )}
            <span className="text-xs text-ink-3">Suggestions never change your plan unless you confirm a preview.</span>
          </div>
        </div>
      </section>
      {addToday && <AddToToday ids={result.items.map((i) => i.taskId).filter((id) => taskById.get(id)?.origin !== 'supplemental')} onClose={() => setAddToday(false)} />}
    </div>
  )
}

function AddToToday({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const { actions, today, schedule, taskById, plan } = useApp()
  const scheduledIds = ids.filter((id) => schedule?.dateOf.has(id) && schedule.dateOf.get(id) !== today)
  const unscheduled = ids.filter((id) => !schedule?.dateOf.has(id))
  const diff = useProposal(scheduledIds.length ? { moves: { taskIds: scheduledIds, to: today } } : null)
  const todayIds = schedule?.byDate.get(today) ?? []
  const oldMin = todayIds.reduce((s, id) => s + (taskById.get(id)?.minutes ?? 0), 0)
  const newMin = oldMin + scheduledIds.reduce((s, id) => s + (taskById.get(id)?.minutes ?? 0), 0)
  return (
    <Dialog
      open
      onClose={onClose}
      wide
      title="Add to today's quests"
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={!scheduledIds.length} onClick={async () => (await actions.moveTasks(scheduledIds, today)) && onClose()}>
            Confirm and move {scheduledIds.length}
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-2">
        Today goes from <strong className="tabular-nums">{formatMinutes(oldMin)}</strong> to <strong className="tabular-nums">{formatMinutes(newMin)}</strong> against your {formatMinutes(plan?.dailyMinutes ?? 0)} budget.
      </p>
      {unscheduled.length > 0 && <p className="mt-2 text-sm text-ink-3">{unscheduled.length} suggested task(s) are not part of this plan and stay as optional practice.</p>}
      {diff && (
        <div className="mt-4">
          <DiffView diff={diff} limit={8} />
        </div>
      )}
    </Dialog>
  )
}

type LibFilter = 'fresh' | 'assisted' | 'due' | 'independent'

function Library() {
  const { tasks, states, attempts, reviews, today, profile } = useApp()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const topic = params.get('topic') ?? ''
  const [mode, setMode] = useState<PracticeMode | ''>('')
  const [kind, setKind] = useState<'' | Task['kind'] | 'supplemental'>('')
  const [dur, setDur] = useState<'' | '15' | '30' | '60' | 'long'>('')
  const [flags, setFlags] = useState<LibFilter[]>([])
  const [limit, setLimit] = useState(50)
  const latest = useMemo(() => {
    const m = new Map<string, (typeof attempts)[number]>()
    for (const a of attempts) m.set(a.problemId, a)
    return m
  }, [attempts])
  const dueTasks = new Set(reviews.filter((r) => r.state === 'open' && r.dueDate <= today).map((r) => r.taskId))
  const ql = q.trim().toLowerCase()
  const list = tasks.filter((t) => {
    if (topic && t.topic !== topic) return false
    if (mode && practiceModeOf(t) !== mode) return false
    if (kind === 'supplemental' ? t.origin !== 'supplemental' : kind && t.kind !== kind) return false
    if (dur === '15' && t.minutes > 15) return false
    if (dur === '30' && t.minutes > 30) return false
    if (dur === '60' && t.minutes > 60) return false
    if (dur === 'long' && t.minutes <= 60) return false
    const key = t.problemSlug ?? t.id
    const la = latest.get(key)
    if (flags.includes('fresh') && (la || (states[t.id]?.status ?? 'todo') !== 'todo')) return false
    if (flags.includes('assisted') && !(la && la.result !== 'independent')) return false
    if (flags.includes('independent') && !(la && la.result === 'independent')) return false
    if (flags.includes('due') && !dueTasks.has(t.id)) return false
    if (ql) {
      const hay = [t.title, t.topic, t.pattern, t.weekFocus, t.stopAt, t.problemSlug].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(ql)) return false
    }
    return true
  })
  const setTopic = (v: string) => {
    const p = new URLSearchParams(params)
    p.set('tab', 'library')
    if (v) p.set('topic', v)
    else p.delete('topic')
    setParams(p, { replace: true })
  }
  const topicAttempts = topic ? [...latest.values()].filter((a) => tasks.find((t) => t.id === a.taskId)?.topic === topic) : []
  return (
    <div className="panel mt-3">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,2fr)_repeat(4,minmax(0,1fr))]">
        <div className="relative">
          <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <label htmlFor="lib-q" className="sr-only">
            Search exercises
          </label>
          <input id="lib-q" className="field !pl-9" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select aria-label="Topic" className="field" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">All topics</option>
          {[...new Set(tasks.map((t) => t.topic))].sort().map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Practice mode" className="field" value={mode} onChange={(e) => setMode(e.target.value as PracticeMode | '')}>
          <option value="">Any mode</option>
          <option value="coding">Coding</option>
          <option value="recall">Concept recall</option>
          <option value="design">System design</option>
          <option value="project">Project work</option>
          <option value="lesson">Lesson</option>
        </select>
        <select aria-label="Resource type" className="field" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="">Any type</option>
          <option value="practice">Practice</option>
          <option value="lesson">Lesson</option>
          <option value="build">Build</option>
          <option value="supplemental">Supplemental only</option>
        </select>
        <select aria-label="Duration" className="field" value={dur} onChange={(e) => setDur(e.target.value as typeof dur)}>
          <option value="">Any length</option>
          <option value="15">15 min or less</option>
          <option value="30">30 min or less</option>
          <option value="60">60 min or less</option>
          <option value="long">Over 60 min</option>
        </select>
        <div className="flex flex-wrap gap-1.5 sm:col-span-2 lg:col-span-5">
          {(
            [
              ['fresh', 'Fresh'],
              ['assisted', 'Previously assisted'],
              ['due', 'Due for a rematch'],
              ['independent', 'Solved independently'],
            ] as [LibFilter, string][]
          ).map(([f, l]) => (
            <button key={f} type="button" className="chip" aria-pressed={flags.includes(f)} onClick={() => setFlags((s) => (s.includes(f) ? s.filter((x) => x !== f) : [...s, f]))}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {topic && (
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 inset px-5 py-3 text-sm">
          <span>
            <span className="text-ink-3">Your rating for {topic}: </span>
            <strong className="font-medium capitalize">{profile?.levels?.[topic] ?? 'not set'}</strong>
          </span>
          <span>
            <span className="text-ink-3">Recorded: </span>
            {topicAttempts.length ? `${topicAttempts.filter((a) => a.result === 'independent').length} of ${topicAttempts.length} problems independent (latest attempt)` : 'No attempts yet'}
          </span>
        </div>
      )}
      <p className="mt-2 text-sm text-ink-3" role="status">
        {list.length} exercise{list.length === 1 ? '' : 's'}
      </p>
      {list.length === 0 ? (
        <Empty bare title="No exercises match">Clear a filter or search for a different skill.</Empty>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Exercise</th>
                <th>Topic</th>
                <th className="num">Time</th>
                <th className="num">XP</th>
                <th>Status</th>
                <th>Last outcome</th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map((t) => {
                const la = latest.get(t.problemSlug ?? t.id)
                return (
                  <tr key={t.id}>
                    <td className="max-w-md">
                      <Link to={`/practice/${t.id}`} className="font-medium hover:underline">
                        {t.problemSlug ? problemName(t) : titleLines(t.title).head}
                      </Link>
                      <div className="text-sm text-ink-3">
                        {t.origin === 'supplemental' ? 'Supplemental' : t.origin === 'custom' ? 'Your resource' : `Workbook day ${t.day}`} · {t.kind}
                        {taskSubtopic(t) ? ` · ${taskSubtopic(t)}` : ''}
                      </div>
                    </td>
                    <td className="text-ink-2">{t.topic}</td>
                    <td className="num">{t.minutes} min</td>
                    <td className="num font-semibold text-sys-ink">+{taskXp(t)}</td>
                    <td>
                      <StatusBadge status={states[t.id]?.status ?? 'todo'} />
                    </td>
                    <td className="text-ink-2">{la ? `${RESULT_LABEL[la.result]} · ${formatDate(la.localDate, 'weekday')}` : <span className="text-ink-3">—</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {list.length > limit && (
        <button className="btn mt-3" onClick={() => setLimit((l) => l + 100)}>
          <ChevronDown size={14} aria-hidden /> Show more ({list.length - limit} left)
        </button>
      )}
    </div>
  )
}
