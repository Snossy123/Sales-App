export interface PaginatedResponse<T> {
  data: T[]
  current_page: number
  last_page: number
  per_page: number
  total: number
}

export interface AdministrationCrmPageSettings {
  /** Absent or true keeps the page visible. False hides it for this administration. */
  crm_tasks_enabled?: boolean | null
  crm_activities_enabled?: boolean | null
}

export interface Administration {
  id: number
  name: string
  name_ar?: string | null
  code: string
  address?: string | null
  phone?: string | null
  is_active?: boolean
  settings?: (AdministrationCollectionSettings &
    AdministrationCrmPageSettings & { messaging?: AdministrationMessagingSettings | null }) | null
  administration_stock?: DepartmentStock
}

export interface AdministrationMessagingSettings {
  whatsapp_enabled?: boolean | null
  driver?: 'inherit' | 'twilio' | 'http' | 'log' | null
  follow_up_phone?: string | null
  follow_up_label?: string | null
  append_follow_up_link?: boolean | null
  twilio?: {
    sid?: string | null
    auth_token?: string | null
    from?: string | null
  } | null
  http?: {
    url?: string | null
    token?: string | null
    instance_id?: string | null
  } | null
}

export interface AdministrationCollectionSettings {
  reconciliation_enabled?: boolean | null
  overdue_grace_days?: number | null
  late_fee_mode?: 'daily_fixed' | 'percent' | null
  late_fee_daily_amount?: number | null
  late_fee_percent?: number | null
  waive_late_fee_on_close?: boolean | null
}

/** Branch-level organizational unit (قسم). */
export interface Section {
  id: number
  branch_id?: number | null
  name: string
  name_ar?: string | null
  code: string
  branch?: Branch
}

export interface Department {
  id: number
  name: string
  name_ar?: string | null
  code: string
  address?: string | null
  phone?: string | null
  is_active?: boolean
  settings?: (AdministrationCollectionSettings & AdministrationCrmPageSettings) | null
  administration_stock?: DepartmentStock
}

export interface DepartmentStockBreakdown {
  available: number
  sold: number
  reserved: number
  in_custody: number
  other: number
}

export interface DepartmentStock {
  administration_id: number
  quantity: number
  pending: number
  distributed?: number
  breakdown?: DepartmentStockBreakdown
}

export interface StockReceipt {
  id: number
  administration_id: number
  warehouse_id: number
  product_model_id: number
  quantity: number
  received_by?: number | null
  notes?: string | null
  created_at?: string
  administration?: Administration
  received_by_user?: { id: number; name: string }
  receivedBy?: { id: number; name: string }
}

export interface StockTransfer {
  id: number
  transfer_number: string
  from_warehouse_id: number
  to_warehouse_id: number
  status: string
  transfer_kind?: string
  requested_by?: number | null
  completed_at?: string | null
  notes?: string | null
  created_at?: string
  from_warehouse?: Warehouse
  to_warehouse?: Warehouse
  requester?: { id: number; name: string }
  lines?: Array<{ id: number; product_unit_id: number }>
}

export interface DeviceMovementLine {
  id: number
  product_unit_id: number
  previous_state?: string | null
  product_unit?: ProductUnit
}

export interface DeviceMovement {
  id: number
  movement_number: string
  from_warehouse_id: number
  to_warehouse_id: number
  sender_user_id: number
  recipient_user_id: number
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | string
  notes?: string | null
  rejection_reason?: string | null
  confirmed_at?: string | null
  rejected_at?: string | null
  created_at?: string
  lines_count?: number
  from_warehouse?: Warehouse & { branch?: Branch }
  to_warehouse?: Warehouse & { branch?: Branch }
  sender?: { id: number; name: string }
  recipient?: { id: number; name: string }
  confirmer?: { id: number; name: string }
  lines?: DeviceMovementLine[]
}

export interface InventoryOverviewRow {
  row_type: 'administration_pending' | 'branch'
  administration_id: number
  administration_name_ar: string
  branch_id?: number
  branch_name_ar?: string
  quantity: number
  available: number
  reserved: number
  sold: number
  in_custody?: number
  transfer?: number
  maintenance?: number
  other?: number
  pending?: number
}

export interface Branch {
  id: number
  administration_id?: number
  name: string
  name_ar?: string | null
  code: string
  address?: string | null
  phone?: string | null
  is_active?: boolean
  administration?: Administration
  /** @deprecated Use administration */
  department?: Department
  warehouses?: Warehouse[]
}

export interface Warehouse {
  id: number
  branch_id?: number | null
  administration_id?: number | null
  name: string
  name_ar?: string | null
  code: string
  is_active?: boolean
  is_central?: boolean
  branch?: Branch
  administration?: Administration
}

export interface Role {
  id: number
  name: string
  name_ar?: string | null
}

export type DemoRole =
  | 'super_admin'
  | 'admin'
  | 'sales'
  | 'reviewer'
  | 'collector'
  | 'call_center'
  | 'crm'
  | 'hr_manager'
  | 'accountant'
  | 'support'
export type UserSection = 'sales' | 'review' | 'collection'

export type SupportTaskStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled'

export interface SupportTask {
  has_active_installation_commission?: boolean
  id: number
  sales_invoice_id: number
  sales_invoice_line_id?: number | null
  customer_id?: number | null
  employee_id?: number | null
  task_type?: string | null
  contract_case_id?: number | null
  status: SupportTaskStatus
  scheduled_at?: string | null
  completed_at?: string | null
  executed_at?: string | null
  notes?: string | null
  created_at?: string | null
  employee_name?: string | null
  customer_name?: string | null
  customer_phone?: string | null
  invoice_number?: string | null
  review_status?: 'pending' | 'approved' | 'rejected' | 'cancelled' | null
  contract_status?: string | null
  is_expired?: boolean | null
  subscription_status?: 'active' | 'expired' | 'permanent' | 'pending_review' | 'rejected' | 'cancelled' | null
  subscription_status_label?: string | null
  serial_number?: string | null
  vehicle_info?: string | null
  vehicle_type?: string | null
  issuance_voucher?: CustodyVoucher | null
  sales_invoice?: SalesInvoice | null
  sales_invoice_line?: SalesInvoiceLine | null
}

export type ServiceEvaluationAnswerType = 'text' | 'rating' | 'yes_no'

export type ServiceEvaluationRequestStatus = 'pending' | 'completed' | 'unreachable'

export interface ServiceEvaluationQuestion {
  id: number
  question_ar: string
  answer_type: ServiceEvaluationAnswerType
  sort_order?: number
  is_active?: boolean
}

export interface ServiceEvaluationAnswer {
  id?: number
  service_evaluation_question_id: number
  answer_text?: string | null
  answer_rating?: number | null
  question_ar?: string | null
  answer_type?: ServiceEvaluationAnswerType
}

export interface ServiceEvaluationRequest {
  id: number
  support_task_id: number
  sales_invoice_id: number
  sales_invoice_line_id?: number | null
  customer_id: number
  executed_at?: string | null
  status: ServiceEvaluationRequestStatus
  overall_rating?: number | null
  notes?: string | null
  completed_at?: string | null
  customer_name?: string | null
  customer_phone?: string | null
  invoice_number?: string | null
  vehicle_info?: string | null
  serial_number?: string | null
  technician_name?: string | null
  recorded_by_name?: string | null
  answers?: ServiceEvaluationAnswer[]
  call_log?: {
    id: number
    mobile_number?: string | null
    mobile_name?: string | null
    duration?: number | null
    start_time?: string | null
    audio_url?: string | null
  } | null
}

export type SubscriptionRenewalStatus = 'overdue' | 'due_soon' | 'upcoming'

export interface SubscriptionRenewalQueueItem {
  id: number
  sales_invoice_id: number
  customer_id?: number | null
  invoice_number?: string | null
  subscription_renewal_date?: string | null
  days_until_renewal?: number | null
  renewal_status?: SubscriptionRenewalStatus | null
  renewal_type?: string | null
  customer_name?: string | null
  customer_phone?: string | null
  customer_phone_invalid?: boolean
  customer_phone_2?: string | null
  serial_number?: string | null
  sim_number?: string | null
  username?: string | null
  vehicle_type?: string | null
  vehicle_plate_letters?: string | null
  vehicle_plate_numbers?: string | null
  chassis_number?: string | null
  engine_number?: string | null
  vehicle_info?: string | null
  branch_name?: string | null
  confirmed_at?: string | null
}

export type SubscriptionRenewalCandidate = SubscriptionRenewalQueueItem

export interface AuthUser {
  id: number
  name: string
  email: string
  organization_id: number
  administration_id?: number | null
  branch_id?: number | null
  section_id?: number | null
  administration?: Administration | null
  branch?: Branch | null
  section?: Section | null
  organization?: { id: number; name: string; name_ar?: string; enabled_modules?: string[] | null }
  roles?: Role[]
  permissions?: string[]
  data_scope?: 'organization' | 'administration' | 'branches' | 'branch' | 'none'
  data_scope_label?: string | null
  allowed_branch_ids?: number[]
  active_branch_id?: number | null
  branches?: Branch[]
  preferences?: UserPreferences
  demo_role?: DemoRole
  workflow_section?: UserSection
  must_change_password?: boolean
  profile_photo_url?: string | null
}

export interface UserPreferences {
  tours?: Partial<Record<string, boolean>>
  active_branch_id?: number | null
}

export interface LoginResponse {
  token: string
  token_type: string
  user: AuthUser
}

export interface DashboardPreviousPeriod {
  sales: number
  invoices: number
  sales_change_percent: number | null
  invoices_change_percent: number | null
}

export interface DashboardSalesByPaymentTerm {
  month: string
  label: string
  cash: number
  installment: number
}

export interface DashboardSalesBySource {
  source: string
  label: string
  amount: number
  count: number
}

export interface DashboardOverdueMeta {
  current_page: number
  per_page: number
  total: number
  last_page: number
}

export interface DashboardMonthSummary {
  month: string
  label: string
  sales: number
  invoices_count: number
  collections: number
  collection_rate?: number | null
}

export interface DashboardStats {
  period?: string
  administration_id?: number | null
  branch_id?: number | null
  sales_today: number
  invoices_today: number
  customers_count: number
  available_units: number
  pending_reviews?: number
  overdue_installments: number
  due_this_week: number
  outstanding_balance: number
  recent_invoices?: DashboardInvoiceSummary[]
  overdue_installments_list?: DashboardInstallmentSummary[]
  overdue_installments_meta?: DashboardOverdueMeta | null
  pending_review_invoices?: DashboardInvoiceSummary[]
  previous_period?: DashboardPreviousPeriod | null
  sales_by_payment_term?: DashboardSalesByPaymentTerm[]
  sales_by_source?: DashboardSalesBySource[]
  last_3_months?: DashboardMonthSummary[]
}

