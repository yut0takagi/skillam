import { defineConfig } from 'vitest/config'

// `.mts` because this package has no "type": "module" (Electron's main
// process is CommonJS), and a `.ts` config would be loaded as CommonJS.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts']
  }
})
