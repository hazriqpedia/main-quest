/** Text copied from a photo of a coffee packet. Both labels are invented. */
import { describe, expect, it } from 'vitest'
import { readLabel } from './coffee-label.ts'

const LIST = `COLOMBIA
FARM
FINCA LA CONTOH
VARIETY
Caturra
PROCESS
Washed
TASTE PROFILE
Red Apple . Almond .
Brown Sugar . Honey .
Floral .
ROAST DATE
ESPRESSO ROAST
03.11.2030
250 g`

const LINE = `CONTOH HILL COFFEE ROASTERS
KENYA
NYERI REKAAN
SL28 | HONEY | 1,710~1,930 MASL | MEDIUM LIGHT |
PLUM, LIME, CARAMEL | 200G
CONTOHHILL.EXAMPLE`

describe('a pasted label', () => {
  it('reads one written as a list, with its tastes over several lines', () => {
    expect(readLabel(LIST)).toEqual({
      country: 'Colombia', farm: 'Finca La Contoh', variety: 'Caturra', process: 'Washed', made_for: 'espresso',
      roasted_on: '2030-11-03', grams: 250, says: ['Red Apple', 'Almond', 'Brown Sugar', 'Honey', 'Floral'],
    })
  })

  it('reads one written on a line with bars', () => {
    expect(readLabel(LINE)).toEqual({
      roaster: 'Contoh Hill Coffee Roasters', country: 'Kenya', region: 'Nyeri Rekaan', variety: 'SL28', process: 'Honey',
      height: '1,710–1,930 m', roast: 'medium-light', grams: 200, says: ['Plum', 'Lime', 'Caramel'],
    })
  })

  it('copes with bars read as the letter I', () => {
    expect(readLabel('SL28 I NATURAL I 1,900 MASL I DARK I PLUM, LIME I 1KG')).toEqual({
      variety: 'SL28', process: 'Natural', height: '1,900 m', roast: 'dark', grams: 1000, says: ['Plum', 'Lime'],
    })
  })

  it('reads a name and its value on the same line, and the day before the month', () => {
    expect(readLabel('Origin: Brazil\nProcess: Pulped natural\nRoasted on: 4 Feb 2031\nNotes: cocoa, hazelnut')).toEqual({
      country: 'Brazil', process: 'Pulped natural', roasted_on: '2031-02-04', says: ['Cocoa', 'Hazelnut'],
    })
  })

  it('does not take a best-before date for the roast date, nor a day that does not exist', () => {
    expect(readLabel('BEST BEFORE 03.11.2031')).toEqual({})
    expect(readLabel('ROAST DATE 31.02.2030')).toEqual({})
  })

  it('finds nothing in other text rather than guessing', () => {
    expect(readLabel('')).toEqual({})
    expect(readLabel('Thank you for your order')).toEqual({})
  })
})
