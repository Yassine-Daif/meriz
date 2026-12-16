/**
 * Utilitaires SQL partagés. La génération du script vit dans mpd.ts
 * (dérivation pure du MPD) ; ici, seulement l'assainissement des noms.
 */

/** Nom SQL sûr : accents retirés, espaces et signes remplacés par _. */
export function sanitizeSqlName(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+|_+$/g, '')
  return cleaned === '' ? 'sans_nom' : cleaned
}

/** Mots réservés SQL courants (MySQL et PostgreSQL confondus). */
export const SQL_RESERVED_WORDS = new Set(
  [
    'add', 'all', 'alter', 'and', 'as', 'asc', 'between', 'by', 'case', 'check',
    'column', 'constraint', 'create', 'cross', 'current_date', 'current_time',
    'database', 'date', 'default', 'delete', 'desc', 'distinct', 'drop', 'else',
    'end', 'exists', 'foreign', 'from', 'group', 'having', 'in', 'index', 'inner',
    'insert', 'int', 'integer', 'into', 'is', 'join', 'key', 'left', 'like',
    'limit', 'not', 'null', 'on', 'or', 'order', 'outer', 'primary', 'references',
    'right', 'select', 'set', 'table', 'then', 'time', 'timestamp', 'to', 'union',
    'unique', 'update', 'user', 'using', 'values', 'when', 'where', 'pragma',
  ],
)
