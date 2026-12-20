export interface SourceFile { path: string; content: string }
export interface Repository { full_name: string; default_branch: string; private: boolean }
export interface Commit { sha: string; commit: { message: string; tree: { sha: string } }; files?: { filename: string }[] }
export interface Change extends SourceFile { before?: string; mode: string }
export interface Preview { repo: string; branch: string; head: string; base: string; changes: Change[] }
export const maxBytes = 100_000
export const size = (text: string) => new TextEncoder().encode(text).length

export function checkFiles(files: SourceFile[], max = 12) {
  if (!files.length || files.length > max) throw new Error('Select between 1 and ' + max + ' files.')
  for (const { path, content } of files) {
    if (!path.trim() || path.trim() !== path || path.length > 240 || /[\\\x00-\x1f]/.test(path) ||
        path.split('/').some(s => !s || s === '.' || s === '..' || /^\.git$/i.test(s))) throw new Error('Use a relative file path such as src/Main.java.')
    if (/^(\.github\/workflows\/)|(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|id_rsa|.*\.(?:key|pem|p12))$/i.test(path) ||
      /github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[a-zA-Z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(content)) {
      throw new Error('A file appears to contain credentials or workflow configuration. Remove it from this commit.')
    }
    if (content.includes('\0') || size(content) > maxBytes) throw new Error('Use UTF-8 text files up to 100 KB each.')
    if (files.some(f => f.path.startsWith(path + '/'))) throw new Error('A path cannot be both a file and a folder.')
  }
  if (new Set(files.map(f => f.path)).size !== files.length) throw new Error('Choose unique file paths.')
}

const encode = encodeURIComponent
const refPath = (branch: string) => branch.split('/').map(encode).join('/')
export function github(token: string) {
  async function request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
    const response = await fetch('https://api.github.com' + path, {
      method, cache: 'no-store', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(30_000),
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...(data ? { 'Content-Type': 'application/json' } : {}) },
      body: data ? JSON.stringify(data) : undefined,
    })
    if (!response.ok) {
      const reasons: Record<number, string> = {
        401: 'Reconnect with a valid, unexpired token.',
        403: 'Check repository permissions, branch rules and API limits.',
        404: 'Repository, branch or commit unavailable. Check access.',
        409: 'Check the current branch. Empty repositories need an initial commit on GitHub.',
        422: 'GitHub rejected the change. Check branch protection and refresh the preview.',
        429: 'GitHub rate limit reached. Try again later.',
      }
      throw Object.assign(new Error(reasons[response.status] || 'GitHub request failed (' + response.status + ').'), { status: response.status })
    }
    return response.json()
  }
  function root(repo: string) {
    if (!/^[\w-]+\/[\w.-]+$/.test(repo) || /\/\.{1,2}$/.test(repo)) throw new Error('Choose an owner/repository.')
    return '/repos/' + repo
  }
  const head = async (repo: string, branch: string) => {
    const ref = await request<{ object: { sha: string } }>(root(repo) + '/git/ref/heads/' + refPath(branch))
    return ref.object.sha
  }
  const commit = (repo: string, sha: string, page = 1) => request<Commit>(root(repo) + '/commits/' + encode(sha) + '?per_page=100&page=' + page)
  return {
    user: () => request<{ login: string }>('/user'),
    /** Repository details, or null when it does not exist (or is not visible to this token). */
    async getRepo(repo: string) {
      try {
        return await request<Repository & { html_url: string }>(root(repo))
      } catch (e) {
        if ((e as { status?: number }).status === 404) return null
        throw e
      }
    },
    /** Create a repository on the signed-in account, with an initial README so commits can build on it. */
    createRepo: (name: string, description: string, isPrivate = false) =>
      request<Repository & { html_url: string }>('/user/repos', 'POST', { name, description, private: isPrivate, auto_init: true }),
    /** Every file path on a branch (used to rebuild the README index). */
    async paths(repo: string, branch: string) {
      const sha = await head(repo, branch)
      const commitTree = (await request<{ tree: { sha: string } }>(root(repo) + '/git/commits/' + sha)).tree.sha
      const tree = await request<{ tree: { path: string; type: string }[] }>(root(repo) + '/git/trees/' + commitTree + '?recursive=1')
      return tree.tree.filter((n) => n.type === 'blob').map((n) => n.path)
    },
    repos: (page: number) => request<Repository[]>('/user/repos?sort=pushed&per_page=100&page=' + page),
    branches: (repo: string, page: number) => request<{ name: string }[]>(root(repo) + '/branches?per_page=100&page=' + page),
    recent: (repo: string, branch: string) => request<Commit[]>(root(repo) + '/commits?sha=' + encode(branch) + '&per_page=20'),
    async details(repo: string, sha: string) {
      if (!/^[a-f0-9]{7,40}$/i.test(sha)) throw new Error('Enter a commit SHA of 7–40 characters.')
      const result = await commit(repo, sha)
      const files = [...(result.files ?? [])]
      for (let page = 2; page <= 30 && files.length === (page - 1) * 100; page++) {
        files.push(...((await commit(repo, result.sha, page)).files ?? []))
      }
      return { sha: result.sha, message: result.commit.message, files: files.map(f => f.filename) }
    },
    async preview(repo: string, branch: string, files: SourceFile[], max = 12): Promise<Preview> {
      checkFiles(files, max)
      const parent = await head(repo, branch)
      const dir = root(repo) + '/git'
      const base = (await request<{ tree: { sha: string } }>(dir + '/commits/' + parent)).tree.sha
      type Node = { path: string; mode: string; sha: string; size?: number }
      const tree = await request<{ truncated: boolean; tree: Node[] }>(dir + '/trees/' + base + '?recursive=1')
      if (tree.truncated) throw new Error('This repository is too large for a safe preview. Use a smaller repository.')
      const nodes = new Map(tree.tree.map(n => [n.path, n]))
      const changes: Change[] = []
      for (const file of files) {
        const old = nodes.get(file.path)
        const parts = file.path.split('/')
        for (let i = 1; i < parts.length; i++) {
          const folder = nodes.get(parts.slice(0, i).join('/'))
          if (folder && folder.mode !== '040000') throw new Error('A file already occupies a parent directory.')
        }
        let before: string | undefined
        if (old) {
          if (!['100644', '100755'].includes(old.mode) || (old.size ?? 0) > maxBytes) throw new Error('Cannot replace this path. Choose a small, regular text file.')
          const blob = await request<{ content: string }>(dir + '/blobs/' + old.sha)
          before = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(atob(blob.content), c => c.charCodeAt(0)))
          if (before.includes('\0')) throw new Error('Cannot replace binary files.')
        }
        if (before !== file.content) changes.push({ ...file, before, mode: old?.mode ?? '100644' })
      }
      if (!changes.length) throw new Error('All selected files already match this branch.')
      return { repo, branch, head: parent, base, changes }
    },
    async publish(preview: Preview, message: string, max = 12) {
      const { repo, branch, changes, base } = preview
      checkFiles(changes, max)
      if (!message.trim() || !base) throw new Error('Review files and enter a commit message.')
      if (await head(repo, branch) !== preview.head) throw new Error('The branch changed. Preview the latest version before committing.')
      const dir = root(repo) + '/git'
      const tree = await request<{ sha: string }>(dir + '/trees', 'POST', {
        base_tree: base, tree: changes.map(({ path, mode, content }) => ({ path, type: 'blob', mode, content })),
      })
      const created = await request<{ sha: string }>(dir + '/commits', 'POST', { message: message.trim(), tree: tree.sha, parents: [preview.head] })
      await request(dir + '/refs/heads/' + refPath(branch), 'PATCH', { sha: created.sha, force: false })
      return { sha: created.sha, message: message.trim(), files: changes.map(c => c.path) }
    },
  }
}
