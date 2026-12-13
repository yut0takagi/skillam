import type Database from 'better-sqlite3'

export type AppSettingKey = 'skillsRoot'

export class AppSettingsRepository {
  constructor(private readonly db: Database.Database) {}

  get(key: AppSettingKey): string | undefined {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row?.value
  }

  set(key: AppSettingKey, value: string): void {
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      )
      .run(key, value)
  }

  remove(key: AppSettingKey): void {
    this.db.prepare('DELETE FROM app_settings WHERE key = ?').run(key)
  }
}
