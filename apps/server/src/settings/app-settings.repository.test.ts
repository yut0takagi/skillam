import { beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { openDb } from '../db/client.js'
import { runMigrations } from '../db/migrate.js'
import { AppSettingsRepository } from './app-settings.repository.js'

describe('AppSettingsRepository', () => {
  let db: Database.Database
  let settings: AppSettingsRepository

  beforeEach(() => {
    db = openDb(':memory:')
    runMigrations(db)
    settings = new AppSettingsRepository(db)
  })

  it('returns undefined for a key that was never set', () => {
    expect(settings.get('skillsRoot')).toBeUndefined()
  })

  it('returns the value that was set', () => {
    settings.set('skillsRoot', '/Users/me/library')

    expect(settings.get('skillsRoot')).toBe('/Users/me/library')
  })

  it('replaces the value when set again', () => {
    settings.set('skillsRoot', '/a')
    settings.set('skillsRoot', '/b')

    expect(settings.get('skillsRoot')).toBe('/b')
  })

  it('forgets the value once removed', () => {
    settings.set('skillsRoot', '/a')

    settings.remove('skillsRoot')

    expect(settings.get('skillsRoot')).toBeUndefined()
  })
})
