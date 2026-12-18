/** Maps app routes to required permission keys (any one match grants access). */
export const ROUTE_PERMISSIONS: Record<string, string | string[]> = {
  '/': 'dashboard.view',
  '/pos': ['sales.pos.new', 'sales.pos'],
  '/pos/services': ['sales.pos.services', 'sales.pos'],
  '/pos/flow': ['sales.pos.new', 'sales.pos.services', 'sales.pos.accessories', 'sales.pos'],
  '/pricing/catalog': ['sales.pos.catalog', 'sales.pos'],
  '/pricing/promotions': 'promotions.view',
  '/sales/accessories': ['sales.pos.accessories', 'sales.pos'],
  '/sales/maintenance': ['sales.pos.services', 'sales.pos'],
  '/sales/mission': 'sales.daily_mission',
  '/inventory': 'inventory.gps.view',
  '/inventory/branch': [
    'inventory.branch.view',
    'inventory.branch.add',
    'inventory.branch.edit',
    'inventory.branch.delete',
    'inventory.branch.receive.view',
    'inventory.branch.receive.add',
    'inventory.branch.receive.edit',
    'inventory.branch.receive.delete',
    'inventory.branch.issue.view',
    'inventory.branch.issue.add',
    'inventory.branch.issue.edit',
    'inventory.branch.issue.delete',
    'inventory.branch.maintenance',
  ],
  '/inventory/movements': [
    'device_movements.view',
    'device_movements.create',
    'device_movements.confirm',
    'device_movements.reject',
    'device_movements.cancel',
    'device_movements.transfer_quantity',
    'device_movements.transfer_branch',
  ],
  '/inventory/add': ['inventory.stock.add', 'inventory.stock.receipts.view'],
  '/inventory/transfers': ['stock.distribute.view', 'stock.distribute'],
  '/inventory/returns': ['stock.return.view', 'stock.return'],
  '/inventory/warehouses': ['warehouses.view', 'warehouses.add', 'warehouses.edit', 'warehouses.sync'],
  '/inventory/settings': ['inventory.product.view', 'inventory.product.edit'],
  '/inventory/accessories': ['accessories.view', 'accessories.add', 'accessories.edit', 'accessories.delete'],
  '/inventory/accessory-packages': [
    'accessory_packages.view',
    'accessory_packages.add',
    'accessory_packages.edit',
    'accessory_packages.delete',
  ],
  '/inventory/accessory-stock': [
    'accessory_stock.view',
    'accessory_stock.add',
    'accessory_stock.distribute',
    'accessory_stock.return',
  ],
  '/customers': ['customers.manage', 'customers.view'],
  '/customers/add': ['customers.manage', 'customers.add'],
  '/distributors': ['customers.manage', 'distributors.view'],
  '/distributors/add': ['customers.manage', 'distributors.add'],
  '/services': 'services.view',
  '/services/add': 'services.add',
  '/contract-templates': 'contract_templates.view',
  '/invoices/review': ['review.view_queue', 'review.view_detail'],
  '/review/collections': 'review.view_collections',
  '/review/daily-reconciliation': 'review.daily_reconciliation.view',
  '/review/branch-inventory': 'review.view_branch_inventory',
  '/review/expenses': 'review.view_expenses',
  '/expenses/new': 'expenses.submit',
  '/invoices': ['review.view_contracts', 'sales.invoices.view'],
  '/invoices/mine': ['review.view_contracts', 'sales.invoices.view'],
  '/review/evaluation-queue': 'review.view_evaluation_queue',
  '/review/subscription-renewals': 'review.view_subscription_renewals',
  '/review/evaluation-questions': 'review.manage_evaluation_questions',
  '/installments': 'installments.view',
  '/installments/assignments': 'installments.assign',
  '/payments': 'payments.view',
  '/call-center/collections': 'external_collections.collect',
  '/admin/collection-accounts': ['collection_accounts.manage', 'collection_accounts.view'],
  '/daily-reports': 'daily_reports.view',
  '/departments': 'branches.manage',
  '/branches': 'branches.manage',
  '/sections': 'branches.manage',
  '/gps/management': 'branches.manage',
  '/sync-debug': 'sync.manage',
  '/admin/users': 'users.manage',
  '/admin/roles': 'roles.manage',
  '/admin/activity-log': 'audit.view',
  '/admin/trash': 'trash.view',
  '/admin/faq': 'faq.manage',
  '/admin/feedback': 'feedback.view',
  '/admin/settings': 'system.settings.manage',
  '/help/faq': 'dashboard.view',
  '/feedback': 'dashboard.view',
  '/crm': ['crm.referrals.pipeline'],
  '/crm/ceo': ['crm.ceo.view'],
  '/crm/referrals': ['crm.referrals.pipeline'],
  '/crm/referrals/add': ['crm.referrals.pipeline'],
  '/crm/referrals/list': ['crm.referrals.list'],
  '/crm/referrals/network': ['crm.referrals.network'],
  '/crm/reports/employees': ['crm.reports.referrals'],
  '/crm/reports/leaderboard': ['crm.reports.leaderboard'],
  '/crm/reports/owner-detail': ['crm.reports.owner_detail'],
  '/crm/reports/owner-pipeline': ['crm.reports.pipeline'],
  '/crm/activities': ['crm.activities.view'],
  '/crm/call-logs': ['crm.view_own_call_log', 'crm.view_all_call_log'],
  '/crm/reports': ['crm.reports.referrals'],
  '/crm/tasks': ['crm.tasks.view'],
  '/support/my-tasks': 'support.view_assigned_tasks',
  '/support/tasks': ['support.view_all_tasks', 'support.assign_tasks'],
  '/problems': 'contract_cases.manage',
  '/accounting': 'accounting.access_accounting_module',
  '/accounting/chart-of-accounts': 'accounting.manage_accounts',
  '/accounting/journal-entries': 'accounting.view_journal',
  '/accounting/transfers': 'accounting.view_transfer',
  '/accounting/transactions': 'accounting.map_transactions',
  '/accounting/reports': 'accounting.view_reports',
  '/accounting/budgets': 'accounting.manage_budget',
  '/accounting/settings': 'accounting.access_accounting_module',
  '/hrm': 'hrm.dashboard.view',
  '/hrm/employees': 'hr.employees.manage',
  '/hrm/jobs': 'hrm.jobs.manage',
  '/hrm/reports': 'hrm.reports.view',
  '/hrm/leaves': 'hrm.leave.manage',
  '/hrm/leave-types': 'hrm.leave.manage',
  '/hrm/attendance': 'hrm.attendance.manage',
  '/hrm/zk-devices': 'hrm.attendance.manage',
  '/hrm/shifts': 'hrm.shift.manage',
  '/hrm/holidays': 'hrm.holiday.manage',
  '/hrm/allowances': 'hrm.allowance.manage',
  '/hrm/payroll': 'hrm.payroll.manage',
  '/hrm/payroll-groups': 'hrm.payroll.manage',
  '/hrm/sales-targets': 'hrm.sales_target.manage',
  '/hrm/settings': 'hrm.settings.manage',
}

