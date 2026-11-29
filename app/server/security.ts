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
