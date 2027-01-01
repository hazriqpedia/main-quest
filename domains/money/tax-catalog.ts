/**
 * What LHDN lets an individual take off, by assessment year. Public information only.
 *
 * The list changes from year to year (new reliefs, new caps), so it is kept by year: an entry in
 * the ledger names a relief by id, and each year says what that id is and what it is capped at.
 * A year with no list of its own uses the latest earlier one and says so (`exact: false`).
 *
 * Source for 2025: LHDN's own pages, read on 2026-12-06. For 2026: LHDN's payroll tax document for 2026
 * (updated 1 January 2026), read on 2027-01-01, since its relief page still ends at 2025. Where a page does not say something
 * (the limit on a kind of gift, how zakat is claimed), it is left out here, never filled from memory.
 * Details and caveats: docs/reference/tax.md.
 */

/** relief: lowers taxable income, up to a cap. deduction: a gift taken off income. rebate: taken off tax payable. */
export type ReliefGroup = 'relief' | 'deduction' | 'rebate' | 'other'

export interface ReliefDef {
  id: string
  label: string
  group: ReliefGroup
  /** Yearly cap in ringgit, when the page states one. */
  cap_rm?: number
  /** A cap that is a share of income (gifts), or a cap that depends on something. Shown, never worked out. */
  cap_text?: string
  /** What counts and any limit inside the cap, in LHDN's words as closely as fits. */
  hint?: string
  /**
   * Money can reach this relief without showing in the ledger (through pay, or paid in elsewhere), so
   * the entries alone never say how much room is left. Names what the year's total is read from.
   */
  confirm?: string
  /** A cap this relief shares with others, above its own. */
  shares?: { id: string; cap_rm: number }
}

export const OTHER_ID = 'other'

export const TAX_SOURCES = {
  reliefs: 'https://www.hasil.gov.my/en/individu/pelepasan-cukai/',
  donations: 'https://www.hasil.gov.my/en/individu/derma-hadiah/',
  read_on: '2026-12-06',
  donations_updated: '2026-05-13',
} as const

/** Where a year's caps were read. LHDN's relief page is a year behind its payroll document. */
const LIST_SOURCES: Record<number, { url: string; read_on: string }> = {
  2025: { url: TAX_SOURCES.reliefs, read_on: TAX_SOURCES.read_on },
  2026: { url: 'https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf', read_on: '2027-01-01' },
}

export interface Filing {
  /** The day e-Filing opens. */
  opens: string
  /** The last day by law. */
  due: string
  /** With e-Filing. Filed later than this, it is late from the day after `due`. */
  e_filing: string
  source: string
  read_on: string
}

/** For someone resident with a salary and no business (Form BE), by the year the income is from. LHDN publishes each in December. */
const FILING: Record<number, Filing> = {
  2026: { opens: '2027-03-01', due: '2027-04-30', e_filing: '2027-05-15', source: 'https://www.hasil.gov.my/wp-content/uploads/RF-Filing-Programme-For-2027.pdf', read_on: '2027-01-01' },
}
/** Null for a year whose dates have not been read: never worked out from another year's. */
export const filingFor = (year: number): Filing | null => FILING[year] ?? null
/** The date that still matters today: the form's own, then the longer one e-Filing has, then neither. */
export const fileBy = (filing: Filing, today: string): { by: string; stage: 'due' | 'e_filing' | 'late' } =>
  today <= filing.due ? { by: filing.due, stage: 'due' } : { by: filing.e_filing, stage: today <= filing.e_filing ? 'e_filing' : 'late' }

const ZAKAT_HINT = 'Zakat is taken off the tax itself (a rebate), not off income, and only up to the tax payable. LHDN’s relief and gift pages do not describe it: check LHDN’s zakat page.'