export interface DashboardInvoiceSummary {
  id: number
  invoice_number?: string
  invoice_date: string
  total: string | number
  transportation_fee?: string | number | null
  status: string
  review_status?: string | null
  contract_status?: string | null
  payment_term?: string
  customer?: { id: number; name: string; phone?: string }
  lines?: Array<{ id?: number }>
}

export interface DashboardInstallmentSummary {
  id: number
  due_date: string
  amount: string | number
  paid_amount: string | number
  status: string
  remaining?: number
  installment_number?: number
  installment_count?: number
  days_overdue?: number
  customer_id?: number | null
  branch_id?: number | null
  customer_name?: string
  customer_phone?: string
  invoice_number?: string
  sales_invoice_id?: number
  sales_invoice?: {
    id?: number
    invoice_number?: string
    customer?: { id?: number; name?: string; phone?: string } | null
  } | null
}

export interface GpsProduct {
  id: number
  name: string
  name_ar?: string | null
  brand?: string | null
  model_code?: string | null
  sell_price: number
  cash_price: number
  installment_price: number
  cash_annual_price?: number
  cash_permanent_price?: number
  installment_annual_price?: number
  installment_permanent_price?: number
  annual_renewal_price?: number
  external_cash_annual_price?: number
  external_cash_permanent_price?: number
  external_installment_annual_price?: number
  external_installment_permanent_price?: number
  device_debt_price?: number
  monthly_interest_amount?: number
  installation_commission?: number
  min_stock_level?: number
  cost_price?: number | null
}

export interface GpsStock {
  id: number
  warehouse_id: number
  branch_id: number
  quantity: number
  reserved: number
  sold: number
  product?: GpsProduct
  warehouse?: Warehouse
  available?: number
}

export interface ProductModel {
  id: number
  name: string
  name_ar?: string | null
  brand?: string | null
  model_code?: string | null
  kind?: 'device' | 'accessory' | string
  sell_price?: number | string
  cost_price?: number | string | null
  is_active?: boolean
  product_category_id?: number | null
  warehouse_stocks?: AccessoryWarehouseStock[]
}

export interface AccessoryWarehouseStock {
  id: number
  organization_id?: number
  warehouse_id: number
  product_model_id: number
  quantity: number
  reserved: number
  available?: number
  product_model?: ProductModel
  warehouse?: Warehouse
}

export interface AccessoryPackageItem {
  id?: number
  accessory_package_id?: number
  product_model_id: number
  quantity: number
  product_model?: ProductModel
}

export interface AccessoryPackage {
  id: number
  name_ar: string
  name?: string | null
  sell_price: number | string
  cost_price?: number | string | null
  is_active: boolean
  items?: AccessoryPackageItem[]
}

export interface AccessoryCheckoutPayload {
  customer_id: number
  distributor_id?: number
  sales_user_id?: number
  branch_id?: number
  warehouse_id: number
  invoice_date?: string
  notes?: string
  distributor_balance_amount?: number
  lines: {
    line_type: 'accessory' | 'package'
    product_model_id?: number
    accessory_package_id?: number
    description?: string
    quantity: number
    unit_price?: number
    payment_term?: 'cash' | 'installment'
    cash_schedule?: 'immediate' | 'month_1' | 'month_2' | 'month_3'
    down_payment?: number
  }[]
}

export type DeviceOrigin = 'company_stock' | 'legacy' | 'external'

export interface ProductUnit {
  inventory_reviewed?: boolean
  issuance_requires_receipt?: boolean
  id: number
  product_model_id: number
  warehouse_id?: number | null
  imei: string
  serial_number?: string | null
  physical_serial?: string | null
  sim_number?: string | null
  username?: string | null
  state: string
  origin?: DeviceOrigin | null
  inventory_bucket?: string | null
  custody_employee_id?: number | null
  custody_employee?: { id: number; name: string } | null
  custody_customer_id?: number | null
  custody_customer?: { id: number; name: string; phone?: string | null; phone_2?: string | null; phone_3?: string | null } | null
  custody_received_at?: string | null
  custody_issued_at?: string | null
  owner_customer_id?: number | null
  sales_invoice_id?: number | null
  sales_invoice_number?: string | null
  cost_price?: string | number | null
  sell_price?: string | number | null
  notes?: string | null
  maintenance_status?: 'awaiting_inspection' | 'in_maintenance' | 'repaired' | 'scrapped' | string | null
  maintenance_technician_id?: number | null
  maintenance_technician?: { id: number; name: string } | null
  maintenance_entered_on?: string | null
  maintenance_exited_on?: string | null
  maintenance_amount?: string | number | null
  maintenance_notes?: string | null
  maintenance_diagnosis?: string | null
  maintenance_invoice_id?: number | null
  maintenance_invoice?: { id: number; invoice_number?: string | null } | null
  product_model?: ProductModel
  warehouse?: Warehouse
}

export interface ProductUnitHistoryEvent {
  id: string
  type: string
  occurred_at?: string | null
  title: string
  details?: string | null
  actor_name?: string | null
  invoice_id?: number | null
  invoice_number?: string | null
}

export interface ReturnSettlementBreakdown {
  uninstall_fee?: number | null
  software_fee?: number | null
  cash_annual_portion?: number | null
  cash_annual_base_amount?: number | null
  cash_annual_basis_label?: string | null
  monthly_interest_amount?: number | null
  months?: number | null
  interest_total?: number | null
  installation_executed_at?: string | null
  calculated_device_debt?: number | null
  total_paid?: number | null
  device_debt_amount?: number | null
  device_debt_cap?: number | null
  disbursement_amount?: number | null
  debt_collection_amount?: number | null
  settlement_term?: string | null
  debt_payment_method?: string | null
  executed_at?: string | null
}

export interface ContractReturnSettlement {
  contract_case_id: number
  total_paid?: number | null
  device_debt_amount?: number | null
  disbursement_amount?: number | null
  disbursement_status?: string | null
  disbursement_transaction_id?: number | null
  disbursement_transaction_number?: string | null
  disbursement_payment_method?: string | null
  debt_collection_amount?: number | null
  collection_status?: string | null
  debt_settlement_term?: string | null
  debt_payment_method?: string | null
  installment_plan_id?: number | null
  reason?: string | null
  sub_reason?: string | null
  notes?: string | null
  executed_at?: string | null
  executed_by?: { id: number; name: string } | null
  breakdown?: ReturnSettlementBreakdown | null
}

export interface ProductUnitHistoryCase {
  id: number
  case_type: string
  status: string
  execution_stage?: string | null
  reason?: string | null
  sub_reason?: string | null
  notes?: string | null
  device_debt_amount?: string | number | null
  total_paid_snapshot?: string | number | null
  disbursement_amount?: string | number | null
  debt_collection_amount?: string | number | null
  debt_settlement_term?: string | null
  debt_payment_method?: string | null
  return_settlement_breakdown?: ReturnSettlementBreakdown | null
  created_at?: string | null
  completed_at?: string | null
  opened_by?: { id: number; name: string } | null
  completed_by?: { id: number; name: string } | null
  sales_invoice?: {
    id: number
    invoice_number?: string | null
    customer?: { id: number; name: string } | null
  } | null
  serial_number?: string | null
  device_exchange?: {
    old_serial?: string | null
    new_serial?: string | null
    exchanged_at?: string | null
  } | null
  maintenance_task?: {
    id: number
    status: string
    serial_number?: string | null
    employee_name?: string | null
  } | null
  maintenance_unit?: {
    id: number
    serial_number?: string | null
    state?: string | null
    inventory_bucket?: string | null
    maintenance_status?: string | null
    maintenance_entered_on?: string | null
    maintenance_exited_on?: string | null
    maintenance_diagnosis?: string | null
    maintenance_amount?: number | null
  } | null
}

export interface InvoiceDeviceProblemsResponse {
  contract_status?: string | null
  problem_reason?: string | null
  cases: ProductUnitHistoryCase[]
}

export interface ProductUnitHistoryResponse {
  events: ProductUnitHistoryEvent[]
  cases: ProductUnitHistoryCase[]
}

export interface CustodyVoucher {
  id: number
  status?: 'open' | 'closed' | 'voided'
  sales_invoice_id?: number | null
  sales_invoice_number?: string | null
  sales_invoice?: { id: number; invoice_number?: string | null } | null
  group_id?: string | null
  items?: CustodyVoucher[]
  type: 'receipt' | 'issuance' | string
  recipient_type?: 'employee' | 'customer' | string
  voucher_number?: string
  product_unit_id?: number
  employee_id?: number | null
  customer_id?: number | null
  branch_id?: number
  notes?: string | null
  created_by?: number
  created_at?: string | null
  maintenance_invoice_id?: number | null
  maintenance_invoice?: { id: number; invoice_number?: string | null } | null
  product_unit?: ProductUnit | null
  employee?: { id: number; name: string } | null
  customer?: { id: number; name: string; phone?: string } | null
  creator?: { id: number; name: string } | null
  branch?: Branch | null
}

export interface CustomerContractDevice {
  id: string
  product_unit_id?: number | null
  origin?: DeviceOrigin | null
  owner_customer_id?: number | null
  sales_invoice_id?: number | null
  sales_invoice_line_id?: number | null
  invoice_number?: string | null
  review_status?: 'pending' | 'approved' | 'rejected' | 'cancelled' | null
  contract_status?: string | null
  is_expired?: boolean | null
  subscription_status?: 'active' | 'expired' | 'permanent' | 'pending_review' | 'rejected' | 'cancelled' | null
  subscription_status_label?: string | null
  serial_number?: string | null
  physical_serial?: string | null
  sim_number?: string | null
  username?: string | null
  vehicle_type?: string | null
  vehicle_plate_letters?: string | null
  vehicle_plate_numbers?: string | null
  chassis_number?: string | null
  engine_number?: string | null
  renewal_type?: 'annual' | 'permanent' | null
  subscription_renewal_date?: string | null
  remaining_installment_count?: number | null
  remaining_amount?: number | null
  product_model?: {
    id: number
    name: string
    name_ar?: string | null
    model_code?: string | null
  } | null
}

