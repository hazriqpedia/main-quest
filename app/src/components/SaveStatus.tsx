/** There is no save button, so say what happened. */
export function SaveStatus({ status }: { status: string }) {
  if (!status) return null
  return (
    <div role="status" className="pointer-events-none fixed bottom-4 right-4 z-30 max-w-xs rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300">
      {status}
    </div>
  )
}
