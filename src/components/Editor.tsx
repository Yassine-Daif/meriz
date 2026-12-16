import { assignmentViews, effectiveTools } from '../lib/assignmentInterface'
import type { ImportModel } from './ModelImportDialog'
import type { AssignmentInterface, ExamTools } from '../lib/assignmentInterface'
import { visibleViews } from '../lib/interfaceMode'
import type { InterfaceMode } from '../lib/interfaceMode'
import { SqlTypesContext } from './sqlTypesContext'
import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import type { McdEditorState } from '../model/mcdReducer'
import { useViewEntrance } from './useViewEntrance'
import { isSafeReload, registerUpdateGuard } from '../lib/updateSafety'
import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { PageLoading } from './ui/PageLoading'
import { preload } from '../lib/whenIdle'
import { ReactFlowProvider } from '@xyflow/react'
import type { OpenedDocument } from '../model/document'
import { validate, validationErrors } from '../model/validate'
import { mcdToMld } from '../model/mld'
import { buildMpd, DEFAULT_INHERITANCE_STRATEGY } from '../model/mpd'
import type { InheritanceStrategy, MpdSettings, SqlDialect } from '../model/mpd'
import { findAssociation, findEntity, findLeg, findSpecialization, specializationsOf } from '../model/queries'
import type { DocumentSaver, SaveStatus } from '../lib/documentRepository'
import { isEditableTarget } from '../lib/keyboard'
import { EMPTY_SELECTION } from '../canvas/selection'
import type { CanvasSelection } from '../canvas/selection'
import type { ViewId } from './views'
import { useModelDoc } from './useModelDoc'
import { useCollaboration } from './useCollaboration'
import { useSharedSeed } from './useSharedSeed'
import type { CollaborationInfo } from './useCollaboration'
import { InheritanceStrategyControl } from './InheritanceStrategyControl'
import { inheritanceNotices } from '../model/inheritance'
import { SharedCopyNotice } from './SharedCopyNotice'
import { CollaborationBanner } from './CollaborationBanner'
import { ConventionsNotice } from './ConventionsNotice'
import { ReviewConventionsNotice } from './ReviewConventionsNotice'
import { ConventionsHistoryDialog } from './ConventionsHistoryDialog'
import { ConventionsControlContext } from './conventionsControl'
import { canEditConventions, conventionAuthor, isConventionAction, stampConventionAction } from './conventionsAccess'
import { useConventionsNotice } from './useConventionsNotice'
import { SessionContext } from './sessionContext'
import type { McdAction } from '../model/mcdReducer'
import { conventionsDiffer, withAssignmentConventions } from '../lib/assignmentConventions'
import type { AssignmentConventions } from '../lib/assignmentConventions'
import { newId } from '../lib/id'
import { useToast } from './ui/toastContext'
import { rosterOf } from './presenceList'
import type { RosterEntry } from './presenceList'
import type { PresenceFocus } from '../canvas/deadZone'
import type { CommentsAccess } from './useComments'
import { TopBar } from './TopBar'
import { NavRail } from './NavRail'
import { McdView } from './McdView'
import { DictionaryView } from './DictionaryView'
import { MldView } from './MldView'
import { MpdView } from './MpdView'
import { ConfirmDialog } from './ConfirmDialog'
import { SkipLink } from './ui/SkipLink'

/*
 * Les vues absentes à l'ouverture arrivent à la demande, en un morceau
 * préchargé dès que l'éditeur est là (voir whenIdle).
 */
const loadEditorViews = () => import('./editorViews')
const UmlView = lazy(() => loadEditorViews().then((m) => ({ default: m.UmlView })))
const SqlView = lazy(() => loadEditorViews().then((m) => ({ default: m.SqlView })))
const CodeView = lazy(() => loadEditorViews().then((m) => ({ default: m.CodeView })))
const LearnView = lazy(() => loadEditorViews().then((m) => ({ default: m.LearnView })))
const AboutView = lazy(() => loadEditorViews().then((m) => ({ default: m.AboutView })))

