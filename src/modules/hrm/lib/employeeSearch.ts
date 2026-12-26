import type { Employee } from '../../../api/types'

/**
 * Normalize Arabic text for forgiving search:
 * - Unifies أ/إ/آ/ٱ -> ا
 * - Unifies ة -> ه
 * - Unifies ى -> ي
 * - Strips Arabic diacritics (harakat) and tatweel
 * - Converts Arabic-Indic digits to Latin digits
 */
export function normalizeArabicSearch(value?: string | null): string {
  if (!value) return ''
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
}

export function filterEmployeesByQuery(employees: Employee[], query: string): Employee[] {
  const needle = normalizeArabicSearch(query)
  if (!needle) return employees

  return employees.filter((emp) => {
    const branchName =
      (emp as Employee & { branch?: { name?: string | null; name_ar?: string | null } }).branch?.name_ar ??
      (emp as Employee & { branch?: { name?: string | null; name_ar?: string | null } }).branch?.name ??
      ''
    const haystack = normalizeArabicSearch(
      `${emp.name ?? ''} ${emp.employee_code ?? ''} ${emp.phone ?? ''} ${branchName}`,
    )
    return haystack.includes(needle)
  })
}