export interface Customer {
  id: number
  branch_id?: number | null
  distributor_id?: number | null
  sales_user_id?: number | null
  acquisition_source?: 'customer_referral' | 'social' | null
  referred_by_customer_id?: number | null
  name: string
  phone: string
  phone_label?: string | null
  phone_2?: string | null
  phone_2_label?: string | null
  phone_3?: string | null
  phone_3_label?: string | null
  extra_phones?: { number: string; label?: string | null }[] | null
  sim_number?: string | null
  username?: string | null
  device_serial?: string | null
  national_id?: string | null
  address?: string | null
  distinctive_mark?: string | null
  city?: string | null
  status: string
  credit_score?: number | null
  notes?: string | null
  profile_photo_url?: string | null
  branch?: Branch
  distributor?: Distributor
  distributor_profile?: Distributor | null
  sales_user?: { id: number; name: string; branch_id?: number | null }
  referred_by_customer?: Pick<Customer, 'id' | 'name' | 'phone'> | null
  referred_customers?: Pick<Customer, 'id' | 'name' | 'phone' | 'status'>[]
  referral_leads?: ReferralLead[]
  guarantors?: Guarantor[]
  media?: MediaFile[]
  sales_invoices?: SalesInvoice[]
  ownership_transfers_from?: OwnershipTransfer[]
  ownership_transfers_to?: OwnershipTransfer[]
}

export interface OwnershipTransferPaidInstallment {
  sequence: number
  due_date?: string | null
  amount: number
  paid_amount: number
  paid_at?: string | null
  status: string
}

export type OwnershipTransferStatus = 'completed'

export interface OwnershipTransfer {
  id: number
  source_sales_invoice_id?: number | null
  transfer_sales_invoice_id?: number | null
  from_customer_id: number
  to_customer_id: number
  status?: OwnershipTransferStatus | null
  approved_at?: string | null
  transferred_at?: string | null
  paid_total_at_transfer?: string | number
  remaining_balance_at_transfer?: string | number
  paid_installments_snapshot?: OwnershipTransferPaidInstallment[]
  notes?: string | null
  from_customer?: Pick<Customer, 'id' | 'name' | 'phone'> &
    Partial<Pick<Customer, 'phone_2' | 'national_id'>>
  to_customer?: Pick<Customer, 'id' | 'name' | 'phone'> &
    Partial<Pick<Customer, 'phone_2' | 'national_id'>>
  source_invoice?: Pick<
    SalesInvoice,
    'id' | 'invoice_number' | 'payment_term' | 'total' | 'paid_amount' | 'balance_due' | 'lines'
  >
  transfer_invoice?: Pick<SalesInvoice, 'id' | 'invoice_number'>
}

export interface Distributor {
  installation_technician_id?: number | null
  id: number
  branch_id: number
  code: string
  name: string
  name_ar?: string | null
  phone?: string | null
  address?: string | null
  type?: DistributorType | null
  customer_id?: number | null
  status: string
  agreed_amount?: string | number | null
  commission_balance?: string | number | null
  commission_percent?: string | number | null
  commission_tier_threshold?: number | null
  commission_tier_increment?: string | number | null
  confirmed_transactions_count?: number | null
  notes?: string | null
  profile_photo_url?: string | null
  branch?: Branch
  customer?: Customer | null
  customers_count?: number
  contract_customers_count?: number
  sales_invoices_count?: number
  customers?: Customer[]
  sales_invoices?: SalesInvoice[]
}

export interface DistributorCommissionLedgerEntry {
  id: number
  distributor_id: number
  type: 'credit' | 'debit'
  amount: string | number
  balance_after: string | number
  sales_invoice_id?: number | null
  payment_transaction_id?: number | null
  notes?: string | null
  created_at?: string
  sales_invoice?: { id: number; invoice_number?: string }
  payment_transaction?: { id: number; transaction_number?: string }
  user?: { id: number; name: string }
}

export type DistributorType = 'center' | 'free'

export type ServiceCategory =
  | 'maintenance'
  | 'software'
  | 'subscription'
  | 'installation'
  | 'uninstall'
  | 'transfer'
  | 'user_transfer'
  | 'site_transfer'
  | 'ownership_transfer'
  | 'programming'
  | 'reset_password'
  | 'other'

export interface Service {
  id: number
  code?: string | null
  name: string
  name_ar?: string | null
  category: ServiceCategory
  default_price: string | number
  cash_price?: string | number
  installment_price?: string | number
  is_active: boolean
  description?: string | null
  contract_template_key?: string | null
}

export interface ContractTemplate {
  key: string
  name_ar: string
  description_ar: string
  category?: string | null
}

export interface Guarantor {
  id: number
  name: string
  phone: string
  national_id?: string | null
  address?: string | null
  relationship?: string | null
}

export interface MediaFile {
  id: number
  file_name: string
  mime_type?: string | null
  size: number
  description?: string | null
  url: string
  uploaded_by?: number | null
  created_at?: string | null
}

export interface InstallmentItem {
  id: number
  sales_invoice_id?: number
  installment_plan_id?: number
  installment_number?: number
  sequence?: number
  due_date: string
  amount: string | number
  paid_amount: string | number
  discount_amount?: string | number
  closed_by_discount?: boolean
  paid_at?: string | null
  payment_method?: string | null
  status: string
  display_tier?: 'upcoming' | 'grace' | 'overdue' | 'paid' | 'suspended'
  collection_grace_days?: number
  late_fee_accrued?: string | number
  late_fee_daily_amount?: string | number
  overdue_days?: number
  late_fee_waived_at?: string | null
  total_due?: number
  customer_id?: number
  customer_name?: string
  customer_phone?: string
  customer_phones?: string[]
  username?: string | null
  serial_number?: string | null
  invoice_number?: string
  remaining?: number
  remaining_installments?: number
  has_open_reconciliation?: boolean
  open_reconciliation_id?: number | null
  reconciliation_enabled?: boolean
  waive_late_fee_on_close?: boolean
  administration_id?: number | null
  branch_id?: number
  branch_name?: string | null
  unpaid_reason?: string | null
  suspended_at?: string | null
  is_suspended?: boolean
  ownership_transferred_at?: string | null
  is_ownership_transferred?: boolean
  device_in_custody?: boolean
  collection_status?: string | null
  collection_reminder_at?: string | null
  collection_notes?: string | null
  no_answer_count?: number
  collector_user_id?: number | null
  collector_name?: string | null
}

export interface CollectorOption {
  id: number
  name: string
  branch_id?: number | null
}

export interface CollectionAssignmentRecord {
  id: number
  sales_invoice_id: number
  from_user_id?: number | null
  from_user_name?: string | null
  to_user_id?: number | null
  to_user_name?: string | null
  assigned_by?: number
  assigned_by_name?: string | null
  assigned_at?: string | null
  notes?: string | null
}

export interface CollectionFollowUpLog {
  id: number
  sales_invoice_id: number
  installment_item_id?: number | null
  installment_sequence?: number | null
  invoice_number?: string | null
  user_id?: number | null
  user_name?: string | null
  collection_status?: string | null
  collection_status_label?: string | null
  collection_reminder_at?: string | null
  collection_notes?: string | null
  created_at?: string | null
}

export interface CollectionWorkloadRow {
  collector_user_id: number
  collector_name?: string | null
  contract_count: number
}

export interface CollectionPaymentAccount {
  id: number
  phone: string | null
  payment_method: 'wallet' | 'instapay' | 'bank_transfer'
  account_number: string | null
  beneficiary_name: string
  bank_name?: string | null
  is_active: boolean
  amount_limit?: number | null
  collected_amount?: number | string | null
}

export interface InstallmentReconciliation {
  id: number
  installment_item_id: number
  responsible_user_id: number
  late_fee_waived: string | number
  notes?: string | null
  status: 'open' | 'closed'
  closed_at?: string | null
  closed_by?: number | null
}

export interface InstallmentPlan {
  id: number
  sales_invoice_line_id?: number | null
  down_payment: string | number
  installment_count: number
  installment_amount?: string | number | null
  interval_days?: number
  interval_type?: 'monthly' | 'weekly'
  first_due_date?: string
  status?: string
  custom_schedule?: { amount: number | string; due_date: string }[] | null
  /** Present on ownership-transfer invoice plans after confirmation. */
  transfer_origin?: 'transferred_balance' | 'ownership_transfer_fee' | null
  items?: InstallmentItem[]
}

export type InvoiceStatus = 'pending_review' | 'confirmed' | 'rejected'

export type ContractKind =
  | 'new_contract'
  | 'subscription_renewal'
  | 'external_device'
  | 'ownership_transfer'
  | 'mixed'

export interface SalesInvoice {
  installation_executed?: boolean
  is_ready_for_review?: boolean
  action_branch_id?: number | null
  action_branch?: Branch | null
  user?: { id: number; name: string } | null
  id: number
  invoice_number?: string
  invoice_date: string
  branch_id?: number
  warehouse_id?: number
  total: string | number
  subtotal?: string | number
  tax_amount?: string | number
  discount_amount?: string | number
  paid_amount?: string | number
  balance_due: string | number
  payment_term: string
  payment_status: string
  collection_payment_method?: string | null
  collection_payment_methods?: string[] | null
  voided_paid_total?: number | null
  refunded_paid_total?: number | null
  status?: InvoiceStatus | string
  review_status?: 'pending' | 'approved' | 'rejected' | 'cancelled'
  sale_category?: 'accessories' | 'maintenance' | string
  contract_kind?: ContractKind | string
  source_sales_invoice_id?: number | null
  ownership_transferred_at?: string | null
  source_invoice?: SalesInvoice | null
  ownership_transfer_record?: OwnershipTransfer | null
  ownership_transfer?: OwnershipTransfer | null
  customer_id: number
  distributor_id?: number | null
  sales_user_id?: number | null
  collector_user_id?: number | null
  user_id?: number | null
  collection_status?: string | null
  collection_reminder_at?: string | null
  collection_notes?: string | null
  customer?: Customer
  distributor?: Distributor
  sales_user?: { id: number; name: string; branch_id?: number | null }
  branch?: Branch
  installment_plan?: InstallmentPlan | null
  installment_plans?: InstallmentPlan[]
  installment_items?: InstallmentItem[]
  lines?: SalesInvoiceLine[]
  notes?: string | null
  technician_name?: string | null
  technician_id?: number | null
  technician?: { id: number; name: string; job_title?: string | null } | null
  vehicle_info?: string | null
  vehicle_type?: 'car' | 'tuk_tuk' | 'motorcycle' | 'other' | null
  vehicle_plate_letters?: string | null
  vehicle_plate_numbers?: string | null
  chassis_number?: string | null
  engine_number?: string | null
  subscription_renewal_date?: string | null
  renewal_type?: 'annual' | 'permanent' | null
  installation_fee?: string | number | null
  transportation_fee?: string | number | null
  is_order_request?: boolean
  created_by?: number
  reviewed_by?: number
  reviewed_at?: string
  confirmed_at?: string
  rejection_reason?: string
  customer_data_reviewed?: boolean
  customer_app_password_updated?: boolean
  contract_status?: 'active' | 'in_problem' | 'returned' | 'exchanged' | 'cancelled' | string
  problem_reason?: string | null
  collection_review_status?: 'pending' | 'reviewed' | string | null
  collection_reviewed_at?: string | null
  collection_reviewed_by?: number | null
  collection_review_notes?: string | null
  collection_password_checked_action_id?: number | null
  password_change_check?: {
    required: boolean
    checked: boolean
    action_id: number | null
    cancelled_at: string | null
    cancelled_by: string | null
  }
  collection_reviewer?: { id?: number; name?: string } | null
  payment_transactions?: PaymentTransaction[]
  installment_discount_total?: string | number
  installment_discounts?: InstallmentDiscount[]
  reward_applications?: CustomerRewardApplicationItem[]
  return_settlement?: ContractReturnSettlement | null
}

