import { defineConfig } from 'vitest/config'

// Scripts and server run in Node. Screen tests opt into a browser-like page per file.
export default defineConfig({
  test: {
    include: ['{core,domains,app}/**/*.test.{ts,tsx}'],
    coverage: {
      include: ['core/**/*.ts', 'domains/**/*.ts', 'app/server/**/*.ts', 'app/src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', 'app/src/main.tsx'],
      reporter: ['text'],
    },
  },
})
