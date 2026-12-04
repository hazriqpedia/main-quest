/**
 * Where each figure comes from. Kept here only: files in the data folder refer to them by name,
 * so a review cannot invent a link and no address is copied into private files.
 */
export const SOURCES = {
  hajj_health: 'https://newswav.com/article/syarat-kesihatan-haji-2027-bakal-jemaah-haji-wajib-lepasi-pemeriksaan-kesih-A2609_QpVI8J',
  hajj_cost: 'https://assets.tabunghaji.gov.my/uploads/FINAL_FAQ_KOS_BAYARAN_DAN_BANTUAN_KEWANGAN_HAJI_1448_H_44323584e1.pdf',
  hajj_queue: 'https://www.hmetro.com.my/mutakhir/2026/10/1425798/th-akan-susun-semula-giliran-haji-bermula-1-januari-2029',
  tabung_haji: 'https://www.bharian.com.my/berita/nasional/2026/03/1522930/dividen-th-350-peratus-tertinggi-dalam-tempoh-8-tahun',
  epf_dividend: 'https://www.thestar.com.my/news/nation/2026/02/28/epf-declares-615-dividend-for-conventional-savings-for-2025',
  epf_framework: 'https://www.kwsp.gov.my/en/w/epf-releases-belanjawanku-2024/2025-and-retirement-income-adequacy-framework',
  asb: 'https://www.malaymail.com/news/money/2025/12/19/pnb-declares-575-sen-asb-income-distribution-rm104b-payout-for-fy2025/202526',
  tax: 'https://versa.com.my/tax-reliefs-malaysia-2026-complete-guide-to-what-you-can-claim/',
} as const

export type SourceName = keyof typeof SOURCES

/**
 * Public figures used to put savings in context. Nothing here is personal. Check them again
 * after `as_of`: rates and costs are announced yearly. EPF's own pages could not be read
 * automatically, and its savings table by age is deliberately not copied from third parties.
 */
export const PUBLIC = {
  as_of: '2026-11-29',
  hajj: {
    season: '2027 (1448H)',
    /** Muassasah pilgrim, before any assistance. Assisted rates depend on household income. */
    full_cost_rm: 33_300,
    assisted_b40_rm: 15_000,
    assisted_m40_rm: 23_500,
    register_minimum_rm: 1_300,
    /**
     * From 2029 the queue is reordered by Hajj registration date, among registered depositors who
     * hold at least this much. Those already registered have until the deadline to reach it.
     */
    queue_balance_rm: 15_000,
    queue_balance_deadline: '2028-12-31',
    /** Above this body-mass index a medical officer assesses fitness; it is not a refusal. */
    health_assessment_above_bmi: 37.5,
  },
  tabung_haji: {
    distribution_2025_pct: 3.5,
    distribution_2024_pct: 3.25,
  },
  epf: {
    dividend_2025_pct: 6.15,
    /** Same rate for Shariah and conventional savings in 2025. */
    basic_at_60_2026_rm: 270_000,
    basic_at_60_2030_rm: 390_000,
    adequate_at_60_rm: 650_000,
  },
  asb: {
    distribution_fy2025_sen: 5.75,
  },
  tax: {
    year: 2026,
    prs_relief_rm: 3_000,
    pay_by: '2026-12-31',
    /** Yearly caps as one guide states them (its "YA 2025 figures"). Filing dates and zakat are not in it. */
    reliefs: {
      assessment_year: 2025,
      individual_rm: 9_000,
      parents_medical_rm: 8_000,
      epf_rm: 4_000,
      life_insurance_or_takaful_rm: 3_000,
      education_and_medical_insurance_rm: 4_000,
      prs_rm: 3_000,
      lifestyle_rm: 2_500,
      sspn_rm: 8_000,
    },
    note: 'From one guide, not an LHDN document: confirm on the LHDN site. Filing dates and how zakat is treated are not in it.',
  },
} as const
