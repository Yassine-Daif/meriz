import { useToast } from './ui/toastContext'
import { ModelImportDialog } from './ModelImportDialog'
import type { ImportModel } from './ModelImportDialog'
import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { Icon } from './ui/Icon'
import { useEffect, useRef, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import type { McdEditorState } from '../model/mcdReducer'
import type { MpdSettings } from '../model/mpd'
import { fileNameFor, serializeModel } from '../lib/persistence'
import { exportToPdf, exportToPng, exportToSvg } from '../lib/exportImage'
import { saveFileAs } from '../lib/download'
import { ImportFileButton } from './ImportFileButton'
import { ShareLinkDialog } from './ShareLinkDialog'
import { buildShareLink, SHARE_LINK_LIMIT, shareBase } from '../lib/shareLink'

interface FileActionsProps {
  exportImage?: boolean
  exportModel?: boolean
  state: McdEditorState
  /** Réglages MPD (dialecte, surcharges de types), enregistrés avec le modèle. */
  mpdSettings: MpdSettings
  /** Nom du document : il nomme le fichier exporté et y est enregistré. */
  documentName: string
  /** Les exports capturent le DOM du canvas : il faut la vue MCD affichée. */
  mcdVisible: boolean
  /** Crée un nouveau document et l'ouvre. Absent hors de l'espace documents. */
  onNewDocument?: () => void
  /** Importe un fichier comme nouveau document : message d'erreur, ou null. */
  onImportFile?: (file: File) => Promise<string | null>
  /** Reconstruit un MCD depuis un autre outil (SQL, Looping, Mocodo), comme nouveau document. */
  onImportModel?: ImportModel
}

type ExportFormat = 'png' | 'svg' | 'pdf'

/** Les trois exports du schéma : libellé du menu, fichier, message de fin. */
const EXPORTS: Record<ExportFormat, {
  capture: typeof exportToPng
  extension: string
  mime: string
  label: () => string
  description: () => string
  done: () => string
}> = {
  png: { capture: exportToPng, extension: '.png', mime: 'image/png', label: () => t("Exporter le MCD en image PNG"), description: () => t("Image PNG"), done: () => t("Image PNG exportée.") },
  svg: { capture: exportToSvg, extension: '.svg', mime: 'image/svg+xml', label: () => t("Exporter le MCD en SVG (vectoriel)"), description: () => t("Image SVG"), done: () => t("Schéma SVG exporté.") },
  pdf: { capture: exportToPdf, extension: '.pdf', mime: 'application/pdf', label: () => t("Exporter le MCD en PDF (impression)"), description: () => t("Document PDF"), done: () => t("PDF exporté.") },
}

const buttonClass =
  'inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-control border border-line-strong bg-surface px-2.5 py-1.5 text-sm hover:bg-shell'

/**
 * Actions fichier du document courant : Nouveau et Ouvrir créent un
 * autre document (le courant est déjà sauvegardé), Enregistrer exporte
 * le document en fichier, les exports produisent le MCD en PNG, SVG ou PDF.
 */
export function FileActions({
  exportImage = true,
  exportModel = true,
  state,
  mpdSettings,
  documentName,
  mcdVisible,
  onNewDocument,
  onImportFile,
  onImportModel,
}: FileActionsProps) {
  useLanguage()
  const menu = useRef<HTMLDetailsElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [menuAt, setMenuAt] = useState({ left: 12, top: 60, width: 260 })
  useEffect(() => {
    const closeOutside = (event: globalThis.PointerEvent) => { if (event.target instanceof Node && !menu.current?.contains(event.target)) menu.current?.removeAttribute('open') }
    const closeOnResize = () => menu.current?.removeAttribute('open')
    window.addEventListener('resize', closeOnResize)
    document.addEventListener('pointerdown', closeOutside)
    return () => { document.removeEventListener('pointerdown', closeOutside); window.removeEventListener('resize', closeOnResize) }
  }, [])
  const closeMenu = () => menu.current?.removeAttribute('open')
  const setStatus = useToast()
  const { getNodes } = useReactFlow()

  const handleSave = async () => {
    if (!exportModel) return
    const blob = new Blob([serializeModel(state, mpdSettings, documentName)], {
      type: 'application/json',
    })
    const result = await saveFileAs(fileNameFor(documentName), blob, t("Modèle Meriz"), {
      'application/json': ['.json'],
    })
    if (result === 'cancelled') {
      setStatus({ kind: 'info', text: t("Enregistrement annulé.") })
    } else {
      setStatus({
        kind: 'info',
        text: result === 'saved' ? t("Document enregistré en fichier.") : t("Document téléchargé."),
      })
    }
  }

  // Lien à copier à la main quand le presse-papier est refusé.
  const [manualLink, setManualLink] = useState<string | null>(null)
  const base = shareBase()

  const handleShare = async () => {
    if (base === null) {
      setStatus({ kind: 'error', text: t("Erreur : le partage par lien demande la version web de Meriz, ou une adresse publique configurée (VITE_PUBLIC_URL).") })
      return
    }
    const link = buildShareLink(base, state, mpdSettings, documentName)
    if (!link.ok) {
      setStatus({
        kind: 'error',
        text: t("Erreur : modèle trop lourd pour un lien ({0} caractères, limite {1}). Enregistrez une copie en fichier pour le partager.", [link.length, SHARE_LINK_LIMIT]),
      })
      return
    }
    const frozen = t("C'est une copie figée : vos modifications suivantes n'y seront pas.")
    const long = link.long ? ' ' + t("Ce lien est long : certaines messageries peuvent le couper.") : ''
    try {
      await navigator.clipboard.writeText(link.url)
      setStatus({ kind: 'info', text: t("Lien copié.") + ' ' + frozen + long })
    } catch {
      setManualLink(link.url)
      setStatus({ kind: 'info', text: frozen + long })
    }
  }

  const handleImport = async (file: File) => {
    if (!onImportFile) return
    const error = await onImportFile(file)
    if (error) {
      // Fichier invalide : message clair, le document courant reste ouvert.
      setStatus({ kind: 'error', text: t("Erreur : {0}", [error]) })
    }
  }

  const handleExport = async (format: ExportFormat) => {
    if (!exportImage) return
    if (!mcdVisible) {
      setStatus({ kind: 'error', text: t("Erreur : ouvrez la vue MCD pour exporter l'image.") })
      return
    }
    const nodes = getNodes()
    if (nodes.length === 0) {
      setStatus({ kind: 'error', text: t("Erreur : rien à exporter, le modèle est vide.") })
      return
    }
    const viewportElement = document.querySelector<HTMLElement>('.react-flow__viewport')
    if (!viewportElement) {
      setStatus({ kind: 'error', text: t("Erreur : la zone de dessin est introuvable.") })
      return
    }
    const target = EXPORTS[format]
    if (format === 'pdf') setStatus({ kind: 'info', text: t("Préparation du PDF…") })
    try {
      const blob = await target.capture(nodes, viewportElement)
      const fileName = fileNameFor(documentName).replace(/\.meriz\.json$/, target.extension)
      const result = await saveFileAs(fileName, blob, target.description(), { [target.mime]: [target.extension] })
      setStatus({ kind: 'info', text: result === 'cancelled' ? t("Export annulé.") : target.done() })
    } catch {
      setStatus({ kind: 'error', text: t("Erreur : l'export de l'image a échoué.") })
    }
  }

  return (
    <div role="group" aria-label={t("Fichier")} className="editor-file-actions flex min-w-0 flex-wrap items-center gap-1.5">
      <details ref={menu} className="relative" onToggle={event => { if (event.currentTarget.open) { const bounds = event.currentTarget.getBoundingClientRect(); const width = Math.min(260, window.innerWidth - 24); setMenuAt({ left: Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12)), top: bounds.bottom + 6, width }) } }} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); closeMenu(); menu.current?.querySelector('summary')?.focus() } }}>
        <summary className={buttonClass + ' cursor-pointer list-none'}><Icon name="folder" /><span>{t("Fichier")}</span></summary>
        <div style={menuAt} className="editor-file-menu fixed z-50 flex max-w-[calc(100vw-24px)] flex-col gap-1 rounded-card border border-line-strong bg-surface p-2 shadow-soft">
          {onNewDocument && <button type="button" className={buttonClass + ' !justify-start'} onClick={() => { closeMenu(); onNewDocument() }}><Icon name="plus" />{t("Nouveau")}</button>}
          {onImportFile && <ImportFileButton className={buttonClass + ' !justify-start'} onFile={file => { closeMenu(); void handleImport(file) }}><Icon name="folder" />{t("Ouvrir")}</ImportFileButton>}
          {onImportModel && <button type="button" className={buttonClass + ' !justify-start'} onClick={() => { closeMenu(); setImportOpen(true) }}><Icon name="download" />{t("Importer depuis un autre outil")}</button>}
          {exportModel && <button type="button" className={buttonClass + ' !justify-start'} onClick={() => { closeMenu(); void handleSave() }}><Icon name="save" />{t("Enregistrer une copie en fichier")}</button>}
          {exportModel && <button type="button" className={buttonClass + ' !justify-start'} onClick={() => { closeMenu(); void handleShare() }}><Icon name="link" />{t("Partager par lien")}</button>}
          {exportImage && (['png', 'svg', 'pdf'] as const).map(format => <button key={format} type="button" className={buttonClass + ' !justify-start'} disabled={!mcdVisible} onClick={() => { closeMenu(); void handleExport(format) }}><Icon name="image" />{EXPORTS[format].label()}</button>)}
        </div>
      </details>
      {exportModel && <button type="button" className={buttonClass} title={t("Enregistrer une copie en fichier")} aria-label={t("Enregistrer une copie en fichier")} onClick={() => void handleSave()}><Icon name="save" /><span className="hidden md:inline">{t("Enregistrer")}</span></button>}
      {exportModel && base !== null && <button type="button" className={buttonClass} title={t("Partager par lien")} aria-label={t("Partager par lien")} onClick={() => void handleShare()}><Icon name="link" /><span className="hidden xl:inline">{t("Partager")}</span></button>}
      {exportImage && <button type="button" className={buttonClass} disabled={!mcdVisible} title={t("Exporter le MCD en image PNG")} aria-label={t("Exporter le MCD en image PNG")} onClick={() => void handleExport('png')}><Icon name="image" /><span className="hidden lg:inline">{t("Image")}</span></button>}
      <ShareLinkDialog url={manualLink} onClose={() => setManualLink(null)} />
      {onImportModel && <ModelImportDialog open={importOpen} onClose={() => setImportOpen(false)} onCreate={onImportModel} />}
    </div>
  )
}
