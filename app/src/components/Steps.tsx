/** One to five, each a block to tap. Tapping the chosen one again is for the caller to read as clearing it. */
const STEPS = [1, 2, 3, 4, 5]

export function Steps({ label, value, onTap }: { label: string; value: number; onTap?: ((value: number) => void) | undefined }) {
  return (
    <span role="group" aria-label={label} className="flex gap-1">
      {STEPS.map((step) => (
        <button
          key={step}
          type="button"
          disabled={!onTap}
          aria-pressed={value === step}
          aria-label={`${step} of 5`}
          className={`h-6 w-7 rounded text-xs tabular-nums outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 ${onTap ? 'cursor-pointer' : ''} ${step <= value ? 'bg-zinc-300 text-zinc-900' : 'bg-zinc-800 text-zinc-500'} ${onTap && step > value ? 'hover:bg-zinc-700' : ''}`}
          onClick={() => onTap?.(step)}
        >
          {step}
        </button>
      ))}
    </span>
  )
}
