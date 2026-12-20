import { beforeEach, describe, expect, it } from 'vitest'
import { githubAuthMessage, scopeFor, tokenStore } from './githubAuth'

const oauth = 'gho_' + 'a'.repeat(36)
const pat = 'github_pat_' + 'B'.repeat(40)

describe('GitHub token store', () => {
  beforeEach(() => localStorage.clear())

  it('remembers a token per account on this device and forgets it on disconnect', () => {
    tokenStore.save('u1', { token: oauth, source: 'oauth', access: 'public' })
    expect(tokenStore.load('u1')).toMatchObject({ token: oauth, source: 'oauth', access: 'public' })
    expect(tokenStore.load('u2')).toBeNull()
    tokenStore.clear('u1')
    expect(tokenStore.load('u1')).toBeNull()
  })

  it('clears every remembered token on sign-out', () => {
    tokenStore.save('u1', { token: oauth, source: 'oauth' })
    tokenStore.save('u2', { token: pat, source: 'pat' })
    localStorage.setItem('pd:theme', 'dark')
    tokenStore.clearAll()
    expect(tokenStore.load('u1')).toBeNull()
    expect(tokenStore.load('u2')).toBeNull()
    expect(localStorage.getItem('pd:theme')).toBe('dark')
  })

  it('ignores anything that is not a GitHub token', () => {
    tokenStore.save('u1', { token: 'not-a-token', source: 'pat' })
    expect(tokenStore.load('u1')).toBeNull()
    localStorage.setItem('pd:github:u1', '{"token":"x","source":"oauth"}')
    expect(tokenStore.load('u1')).toBeNull()
  })
})

describe('GitHub connection helpers', () => {
  it('asks for the narrowest scope that fits the chosen access', () => {
    expect(scopeFor('public')).toBe('public_repo')
    expect(scopeFor('all')).toBe('repo')
  })

  it('explains setup and account problems in plain language', () => {
    expect(githubAuthMessage({ code: 'auth/operation-not-allowed' })).toMatch(/README → GitHub connection/)
    expect(githubAuthMessage({ code: 'auth/credential-already-in-use' })).toMatch(/different Practice Desk account/)
    expect(githubAuthMessage({ code: 'auth/popup-blocked' })).toMatch(/Allow pop-ups/)
  })
})
