import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../../api/client'
import type { ReferralLead, ReferralLeadStatus } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { useAuthStore } from '../../../stores/authStore'
import { CrmLeadDrawer } from '../components/CrmLeadDrawer'
import { CRM_PRIMARY_BTN, CRM_SECONDARY_BTN, CrmPageShell } from '../components/CrmPageShell'
import { ReferralStatusModal } from '../components/ReferralStatusModal'
import { CrmChip } from '../components/ui/CrmChip'
import { CrmKanbanBoard, CrmKanbanColumn } from '../components/ui/CrmKanban'
import { CrmKpiCard } from '../components/ui/CrmKpiCard'
import { CrmLeadCard } from '../components/ui/CrmLeadCard'
import { CrmToolbar } from '../components/ui/CrmToolbar'
import {
  REFERRAL_STATUSES,
  REFERRAL_STATUSES_NEED_MODAL,
} from '../lib/referralLeads'
import {
  buildPipelineVisibleAgents,
  computePipelineMetrics,
  filterPipelineLeads,
  resolveActiveAgentFilter,
  resolvePipelineAccess,
  type PipelineAgentFilter,
  type ReferralLeadsPipelineResponse,
} from '../lib/referralPipeline'

export function CrmReferralsPipelinePage() {
  const user = useAuthStore((s) => s.user)
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const dragId = useRef<number | null>(null)
  const [requestedFilter, setRequestedFilter] = useState<PipelineAgentFilter>(() => {
    const raw = searchParams.get('employee_id')
    const parsed = Number(raw)
    return raw && Number.isInteger(parsed) && parsed > 0 ? parsed : 'all'
  })
  const [drawerId, setDrawerId] = useState<number | null>(null)
  const [statusLead, setStatusLead] = useState<ReferralLead | null>(null)
  const [statusTarget, setStatusTarget] = useState<ReferralLeadStatus | null>(null)
  const [optimistic, setOptimistic] = useState<Record<number, ReferralLeadStatus>>({})

  const query = useQuery({
    queryKey: ['referral-leads'],
    queryFn: async () => {
      const { data } = await api.get<ReferralLeadsPipelineResponse>('/crm/referral-leads', {
        params: {
          per_page: 200,
          include: 'referredByCustomer,referredByReferralLead,creator,assignee',
        },
      })
      return data
    },
  })

  const access = useMemo(
    () => resolvePipelineAccess(user, query.data),
    [user, query.data],
  )

  const activeFilter = useMemo(
    () => resolveActiveAgentFilter(access, requestedFilter),
    [access, requestedFilter],
  )

  const dueEmployeeParam = access.canViewAll && typeof activeFilter === 'number' ? activeFilter : undefined

  const dueQuery = useQuery({
    queryKey: ['referral-leads-due', dueEmployeeParam ?? 'self-or-all'],
    queryFn: async () => {
      const { data } = await api.get<ReferralLead[]>('/crm/referral-leads/follow-ups/due', {
        params: dueEmployeeParam ? { employee_id: dueEmployeeParam } : undefined,
      })
      return data
    },
  })

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: ReferralLeadStatus }) => {
      const { data } = await api.patch<ReferralLead>(`/crm/referral-leads/${id}/status`, { status })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['referral-leads'] })
      queryClient.invalidateQueries({ queryKey: ['referral-leads-due'] })
    },
  })

  const rawLeads = useMemo(() => query.data?.data ?? [], [query.data])

  const leads = useMemo(() => {
    return rawLeads.map((lead) =>
      optimistic[lead.id] ? { ...lead, status: optimistic[lead.id] } : lead,
    )
  }, [rawLeads, optimistic])

  const agents = useMemo(
    () => buildPipelineVisibleAgents(access, rawLeads),
    [access, rawLeads],
  )

  const visible = useMemo(
    () => filterPipelineLeads(leads, activeFilter, access),
    [leads, activeFilter, access],
  )

  const metrics = useMemo(
    () => computePipelineMetrics(visible, dueQuery.data ?? [], access, activeFilter),
    [visible, dueQuery.data, access, activeFilter],
  )

  const selectAgentFilter = (next: PipelineAgentFilter) => {
    if (!access.canViewAll) return
    setRequestedFilter(next)
    const nextParams = new URLSearchParams(searchParams)
    if (next === 'all') {
      nextParams.delete('employee_id')
    } else {
      nextParams.set('employee_id', String(next))
    }
    setSearchParams(nextParams, { replace: true })
  }

  const leadsByStatus = (status: ReferralLeadStatus) =>
    visible.filter((lead) => lead.status === status)

  const invalidate = () => {
    setOptimistic({})
    queryClient.invalidateQueries({ queryKey: ['referral-leads'] })
    queryClient.invalidateQueries({ queryKey: ['referral-leads-due'] })
  }

  const openStatusModal = (lead: ReferralLead, status: ReferralLeadStatus) => {
    setStatusLead(lead)
    setStatusTarget(status)
  }

  const handleDrop = (targetStatus: ReferralLeadStatus) => {
    const id = dragId.current
    dragId.current = null
    if (id == null) return
    const lead = rawLeads.find((l) => l.id === id)
    if (!lead || lead.status === targetStatus) return

    setOptimistic((prev) => ({ ...prev, [id]: targetStatus }))

    if (REFERRAL_STATUSES_NEED_MODAL.includes(targetStatus)) {
      openStatusModal(lead, targetStatus)
      return
    }

    statusMutation.mutate(
      { id, status: targetStatus },
      {
        onSuccess: () => setOptimistic((prev) => {
          const next = { ...prev }
          delete next[id]
          return next
        }),
        onError: () => setOptimistic((prev) => {
          const next = { ...prev }
          delete next[id]
          return next
        }),
      },
    )
  }

  const closeStatusModal = () => {
    if (statusLead) {
      setOptimistic((prev) => {
        const next = { ...prev }
        delete next[statusLead.id]
        return next
      })
    }
    setStatusLead(null)
    setStatusTarget(null)
  }

  return (
    <CrmPageShell
      kicker="المبيعات"
      title="خط الترشيحات"
      subtitle={
        access.canViewAll
          ? 'كل ترشيح من أول مكالمة حتى التركيب — اسحب البطاقات لتحديث الحالة فوراً.'
          : 'ترشيحاتك فقط من أول مكالمة حتى التركيب — اسحب البطاقات لتحديث الحالة فوراً.'
      }
      actions={
        <>
          <Link to="/crm/referrals/list" className={CRM_SECONDARY_BTN}>
            تصدير
          </Link>
          <Link to="/crm/referrals/add" className={CRM_PRIMARY_BTN}>
            ترشيح جديد
          </Link>
        </>
      }
    >
      <div className="flex flex-wrap gap-3.5" data-tour="crm-kpis">
        <CrmKpiCard
          variant="primary"
          label="إجمالي الترشيحات"
          value={metrics.total}
          hint={access.canViewAll ? 'هذا الشهر' : 'ترشيحاتك فقط'}
        />
        <CrmKpiCard
          variant="danger"
          label="متابعات مستحقة اليوم"
          value={metrics.dueToday}
          hint="تحتاج مكالمة قبل نهاية اليوم"
        />
        <CrmKpiCard
          variant="warning"
          label="مواعيد تركيب مجدولة"
          value={metrics.scheduled}
          hint="أقرب مواعيد التركيب"
        />
        <CrmKpiCard
          variant="success"
          label="معدل التحويل"
          value={metrics.conversionRate}
          hint={`${metrics.installed} تركيب مكتمل`}
        />
      </div>

      <CrmToolbar
        hint="اسحب أي بطاقة بين الأعمدة لتغيير حالتها"
        end={
          access.canViewAll ? (
            <>
              <CrmChip
                label="كل الموظفين"
                active={activeFilter === 'all'}
                onClick={() => selectAgentFilter('all')}
              />
              {agents.slice(0, 6).map((agent) => (
                <CrmChip
                  key={agent.id}
                  label={agent.name}
                  active={activeFilter === agent.id}
                  onClick={() => selectAgentFilter(agent.id)}
                />
              ))}
            </>
          ) : (
            <span
              data-testid="pipeline-locked-employee"
              aria-disabled="true"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"
            >
              <span>الموظف: {user?.name ?? 'ترشيحاتي فقط'}</span>
            </span>
          )
        }
      />

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <CrmKanbanBoard columns={4}>
          {REFERRAL_STATUSES.map((stage) => {
            const columnLeads = leadsByStatus(stage.key)
            return (
              <CrmKanbanColumn
                key={stage.key}
                title={stage.label}
                count={columnLeads.length}
                dotColor={stage.hex}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  handleDrop(stage.key)
                }}
              >
                {columnLeads.map((lead) => (
                  <CrmLeadCard
                    key={lead.id}
                    lead={lead}
                    onOpen={() => setDrawerId(lead.id)}
                    onDragStart={() => {
                      dragId.current = lead.id
                    }}
                  />
                ))}
                {columnLeads.length === 0 ? (
                  <p className="py-8 text-center text-xs" style={{ color: 'var(--crm-text-faint)' }}>
                    لا توجد ترشيحات
                  </p>
                ) : null}
              </CrmKanbanColumn>
            )
          })}
        </CrmKanbanBoard>
      </AsyncState>

      <CrmLeadDrawer
        leadId={drawerId}
        onClose={() => setDrawerId(null)}
        onRequestStatusModal={(lead, status) => {
          setDrawerId(null)
          openStatusModal(lead, status)
        }}
        onScheduleInstall={(lead) => {
          setDrawerId(null)
          openStatusModal(lead, 'installation_scheduled')
        }}
      />

      <ReferralStatusModal
        lead={statusLead}
        initialStatus={statusTarget}
        onClose={closeStatusModal}
        onSuccess={invalidate}
      />
    </CrmPageShell>
  )
}
