/** Cards as lines you read; tap one to set its statement and due day. */
import type { Plan } from '../../../shared.ts'
import { field, quiet } from '../../form.ts'
import { rm } from '../../format.ts'
import type { MoneyForm } from '../../useSetupForm.ts'
import { Entry } from '../Entry.tsx'
import { Card } from '../ui.tsx'

type CardRow = MoneyForm['cards'][number]

export function Cards({ money, change, plan, openRow, setOpenRow, newKey }: {
  money: MoneyForm
  change: (next: Partial<MoneyForm>) => void
  plan: Plan | null
  openRow: string | undefined
  setOpenRow: (key: string | undefined) => void
  newKey: () => string
}) {
  const edit = (key: string, next: Partial<CardRow>) => change({ cards: money.cards.map((c) => (c.key === key ? { ...c, ...next } : c)) })
  const remove = (card: CardRow) => {
    if (card.name && !window.confirm(`Remove ${card.name}? Its payments and everyday lines move to bank.`)) return
    const toBank = <T extends { card: string }>(row: T) => (row.card === card.key ? { ...row, card: '' } : row)
    change({ cards: money.cards.filter((c) => c.key !== card.key), rows: money.rows.map(toBank), everyday: money.everyday.map(toBank) })
  }

  return (
    <Card className="px-2 py-3">
      {money.cards.map((card) => {
        const info = plan?.cards[card.id]
        const days = [card.statementDay && `statement ${card.statementDay}`, card.dueDay && `due ${card.dueDay}`].filter(Boolean)
        const charged = info && info.count > 0 ? `${info.count} payment${info.count === 1 ? '' : 's'} charged to it` : 'nothing charged to it yet'
        return (
          <Entry
            key={card.key}
            title={card.name || 'New card'}
            detail={[...days, charged].join(' · ')}
            end={info && info.count > 0 ? <span>about {rm(info.monthly_sen)} a month</span> : null}
            open={openRow === card.key}
            onToggle={() => setOpenRow(openRow === card.key ? undefined : card.key)}
            removeLabel={`Remove ${card.name || 'card'}`}
            onRemove={() => remove(card)}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="col-span-2 block text-xs text-zinc-500">
                Name
                <input aria-label="Card name" className={`${field} mt-1 w-full`} value={card.name} onChange={(e) => edit(card.key, { name: e.target.value })} />
              </label>
              {(['statementDay', 'dueDay'] as const).map((which) => (
                <label key={which} className="block text-xs text-zinc-500">
                  {which === 'statementDay' ? 'Statement day' : 'Due day'}
                  <input inputMode="numeric" aria-label={`${card.name} ${which === 'statementDay' ? 'statement day' : 'due day'}`} placeholder={which === 'statementDay' ? 'issued on' : 'pay by'} className={`${field} mt-1 w-full`} value={card[which]} onChange={(e) => edit(card.key, { [which]: e.target.value })} />
                </label>
              ))}
            </div>
          </Entry>
        )
      })}
      <button
        type="button"
        className={`${quiet} px-2 py-1`}
        onClick={() => {
          const key = newKey()
          change({ cards: [...money.cards, { key, id: '', name: '', statementDay: '', dueDay: '' }] })
          setOpenRow(key)
        }}
      >
        + Card
      </button>
    </Card>
  )
}
