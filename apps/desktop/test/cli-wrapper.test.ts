import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// bin/skillam is what Homebrew links onto PATH. It has to find the app bundle
// around its real location and run the bundled CLI through the app's own
// Electron binary in Node mode, so the user needs no separate Node install.
//
// These tests stand up a fake bundle — only the layout matters — whose
// "Electron" just prints what it was given.

const WRAPPER = path.resolve(__dirname, '..', 'bin', 'skillam')

const FAKE_ELECTRON = `#!/bin/sh
printf '%s\\n' "ELECTRON_RUN_AS_NODE=\${ELECTRON_RUN_AS_NODE:-}"
for arg in "$@"; do printf '%s\\n' "$arg"; done
`

interface FakeInstall {
  contents: string
  linkOnPath: string
}

function installFakeApp(root: string, appParent: string): FakeInstall {
  const contents = path.join(root, appParent, 'skillam.app', 'Contents')
  fs.mkdirSync(path.join(contents, 'MacOS'), { recursive: true })
  fs.mkdirSync(path.join(contents, 'Resources', 'bin'), { recursive: true })

  const electron = path.join(contents, 'MacOS', 'skillam')
  fs.writeFileSync(electron, FAKE_ELECTRON, { mode: 0o755 })

  const bundledWrapper = path.join(contents, 'Resources', 'bin', 'skillam')
  fs.copyFileSync(WRAPPER, bundledWrapper)
  fs.chmodSync(bundledWrapper, 0o755)

  // What `binary` in the cask does: a symlink in Homebrew's bin directory.
  const prefixBin = path.join(root, 'homebrew', 'bin')
  fs.mkdirSync(prefixBin, { recursive: true })
  const linkOnPath = path.join(prefixBin, 'skillam')
  fs.symlinkSync(bundledWrapper, linkOnPath)

  return { contents, linkOnPath }
}

function run(linkOnPath: string, args: string[]): string[] {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  return execFileSync(linkOnPath, args, { env, encoding: 'utf-8' }).trimEnd().split('\n')
}

describe('bin/skillam', () => {
  let root: string

  beforeEach(() => {
    root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'skillam-wrapper-test-')))
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('is executable in the repository, so the packaged copy is too', () => {
    expect(fs.statSync(WRAPPER).mode & 0o111).not.toBe(0)
  })

  it('runs the bundled CLI through the app binary in Node mode when called via a symlink', () => {
    const { contents, linkOnPath } = installFakeApp(root, 'Applications')

    const lines = run(linkOnPath, ['check', '--json'])

    expect(lines).toEqual([
      'ELECTRON_RUN_AS_NODE=1',
      path.join(contents, 'Resources', 'app.asar', 'apps', 'server', 'dist', 'cli.js'),
      'check',
      '--json'
    ])
  })

  it('finds the bundle when the app lives under a path with spaces', () => {
    const { contents, linkOnPath } = installFakeApp(root, 'My Apps')

    const lines = run(linkOnPath, ['check'])

    expect(lines[1]).toBe(path.join(contents, 'Resources', 'app.asar', 'apps', 'server', 'dist', 'cli.js'))
  })

  it('passes an argument containing spaces through as one argument', () => {
    const { linkOnPath } = installFakeApp(root, 'Applications')

    const lines = run(linkOnPath, ['check', '/Users/me/my project'])

    expect(lines.slice(2)).toEqual(['check', '/Users/me/my project'])
  })
})
