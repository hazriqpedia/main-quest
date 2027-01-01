/** Invented things for the demo screens. Nothing, shop or price here is real. */
import { writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import type { Thing } from './things-schemas.ts'

const planned = (id: string, name: string, more: Partial<Thing> = {}): Thing => ({ id: `t-demo-${id}`, name, added_on: '2026-08-02', state: 'planned', year: 2026, ...more })
const mine = (id: string, name: string, bought_on: string, more: Partial<Thing> = {}): Thing => ({ id: `t-demo-${id}`, name, added_on: bought_on, state: 'owned', bought_on, ...more })

const THINGS: Thing[] = [
  planned('monitor', 'Second monitor', { price_rm: 940, priced_on: '2026-08-02', link: 'https://shop.example/monitor' }),
  planned('lamp', 'Desk lamp', { price_rm: 155, priced_on: '2026-09-14', link: 'https://lamp.example/arm' }),
  planned('mat', 'Yoga mat'),
  planned('chair', 'Office chair', { year: 2027, price_rm: 780, priced_on: '2026-10-05' }),
  mine('phones', 'Headphones', '2026-10-12', { year: 2026, paid_rm: 610, price_rm: 650, warranty: { kind: 'months', months: 24 }, receipt: 'yes', serial: 'DEMO-HP-0042' }),
  mine('kettle', 'Kettle', '2025-11-20', { paid_rm: 130, warranty: { kind: 'months', months: 12 } }),
  mine('fan', 'Standing fan', '2024-03-08', { paid_rm: 190, warranty: { kind: 'none' } }),
]

export function writeDemoThings(paths: DataPaths) {
  writeJson(paths.things, { schema_version: 1, things: THINGS })
}
