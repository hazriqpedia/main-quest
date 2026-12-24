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
  zakat_nisab: 'https://www.zakat.com.my/info-zakat/arkib-nisab-tahunan/',
  zakat_savings: 'https://www.zakat.com.my/info-zakat/jenis-jenis-zakat/zakat-wang-simpanan/',
  zakat_epf: 'https://www.zakat.com.my/info-zakat/jenis-jenis-zakat/zakat-kwsp/',
  zakat_gold: 'https://www.zakat.com.my/info-zakat/jenis-jenis-zakat/zakat-emas/',
  zakat_digital: 'https://www.zakat.com.my/info-zakat/jenis-jenis-zakat/zakat-aset-digital/',
  zakat_rebate: 'https://www.hasil.gov.my/individu/rebat/',
  zakat_asb: 'https://www.utusan.com.my/ekonomi/2022/02/zakat-asb-dikenakan-atas-nilai-pokok-dividen/',
  zakat_asnb_class_b: 'https://www.thestar.com.my/business/business-news/2026/06/09/asnb-enhances-zakat-fulfilment-via-new-zakat-al-mustaghallat-khultah-method',
  zakat_th: 'https://www.sinarharian.com.my/article/790762/berita/nasional/status-pembayaran-zakat-pendeposit-sah-patuh-hukum-syarak---tabung-haji',
  th_2025: 'https://www.freemalaysiatoday.com/category/nation/2026/03/18/tabung-haji-announces-highest-profit-distribution-in-8-years',
  asb_history: 'https://www.pnb.com.my/sites/default/files/2024-12/Kenyataan%20Akhbar_Dividen%20ASB%202024.pdf',
  epf_history: 'https://ringgitplus.com/en/guides/historical-epf-dividend-rates/',
  bnpl_spaylater_fees: 'https://help.shopee.com.my/portal/4/article/169159-[SPayLater]-What-fees-are-charged-when-I-use-SPayLater',
  bnpl_spaylater_late: 'https://help.shopee.com.my/portal/4/article/78605-[SPayLater]-What-are-SPayLater-late-charges',
  bnpl_bnm_policy: 'https://www.bnm.gov.my/documents/20124/938039/pd-pf-sep25.pdf',
  ctos_score: 'https://ctoscredit.com.my/learn/the-average-ctos-score-in-malaysia-is-622-heres-what-your-credit-report-really-says-about-you/',
  ctos_vs_ccris: 'https://ctoscredit.com.my/?p=14473',
  bnm_eccris: 'https://www.bnm.gov.my/en/financial-consumers/ccris-report/',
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
    enhanced_at_60_rm: 1_300_000,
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
  /**
   * Zakat as the Federal Territories authority (PPZ-MAIWP, which serves Kuala Lumpur) publishes it.
   * Public information only; it is not a ruling. Details and caveats: docs/reference/zakat.md.
   * Nisab and the gold price are set once a year (the 2026 row was posted 2026-02-26): check it in January.
   */
  zakat: {
    as_of: '2026-12-05',
    year: 2026,
    nisab_rm: 33_996,
    nisab_grams_gold: 85,
    gold_price_rm_per_g: 399.95,
    rate_pct: 2.5,
    /** PPZ-MAIWP counts the balance at the end of the savings year, adding accounts together. */
    savings_basis: 'final balance of the year, accounts added together',
    /** Worn jewellery has its own, higher threshold in the Federal Territories. */
    worn_gold_threshold_g: 800,
    /** EPF is not zakatable while locked; it falls due when a withdrawal is allowed (fatwa of 1 Nov 2019). */
    epf: 'due on the amount that can be withdrawn, not on the locked balance',
    /** Income tax: zakat is a rebate against tax payable, not a relief that lowers income (LHDN page, 2026-07-10). */
    tax_treatment: 'rebate, limited to tax payable',
    /** ASB, ASB 2, ASB 3 Didik, ASM, ASM 2 Wawasan and ASM 3 are covered. Other ASNB products are not named. */
    asb_ppz_method: 'self-funded: 2.5% of principal plus income received, once nisab and a full year are met',
    asnb_class_b: {
      rate_pct: 2.57,
      base: 'income distribution only, not the principal',
      effective: '2026-05-25',
      opt_in: true,
      /** ASNB says a switch to Class B cannot be reversed. */
      reversible: false,
      /** Paid by ASNB to state zakat agencies. Whether PPZ-MAIWP accepts it as the whole of a Federal Territories holder's zakat is not stated: sources conflict. */
      federal_territories_confirmed: false,
    },
    tabung_haji: {
      /** TH pays zakat on depositors' behalf and says they need not pay again (1979 national fatwa; MKI 2024). */
      pays_on_behalf: true,
      zakat_2025_pct: 2.577,
      zakat_2025_rm: 95_300_000,
      distribution_2025_rm: 3_220_000_000,
    },
  },
  /**
   * Buy now, pay later as the providers publish it. Public information only; details and caveats:
   * docs/reference/bnpl.md. Fees change often: check the provider's page before relying on one.
   * No Atome late fee is kept because sources disagree.
   */
  bnpl: {
    as_of: '2026-12-25',
    spaylater: {
      /** The whole price on the next bill, not split: free. Shopee calls it the 1-month plan. */
      pay_next_bill_fee_pct: 0,
      /** Charged every month on the original amount, on longer plans. A 3-month marketplace plan has none. */
      processing_fee_pct_per_month: 1.5,
      late_charge_rm: 10,
      late_charge_note: 'RM10 or the bill amount, whichever is lower; the account is frozen until paid',
    },
    /** Published by Shopee as the effective profit rate: 1.5% a month flat on the original amount over 12 months. */
    spaylater_12_month_yearly_cost_pct: 31.72,
    bnm_policy: 'Bank Negara personal financing policy document, 30 September 2025: BNPL from banks and licensed lenders is reported to CCRIS',
    non_bank_rules: 'Consumer Credit Act 2025; start date and regulator name unconfirmed',
  },
  /**
   * The CTOS Score and CCRIS, as published. Public information only; details and caveats:
   * docs/reference/credit.md. The bands are the ones printed on a MyCTOS Score Report (the
   * Good and Very Good cut-offs could not be confirmed from CTOS's public pages).
   */
  credit: {
    as_of: '2026-12-12',
    score_range: { min: 300, max: 850 },
    /** Lowest score of each band, lowest band first. */
    bands: [
      { name: 'Poor', from: 300 },
      { name: 'Low', from: 529 },
      { name: 'Fair', from: 651 },
      { name: 'Good', from: 697 },
      { name: 'Very good', from: 718 },
      { name: 'Excellent', from: 744 },
    ],
    /** CTOS says the average score in 2025 was 622. */
    average_score_2025: 622,
    /** CCRIS holds the last 12 months of what each lender reports; it gives no score. Free through eCCRIS. */
    ccris_months: 12,
    ccris_free: true,
    /** A rule of thumb that lenders and guides repeat; not a CTOS-published limit. */
    utilisation_comfortable_pct: 30,
    sources: ['ctos_score', 'ctos_vs_ccris', 'bnm_eccris'],
  },
  /**
   * Yearly rates by provider, to compare past years. Not like for like, so read `basis`:
   * Tabung Haji's rate is announced AFTER the zakat it pays; ASB and EPF are announced before any zakat.
   * TH 2018 to 2024 come from news snippets, not read in full: confirm in TH's annual reports.
   */
  rates: {
    basis: {
      tabung_haji: 'profit distribution after zakat paid by TH',
      asb: 'sen per unit, dividend plus bonus, before any zakat; the 2020 and 2022 totals include an extra bonus on the first 30,000 units',
      epf: 'dividend, before any zakat (EPF is zakatable on withdrawal)',
    },
    tabung_haji_pct: { 2018: 1.25, 2019: 3.05, 2020: 3.1, 2021: 3.1, 2022: 3.1, 2023: 3.1, 2024: 3.25, 2025: 3.5 },
    asb_sen: { 2020: 5.0, 2021: 5.0, 2022: 5.1, 2023: 5.25, 2024: 5.75, 2025: 5.75 },
    epf_conventional_pct: { 2018: 6.15, 2019: 5.45, 2020: 5.2, 2021: 6.1, 2022: 5.35, 2023: 5.5, 2024: 6.3, 2025: 6.15 },
    epf_shariah_pct: { 2018: 5.9, 2019: 5.0, 2020: 4.9, 2021: 5.65, 2022: 4.75, 2023: 5.4, 2024: 6.3, 2025: 6.15 },
  },
} as const
