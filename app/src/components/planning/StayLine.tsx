/** Once the header has scrolled away, one thin line keeps the answer in view. */
import { useEffect, useState, type RefObject } from 'react'

export function StayLine({ watch, children }: { watch: RefObject<HTMLElement | null>; children: string }) {
  const [away, setAway] = useState(false)
  useEffect(() => {
    const header = watch.current
    if (!header || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver(([entry]) => setAway(!entry!.isIntersecting && entry!.boundingClientRect.top < 0))
    seen.observe(header)
    return () => seen.disconnect()
  }, [watch])
  if (!away) return null
  return (
    <p aria-hidden className="fixed inset-x-0 top-[var(--header,3.5rem)] z-20 border-b border-zinc-800/60 bg-[#09090b]/90 px-4 py-2 text-center text-xs text-zinc-300 backdrop-blur-md">
      {children}
    </p>
  )
}
