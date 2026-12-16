import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { loadEnglish, setLanguage } from '../i18n/runtime'
import { mcdReducer } from './mcdReducer'
import type { McdEditorState } from './mcdReducer'

const empty: McdEditorState = { mcd: { properties: [], entities: [{ id: 'e', name: 'Place', attributes: [] }], associations: [] }, layout: {} }

beforeAll(() => loadEnglish())
afterEach(() => setLanguage('fr'))

describe('noms proposés', () => {
  it('suivent la langue de l’interface pour une nouvelle propriété', async () => {
    expect(mcdReducer(empty, { type: 'ADD_PROPERTY' }).mcd.properties[0]?.name).toBe('propriete 1')
    await setLanguage('en')
    expect(mcdReducer(empty, { type: 'ADD_PROPERTY' }).mcd.properties[0]?.name).toBe('property 1')
    expect(mcdReducer(empty, { type: 'ADD_ATTRIBUTE', ownerId: 'e' }).mcd.properties[0]?.name).toBe('property 1')
  })
})
