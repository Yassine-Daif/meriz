import { t } from "../i18n/runtime"
import type { ImportModel } from './ModelImportDialog'
import { useLanguage } from "../lib/useLanguage"
import type { McdEditorState } from '../model/mcdReducer'
import type { MpdSettings } from '../model/mpd'
import type { SaveStatus } from '../lib/documentRepository'
import { AccountStatus } from './AccountStatus'
import { FileActions } from './FileActions'
import { DocumentNameField } from './DocumentNameField'
import { SyncStatus } from './SyncStatus'

import { PresenceRoster } from './PresenceRoster'
import type { PresenceControls } from './PresenceRoster'
import type { CollabUser, RemotePresence } from '../model/collabProvider'
import { BackButton } from './ui/BackButton'
import { Badge } from './ui/Badge'
import { Lockup } from './ui/Lockup'
import { PreferencesControl } from './ui/PreferencesControl'


interface TopBarProps {
  exportImage?: boolean
  exportModel?: boolean
  state: McdEditorState
  mpdSettings: MpdSettings
  documentName: string
  /** Renommage : absent quand le contenu n'est pas un document personnel. */
  onRename?: (name: string) => Promise<boolean>
  onBackToDocuments: () => void
  /** Nature du contenu ouvert (ex. « Base du devoir »), quand ce n'est pas un document. */
  contentLabel?: string
  /** Libellé du bouton de retour, adapté à la page d'origine. */
  backLabel?: string
  onNewDocument?: () => void
  onImportFile?: (file: File) => Promise<string | null>
  onImportModel?: ImportModel
  /** État de la sauvegarde automatique du document. */
  syncStatus: SaveStatus
  onRetrySync: () => void
  /** Espace cloud : l'état d'envoi est affiché. */
  cloud: boolean
  saveDelegated?: boolean
  /** Consultation seule : ni historique, ni état d'envoi. */
  readOnly?: boolean
  /** Co-édition : qui d'autre est là, en pastilles. */
  participants?: CollabUser[]
  others?: RemotePresence[]
  /** Prof en tête, aller à une personne, la suivre. */
  presence?: PresenceControls
  mcdVisible: boolean
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

const undoButtonClass =
  'inline-flex min-h-9 min-w-9 items-center justify-center rounded-control border border-line-strong bg-surface text-ink transition-colors duration-150 hover:bg-surface-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40'

/**
 * Barre supérieure de l'éditeur : marque, retour aux documents, nom du
 * document courant, annuler/rétablir, actions fichier.
 */
export function TopBar({
  exportImage,
  exportModel,
  state,
  mpdSettings,
  documentName,
  onRename,
  onBackToDocuments,
  contentLabel,
  backLabel = t("Retour"),
  onNewDocument,
  onImportFile,
  onImportModel,
  syncStatus,
  onRetrySync,
  cloud,
  saveDelegated = false,
  readOnly = false,
  participants,
  others = [],
  presence,
  mcdVisible,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: TopBarProps) {
  useLanguage()
  return (
    <header data-local={!cloud} className="editor-header border-b border-line bg-surface text-ink">
      <div className="editor-document-row">
      <h1 className="hidden shrink-0 items-center sm:flex">
        <Lockup size={26} label={t("Meriz")} />
      </h1>
      <div className="editor-document-identity">
        <BackButton
          framed
          label={backLabel}
          onClick={onBackToDocuments}
          aria-label={t("{0} : fermer le modèle et revenir à la page précédente", [backLabel])}
          title={t("Fermer le modèle et revenir à la page précédente")}
        />
        {onRename ? (
          <DocumentNameField name={documentName} onRename={onRename} />
        ) : (
          // Base ou corrigé d'un devoir : le titre vient du devoir, il ne
          // se renomme pas depuis l'outil de dessin.
          <p className="flex min-w-0 items-center gap-2">
            {contentLabel && <Badge tone="accent" title={contentLabel}>{contentLabel}</Badge>}
            <span className="truncate text-sm font-semibold text-ink">{documentName}</span>
          </p>
        )}
        {readOnly && <Badge tone="sky">{t("Lecture seule")}</Badge>}
      </div>
      </div>
      <div className="editor-actions-row">
      {!readOnly && (
      <div role="group" aria-label={t("Historique")} className="flex gap-1">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label={t("Annuler (Ctrl+Z)")}
          title={t("Annuler (Ctrl+Z)")}
          aria-keyshortcuts="Control+Z"
          className={undoButtonClass}
        >
          <svg {...iconProps}>
            <path d="M8.5 5 4 9.5 8.5 14" />
            <path d="M4 9.5h10a6 6 0 0 1 0 12h-3" transform="translate(0,-2.5)" />
          </svg>
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label={t("Rétablir (Ctrl+Y)")}
          title={t("Rétablir (Ctrl+Y)")}
          aria-keyshortcuts="Control+Y"
          className={undoButtonClass}
        >
          <svg {...iconProps}>
            <path d="M15.5 5 20 9.5 15.5 14" />
            <path d="M20 9.5H10a6 6 0 0 0 0 12h3" transform="translate(0,-2.5)" />
          </svg>
        </button>
      </div>
      )}
      <FileActions
        exportImage={exportImage}
        exportModel={exportModel}
        state={state}
        mpdSettings={mpdSettings}
        documentName={documentName}
        mcdVisible={mcdVisible}
        onNewDocument={onNewDocument}
        onImportFile={onImportFile}
        onImportModel={onImportModel}
      />
      {!readOnly && !saveDelegated && <SyncStatus status={syncStatus} onRetry={onRetrySync} cloud={cloud} />}

      </div>
      <div className="editor-personal-row">
        {participants && <div className="editor-participants flex items-center gap-2" data-empty={participants.length === 0}>
          {/* Distingue les autres de son propre compte, posé juste à côté. */}
          <span className="hidden shrink-0 text-xs text-ink-soft lg:inline">{t("Avec vous")}</span>
          <PresenceRoster participants={participants} others={others} teacherFirst={presence?.teacherFirst ?? true} following={presence?.following ?? null} onGoTo={presence?.onGoTo} onFollow={presence?.onFollow} />
        </div>}
        <div className="editor-personal-actions"><AccountStatus compact /><PreferencesControl /></div>
      </div>
    </header>
  )
}