const YA2025: ReliefDef[] = [
  { id: 'parents_medical', label: 'Parents’ or grandparents’ care', group: 'relief', cap_rm: 8000, hint: 'Medical treatment, dental, special needs or a carer, certified by a medical practitioner. A complete medical examination is limited to RM1,000 inside the cap.' },
  { id: 'disability_equipment', label: 'Equipment for a disabled person', group: 'relief', cap_rm: 6000, hint: 'Basic supporting equipment for yourself, spouse, child or parent.' },
  { id: 'education_self', label: 'Education fees (yourself)', group: 'relief', cap_rm: 7000, hint: 'Upskilling and self-enhancement courses are limited to RM2,000 inside the cap. Certain degrees and diplomas are listed by LHDN.' },
  { id: 'medical_serious', label: 'Serious illness, fertility, vaccination, dental', group: 'relief', cap_rm: 10000, hint: 'For yourself, spouse or child. Vaccination is limited to RM1,000 and dental to RM1,000 inside the cap.' },
  { id: 'medical_checks', label: 'Medical examination and health tests', group: 'relief', cap_rm: 1000, hint: 'Complete medical examination, COVID-19 tests, mental health consultation, health monitoring equipment, disease detection tests. RM1,000 for all of them together.' },
  { id: 'child_assessment', label: 'Child’s intellectual disability assessment', group: 'relief', cap_rm: 6000, hint: 'Child aged 18 or under. Assessment and early intervention, together.' },
  { id: 'lifestyle', label: 'Lifestyle', group: 'relief', cap_rm: 2500, hint: 'Books, journals, newspapers; a computer, smartphone or tablet (not for business); your own monthly internet bill; skill or personal development courses.' },
  { id: 'sports', label: 'Sports and gym', group: 'relief', cap_rm: 1000, hint: 'Additional to lifestyle. Sports equipment under the Sports Development Act 1997, sports facility fees, licensed competition fees, gym membership, sports training.' },
  { id: 'breastfeeding', label: 'Breastfeeding equipment', group: 'relief', cap_rm: 1000, hint: 'Child aged 2 or under. Once in every two years.' },
  { id: 'childcare', label: 'Child care fees', group: 'relief', cap_rm: 3000, hint: 'Registered child care centre or kindergarten, child aged 6 or under.' },
  { id: 'sspn', label: 'SSPN (net deposit)', group: 'relief', cap_rm: 8000, hint: 'The year’s deposits minus the year’s withdrawals.' },
  { id: 'epf', label: 'EPF', group: 'relief', cap_rm: 4000, confirm: 'your payslips (your own share, not your employer’s) and any you paid in yourself', hint: 'Mandatory contributions (your payslip), and voluntary ones. With life insurance, the two together reach RM7,000.' },
  { id: 'life_insurance', label: 'Life insurance, takaful or extra EPF', group: 'relief', cap_rm: 3000, hint: 'Premiums, or EPF you paid in yourself beyond what the EPF relief takes. With EPF, the two together reach RM7,000.' },
  { id: 'prs', label: 'PRS and deferred annuity', group: 'relief', cap_rm: 3000, confirm: 'your PRS statement', hint: 'Private Retirement Scheme contributions. Must be paid in by 31 December.' },
  { id: 'edu_med_insurance', label: 'Education or medical insurance', group: 'relief', cap_rm: 4000, hint: 'Premiums for an education or medical benefit policy.' },
  { id: 'socso', label: 'SOCSO', group: 'relief', cap_rm: 350, confirm: 'your payslips' },
  { id: 'ev_composting', label: 'EV charging and food waste composting', group: 'relief', cap_rm: 2500, hint: 'Charging facilities for an electric vehicle, and a domestic food waste composting machine; not for business.' },
  { id: 'housing_interest', label: 'First home loan interest', group: 'relief', cap_rm: 7000, cap_text: 'RM7,000 for a home up to RM500,000; RM5,000 above that up to RM750,000', hint: 'Sale and purchase agreements dated 1 January 2025 to 31 December 2027.' },

  { id: 'gift_approved', label: 'Gift to an approved institution', group: 'deduction', cap_text: 'Up to 10% of aggregate income', hint: 'Money given to an institution approved under subsection 44(6). Keep the receipt that shows its approval.' },
  { id: 'gift_government', label: 'Gift to the Government or a council', group: 'deduction', cap_text: 'LHDN’s page states no limit', hint: 'Money given to the Government, a State Government or a local authority (subsection 44(6)).' },
  { id: 'gift_sports', label: 'Gift to approved sports', group: 'deduction', cap_text: 'Up to 10% of aggregate income', hint: 'Money, or the cost of something given, for an approved sports activity or body (44(11B)).' },
  { id: 'gift_national', label: 'Gift to a national interest project', group: 'deduction', cap_text: 'Up to 10% of aggregate income', hint: 'An approved project of national interest (44(11C)).' },
  { id: 'gift_library', label: 'Gift to a library', group: 'deduction', cap_text: 'LHDN’s page states no limit', hint: 'Money for library facilities or to libraries (44(8)).' },
  { id: 'gift_disabled_facilities', label: 'Gift for facilities for disabled people', group: 'deduction', cap_text: 'LHDN’s page states no limit', hint: 'Facilities in public places (44(9)).' },
  { id: 'gift_health', label: 'Gift to a health facility', group: 'deduction', cap_text: 'LHDN’s page states no limit', hint: 'Money or medical equipment to a facility approved by the Ministry of Health (44(10)).' },
  { id: 'gift_artifacts', label: 'Gift of artifacts or manuscripts', group: 'deduction', cap_text: 'LHDN’s page states no limit', hint: 'Artifacts, manuscripts or paintings (44(6A)); paintings to a national or state art gallery (44(11)).' },

  { id: 'zakat_income', label: 'Zakat on income', group: 'rebate', hint: ZAKAT_HINT },
  { id: 'zakat_fitrah', label: 'Zakat fitrah', group: 'rebate', hint: ZAKAT_HINT },

  { id: OTHER_ID, label: 'Something else', group: 'other', hint: 'Kept on record, not counted against any cap.' },
]

