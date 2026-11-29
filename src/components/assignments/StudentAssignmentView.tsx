import { t } from "../../i18n/runtime"
import { useLanguage } from "../../lib/useLanguage"
import { useCallback, useEffect, useState } from 'react'
import type { ApiClient, ApiError } from '../../lib/apiClient'
import { displayName } from '../../lib/authApi'
import { assignmentTypeLabel, formatDueDate, startAssignmentWork } from '../../lib/assignmentsApi'
import type { Assignment, StartedWork } from '../../lib/assignmentsApi'
import { getCloudDocument, updateCloudDocument } from '../../lib/documentsApi'
import { formatDate } from '../../lib/formatDate'
import { getLastObservedAt } from '../../lib/liveApi'
import { emptyEditorState } from '../../model/document'
import { DEFAULT_MPD_SETTINGS } from '../../model/mpd'
import { parseModelFile, serializeModel } from '../../lib/persistence'
import { formatSubmittedAt, getMySubmission, submitWork } from '../../lib/submissionsApi'
import type { Submission } from '../../lib/submissionsApi'
import type { WorkLinks } from '../../lib/workDocuments'
import { ConfirmDialog } from '../ConfirmDialog'
import { BackButton } from '../ui/BackButton'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Notice } from '../ui/Notice'
import { AssignmentImagePreview } from './AssignmentImagePreview'
import type { OpenReadOnlyModel, OpenWorkDocument } from './types'

interface StudentAssignmentViewProps {
  client: ApiClient
  classroomId: string
  assignment: Assignment
  /** Mon rendu déjà connu, s'il y en a un. */
  initialSubmission: Submission | null
  workLinks: WorkLinks
  onBack: (message: string | null) => void
  onOpenWorkDocument: OpenWorkDocument
  onOpenReadOnlyModel: OpenReadOnlyModel
  /**
   * Mode examen : pas de retour vers le reste de Meriz, pas de corrigé,
   * et un seul rendu, que le serveur fige jusqu'à la fin de l'épreuve.
   */
  exam?: boolean
  /** Le rendu vient de partir. */
  onSubmitted?: () => void
}

/**
 * Un devoir vu par l'élève : la consigne, son travail, et son rendu.
 *
 * Le travail est un document personnel ordinaire, enregistré tout seul.
 * Il n'arrive chez le prof qu'au clic sur Rendre. Une fois le rendu noté,
 * le serveur le verrouille : l'écran le dit et n'offre plus de rendre.
 */
