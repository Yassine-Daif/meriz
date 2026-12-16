import type { SqlJsStatic } from 'sql.js'

/**
 * Une base SQLite prête à ouvrir, construite dans le navigateur.
 *
 * SQLite tourne ici en WebAssembly (sql.js, environ 1 Mo), chargé au
 * premier usage seulement. Le script généré par Meriz s'exécute dans
 * une base vide, puis la base part en fichier `.sqlite`. Si le script
 * échoue, l'erreur de SQLite revient telle quelle : c'est aussi une
 * vérification du script.
 */

export type SqliteFileResult = { ok: true; bytes: Uint8Array } | { ok: false; reason: 'load' | 'script'; message: string }

let loading: Promise<SqlJsStatic> | null = null

/** Charge sql.js une fois. Un échec (hors ligne) laisse réessayer plus tard. */
export function loadSqlJs(): Promise<SqlJsStatic> {
  loading ??= Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm.wasm?url')])
    .then(([module, wasm]) => module.default({ locateFile: () => wasm.default }))
    .catch((error: unknown) => {
      loading = null
      throw error
    })
  return loading
}

export async function buildSqliteFile(sql: string, load: () => Promise<SqlJsStatic> = loadSqlJs): Promise<SqliteFileResult> {
  let SQL: SqlJsStatic
  try {
    SQL = await load()
  } catch (error) {
    return { ok: false, reason: 'load', message: error instanceof Error ? error.message : String(error) }
  }
  const database = new SQL.Database()
  try {
    database.exec(sql)
    return { ok: true, bytes: database.export() }
  } catch (error) {
    return { ok: false, reason: 'script', message: error instanceof Error ? error.message : String(error) }
  } finally {
    database.close()
  }
}
