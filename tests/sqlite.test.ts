import { describe, expect, it } from 'vitest'
import initSqlJs from 'sql.js'
import { exercises, loadSolution } from '../src/lib/exerciseBank'
import { importModelText } from '../src/lib/importFile'
import { buildSqliteFile } from '../src/lib/sqliteFile'
import { mcdToMld } from '../src/model/mld'
import { buildMpd, mpdToSql, proposedSqlType } from '../src/model/mpd'
import { parseSqlSchema } from '../src/model/sqlImport'
import { parseSqlType, sqlTypeForDialect, formatSqlType } from '../src/model/sqlTypes'

/** sql.js en Node : il trouve son WebAssembly tout seul. */
const load = () => initSqlJs()

describe('SQLite', () => {
  it('propose les affinités SQLite pour chaque type conceptuel', () => {
    expect(proposedSqlType('texte', 50, 'sqlite')).toBe('TEXT')
    expect(proposedSqlType('entier', undefined, 'sqlite')).toBe('INTEGER')
    expect(proposedSqlType('decimal', undefined, 'sqlite')).toBe('NUMERIC(10,2)')
    expect(proposedSqlType('booleen', undefined, 'sqlite')).toBe('INTEGER')
    expect(proposedSqlType('date', undefined, 'sqlite')).toBe('TEXT')
    for (const [from, to] of [['VARCHAR(80)', 'TEXT'], ['INT UNSIGNED', 'INTEGER'], ['DECIMAL(8,2)', 'NUMERIC(8,2)'], ['DOUBLE', 'REAL'], ['BYTEA', 'BLOB'], ['TINYINT(1)', 'INTEGER']]) {
      expect(formatSqlType(sqlTypeForDialect(parseSqlType(from!)!, 'sqlite')!)).toBe(to)
    }
  })

  for (const exercise of exercises()) {
    it(`construit une vraie base pour ${exercise.id}, clés vérifiées`, async () => {
      const result = importModelText(await loadSolution(exercise), 'repli')
      if (!result.ok) throw new Error(result.error)
      const settings = { ...result.mpdSettings, dialect: 'sqlite' as const }
      const sql = mpdToSql(buildMpd(mcdToMld(result.state.mcd), settings), 'sqlite', { includeDrops: true })
      expect(sql.startsWith('PRAGMA foreign_keys = ON;')).toBe(true)
      expect(sql).not.toContain('ALTER TABLE')
      const built = await buildSqliteFile(sql, load)
      if (!built.ok) throw new Error(built.message)
      // La base rouverte garde ses tables, et refuse une clé orpheline.
      const SQL = await load()
      const database = new SQL.Database(built.bytes)
      database.exec('PRAGMA foreign_keys = ON;')
      const tables = database.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")[0]?.values.length ?? 0
      expect(tables).toBeGreaterThan(0)
      const withKey = database.exec("SELECT m.name, p.\"from\" FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) p WHERE m.type = 'table'")[0]?.values[0]
      if (withKey) {
        const [table, column] = withKey as [string, string]
        expect(() => database.exec(`INSERT INTO "${table}" ("${column}") VALUES (999999)`)).toThrow()
      }
      database.close()
    })
  }

  it('écrit un identifiant auto-incrémenté sur la colonne', () => {
    const sql = mpdToSql([{ id: 't', name: 'client', columns: [
      { id: 'c', name: 'id', conceptualType: 'entier', proposedType: 'INTEGER', sqlType: 'INTEGER', overridden: false, isPrimaryKey: true, nullable: false, autoIncrement: true },
      { id: 'n', name: 'nom', conceptualType: 'texte', proposedType: 'TEXT', sqlType: 'TEXT', overridden: false, isPrimaryKey: false, nullable: false, autoIncrement: false },
    ] }], 'sqlite', { includeDrops: false })
    expect(sql).toContain('"id" INTEGER PRIMARY KEY AUTOINCREMENT')
    expect(sql).not.toContain('PRIMARY KEY ("id")')
  })

  it('reconnaît un script SQLite à l’import', () => {
    const schema = parseSqlSchema('PRAGMA foreign_keys = ON;\nCREATE TABLE client (id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL);\nCREATE TABLE commande (id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER NOT NULL REFERENCES client (id));')
    expect(schema.dialect).toBe('sqlite')
    expect(schema.tables).toHaveLength(2)
  })

  it('rend une erreur claire quand SQLite refuse le script', async () => {
    const built = await buildSqliteFile('CREATE TABLE (;', load)
    expect(built.ok).toBe(false)
    expect(!built.ok && built.reason).toBe('script')
  })
})
