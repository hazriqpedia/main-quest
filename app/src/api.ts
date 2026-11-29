export const demo = new URLSearchParams(window.location.search).get('data') === 'fixtures'

export async function api<T>(
  path: string,
  { method = 'GET', month, body }: { method?: 'GET' | 'PUT' | 'POST'; month?: string; body?: unknown } = {},
): Promise<T> {
  const query = new URLSearchParams()
  if (month) query.set('month', month)
  if (demo) query.set('data', 'fixtures')

  const response = await fetch(`/api/${path}?${query}`, {
    method,
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status}).`)
  return result as T
}
