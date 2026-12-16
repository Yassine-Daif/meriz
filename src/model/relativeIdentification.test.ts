import { describe, expect, it } from 'vitest'
import type { Leg, Mcd } from './mcd'
import { mcdReducer } from './mcdReducer'
import type { McdEditorState } from './mcdReducer'
import { createModelDoc } from './modelDoc'
import { validate, validationErrors } from './validate'
import { clientCommande, commandeLignes } from './testFixtures'
import { buildMpd, DEFAULT_MPD_SETTINGS, mpdToSql, SQL_DIALECTS } from './mpd'
import { mcdToMld } from './mld'
import { generateFiles } from './codegen'
import { parseModelFile, serializeModel } from '../lib/persistence'
import { mcdToFlow } from '../canvas/mcdToFlow'
import type { LegFlowEdge } from '../canvas/mcdToFlow'

/**
 * L'identification relative de bout en bout, hors passage au MLD
 * (mld.test.ts) : réducteur, validation, fichier, document Yjs, canvas.
 */

const stateOf = (mcd: Mcd): McdEditorState => ({ mcd, layout: {} })
const base = stateOf(commandeLignes)
const RELATIVE_LEG = 'leg-contenir-ligne'

function legOf(mcd: Mcd, legId: string): Leg | undefined {
  return mcd.associations.flatMap((a) => a.legs).find((leg) => leg.id === legId)
}

/** Remplace une patte, pour fabriquer un cas invalide. */
function withLeg(mcd: Mcd, legId: string, change: (leg: Leg) => Leg): Mcd {
  return {
    ...mcd,
    associations: mcd.associations.map((a) => ({ ...a, legs: a.legs.map((leg) => (leg.id === legId ? change(leg) : leg)) })),
  }
}

function errors(mcd: Mcd) {
  return validationErrors(validate(mcd)).filter((p) => p.message.includes('relative') || p.message.includes('faible'))
}

describe('identification relative, réducteur', () => {
  it('marque puis démarque une patte, sans laisser de champ vide', () => {
    const ordinaire = mcdReducer(base, { type: 'SET_LEG_RELATIVE', legId: RELATIVE_LEG, relative: false })
    expect(legOf(ordinaire.mcd, RELATIVE_LEG)).not.toHaveProperty('relative')
    const marquee = mcdReducer(ordinaire, { type: 'SET_LEG_RELATIVE', legId: RELATIVE_LEG, relative: true })
    expect(marquee.mcd).toEqual(commandeLignes)
  })

  it('ne change pas la cardinalité en silence', () => {
    const state = mcdReducer(base, { type: 'SET_LEG_RELATIVE', legId: 'leg-retourner-ligne', relative: true })
    expect(legOf(state.mcd, 'leg-retourner-ligne')).toMatchObject({ relative: true, cardinality: { min: 0, max: 'n' } })
  })
})

describe('identification relative, validation (règles 25 à 29)', () => {
  it('accepte le cas de référence', () => {
    expect(validationErrors(validate(commandeLignes))).toEqual([])
  })

  it('25. refuse une patte relative qui n’est pas (1,1), sur la patte', () => {
    const problems = errors(withLeg(commandeLignes, RELATIVE_LEG, (leg) => ({ ...leg, cardinality: { min: 0, max: 1 } })))
    expect(problems.map((p) => p.elementId)).toEqual([RELATIVE_LEG])
    expect(problems[0]?.message).toContain('(1,1)')
  })

  it('26. refuse une association qui n’est pas binaire', () => {
    const mcd: Mcd = {
      ...commandeLignes,
      associations: commandeLignes.associations.map((a) =>
        a.id === 'asso-contenir'
          ? { ...a, legs: [...a.legs, { id: 'leg-contenir-produit', entityId: 'ent-produit', cardinality: { min: 0, max: 'n' } }] }
          : a,
      ),
    }
    const problems = errors(mcd)
    expect(problems.map((p) => p.elementId)).toEqual([RELATIVE_LEG])
    expect(problems[0]?.message).toContain('binaire')
  })

  it('27. refuse une entité faible sans identifiant propre', () => {
    const mcd: Mcd = {
      ...commandeLignes,
      entities: commandeLignes.entities.map((e) =>
        e.id === 'ent-ligne' ? { ...e, attributes: e.attributes.map((ref) => ({ ...ref, isIdentifier: false })) } : e,
      ),
    }
    expect(errors(mcd).map((p) => p.elementId)).toEqual(['ent-ligne'])
  })

  it('28. signale un cycle sur chaque entité concernée', () => {
    const mcd: Mcd = {
      ...commandeLignes,
      associations: [
        ...commandeLignes.associations,
        {
          id: 'asso-boucle',
          name: 'boucle',
          attributes: [],
          legs: [
            { id: 'leg-boucle-commande', entityId: 'ent-commande', cardinality: { min: 1, max: 1 }, relative: true },
            { id: 'leg-boucle-ligne', entityId: 'ent-ligne', cardinality: { min: 0, max: 'n' } },
          ],
        },
      ],
    }
    const cycles = errors(mcd).filter((p) => p.message.includes('cycle'))
    expect(cycles.map((p) => p.elementId).sort()).toEqual(['ent-commande', 'ent-ligne'])
  })

  it('29. refuse une entité faible qui est aussi fille de spécialisation', () => {
    const mcd: Mcd = {
      ...commandeLignes,
      specializations: [{ id: 's', parentId: 'ent-produit', childIds: ['ent-ligne'], coverage: 'partielle', disjunction: 'exclusive' }],
    }
    expect(errors(mcd).some((p) => p.elementId === 'ent-ligne' && p.message.includes('fille'))).toBe(true)
  })
})

