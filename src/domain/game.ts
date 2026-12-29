import type { Attempt, BlockKind, Review, Task, TaskState } from './types'
import type { StageId } from './power'

// The game laid over the plan: ranks from levels, and six stats that each count one real thing.
// Like XP, all of it is worked out from saved history. Nothing here is stored or made up.

export type RankId = 'E' | 'D' | 'C' | 'B' | 'A' | 'S'
export interface Rank {
  id: RankId
  /** Level that earns it. */
  level: number
}
export const RANKS: readonly Rank[] = [
  { id: 'E', level: 1 },
  { id: 'D', level: 10 },
  { id: 'C', level: 20 },
  { id: 'B', level: 30 },
  { id: 'A', level: 40 },
  { id: 'S', level: 50 },
]
export const rankFor = (level: number): Rank => RANKS.findLast((r) => level >= r.level) ?? RANKS[0]
export const nextRank = (level: number): Rank | undefined => RANKS.find((r) => r.level > level)

export type StatId = 'power' | 'insight' | 'craft' | 'mastery' | 'recall' | 'grit'
export interface Stat {
  id: StatId
  name: string
  /** What one point of it stands for. */
  counts: string
  value: number
  /** How many there are to earn in the plan, where that is known. */
  of?: number
}

/** Which stat a finished task raises. */
export const STAT_OF: Record<BlockKind, StatId> = { practice: 'power', lesson: 'insight', build: 'craft' }
export const STAT_NAME: Record<StatId, string> = { power: 'Power', insight: 'Insight', craft: 'Craft', mastery: 'Mastery', recall: 'Recall', grit: 'Grit' }

export function statsFrom(input: {
  planTasks: Pick<Task, 'id' | 'kind'>[]
  taskById: Map<string, Pick<Task, 'kind'>>
  states: Record<string, Pick<TaskState, 'status'> | undefined>
  reviews: Pick<Review, 'state'>[]
  attempts: Pick<Attempt, 'problemId' | 'result'>[]
  longestStreak: number
}): Stat[] {
  const done: Record<BlockKind, number> = { practice: 0, lesson: 0, build: 0 }
  const all: Record<BlockKind, number> = { practice: 0, lesson: 0, build: 0 }
  for (const t of input.planTasks) all[t.kind]++
  for (const [id, s] of Object.entries(input.states)) {
    const kind = s?.status === 'done' ? input.taskById.get(id)?.kind : undefined
    if (kind) done[kind]++
  }
  return [
    { id: 'power', name: 'Power', counts: 'practice tasks finished', value: done.practice, of: all.practice },
    { id: 'insight', name: 'Insight', counts: 'lessons finished', value: done.lesson, of: all.lesson },
    { id: 'craft', name: 'Craft', counts: 'builds finished', value: done.build, of: all.build },
    { id: 'mastery', name: 'Mastery', counts: 'solved without help', value: new Set(input.attempts.filter((a) => a.result === 'independent').map((a) => a.problemId)).size },
    { id: 'recall', name: 'Recall', counts: 'rematches won', value: input.reviews.filter((r) => r.state === 'resolved').length },
    { id: 'grit', name: 'Grit', counts: 'longest streak, in days', value: input.longestStreak },
  ]
}

export type WeaponId = 'shortblade' | 'dagger' | 'longsword' | 'glaive' | 'greatsword' | 'riftscythe'
export interface Weapon {
  id: WeaponId
  name: string
  /** Level that earns it. The last one is earned by beating every boss instead. */
  level?: number
  /** The outfit that carries it. */
  stage?: StageId
}
export const WEAPONS: readonly Weapon[] = [
  { id: 'shortblade', name: 'Short blade', level: 1, stage: 1 },
  { id: 'dagger', name: 'Twin daggers', level: 10, stage: 2 },
  { id: 'longsword', name: 'Longsword', level: 25, stage: 3 },
  { id: 'glaive', name: 'Glaive', level: 40 },
  { id: 'greatsword', name: 'Greatsword', level: 50, stage: 4 },
  { id: 'riftscythe', name: 'Rift scythe' },
]
export const weaponOf = (stage: StageId): Weapon => WEAPONS.find((w) => w.stage === stage)!
export const ownsWeapon = (w: Weapon, level: number, bosses: { beaten: number; total: number }) => (w.level ? level >= w.level : bosses.total > 0 && bosses.beaten === bosses.total)
