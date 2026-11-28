import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { dataPaths } from '../core/paths.ts'
import { dashboardApi } from './server/plugin.ts'

const repo = join(import.meta.dirname, '..')

// Dev server only. There is no build script: the dashboard is never deployed.
export default defineConfig({
  root: import.meta.dirname,
  publicDir: join(repo, 'assets', 'logo'),
  plugins: [react(), tailwindcss(), dashboardApi()],
  server: {
    // money_splitter uses 5173 and money_personal 5174.
    port: 5175,
    strictPort: true,
    fs: {
      // Data reaches the browser only through the API, never as raw files.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', `${dataPaths().base}/**`],
    },
  },
})
