/** What may be sent of a statement or a credit report. Every name, number and shop here is invented. */
import { describe, expect, it } from 'vitest'
import type { PdfPage } from '../../core/pdf-text.ts'
import { hide, hideInRecord, leaksIn, redactStatement, rowsOf } from './redact.ts'

// Joined here, so this file holds nothing that looks like a real number.
const CARD = ['4000', '1234', '5678', '9010']
const IC = ['801212', '14', '5678']
const MAIL = ['contoh', 'contoh.test'].join('@')

const page = (...rows: string[]): PdfPage[] => [{ from: 'text', words: rows.map((text, i) => ({ text, x: 0.1, y: (i + 1) / 60, h: 0.01 })) }]
const sent = (...rows: string[]) => redactStatement(page(...rows)).text

describe('rows', () => {
  it('joins words on one line from left to right, however they were found', () => {
    const word = (text: string, x: number, y: number) => ({ text, x, y, h: 0.01 })
    expect(rowsOf([word('12.00', 0.8, 0.101), word('SECOND', 0.1, 0.2), word('01 OCT', 0.1, 0.1), word('CONTOH', 0.3, 0.099)])).toEqual(['01 OCT  CONTOH  12.00', 'SECOND'])
  })
})

describe('letters that only look Latin', () => {
  it('are read as Latin, so a date is a date and a private term is still found', () => {
    expect(redactStatement(page('16 \u041e\u0421\u0422 CONTOH 12.00', '17 OCT Z\u0415N REKAAN 9.00'), ['Zen']).text).toBe('16 OCT CONTOH 12.00\n17 OCT ••• REKAAN 9.00')
  })
})

describe('hiding', () => {
  it('hides a card, an IC, a phone, an account and an email, however they are written', () => {
    for (const secret of [CARD.join(' '), CARD.join('-'), CARD.join(''), IC.join('-'), IC.join(''), ['012', '345 6789'].join('-'), '55500011122', MAIL]) {
      expect(leaksIn(`SHOP ${secret} KL`), secret).toHaveLength(1)
      const hidden = hide(`SHOP ${secret} KL`)
      expect(hidden).toBe('SHOP ••• KL')
      expect(leaksIn(hidden)).toEqual([])
    }
  })

  it('hides a card the bank half hid itself', () => {
    for (const printed of ['4000 12XX XXXX 3456', '400012******3456', 'XXXX-XXXX-XXXX-3456']) {
      expect(leaksIn(`CARD ${printed} KL`), printed).toEqual(['part of a card number'])
      expect(hide(`CARD ${printed} KL  12.00`), printed).toBe('CARD ••• KL  12.00')
    }
  })

  it('leaves dates, amounts and a grid of single digits alone', () => {
    for (const plain of ['01 OCT 2026  02 OCT 2026  CONTOH 01/12  1,234,567.80', '31-10-2026  0.00  MTH  0 0 1 0 0 0 0 0 0 0 0 0', '2026-10-01 12.50', 'KEDAI 7-11 STORE 1234  9.90']) {
      expect(hide(plain)).toBe(plain)
      expect(leaksIn(plain)).toEqual([])
    }
  })

  it('hides a short private term as a whole word, in any case and spacing', () => {
    expect(hide('PAY TO ZZYZX  HOLDINGS ZZYZXA', ['Zzyzx Holdings', 'zzyzx'])).toBe('PAY TO ••• ZZYZXA')
    expect(leaksIn('to zzyzx', ['Zzyzx'])).toEqual(['one of your private terms'])
  })

  it('finds a longer name inside a longer word, cut short, split or run together, and takes the whole word', () => {
    const terms = ['Puan SriContoh Binti Rekaan', 'Contoh', 'SriCon']
    for (const printed of ['SRICONTOH', 'SriContoh', 'SRI CONTOH', 'SRI-CONTOH', 'SRICONT', 'contohrekaan', 'PUAN SRICONTOH BINTI REKAAN', 'PUANSRICONTOHBINTIREKAAN']) {
      expect(leaksIn(`PAY ${printed} KL`, terms), printed).toEqual(['one of your private terms'])
      expect(hide(`PAY ${printed} KL  12.00`, terms), printed).toBe('PAY ••• KL  12.00')
    }
  })

  it('finds an address with or without its dots, commas and dashes, and not a longer house number', () => {
    const terms = ['7, Jalan Z-9, Tmn. Rekaan', 'Jalan Z-9', 'Tmn. Rekaan']
    for (const printed of ['7, Jalan Z-9, Tmn. Rekaan', '7 JALAN Z9 TMN REKAAN', 'JALAN Z 9', 'TMN.REKAAN']) expect(hide(`AT ${printed}  5.00`, terms), printed).toBe('AT •••  5.00')
    expect(hide('AT JALAN Z-95  5.00', terms)).toBe('AT JALAN Z-95  5.00')
  })

  it('leaves a figure alone though it is on the list for git, and hides a date of birth', () => {
    expect(hide('01 OCT CONTOH  4321.00', ['4321', '4,321', '4321.50'])).toBe('01 OCT CONTOH  4321.00')
    expect(hideInRecord('{"net_rm": 4321, "born": "1980-12-12"}', ['4321', '1980-12-12'])).toBe('{"net_rm": 4321, "born": "•••"}')
  })

  it('names the kind of thing found, never the thing', () => {
    expect(leaksIn(`${MAIL} ${CARD.join(' ')}`).join()).not.toMatch(/contoh|4000/)
  })
})