function asPermissionList(value: string | string[] | undefined): string[] | null {
  if (!value) return null
  return Array.isArray(value) ? value : [value]
}

export function resolveRoutePermissions(path: string): string[] | null {
  const normalized = path.replace(/\/$/, '') || '/'

  if (ROUTE_PERMISSIONS[normalized]) {
    return asPermissionList(ROUTE_PERMISSIONS[normalized])
  }

  if (normalized.match(/^\/customers\/\d+\/edit$/)) return ['customers.manage', 'customers.edit']
  if (normalized.startsWith('/customers/')) return ['customers.manage', 'customers.view']
  if (normalized.startsWith('/distributors/')) return ['customers.manage', 'distributors.view']
  if (normalized.match(/^\/services\/.+\/edit$/)) return ['services.edit']
  if (normalized.startsWith('/services/')) return ['services.view']
  if (normalized.startsWith('/contract-templates/')) return ['contract_templates.view']
  if (normalized.match(/^\/departments\/\d+$/)) return ['branches.manage']
  if (normalized.match(/^\/branches\/\d+$/)) return ['branches.manage']
  if (normalized.match(/^\/review\/expenses\/\d+$/)) {
    return ['expenses.submit', 'review.view_expenses', 'review.approve_expenses', 'expenses.edit', 'expenses.delete']
  }
  if (normalized.match(/^\/review\/collections\/\d+$/)) {
    return ['review.view_collections', 'review.confirm_collections']
  }
  if (normalized.startsWith('/review/daily-reconciliation/')) return ['review.daily_reconciliation.view']
  if (normalized === '/inventory/movements/new') {
    return [
      'device_movements.create',
      'device_movements.transfer_quantity',
      'device_movements.transfer_branch',
    ]
  }
  if (normalized.startsWith('/inventory/movements')) {
    return asPermissionList(ROUTE_PERMISSIONS['/inventory/movements'])
  }
  if (normalized.match(/^\/payments\/\d+\/receipt$/)) {
    return ['payments.view']
  }
  if (normalized.startsWith('/daily-reports')) {
    return ['daily_reports.view']
  }
  if (
    normalized.match(/^\/invoices\/[^/]+\/contract-print$/) ||
    normalized.match(/^\/invoices\/[^/]+\/ownership-transfer-contract$/) ||
    normalized.match(/^\/invoices\/[^/]+\/service-contract(?:\/[^/]+)?$/) ||
    normalized.match(/^\/invoices\/[^/]+\/warranty-card$/)
  ) {
    return ['sales.invoices.view', 'review.view_contracts']
  }
  if (normalized.match(/^\/invoices\/[^/]+\/edit$/)) {
    return ['sales.invoices.edit']
  }
  if (normalized.match(/^\/invoices\/review\/\d+$/)) {
    return ['review.view_queue', 'review.view_detail']
  }
  if (normalized.match(/^\/review\/evaluation-queue\/\d+$/)) {
    return ['review.view_evaluation_queue', 'review.record_evaluation']
  }
  if (normalized.match(/^\/contracts\/\d+/)) {
    return null
  }
  if (normalized.match(/^\/invoices\/\d+/)) {
    return ['review.view_contracts', 'sales.invoices.view', 'review.view_detail']
  }
  if (normalized.startsWith('/accounting/chart-of-accounts')) {
    return ['accounting.manage_accounts']
  }
  if (normalized.startsWith('/accounting/')) {
    const accountingRoute = normalized.match(/^\/accounting\/[^/]+/)?.[0] ?? '/accounting'
    return asPermissionList(ROUTE_PERMISSIONS[accountingRoute] ?? ROUTE_PERMISSIONS['/accounting'])
  }
  if (normalized.startsWith('/hrm/employees')) {
    return ['hr.employees.manage']
  }
  if (normalized.startsWith('/hrm/')) {
    const hrmRoute = normalized.match(/^\/hrm\/[^/]+/)?.[0] ?? '/hrm'
    return asPermissionList(ROUTE_PERMISSIONS[hrmRoute] ?? ROUTE_PERMISSIONS['/hrm'])
  }
  if (normalized.startsWith('/admin/')) {
    const adminRoute = normalized.match(/^\/admin\/[^/]+/)?.[0] ?? '/admin/users'
    const value = ROUTE_PERMISSIONS[adminRoute]
    if (!value) return ['users.manage']
    return asPermissionList(value)
  }
  if (normalized.match(/^\/crm\/referrals\/\d+$/)) {
    return [
      'crm.referrals.pipeline',
      'crm.referrals.list',
      'crm.referrals.network',
      'crm.reports.owner_detail',
      'crm.activities.view',
      'crm.view_own_call_log',
      'crm.view_all_call_log',
    ]
  }
  if (normalized.startsWith('/crm/reports/employees')) {
    return ['crm.reports.referrals']
  }
  if (normalized.startsWith('/crm/reports/owners')) {
    return [
      'crm.reports.owner_detail',
      'crm.reports.leaderboard',
      'crm.reports.pipeline',
    ]
  }
  if (normalized.startsWith('/crm/')) {
    const crmRoute = normalized.match(/^\/crm\/[^/]+/)?.[0] ?? '/crm'
    const value = ROUTE_PERMISSIONS[crmRoute] ?? ROUTE_PERMISSIONS['/crm']
    if (!value) return ['crm.access_own_leads']
    return asPermissionList(value)
  }

  return null
}

export function userCanAccessByPermissions(
  userPermissions: string[] | undefined,
  required: string[] | null,
): boolean | null {
  if (!required?.length) return null
  if (!userPermissions?.length) return null
  return required.some((permission) => userPermissions.includes(permission))
}
