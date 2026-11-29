/** Where a saving goes. Typing an account's name links it, so ticking adds to its balance. */
import { useId } from 'react'
import type { Records } from '../../shared.ts'

type Accounts = Records['accounts']

/** The account a saving goes to: the one it already points at, or one with the same name. */
export function linkFor(name: string, current: string | undefined, accounts: Accounts): string {
  if (current && accounts.some((a) => a.id === current)) return current
  // Gold is held in grams; ringgit cannot be added to it.
  const named = accounts.find((a) => a.unit === 'RM' && a.name.toLowerCase() === name.trim().toLowerCase())
  return named?.id ?? current ?? ''
}

export function AccountInput({ value, accounts, onChange, className }: {
  value: string
  accounts: Accounts
  onChange: (name: string, account: string) => void
  className: string
}) {
  const list = useId()
  return (
    <>
      <input aria-label="Saved to" placeholder="Saved to" list={list} autoComplete="off" className={className} value={value} onChange={(e) => onChange(e.target.value, linkFor(e.target.value, undefined, accounts))} />
      <datalist id={list}>
        {accounts.filter((a) => a.unit === 'RM').map((a) => <option key={a.id} value={a.name} />)}
      </datalist>
    </>
  )
}