export interface InstallmentDiscount {
  id: number
  sales_invoice_id: number
  installment_item_id: number
  discount_type: 'fixed' | 'percent' | string
  discount_percent?: string | number | null
  amount: string | number
  remaining_before: string | number
  remaining_after: string | number
  reason: string
  created_by?: number | null
  created_at?: string | null
  reversed_at?: string | null
  reversed_by?: number | null
  reversal_reason?: string | null
  created_by_user?: { id: number; name: string } | null
  reversed_by_user?: { id: number; name: string } | null
  installment_item?: { id: number; sequence?: number; due_date?: string; amount?: string | number; paid_amount?: string | number; discount_amount?: string | number; status?: string } | null
  sales_invoice?: { id: number; invoice_number: string; customer_id?: number } | null
}

export interface ConvertToInstallmentPreview {
  remaining: number
  cash_price: number
  installment_price: number
  price_diff: number
  financed_amount: number
  paid_amount: number
  current_total: number
  new_total: number
  grace_days: number
  grace_days_elapsed: number
  grace_days_remaining: number
  within_grace: boolean
  invoice_date: string
  max_installment_months: number
  suggested_first_due_date: {
    monthly: string
    weekly: string
  }
}

export interface PaymentTransaction {
  collection_payment_account_id?: number | null
  id: number
  transaction_number?: string
  installment_item_id?: number | null
  refund_of_id?: number | null
  reference?: string | null
  active_installment_allocations?: {
    id: number
    installment_item_id: number
    principal: string | number
    late_fee: string | number
    installment_item?: { sequence?: number; due_date?: string }
  }[]
  amount?: string | number
  paid_at?: string | null
  status?: string
  payment_method?: string
  payment_source?: string
  source_label?: string | null
  collection_channel?: string
  sender_transfer_number?: string | null
  beneficiary_name?: string | null
  bank_name?: string | null
  account_number?: string | null
  customer?: { id?: number; name?: string; phone?: string | null }
  sales_invoice?: {
    id?: number
    invoice_number?: string
    contract_kind?: string | null
    payment_term?: string | null
    review_status?: string | null
    contract_status?: string | null
    total?: string | number
    paid_amount?: string | number
    installment_discount_total?: string | number
    balance_due?: string | number
    branch?: { id?: number; name?: string; name_ar?: string | null }
  }
  device_serial?: string | null
  refund_reason?: string | null
  refunded_at?: string | null
  refund_of?: {
    id?: number
    transaction_number?: string
    amount?: string | number
    payment_method?: string
    paid_at?: string | null
  } | null
  refunded_by_user?: { id?: number; name?: string } | null
  installment_item?: {
    id?: number
    sequence?: number
    installment_number?: number
    amount?: string | number
    paid_amount?: string | number
    discount_amount?: string | number
    status?: string
  }
  user?: { id?: number; name?: string }
  notes?: string | null
  refunded_amount?: string | number | null
  batch_payment_ids?: number[]
  batch_transaction_numbers?: string[]
  batch_total?: number
  batch_allocations?: {
    id: number
    payment_transaction_id?: number
    installment_item_id: number
    sequence?: number | null
    principal: number
    late_fee: number
    amount: number
  }[]
  batch_lines?: PaymentReceiptBatchLine[]
  payment_method_summary?: string | null
  has_mixed_payment_methods?: boolean
  contract_balance_after?: number | null
  installment_remaining_after?: number | null
  installments_remaining_total?: number | null
  installment_count?: number | null
  remaining_installments_count?: number | null
  collection_payment_account?: {
    id?: number
    phone?: string | null
    account_number?: string | null
    beneficiary_name?: string | null
    bank_name?: string | null
  } | null
}

export interface PaymentReceiptBatchLine {
  id: number
  transaction_number: string
  label: string
  amount: number
  payment_method?: string | null
  payment_method_label: string
  reference?: string | null
  account_number?: string | null
  beneficiary_name?: string | null
  bank_name?: string | null
}

export type PaymentTransactionReceipt = PaymentTransaction

export interface SalesInvoiceLine {
  id: number
  line_type?: 'device' | 'service' | 'accessory' | 'package'
  product_id?: number
  product_unit_id?: number
  product_model_id?: number | null
  service_id?: number | null
  line_contract_kind?: 'subscription_renewal' | 'external_device' | null
  accessory_package_id?: number | null
  description?: string | null
  quantity?: number
  unit_price: string | number
  discount?: string | number
  line_total?: string | number
  promotion_discount_amount?: string | number
  payment_term?: 'cash' | 'installment' | null
  cash_schedule?: 'immediate' | 'month_1' | 'month_2' | 'month_3' | 'custom' | null
  cash_due_date?: string | null
  technician_id?: number | null
  username?: string | null
  technician?: { id: number; name: string; job_title?: string | null } | null
  installment_plan?: InstallmentPlan | null
  product_name_ar?: string | null
  product_unit?: ProductUnit
  product_model?: ProductModel
  accessory_package?: AccessoryPackage | null
  service?: Service | null
  serial_number?: string | null
  physical_serial?: string | null
  sim_number?: string | null
  previous_sim_number?: string | null
  vehicle_type?: 'car' | 'tuk_tuk' | 'motorcycle' | 'other' | null
  vehicle_plate_letters?: string | null
  vehicle_plate_numbers?: string | null
  chassis_number?: string | null
  engine_number?: string | null
  vehicle_info?: string | null
  renewal_type?: 'annual' | 'permanent' | null
  subscription_renewal_date?: string | null
}

export interface DailyReportTransaction {
  payment_transaction_id?: number
  customer_name?: string
  promoter_name?: string
  distributor_id?: number | null
  transaction_type?: string
  amount?: number | string
}

export interface DailyReportTransfer {
  payment_transaction_id?: number
  customer_name?: string
  amount?: number | string
  reference?: string
}

export interface DailyReportAttendance {
  employee_id?: number
  employee_name?: string
  check_in?: string
  check_out?: string
}

export interface DailyReportExpenseLine {
  expense_request_id?: number
  description?: string
  amount?: number | string
}

export interface DailyReportMovement {
  source_type?: string
  source_id?: number
  description?: string
}

export interface DailyBranchReport {
  id: number
  locked_at?: string | null
  locked_by?: number | null
  branch_id: number
  report_date: string
  total_amount: number | string
  expenses_total: number | string
  net_amount: number | string
  installations_count?: number
  devices_actual?: number
  devices_reserved?: number
  devices_customer?: number
  devices_software?: number
  accessories_tape?: number
  accessories_cable_ties?: number
  accessories_bulb?: number
  percentage?: string | null
  devices_entering_count?: number | null
  notes?: string | null
  vodafone_transfers_count?: number
  vodafone_transfers_total?: number | string
  vodafone_other_notes?: string | null
  renewal_notes?: string | null
  reviewer_name?: string | null
  branch_manager_name?: string | null
  attendance?: DailyReportAttendance[]
  transactions?: DailyReportTransaction[]
  transfers?: DailyReportTransfer[]
  expense_lines?: DailyReportExpenseLine[]
  movements?: DailyReportMovement[]
  branch?: Branch
}

export interface DailyBranchReportInference {
  branch_id: number
  report_date: string
  inferred: Omit<
    DailyBranchReport,
    'id' | 'branch_id' | 'report_date' | 'branch' | 'percentage' | 'notes' | 'vodafone_other_notes' |
      'renewal_notes' | 'reviewer_name' | 'branch_manager_name' | 'accessories_tape' |
      'accessories_cable_ties' | 'accessories_bulb'
  >
  sources: Record<string, number>
  warnings: string[]
  existing_report_id?: number | null
  existing_updated_at?: string | null
}

export interface HrmSalesTargetAllocation {
  id: number
  units_count?: number
  allocated_at?: string
  sales_invoice?: {
    id: number
    invoice_number?: string
    invoice_date?: string
    total?: string | number
    customer?: { id: number; name?: string } | null
  } | null
}

export interface HrmSalesTargetProgress {
  active_target: HrmUserSalesTarget | null
  allocations: HrmSalesTargetAllocation[]
}

export interface HrmUserSalesTarget {
  id: number
  employee_id: number
  target_start: string
  target_end: string
  target_count?: number
  achieved_count?: number
  commission_type?: 'percent' | 'fixed' | null
  commission_amount?: string | number | null
  commission_percent?: string | number | null
  commission_earned?: string | number | null
  commission_prorated?: string | number | null
  achievement_percent?: number
  is_achieved?: boolean
}

export interface PriceCatalogItem {
  id: number
  item_type: string
  reference_id?: number | null
  name_ar: string
  base_price: number | string
  cost_price?: number | string | null
  is_active: boolean
}

export interface Promotion {
  id: number
  name_ar: string
  promotion_type: string
  discount_value: number | string
  required_installations?: number | null
  reward_service_ids?: number[] | null
  includes_subscription_renewal?: boolean
  gift_name?: string | null
  applies_to: string
  start_date: string
  end_date: string
  min_quantity?: number
  max_uses?: number | null
  uses_count?: number
  is_active: boolean
  summary?: string
}

