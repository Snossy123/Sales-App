import { describe, expect, it } from 'vitest'
import type { AuthUser } from '../api/types'
import { canViewFullPii, maskEmail, maskIdentifier, maskNationalId, maskPhone } from './pii'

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

describe('maskEmail and maskIdentifier', () => {
  it('masks email local part while keeping domain visible', () => {
    expect(maskEmail('admin@eleraqy.com')).toBe('ad•••@eleraqy.com')
  })

  it('masks device identifiers keeping last four characters', () => {
    expect(maskIdentifier('861768079521199')).toBe('•••••••••••1199')
  })
})

describe('canViewFullPii', () => {
  it('requires explicit customers.view_sensitive permission', () => {
    const editorOnly = { id: 1, permissions: ['customers.view', 'customers.edit', 'customers.manage'] } as unknown as AuthUser
    const sensitive = { id: 2, permissions: ['customers.view', 'customers.view_sensitive'] } as unknown as AuthUser
    expect(canViewFullPii(editorOnly)).toBe(false)
    expect(canViewFullPii(sensitive)).toBe(true)
  })
})
