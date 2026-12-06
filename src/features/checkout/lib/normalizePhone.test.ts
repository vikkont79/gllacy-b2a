import { describe, expect, it } from 'vitest'

import { normalizePhone } from './normalizePhone'

describe('normalizePhone', () => {
  it('normalizes +7 format with separators', () => {
    expect(normalizePhone('+7 (999) 123-45-67')).toBe('+79991234567')
  })

  it('normalizes 8 format', () => {
    expect(normalizePhone('8 999 123 45 67')).toBe('+79991234567')
  })

  it('normalizes 7 format', () => {
    expect(normalizePhone('79991234567')).toBe('+79991234567')
  })

  it('normalizes 10 digits as Russian number', () => {
    expect(normalizePhone('9991234567')).toBe('+79991234567')
  })

  it('returns trimmed original for invalid value', () => {
    expect(normalizePhone(' 123  ')).toBe('123')
  })
})