interface EditorProps {
  interfaceSettings?: AssignmentInterface | null
  /** Mode examen en cours : les outils que le prof a rendus. Absent hors examen. */
  exam?: ExamTools | null
  /** Invitation à soutenir Meriz après un export. L'appelant la coupe pendant un devoir ou un examen. */
  supportNudge?: boolean
  interfaceMode?: InterfaceMode
  /**
   * Document ouvert. Son contenu initialise l'éditeur au montage :
   * l'éditeur est remonté (clé) à chaque changement de document.
   */
  openedDocument: OpenedDocument
  /** Sauvegarde automatique du document : local ou cloud selon l'espace. */
  saver: DocumentSaver
  /** Espace cloud : l'état d'envoi est affiché dans la barre. */
  cloud: boolean
  /**
   * Renomme le document. false si le serveur ou le stockage a refusé.
   * Absent pour la base ou le corrigé d'un devoir : leur titre vient du devoir.
   */
  onRename?: (name: string) => Promise<boolean>
  onBackToDocuments: () => void
  /** Nature du contenu ouvert (ex. « Base du devoir »). */
  contentLabel?: string
  /** Libellé du bouton de retour (ex. « Retour au devoir »). */
  backLabel?: string
  /** Actions documents : absentes hors de l'espace documents. */
  onNewDocument?: () => void
  onImportFile?: (file: File) => Promise<string | null>
  onImportModel?: ImportModel
  /**
   * Consultation seule : le modèle s'affiche, se parcourt, se vérifie et
   * s'exporte, mais ne se modifie pas et rien n'est enregistré.
   */
  readOnly?: boolean
  /**
   * Co-édition : le document est partagé avec d'autres par son canal de
   * présence. Absent, l'éditeur ne se connecte à rien.
   */
  /**
   * Commentaires du travail. Absent : aucun fil, aucune bulle. Il ne
   * passe jamais par la barrière d'édition : en observation le modèle
   * est verrouillé, mais commenter reste le travail du prof.
   */
  comments?: CommentsAccess
  collaboration?: CollaborationInfo
  /**
   * Passer de l'observation à la correction à deux. Offert au prof dès
   * qu'il observe un travail suivi.
   */
  onStartCollaboration?: () => void
  onStopCollaboration?: (state: McdEditorState) => void
  /** Modèle reçu par lien : le garder comme document. Message d'erreur, ou null. */
  onKeepCopy?: () => Promise<string | null>
  /** Conventions du devoir, pour l'élève : appliquées à l'ouverture, imposées si le prof l'a voulu. */
  assignmentConventions?: AssignmentConventions | null
  /** Correction d'un rendu : les conventions du devoir, pour signaler un écart. */
  reviewConventions?: AssignmentConventions | null
}

/** Consultation seule : aucune action n'atteint le modèle. */
const IGNORE_ACTION = () => {}

/**
 * L'éditeur Merise sur un document : MCD, dictionnaire, MLD, MPD, SQL,
 * Apprendre. Le MCD du document reste la source de vérité.
 */
