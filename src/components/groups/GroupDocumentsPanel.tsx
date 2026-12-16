import { GroupTemplatePanel } from './GroupTemplatePanel'
import { t } from "../../i18n/runtime"
import { useLanguage } from "../../lib/useLanguage"
import { useCallback, useEffect, useId, useState } from 'react'
import type { ApiClient } from '../../lib/apiClient'
import { deleteCloudDocument, updateCloudDocument } from '../../lib/documentsApi'
import { createGroupDocument, listGroupDocuments } from '../../lib/groupsApi'
import type { GroupDetail, GroupDocument } from '../../lib/groupsApi'
import { serializeModel } from '../../lib/persistence'
import { emptyEditorState } from '../../model/document'
import { DEFAULT_MPD_SETTINGS } from '../../model/mpd'
import { ConfirmDialog } from '../ConfirmDialog'
import { GROUP_PROVENANCE } from '../documentProvenance'
import { DocumentRow } from '../DocumentRow'
import { Button } from '../ui/Button'
import { Notice } from '../ui/Notice'

/** `creatorId` : le créateur du groupe, seul à changer les conventions des documents. */
export type OpenGroupDocument = (groupId: string, groupName: string, documentId: string, creatorId?: number) => void

interface GroupDocumentsPanelProps {
  client: ApiClient
  group: GroupDetail
  onOpenGroupDocument: OpenGroupDocument
  /** Un échec passe par le canal des erreurs, pas par celui des succès. */
  onStatus: (text: string, kind?: 'info' | 'error') => void
}

/** Un nom neuf qui ne reprend pas celui d'un document déjà là. */
function nextName(documents: GroupDocument[]): string {
  const taken = new Set(documents.map((document) => document.name))
  for (let index = 1; index < 1000; index += 1) {
    const candidate = t("Modèle du groupe {0}", [index])
    if (!taken.has(candidate)) return candidate
  }
  return t("Modèle du groupe")
}

/**
 * Les documents partagés du groupe. Tout membre en crée, les ouvre et
 * les modifie ; plusieurs peuvent y être en même temps, et le travail se
 * synchronise en direct. La suppression, elle, reste à l'auteur du
 * document ou au créateur du groupe : c'est le serveur qui tranche, et
 * son refus s'affiche tel quel.
 */
export function GroupDocumentsPanel({ client, group, onOpenGroupDocument, onStatus }: GroupDocumentsPanelProps) {
  useLanguage()
  const titleId = useId()
  const [documents, setDocuments] = useState<GroupDocument[] | null>(group.documents)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [template, setTemplate] = useState<GroupDocument | null>(null)
  const [pendingDelete, setPendingDelete] = useState<GroupDocument | null>(null)

  const reload = useCallback(async () => {
    const result = await listGroupDocuments(client, group.id)
    if (result.ok) {
      setDocuments(result.value)
      setError(null)
    } else {
      setError(result.error.message)
    }
  }, [client, group.id])

  useEffect(() => {
    void reload()
  }, [reload])

  const create = async () => {
    setCreating(true)
    const name = nextName(documents ?? [])
    const result = await createGroupDocument(client, group.id, {
      name,
      content: serializeModel(emptyEditorState(), DEFAULT_MPD_SETTINGS, name),
    })
    setCreating(false)
    if (!result.ok) {
      onStatus(result.error.fieldErrors.content?.[0] ?? result.error.message, 'error')
      return
    }
    await reload()
    onOpenGroupDocument(group.id, group.name, result.value.id, group.creator?.id)
  }

  const rename = async (document: GroupDocument, name: string) => {
    const result = await updateCloudDocument(client, document.id, { name })
    if (result.ok) {
      setDocuments((previous) =>
        (previous ?? []).map((item) => (item.id === document.id ? { ...item, name } : item)),
      )
      onStatus(t("Document renommé en « {0} ».", [name]))
    } else {
      onStatus(result.error.message, 'error')
    }
  }

  const confirmDelete = async () => {
    const document = pendingDelete
    setPendingDelete(null)
    if (!document) return
    const result = await deleteCloudDocument(client, document.id)
    if (result.ok) {
      setDocuments((previous) => (previous ?? []).filter((item) => item.id !== document.id))
      onStatus(t("Document « {0} » supprimé.", [document.name]))
    } else {
      onStatus(result.error.message, 'error')
    }
    await reload()
  }

  return (
    <section aria-labelledby={titleId}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={titleId} className="text-base font-semibold text-ink">
          {t("Documents partagés")}{documents && documents.length > 0 && (
            <span className="font-normal text-ink-soft"> ({documents.length})</span>
          )}
        </h3>
        <Button variant="primary" size="sm" onClick={() => void create()} loading={creating} loadingLabel={t("Création…")}>
          {t("Nouveau document du groupe")}</Button>
      </div>
      <p className="mt-1 text-sm text-ink-soft">
        {t("Ouvrez un document pour travailler dessus. Si plusieurs membres l’ouvrent en même temps, vous vous voyez travailler en direct.")}</p>

      {error && (
        <Notice
          tone="warning"
          announce={false}
          className="mt-3"
          action={
            <Button size="sm" onClick={() => void reload()}>
              {t("Réessayer")}</Button>
          }
        >
          {error}
        </Notice>
      )}

      {documents === null ? (
        <p role="status" className="mt-3 text-sm text-ink-soft">
          {t("Chargement des documents du groupe…")}</p>
      ) : documents.length === 0 ? (
        <p className="mt-3 rounded-card border border-dashed border-line-strong bg-surface p-6 text-center text-sm text-ink-soft">
          {t("Aucun document partagé pour l’instant. Créez le premier.")}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {documents.map((document) => (
            <DocumentRow
              key={document.id}
              meta={document}
              onOpen={() => onOpenGroupDocument(group.id, group.name, document.id, group.creator?.id)}
              onRename={(name) => void rename(document, name)}
              onDistribute={() => setTemplate(document)}
              onRequestDelete={() => setPendingDelete(document)}
              provenance={GROUP_PROVENANCE}
            />
          ))}
        </ul>
      )}

      {template && <GroupTemplatePanel key={template.id} client={client} sourceId={template.id} sourceGroup={group.id} name={template.name} onClose={() => setTemplate(null)} onDone={() => { setTemplate(null); onStatus(t('Modèle diffusé aux groupes sélectionnés.')) }} />}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={t("Supprimer ce document du groupe ?")}
        message={t("« {0} » disparaîtra pour tous les membres. Seul son auteur ou le créateur du groupe peut le supprimer.", [pendingDelete?.name ?? ''])}
        confirmLabel={t("Oui, supprimer")}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  )
}
