import { useEffect, useRef, useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { localeTag, t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { formatDate } from '../lib/formatDate'
import { announcementIsNear, minutesUntil } from '../lib/serviceStatus'
import type { MaintenanceAnnouncement } from '../lib/serviceStatus'
import { prepareReload } from '../lib/updateSafety'
import { useDesktopUpdateCheck } from './desktopUpdateContext'
import { useServiceStatus } from './useServiceStatus'
import { useSession } from './sessionContext'
import { Button } from './ui/Button'
import { Notice } from './ui/Notice'
import { dialogClass } from './ui/dialogClass'

const DISMISSED_KEY = 'meriz.maintenance-dismissed'

function announcementKey(announcement: MaintenanceAnnouncement): string {
  return announcement.startsAt + '|' + (announcement.message ?? '')
}

function readDismissed(): string | null {
  try { return window.sessionStorage.getItem(DISMISSED_KEY) } catch { return null }
}

function writeDismissed(key: string) {
  try { window.sessionStorage.setItem(DISMISSED_KEY, key) } catch { /* stockage fermé : l'annonce revient, rien de grave */ }
}

/** « dans 25 minutes », « dans 3 heures », par Intl. */
function countdown(minutes: number): string {
  const format = new Intl.RelativeTimeFormat(localeTag(), { numeric: 'auto' })
  return minutes < 60 ? format.format(minutes, 'minute') : format.format(Math.round(minutes / 60), 'hour')
}

/**
 * Ce que l'utilisateur doit savoir de l'état du service, en bas de
 * l'écran : version dépassée, maintenance annoncée, nouvelle version.
 * Pendant une maintenance, une fenêtre explique que rien n'est perdu.
 * L'éditeur reste monté dessous : ce qui n'est pas envoyé reste en mémoire.
 */
export function ServiceNotices() {
  useLanguage()
  const state = useServiceStatus()
  const { account } = useSession()
  const checkDesktopUpdate = useDesktopUpdateCheck()
  const [dismissed, setDismissed] = useState(readDismissed)
  const [reloadBlocked, setReloadBlocked] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [maintenanceClosed, setMaintenanceClosed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  const pendingCount = account.kind === 'cloud' ? account.repository.pendingCount() : 0
  const announcement = state.announcement && announcementIsNear(state.announcement, now) ? state.announcement : null
  const showAnnouncement = announcement !== null && announcementKey(announcement) !== dismissed

  // Le compte à rebours avance à la minute, et repart de l'heure exacte
  // à chaque nouvelle lecture de l'état du service.
  useEffect(() => {
    if (!state.announcement) return
    const tick = () => setNow(Date.now())
    const first = window.setTimeout(tick, 0)
    const timer = window.setInterval(tick, 30_000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [state.announcement])

  // Une nouvelle maintenance rouvre la fenêtre.
  useEffect(() => { if (!state.maintenance) setMaintenanceClosed(false) }, [state.maintenance])

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const wanted = state.maintenance && !maintenanceClosed
    if (wanted && !element.open) element.showModal()
    if (!wanted && element.open) element.close()
  }, [state.maintenance, maintenanceClosed])

  const reload = async () => {
    setReloading(true)
    setReloadBlocked(false)
    if (await prepareReload()) {
      window.location.reload()
      return
    }
    setReloading(false)
    setReloadBlocked(true)
  }

  const desktop = isTauri()
  const updateAction = desktop
    ? checkDesktopUpdate && <Button size="sm" variant="primary" onClick={checkDesktopUpdate}>{t("Mettre à jour")}</Button>
    : <Button size="sm" variant="primary" loading={reloading} loadingLabel={t("Enregistrement…")} onClick={() => void reload()}>{t("Recharger")}</Button>

  let notice = null
  if (state.maintenance && maintenanceClosed) {
    notice = (
      <Notice tone="warning" title={t("Meriz est en maintenance")}>
        {t("Vos modifications restent sur cet appareil et partiront au retour du serveur.")}
      </Notice>
    )
  } else if (state.outdated) {
    notice = (
      <Notice tone="warning" title={t("Cette version ne peut plus enregistrer")} action={updateAction}>
        {desktop
          ? t("Mettez le logiciel à jour pour continuer. Vos modifications restent sur cet appareil.")
          : t("Rechargez la page pour passer à la nouvelle version. Vos modifications restent sur cet appareil.")}
      </Notice>
    )
  } else if (showAnnouncement) {
    const minutes = minutesUntil(announcement.startsAt, now)
    notice = (
      <Notice
        tone="info"
        title={minutes === null
          ? t("Maintenance en cours : Meriz peut se couper un moment.")
          : t("Maintenance prévue le {0}, {1}.", [formatDate(announcement.startsAt), countdown(minutes)])}
        action={<Button size="sm" variant="ghost" onClick={() => { const key = announcementKey(announcement); writeDismissed(key); setDismissed(key) }}>{t("Masquer")}</Button>}
      >
        {announcement.message && <p>{announcement.message}</p>}
        <p>{t("Pendant la coupure, vos modifications restent sur cet appareil et partent au retour du serveur.")}</p>
      </Notice>
    )
  } else if (state.newBuild) {
    notice = (
      <Notice tone="info" title={t("Une nouvelle version de Meriz est prête")} action={updateAction}>
        {t("Votre travail est enregistré avant le rechargement.")}
      </Notice>
    )
  }

  return (
    <>
      {notice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-3">
          <div className="pointer-events-auto w-full max-w-2xl rounded-control border border-line shadow-lift">
            {notice}
            {reloadBlocked && (
              <p role="alert" className="rounded-b-control bg-surface px-4 py-2 text-sm text-danger">
                {t("L’enregistrement n’est pas terminé. Réessayez quand la connexion revient, ou enregistrez le document en fichier.")}
              </p>
            )}
          </div>
        </div>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="maintenance-title"
        aria-describedby="maintenance-message"
        onCancel={() => setMaintenanceClosed(true)}
        className={dialogClass('md')}
      >
        <div className="p-6">
          <h2 id="maintenance-title" className="text-lg font-semibold">{t("Meriz est en maintenance")}</h2>
          <div id="maintenance-message" className="mt-3 space-y-2 text-sm leading-6 text-ink-soft">
            <p>{t("Le serveur est momentanément fermé, le temps d’une mise à jour.")}</p>
            <p>{t("Vos modifications sont gardées sur cet appareil. Elles partiront toutes seules au retour du serveur.")}</p>
            {pendingCount > 0 && (
              <p className="font-medium text-ink">
                {pendingCount === 1
                  ? t("1 document attend son envoi.")
                  : t("{0} documents attendent leur envoi.", [pendingCount])}
              </p>
            )}
            <p>{t("Gardez cet onglet ouvert. Un document de groupe non envoyé n’est gardé que dans cet onglet : enregistrez-le en fichier en cas de doute.")}</p>
          </div>
          <div className="mt-6 flex justify-end">
            <Button variant="primary" onClick={() => setMaintenanceClosed(true)}>{t("Continuer à travailler")}</Button>
          </div>
        </div>
      </dialog>
    </>
  )
}
