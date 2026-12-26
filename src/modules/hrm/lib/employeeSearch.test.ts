import { describe, expect, it } from 'vitest'
import type { Employee } from '../../../api/types'
import { filterEmployeesByQuery, normalizeArabicSearch } from './employeeSearch'

const sample: Employee[] = [
  { id: 1, employee_code: 'EMP-0026', name: 'أحمد حمادة', phone: '01012345678', status: 'active', branch: { id: 1, name: 'Imbaba', name_ar: 'إمبابة' } } as Employee,
  { id: 2, employee_code: 'EMP-0040', name: 'مصطفى علي', phone: '01199887766', status: 'active', branch: { id: 2, name: 'Tanta', name_ar: 'طنطا' } } as Employee,
]

describe('employeeSearch Arabic normalization', () => {
  it('normalizes hamza, ta marbuta, and alif maqsura', () => {
    expect(normalizeArabicSearch('أحمد إمبابة')).toBe('احمد امبابه')
    expect(normalizeArabicSearch('مصطفى')).toBe('مصطفي')
  })

  it('matches by name, code, phone, and branch', () => {
    expect(filterEmployeesByQuery(sample, 'احمد حماده').map((e) => e.id)).toEqual([1])
    expect(filterEmployeesByQuery(sample, 'مصطفي').map((e) => e.id)).toEqual([2])
    expect(filterEmployeesByQuery(sample, '0026').map((e) => e.id)).toEqual([1])
    expect(filterEmployeesByQuery(sample, '9988').map((e) => e.id)).toEqual([2])
    expect(filterEmployeesByQuery(sample, 'امبابه').map((e) => e.id)).toEqual([1])
    expect(filterEmployeesByQuery(sample, 'غير موجود')).toEqual([])
  })
})
