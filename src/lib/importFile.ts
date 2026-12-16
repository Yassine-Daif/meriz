import { t } from "../i18n/runtime"
import type { McdEditorState } from '../model/mcdReducer'
import { DEFAULT_MPD_SETTINGS } from '../model/mpd'
import type { MpdSettings } from '../model/mpd'
import { nameFromFileName, parseModelFile } from './persistence'

export type ImportResult =
  | { ok: true; name: string; state: McdEditorState; mpdSettings: MpdSettings }
  | { ok: false; error: string }

/**
 * Lit un fichier Meriz choisi par l'utilisateur, prêt à devenir un
 * document. Le nom vient du fichier lui-même s'il en porte un, sinon
 * du nom du fichier sur le disque.
 */
export async function importModelFile(file: File): Promise<ImportResult> {
  let text: string
  try {
    text = await file.text()
  } catch {
    return { ok: false, error: t("Impossible de lire ce fichier.") }
  }
  return importModelText(text, nameFromFileName(file.name))
}

/**
 * Lit le texte d'un fichier Meriz, qu'il vienne du disque ou de la
 * banque d'exercices. Le nom porté par le fichier passe avant le nom
 * de repli.
 */
export function importModelText(text: string, fallbackName: string): ImportResult {
  const result = parseModelFile(text)
  if (!result.ok) {
    return result
  }
  return {
    ok: true,
    name: result.name ?? fallbackName,
    state: result.state,
    mpdSettings: result.mpdSettings ?? DEFAULT_MPD_SETTINGS,
  }
}
