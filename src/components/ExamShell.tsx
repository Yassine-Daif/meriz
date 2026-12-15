import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useEffect, useState } from 'react'
import type { ApiClient } from '../lib/apiClient'
import type { ApiUser } from '../lib/authApi'
import { getAssignment } from '../lib/assignmentsApi'
import type { Assignment } from '../lib/assignmentsApi'
import { browserStorage } from '../lib/browserStorage'
import type { ActiveExam } from '../lib/examApi'
import { createWorkLinks } from '../lib/workDocuments'
import { AccountStatus } from './AccountStatus'
import { StudentAssignmentView } from './assignments/StudentAssignmentView'
import type { OpenReadOnlyModel, OpenWorkDocument } from './assignments/types'
import { Button } from './ui/Button'
import { Lockup } from './ui/Lockup'
import { Notice } from './ui/Notice'
import { PreferencesControl } from './ui/PreferencesControl'
import { SkipLink } from './ui/SkipLink'

interface ExamShellProps {
  user: ApiUser
  client: ApiClient
  exam: ActiveExam
  onOpenWorkDocument: OpenWorkDocument
  onOpenReadOnlyModel: OpenReadOnlyModel
  /** Le rendu vient de partir : relire l'état de l'examen. */
  onSubmitted: () => void
}

/**
 * L'espace de l'élève pendant un examen : l'épreuve, rien d'autre. Ni
 * navigation, ni documents personnels, ni groupes. Le serveur ferme de
 * toute façon ces routes. Ce cadre dit aussi ce qu'il ne peut pas faire :
 * une page web ne verrouille pas l'ordinateur.
 */
export function ExamShell({ user, client, exam, onOpenWorkDocument, onOpenReadOnlyModel, onSubmitted }: ExamShellProps) {
  useLanguage()
  const [workLinks] = useState(() => createWorkLinks(browserStorage().storage, String(user.id)))
  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  // Le serveur sait quel document porte mon épreuve : le lien local suit.
  useEffect(() => {
    if (exam.documentId !== null && workLinks.get(exam.assignmentId) !== exam.documentId) {
      workLinks.set(exam.assignmentId, exam.documentId)
    }
  }, [exam.assignmentId, exam.documentId, workLinks])

  useEffect(() => {
    let active = true
    void getAssignment(client, exam.assignmentId).then((result) => {
      if (!active) return
      if (result.ok) {
        setAssignment(result.value)
        setError(null)
      } else {
        setError(result.error.message)
      }
    })
    return () => {
      active = false
    }
  }, [client, exam.assignmentId, attempt])

  return (
    <div className="flex min-h-dvh flex-col bg-shell font-sans text-ink">
      <SkipLink />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-4 py-2.5 sm:px-6">
        <Lockup size={30} label={t("Meriz")} />
        <span className="text-sm font-semibold text-ink">{t("Examen en cours")}</span>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <PreferencesControl showAds={false} />
          <AccountStatus compact />
        </div>
      </header>

      <main id="contenu" className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6">
        <Notice tone="warning" announce={false} title={t("Mode examen")}>
          <p>{t("Votre professeur a lancé un examen. Meriz n’ouvre que cette épreuve jusqu’à ce qu’il l’arrête : vos documents, vos groupes et vos autres devoirs reviennent ensuite.")}</p>
          <p className="mt-1.5">{t("Meriz enregistre votre travail et signale à votre professeur quand vous quittez cet onglet. Il ne bloque pas le reste de l’ordinateur.")}</p>
        </Notice>

        {error && (
          <Notice tone="error" title={t("Épreuve indisponible")}>
            <p>{error}</p>
            <Button size="sm" className="mt-2" onClick={() => setAttempt((count) => count + 1)}>
              {t("Réessayer")}</Button>
          </Notice>
        )}

        {!assignment && !error && <p role="status" className="text-sm text-ink-soft">{t("Ouverture de l’épreuve…")}</p>}

        {assignment && (
          <StudentAssignmentView
            client={client}
            classroomId={exam.classroomId}
            assignment={assignment}
            initialSubmission={null}
            workLinks={workLinks}
            onBack={() => {}}
            onOpenWorkDocument={onOpenWorkDocument}
            onOpenReadOnlyModel={onOpenReadOnlyModel}
            exam
            onSubmitted={onSubmitted}
          />
        )}
      </main>
    </div>
  )
}