export interface PromotionStats {
  earned_count?: number
  earned_value?: number
  redeemed_count?: number
  expired_count?: number
  cancelled_count?: number
  available_count?: number
  redemptions_count?: number
  credits_consumed?: number
  completed_installations?: number
  customers_count?: number
  employees_count?: number
  by_employee?: Array<{ user_id: number | null; user_name: string; customers: number }>
}

export interface CustomerRewardCoupon {
  id: number
  customer_id: number
  promotion_id?: number | null
  service_ids?: number[] | null
  includes_subscription_renewal: boolean
  status: 'available' | 'redeemed' | 'expired' | string
  issued_at: string
  expires_at: string
  promotion?: { id: number; name_ar: string } | null
}

export interface CustomerRewardGift {
  id: number
  gift_name: string
  status: 'available' | 'delivered' | 'expired' | string
  issued_at: string
  expires_at: string
  promotion?: { id: number; name_ar: string } | null
}

export interface CustomerRewardApplicationItem {
  id: number | null
  source?: 'confirmed_application' | 'historical_redemption_detail' | string
  redemption_id?: number | null
  credit_id?: number | null
  referral_lead_id?: number | null
  sales_invoice_id?: number | null
  invoice_number?: string | null
  installment_item_id?: number | null
  installment_number?: number | null
  installment_discount_id?: number | null
  amount: number | string
  remaining_before?: number | string | null
  remaining_after?: number | string | null
  is_auto?: boolean
  actor_name?: string | null
  note?: string | null
  applied_at?: string | null
  created_at?: string | null
  reversed_at?: string | null
  reversed_by_name?: string | null
  reversal_reason?: string | null
  status?: 'confirmed' | 'confirmed_historical' | 'reversed' | string
  installment_item?: { id?: number; sequence?: number; due_date?: string } | null
  credit?: { id?: number; referral_lead_id?: number; locked_cash_value?: number | string; referral_lead?: { id?: number; name?: string; phone?: string } | null } | null
  redemption?: { id?: number; is_auto_installment?: boolean; redeemed_by?: { id?: number; name?: string } | null } | null
  applied_by_user?: { id?: number; name?: string } | null
  reversed_by_user?: { id?: number; name?: string } | null
}

export interface InstallationCreditItem {
  id: number
  referral_lead_id: number
  source_name?: string | null
  referral_phone?: string | null
  referral_status?: string | null
  installed_at?: string | null
  converted_customer_id?: number | null
  converted_customer_name?: string | null
  promotion_id?: number | null
  promotion_name?: string | null
  locked_cash_value: number
  status: 'available' | 'redeemed' | 'expired' | 'cancelled'
  earned_at?: string | null
  expires_at?: string | null
  days_remaining: number
  redemption_id?: number | null
  redemption_type?: 'cash' | 'service' | 'gift' | null
  is_auto?: boolean
  actor_name?: string | null
  applications?: CustomerRewardApplicationItem[]
  cancelled_at?: string | null
  reconciled_at?: string | null
  reconciliation_note?: string | null
}

export interface InstallationCreditRedemptionItem {
  id: number
  redemption_type: 'cash' | 'service' | 'gift'
  credits_count: number
  total_cash_value: number | string
  installment_applied_amount: number | string
  credit_balance_amount: number | string
  is_auto_installment: boolean
  redeemed_at: string
  promotion_snapshot?: {
    id?: number
    name_ar?: string
    promotion_type?: string
    discount_value?: number
    required_installations?: number
    gift_name?: string | null
    includes_subscription_renewal?: boolean
  } | null
  distribution_details?: Record<string, unknown> | null
  redeemed_by?: { id: number; name: string } | null
  applications?: CustomerRewardApplicationItem[]
  reversed_at?: string | null
  reversal_reason?: string | null
  status?: 'active' | 'reversed' | string
  can_reverse?: boolean
}

export interface InstallationCreditEligiblePreview {
  installment_item_id: number
  sales_invoice_id: number
  invoice_number?: string | null
  installment_number?: number | null
  due_date?: string | null
  remaining_before: number
}

export interface InstallationCreditWallet {
  available_count: number
  redeemed_count?: number
  expired_count?: number
  cancelled_count?: number
  expiring_soon_count?: number
  expiring_soon_value?: number
  cashable_count: number
  total_cash_value: number
  total_earned_value?: number
  total_applied_to_installments?: number
  total_surplus_balance?: number
  eligible_installments_total?: number
  eligible_installments_preview?: InstallationCreditEligiblePreview[]
  redeem_disabled_reason?: string | null
  has_active_installments: boolean
  can_redeem_cash: boolean
  can_redeem_offers: boolean
  credits: InstallationCreditItem[]
  options: {
    services: Array<{
      id: number
      name_ar: string
      required_installations: number
      includes_subscription_renewal: boolean
      eligible: boolean
    }>
    gifts: Array<{
      id: number
      name_ar: string
      required_installations: number
      gift_name?: string | null
      eligible: boolean
    }>
  }
  redemptions: InstallationCreditRedemptionItem[]
  applications?: CustomerRewardApplicationItem[]
}

export interface CustomerReferralRewards {
  available_balance: number
  credits: Array<{ id: number; amount: string | number; remaining_amount: string | number; issued_at: string; expires_at: string; note?: string | null }>
  coupons: CustomerRewardCoupon[]
  gifts: CustomerRewardGift[]
  installation_wallet?: InstallationCreditWallet
  referral_promotion?: { id: number; name_ar: string; summary: string } | null
}

export interface ChatMessage {
  id: number
  conversation_id: number
  sender_id: number
  body: string
  created_at?: string
  sender?: { id: number; name: string; email?: string }
  client_id?: string | null
  attachment_name?: string | null
  attachment_mime?: string | null
  attachment_size?: number | null
  reply_to?: Pick<ChatMessage, 'id' | 'body' | 'sender' | 'attachment_name'> | null
}

export interface ChatContact {
  id: number
  name: string
  email?: string
  photo_url?: string | null
  job_title?: string | null
  department?: string | null
  branch?: string | null
  phone?: string | null
  employee_id?: number | null
}

export interface ChatConversationSummary {
  id: number
  type: string
  other_user?: ChatContact | null
  last_message?: ChatMessage | null
  unread_count: number
  updated_at?: string
  favorite?: boolean
  pinned?: boolean
  muted?: boolean
  last_read_message_id?: number | null
  last_read_at?: string | null
  other_last_read_message_id?: number | null
  other_last_read_at?: string | null
}

export interface Employee {
  id: number
  employee_code: string
  zk_pin?: string | null
  name: string
  phone?: string | null
  national_id?: string | null
  job_title?: string | null
  hrm_job_id?: number | null
  salary?: string | number | null
  hire_date?: string | null
  termination_date?: string | null
  payout_method?: string | null
  payout_detail?: string | null
  payout_transfer_number?: string | null
  payout_whatsapp_number?: string | null
  status: string
  profile_photo_url?: string | null
  branch_id?: number | null
  section_id?: number | null
  user_id?: number | null
  branch?: Branch
  section?: { id: number; name: string; name_ar?: string }
  job?: HrmJob
  user?: { id: number; name: string; email?: string; profile_photo_url?: string | null }
}

export interface Lead {
  id: number
  name: string
  phone: string
  source?: string | null
  status: string
  expected_value?: string | number | null
  device_count?: number | null
  notes?: string | null
  converted_on?: string | null
  converted_customer_id?: number | null
  branch?: Branch
  assignee?: { id: number; name: string }
}

export interface SalesRep {
  id: number
  name: string
  branch_id?: number | null
}

export interface CheckoutPayload {
  action_branch_id?: number
  ownership_correction_reason?: string
  payment_method?: string
  collection_payment_account_id?: number
  sender_transfer_number?: string
  confirm_extension?: boolean
  customer_id: number
  distributor_id?: number
  sales_user_id?: number
  promotion_id?: number
  customer_reward_coupon_id?: number
  warehouse_id?: number
  branch_id?: number
  contract_kind?: ContractKind
  source_sales_invoice_id?: number
  payment_term?: 'cash' | 'credit' | 'installment' | 'mixed'
  discount_amount?: number
  installation_fee?: number
  transportation_fee?: number
  invoice_date?: string
  notes?: string
  collection_scope?: 'service' | 'contract'
  distributor_balance_amount?: number
  lines: {
    line_type?: 'device' | 'service' | 'accessory' | 'package'
    product_model_id?: number
    accessory_package_id?: number
    line_contract_kind?: 'subscription_renewal' | 'external_device'
    product_unit_id?: number
    product_id?: number
    service_id?: number
    description?: string
    service_category?: string
    quantity?: number
    unit_price?: number
    discount?: number
    serial_number?: string
    physical_serial?: string
    sim_number?: string
    previous_sim_number?: string
    username?: string
    payment_term?: 'cash' | 'installment'
    cash_schedule?: 'immediate' | 'month_1' | 'month_2' | 'month_3' | 'custom'
    cash_schedule_items?: { amount: number; due_date: string }[]
    down_payment?: number
    technician_id?: number
    vehicle_type?: 'car' | 'tuk_tuk' | 'motorcycle' | 'other'
    vehicle_plate_letters?: string
    vehicle_plate_numbers?: string
    chassis_number?: string
    engine_number?: string
    renewal_type?: 'annual' | 'permanent'
    subscription_renewal_date?: string
    installment_plan?: {
      down_payment?: number
      installment_count: number
      installment_amount?: number
      interval_type?: 'monthly' | 'weekly'
      interval_days?: number
      first_due_date: string
    }
  }[]
  installment_plan?: {
    down_payment?: number
    installment_count: number
    installment_amount?: number
    interval_type?: 'monthly' | 'weekly'
    interval_days?: number
    first_due_date: string
  }
}

export interface ServiceCheckoutPayload {
  customer_id: number
  distributor_id?: number
  sales_user_id?: number
  branch_id?: number
  sale_category: 'accessories' | 'maintenance'
  invoice_date?: string
  notes?: string
  distributor_balance_amount?: number
  collection_scope?: 'service' | 'contract'
  payment_term?: 'cash' | 'installment'
  technician_id?: number
  down_payment?: number
  installment_plan?: {
    down_payment: number
    installment_amount: number
    installment_count: number
    interval_type?: 'monthly' | 'weekly'
    interval_days?: number
    first_due_date: string
  }
  items: {
    service_id?: number
    description: string
    quantity?: number
    unit_price: number
    payment_term?: 'cash' | 'installment'
    cash_schedule?: 'immediate' | 'month_1' | 'month_2' | 'month_3' | 'custom'
    cash_schedule_items?: { amount: number; due_date: string }[]
    down_payment?: number
    installment_plan?: {
      down_payment: number
      installment_amount: number
      installment_count: number
      interval_type?: 'monthly' | 'weekly'
      interval_days?: number
      first_due_date: string
    }
  }[]
}

