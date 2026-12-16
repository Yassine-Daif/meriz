import { describe, expect, it } from 'vitest'
import { assignmentViews, effectiveTools, parseAssignmentInterface } from './assignmentInterface'
import type { AssignmentInterface } from './assignmentInterface'
import { visibleViews } from './interfaceMode'
describe('Contrat des réglages d’exercice',()=>{
  it('accepte une ancienne réponse sans restriction explicite',()=>{
    expect(parseAssignmentInterface(undefined)).toBeNull()
    expect(parseAssignmentInterface(null)).toBeNull()
  })
  it('refuse une réponse ambiguë au lieu de proposer tous les outils',()=>{
    for(const views of [[],['admin'],['mcd','mcd'],{mcd:true}]) expect(parseAssignmentInterface({views,export_image:true,export_model:false})).toBeUndefined()
    expect(parseAssignmentInterface({views:['mcd'],export_image:true})).toBeUndefined()
    expect(parseAssignmentInterface({views:['mcd'],export_image:'false',export_model:false})).toBeUndefined()
  })
  it('permet au professeur de débloquer une vue avancée pour un débutant',()=>{
    const settings=parseAssignmentInterface({views:['dictionnaire','mcd','sql'],export_image:false,export_model:false})
    expect(visibleViews('beginner')).not.toContain('sql')
    expect(settings).toBeTruthy()
    expect(assignmentViews(settings!)).toContain('sql')
    expect(assignmentViews(settings!)).not.toContain('code')
  })
})

describe('Interface d’exercice et mode examen combinés', () => {
  const settings: AssignmentInterface = { views: ['dictionnaire', 'mcd', 'sql'], export_image: true, export_model: false }
  const open = { learn: true, copy: true, export_image: true, export_model: true }
  const closed = { learn: false, copy: false, export_image: false, export_model: false }
  const views = assignmentViews(settings)

  it('ne change rien hors examen', () => {
    expect(effectiveTools(views, settings, null)).toEqual({ views, exportImage: true, exportModel: false, copy: true })
    expect(effectiveTools(views, null, undefined)).toEqual({ views, exportImage: true, exportModel: true, copy: true })
  })

  it('retire Apprendre, la copie et les exports quand le prof les ferme', () => {
    const tools = effectiveTools(views, settings, closed)
    expect(tools.views).not.toContain('apprendre')
    expect(tools.views).toContain('sql')
    expect(tools).toMatchObject({ exportImage: false, exportModel: false, copy: false })
  })

  it('ne rend jamais ce que l’interface de l’exercice avait fermé', () => {
    const tools = effectiveTools(views, settings, open)
    expect(tools.views).toContain('apprendre')
    expect(tools.exportModel).toBe(false)
    expect(tools.exportImage).toBe(true)
  })
})
