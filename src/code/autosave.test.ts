import { describe, expect, it, vi } from 'vitest'
import { folderFor, placeFiles, rootReadme, syncTask, taskReadme } from './autosave'
import { taskById } from '../test/fixtures'
import type { GitHubSyncPrefs } from '../domain/types'

const cd = taskById.get('d004-practice')!
const build = taskById.get('d004-build')!

describe('repository layout', () => {
  it('groups by topic (DSA by pattern) or by plan week and day', () => {
    expect(folderFor(cd, 'topic')).toBe('dsa/hashing/contains-duplicate')
    expect(folderFor(build, 'topic')).toMatch(/^java\/day-004-use-hashset-add-to-detect-repeats/)
    expect(folderFor(cd, 'week')).toBe('week-01/day-004-contains-duplicate')
    expect(folderFor(build, 'week')).toMatch(/^week-01\/day-004-use-hashset/)
  })

  it('places files inside the task folder without repeating the task name, skipping empty files', () => {
    const files = placeFiles('dsa/hashing/contains-duplicate', [
      { path: 'contains-duplicate/Solution.java', content: 'class Solution {}' },
      { path: 'Notes.txt', content: '   ' },
    ], cd)
    expect(files).toEqual([{ path: 'dsa/hashing/contains-duplicate/Solution.java', content: 'class Solution {}\n' }])
  })

  it('writes a task README and an index README', () => {
    const readme = taskReadme(cd, { status: 'done', notes: 'Use a HashSet.' }, [], '2026-12-24', [{ path: 'dsa/hashing/contains-duplicate/Solution.java', content: '' }])
    expect(readme).toContain('# Contains Duplicate')
    expect(readme).toContain('https://leetcode.com/problems/contains-duplicate/')
    expect(readme).toContain('Use a HashSet.')
    const index = rootReadme('me/dsa-practice', ['dsa/hashing/contains-duplicate/README.md', 'java/day-004-use-hashset/README.md', 'README.md'], 'topic')
    expect(index).toContain('## Dsa')
    expect(index).toContain('[Hashing / Contains duplicate](./dsa/hashing/contains-duplicate)')
    expect(index).toContain('2 tasks so far')
  })
})

describe('syncTask', () => {
  const prefs: GitHubSyncPrefs = { enabled: true, repo: 'me/dsa-practice', layout: 'topic' }
  const files = [{ path: 'contains-duplicate/Solution.java', content: 'class Solution {}' }]

  it('commits code, the task README and the index in one commit', async () => {
    const client = {
      getRepo: vi.fn().mockResolvedValue({ default_branch: 'main' }),
      paths: vi.fn().mockResolvedValue(['README.md']),
      preview: vi.fn().mockImplementation(async (_r: string, _b: string, f: unknown[]) => ({ changes: f })),
      publish: vi.fn().mockResolvedValue({ sha: 'abc1234def', files: ['x'] }),
    }
    const r = await syncTask({ client: client as never, prefs, task: cd, files, state: undefined, attempts: [], today: '2026-12-24' })
    const sent = client.preview.mock.calls[0][2].map((f: { path: string }) => f.path)
    expect(sent).toEqual(['dsa/hashing/contains-duplicate/Solution.java', 'dsa/hashing/contains-duplicate/README.md', 'README.md'])
    expect(client.publish.mock.calls[0][1]).toBe('Day 4: Contains Duplicate')
    expect(r).toMatchObject({ status: 'committed', url: 'https://github.com/me/dsa-practice/commit/abc1234def' })
  })

  it('reports "unchanged" instead of making an empty commit', async () => {
    const client = {
      getRepo: vi.fn().mockResolvedValue({ default_branch: 'main' }),
      paths: vi.fn().mockResolvedValue([]),
      preview: vi.fn().mockRejectedValue(new Error('All selected files already match this branch.')),
      publish: vi.fn(),
    }
    const r = await syncTask({ client: client as never, prefs, task: cd, files, state: undefined, attempts: [], today: '2026-12-24' })
    expect(r.status).toBe('unchanged')
    expect(client.publish).not.toHaveBeenCalled()
  })

  it('explains a missing repository', async () => {
    const client = { getRepo: vi.fn().mockResolvedValue(null) }
    await expect(syncTask({ client: client as never, prefs, task: cd, files, state: undefined, attempts: [], today: '2026-12-24' })).rejects.toThrow(/no longer available/)
  })
})
