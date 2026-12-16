import { Select } from './ui/Select'
import { ForeignKeyActionsControl } from './ForeignKeyActionsControl'
import { SqlTypeControl } from './SqlTypeControl'
import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { Fragment, useCallback, useEffect, useId, useMemo, useState } from 'react'
import { applyNodeChanges, Background, Panel, ReactFlow, ReactFlowProvider } from '@xyflow/react'
import type { NodeChange } from '@xyflow/react'
import type { MpdSettings, MpdTable, SqlDialect } from '../model/mpd'
import { SQL_DIALECTS } from '../model/mpd'
import { ARIA_LABELS } from '../canvas/ariaLabels'
import { TableNode } from '../canvas/TableNode'
import type { TableFlowNode } from '../canvas/TableNode'
import { buildFkEdges, initialTableNodes } from '../canvas/mldToFlow'
import { useTheme } from '../lib/useTheme'
import { EmptyGeneration, ErrorsBanner } from './GenerationNotices'
import { Button } from './ui/Button'
import type { ReactNode } from 'react'

const nodeTypes = { table: TableNode }

interface MpdViewProps {
  tables: MpdTable[]
  hasErrors: boolean
  settings: MpdSettings
  readOnly?: boolean
  onDialectChange: (dialect: SqlDialect) => void
  onOverrideChange: (columnId: string, value: string) => void
  /** Choix de la stratégie d'héritage, présent seulement si le MCD en a besoin. */
  inheritanceControl?: ReactNode
  /**
   * Comme la vue MCD, la vue reste montée quand elle est inactive,
   * simplement masquée : les positions du diagramme survivent.
   */
  isActive: boolean
}

/**
 * Vue MPD : le schéma physique en diagramme (tables typées SQL,
 * flèches de clés étrangères) plus le mappage des types, éditable
 * par colonne et mémorisé. La structure reste dérivée du MCD, seuls
 * le dialecte et les surcharges de types sont mémorisés.
 */
export function MpdView({
  tables,
  hasErrors,
  settings,
  readOnly = false,
  onDialectChange,
  onOverrideChange,
  inheritanceControl,
  isActive,
}: MpdViewProps) {
  useLanguage()
  const dialectSelectId = useId()
  const mappingPanelId = useId()
  const [mappingOpen, setMappingOpen] = useState(true)
  const visibilityClass = isActive ? 'flex min-h-0 flex-1 flex-col' : 'hidden'

  // La vue reste montée quand elle est inactive, et React Flow remplace
  // alors sa taille nulle par une taille d'office : son cadrage partirait
  // faux, les tables minuscules dans un coin. On ne monte donc le canvas
  // qu'au premier affichage, puis on le garde, pour qu'il conserve son
  // zoom et ses positions au retour.
  const [revealed, setRevealed] = useState(isActive)
  useEffect(() => {
    if (isActive) {
      setRevealed(true)
    }
  }, [isActive])

  if (tables.length === 0) {
    return (
      <div className={visibilityClass}>
        <EmptyGeneration viewName={t("MPD (modèle physique de données)")} />
      </div>
    )
  }
  return (
    <section aria-label={t("Vue MPD")} className={visibilityClass}>
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2">
        <label htmlFor={dialectSelectId} className="text-xs font-medium text-ink-soft">
          {t("Dialecte SQL")}</label>
        <Select
          id={dialectSelectId}
          value={settings.dialect}
          disabled={readOnly}
          onValueChange={value => onDialectChange(value as SqlDialect)}
          className="rounded-lg border border-line-strong px-1.5 py-1 font-mono text-xs"
        >
          {SQL_DIALECTS.map((dialect) => (
            <option key={dialect.id} value={dialect.id}>
              {dialect.label}
            </option>
          ))}
        </Select>
        {settings.dialect === 'sqlite' && (
          <p className="text-xs text-ink-soft">{t("SQLite : rien à installer. Les dates sont rangées en texte (AAAA-MM-JJ), les booléens en 0 ou 1.")}</p>
        )}
        <Button
          size="sm"
          aria-expanded={mappingOpen}
          aria-controls={mappingPanelId}
          onClick={() => setMappingOpen((open) => !open)}
        >
          <span aria-hidden="true" className="text-ink-soft">
            {mappingOpen ? '▸' : '◂'}
          </span>
          {t("Mappage des types")}</Button>
        {inheritanceControl}
        <p className="text-xs text-ink-soft">
          {t("Types éditables colonne par colonne, choix mémorisés.")}</p>
      </div>
      <div className="flex min-h-0 flex-1">
        {revealed && <MpdDiagram tables={tables} hasErrors={hasErrors} />}
        {mappingOpen && (
          <TypeMappingPanel
            panelId={mappingPanelId}
            tables={tables}
            readOnly={readOnly}
            onOverrideChange={onOverrideChange}
          />
        )}
      </div>
    </section>
  )
}

