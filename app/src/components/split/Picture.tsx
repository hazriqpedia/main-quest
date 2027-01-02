/**
 * The picture sent to friends. It is given one bill and nothing else, and leaves out what is only for you:
 * which person you are, tags, and whether the receipt adds up. Plain styles, because it is drawn outside the page.
 */
import type { CSSProperties, Ref } from 'react'
import type { Split } from '../../../../domains/money/schemas.ts'
import { billDay, billSums, shareSen } from '../../../../domains/money/split.ts'
import { formatRm, shortDate } from '../../format.ts'
import { isBlank, personName, receiptName } from './edit.ts'

/** `assets/logo/wordmark.svg`, drawn in place: Safari can leave a linked image out of a picture. */
const WORDMARK =
  'M0 0h1v1h-1zM4 0h1v1h-1zM0 1h2v1h-2zM3 1h2v1h-2zM0 2h1v1h-1zM2 2h1v1h-1zM4 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM4 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM0 5h1v1h-1zM4 5h1v1h-1zM0 6h1v1h-1zM4 6h1v1h-1zM7 0h3v1h-3zM6 1h1v1h-1zM10 1h1v1h-1zM6 2h1v1h-1zM10 2h1v1h-1zM6 3h5v1h-5zM6 4h1v1h-1zM10 4h1v1h-1zM6 5h1v1h-1zM10 5h1v1h-1zM6 6h1v1h-1zM10 6h1v1h-1zM12 0h3v1h-3zM13 1h1v1h-1zM13 2h1v1h-1zM13 3h1v1h-1zM13 4h1v1h-1zM13 5h1v1h-1zM12 6h3v1h-3zM16 0h1v1h-1zM20 0h1v1h-1zM16 1h2v1h-2zM20 1h1v1h-1zM16 2h2v1h-2zM20 2h1v1h-1zM16 3h1v1h-1zM18 3h1v1h-1zM20 3h1v1h-1zM16 4h1v1h-1zM19 4h2v1h-2zM16 5h1v1h-1zM19 5h2v1h-2zM16 6h1v1h-1zM20 6h1v1h-1zM26 0h3v1h-3zM25 1h1v1h-1zM29 1h1v1h-1zM25 2h1v1h-1zM29 2h1v1h-1zM25 3h1v1h-1zM29 3h1v1h-1zM25 4h1v1h-1zM27 4h1v1h-1zM29 4h1v1h-1zM25 5h1v1h-1zM28 5h1v1h-1zM26 6h2v1h-2zM29 6h1v1h-1zM31 0h1v1h-1zM35 0h1v1h-1zM31 1h1v1h-1zM35 1h1v1h-1zM31 2h1v1h-1zM35 2h1v1h-1zM31 3h1v1h-1zM35 3h1v1h-1zM31 4h1v1h-1zM35 4h1v1h-1zM31 5h1v1h-1zM35 5h1v1h-1zM32 6h3v1h-3zM37 0h5v1h-5zM37 1h1v1h-1zM37 2h1v1h-1zM37 3h4v1h-4zM37 4h1v1h-1zM37 5h1v1h-1zM37 6h5v1h-5zM44 0h4v1h-4zM43 1h1v1h-1zM43 2h1v1h-1zM44 3h3v1h-3zM47 4h1v1h-1zM47 5h1v1h-1zM43 6h4v1h-4zM49 0h5v1h-5zM51 1h1v1h-1zM51 2h1v1h-1zM51 3h1v1h-1zM51 4h1v1h-1zM51 5h1v1h-1zM51 6h1v1h-1z'

/** `assets/logo/mark.svg`, the sword, drawn in place for the same reason. */
const MARK = [
  { fill: '#f4f4f5', d: 'M7 1h1v1h-1zM6 2h2v1h-2zM6 3h2v1h-2zM6 4h2v1h-2zM6 5h2v1h-2zM6 6h2v1h-2zM6 7h2v1h-2zM6 8h2v1h-2zM6 9h2v1h-2zM6 10h2v1h-2z' },
  { fill: '#a1a1aa', d: 'M8 1h1v1h-1zM8 2h2v1h-2zM8 3h2v1h-2zM8 4h2v1h-2zM8 5h2v1h-2zM8 6h2v1h-2zM8 7h2v1h-2zM8 8h2v1h-2zM8 9h2v1h-2zM8 10h2v1h-2z' },
  { fill: '#d4d4d8', d: 'M3 10h1v1h-1zM12 10h1v1h-1zM3 11h10v1h-10zM6 14h4v1h-4z' },
  { fill: '#71717a', d: 'M7 12h2v1h-2zM7 13h2v1h-2z' },
]

const cell = (sen: number) => (sen === 0 ? '–' : formatRm(sen / 100).replace('-', '−'))