export interface CollectInstallmentPayload {
  installment_item_id: number
  amount: number
}

export interface DailyMissionCard {
  customer_id: number
  customer_name: string
  customer_phone: string
  subtitle?: string | null
  href?: string
  meta?: Record<string, unknown>
}

export type DailyMissionRole = 'sales' | 'collector' | 'reviewer'

export interface DailyMissionResponse {
  date: string
  role: DailyMissionRole
  summary: Record<string, number>
  calls: DailyMissionCard[]
  viewings: DailyMissionCard[]
  ready_to_contract: DailyMissionCard[]
  overdue: DailyMissionCard[]
  vip: DailyMissionCard[]
  collection_overdue: DailyMissionCard[]
  collection_due_today: DailyMissionCard[]
  collected_today: DailyMissionCard[]
  review_pending: DailyMissionCard[]
  reviewed_today: DailyMissionCard[]
  counts: {
    calls: number
    viewings: number
    ready_to_contract: number
    overdue: number
    vip: number
    collection_overdue: number
    collection_due_today: number
    collected_today: number
    review_pending: number
    reviewed_today: number
  }
}

// CRM module
export interface CrmDashboardStats {
  leads_by_status: Record<string, number>
  today_follow_ups: number
  converted_this_month: number
  conversion_rate: number
  organization_id?: number
}

export interface CeoDashboardLeadsBreakdown {
  total: number
  contracted: number
  not_interested: number
  not_contacted: number
  in_progress: number
}

export interface CeoDashboardFollowUp {
  id: number
  source: 'schedule' | 'referral' | string
  title: string
  status: string
  start_datetime?: string | null
  schedule_type?: string | null
  lead?: { id: number; name: string; phone?: string } | null
  customer?: { id: number; name: string; phone?: string } | null
  referral?: { id: number; name?: string | null; phone?: string } | null
}

export interface CeoDashboardInstallationItem {
  id: number
  customer_name?: string | null
  customer_phone?: string | null
  scheduled_at?: string | null
  executed_at?: string | null
  status: string
  sales_invoice_id?: number | null
}

export interface CeoDashboardTopEmployee {
  user_id: number
  name: string
  sales_total: number
  invoices_count: number
  branch_name?: string | null
}

export interface CeoDashboardChartPoint {
  label: string
  amount: number
}

export interface CeoDashboardConversion {
  contracted_percent: number
  not_interested_percent: number
  decided_total: number
}

export interface CeoDashboardFunnelStage {
  key: string
  label: string
  count: number
  percent: number
}

export interface CeoDashboard {
  period: string
  from?: string
  to?: string
  total_sales: number
  renewal_sales?: number
  transfer_sales?: number
  fee_sales?: number
  sales_change_percent?: number | null
  target_achievement: {
    target_count: number
    achieved_count: number
    percent: number
  }
  leads_breakdown: CeoDashboardLeadsBreakdown
  conversion?: CeoDashboardConversion
  funnel?: CeoDashboardFunnelStage[]
  overdue_follow_ups: CeoDashboardFollowUp[]
  installations_today: {
    count: number
    by_status?: Record<string, number>
    items: CeoDashboardInstallationItem[]
  }
  top_employees: CeoDashboardTopEmployee[]
  sales_chart: CeoDashboardChartPoint[]
}

export interface CrmSchedule {
  id: number
  organization_id?: number
  lead_id?: number | null
  customer_id?: number | null
  title: string
  status: string
  start_datetime?: string | null
  end_datetime?: string | null
  description?: string | null
  schedule_type?: 'call' | 'sms' | 'meeting' | 'email' | string
  followup_category_id?: number | null
  allow_notification?: boolean
  notify_via?: { sms?: number; mail?: number }
  notify_before?: number | null
  notify_type?: string | null
  created_by?: number
  is_recursive?: boolean
  recursion_days?: number | null
  lead?: Lead
  customer?: Customer
  users?: { id: number; name: string }[]
  logs?: CrmScheduleLog[]
}

export interface CrmScheduleLog {
  id: number
  crm_schedule_id: number
  log_type: string
  start_datetime: string
  end_datetime?: string | null
  subject?: string | null
  description?: string | null
  created_by?: number
}

export interface CrmCampaign {
  id: number
  organization_id?: number
  name: string
  campaign_type: 'sms' | 'email' | string
  subject?: string | null
  email_body?: string | null
  sms_body?: string | null
  sent_on?: string | null
  contact_ids?: number[]
  created_by?: number
  created_at?: string
}

export interface CrmProposal {
  id: number
  organization_id?: number
  customer_id?: number | null
  lead_id?: number | null
  subject: string
  body: string
  cc?: string | null
  bcc?: string | null
  sent_by?: number
  created_at?: string
  customer?: Customer
  lead?: Lead
}

export interface CrmProposalTemplate {
  id: number
  organization_id?: number
  subject: string
  body: string
  cc?: string | null
  bcc?: string | null
  created_by?: number
  created_at?: string
}

export interface CrmSettings {
  enable_order_request?: boolean
  order_request_prefix?: string
}

export interface CrmActivity {
  id: number
  lead_id?: number | null
  type: string
  subject?: string | null
  description?: string | null
  lead?: Lead
  user?: { id: number; name: string }
}

export type CallStatementOutcome =
  | 'interested'
  | 'not_interested'
  | 'unavailable'
  | 'callback_requested'
  | 'problem_resolved'
  | 'problem_ongoing'

export type CallStatementNextAction =
  | 'callback'
  | 'schedule_visit'
  | 'prepare_quote'
  | 'follow_install'
  | 'collection'
  | 'other'

export type CallStatementPriority = 'medium' | 'high'

export interface CallStatementForm {
  outcome?: CallStatementOutcome | null
  next_action?: CallStatementNextAction | null
  follow_up_date?: string | null
  notes?: string | null
  priority?: CallStatementPriority | null
}

export interface CrmCallLog {
  id: number
  mobile_number?: string | null
  mobile_name?: string | null
  call_type?: string | null
  duration?: number | null
  statement?: string | null
  statement_form?: CallStatementForm | null
  crm_task_id?: number | null
  crm_task?: { id: number; title?: string | null; status?: string | null } | null
  start_time?: string | null
  customer_id?: number | null
  contract_case_id?: number | null
  referral_lead_id?: number | null
  service_evaluation_request_id?: number | null
  audio_url?: string | null
  service_evaluation_request?: { id: number; status?: string; executed_at?: string | null }
  lead?: Lead
  user?: { id: number; name: string }
}

export interface CrmMarketplace {
  id: number
  marketplace: string
  site_key?: string | null
  site_id?: string | null
}

export interface CrmReportRow {
  name?: string
  contact_name?: string
  total: number
}

export interface CrmLeadConversionReport {
  from: string
  to: string
  total_converted: number
  conversions: Lead[]
}

export type ReferralLeadStatus =
  | 'no_answer'
  | 'not_interested'
  | 'installation_scheduled'
  | 'installed'

export interface ReferralLeadTimelineEvent {
  type: 'status' | 'call' | 'task'
  at: string
  title: string
  body?: string | null
  actor?: string | null
  meta?: Record<string, unknown>
}

export interface ReferralLead {
  id: number
  organization_id?: number
  branch_id?: number | null
  phone: string
  name?: string | null
  status: ReferralLeadStatus
  referred_by_customer_id?: number | null
  referred_by_referral_lead_id?: number | null
  promotion_id?: number | null
  follow_up_at?: string | null
  installation_scheduled_at?: string | null
  installed_at?: string | null
  created_by?: number | null
  assigned_to?: number | null
  converted_customer_id?: number | null
  notes?: string | null
  created_at?: string
  referred_by_customer?: Customer
  referred_by_referral_lead?: ReferralLead
  child_referrals?: ReferralLead[]
  converted_customer?: Customer
  creator?: { id: number; name: string }
  assignee?: { id: number; name: string }
  status_logs?: ReferralLeadStatusLog[]
  timeline?: ReferralLeadTimelineEvent[]
}

export type ReferralReferrerOption =
  | {
      kind: 'customer'
      id: number
      label: string
      customer: Customer
    }
  | {
      kind: 'referral_lead'
      id: number
      label: string
      referral_lead: ReferralLead
    }

export interface ReferralNetworkMetrics {
  referred_count: number
  conversion_rate: number
  total_sales: number
}

export interface ReferralNetworkNode {
  kind: 'customer' | 'referral_lead'
  id: number
  name: string
  phone: string
  converted: boolean
  status?: string
  metrics: ReferralNetworkMetrics
  children: ReferralNetworkNode[]
}

export interface ReferralLeadStatusLog {
  id: number
  referral_lead_id: number
  status: ReferralLeadStatus
  notes?: string | null
  user_id?: number | null
  created_at?: string
  user?: { id: number; name: string }
}

export type CrmTaskStatus = 'todo' | 'in_progress' | 'done'

export type CrmTaskPriority = 'low' | 'medium' | 'high'

export type CrmTaskBucket = 'today' | 'upcoming' | 'overdue' | 'completed' | 'all'

export interface CrmTask {
  id: number
  organization_id?: number
  title: string
  description?: string | null
  employee_id?: number | null
  priority: CrmTaskPriority
  deadline?: string | null
  status: CrmTaskStatus
  tags?: string[] | null
  started_at?: string | null
  finished_at?: string | null
  total_time_minutes?: number | null
  created_by?: number | null
  created_at?: string
  updated_at?: string
  employee?: Employee
  creator?: { id: number; name: string }
}

export interface ReferralLeadReportSummary {
  total: number
  no_answer: number
  not_interested: number
  installation_scheduled: number
  installed: number
  conversion_rate: number
}

export interface ReferralLeadReportByUser {
  user_id: number
  user_name: string
  total: number
  no_answer: number
  not_interested: number
  installation_scheduled: number
  installed: number
}

export interface ReferralLeadReport {
  from: string
  to: string
  summary: ReferralLeadReportSummary
  by_user: ReferralLeadReportByUser[]
}

