import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'

// Acceptance test 7: unauthenticated visitors and other users cannot touch private data,
// including nested documents; owners can. Runs against the Firestore emulator.

let env: RulesTestEnvironment
const A = 'user-a'
const B = 'user-b'

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-practice-desk',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})
afterAll(async () => env?.cleanup())

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', B), { timezone: 'Asia/Kolkata', onboarded: true })
    await setDoc(doc(db, 'users', B, 'plans', 'p1'), { mode: 'template', startDate: '2026-12-21' })
    await setDoc(doc(db, 'users', B, 'plans', 'p1', 'days', '2026-12-21'), { taskIds: ['d001-practice'], frozen: true })
    await setDoc(doc(db, 'users', B, 'tasks', 'd004-practice'), { status: 'revisit' })
    await setDoc(doc(db, 'users', B, 'attempts', 'a1'), { taskId: 'd004-practice', problemId: 'contains-duplicate', result: 'hint', localDate: '2026-12-24' })
    await setDoc(doc(db, 'users', B, 'reviews', 'r1'), { taskId: 'd004-practice', stage: 'retry', dueDate: '2026-12-26', state: 'open' })
    await setDoc(doc(db, 'users', B, 'sessions', 's1'), { taskId: 'd004-practice', seconds: 600, localDate: '2026-12-24' })
    await setDoc(doc(db, 'users', B, 'topics', 't1'), { name: 'Rust' })
    await setDoc(doc(db, 'users', B, 'resources', 'r1'), { title: 'x', topic: 'Rust', url: 'https://example.com', format: 'reading', boundary: 'Ch 1', minutes: 30, outcome: 'y' })
    await setDoc(doc(db, 'users', B, 'activity', '2026-12-24'), { seconds: 600 })
  })
})

const NESTED = [
  ['users', B],
  ['users', B, 'plans', 'p1'],
  ['users', B, 'plans', 'p1', 'days', '2026-12-21'],
  ['users', B, 'tasks', 'd004-practice'],
  ['users', B, 'attempts', 'a1'],
  ['users', B, 'reviews', 'r1'],
  ['users', B, 'sessions', 's1'],
  ['users', B, 'topics', 't1'],
  ['users', B, 'resources', 'r1'],
  ['users', B, 'activity', '2026-12-24'],
] as const

describe('unauthenticated visitor', () => {
  it('cannot read, list or write any private document', async () => {
    const db = env.unauthenticatedContext().firestore()
    for (const p of NESTED) {
      await assertFails(getDoc(doc(db, p[0], ...p.slice(1))))
      await assertFails(setDoc(doc(db, p[0], ...p.slice(1)), { status: 'done' }))
    }
    await assertFails(getDocs(collection(db, 'users')))
    await assertFails(getDocs(collection(db, 'users', B, 'tasks')))
  })
  it('cannot read anything outside users/ either', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'curriculum', 'engineering-40w-v1')))
  })
})

describe('user A against user B', () => {
  it('cannot read, list, update or delete B’s data, including nested documents', async () => {
    const db = env.authenticatedContext(A).firestore()
    for (const p of NESTED) {
      const ref = doc(db, p[0], ...p.slice(1))
      await assertFails(getDoc(ref))
      await assertFails(updateDoc(ref, { updatedAt: serverTimestamp() }))
      await assertFails(deleteDoc(ref))
    }
    for (const c of ['plans', 'tasks', 'attempts', 'reviews', 'sessions', 'topics', 'resources', 'activity']) await assertFails(getDocs(collection(db, 'users', B, c)))
    await assertFails(getDocs(collection(db, 'users', B, 'plans', 'p1', 'days')))
    await assertFails(getDocs(collection(db, 'users')))
  })
})

