import { describe, expect, it } from 'vitest'
import { crmPageForPath, isCrmPageEnabled } from './crmPageVisibility'

describe('crmPageVisibility', () => {
  it('keeps pages enabled when context, departmentId, departments, or matching department is missing', () => {
    expect(isCrmPageEnabled('tasks')).toBe(true)
    expect(isCrmPageEnabled('activities', null)).toBe(true)
    expect(isCrmPageEnabled('tasks', { departmentId: null, departments: [] })).toBe(true)
    expect(isCrmPageEnabled('tasks', { departmentId: 1 })).toBe(true)
    expect(
      isCrmPageEnabled('tasks', {
        departmentId: 99,
        departments: [{ id: 1, settings: { crm_tasks_enabled: false } }],
      }),
    ).toBe(true)
  })

  it('keeps pages enabled when settings are null or undefined and disables only explicitly false pages', () => {
    expect(
      isCrmPageEnabled('tasks', {
        departmentId: 1,
        departments: [{ id: 1, settings: null }],
      }),
    ).toBe(true)

    expect(
      isCrmPageEnabled('tasks', {
        departmentId: 1,
        departments: [{ id: 1, settings: { crm_tasks_enabled: true, crm_activities_enabled: false } }],
      }),
    ).toBe(true)

    expect(
      isCrmPageEnabled('activities', {
        departmentId: 1,
        departments: [{ id: 1, settings: { crm_tasks_enabled: true, crm_activities_enabled: false } }],
      }),
    ).toBe(false)

    expect(
      isCrmPageEnabled('tasks', {
        departmentId: 2,
        departments: [
          { id: 1, settings: { crm_tasks_enabled: true } },
          { id: 2, settings: { crm_tasks_enabled: false, crm_activities_enabled: null } },
        ],
      }),
    ).toBe(false)

    expect(
      isCrmPageEnabled('activities', {
        departmentId: 2,
        departments: [
          { id: 1, settings: { crm_tasks_enabled: true } },
          { id: 2, settings: { crm_tasks_enabled: false, crm_activities_enabled: null } },
        ],
      }),
    ).toBe(true)
  })

  it('resolves crmPageForPath for tasks, activities, subpaths, and unrelated paths', () => {
    expect(crmPageForPath('/crm/tasks')).toBe('tasks')
    expect(crmPageForPath('/crm/tasks/')).toBe('tasks')
    expect(crmPageForPath('/crm/tasks/42')).toBe('tasks')

    expect(crmPageForPath('/crm/activities')).toBe('activities')
    expect(crmPageForPath('/crm/activities/')).toBe('activities')
    expect(crmPageForPath('/crm/activities/15')).toBe('activities')

    expect(crmPageForPath('/crm/call-logs')).toBeNull()
    expect(crmPageForPath('/crm/tasks-archive')).toBeNull()
    expect(crmPageForPath('/')).toBeNull()
  })
})