export interface ReferralEmployeeReport {
  from: string
  to: string
  user: { id: number; name: string }
  summary: ReferralLeadReportSummary
  referrals: Array<{
    id: number
    name?: string | null
    phone: string
    status: ReferralLeadStatus
    follow_up_at?: string | null
    installation_scheduled_at?: string | null
    installed_at?: string | null
    converted_customer_id?: number | null
    created_at?: string
  }>
  calls: Array<{
    id: number
    mobile_number?: string | null
    mobile_name?: string | null
    statement?: string | null
    start_time?: string | null
    duration?: number | null
    crm_task_id?: number | null
    customer_id?: number | null
    referral_lead_id?: number | null
    created_at?: string
  }>
  tasks: Array<{
    id: number
    title: string
    description?: string | null
    status: CrmTaskStatus
    priority: CrmTaskPriority
    deadline?: string | null
    employee_id?: number | null
    created_at?: string
  }>
}

export type OwnerLeaderboardSort =
  | 'converted'
  | 'leads'
  | 'total_activities'
  | 'calls'
  | 'meetings'
  | 'done_activities'
  | 'completion_rate'

export interface OwnerLeaderboardRow {
  rank: number
  owner_id: number
  owner_name: string
  converted: number
  leads: number
  total_activities: number
  calls: number
  meetings: number
  done_activities: number
  completion_rate: number
}

export interface OwnerLeaderboardResponse {
  from: string
  to: string
  sort: OwnerLeaderboardSort
  sort_dir: 'asc' | 'desc'
  rows: OwnerLeaderboardRow[]
}

export interface OwnerSummaryTotals {
  active_owners: number
  total_leads: number
  active_leads: number
  converted: number
  activities: number
}

export interface OwnerSummaryRow {
  owner_id: number
  owner_name: string
  leads: number
  active_leads: number
  converted: number
  total_activities: number
  open_activities: number
  done_activities: number
  canceled_activities: number
  calls: number
  meetings: number
  tasks: number
  notes: number
}

export interface OwnerSummaryResponse {
  from: string
  to: string
  summary: OwnerSummaryTotals
  rows: OwnerSummaryRow[]
}

export interface OwnerDetailLeadRow {
  id: number
  date?: string | null
  name?: string | null
  phone?: string | null
  company?: string | null
  source?: string | null
  status: ReferralLeadStatus | string
  converted: boolean
  follow_up_at?: string | null
  installation_scheduled_at?: string | null
  created_at?: string | null
}

export interface OwnerDetailActivityRow {
  id: number
  date?: string | null
  time?: string | null
  subject: string
  lead_name: string
  lead_id?: number | null
  priority?: string | null
  type: 'call' | 'task' | 'meeting' | string
  status: string
}

export interface OwnerDetailCallRow {
  id: number
  mobile_number?: string | null
  mobile_name?: string | null
  statement?: string | null
  start_time?: string | null
  duration?: number | null
  crm_task_id?: number | null
  customer_id?: number | null
  referral_lead_id?: number | null
  created_at?: string | null
  date?: string | null
}

export interface OwnerDetailResponse {
  from: string
  to: string
  user: { id: number; name: string }
  summary: {
    leads: number
    active_leads: number
    converted: number
    total_activities: number
    open_activities: number
    done_activities: number
    canceled_activities: number
    calls: number
    meetings: number
    tasks: number
    notes: number
    no_answer: number
    not_interested: number
    installation_scheduled: number
    installed: number
    conversion_rate: number
  }
  leads: OwnerDetailLeadRow[]
  calls: OwnerDetailCallRow[]
  activities: OwnerDetailActivityRow[]
}

export interface OwnerPipelineStatusRow {
  status: string
  label: string
  leads: number
  share: number
}

export interface OwnerPipelineOwnerBreakdown {
  status: string
  label: string
  count: number
}

export interface OwnerPipelineOwnerRow {
  owner_id: number
  owner_name: string
  total_leads: number
  status_breakdown: OwnerPipelineOwnerBreakdown[]
}

export interface OwnerPipelineResponse {
  from: string
  to: string
  total: number
  by_status: OwnerPipelineStatusRow[]
  by_owner: OwnerPipelineOwnerRow[]
}

export interface ActivitiesBoardInstallationRow {
  id: number
  invoice_number?: string | null
  customer_name?: string | null
  serial_number?: string | null
  vehicle_info?: string | null
  executed_at?: string | null
  scheduled_at?: string | null
  status: string
  employee_name?: string | null
  task_type?: string | null
}

export interface ActivitiesBoardTaskRow {
  id: number
  subject: string
  owner_name: string
  date?: string | null
  reminder?: number | null
  status: string
  priority?: string | null
}

export interface ActivitiesBoardCallRow {
  id: number
  subject: string
  owner_name: string
  date?: string | null
  reminder?: number | null
  phones: string[]
  status: string
  referral_lead_id?: number | null
  referral_lead_name?: string | null
}

export interface ActivitiesBoardResponse {
  from: string
  to: string
  summary: {
    total: number
    installations: number
    tasks: number
    calls: number
  }
  installations: ActivitiesBoardInstallationRow[]
  tasks: ActivitiesBoardTaskRow[]
  calls: ActivitiesBoardCallRow[]
}

export interface PortalUser {
  id: number
  name: string
  email: string
  customer_id?: number | null
  customer?: Customer
}

export interface PortalLoginResponse {
  token: string
  user: PortalUser
}

export interface PortalDashboardData {
  recent_invoices: SalesInvoice[]
  total_balance_due: number | string
}

export type AccountPrimaryType = 'asset' | 'liability' | 'equity' | 'income' | 'expense'

export interface AccountingAccountType {
  id: number
  name: string
  account_primary_type?: string | null
  account_type?: string | null
  parent_id?: number | null
}

export interface AccountingAccount {
  id: number
  name: string
  gl_code?: string | null
  account_primary_type: AccountPrimaryType
  account_sub_type_id?: number | null
  detail_type_id?: number | null
  parent_account_id?: number | null
  branch_id?: number | null
  collection_payment_account_id?: number | null
  description?: string | null
  status: 'active' | 'inactive'
  balance?: number
  account_sub_type?: AccountingAccountType | null
  detail_type?: AccountingAccountType | null
  parent_account?: AccountingAccount | null
  child_accounts?: AccountingAccount[]
  branch?: { id: number; name: string; code?: string } | null
}

export interface AccountingTransactionLine {
  id: number
  accounting_account_id: number
  acc_trans_mapping_id?: number
  amount: string | number
  type: 'debit' | 'credit'
  note?: string | null
  operation_date?: string
  map_type?: string | null
  account?: AccountingAccount
}

export interface AccountingAccTransMapping {
  id: number
  ref_no?: string | null
  type: 'journal_entry' | 'transfer' | string
  operation_date: string
  note?: string | null
  created_by?: number
  lines?: AccountingTransactionLine[]
}

export interface AccountingDashboard {
  balances_by_type: Record<string, number>
  total_accounts: number
  journal_entries_count: number
  transfers_count: number
  unmapped_sales: number
  unmapped_branches?: Array<{ id: number; name: string; code: string }>
  recent_entries: AccountingAccTransMapping[]
}

export interface TrialBalanceRow {
  id: number
  name: string
  gl_code?: string | null
  account_primary_type: AccountPrimaryType
  total_debits: string | number
  total_credits: string | number
  balance: string | number
}

export interface TrialBalanceReport {
  start_date?: string | null
  end_date?: string | null
  accounts: TrialBalanceRow[]
  total_debits: number
  total_credits: number
}

export interface BalanceSheetReport {
  as_of_date: string
  branch_id?: number | null
  assets: number
  liabilities: number
  equity: number
  liabilities_and_equity: number
  balanced: boolean
  accounts?: BalanceSheetAccountRow[]
}

export interface BalanceSheetAccountRow {
  id: number
  name: string
  gl_code?: string | null
  account_primary_type: AccountPrimaryType
  branch_id?: number | null
  balance: number
}

export interface GeneralLedgerEntry {
  account_id: number
  account_name: string
  gl_code?: string | null
  transaction_id: number
  operation_date: string
  ref_no?: string | null
  sub_type?: string | null
  type: 'debit' | 'credit'
  amount: number
  running_balance: number
  note?: string | null
}

export interface BudgetVarianceRow {
  account_id: number
  account_name: string
  gl_code?: string | null
  months: Array<{ month: string; budget: number; actual: number; variance: number }>
  yearly_budget: number
  yearly_actual: number
}

export interface ArReconciliationReport {
  as_of_date: string
  branch_id?: number | null
  gl_ar_balance: number
  operational_balance_due: number
  difference: number
  reconciled: boolean
}

export interface CashStatementEntry {
  account_id: number
  account_name: string
  gl_code?: string | null
  operation_date: string
  ref_no?: string | null
  sub_type?: string | null
  type: 'debit' | 'credit'
  amount: number
  signed_amount: number
  note?: string | null
}

export interface IncomeStatementLine {
  id: number
  name: string
  gl_code?: string | null
  account_primary_type: AccountPrimaryType
  balance: string | number
}

export interface IncomeStatementReport {
  start_date?: string | null
  end_date?: string | null
  total_income: number
  total_expenses: number
  net_profit: number
  lines: IncomeStatementLine[]
}

export interface ArAgeingContactRow {
  contact_id?: number
  name: string
  '<1': number
  '1_30': number
  '31_60': number
  '61_90': number
  '>90': number
  total_due: number
}

export interface AccountingBudget {
  id: number
  accounting_account_id: number
  financial_year: number
  jan: string | number
  feb: string | number
  mar: string | number
  apr: string | number
  may: string | number
  jun: string | number
  jul: string | number
  aug: string | number
  sep: string | number
  oct: string | number
  nov: string | number
  dec: string | number
  quarter_1: string | number
  quarter_2: string | number
  quarter_3: string | number
  quarter_4: string | number
  yearly: string | number
  account?: AccountingAccount
}

export interface BranchAccountingMap {
  sale?: { deposit_to?: number | null; payment_account?: number | null }
  sell_payment?: { deposit_to?: number | null; payment_account?: number | null }
}

export interface AccountingSettings {
  module_settings: {
    journal_entry_prefix?: string
    transfer_prefix?: string
  }
  branches: Array<{
    id: number
    name: string
    code: string
    accounting_default_map?: BranchAccountingMap | null
  }>
  accounts: Array<
    Pick<AccountingAccount, 'id' | 'name' | 'gl_code' | 'account_primary_type' | 'branch_id' | 'parent_account_id'>
  >
  collection_accounts?: Array<{
    id: number
    beneficiary_name?: string | null
    bank_name?: string | null
    payment_method?: string | null
    phone?: string | null
    account_number?: string | null
  }>
  collection_gl_maps?: Array<{
    id: number
    name: string
    gl_code?: string | null
    collection_payment_account_id: number
  }>
}

