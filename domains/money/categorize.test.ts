import { describe, expect, it } from 'vitest'
import { categorize } from './categorize.ts'

// All invented.
const buy = (rawCategory: string) => ({ date: '2031-03-05', merchant: 'Apple Pay - Contoh Vet', rawCategory, amountSen: 5000, method: 'card' })

describe('filing a purchase', () => {
  it('lets a saved shop beat what the export says', () => {
    expect(categorize(buy('shopping'), [{ match: 'Contoh Vet', category: 'health' }])).toMatchObject({ category: 'health', unmatched: false })
  })
  it('never lets a shop saved as other hide the real category given in Belanja since', () => {
    expect(categorize(buy('pets'), [{ match: 'Contoh Vet', category: 'other' }])).toMatchObject({ category: 'pets', unmatched: false })
  })
  it('asks again about anything that ends up as other, saved that way or unknown', () => {
    expect(categorize(buy('other'), [{ match: 'Contoh Vet', category: 'other' }])).toMatchObject({ category: 'other', unmatched: true })
    expect(categorize(buy('spelunking'), [])).toMatchObject({ category: 'other', unmatched: true })
  })
  it('keeps a bill a bill, whatever it is filed under', () => {
    expect(categorize(buy('other'), [{ match: 'Contoh Vet', category: 'other', commitment_id: 'vet-plan' }])).toMatchObject({ commitmentId: 'vet-plan', unmatched: false })
  })
})
