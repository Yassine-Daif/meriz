import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useId } from 'react'
import { FOREIGN_KEY_ACTIONS } from '../model/mpd'
import type { ForeignKeyAction } from '../model/mpd'
import { useSqlTypes } from './sqlTypesContext'
import { Select } from './ui/Select'

const NO_ACTION = 'none'

const ACTION_LABELS: Record<ForeignKeyAction, string> = { cascade: 'CASCADE', 'set-null': 'SET NULL', restrict: 'RESTRICT' }

/**
 * ON DELETE et ON UPDATE d'une clé étrangère, dans la vue MPD. « NO
 * ACTION », le comportement par défaut des bases, n'écrit rien.
 */
export function ForeignKeyActionsControl({ group, column }: { group: string; column: string }) {
  useLanguage()
  const { settings, dispatch, readOnly } = useSqlTypes()
  const deleteId = useId()
  const updateId = useId()
  const actions = settings.foreignKeyActions?.[group]
  const choose = (side: 'onDelete' | 'onUpdate', value: string) =>
    dispatch({ type: 'SET_FOREIGN_KEY_ACTION', group, side, action: FOREIGN_KEY_ACTIONS.find((candidate) => candidate === value) ?? null })
  const select = (id: string, side: 'onDelete' | 'onUpdate', label: string) => (
    <span className="flex items-center gap-1">
      <label htmlFor={id} className="text-nano font-medium text-ink-soft">{label}</label>
      <Select
        id={id}
        value={actions?.[side] ?? NO_ACTION}
        disabled={readOnly}
        aria-label={t("{0} de la clé {1}", [label, column])}
        onValueChange={(value) => choose(side, value)}
        className="rounded-lg border border-line-strong px-1 py-0.5 font-mono text-nano"
      >
        <option value={NO_ACTION}>NO ACTION</option>
        {FOREIGN_KEY_ACTIONS.map((action) => <option key={action} value={action}>{ACTION_LABELS[action]}</option>)}
      </Select>
    </span>
  )
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2">
      {select(deleteId, 'onDelete', 'ON DELETE')}
      {select(updateId, 'onUpdate', 'ON UPDATE')}
    </span>
  )
}
