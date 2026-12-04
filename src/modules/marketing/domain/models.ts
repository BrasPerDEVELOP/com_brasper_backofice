export type TemplateKey =
  'brasper_peru_pt_v1' | 'brasper_brasil_es_v1' | 'brasper_r15_es_v1' | 'brasper_r15_pt_v1'
export interface EmailTemplate {
  key: TemplateKey
  name: string
  language: string
  default_subject: string
  default_body: string
}
export interface EmailPreviewInput {
  template_key: TemplateKey | null
  subject: string
  body: string
}
export interface Campaign {
  id: string
  name: string
  subject: string
  body: string
  template_key: TemplateKey | null
  status: string
  created_at: string
  counts: Record<string, number>
  total: number
  clicks_total?: number
  clicked_recipients?: number
}
export interface CampaignInput {
  name: string
  subject: string
  body: string
  emails: string[]
  template_key: TemplateKey | null
  consent_confirmed: boolean
}
export interface DispatchInput extends CampaignInput {
  request_id: string
}
export interface DirectTestInput extends EmailPreviewInput {
  email: string
}
export interface Recipient {
  email: string
  status: string
  error: string | null
  sent_at: string | null
  click_count?: number
  last_clicked_at?: string | null
}
export type RecipientValidationStatus =
  'ready' | 'invalid' | 'blocked' | 'unsubscribed' | 'unverified'
export interface RecipientValidation {
  email: string
  status: RecipientValidationStatus
  detail: string | null
}
export interface R15Request {
  id: string
  full_name: string
  email: string
  whatsapp_country_code: '+51' | '+55'
  whatsapp_number: string
  nationality: 'PE' | 'BR'
  status: string
  created_at: string
}
export interface R15RequestPage {
  items: R15Request[]
  total: number
  skip: number
  limit: number
}
export interface MarketingRepository {
  templates(): Promise<EmailTemplate[]>
  preview(input: EmailPreviewInput): Promise<string>
  validateRecipients(emails: string[], signal: AbortSignal): Promise<RecipientValidation[]>
  list(skip: number): Promise<{ items: Campaign[]; total: number }>
  r15Requests(skip: number, limit: number): Promise<R15RequestPage>
  dispatch(input: DispatchInput): Promise<Campaign>
  testDirect(input: DirectTestInput): Promise<void>
  send(id: string): Promise<Campaign>
  test(id: string, email: string): Promise<void>
  recipients(id: string, skip: number, clickedOnly?: boolean): Promise<Recipient[]>
  clients(q: string, skip: number): Promise<string[]>
  configuration(): Promise<{ from_email: string; ready: boolean }>
}
