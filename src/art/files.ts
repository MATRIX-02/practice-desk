import type { BlockKind } from '../domain/types'
import type { StageId } from '../domain/power'
import type { WeaponId } from '../domain/game'
import type { MilestoneId } from '../domain/topics'
import type { Eye } from './living'
import type { Picture } from './LivingPicture'
import EYES from './eyes.json'

// Every picture in the app, by name. Only the addresses are bundled: a picture is downloaded when it is first shown.
// A name ending in "-s" is the same picture at a smaller size; "-map" says where it moves; "-smile" is the same mouth, smiling. How they were made: README, "The art".

const FILES = import.meta.glob<string>('../assets/art/*.webp', { eager: true, query: '?url', import: 'default' })
const file = (name: string): string | undefined => FILES[`../assets/art/${name}.webp`]
/** Where each smile lies in its painting: left, top, width and height, as fractions. */
export const SMILES: Record<string, readonly [number, number, number, number]> = {
  'hunter-1': [0.44591, 0.26028, 0.11058, 0.04276],
  'hunter-2': [0.40986, 0.19572, 0.12981, 0.06743],
  'hunter-3': [0.35637, 0.20518, 0.12981, 0.06743],
  'hunter-4': [0.48077, 0.23602, 0.11058, 0.04276],
}
const picture = (name: string): Picture => ({ full: file(name)!, small: file(`${name}-s`) ?? file(name)!, map: file(`${name}-map`), eyes: (EYES as Record<string, Eye[]>)[name], smile: SMILES[name] && { src: file(`${name}-smile`)!, at: SMILES[name] } })
const cache = new Map<string, Picture>()
const get = (name: string) => {
  if (!cache.has(name)) cache.set(name, picture(name))
  return cache.get(name)!
}

/** The painting at the head of each part of the app. */
export type Place = 'quests' | 'tower' | 'bosses' | 'training' | 'rematches' | 'status' | 'log' | 'settings' | 'gate' | 'setup'
/** What a gate looks like: one for each kind of work, one for problems that come back, and one already cleared. */
export type GateLook = BlockKind | 'rematch' | 'clear'

export const sceneArt = (place: Place) => get(`scene-${place}`)
export const hunterArt = (stage: StageId) => get(`hunter-${stage}`)
/** The hunter on the sign-in screens, before anyone has a rank. */
export const posterArt = () => get('poster')
export const gateArt = (look: GateLook) => get(`gate-${look}`)
export const faceArt = (stage: StageId) => file(`face-${stage}`)!
export const bossArt = (id: MilestoneId) => file(`boss-${id}`)!
export const weaponArt = (id: WeaponId) => file(`weapon-${id}`)!
