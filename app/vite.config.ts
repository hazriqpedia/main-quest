import { existsSync } from 'node:fs'
import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { configuredDataFolder } from '../core/env.ts'
import { dataPaths } from '../core/paths.ts'
import { localApi } from './server/plugin.ts'
import { localOnly, SECURITY_HEADERS } from './server/security.ts'

const repo = join(import.meta.dirname, '..')

// A data folder that is named but missing is usually iCloud not having delivered it yet. Starting
// anyway would create an empty copy that clashes with the real one when it arrives.
const configured = configuredDataFolder()
if (configured && !existsSync(configured)) {
  throw new Error(`MAIN_QUEST_DATA points at ${configured}, which does not exist yet. Wait for it to sync, or run: npm run doctor`)
}

// Dev server only, on localhost. There is no build script: the app is never deployed.
export default defineConfig({
  root: import.meta.dirname,
  publicDir: join(repo, 'assets', 'logo'),
  plugins: [react(), tailwindcss(), localOnly(), localApi()],
  server: {
    // money_splitter uses 5173 and money_personal 5174.
    port: 5175,
    strictPort: true,
    // No other page, on this computer or elsewhere, may read what this server answers.
    cors: false,
    headers: SECURITY_HEADERS,
    fs: {
      // Data reaches the browser only through the API, never as raw files.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', `${dataPaths().base}/**`],
    },
  },
})
