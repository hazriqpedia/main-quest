/**
 * Claude's answer as plain paragraphs, lists and bold. Built from elements, never as HTML, and
 * with no links or images, so nothing in an answer can load or send anything.
 */
const bold = (line: string) => line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-zinc-100">{part}</strong> : part))
const isItem = (line: string) => /^\s*([-•*]|\d+\.)\s+/.test(line)

export function Words({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = []
  let open = false
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      open = false
      continue
    }
    const list = isItem(line)
    if (!open || blocks.at(-1)!.list !== list) blocks.push({ list, lines: [] })
    blocks.at(-1)!.lines.push(line.replace(/^#+\s*/, ''))
    open = true
  }
  return (
    <div className="space-y-3 text-sm leading-relaxed text-zinc-300 [overflow-wrap:anywhere]">
      {blocks.map((block, i) =>
        block.list ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {block.lines.map((line, j) => <li key={j}>{bold(line.replace(/^\s*([-•*]|\d+\.)\s+/, ''))}</li>)}
          </ul>
        ) : (
          <p key={i}>{block.lines.map((line, j) => <span key={j}>{j > 0 && <br />}{bold(line)}</span>)}</p>
        ),
      )}
    </div>
  )
}
