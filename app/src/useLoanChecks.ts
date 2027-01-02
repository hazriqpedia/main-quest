/** The loans as typed, held against the card statements already read. Nothing is written but "It's fine". */
import { useEffect, useMemo, useState } from 'react'
import { checkLoans, saidOf } from '../../domains/money/loan-check.ts'
import type { Commitment, LoanCheck, LoanScanResult } from '../shared.ts'
import { api } from './api.ts'

export function useLoanChecks(month: string, commitments: Commitment[] | undefined) {
  const [scan, setScan] = useState<Pick<LoanScanResult, 'bank' | 'fine'>>()
  useEffect(() => {
    let here = true
    // Only a help: the page works without it, and Find missing loans says what went wrong.
    api<LoanScanResult>('loan-scan', { month }).then((found) => here && setScan(found)).catch(() => undefined)
    return () => { here = false }
  }, [month])

  const checks = useMemo(() => (scan && commitments ? checkLoans({ month, commitments, ...scan.bank }).checks : []), [scan, commitments, month])
  const markFine = async (check: LoanCheck) => {
    const key = check.fix!.key
    await api('check', { method: 'PUT', month: check.month, body: { key, done: true } })
    setScan((now) => now && { ...now, fine: [...now.fine, key] })
  }
  return { checks, fixes: checks.filter((c) => c.fix && !scan!.fine.includes(c.fix.key)), said: saidOf(checks), markFine }
}