describe('identification relative, fichier', () => {
  it('écrit la version 3 sans spécialisation et relit le marquage sans perte', () => {
    const text = serializeModel(base, DEFAULT_MPD_SETTINGS)
    const file = JSON.parse(text)
    expect(file.version).toBe(3)
    expect(file.mcd).not.toHaveProperty('specializations')
    const result = parseModelFile(text)
    expect(result.ok && result.state.mcd).toEqual(commandeLignes)
  })

  it('reste en version 2 sans marquage', () => {
    expect(JSON.parse(serializeModel(stateOf(clientCommande), DEFAULT_MPD_SETTINGS)).version).toBe(2)
  })

  it('ignore un marquage glissé dans un fichier en version 2', () => {
    const file = JSON.parse(serializeModel(base, DEFAULT_MPD_SETTINGS))
    file.version = 2
    const result = parseModelFile(JSON.stringify(file))
    expect(result.ok && legOf(result.state.mcd, RELATIVE_LEG)).not.toHaveProperty('relative')
  })

  it('refuse un marquage mal formé', () => {
    const file = JSON.parse(serializeModel(base, DEFAULT_MPD_SETTINGS))
    file.mcd.associations[0].legs[1].relative = 'oui'
    expect(parseModelFile(JSON.stringify(file)).ok).toBe(false)
  })
})

describe('identification relative, document Yjs', () => {
  it('rend le marquage tel quel et annule son retrait', () => {
    const doc = createModelDoc(base)
    expect(doc.snapshot().mcd).toEqual(commandeLignes)
    doc.apply({ type: 'SET_LEG_RELATIVE', legId: RELATIVE_LEG, relative: false })
    expect(legOf(doc.snapshot().mcd, RELATIVE_LEG)).not.toHaveProperty('relative')
    doc.undo()
    expect(doc.snapshot().mcd).toEqual(commandeLignes)
    doc.destroy()
  })

  it('transmet le marquage à un second participant', () => {
    const premier = createModelDoc(stateOf(clientCommande))
    const second = createModelDoc(stateOf(clientCommande), { seed: false })
    second.sync.applyRemote(premier.sync.diffSince(second.sync.stateVector()))
    premier.apply({ type: 'SET_LEG_RELATIVE', legId: 'leg-passer-commande', relative: true })
    second.sync.applyRemote(premier.sync.diffSince(second.sync.stateVector()))
    expect(legOf(second.snapshot().mcd, 'leg-passer-commande')?.relative).toBe(true)
    premier.destroy()
    second.destroy()
  })
})

describe('identification relative, rendu du canvas', () => {
  it('passe le marquage à la patte et le dit dans son libellé accessible', () => {
    const { edges } = mcdToFlow(commandeLignes, {})
    const legs = edges.filter((edge): edge is LegFlowEdge => edge.type === 'leg')
    const relative = legs.find((edge) => edge.id === RELATIVE_LEG)
    expect(relative?.data?.relative).toBe(true)
    expect(relative?.ariaLabel).toBe('Patte de contenir vers Ligne, cardinalité 1,1, identification relative')
    expect(legs.find((edge) => edge.id === 'leg-concerner-ligne')?.ariaLabel).not.toContain('relative')
  })
})

describe('identification relative, chaîne complète jusqu au SQL et au code', () => {
  for (const { id: dialect } of SQL_DIALECTS) {
    it(`pose la clé primaire composée en ${dialect}`, () => {
      const settings = { ...DEFAULT_MPD_SETTINGS, dialect }
      const sql = mpdToSql(buildMpd(mcdToMld(commandeLignes), settings), dialect, { includeDrops: false })
      expect(sql).toMatch(/PRIMARY KEY \(\W?numeroCommande\W?, \W?numeroLigne\W?\)/)
    })
  }

  it('produit le code des deux frameworks', () => {
    const tables = mcdToMld(commandeLignes)
    for (const framework of ['laravel', 'symfony'] as const) {
      expect(generateFiles(framework, commandeLignes, tables, DEFAULT_MPD_SETTINGS).length).toBeGreaterThan(0)
    }
  })

  it("donne à Doctrine une identité dérivée : la relation vers l'entité forte est aussi #[ORM\\Id]", () => {
    const files = generateFiles('symfony', commandeLignes, mcdToMld(commandeLignes), DEFAULT_MPD_SETTINGS)
    const ligne = files.find((file) => file.path === 'src/Entity/Ligne.php')?.content ?? ''
    expect(ligne).toMatch(/#\[ORM\\Id\]\n\s+#\[ORM\\ManyToOne\(targetEntity: Commande::class/)
    // La relation ordinaire vers Produit ne fait pas partie de la clé.
    expect(ligne).not.toMatch(/#\[ORM\\Id\]\n\s+#\[ORM\\ManyToOne\(targetEntity: Produit::class/)
  })
})