describe('a card statement', () => {
  it('keeps transactions with the shop, and totals with their dates', () => {
    const rows = ['01 OCT 02 OCT CONTOH MART KL 195.00', '03/10 KEDAI REKAAN 1,020.50CR', '05OCT SHOP 9.90', 'Statement Date 28 OCT 2026', 'YOUR PREVIOUS STATEMENT BALANCE 88.10', 'TOTAL DUE 1,303.50']
    expect(sent(...rows).split('\n')).toEqual(rows)
  })

  it('leaves out who it is for, even beside a figure or a date', () => {
    const text = sent('PUAN CONTOH BINTI REKAAN', '12 JALAN REKAAN', '50000 KOTA CONTOH', 'PUAN CONTOH  28 OCT 2026', 'PUAN CONTOH  Credit limit  5,000.00', '12 MARKET ROAD REKAAN  Total 88.10')
    expect(text).not.toMatch(/PUAN|CONTOH|REKAAN|JALAN|MARKET|KOTA|50000/)
    expect(text).toContain('5,000.00')
  })

  it('does not take a card number for a date', () => {
    const text = sent(`${CARD.join(' ')}  PUAN CONTOH  5,000.00`)
    expect(text).toBe('5,000.00')
  })

  it('does not take an amount at the start of a row for a date, so a name beside it is left out', () => {
    expect(sent('24.35  PUAN CONTOH REKAAN')).not.toMatch(/PUAN|CONTOH|REKAAN/)
    expect(sent('9.05  PUAN CONTOH REKAAN  12.30')).not.toMatch(/PUAN|CONTOH|REKAAN/)
    for (const row of ['20.11.2026 DEMO MART 12.30', '20.11 19.11 DEMO MART 12.30', '20/11 19/11 DEMO MART 12.30']) expect(sent(row)).toBe(row)
  })

  it('leaves out a foreign amount printed under a purchase, which is not a second purchase', () => {
    expect(sent('20 NOV 19 NOV DEMO APP 46.37', '8.67 USD', '118.43 USD')).toBe('20 NOV 19 NOV DEMO APP 46.37')
  })

  it('leaves out the small print', () => {
    expect(sent('If you pay late, a charge on the balance may be added to what you owe under these rules.')).toBe('')
  })

  it('does not take a house number range for a date', () => {
    expect(sent('15-23 Jalan Rekaan 10.40')).not.toMatch(/Rekaan/)
  })
})
