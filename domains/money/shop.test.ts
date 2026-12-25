import { describe, expect, it } from 'vitest'
import { isShop, shopKey, shopName, stemOf } from './shop.ts'

// All invented.
describe('which shop it was', () => {
  it('sees branches, numbers and towns as the same shop', () => {
    const keys = ['AP DEMO MART-CONTOH PENANG', 'Demo Mart', 'DEMO MART 1010001 Klang', 'DEMO MART (CONTOH) KUALA LUMPUR MY', 'demo mart kuala lumpur'].map(shopKey)
    expect(new Set(keys)).toEqual(new Set(['demo mart']))
    expect(shopKey("Mak Demo's")).toBe(shopKey('MAK DEMOS-CONTOH'))
  })

  it('does not cut a short name, or a code at the start, down to nothing', () => {
    expect(stemOf('7-Contoh')).toBe('7-Contoh')
    expect(stemOf('5151-DEMO POWER')).toBe('5151-DEMO POWER')
    expect(stemOf('My')).toBe('My')
  })

  it('keeps the name as it stands, so it can be found inside every branch', () => {
    for (const merchant of ['DEMO MART-CONTOH LAMA', 'Demo Mart 99123']) expect(merchant.startsWith(stemOf(merchant))).toBe(true)
  })

  it('knows a way of paying from a shop', () => {
    expect(['Apple Pay', '(no note)', 'QR PAY', 'GRABPAY-CONTOH'].map(isShop)).toEqual([false, false, false, false])
    expect(isShop('Apple Pay Contoh Kafe')).toBe(true)
  })

  it('shows the name as a person wrote it', () => {
    expect(shopName(['DEMO MART-X CONTOH', 'Demomart', 'DemoMart'])).toBe('DemoMart')
    expect(shopName(['DEMO MART-CONTOH'])).toBe('Demo Mart')
  })
})
