import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MarketingApiAdapter } from './marketing_api_adapter'
import { apiClient } from '@/interface/api/client'
import { Domain } from '@/interface/infrastructure/services'
import { marketingActions } from '../application/use_cases/marketing'
import type { RecipientValidation } from '../domain/models'

vi.mock('@/interface/api/client', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }))

describe('Marketing email templates', () => {
  beforeEach(() => vi.clearAllMocks())
  it('persists the selected design along with the campaign message', async () => {
    const input = {
      request_id: 'e6c143fb-98e2-4389-80b7-8177ad736637',
      name: 'Brasil',
      subject: 'Olá',
      body: 'Mensagem',
      emails: ['a@example.com'],
      consent_confirmed: true,
      template_key: 'brasper_peru_pt_v1' as const
    }
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: 'campaign', ...input } })
    await new MarketingApiAdapter().dispatch(input)
    expect(apiClient.post).toHaveBeenCalledWith(Domain.apiPath('marketing/dispatch'), input)
  })
  it('requests the server-rendered preview rather than rebuilding the email in the browser', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { html: '<html>Rendered preview</html>' } })
    const input = { template_key: 'brasper_peru_pt_v1' as const, subject: 'Olá', body: 'Mensagem' }
    expect(await new MarketingApiAdapter().preview(input)).toBe('<html>Rendered preview</html>')
    expect(apiClient.post).toHaveBeenCalledWith(Domain.apiPath('marketing/preview'), input)
  })
  it('sends an unsaved test without creating or dispatching a campaign', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: {} })
    const input = {
      email: 'test@example.com',
      subject: 'Prueba',
      body: 'Hola',
      template_key: 'brasper_brasil_es_v1' as const
    }
    await new MarketingApiAdapter().testDirect(input)
    expect(apiClient.post).toHaveBeenCalledTimes(1)
    expect(apiClient.post).toHaveBeenCalledWith(Domain.apiPath('marketing/test'), input)
  })
})

it('requests click filtering and pagination together from the API', async () => {
  const items = [
    {
      email: 'clicked@example.com',
      status: 'sent',
      error: null,
      sent_at: '2026-11-25T17:00:00Z',
      click_count: 2,
      last_clicked_at: '2026-11-25T17:05:00Z'
    }
  ]
  vi.mocked(apiClient.get).mockResolvedValue({ data: { items } })

  expect(await new MarketingApiAdapter().recipients('campaign', 100, true)).toEqual(items)
  expect(apiClient.get).toHaveBeenLastCalledWith(
    Domain.apiPath('marketing/campaigns/campaign/recipients'),
    { params: { skip: 100, limit: 100, clicked_only: true } }
  )
})

describe('Marketing R$15 requests', () => {
  it('loads the first page through the authorized marketing adapter by default', async () => {
    const page = { items: [], total: 0, skip: 0, limit: 30 }
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: page })
    const marketing = marketingActions(new MarketingApiAdapter())

    await expect(marketing.r15Requests()).resolves.toEqual(page)
    expect(apiClient.get).toHaveBeenLastCalledWith(Domain.apiPath('marketing/r15/requests'), {
      params: { skip: 0, limit: 30 }
    })
  })

  it('forwards pagination and the status returned by the API', async () => {
    const page = {
      items: [{ id: 'request-31', status: 'pending' }],
      total: 31,
      skip: 30,
      limit: 30
    }
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: page })
    const marketing = marketingActions(new MarketingApiAdapter())

    await expect(marketing.r15Requests(30, 30)).resolves.toEqual(page)
    expect(apiClient.get).toHaveBeenLastCalledWith(Domain.apiPath('marketing/r15/requests'), {
      params: { skip: 30, limit: 30 }
    })
  })
})

describe('Marketing recipient preflight', () => {
  beforeEach(() => vi.mocked(apiClient.post).mockReset())

  it('validates at most 100 addresses per request and reports completed batches', async () => {
    const emails = Array.from({ length: 101 }, (_, index) => `contact${index}@example.com`)
    const controller = new AbortController()
    const onProgress = vi.fn()
    const items: RecipientValidation[] = emails.map((email) => ({
      email,
      status: 'ready',
      detail: null
    }))
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({ data: { items: items.slice(0, 100) } })
      .mockResolvedValueOnce({ data: { items: items.slice(100) } })

    await expect(
      marketingActions(new MarketingApiAdapter()).validateRecipients(
        emails,
        controller.signal,
        onProgress
      )
    ).resolves.toEqual(items)
    expect(apiClient.post).toHaveBeenNthCalledWith(
      1,
      Domain.apiPath('marketing/recipients/validate'),
      { emails: emails.slice(0, 100) },
      { signal: controller.signal }
    )
    expect(apiClient.post).toHaveBeenNthCalledWith(
      2,
      Domain.apiPath('marketing/recipients/validate'),
      { emails: emails.slice(100) },
      { signal: controller.signal }
    )
    expect(onProgress.mock.calls).toEqual([[100], [101]])
  })

  it('rejects a mismatched response before reporting progress', async () => {
    const onProgress = vi.fn()
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { items: [{ email: 'other@example.com', status: 'ready', detail: null }] }
    })

    await expect(
      marketingActions(new MarketingApiAdapter()).validateRecipients(
        ['contact@example.com'],
        new AbortController().signal,
        onProgress
      )
    ).rejects.toThrow('cada destinatario')
    expect(onProgress).not.toHaveBeenCalled()
  })
})
