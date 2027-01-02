/** The ring is this wide, as parts of the half-width of its box: a little more than is drawn, so it is easy to hit. */
const INNER = 0.56
const OUTER = 0.96

/** Which part lies under a point, from the middle of the ring (-1 to 1 each way), clockwise from the top. */
export function partAt(parts: { key: string; size: number }[], x: number, y: number): string | undefined {
  const far = Math.hypot(x, y)
  const whole = parts.reduce((total, p) => total + Math.max(p.size, 0), 0)
  if (far < INNER || far > OUTER || whole <= 0) return undefined
  let left = (((Math.atan2(x, -y) / (2 * Math.PI)) + 1) % 1) * whole
  for (const part of parts) {
    if (part.size <= 0) continue
    if (left < part.size) return part.key
    left -= part.size
  }
  return parts.filter((p) => p.size > 0).at(-1)?.key
}
