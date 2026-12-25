import { defineConfig } from 'vitest/config'

// Scripts and server run in Node. Screen tests opt into a browser-like page per file.
export default defineConfig({
  test: {
    // A real `.env` must never point a test at the real data folder, nor at real backups: this folder never exists.
    env: { MAIN_QUEST_DATA: '', MAIN_QUEST_BACKUP: '/main-quest-tests-have-no-backups', MAIN_QUEST_BACKUP_COPY: '' },
    include: ['{core,domains,app}/**/*.test.{ts,tsx}'],
    coverage: {
      include: ['core/**/*.ts', 'domains/**/*.ts', 'app/server/**/*.ts', 'app/src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', 'app/src/main.tsx'],
      reporter: ['text'],
    },
  },
})
