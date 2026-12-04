export const demo = new URLSearchParams(window.location.search).get('data') === 'fixtures'

export async function api<T>(
  path: string,
  { method = 'GET', month, year, body, signal }: { method?: 'GET' | 'PUT' | 'POST'; month?: string; year?: number; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const query = new URLSearchParams()
  if (month) query.set('month', month)
  if (year) query.set('year', String(year))
  if (demo) query.set('data', 'fixtures')

  const response = await fetch(`/api/${path}?${query}`, {
    method,
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    signal,
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status}).`)
  return result as T
}
