/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Version de l'application et empreinte du build. L'application envoie la
// version au serveur, et compare l'empreinte à celle de version.json pour
// savoir qu'une nouvelle version est en ligne.
const packageFile: unknown = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const version = typeof packageFile === 'object' && packageFile !== null && 'version' in packageFile
  && typeof packageFile.version === 'string' ? packageFile.version : '0.0.0'
const build = new Date().toISOString()

/** Publie version.json à côté de index.html, à chaque build. */
function versionFile(): Plugin {
  return {
    name: 'meriz-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, build }) + '\n' })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // Chemins d'assets relatifs : le même build marche à la racine d'un
  // domaine, dans un sous-dossier (public_html/meriz) et dans Tauri.
  base: './',
  plugins: [react(), tailwindcss(), versionFile()],
  define: {
    __MERIZ_VERSION__: JSON.stringify(version),
    __MERIZ_BUILD__: JSON.stringify(build),
  },
  server: {
    watch: {
      // Le dossier Tauri (build Rust) ne doit pas déclencher de
      // rechargements du serveur de dev.
      ignored: ['**/src-tauri/**'],
    },
  },
  test: {
    // Vitest vide les CSS par défaut. Les tokens de index.css restent
    // lisibles pour le test de contraste (src/design/contrast.test.ts).
    css: { include: [/src[\\/]index\.css/] },
  },
})
