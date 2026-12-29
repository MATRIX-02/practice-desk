import type { Attempt, Task, TaskState } from './types'

// XP, levels and the streak aura. Everything here is worked out from saved history, so there is
// nothing extra to store, and undoing a task takes its XP back.

export const XP_FULL_DAY = 20
export const XP_SOLVED_ALONE = 10

/** One XP per planned minute of a finished task. */
export const taskXp = (task: Pick<Task, 'minutes'>) => task.minutes

export function totalXp(
  taskById: Map<string, Pick<Task, 'minutes'>>,
  states: Record<string, TaskState | undefined>,
  attempts: Pick<Attempt, 'result' | 'problemId'>[],
  fullDays: number,
): number {
  let xp = fullDays * XP_FULL_DAY
  for (const [id, s] of Object.entries(states)) if (s?.status === 'done') xp += taskById.get(id)?.minutes ?? 0
  // Solving the same problem again is practice, not a second reward.
  return xp + new Set(attempts.filter((a) => a.result === 'independent').map((a) => a.problemId)).size * XP_SOLVED_ALONE
}

/** XP needed to leave a level: 100 for level 1, then 20 more each time. */
const xpForLevel = (level: number) => 100 + 20 * (level - 1)
/** Total XP at which a level begins. */
export const xpAtLevel = (level: number) => 100 * (level - 1) + 10 * (level - 1) * (level - 2)

export interface LevelInfo {
  level: number
  /** XP earned inside this level. */
  into: number
  /** XP this level takes. */
  need: number
}

export function levelFor(xp: number): LevelInfo {
  let level = 1
  while (xp >= xpAtLevel(level + 1)) level++
  return { level, into: xp - xpAtLevel(level), need: xpForLevel(level) }
}

export type StageId = 1 | 2 | 3 | 4
export interface Stage {
  id: StageId
  name: string
  /** Level that unlocks this outfit. */
  level: number
}
export const STAGES: readonly Stage[] = [
  { id: 1, name: 'Drifter', level: 1 },
  { id: 2, name: 'Runner', level: 10 },
  { id: 3, name: 'Vanguard', level: 25 },
  { id: 4, name: 'Ascendant', level: 50 },
]
export const stageFor = (level: number): Stage => STAGES.findLast((s) => level >= s.level) ?? STAGES[0]
export const nextStage = (level: number): Stage | undefined => STAGES.find((s) => s.level > level)

export type AuraId = 'none' | 'spark' | 'flame' | 'gold' | 'blue' | 'storm'
export interface AuraTier {
  id: AuraId
  name: string
  /** Streak length that lights it. */
  from: number
}
export const AURAS: readonly AuraTier[] = [
  { id: 'none', name: 'No aura', from: 0 },
  { id: 'spark', name: 'Spark', from: 1 },
  { id: 'flame', name: 'Flame', from: 3 },
  { id: 'gold', name: 'Gold', from: 7 },
  { id: 'blue', name: 'Blue', from: 14 },
  { id: 'storm', name: 'Storm', from: 30 },
]
export const auraFor = (streak: number): AuraTier => AURAS.findLast((a) => streak >= a.from) ?? AURAS[0]
export const nextAura = (streak: number): AuraTier | undefined => AURAS.find((a) => a.from > streak)
