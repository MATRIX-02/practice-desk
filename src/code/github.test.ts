import { afterEach, expect, it, vi } from 'vitest'
import { checkFiles, github } from './github'

afterEach(() => vi.unstubAllGlobals())
it('rejects secrets and unsafe paths', () => {
  for (const path of ['../file', 'a/../b', '/file', '.env', 'src/.git/config', 'secret.pem']) {
    expect(() => checkFiles([{ path, content: 'code' }])).toThrow()
  }
})
it('previews existing files, preserves other files and refuses to publish over a changed head', async () => {
  const api = github('token')
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  const respond = (data: unknown) => fetcher.mockResolvedValueOnce(Response.json(data))
  respond({ object: { sha: 'head' } })
  respond({ tree: { sha: 'base' } })
  respond({ tree: [{ path: 'a.java', mode: '100644', sha: 'file' }] })
  respond({ content: btoa('old') })
  const preview = await api.preview('me/repo', 'feature/code', [{ path: 'a.java', content: 'new' }])
  expect(preview.changes[0].before).toBe('old')
  respond({ object: { sha: 'modified' } })
  await expect(api.publish(preview, 'message')).rejects.toThrow('branch changed')
  expect(fetcher.mock.calls.every(([,req]) => req.method === 'GET')).toBe(true)
  respond({ object: { sha: 'head' } })
  respond({ sha: 'tree' })
  respond({ sha: 'newcommit' })
  respond({})
  await api.publish(preview, 'message')
  const [tree, commit, update] = fetcher.mock.calls.slice(-3).map(([, req]) => JSON.parse(req.body))
  expect(tree.base_tree).toBe('base')
  expect(commit.parents).toEqual(['head'])
  expect(update).toEqual({ sha: 'newcommit', force: false })
  expect(fetcher.mock.calls.at(-1)?.[0]).toContain('/refs/heads/feature/code')
})
