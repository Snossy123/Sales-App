// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../../api/client'
import { listEvaluationRequests } from '../api'
import { EvaluationQueuePage } from './EvaluationQueuePage'
import { EvaluationRecordPage } from './EvaluationRecordPage'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

describe('Evaluation queue & record pages', () => {
  it('sends search, date range, status, and page params in listEvaluationRequests', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: { data: [], current_page: 1, last_page: 1, per_page: 15, total: 0 },
    })

    await listEvaluationRequests({
      status: 'pending',
      search: '  INV-000158  ',
      executed_from: '2026-12-01',
      executed_to: '2026-12-10',
      page: 2,
      per_page: 15,
    })

    expect(getSpy).toHaveBeenCalledWith('/review/evaluation-requests', {
      params: {
        per_page: 15,
        page: 2,
        'filter[status]': 'pending',
        'filter[search]': 'INV-000158',
        'filter[executed_from]': '2026-12-01',
        'filter[executed_to]': '2026-12-10',
      },
    })
  })

  it('renders search, date-from/date-to filters, and clickable contract link in EvaluationQueuePage', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: [
          {
            id: 113,
            support_task_id: 50,
            sales_invoice_id: 42,
            customer_id: 7,
            executed_at: '2026-12-05',
            status: 'pending',
            customer_name: 'مصطفى هاني',
            customer_phone: '01222334555',
            invoice_number: 'INV-000158',
          },
        ],
        current_page: 1,
        last_page: 1,
        per_page: 15,
        total: 1,
      },
    })

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    await act(async () => {
      root.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(
            MemoryRouter,
            { initialEntries: ['/review/evaluation-queue'] },
            createElement(EvaluationQueuePage),
          ),
        ),
      )
    })
    await flush()

    expect(host.querySelector('#filter-search')).not.toBeNull()
    expect(host.querySelector('#filter-date-from')).not.toBeNull()
    expect(host.querySelector('#filter-date-to')).not.toBeNull()

    const contractLink = host.querySelector<HTMLAnchorElement>('a[href="/contracts/42"]')
    expect(contractLink).not.toBeNull()
    expect(contractLink?.textContent).toBe('INV-000158')
  })

  it('renders clickable contract link in EvaluationRecordPage', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/review/evaluation-requests/113') {
        return {
          data: {
            data: {
              id: 113,
              support_task_id: 50,
              sales_invoice_id: 42,
              customer_id: 7,
              executed_at: '2026-12-05',
              status: 'pending',
              customer_name: 'مصطفى هاني',
              customer_phone: '01222334555',
              invoice_number: 'INV-000158',
              answers: [],
            },
            active_questions: [],
          },
        }
      }
      return { data: { data: [] } }
    })

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    await act(async () => {
      root.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(
            MemoryRouter,
            { initialEntries: ['/review/evaluation-queue/113'] },
            createElement(
              Routes,
              null,
              createElement(Route, {
                path: '/review/evaluation-queue/:id',
                element: createElement(EvaluationRecordPage),
              }),
            ),
          ),
        ),
      )
    })
    await flush()

    const contractLink = host.querySelector<HTMLAnchorElement>('a[href="/contracts/42"]')
    expect(contractLink).not.toBeNull()
    expect(contractLink?.textContent).toBe('INV-000158')
  })
})
