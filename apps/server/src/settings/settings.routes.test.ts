import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { openDb } from '../db/client.js'
import { runMigrations } from '../db/migrate.js'
import { buildApp } from '../app.js'
import { InMemoryKeychainClient } from '../secrets/in-memory-keychain-client.js'

// Claude Code loads every Skill under ~/.claude/skills into every project, so
// skillam cannot take those away per project. Skills meant to be handed out
// per project have to live somewhere Claude Code does not read on its own,
// and the desktop app — started from Finder, with no shell environment — needs
// a way to point the catalog there. That is this setting.
describe('skills root setting', () => {
  let db: Database.Database
  let scratchRoot: string
  let home: string
  let savedHome: string | undefined
  let savedEnv: string | undefined

  function writeSkill(dir: string, name: string): void {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: ${name} skill\n---\n`)
  }

  function app(catalogRoots = {}) {
    return buildApp(db, new InMemoryKeychainClient(), {
      userAgentsRoot: path.join(scratchRoot, 'agents'),
      pluginsCacheRoot: path.join(scratchRoot, 'plugins'),
      claudeJsonPath: path.join(scratchRoot, '.claude.json'),
      ...catalogRoots
    })
  }

  beforeEach(() => {
    scratchRoot = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'skillam-settings-test-')))
    home = path.join(scratchRoot, 'home')
    fs.mkdirSync(home)
    savedHome = process.env.HOME
    savedEnv = process.env.SKILLAM_USER_SKILLS_ROOT
    process.env.HOME = home
    delete process.env.SKILLAM_USER_SKILLS_ROOT
    db = openDb(':memory:')
    runMigrations(db)
  })

  afterEach(() => {
    process.env.HOME = savedHome
    if (savedEnv === undefined) {
      delete process.env.SKILLAM_USER_SKILLS_ROOT
    } else {
      process.env.SKILLAM_USER_SKILLS_ROOT = savedEnv
    }
    fs.rmSync(scratchRoot, { recursive: true, force: true })
  })

  describe('GET /settings/skills-root', () => {
    it('reports the default under the home directory when nothing is set', async () => {
      fs.mkdirSync(path.join(home, '.claude', 'skills'), { recursive: true })

      const response = await app().inject({ method: 'GET', url: '/settings/skills-root' })

      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({
        path: path.join(home, '.claude', 'skills'),
        source: 'default',
        defaultPath: path.join(home, '.claude', 'skills'),
        exists: true
      })
    })

    // A folder chosen earlier can be moved or deleted. The screen has to say
    // so, rather than show an empty catalog with no reason.
    it('says when the folder it points at no longer exists', async () => {
      const library = path.join(scratchRoot, 'library')
      fs.mkdirSync(library)
      const server = app()
      await server.inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: library } })
      fs.rmSync(library, { recursive: true })

      const response = await server.inject({ method: 'GET', url: '/settings/skills-root' })

      expect(response.json()).toMatchObject({ path: library, source: 'setting', exists: false })
    })

    it('reports an override from the environment, which the screen cannot change', async () => {
      process.env.SKILLAM_USER_SKILLS_ROOT = path.join(scratchRoot, 'from-env')

      const response = await app().inject({ method: 'GET', url: '/settings/skills-root' })

      expect(response.json()).toMatchObject({ path: path.join(scratchRoot, 'from-env'), source: 'override' })
    })
  })

  describe('PUT /settings/skills-root', () => {
    it('points the catalog at the chosen folder instead of ~/.claude/skills', async () => {
      writeSkill(path.join(home, '.claude', 'skills', 'everywhere'), 'everywhere')
      const library = path.join(scratchRoot, 'library')
      writeSkill(path.join(library, 'per-project'), 'per-project')
      const server = app()

      const put = await server.inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: library } })
      const catalog = await server.inject({ method: 'GET', url: '/catalog/skills' })

      expect(put.statusCode).toBe(200)
      expect(put.json()).toMatchObject({ path: library, source: 'setting', exists: true })
      expect(catalog.json().map((skill: { name: string }) => skill.name)).toEqual(['per-project'])
    })

    it('keeps the setting for the next start', async () => {
      const library = path.join(scratchRoot, 'library')
      fs.mkdirSync(library)
      await app().inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: library } })

      const response = await app().inject({ method: 'GET', url: '/settings/skills-root' })

      expect(response.json()).toMatchObject({ path: library, source: 'setting' })
    })

    it('expands a leading ~ to the home directory', async () => {
      fs.mkdirSync(path.join(home, 'library'))

      const response = await app().inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: '~/library' } })

      expect(response.json()).toMatchObject({ path: path.join(home, 'library') })
    })

    it('rejects a folder that does not exist and keeps the previous value', async () => {
      const server = app()

      const response = await server.inject({
        method: 'PUT',
        url: '/settings/skills-root',
        payload: { path: path.join(scratchRoot, 'missing') }
      })
      const current = await server.inject({ method: 'GET', url: '/settings/skills-root' })

      expect(response.statusCode).toBe(400)
      expect(current.json()).toMatchObject({ source: 'default' })
    })

    it('rejects a file', async () => {
      const file = path.join(scratchRoot, 'file.txt')
      fs.writeFileSync(file, 'x')

      const response = await app().inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: file } })

      expect(response.statusCode).toBe(400)
    })

    // A relative path would resolve against wherever the server process
    // happened to start, which for the desktop app is not a place the user
    // can see.
    it('rejects a relative path', async () => {
      const response = await app().inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: 'library' } })

      expect(response.statusCode).toBe(400)
    })

    it('rejects a missing or empty path', async () => {
      const server = app()

      const missing = await server.inject({ method: 'PUT', url: '/settings/skills-root', payload: {} })
      const empty = await server.inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: '  ' } })

      expect(missing.statusCode).toBe(400)
      expect(empty.statusCode).toBe(400)
    })

    // The environment variable is how a developer pins the catalog for a run.
    // Accepting a change from the screen that then has no effect would leave
    // the user looking at a value that is not the one in use.
    it('refuses while the environment overrides the folder', async () => {
      process.env.SKILLAM_USER_SKILLS_ROOT = path.join(scratchRoot, 'from-env')
      const library = path.join(scratchRoot, 'library')
      fs.mkdirSync(library)

      const response = await app().inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: library } })

      expect(response.statusCode).toBe(409)
    })
  })

  describe('DELETE /settings/skills-root', () => {
    it('goes back to the default folder', async () => {
      writeSkill(path.join(home, '.claude', 'skills', 'everywhere'), 'everywhere')
      const library = path.join(scratchRoot, 'library')
      fs.mkdirSync(library)
      const server = app()
      await server.inject({ method: 'PUT', url: '/settings/skills-root', payload: { path: library } })

      const response = await server.inject({ method: 'DELETE', url: '/settings/skills-root' })
      const catalog = await server.inject({ method: 'GET', url: '/catalog/skills' })

      expect(response.statusCode).toBe(200)
      expect(response.json()).toMatchObject({ source: 'default' })
      expect(catalog.json().map((skill: { name: string }) => skill.name)).toEqual(['everywhere'])
    })

    it('refuses while the environment overrides the folder', async () => {
      process.env.SKILLAM_USER_SKILLS_ROOT = path.join(scratchRoot, 'from-env')

      const response = await app().inject({ method: 'DELETE', url: '/settings/skills-root' })

      expect(response.statusCode).toBe(409)
    })
  })
})