function MpdDiagram({ tables, hasErrors }: { tables: MpdTable[]; hasErrors: boolean }) {
  const locale = useLanguage()
  const ariaLabels = useMemo(() => { void locale; return { ...ARIA_LABELS } }, [locale])
  const [nodes, setNodes] = useState<TableFlowNode[]>(() => initialTableNodes(tables))

  // Le MPD suit le MCD : les tables connues gardent leur position,
  // les nouvelles prennent la grille par défaut.
  useEffect(() => {
    void locale
    setNodes((current) => {
      const byId = new Map(current.map((node) => [node.id, node]))
      return initialTableNodes(tables).map((node) => {
        const existing = byId.get(node.id)
        return existing ? { ...node, position: existing.position } : node
      })
    })
  }, [tables, locale])

  const onNodesChange = useCallback((changes: NodeChange<TableFlowNode>[]) => {
    setNodes((current) => applyNodeChanges(changes, current))
  }, [])

  const edges = useMemo(() => buildFkEdges(tables, nodes), [tables, nodes])
  const theme = useTheme()

  return (
    <div className="min-h-0 flex-1 bg-canvas">
      <ReactFlowProvider>
        <ReactFlow<TableFlowNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          nodesConnectable={false}
          ariaLabelConfig={ariaLabels}
          colorMode={theme.resolved}
          deleteKeyCode={null}
          proOptions={{ hideAttribution: true }}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        >
          <Background gap={16} />
          {hasErrors && (
            <Panel position="top-left">
              <ErrorsBanner />
            </Panel>
          )}
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  )
}

/**
 * Mappage des types : type conceptuel → type SQL éditable par colonne.
 * Colonne latérale repliable, à droite du diagramme.
 */
function TypeMappingPanel({
  readOnly,
  panelId,
  tables,
  onOverrideChange,
}: {
  panelId: string
  tables: MpdTable[]
  readOnly?: boolean
  onOverrideChange: (columnId: string, value: string) => void
}) {
  useLanguage()
  return (
    <section
      id={panelId}
      aria-label={t("Mappage des types")}
      className="w-full min-w-0 shrink-0 overflow-auto border-l border-line bg-surface p-3 sm:w-1/2 sm:p-4"
    >
      <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-card border border-line text-sm shadow-soft">
        <thead className="sticky top-0 z-10">
          <tr>
            {[t("Colonne"), t("Type proposé"), t("Type SQL")].map((label) => (
              <th
                key={label}
                scope="col"
                className="border-b border-line bg-shell px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tables.map((table) => (
            <Fragment key={table.id}>
              <tr>
                <th
                  scope="colgroup"
                  colSpan={3}
                  className="border-b border-line bg-accent-soft px-3 py-1.5 text-left text-xs font-semibold tracking-tight text-ink"
                >
                  {table.name}
                </th>
              </tr>
              {table.columns.map((column, index) => (
                <tr key={column.id} className={index % 2 === 1 ? 'bg-shell/50' : ''}>
                  <td className="border-b border-line px-3 py-1.5 font-mono text-code">
                    {column.name}
                    {column.isPrimaryKey && (
                      <span className="ml-1.5 rounded-sm border border-line bg-accent-soft px-1 text-nano font-medium text-accent-ink">
                        {t("PK")}</span>
                    )}
                  </td>
                  <td className="border-b border-line px-3 py-1.5 font-mono text-code text-ink-soft">
                    {column.proposedType}
                  </td>
                  <td className="border-b border-line px-3 py-1.5">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {column.references ? <code className="min-w-0 break-all text-micro">{column.sqlType}</code> : <SqlTypeControl compact property={{ id: column.id, name: column.name, type: column.conceptualType }} />}
                      {/* Une clé composée n'a qu'une contrainte : ses actions se règlent sur sa première colonne. */}
                      {column.references && table.columns.find((other) => other.references?.group === column.references?.group) === column && (
                        <ForeignKeyActionsControl group={column.references.group} column={column.name} />
                      )}
                      {column.overridden && (
                        <button
                          type="button"
                          aria-label={t("Revenir au type proposé pour {0}", [column.name])}
                          disabled={readOnly}
                          title={t("Revenir à {0}", [column.proposedType])}
                          onClick={() => onOverrideChange(column.id, '')}
                          className="shrink-0 rounded-control border border-line-strong px-1.5 py-0.5 text-xs hover:bg-surface-soft"
                        >
                          ↺
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  )
}
