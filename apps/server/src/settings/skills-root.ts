import fs from 'node:fs'
import type { AppSettingsRepository } from './app-settings.repository.js'

// Where the catalog looks for the user's own Skills.
//
//   override  SKILLAM_USER_SKILLS_ROOT, or the argument tests pass to buildApp.
//             Pins the folder for a run; the screen cannot change it.
//   setting   chosen on the Settings screen and kept in the database. The
//             only way for the desktop app, started from Finder with no shell
//             environment, to read anywhere but the default.
//   default   ~/.claude/skills
export type SkillsRootSource = 'override' | 'setting' | 'default'

export interface SkillsRootState {
  path: string
  source: SkillsRootSource
  defaultPath: string
  exists: boolean
}

export function isDirectory(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isDirectory()
  } catch {
    return false
  }
}

export class SkillsRoot {
  constructor(
    private readonly settings: AppSettingsRepository,
    private readonly override: string | undefined,
    private readonly defaultPath: string
  ) {}

  path(): string {
    return this.resolve().path
  }

  current(): SkillsRootState {
    const { path, source } = this.resolve()
    return { path, source, defaultPath: this.defaultPath, exists: isDirectory(path) }
  }

  private resolve(): { path: string; source: SkillsRootSource } {
    if (this.override) {
      return { path: this.override, source: 'override' }
    }
    const stored = this.settings.get('skillsRoot')
    if (stored) {
      return { path: stored, source: 'setting' }
    }
    return { path: this.defaultPath, source: 'default' }
  }
}