describe('owner access', () => {
  it('B can read, list and write their own documents', async () => {
    const db = env.authenticatedContext(B).firestore()
    for (const p of NESTED) await assertSucceeds(getDoc(doc(db, p[0], ...p.slice(1))))
    await assertSucceeds(getDocs(collection(db, 'users', B, 'tasks')))
    await assertSucceeds(getDocs(collection(db, 'users', B, 'plans', 'p1', 'days')))
    await assertSucceeds(setDoc(doc(db, 'users', B, 'tasks', 'd004-build'), { status: 'done', completedLocalDate: '2026-12-24', completedAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }))
    await assertSucceeds(setDoc(doc(db, 'users', B, 'attempts', 'a2'), { taskId: 'd004-practice', problemId: 'contains-duplicate', result: 'independent', localDate: '2026-12-26', createdAt: serverTimestamp() }))
    await assertSucceeds(setDoc(doc(db, 'users', B, 'reviews', 'r1'), { taskId: 'd004-practice', stage: 'retry', dueDate: '2026-12-26', state: 'resolved', resolvedLocalDate: '2026-12-26' }))
    await assertSucceeds(setDoc(doc(db, 'users', B, 'plans', 'p1', 'days', '2026-12-22'), { taskIds: ['d002-practice'], frozen: true }))
    await assertSucceeds(deleteDoc(doc(db, 'users', B, 'topics', 't1')))
  })
})

describe('field validation', () => {
  it('rejects unknown fields, bad statuses, bad dates and non-HTTPS links', async () => {
    const db = env.authenticatedContext(B).firestore()
    await assertFails(setDoc(doc(db, 'users', B, 'tasks', 'x'), { status: 'finished' }))
    await assertFails(setDoc(doc(db, 'users', B, 'tasks', 'x'), { status: 'done', isAdmin: true }))
    await assertFails(setDoc(doc(db, 'users', B, 'tasks', 'x'), { status: 'done', solutionUrl: 'http://insecure.example' }))
    await assertFails(setDoc(doc(db, 'users', B, 'tasks', 'x'), { status: 'done', completedLocalDate: '24/12/2026' }))
    await assertFails(setDoc(doc(db, 'users', B, 'plans', 'p2'), { mode: 'whatever', startDate: '2026-12-21' }))
    await assertFails(setDoc(doc(db, 'users', B, 'plans', 'p1', 'days', 'not-a-date'), { taskIds: [] }))
    await assertFails(setDoc(doc(db, 'users', B, 'resources', 'r2'), { title: 'x', topic: 'Rust', url: 'http://example.com', format: 'reading', boundary: 'Ch 1', minutes: 30, outcome: 'y' }))
    await assertSucceeds(setDoc(doc(db, 'users', B, 'resources', 'r3'), { title: 'Offline drill', topic: 'Rust', offline: true, format: 'offline', boundary: 'Exercises 1–3', minutes: 20, outcome: 'Sum three amounts' }))
  })
  it('attempts are append-only and need a server timestamp', async () => {
    const db = env.authenticatedContext(B).firestore()
    await assertFails(setDoc(doc(db, 'users', B, 'attempts', 'a3'), { taskId: 't', problemId: 'p', result: 'hint', localDate: '2026-12-24', createdAt: new Date('2020-01-01') }))
    await assertFails(updateDoc(doc(db, 'users', B, 'attempts', 'a1'), { result: 'independent' }))
    await assertFails(setDoc(doc(db, 'users', B, 'attempts', 'a4'), { taskId: 't', problemId: 'p', result: 'lucky', localDate: '2026-12-24', createdAt: serverTimestamp() }))
  })
})

describe('journal privacy', () => {
  it('only the owner can create or remove entries and cannot overwrite an existing entry', async () => {
    const owner = env.authenticatedContext(B).firestore()
    const other = env.authenticatedContext(A).firestore()
    const entry = doc(owner, 'users', B, 'journal', 'j1')
    const data = { kind: 'commit', taskId: 'task', title: 'A build', topic: 'Java', localDate: '2026-12-21', createdAt: serverTimestamp(), files: ['Main.java'] }
    await assertSucceeds(setDoc(entry, data))
    await assertFails(getDoc(doc(other, 'users', B, 'journal', 'j1')))
    await assertFails(setDoc(doc(other, 'users', B, 'journal', 'j2'), data))
    await assertFails(updateDoc(entry, { title: 'Overwritten' }))
    await assertFails(setDoc(doc(owner, 'users', B, 'journal', 'j2'), { ...data, token: 'forbidden' }))
    await assertSucceeds(deleteDoc(entry))
  })
})
