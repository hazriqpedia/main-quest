import type { Plugin } from 'vite'
import { RequestError } from './records.ts'

/**
 * Stops another website, or another app on this machine, from writing through the browser.
 * The page must be served by this server, and the body must be JSON, which forces a
 * cross-origin request to ask permission first.
 */
export function checkWrite(headers: { host?: string; origin?: string; 'content-type'?: string }): void {
  if (headers.origin !== `http://${headers.host}`) {
    throw new RequestError(403, 'Writes are only accepted from the app itself.')
  }
  if (!headers['content-type']?.startsWith('application/json')) {
    throw new RequestError(415, 'Writes must be JSON.')
  }
}

/**
 * Stops another website, or another app on this machine, from reading through the browser. The browser
 * says where a request came from; a request typed into the address bar, or not from a browser, says nothing.
 */
export function checkRead(headers: { host?: string; origin?: string; 'sec-fetch-site'?: string | string[] }): void {
  const site = headers['sec-fetch-site']
  if ((site !== undefined && site !== 'same-origin' && site !== 'none') || (headers.origin !== undefined && headers.origin !== `http://${headers.host}`)) {
    throw new RequestError(403, 'Only the app itself can use this.')
  }
}

/**
 * What a page may load and send to: this server only, so nothing injected into it can call out.
 * Inline scripts and styles stay allowed, as the dev server's reloading needs them.
 */
export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob: ws://localhost:*",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

/** Stops the app being started where others on the network could reach it (`--host`). */
export function localOnly(): Plugin {
  return {
    name: 'local-only',
    configResolved(config) {
      for (const host of [config.server.host, config.preview.host]) {
        if (host && !['localhost', '127.0.0.1', '::1'].includes(String(host))) {
          throw new Error('This app holds private figures and runs on this computer only. Start it without --host.')
        }
      }
    },
  }
}
