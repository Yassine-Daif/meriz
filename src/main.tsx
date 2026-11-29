import { ToastProvider } from './components/ui/ToastProvider'
import { DesktopUpdates } from './components/DesktopUpdates'
import { ServiceNotices } from './components/ServiceNotices'
import { StrictMode } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { StartupUpdate } from './components/StartupUpdate'
import { updateBeforeStartup } from './lib/desktopUpdate'
import { createRoot } from 'react-dom/client'
import { prepareLanguage } from './i18n/runtime'
/*
 * La feuille de React Flow reste au premier chargement, et c'est voulu.
 * Servie avec le chunk de l'éditeur, elle arrivait après index.css et
 * reprenait la main, à spécificité égale, sur la règle qui rend le focus
 * clavier visible dans le schéma. Trois kilos ne valent pas ce défaut.
 */
import '@xyflow/react/dist/style.css'
import './index.css'
import { App } from './App.tsx'
import { SessionProvider } from './components/SessionProvider.tsx'

const root = createRoot(document.getElementById('root')!)

function renderApplication() {
  root.render(
    <StrictMode>
      <SessionProvider>
        <ToastProvider><DesktopUpdates><App /><ServiceNotices /></DesktopUpdates></ToastProvider>
      </SessionProvider>
    </StrictMode>,
  )
}

// En anglais, le catalogue arrive avant le premier rendu (voir prepareLanguage).
const languageReady = prepareLanguage()

if (isTauri()) {
  // Avant React StrictMode : un seul contrôle et une seule installation.
  void (async () => {
    // Le catalogue est local dans le logiciel : l'écran de mise à jour
    // s'affiche ainsi déjà dans la bonne langue.
    await languageReady
    try {
      const [{ check }, { relaunch }] = await Promise.all([
        import('@tauri-apps/plugin-updater'), import('@tauri-apps/plugin-process'),
      ])
      await updateBeforeStartup(
        { check: () => check({ timeout: 10_000 }), relaunch },
        (state) => root.render(<StartupUpdate state={state} />),
      )
    } catch {
      // Le démarrage reste possible si le système de mise à jour est indisponible.
    } finally {
      renderApplication()
    }
  })()
} else {
  void languageReady.then(renderApplication)
}
