import { describe, expect, it } from 'vitest'
import { maskNationalId, maskPhone } from './pii'

describe('maskNationalId', () => {
  it('keeps the last four digits', () => {
    expect(maskNationalId('29501011234567')).toBe('••••••••••4567')
  })
})

describe('maskPhone', () => {
  it('keeps the last three digits', () => {
    expect(maskPhone('01012345678')).toBe('••••••••678')
  })
})
