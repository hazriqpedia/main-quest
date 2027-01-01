/** Invented coffee for the demo screens. No roaster, café or price here is real. */
import { writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import type { Bag, Cafes } from './coffee-schemas.ts'

const bag = (id: string, more: Omit<Bag, 'schema_version' | 'id' | 'coffee_id' | 'brews'> & { brews?: Bag['brews'] }): Bag => ({ schema_version: 1, id: `b-demo-${id}`, coffee_id: `c-demo-${id}`, brews: [], ...more })

const BAGS: Bag[] = [
  bag('new', { name: 'Peru Contoh', grams: 190, price_rm: 41, bought_on: '2026-10-24', where: 'online', shop: 'Kedai Rekaan', link: 'https://shop.example/peru', country: 'Peru', process: 'Washed', roast: 'medium', made_for: 'espresso', roasted_on: '2026-10-11', says: ['Plum', 'Cocoa'] }),
  bag('open', {
    name: 'Kenya Rekaan', grams: 250, price_rm: 62, bought_on: '2026-10-03', opened_on: '2026-10-10', where: 'shop', shop: 'Roastery Contoh', roaster: 'Roastery Contoh', country: 'Kenya', region: 'Nyeri', variety: 'SL28', process: 'Washed', height: '1,710–1,930 m', roast: 'light', says: ['Blackcurrant', 'Lime'], tastes: ['Berry', 'Citrus'],
    brews: [
      { id: 'w-1', on: '2026-10-12', method: 'V60', grams_in: 19, grams_out: 300, rating: 2, note: 'Too strong' },
      { id: 'w-2', on: '2026-10-18', method: 'V60', grams_in: 19, grams_out: 320, rating: 4, note: 'Juicy, this one' },
      { id: 'w-3', on: '2026-10-25', method: 'Espresso', grams_in: 19, grams_out: 38, seconds: 28, rating: 3 },
    ],
  }),
  bag('guji', { name: 'Ethiopia Contoh', grams: 250, price_rm: 58, bought_on: '2026-08-15', opened_on: '2026-08-22', finished_on: '2026-09-19', grams_per_cup: 19, country: 'Ethiopia', process: 'Natural', tastes: ['Floral', 'Citrus', 'Sweet'], verdict: { answer: 'again', on: '2026-09-19', why: 'Bright without being sour' } }),
  bag('santos', { name: 'Brazil Rekaan', grams: 500, price_rm: 84, bought_on: '2026-07-04', opened_on: '2026-07-06', finished_on: '2026-08-21', grams_per_cup: 19, country: 'Brazil', process: 'Natural', tastes: ['Chocolate', 'Nutty'], verdict: { answer: 'again', on: '2026-08-21' } }),
  bag('house', { name: 'House blend', grams: 200, price_rm: 27, bought_on: '2026-06-13', opened_on: '2026-06-14', finished_on: '2026-07-05', grams_per_cup: 19, tastes: ['Bitter'], verdict: { answer: 'fine', on: '2026-07-05' } }),
  bag('gift', { name: 'Sumatra Rekaan', grams: 200, gift: true, bought_on: '2026-05-16', opened_on: '2026-05-17', finished_on: '2026-06-12', grams_per_cup: 19, tastes: ['Earthy', 'Spicy'], verdict: { answer: 'no', on: '2026-06-12' } }),
]
const CAFES: Cafes = {
  schema_version: 1,
  cups: [
    { id: 'k-1', on: '2026-10-09', drink: 'Iced latte', cafe: 'Kafe Rekaan', price_rm: 11.35, verdict: { answer: 'again', on: '2026-10-09' } },
    { id: 'k-2', on: '2026-10-17', drink: 'Orange espresso', cafe: 'Kafe Contoh', price_rm: 17, tastes: ['Citrus'], note: 'Too sweet', verdict: { answer: 'no', on: '2026-10-17' } },
    { id: 'k-3', on: '2026-10-28', drink: 'Flat white', cafe: 'Kafe Rekaan', price_rm: 14 },
  ],
}

export function writeDemoCoffee(paths: DataPaths) {
  for (const one of BAGS) writeJson(paths.coffeeBag(one.id), one)
  writeJson(paths.coffeeCafes, CAFES)
}