/** Each kind of row has its own shade, so one receipt is told from the next at a glance. */
const BAND = '#18181b'
const RULE = '1px solid #27272a'
const EDGE = '1px solid #3f3f46'
const name: CSSProperties = { padding: '6px 12px 6px 20px', textAlign: 'left' }
const figure: CSSProperties = { padding: '6px 12px', textAlign: 'center', fontFamily: 'ui-monospace, Menlo, monospace', whiteSpace: 'nowrap', borderLeft: RULE }

export function Picture({ bill, ref }: { bill: Pick<Split, 'name' | 'date' | 'friends' | 'receipts'>; ref: Ref<HTMLDivElement> }) {
  const sums = billSums(bill)
  const receipts = bill.receipts.map((receipt, n) => ({ receipt, n, own: sums.receipts[n]! })).filter(({ own }) => own.state !== 'empty')
  const row = (label: string, values: number[], style: CSSProperties) => (
    <tr style={style}>
      <td style={{ ...name, padding: '5px 12px 5px 20px' }}>{label}</td>
      {values.map((sen, i) => <td key={bill.friends[i]!.id} style={{ ...figure, padding: '5px 12px' }}>{cell(sen)}</td>)}
    </tr>
  )
  return (
    // Unseen but laid out, which drawing it needs.
    <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, opacity: 0, pointerEvents: 'none', zIndex: -1 }}>
      <div ref={ref} style={{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif', fontSize: 13, lineHeight: 1.5, color: '#e4e4e7', background: '#09090b', padding: 28, width: Math.max(520, 236 + bill.friends.length * 110), boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 22 }}>
          <svg viewBox="0 0 16 16" width="24" height="24" shapeRendering="crispEdges" style={{ display: 'block' }}>
            <rect width="16" height="16" rx="3.5" fill="#18181b" shapeRendering="auto" />
            {MARK.map(({ fill, d }) => <path key={fill} fill={fill} d={d} />)}
          </svg>
          <svg viewBox="0 0 54 7" width="81" height="10.5" shapeRendering="crispEdges" style={{ display: 'block' }}><path fill="#a1a1aa" d={WORDMARK} /></svg>
          <span style={{ fontSize: 11, lineHeight: 1, fontStyle: 'italic', letterSpacing: 0.5, color: '#71717a' }}>· by hzrq</span>
        </div>
        <div style={{ fontSize: 22, fontWeight: 400, lineHeight: 1.3, letterSpacing: '-0.4px', color: '#f4f4f5' }}>{bill.name}</div>
        <div style={{ fontSize: 12, color: '#a1a1aa', margin: '3px 0 20px' }}>{shortDate(billDay(bill))}</div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: BAND, borderBottom: EDGE }}>
              <th style={{ padding: '7px 12px', textAlign: 'left', color: '#a1a1aa', fontWeight: 500, minWidth: 160 }}>Item</th>
              {bill.friends.map((f, i) => <th key={f.id} style={{ ...figure, padding: '7px 12px', fontFamily: 'inherit', whiteSpace: 'normal', color: '#f4f4f5', fontWeight: 500, minWidth: 86 }}>{personName(f, i)}</th>)}
            </tr>
          </thead>
          {receipts.map(({ receipt, n, own }, at) => (
            <tbody key={receipt.id}>
              {(receipts.length > 1 || receipt.name.trim()) && (
                <tr style={{ background: BAND, borderBottom: EDGE, ...(at > 0 ? { borderTop: '3px solid #27272a' } : {}) }}>
                  <td colSpan={bill.friends.length + 1} style={{ padding: '6px 12px', color: '#a1a1aa', fontWeight: 600, fontSize: 10, textTransform: 'uppercase', letterSpacing: 1 }}>{receiptName(receipt, n)}</td>
                </tr>
              )}
              {receipt.items.filter((item) => !isBlank(item)).map((item) => (
                <tr key={item.id} style={{ borderBottom: RULE }}>
                  <td style={{ ...name, color: '#e4e4e7' }}>{item.name.trim() || 'Item'}</td>
                  {bill.friends.map((f) => <td key={f.id} style={{ ...figure, color: shareSen(item, f.id) === 0 ? '#71717a' : '#d4d4d8' }}>{cell(shareSen(item, f.id))}</td>)}
                </tr>
              ))}
              {receipt.taxPercentage > 0 && row(`Tax and service (${receipt.taxPercentage}%)`, own.taxes_sen, { background: '#111113', borderBottom: RULE, color: '#a1a1aa', fontSize: 11 })}
              {receipts.length > 1 && row('Subtotal', own.parts_sen, { background: BAND, color: '#a1a1aa', fontSize: 12 })}
            </tbody>
          ))}
          <tfoot>
            <tr style={{ background: '#27272a', borderTop: EDGE, color: '#f4f4f5' }}>
              <td style={{ padding: '10px 12px', fontWeight: 600, fontSize: 14 }}>Total</td>
              {sums.parts_sen.map((sen, i) => <td key={bill.friends[i]!.id} style={{ ...figure, padding: '10px 12px', fontWeight: 700, fontSize: 15, borderLeft: EDGE }}>{cell(sen)}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
