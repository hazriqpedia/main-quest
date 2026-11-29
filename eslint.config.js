import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const OFFLINE = 'Scripts are offline: they read and write files only.'
const networkModules = ['http', 'https', 'http2', 'net', 'tls', 'dgram', 'dns']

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
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...networkModules.flatMap((m) => [m, `node:${m}`]),
            'axios',
            'node-fetch',
            'undici',
          ].map((name) => ({ name, message: OFFLINE })),
        },
      ],
    },
  },
  {
    // The browser may call the dev server's own API. The offline rule is for the scripts.
    files: ['app/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: { 'no-restricted-globals': 'off' },
  },
)
