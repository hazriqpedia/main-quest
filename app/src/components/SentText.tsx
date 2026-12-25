/** What of an attached PDF goes to Claude, shown before it goes. Drawn with spans, as it can sit inside a sentence. */
import type { SentPreview } from '../../shared.ts'
import { primary, quiet } from '../form.ts'

export function SentText({ preview, onSend, onClose }: { preview: SentPreview; onSend?: () => void; onClose: () => void }) {
  return (
    <span role="region" aria-label="What will be sent to Claude" className="mt-3 block w-full min-w-0 rounded-lg border border-zinc-800 p-4 text-left text-sm text-zinc-400">
      <span className="block text-zinc-200">This is all Claude gets. The PDF stays on your Mac.</span>
      <span className="mt-1 block">
        {preview.kept} of {preview.rows} rows are kept. ••• is where a long number, an email or one of your private terms was hidden. If you see something that should not go, choose Do not send.
      </span>
      <span tabIndex={0} role="group" aria-label="The text" className="mt-3 block max-h-80 overflow-auto rounded bg-zinc-900 p-3 font-mono text-xs leading-relaxed whitespace-pre text-zinc-300">{preview.text}</span>
      <span className="mt-3 flex gap-4">
        {onSend && <button type="button" className={primary} onClick={onSend}>Send to Claude</button>}
        <button type="button" className={quiet} onClick={onClose}>{onSend ? 'Do not send' : 'Close'}</button>
      </span>
    </span>
  )
}
