import type { Employee } from '../api/types'

export function isEligibleTechnician(employee: Pick<Employee, 'job_title' | 'section'>): boolean {
  const title = employee.job_title ?? ''
  const department = `${employee.section?.name_ar ?? ''} ${employee.section?.name ?? ''}`
  return title.includes('فني') || department.includes('دعم') || /support/i.test(department)
}

export function eligibleTechnicians<T extends Pick<Employee, 'job_title' | 'section'>>(
  employees: T[],
): T[] {
  return employees.filter(isEligibleTechnician)
}
