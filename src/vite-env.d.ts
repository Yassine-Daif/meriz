/// <reference types="vite/client" />

// Variables d'environnement du projet.
// VITE_API_URL : origine du serveur Meriz API (sans /api), lue
// uniquement par src/lib/apiConfig.ts.
// VITE_REVERB_* : serveur de direct (websocket), lu uniquement par
// src/lib/echoConfig.ts. Absentes, l'observation reste en
// rafraîchissement régulier.
// VITE_PUBLIC_URL : adresse publique de Meriz, utilisée par les liens de
// partage (src/lib/shareLink.ts). Indispensable à l'application native,
// dont l'adresse locale ne s'ouvre pas ailleurs.
// VITE_STATUS_URL : page de statut publique (src/lib/statusPage.ts).
// Absente, aucun lien « État du service » n'est affiché.
interface ImportMetaEnv {
  readonly VITE_PUBLIC_URL?: string
  readonly VITE_API_URL?: string
  readonly VITE_REVERB_APP_KEY?: string
  readonly VITE_REVERB_HOST?: string
  readonly VITE_REVERB_PORT?: string
  readonly VITE_REVERB_SCHEME?: string
  readonly VITE_STATUS_URL?: string
}

// Posées par vite.config.ts : version du package.json et date du build.
declare const __MERIZ_VERSION__: string
declare const __MERIZ_BUILD__: string

interface ImportMeta {
  readonly env: ImportMetaEnv
}