export function Editor({
  assignmentConventions = null,
  reviewConventions = null,
  interfaceSettings,
  exam = null,
  supportNudge = false,
  interfaceMode = 'complete',
  openedDocument,
  saver,
  cloud,
  onRename,
  onBackToDocuments,
  contentLabel,
  backLabel,
  onNewDocument,
  onImportFile,
  onImportModel,
  readOnly = false,
  comments,
  collaboration,
  onStartCollaboration,
  onStopCollaboration,
  onKeepCopy,
}: EditorProps) {
  const locale = useLanguage()
  useEffect(() => preload(loadEditorViews), [])
  /*
   * Qui ensemence le document Yjs. L'invité d'une co-édition et le
   * membre d'un groupe naissent vides et se remplissent par la
   * synchronisation : semer des deux côtés doublerait le modèle. Le
   * membre, lui, adopte ensuite le contenu du serveur si personne ne
   * l'a fait, voir `useSharedSeed`.
   */
  const role = collaboration?.role
  const observer = role === 'observer'
  const guest = role === 'guest'
  const member = role === 'member'

  // Le modèle vit dans un document Yjs : c'est la source de vérité, et
  // le socle de l'édition à plusieurs. L'éditeur n'en voit qu'un état
  // JS ordinaire, exactement comme avant.
  const initialState = useMemo(() => ({ ...openedDocument.state, mpd: openedDocument.mpdSettings }), [openedDocument.state, openedDocument.mpdSettings])
  const { state: syncedState, dispatch: editAction, canUndo, canRedo, undo, redo, adopt, sync, resetForSync } = useModelDoc(
    initialState,
    { seed: !guest && !member && !observer },
  )
  const [selection, setSelection] = useState<CanvasSelection>(EMPTY_SELECTION)

  // Ma sélection part aux autres : des identifiants, rien du contenu.
  const sharedSelection = useMemo(
    () => [...selection.nodeIds, ...selection.edgeIds],
    [selection],
  )
  const [pendingAnnotations, setPendingAnnotations] = useState(false)
  const [confirmLeaveAnnotations, setConfirmLeaveAnnotations] = useState(false)
  const tools = useMemo(() => effectiveTools(interfaceSettings ? assignmentViews(interfaceSettings) : visibleViews(interfaceMode), interfaceSettings, exam), [interfaceMode, interfaceSettings, exam])
  const allowedViews = tools.views
  const [requestedView, setRequestedView] = useState<ViewId>('mcd')
  const activeView = allowedViews.includes(requestedView) ? requestedView : allowedViews[0] ?? 'mcd'
  const setActiveView = useCallback((view: ViewId) => {
    if (allowedViews.includes(view)) setRequestedView(view)
  }, [allowedViews])
  const viewRef = useRef<HTMLElement>(null)
  useViewEntrance(viewRef, activeView)
  const collab = useCollaboration({
    sync,
    onSourceChanged: resetForSync,
    info: collaboration ?? null,
    selection: sharedSelection,
    view: activeView === 'apprendre' || activeView === 'apropos' ? null : activeView,
  })

  const lastSyncedState = useRef<McdEditorState>(initialState)
  if (collab.synced) lastSyncedState.current = syncedState
  const state = observer && (!collab.synced || collab.others.length === 0)
    ? initialState : guest && !collab.synced ? lastSyncedState.current : syncedState
  // Modèle vide : c'est ce qui dit qu'un document de groupe attend
  // encore son contenu, et ce qui décide de la confirmation de fermeture.
  const modelIsEmpty =
    state.mcd.properties.length === 0 &&
    state.mcd.entities.length === 0 &&
    state.mcd.associations.length === 0

  /**
   * L'invité n'écrit que tant que le lien tient : sans canal, ses
   * modifications n'arriveraient nulle part et personne ne les
   * enregistrerait. Le propriétaire, lui, édite toujours.
   */
  const ownerPresent = collab.participants.some((person) => collaboration?.ownerId === undefined
    ? person.role !== 'teacher' : person.id === collaboration.ownerId)
  const linkLost = guest && (collab.state !== 'live' || !collab.synced || !ownerPresent)

  /*
   * Aller vers un autre présent, ou suivre sa vue. Suivre change aussi
   * de vue avec lui. Je reprends la main dès que je choisis moi-même une
   * vue, ou quand il s'en va.
   */
  const [presenceFocus, setPresenceFocus] = useState<PresenceFocus | null>(null)
  const following = presenceFocus?.mode === 'follow' ? presenceFocus.userId : null
  const followedView = following === null ? null : rosterOf(collab.participants, collab.others, false).find((entry) => entry.person.id === following)?.view ?? null
  const followedHere = following !== null && collab.participants.some((person) => person.id === following)
  useEffect(() => {
    if (following === null) return
    if (!followedHere) setPresenceFocus(null)
    else if (followedView !== null) setActiveView(followedView)
  }, [following, followedHere, followedView, setActiveView])
  const presence = useMemo(() => ({
    teacherFirst: role !== 'member',
    following,
    onGoTo: (entry: RosterEntry) => {
      if (entry.view !== null) setActiveView(entry.view)
      setPresenceFocus(entry.cursor === null ? null : { userId: entry.person.id, mode: 'go', nonce: Date.now() })
    },
    onFollow: (userId: number | null) => setPresenceFocus(userId === null ? null : { userId, mode: 'follow', nonce: Date.now() }),
  }), [role, following, setActiveView])
  const endPresenceFocus = useCallback(() => setPresenceFocus(null), [])
  const chooseView = useCallback((view: ViewId) => {
    setPresenceFocus(null)
    setActiveView(view)
  }, [setActiveView])
  const locked = readOnly || linkLost
  /*
   * Le crayon est partagé entre éditeurs autorisés. L’observation ne publie
   * aucun geste. Le prof attend la synchronisation et la présence de l’élève.
   */
  const canInk = collaboration !== undefined && !observer && !locked && collab.state === 'live' && (!guest || collab.synced)
  // Une seule barrière pour tout l'éditeur : l'inspecteur, le dictionnaire,
  // la barre d'outils et les étiquettes de pattes passent tous par là.
  // Conventions : seul le propriétaire du fichier les change, et chaque
  // changement part avec son auteur et son heure vers l'historique.
  const session = useContext(SessionContext)?.session ?? null
  const author = useMemo(() => conventionAuthor(collaboration, session), [collaboration, session])
  // Conventions imposées par le devoir : l'élève les lit sans les changer.
  const conventionsImposed = assignmentConventions?.imposed === true
  const conventionsEditable = canEditConventions(collaboration, locked) && !conventionsImposed
  const stampedAction = useCallback((action: McdAction) => {
    if (isConventionAction(action) && !conventionsEditable) return
    editAction(stampConventionAction(action, author))
  }, [editAction, author, conventionsEditable])
  const dispatch = locked ? IGNORE_ACTION : stampedAction
  const conventionsNotice = useConventionsNotice(state.conventionsLog, author.id)
  // Le devoir gagne sur le fichier : ses conventions s'appliquent une fois, à l'ouverture.
  const toast = useToast()
  const conventionsApplied = useRef(false)
  const openingConventions = useRef(assignmentConventions)
  useEffect(() => {
    if (conventionsApplied.current || !assignmentConventions || locked || observer) return
    conventionsApplied.current = true
    if (!conventionsDiffer(state.mcd.conventions, assignmentConventions)) return
    editAction({
      type: 'SET_CONVENTIONS',
      conventions: withAssignmentConventions(state.mcd.conventions, assignmentConventions),
      stamp: { id: newId(), at: new Date().toISOString(), by: { id: null, name: t("Réglage du devoir") } },
    })
    toast(t("Votre professeur a fixé les conventions de ce devoir : elles s'appliquent à votre travail."))
  }, [assignmentConventions, editAction, locked, observer, state.mcd.conventions, toast])
  // Un changement du prof pendant la séance attend la réouverture.
  const conventionsChangedLater = assignmentConventions !== null && openingConventions.current !== null
    && JSON.stringify(assignmentConventions) !== JSON.stringify(openingConventions.current)
  const [conventionsHistoryOpen, setConventionsHistoryOpen] = useState(false)
  const openConventionsHistory = useCallback(() => setConventionsHistoryOpen(true), [])
  const closeConventionsHistory = () => {
    setConventionsHistoryOpen(false)
    conventionsNotice.markSeen()
  }
  const conventionsControl = useMemo(() => ({
    canEdit: conventionsEditable,
    imposed: conventionsImposed,
    readOnly: locked,
    changedLater: conventionsChangedLater,
    shared: collaboration !== undefined,
    historyCount: state.conventionsLog?.length ?? 0,
    onOpenHistory: openConventionsHistory,
  }), [conventionsEditable, conventionsImposed, locked, conventionsChangedLater, collaboration, state.conventionsLog, openConventionsHistory])
  // Réglages MPD, seule partie éditable du MPD : dialecte + surcharges
  // de types par colonne. Sauvegardés avec le document.
  const mpdSettings: MpdSettings = state.mpd ?? openedDocument.mpdSettings
  const [syncStatus, setSyncStatus] = useState<SaveStatus>(() => saver.getStatus())

  const problems = useMemo(() => { /* La validation produit des messages localisés. */ void locale; return validate(state.mcd) }, [state.mcd, locale])
  const hasErrors = validationErrors(problems).length > 0

  // MLD, MPD et SQL dérivent toujours du MCD courant : dérivation pure,
  // recalculée à chaque changement, jamais un état à mémoriser.
  const inheritance = mpdSettings.inheritance ?? DEFAULT_INHERITANCE_STRATEGY
  // Correction : un rendu fait avec d'autres conventions se lit, au choix,
  // avec celles du devoir. Seuls le MLD, le MPD et le SQL affichés changent.
  const [assignmentView, setAssignmentView] = useState(false)
  const reviewDiffers = reviewConventions !== null && conventionsDiffer(state.mcd.conventions, reviewConventions)
  const viewMcd = useMemo(
    () => (reviewDiffers && assignmentView && reviewConventions ? { ...state.mcd, conventions: withAssignmentConventions(state.mcd.conventions, reviewConventions) } : state.mcd),
    [reviewDiffers, assignmentView, reviewConventions, state.mcd],
  )
  const mldTables = useMemo(() => mcdToMld(viewMcd, inheritance), [viewMcd, inheritance])
  const mpdTables = useMemo(() => buildMpd(mldTables, mpdSettings), [mldTables, mpdSettings])

  // Observation en direct : le modèle consulté change tout seul quand
  // son auteur travaille. On l'adopte sans remonter l'éditeur, pour
  // garder le cadrage, le zoom et la vue en cours. L'adoption passe par
  // editAction et non par la barrière : observer n'est pas modifier,
  // mais il faut bien que l'image suive.
  // On retient l'instantané déjà adopté : l'état du document Yjs n'est
  // jamais la même référence que celui reçu, il faut donc comparer à la
  // source, sinon l'effet se rappellerait sans fin.
  const adoptedRef = useRef(initialState)
  useEffect(() => {
    if (observer || !readOnly || initialState === adoptedRef.current) {
      return
    }
    adoptedRef.current = initialState
    adopt(initialState)
  }, [observer, readOnly, initialState, adopt])

  /*
   * Document d'un groupe : il naît vide et se remplit par la
   * synchronisation ou par l'adoption. Enregistrer avant que ce soit
   * tranché écraserait le travail du groupe par un modèle vide, donc on
   * attend. Hors groupe, `ready` est vrai d'emblée.
   */
  const { ready } = useSharedSeed({
    active: member,
    initial: initialState,
    empty: modelIsEmpty,
    state: collab.state,
    clientId: sync.awareness.clientID,
    peerIds: collab.others.map((other) => other.clientId),
    adopt,
  })

  // Sauvegarde automatique : le saver ignore les états identiques, donc
  // ouvrir un document sans y toucher ne modifie pas sa date.
  useEffect(() => {
    if (locked || !ready) {
      return
    }
    saver.save(state, mpdSettings)
  }, [state, mpdSettings, saver, locked, ready])

  useEffect(() => {
    setSyncStatus(saver.getStatus())
    return saver.subscribe(setSyncStatus)
  }, [saver])

  // La mise à jour native attend la sauvegarde de cet éditeur, devoirs compris.
  useEffect(() => registerUpdateGuard(async () => {
    if (locked || !ready) return true
    saver.save(state, mpdSettings)
    // Pas envoyé mais gardé sur l'appareil : quitter ne perd rien.
    return (await saver.flush()) || (saver.keptOnDevice?.() ?? false)
  }), [saver, state, mpdSettings, locked, ready])

  // Fermeture de la page avec un modèle non vide : confirmation native
  // du navigateur (imposée par la plateforme, pas de boîte personnalisée
  // possible ici). La sauvegarde automatique limite déjà la casse.
  useEffect(() => {
    if (modelIsEmpty || locked) {
      return
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isSafeReload()) return
      event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [modelIsEmpty, locked])

  // Ctrl+A dans la vue MCD : tout sélectionner (hors champs de saisie).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'a') {
        return
      }
      if (activeView !== 'mcd' || isEditableTarget(event.target)) {
        return
      }
      event.preventDefault()
      setSelection({
        nodeIds: new Set([
          ...state.mcd.entities.map((e) => e.id),
          ...state.mcd.associations.map((a) => a.id),
          ...specializationsOf(state.mcd).map((s) => s.id),
        ]),
        edgeIds: new Set(state.mcd.associations.flatMap((a) => a.legs.map((l) => l.id))),
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeView, state.mcd])

  // Annuler/rétablir au clavier, partout dans l'éditeur, sauf dans un
  // champ de saisie : la frappe s'y annule nativement.
  useEffect(() => {
    if (locked) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const select = event.target instanceof HTMLSelectElement || (event.target instanceof HTMLElement && event.target.matches('[role="combobox"][aria-expanded="false"]'))
      if ((!event.ctrlKey && !event.metaKey) || (isEditableTarget(event.target) && !select)) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        undo()
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [locked, undo, redo])

  // Générer : le MCD est vérifié par la barre d'outils, on ouvre le résultat.
  const handleGenerate = useCallback(() => {
    setActiveView('mld')
  }, [setActiveView])

  const setDialect = useCallback((dialect: SqlDialect) => {
    dispatch({ type: 'SET_DIALECT', dialect })
  }, [dispatch])

  const setInheritance = useCallback((strategy: InheritanceStrategy) => {
    dispatch({ type: 'SET_INHERITANCE_STRATEGY', strategy })
  }, [dispatch])
  // Le sélecteur n'apparaît que si le modèle contient une spécialisation.
  const hasInheritance = specializationsOf(state.mcd).length > 0
  const inheritanceControl = hasInheritance ? (
    <InheritanceStrategyControl strategy={inheritance} onChange={setInheritance} readOnly={locked} />
  ) : undefined
  const notices = useMemo(() => { void locale; return inheritanceNotices(state.mcd, inheritance) }, [state.mcd, inheritance, locale])

  const setTypeOverride = useCallback((columnId: string, value: string) => {
    dispatch({ type: 'SET_SQL_TYPE', propertyId: columnId, value })
  }, [dispatch])

  // Clic sur un problème : sélectionne l'élément fautif dans le canvas.
  const selectElement = useCallback(
    (elementId: string) => {
      if (findEntity(state.mcd, elementId) || findAssociation(state.mcd, elementId) || findSpecialization(state.mcd, elementId)) {
        setSelection({ nodeIds: new Set([elementId]), edgeIds: new Set() })
      } else if (findLeg(state.mcd, elementId)) {
        setSelection({ nodeIds: new Set(), edgeIds: new Set([elementId]) })
      }
    },
    [state.mcd],
  )

  return (
    <SqlTypesContext value={{ settings: mpdSettings, dispatch, readOnly: locked, beginner: interfaceMode === 'beginner' }}>
    <ConventionsControlContext value={conventionsControl}>
    <div className="flex h-dvh flex-col bg-shell font-sans text-ink">
      <ConventionsHistoryDialog
        open={conventionsHistoryOpen}
        onClose={closeConventionsHistory}
        log={state.conventionsLog ?? []}
        fresh={new Set(conventionsNotice.unseen.map((entry) => entry.id))}
        mcd={state.mcd}
        canEdit={conventionsEditable}
        onRestore={(rule, value) => dispatch({ type: 'RESTORE_CONVENTION', rule, value })}
      />
      <SkipLink />
      <ConfirmDialog open={confirmLeaveAnnotations} title={t("Des commentaires ou traits ne sont pas enregistrés")}
        message={t("Envoyez votre commentaire ou réessayez l’enregistrement des traits avant de quitter. Les éléments encore en attente risquent d’être perdus.")}
        confirmLabel={t("Quitter malgré tout")} onConfirm={onBackToDocuments} onCancel={() => setConfirmLeaveAnnotations(false)} />

      <ReactFlowProvider>
        <TopBar
          exportImage={tools.exportImage}
          exportModel={tools.exportModel}
          state={state}
          mpdSettings={mpdSettings}
          documentName={openedDocument.meta.name}
          onRename={onRename}
          onBackToDocuments={() => { if (pendingAnnotations) setConfirmLeaveAnnotations(true); else onBackToDocuments() }}
          contentLabel={contentLabel}
          backLabel={backLabel}
          onNewDocument={onNewDocument}
          onImportFile={onImportFile}
          onImportModel={onImportModel}
          syncStatus={syncStatus}
          onRetrySync={saver.retry}
          cloud={cloud}
          saveDelegated={guest}
          readOnly={locked}
          participants={collaboration ? collab.participants : undefined}
          others={collab.others}
          presence={presence}
          mcdVisible={activeView === 'mcd'}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
        />

        <div className="flex min-h-0 flex-1">
          <NavRail allowedViews={allowedViews} activeView={activeView} onSelectView={chooseView} />

          <main ref={viewRef} id="contenu" className="flex min-h-0 min-w-0 flex-1 flex-col">
            {onKeepCopy && <SharedCopyNotice onKeepCopy={onKeepCopy} />}
            {exam && <p role="note" className="border-b border-line bg-apricot-soft px-4 py-2 text-sm text-ink"><strong className="font-semibold">{t('Mode examen.')}</strong> {t('Meriz enregistre votre travail et signale à votre professeur quand vous quittez cet onglet. Il ne bloque pas le reste de l’ordinateur.')}</p>}
            {reviewDiffers && <ReviewConventionsNotice assignmentView={assignmentView} onChange={setAssignmentView} />}
            {interfaceSettings && <p className="border-b border-line bg-surface px-4 py-2 text-xs text-ink-soft">{t('Les outils disponibles pour cet exercice sont choisis par votre professeur.')}</p>}
            {activeView === 'dictionnaire' && (
              <DictionaryView mcd={state.mcd} dispatch={dispatch} readOnly={locked} />
            )}

            <McdView
              state={state}
              dispatch={dispatch}
              selection={selection}
              onSelectionChange={setSelection}
              problems={problems}
              onSelectElement={selectElement}
              canGenerate={allowedViews.includes('mld')}
              onGenerate={handleGenerate}
              isActive={activeView === 'mcd'}
              others={collab.others}
              onPointerFlow={collaboration ? collab.reportCursor : undefined}
              onSelectionBox={collaboration ? collab.reportSelectionBox : undefined}
              onDraftLink={collaboration ? collab.reportDraftLink : undefined}
              comments={comments}
              onPendingAnnotationsChange={setPendingAnnotations}
              commentsVersion={collab.commentsVersion}
              onCommentsChanged={collab.notifyCommentsChanged}
              onInkStroke={canInk ? collab.reportInk : undefined}
              // Entre pairs d'un groupe, personne n'est prof de personne.
              teacherTag={role !== 'member'}
              presenceFocus={presenceFocus}
              onPresenceFocusEnd={collaboration ? endPresenceFocus : undefined}
              banner={
                collaboration || onStartCollaboration ? (
                  <>
                  <CollaborationBanner
                    state={collab.state}
                    synced={collab.synced}
                    onStop={onStopCollaboration ? () => onStopCollaboration(state) : undefined}
                    // Sans contexte collaboratif, on ne fait que lire : c'est
                    // l'observation silencieuse d'un travail suivi.
                    mode={observer || !collaboration ? 'observe' : 'edit'}
                    participants={collab.participants}
                    others={collab.others}
                    role={role ?? 'owner'}
                    onStart={onStartCollaboration}
                  />
                  {collaboration && (
                    <ConventionsNotice
                      entries={conventionsNotice.unseen}
                      onOpen={() => {
                        setConventionsHistoryOpen(true)
                      }}
                    />
                  )}
                  </>
                ) : undefined
              }
              readOnly={locked}
            />

            {activeView === 'uml' && <Suspense fallback={<PageLoading />}><UmlView mcd={state.mcd} layout={state.layout} umlLayout={state.umlLayout} dispatch={dispatch} readOnly={locked} /></Suspense>}

            {activeView === 'mld' && (
              <MldView
                tables={mldTables}
                hasErrors={hasErrors}
                inheritanceControl={inheritanceControl}
                inheritanceNotices={notices}
                canCopy={tools.copy}
                notation={state.mcd.conventions?.mldNotation}
              />
            )}

            {/* Comme le MCD, le MPD reste monté quand il est masqué : les
                positions de son diagramme survivent au changement de vue. */}
            <MpdView
              tables={mpdTables}
              hasErrors={hasErrors}
              settings={mpdSettings}
              readOnly={locked}
              onDialectChange={locked ? IGNORE_ACTION : setDialect}
              onOverrideChange={locked ? IGNORE_ACTION : setTypeOverride}
              inheritanceControl={inheritanceControl}
              isActive={activeView === 'mpd'}
            />

            {activeView === 'sql' && (
              <Suspense fallback={<PageLoading />}><SqlView tables={mpdTables} dialect={mpdSettings.dialect} hasErrors={hasErrors} canCopy={tools.copy} canExport={tools.exportModel} supportNudge={supportNudge && !exam} /></Suspense>
            )}

            {activeView === 'code' && (
              <Suspense fallback={<PageLoading />}><CodeView
                mcd={state.mcd}
                tables={mldTables}
                settings={mpdSettings}
                hasErrors={hasErrors}
                canCopy={tools.copy}
                canExport={tools.exportModel}
                supportNudge={supportNudge && !exam}
              /></Suspense>
            )}

            {activeView === 'apprendre' && <Suspense fallback={<PageLoading />}><LearnView onSelectView={setActiveView} /></Suspense>}
            {activeView === 'apropos' && <Suspense fallback={<PageLoading />}><AboutView /></Suspense>}
          </main>
        </div>
      </ReactFlowProvider>
    </div>
    </ConventionsControlContext>
    </SqlTypesContext>
  )
}