export function StudentAssignmentView({
  client,
  classroomId,
  assignment,
  initialSubmission,
  workLinks,
  onBack,
  onOpenWorkDocument,
  onOpenReadOnlyModel,
  exam = false,
  onSubmitted,
}: StudentAssignmentViewProps) {
  useLanguage()
  const [submission, setSubmission] = useState<Submission | null>(initialSubmission)
  const [workId, setWorkId] = useState<string | null>(() => workLinks.get(assignment.id))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  // Heure de dernière lecture de mon travail par mon prof, s'il y en a eu.
  const [observedAt, setObservedAt] = useState<string | null>(null)

  const locked = submission?.status === 'graded'
  const frozen = exam && submission !== null

  // Relecture du rendu à l'ouverture : la note a pu arriver entre-temps.
  // Un rendu absent est un état normal, pas une erreur à afficher.
  useEffect(() => {
    let active = true
    void getMySubmission(client, assignment.id).then((result) => {
      if (!active) return
      if (result.ok) {
        setSubmission(result.value)
      } else if (result.error.kind === 'not_found') {
        setSubmission(null)
      }
    })
    return () => {
      active = false
    }
  }, [client, assignment.id])

  // Transparence : quand mon travail a été lu. Une seule lecture à
  // l'ouverture du devoir, cette heure raconte le passé.
  useEffect(() => {
    if (!assignment.liveTracking || workId === null) {
      return
    }
    let active = true
    void getLastObservedAt(client, workId).then((result) => {
      if (active && result.ok) {
        setObservedAt(result.value)
      }
    })
    return () => {
      active = false
    }
  }, [client, assignment.liveTracking, workId])

  /** Retient le document de travail, puis ouvre l'outil dessus. */
  const linkAndOpen = useCallback(
    async (documentId: string) => {
      workLinks.set(assignment.id, documentId)
      setWorkId(documentId)
      const failure = await onOpenWorkDocument(classroomId, assignment.id, documentId, assignment.liveTracking)
      if (failure) {
        // Document disparu : le lien ne vaut plus rien, on repart de zéro.
        workLinks.clear(assignment.id)
        setWorkId(null)
        setError(failure.message)
      }
    },
    [workLinks, assignment.id, assignment.liveTracking, classroomId, onOpenWorkDocument],
  )

  /**
   * Le serveur donne à une page blanche un contenu neutre, que l'outil ne
   * sait pas lire. On écrit donc aussitôt un vrai modèle, celui du rendu
   * quand on en reprend un, sinon un modèle vide. Ce premier
   * enregistrement est aussi ce qui rend l'élève observable.
   *
   * La décision se prend sur la lisibilité du contenu, jamais sur le
   * code de la réponse : un travail déjà commencé n'est pas écrasé.
   */
  const ensureReadableWork = useCallback(
    async (work: StartedWork, fallbackContent: string | null): Promise<ApiError | null> => {
      if (parseModelFile(work.document.content).ok) {
        return null
      }
      const content =
        fallbackContent ?? serializeModel(emptyEditorState(), DEFAULT_MPD_SETTINGS, assignment.title)
      const written = await updateCloudDocument(client, work.document.id, { content })
      return written.ok ? null : written.error
    },
    [client, assignment.title],
  )

  /**
   * Commencer : le serveur crée le travail rattaché au devoir, avec la
   * base s'il y en a une. Rappelé plus tard, il rend le même document.
   */
  const startWork = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const started = await startAssignmentWork(client, assignment.id)
    if (!started.ok) {
      setBusy(false)
      setError(started.error.fieldErrors.content?.[0] ?? started.error.message)
      return
    }
    const failure = await ensureReadableWork(started.value, null)
    setBusy(false)
    if (failure) {
      setError(failure.message)
      return
    }
    await linkAndOpen(started.value.document.id)
  }

  /**
   * Autre appareil, cache vidé : le serveur rend le travail rattaché, que
   * l'on rouvre tel quel. S'il n'en existait aucun, le document neuf
   * reçoit le contenu du rendu : rien n'est perdu.
   */
  const resumeFromSubmission = async () => {
    if (busy || !submission) return
    setBusy(true)
    setError(null)
    const started = await startAssignmentWork(client, assignment.id)
    if (!started.ok) {
      setBusy(false)
      setError(started.error.message)
      return
    }
    const failure = await ensureReadableWork(started.value, submission.content)
    setBusy(false)
    if (failure) {
      setError(failure.message)
      return
    }
    await linkAndOpen(started.value.document.id)
  }

  const openWork = async () => {
    if (busy || workId === null) return
    setBusy(true)
    setError(null)
    const failure = await onOpenWorkDocument(classroomId, assignment.id, workId, assignment.liveTracking)
    setBusy(false)
    if (failure) {
      workLinks.clear(assignment.id)
      setWorkId(null)
      setError(`${failure.message} Vous pouvez repartir de la consigne.`)
    }
  }

  const submit = async () => {
    setConfirmSubmit(false)
    if (busy || workId === null) return
    setBusy(true)
    setError(null)
    setStatus(null)
    // Le contenu est relu auprès du serveur : jamais une version tronquée.
    const document = await getCloudDocument(client, workId)
    if (!document.ok) {
      setBusy(false)
      setError(document.error.message)
      return
    }
    const sent = await submitWork(client, assignment.id, document.value.content)
    setBusy(false)
    if (!sent.ok) {
      setError(sent.error.fieldErrors.content?.[0] ?? sent.error.message)
      return
    }
    setSubmission(sent.value)
    onSubmitted?.()
    setStatus(sent.value.isLate ? t("Travail rendu, après l’échéance.") : t("Travail rendu."))
  }

  const overdue = assignment.dueAt !== null && new Date(assignment.dueAt).getTime() < Date.now()

  return (
    <section aria-labelledby="devoir-eleve-titre" className="flex flex-col gap-4">
      {!exam && (
        <div>
          <BackButton label={t("Retour aux exercices")} onClick={() => onBack(null)} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="devoir-eleve-titre" className="text-lg font-semibold tracking-tight text-ink">
          {assignment.title}
        </h3>
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge tone="sky">{assignmentTypeLabel(assignment.type)}</Badge>
          {submission && (
            <Badge tone={locked ? 'accent' : 'sage'}>{locked ? t("Noté") : t("Rendu")}</Badge>
          )}
          {submission?.isLate && <Badge tone="apricot">{t("Rendu en retard")}</Badge>}
        </span>
      </div>

      <p className="text-sm text-ink-soft">{formatDueDate(assignment.dueAt)}</p>

      <p role="status" aria-live="polite" className="min-h-5 text-sm text-ink-soft">
        {status}
      </p>

      {error && (
        <Notice tone="error" title={t("Action impossible")}>
          {error}
        </Notice>
      )}

      {locked && submission && (
        <Notice tone="success" title={t("Note : {0}", [submission.grade ?? ''])}>
          {submission.feedback ? (
            <span className="whitespace-pre-wrap">{submission.feedback}</span>
          ) : (
            t("Votre prof n’a pas laissé de commentaire.")
          )}
          {submission.gradedBy && (
            <span className="mt-1 block text-ink-soft">{t("Corrigé par {0}", [displayName(submission.gradedBy)])}</span>
          )}
          <span className="mt-1 block text-ink-soft">
            {t("Votre rendu est verrouillé tant que la note reste en place.")}</span>
        </Notice>
      )}

      {frozen && (
        <Notice tone="success" announce={false} title={t("Rendu reçu")}>
          {t("Votre travail est figé jusqu’à la fin de l’examen. Vous pouvez encore le relire, sans le modifier.")}
        </Notice>
      )}

      {assignment.liveTracking && (
        <Notice tone="info" announce={false} title={t("Votre prof peut suivre cet exercice")}>
          {t("Il voit votre modèle évoluer en direct, sans pouvoir y toucher. Il ne voit ni vos autres documents, ni votre travail sur d’autres devoirs. S’il décide de corriger avec vous, dans le même modèle, l’outil vous le dira clairement.")}<span className="mt-1 block text-ink-soft">
            {observedAt !== null ? (
              <>
                {t("Dernière lecture de votre travail : ")}<time dateTime={observedAt}>{formatDate(observedAt)}</time>.
              </>
            ) : (
              t("Votre travail n’a pas encore été lu.")
            )}
          </span>
        </Notice>
      )}

      <Card as="section" aria-labelledby="consigne-titre">
        <h4 id="consigne-titre" className="text-base font-semibold text-ink">
          {t("Consigne")}</h4>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">{assignment.instructions}</p>
        {assignment.hasImage && (
          <div className="mt-3">
            <AssignmentImagePreview client={client} assignmentId={assignment.id} title={assignment.title} />
          </div>
        )}
      </Card>

      <Card as="section" aria-labelledby="travail-titre">
        <h4 id="travail-titre" className="text-base font-semibold text-ink">
          {t("Mon travail")}</h4>
        <p className="mt-1 text-sm text-ink-soft">
          {workId !== null
            ? assignment.liveTracking
              ? t("Votre travail est un document personnel : il s’enregistre tout seul. Votre prof peut le regarder pendant ce devoir, mais le rendre reste votre geste.")
              : t("Votre travail est un document personnel : il s’enregistre tout seul, et n’est remis à votre prof qu’au clic sur Rendre.")
            : submission
              ? t("Votre travail n’est pas ouvert sur cet appareil. Vous pouvez reprendre le travail enregistré dans votre compte.")
              : assignment.hasBase
                ? t("Votre prof a préparé une base. Vous en obtiendrez une copie à vous, modifiable.")
                : t("Vous partirez d’une page blanche, dans l’outil de modélisation.")}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {workId !== null ? (
            <Button variant="primary" onClick={() => void openWork()} disabled={busy}>
              {t("Ouvrir mon travail")}</Button>
          ) : submission ? (
            <Button variant="primary" onClick={() => void resumeFromSubmission()} disabled={busy}>
              {t("Reprendre mon travail")}</Button>
          ) : (
            <Button variant="primary" onClick={() => void startWork()} disabled={busy}>
              {t("Commencer")}</Button>
          )}

          {!locked && !frozen && (
            <Button
              variant="secondary"
              onClick={() => setConfirmSubmit(true)}
              disabled={busy || workId === null}
            >
              {submission ? t("Rendre à nouveau") : t("Rendre")}
            </Button>
          )}
          <p role="status" aria-live="polite" className="text-sm text-ink-soft empty:hidden">
            {busy ? t("Un instant…") : ''}
          </p>
        </div>

        {!locked && !frozen && workId === null && (
          <p className="mt-2 text-sm text-ink-soft">{t("Commencez votre travail avant de le rendre.")}</p>
        )}

        {submission && (
          <p className="mt-3 text-sm text-ink-soft">
            {formatSubmittedAt(submission.submittedAt)}
            {submission.isLate && t(", après l’échéance")}.
          </p>
        )}
      </Card>

      {!exam && assignment.solutionContent !== null && (
        <Card as="section" aria-labelledby="corrige-titre">
          <h4 id="corrige-titre" className="text-base font-semibold text-ink">
            {t("Corrigé")}</h4>
          <p className="mt-1 text-sm text-ink-soft">
            {t("Votre prof a libéré le corrigé. Il s’ouvre en consultation, sans rien modifier.")}</p>
          <div className="mt-3">
            <Button
              variant="secondary"
              onClick={() =>
                onOpenReadOnlyModel({
                  classroomId,
                  assignmentId: assignment.id,
                  submissionId: null,
                  key: `${assignment.id}:corrige`,
                  name: assignment.title,
                  label: t("Corrigé"),
            labelMessage: { source: "Corrigé", values: [] },
                  content: assignment.solutionContent ?? '',
                })
              }
            >
              {t("Voir le corrigé")}</Button>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={confirmSubmit}
        title={submission ? t("Rendre une nouvelle version") : t("Rendre mon travail")}
        message={
          t("Votre prof verra le modèle tel qu'il est enregistré maintenant.") +
          (submission ? t(" Cette version remplacera la précédente.") : '') +
          (overdue ? t(" L’échéance est passée : le rendu sera marqué en retard.") : '')
        }
        confirmLabel={submission ? t("Rendre à nouveau") : 'Rendre'}
        onConfirm={() => void submit()}
        onCancel={() => setConfirmSubmit(false)}
      />
    </section>
  )
}
