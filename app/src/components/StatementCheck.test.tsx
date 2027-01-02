// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { checkStatement } from '../../../domains/money/statement.ts'
import { StatementCheck } from './StatementCheck.tsx'

afterEach(cleanup)

// All invented.
it('lists what was matched by amount alone, with the name it was recorded under', () => {
  const check = checkStatement({
    statement: {
      schema_version: 1, source_sha: 'x', previous_balance_rm: 0, total_due_rm: 66.17,
      lines: [
        { date: '2031-03-03', description: 'CONTOH BOOKS', amount_rm: 46.17, kind: 'purchase' },
        { date: '2031-03-04', description: 'SAMPLE MART', amount_rm: 20, kind: 'purchase' },
      ],
    },
    bills: [], entered_sen: null,
    purchases: [
      { date: '2031-03-03', merchant: 'Gift for Ali', rawCategory: 'gifts', amountSen: 4617, method: 'card' },
      { date: '2031-03-04', merchant: 'Sample Mart', rawCategory: 'groceries', amountSen: 2000, method: 'card' },
    ],
  })
  render(<StatementCheck month="2031-03" onRead={() => undefined} statements={[{ card_id: 'demo', card: 'Demo card', attached: true, attached_on: null, check, problem: null, dates: null, facts_read: false }]} />)
  const list = screen.getByText('Same amount, different name · 1').closest('details')!
  expect(list.open).toBe(false)
  expect(list.textContent).toContain('CONTOH BOOKS')
  expect(list.textContent).toContain('you recorded “Gift for Ali”')
  expect(list.textContent).not.toContain('SAMPLE MART')
})
