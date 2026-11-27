import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXERCISE_LEVELS, exercises, loadSolution, SOLUTION_FILES } from '../src/lib/exerciseBank'
import { importModelText } from '../src/lib/importFile'
import { mcdToMld } from '../src/model/mld'
import { buildMpd, mpdToSql } from '../src/model/mpd'
import { validate, validationErrors, validationWarnings } from '../src/model/validate'

const folder = resolve(dirname(fileURLToPath(import.meta.url)), '../examples/exercices')

describe("banque d'exercices", () => {
  it('compte douze cas, quatre par niveau, aux identifiants uniques', () => {
    const all = exercises()
    expect(all).toHaveLength(12)
    expect(new Set(all.map((exercise) => exercise.id)).size).toBe(12)
    for (const level of EXERCISE_LEVELS) {
      expect(all.filter((exercise) => exercise.level === level)).toHaveLength(4)
    }
  })

  it('a un fichier pour chaque cas, et un cas pour chaque fichier', () => {
    const files = exercises().map((exercise) => exercise.file).sort()
    expect([...SOLUTION_FILES].sort()).toEqual(files)
    const onDisk = readdirSync(folder).map((name) => `/examples/exercices/${name}`)
    expect(onDisk.every((file) => files.includes(file))).toBe(true)
  })

  for (const exercise of exercises()) {
    it(`corrigé juste : ${exercise.id}`, async () => {
      const result = importModelText(await loadSolution(exercise), 'repli')
      if (!result.ok) throw new Error(result.error)
      const { mcd } = result.state
      expect(validationErrors(validate(mcd))).toEqual([])
      // Seul avertissement admis : l'information qu'une n-aire devient une table de liaison.
      const nary = new Set(mcd.associations.filter((a) => a.legs.length >= 3).map((a) => a.id))
      expect(validationWarnings(validate(mcd)).filter((w) => !w.elementId || !nary.has(w.elementId))).toEqual([])
      const sql = mpdToSql(buildMpd(mcdToMld(mcd), result.mpdSettings), result.mpdSettings.dialect, { includeDrops: false })
      expect(sql).toContain('CREATE TABLE')
      // Toutes les propriétés du dictionnaire sont placées dans le corrigé.
      const placed = new Set([...mcd.entities, ...mcd.associations].flatMap((owner) => owner.attributes.map((ref) => ref.propertyId)))
      expect(mcd.properties.every((property) => placed.has(property.id))).toBe(true)
    })
  }
})
