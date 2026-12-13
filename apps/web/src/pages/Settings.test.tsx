import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Settings } from './Settings.js'
import type { AutoDetectRoot, SecretSummary, SkillsRootState } from '../api/types.js'

function stubFetch(handler: (url: string, init?: RequestInit) => { status: number; body: unknown }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const { status, body } = handler(String(url), init)
      return { ok: status < 400, status, json: async () => body }
    })
  )
}

afterEach(() => vi.unstubAllGlobals())

function renderSettings() {
  return render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>
  )
}

const root: AutoDetectRoot = {
  id: 1,
  path: '/Users/dev/Projects',
  createdAt: '2026-01-01T00:00:00.000Z'
}

const secret: SecretSummary = {
  id: 1,
  refName: 'GITHUB_TOKEN',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z'
}

const defaultSkillsRoot: SkillsRootState = {
  path: '/Users/dev/.claude/skills',
  source: 'default',
  defaultPath: '/Users/dev/.claude/skills',
  exists: true
}

function defaultHandler(url: string) {
  if (url.includes('/settings/skills-root')) {
    return { status: 200, body: defaultSkillsRoot }
  }
  if (url.includes('/auto-detect-roots')) {
    return { status: 200, body: [root] }
  }
  if (url.includes('/secrets')) {
    return { status: 200, body: [secret] }
  }
  return { status: 404, body: { error: 'not found' } }
}