/** One cap over several reliefs, each with its own limit inside it. */
const MEDICAL_2026 = { id: 'medical', cap_rm: 10000 }

/** What changed from the list before: only these were read as different in LHDN's 2026 document. */
const CHANGED_2026: Record<string, Partial<ReliefDef>> = {
  parents_medical: { hint: 'Medical treatment, dental, special needs or a carer, certified by a medical practitioner. A complete medical examination and vaccines registered with the NPRA are limited to RM1,000 inside the cap.' },
  medical_serious: { hint: 'For yourself, spouse or child. Vaccination is limited to RM1,000 (any vaccine registered with the NPRA) and dental to RM1,000 inside the cap. Serious illness, health checks and a child’s learning disability share one RM10,000.', shares: MEDICAL_2026 },
  medical_checks: { hint: 'Complete medical examination, disease detection tests, mental health consultation, and equipment to check your own health. RM1,000 for all of them together. Serious illness, health checks and a child’s learning disability share one RM10,000.', shares: MEDICAL_2026 },
  child_assessment: { cap_rm: 10000, hint: 'Child aged 18 or under with a learning disability. Diagnosis, early intervention and rehabilitation, together. Serious illness, health checks and a child’s learning disability share one RM10,000.', shares: MEDICAL_2026 },
  sspn: { hint: 'The year’s deposits minus the year’s withdrawals. Withdrawals that pay for further studies are not taken off.' },
  childcare: { hint: 'Registered child care centre or kindergarten for a child aged 6 or under, or a registered day care or after-school transit centre for a child aged up to 12.' },
  life_insurance: { hint: 'Premiums for yourself, spouse or child, or EPF you paid in yourself beyond what the EPF relief takes. With EPF, the two together reach RM7,000.' },
  ev_composting: { label: 'EV charging, food waste machines and home CCTV', hint: 'Charging facilities for an electric vehicle, a food waste composting machine or grinder, and CCTV for your home; not for business. A composting machine once every three years, a grinder or CCTV once every two.' },
}
const YA2026: ReliefDef[] = YA2025.flatMap((r) => {
  const now = { ...r, ...CHANGED_2026[r.id] }
  return r.id === 'sports'
    ? [now, { id: 'attractions', label: 'Entrance fees to attractions and arts', group: 'relief' as const, cap_rm: 1000, hint: 'Museums, theme parks, zoos, national, marine and wildlife parks and geoparks in Malaysia, and cultural and arts programmes. Entrance fees only, not hotels or tour packages.' }]
    : [now]
})

/** Reliefs fixed by who you are, not by what you spent: not tracked here. */
export const BY_STATUS = 'Reliefs that depend on who you are, not on what you spent (yourself RM9,000, spouse, children, a disabled person), are not tracked here.'

const CATALOGS: Record<number, { ya: number; reliefs: ReliefDef[] }> = {
  2025: { ya: 2025, reliefs: YA2025 },
  2026: { ya: 2026, reliefs: YA2026 },
}

/**
 * The list for a year. A year with none of its own uses the latest earlier list and says so,
 * because LHDN changes the list most years: a year before the first list gets the first one.
 */
export function catalogFor(year: number): { ya: number; exact: boolean; reliefs: ReliefDef[]; source: { url: string; read_on: string } } {
  const known = Object.keys(CATALOGS).map(Number).sort((a, b) => a - b)
  const ya = known.filter((y) => y <= year).at(-1) ?? known[0]!
  return { ya, exact: ya === year, reliefs: CATALOGS[ya]!.reliefs, source: LIST_SOURCES[ya]! }
}
