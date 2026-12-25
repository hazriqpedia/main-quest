import { Icon, type IconName } from './icons.tsx'

/** The small heading of a side card, with its symbol. */
export function CardLabel({ icon, children }: { icon: IconName; children: string }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
      <Icon name={icon} size={13} />
      {children}
    </h2>
  )
}
