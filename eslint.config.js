import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const OFFLINE = 'Scripts are offline: they read and write files only.'
const networkModules = ['http', 'https', 'http2', 'net', 'tls', 'dgram', 'dns']

/** Nothing builds code or markup from text: imports, mail and statements are written by strangers. */
const SAFE = {
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-restricted-syntax': [
    'error',
    { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'Draw text as text, never as HTML.' },
    { selector: "AssignmentExpression > MemberExpression.left[property.name=/^(inner|outer)HTML$/]", message: 'Draw text as text, never as HTML.' },
  ],
}

/** Starting another program is allowed only where it is listed here. */
const RUNS_PROGRAMS = ['.githooks/guard.mjs', 'app/server/assist.ts', 'core/backup-cli.ts', 'core/keychain.ts', 'core/pdf-text.ts', 'domains/life/health-import.ts', 'scripts/*.mjs', '**/*.test.ts']
const OFFLINE_IMPORTS = [...networkModules.flatMap((m) => [m, `node:${m}`]), 'axios', 'node-fetch', 'undici'].map((name) => ({ name, message: OFFLINE }))
const PROGRAMS = ['child_process', 'node:child_process'].map((name) => ({ name, message: 'Starting a program: add the file to RUNS_PROGRAMS in eslint.config.js, knowingly.' }))

export default tseslint.config(
  { ignores: ['node_modules', 'data', '.demo', 'coverage'] },
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
    rules: {
      'no-restricted-globals': [
        'error',
        ...['fetch', 'WebSocket', 'XMLHttpRequest', 'EventSource'].map((name) => ({
          name,
          message: OFFLINE,
        })),
      ],
      'no-restricted-imports': ['error', { paths: [...OFFLINE_IMPORTS, ...PROGRAMS] }],
      ...SAFE,
    },
  },
  {
    files: RUNS_PROGRAMS,
    rules: { 'no-restricted-imports': ['error', { paths: OFFLINE_IMPORTS }] },
  },
  {
    // The browser may call the dev server's own API. The offline rule is for the scripts.
    files: ['app/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: { 'no-restricted-globals': 'off' },
  },
)