describe('Settings', () => {
  it('lists auto-detect roots', async () => {
    stubFetch(defaultHandler)
    renderSettings()

    await waitFor(() => expect(screen.getByText('/Users/dev/Projects')).toBeDefined())
  })

  it('adds an auto-detect root and reloads the list', async () => {
    let added = false
    let listCallCount = 0
    stubFetch((url, init) => {
      if (url.endsWith('/auto-detect-roots') && init?.method === 'POST') {
        added = true
        return {
          status: 201,
          body: { id: 2, path: '/Users/dev/Other', createdAt: '2026-01-03T00:00:00.000Z' }
        }
      }
      if (url.includes('/auto-detect-roots')) {
        listCallCount += 1
        return { status: 200, body: added ? [root, { id: 2, path: '/Users/dev/Other', createdAt: '2026-01-03T00:00:00.000Z' }] : [root] }
      }
      if (url.includes('/secrets')) {
        return { status: 200, body: [secret] }
      }
      return { status: 404, body: { error: 'not found' } }
    })
    renderSettings()

    await waitFor(() => expect(screen.getByText('/Users/dev/Projects')).toBeDefined())
    const userEvent = (await import('@testing-library/user-event')).default
    const input = screen.getByRole('textbox', { name: /ルート|パス/ })
    await userEvent.type(input, '/Users/dev/Other')
    await userEvent.click(screen.getByRole('button', { name: 'ルートを追加' }))

    await waitFor(() => expect(screen.getByText('/Users/dev/Other')).toBeDefined())
    expect(listCallCount).toBeGreaterThan(1)
  })

  it('confirms before deleting a root, and cancel sends no DELETE', async () => {
    let deleteCalled = false
    stubFetch((url, init) => {
      if (init?.method === 'DELETE') {
        deleteCalled = true
        return { status: 204, body: undefined }
      }
      return defaultHandler(url)
    })
    renderSettings()

    await waitFor(() => expect(screen.getByText('/Users/dev/Projects')).toBeDefined())
    const userEvent = (await import('@testing-library/user-event')).default
    const row = screen.getByText('/Users/dev/Projects').closest('tr') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: '削除' }))

    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'やめる' }))

    expect(deleteCalled).toBe(false)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('deletes a root after confirming', async () => {
    let deleteCalled = false
    let deleted = false
    stubFetch((url, init) => {
      if (url.includes('/auto-detect-roots') && init?.method === 'DELETE') {
        deleteCalled = true
        deleted = true
        return { status: 204, body: undefined }
      }
      if (url.includes('/auto-detect-roots')) {
        return { status: 200, body: deleted ? [] : [root] }
      }
      if (url.includes('/secrets')) {
        return { status: 200, body: [secret] }
      }
      return { status: 404, body: { error: 'not found' } }
    })
    renderSettings()

    await waitFor(() => expect(screen.getByText('/Users/dev/Projects')).toBeDefined())
    const userEvent = (await import('@testing-library/user-event')).default
    const row = screen.getByText('/Users/dev/Projects').closest('tr') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: '削除' }))

    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: '実行する' }))

    await waitFor(() => expect(deleteCalled).toBe(true))
    await waitFor(() => expect(screen.queryByText('/Users/dev/Projects')).toBeNull())
  })

  it('lists secrets without any value shown', async () => {
    stubFetch(defaultHandler)
    renderSettings()

    await waitFor(() => expect(screen.getByText('GITHUB_TOKEN')).toBeDefined())
    expect(screen.getByText('非表示')).toBeDefined()
  })

  it('does not call the reveal endpoint until 表示 is clicked', async () => {
    let revealCalled = false
    stubFetch((url, init) => {
      if (url.includes('/reveal')) {
        revealCalled = true
        return { status: 200, body: { value: 'ghp_supersecret' } }
      }
      return defaultHandler(url)
    })
    renderSettings()

    await waitFor(() => expect(screen.getByText('GITHUB_TOKEN')).toBeDefined())
    expect(revealCalled).toBe(false)

    const userEvent = (await import('@testing-library/user-event')).default
    const row = screen.getByText('GITHUB_TOKEN').closest('tr') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: '表示' }))

    await waitFor(() => expect(revealCalled).toBe(true))
    await waitFor(() => expect(screen.getByText('ghp_supersecret')).toBeDefined())
    expect(within(row).getByRole('button', { name: '隠す' })).toBeDefined()
  })

  it('confirms before deleting a secret, naming the consequence', async () => {
    let deleteCalled = false
    stubFetch((url, init) => {
      if (url.includes('/secrets/') && init?.method === 'DELETE') {
        deleteCalled = true
        return { status: 204, body: undefined }
      }
      return defaultHandler(url)
    })
    renderSettings()

    await waitFor(() => expect(screen.getByText('GITHUB_TOKEN')).toBeDefined())
    const userEvent = (await import('@testing-library/user-event')).default
    const row = screen.getByText('GITHUB_TOKEN').closest('tr') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: '削除' }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/適用できなくなります|失敗します/)).toBeDefined()
    await userEvent.click(within(dialog).getByRole('button', { name: 'やめる' }))

    expect(deleteCalled).toBe(false)
  })

  describe('Skill の読み取り元', () => {
    function skillsRootHandler(
      state: { current: SkillsRootState },
      onWrite?: (method: string, body: unknown) => { status: number; body: unknown } | undefined
    ) {
      return (url: string, init?: RequestInit) => {
        if (url.includes('/settings/skills-root')) {
          if (init?.method === 'PUT' || init?.method === 'DELETE') {
            const body = init.body ? JSON.parse(String(init.body)) : undefined
            const handled = onWrite?.(init.method, body)
            if (handled) {
              return handled
            }
          }
          return { status: 200, body: state.current }
        }
        return defaultHandler(url)
      }
    }

    it('shows the folder in use and that it is the default', async () => {
      stubFetch(defaultHandler)
      renderSettings()

      await waitFor(() => expect(screen.getByText('/Users/dev/.claude/skills')).toBeDefined())
      expect(screen.getByText('既定')).toBeDefined()
    })

    // The reason to change this at all is not obvious from the screen alone:
    // Claude Code loads ~/.claude/skills everywhere, so those cannot be handed
    // out per project.
    it('explains why a separate folder is needed', async () => {
      stubFetch(defaultHandler)
      renderSettings()

      await waitFor(() => expect(screen.getByText(/全プロジェクトで常に読み込みます/)).toBeDefined())
    })

    it('saves a new folder and shows it as set', async () => {
      const state = { current: defaultSkillsRoot }
      let sentPath: unknown
      stubFetch(
        skillsRootHandler(state, (method, body) => {
          if (method === 'PUT') {
            sentPath = (body as { path: string }).path
            state.current = { ...defaultSkillsRoot, path: '/Users/dev/library', source: 'setting' }
            return { status: 200, body: state.current }
          }
          return undefined
        })
      )
      renderSettings()

      await waitFor(() => expect(screen.getByText('/Users/dev/.claude/skills')).toBeDefined())
      const userEvent = (await import('@testing-library/user-event')).default
      await userEvent.type(screen.getByRole('textbox', { name: 'Skill を読み込むフォルダ' }), '~/library')
      await userEvent.click(screen.getByRole('button', { name: '保存' }))

      await waitFor(() => expect(screen.getByText('/Users/dev/library')).toBeDefined())
      expect(sentPath).toBe('~/library')
      expect(screen.getByText('設定済み')).toBeDefined()
    })

    it('shows why the server refused a folder', async () => {
      const state = { current: defaultSkillsRoot }
      stubFetch(
        skillsRootHandler(state, (method) =>
          method === 'PUT' ? { status: 400, body: { error: 'フォルダが見つかりません: /nope' } } : undefined
        )
      )
      renderSettings()

      await waitFor(() => expect(screen.getByText('/Users/dev/.claude/skills')).toBeDefined())
      const userEvent = (await import('@testing-library/user-event')).default
      await userEvent.type(screen.getByRole('textbox', { name: 'Skill を読み込むフォルダ' }), '/nope')
      await userEvent.click(screen.getByRole('button', { name: '保存' }))

      await waitFor(() => expect(screen.getByText('フォルダが見つかりません: /nope')).toBeDefined())
    })

    it('offers going back to the default only once a folder is set, and does so', async () => {
      const state = {
        current: { ...defaultSkillsRoot, path: '/Users/dev/library', source: 'setting' } as SkillsRootState
      }
      let deleted = false
      stubFetch(
        skillsRootHandler(state, (method) => {
          if (method === 'DELETE') {
            deleted = true
            state.current = defaultSkillsRoot
            return { status: 200, body: state.current }
          }
          return undefined
        })
      )
      renderSettings()

      await waitFor(() => expect(screen.getByText('/Users/dev/library')).toBeDefined())
      const userEvent = (await import('@testing-library/user-event')).default
      await userEvent.click(screen.getByRole('button', { name: '既定に戻す' }))

      await waitFor(() => expect(screen.getByText('/Users/dev/.claude/skills')).toBeDefined())
      expect(deleted).toBe(true)
      expect(screen.queryByRole('button', { name: '既定に戻す' })).toBeNull()
    })

    it('locks the field while the environment pins the folder', async () => {
      const state = {
        current: { ...defaultSkillsRoot, path: '/env/skills', source: 'override' } as SkillsRootState
      }
      stubFetch(skillsRootHandler(state))
      renderSettings()

      await waitFor(() => expect(screen.getByText('/env/skills')).toBeDefined())
      expect(screen.getByText('環境変数で固定')).toBeDefined()
      expect(screen.getByRole('textbox', { name: 'Skill を読み込むフォルダ' })).toHaveProperty('disabled', true)
      expect(screen.getByRole('button', { name: '保存' })).toHaveProperty('disabled', true)
    })

    it('warns when the folder it points at is gone', async () => {
      const state = {
        current: { ...defaultSkillsRoot, path: '/Users/dev/library', source: 'setting', exists: false } as SkillsRootState
      }
      stubFetch(skillsRootHandler(state))
      renderSettings()

      await waitFor(() => expect(screen.getByText(/このフォルダが見つかりません/)).toBeDefined())
    })
  })
})