export interface TransactionMapPayload {
  accounts: Array<Pick<AccountingAccount, 'id' | 'name' | 'gl_code' | 'account_primary_type'>>
  invoice?: SalesInvoice
  existing_map?: AccountingTransactionLine[]
}

// HRM module
export interface HrmDashboard {
  present_today: number
  clocked_in_now: number
  pending_leaves: number
  upcoming_leaves: HrmLeave[]
  employees_by_department: Record<string, number>
  payroll_due_total: number
  organization_id?: number
  /** Leave requests grouped by status (e.g. pending/approved/rejected). */
  leaves_by_status?: Record<string, number>
  /** Present-employee count per day for the last 7 days, keyed by ISO date. */
  attendance_trend?: Record<string, number>
  /** Total headcount (all statuses). */
  total_employees?: number
  /** Active headcount. */
  active_employees?: number
}

export interface HrmLeaveType {
  id: number
  leave_type: string
  deduction_multiplier: number
  is_active: boolean
  max_leave_count?: number | null
  leave_count_interval?: 'year' | 'month' | string | null
}

export interface HrmJob {
  id: number
  name: string
  description?: string | null
  status: string
  employees_count?: number
}

export interface HrmLeave {
  id: number
  hrm_leave_type_id: number
  leave_type_name_snapshot?: string | null
  deduction_multiplier_snapshot?: number | null
  employee_id: number
  start_date: string
  end_date: string
  leave_days?: number | null
  deduction_days?: number | null
  expected_deduction_days?: number | null
  deduction_applied_at?: string | null
  ref_no?: string | null
  status: string
  created_by?: number | null
  reason?: string | null
  status_note?: string | null
  changed_by?: number | { id: number; name: string } | null
  changed_at?: string | null
  cancelled_by?: number | { id: number; name: string } | null
  cancelled_at?: string | null
  cancellation_reason?: string | null
  leaveType?: HrmLeaveType
  employee?: Employee
  creator?: { id: number; name: string }
  changedBy?: { id: number; name: string }
  cancelledBy?: { id: number; name: string }
}

export interface HrmAttendance {
  id: number
  employee_id: number
  date: string
  check_in?: string | null
  check_out?: string | null
  status?: string | null
  is_incomplete?: boolean
  manual_correction_reason?: string | null
  notes?: string | null
  clock_in_time?: string | null
  clock_out_time?: string | null
  clock_in_note?: string | null
  clock_out_note?: string | null
  clock_in_branch_id?: number | null
  clock_out_branch_id?: number | null
  clock_in_branch?: Branch | null
  clock_out_branch?: Branch | null
  hrm_shift_id?: number | null
  employee?: Employee
  shift?: HrmShift
}

export interface ZkDevice {
  id: number
  branch_id: number
  name: string
  serial_number?: string | null
  ip_address?: string | null
  port?: number
  comm_key?: string | null
  connection_mode?: 'pull' | 'push' | 'both' | string | null
  last_sync_at?: string | null
  last_sync_status?: string | null
  last_sync_message?: string | null
  last_seen_at?: string | null
  is_active?: boolean
  branch?: Branch
}

export interface HrmShift {
  id: number
  name: string
  type?: 'fixed_shift' | 'flexible_shift' | string | null
  start_time?: string | null
  end_time?: string | null
  holidays?: string[] | null
  is_allowed_auto_clockout?: boolean
  auto_clockout_time?: string | null
  userShifts?: HrmUserShift[]
}

export interface HrmUserShift {
  id: number
  employee_id: number
  hrm_shift_id: number
  start_date: string
  end_date?: string | null
  employee?: Employee
}

export interface HrmHoliday {
  id: number
  name: string
  start_date: string
  end_date: string
  branch_id?: number | null
  note?: string | null
  branch?: Branch
}

export interface HrmPayrollRecord {
  id: number
  employee_id: number
  branch_id?: number | null
  ref_no?: string | null
  period_start?: string | null
  period_end?: string | null
  duration: string | number
  duration_unit?: string | null
  rate: string | number
  basic_salary?: string | number
  daily_rate?: string | number
  working_days?: number
  leave_days?: number
  leave_deduction_days?: string | number
  leave_deduction_total?: string | number
  approved_zero_leave_days?: number
  unused_zero_leave_days?: number
  unused_zero_leave_payout?: string | number
  unused_zero_leave_requires_decision?: boolean
  absent_days?: number
  allowances?: Record<string, unknown>[] | null
  allowances_total?: string | number
  bonus_total?: string | number
  deductions?: Record<string, unknown>[] | null
  deductions_total?: string | number
  loan_installment_total?: string | number
  partial_adjustment_total?: string | number
  gross_total: string | number
  final_total: string | number
  payment_status: string
  lifecycle_status?: 'draft' | 'reviewed' | 'approved' | 'paid' | 'closed' | 'reversed' | string
  payout_method_snapshot?: string | null
  payout_number_snapshot?: string | null
  is_legacy_snapshot?: boolean
  reversal_reason?: string | null
  locked_at?: string | null
  created_by?: number | null
  employee?: Employee
  branch?: Branch
  creator?: { id: number; name: string }
}

export interface HrmAllowance {
  id: number
  description: string
  reason?: string | null
  type: 'allowance' | 'deduction' | 'bonus' | string
  status?: 'draft' | 'approved' | 'consumed' | 'cancelled' | string
  consumed_in_payroll_record_id?: number | null
  consumed_at?: string | null
  amount: string | number
  amount_type?: 'fixed' | 'percent' | string
  deduction_kind?: 'quarter_day' | 'half_day' | 'full_day' | 'fixed' | 'percent' | 'behavioral' | string | null
  applicable_date?: string | null
  period_start?: string | null
  period_end?: string | null
  employees?: Employee[]
  creator?: { id: number; name: string } | null
  consumed_in_payroll?: { id: number; ref_no?: string | null } | null
}

export interface HrmPayrollGroup {
  id: number
  name: string
  period_start?: string | null
  period_end?: string | null
  branch_id?: number | null
  status: string
  payment_status?: string
  gross_total?: string | number
  payroll_records_count?: number
  payroll_records?: HrmPayrollRecord[]
  payrollRecords?: HrmPayrollRecord[]
  branch?: Branch
  creator?: { id: number; name: string }
}

export interface AdminUser extends AuthUser {
  disabled_at?: string | null
  administration_id?: number | null
  branch_id?: number | null
  section_id?: number | null
  roles?: (Role & { name: string })[]
}

export interface AdminRole {
  id: number
  name: string
  name_ar?: string | null
  permissions?: { id: number; name: string }[]
  permissions_count?: number
  is_administration_override?: boolean
  baseline_permissions?: string[]
}

export type PermissionGroups = Record<string, string[]>

export interface ActivityLogEntry {
  id: number
  log_name?: string | null
  description: string
  event?: string | null
  created_at?: string
  causer?: { id: number; name: string; email?: string }
  subject_type?: string | null
  subject_id?: number | null
  properties?: Record<string, unknown>
}

export interface OrganizationProfile {
  id: number
  name: string
  name_ar?: string | null
  code?: string
  phone?: string | null
  email?: string | null
  address?: string | null
  enabled_modules?: string[]
  is_active?: boolean
  updated_at?: string
}

export interface GeneralSettings {
  logo_url?: string | null
  theme_color?: string
  website?: string | null
  tax_number?: string | null
  commercial_register?: string | null
  currency?: string
  timezone?: string
  default_locale?: 'ar' | 'en'
  date_format?: string
  time_format?: '12h' | '24h'
  fiscal_year_start_month?: number
  contextual_help_enabled?: boolean
}

export interface SalesSettings {
  invoice_prefix?: string
  require_invoice_review?: boolean
  review_installment_order?: 'before_installments' | 'after_installments'
  block_contract_on_review?: boolean
  allow_negative_inventory?: boolean
  default_payment_term?: 'cash' | 'credit' | 'installment'
  max_installment_months?: number
  installment_interval_days?: number
  cash_to_installment_grace_days?: number
  overdue_grace_days?: number
  late_fee_mode?: 'daily_fixed' | 'percent'
  late_fee_daily_amount?: number
  late_fee_percent?: number
  min_down_payment_percent?: number
  enable_installation_fee?: boolean
  allow_disable_installation_fee_in_sale?: boolean
}

export interface AppNotification {
  id: string
  type?: string
  title: string
  message: string
  data?: Record<string, unknown>
  read_at?: string | null
  created_at?: string
}

export interface SecuritySettings {
  session_timeout_minutes?: number
  password_min_length?: number
  force_password_change_on_first_login?: boolean
  audit_log_retention_days?: number
  log_ip_addresses?: boolean
}

export interface CollectionActionsSummary {
  customer_status: string
  portal_blocked: boolean
  device_disable_note?: {
    logged_at: string
    notes?: string | null
  } | null
  whatsapp_warnings?: Record<
    number,
    {
      logged_at?: string
      sales_invoice_id: number
    }
  >
}

export interface MessagingTemplateSettings {
  contract_welcome?: string
  contract_approved?: string
  installment_reminder?: string
  installment_paid?: string
  collection_warning?: string
}

export interface MessagingSettings {
  whatsapp_enabled?: boolean
  reminder_days_before?: number
  send_contract_welcome?: boolean
  send_contract_approved?: boolean
  send_installment_reminder?: boolean
  send_installment_paid?: boolean
  send_collection_warning?: boolean
  templates?: MessagingTemplateSettings
}

export interface CustomerMessageLogEntry {
  id: number
  message_type: string
  phone?: string | null
  body: string
  status: string
  error?: string | null
  sent_at?: string | null
  created_at?: string
  customer?: { id: number; name: string; phone?: string }
  sales_invoice?: { id: number; invoice_number?: string }
}

export interface OrganizationSettings {
  organization: OrganizationProfile
  settings: {
    general: GeneralSettings
    sales: SalesSettings
    security: SecuritySettings
    messaging?: MessagingSettings
  }
  module_settings?: {
    crm?: CrmSettings
    hrm?: HrmSettings
    accounting?: Record<string, unknown>
  }
}

export interface HrmSettings {
  grace_before_checkin?: number
  grace_after_checkin?: number
  grace_before_checkout?: number
  grace_after_checkout?: number
  payroll_ref_no_prefix?: string
  payroll_cycle_start_day?: number
  current_period?: { start: string; end: string; cycle_start_day: number }
}
