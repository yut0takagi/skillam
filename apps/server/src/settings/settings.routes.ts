import path from 'node:path'
import type { FastifyPluginAsync } from 'fastify'
import { expandHome, normalizePath } from '../lib/paths.js'
import type { AppSettingsRepository } from './app-settings.repository.js'
import { isDirectory, type SkillsRoot } from './skills-root.js'

export interface SettingsRouteDeps {
  settings: AppSettingsRepository
  skillsRoot: SkillsRoot
}

const OVERRIDDEN =
  '環境変数 SKILLAM_USER_SKILLS_ROOT で固定されているため、画面からは変更できません。'

export const settingsRoutes: FastifyPluginAsync<SettingsRouteDeps> = async (app, deps) => {
  app.get('/settings/skills-root', async () => deps.skillsRoot.current())

  app.put('/settings/skills-root', async (request, reply) => {
    if (deps.skillsRoot.current().source === 'override') {
      return reply.status(409).send({ error: OVERRIDDEN })
    }

    const body = request.body as { path?: unknown } | undefined
    const raw = typeof body?.path === 'string' ? body.path.trim() : ''
    if (!raw) {
      return reply.status(400).send({ error: 'フォルダのパスを入力してください。' })
    }

    const expanded = expandHome(raw)
    if (!path.isAbsolute(expanded)) {
      return reply.status(400).send({ error: '絶対パスで指定してください（~/ から始めても構いません）。' })
    }

    const folder = normalizePath(expanded)
    if (!isDirectory(folder)) {
      return reply.status(400).send({ error: `フォルダが見つかりません: ${folder}` })
    }

    deps.settings.set('skillsRoot', folder)
    return deps.skillsRoot.current()
  })

  app.delete('/settings/skills-root', async (_request, reply) => {
    if (deps.skillsRoot.current().source === 'override') {
      return reply.status(409).send({ error: OVERRIDDEN })
    }
    deps.settings.remove('skillsRoot')
    return deps.skillsRoot.current()
  })
}
