import { describe, it, expect } from 'vitest'
import { PREVIEW_UPDATE, parsePreviewUpdate } from './preview-bridge'

const ev = (origin: string, data: unknown) => ({ origin, data }) as MessageEvent
const ORIGIN = 'https://dash.example'

describe('parsePreviewUpdate', () => {
  it('returns the storefront content from a valid message', () => {
    const content = { theme: { primaryColor: '#111' }, sections: [] }
    expect(parsePreviewUpdate(ev(ORIGIN, { type: PREVIEW_UPDATE, storefront: content }), ORIGIN)).toEqual(content)
  })
  it('rejects a mismatched origin', () => {
    expect(parsePreviewUpdate(ev('https://evil.example', { type: PREVIEW_UPDATE, storefront: {} }), ORIGIN)).toBeNull()
  })
  it('rejects an empty expected origin', () => {
    expect(parsePreviewUpdate(ev(ORIGIN, { type: PREVIEW_UPDATE, storefront: {} }), '')).toBeNull()
  })
  it('rejects the wrong message type', () => {
    expect(parsePreviewUpdate(ev(ORIGIN, { type: 'other', storefront: {} }), ORIGIN)).toBeNull()
  })
  it('rejects a missing storefront payload', () => {
    expect(parsePreviewUpdate(ev(ORIGIN, { type: PREVIEW_UPDATE }), ORIGIN)).toBeNull()
  })
})
