import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

interface ConventionGroupProps {
  title: string
  /** Ouvert au départ quand une de ses règles est active. */
  active: boolean
  children: ReactNode
}

/**
 * Un groupe repliable de l'écran des conventions (Tables, Clés
 * étrangères...). Le titre dit si une règle du groupe est active, en
 * toutes lettres, pas seulement par la couleur.
 */
export function ConventionGroup({ title, active, children }: ConventionGroupProps) {
  useLanguage()
  const [open, setOpen] = useState(active)
  // Une règle qui s'allume (réglage du devoir, autre personne) ouvre son groupe.
  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !wasActive.current) setOpen(true)
    wasActive.current = active
  }, [active])
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group rounded-lg border border-line">
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none">▸</span>
        <span className="min-w-0 flex-1">{title}</span>
        {active && <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs font-medium text-ink-soft">{t("Actif")}</span>}
      </summary>
      <div className="flex flex-col gap-3 border-t border-line px-2 pb-3 pt-2">{children}</div>
    </details>
  )
}
