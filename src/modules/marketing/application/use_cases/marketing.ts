import type {
  DispatchInput,
  DirectTestInput,
  MarketingRepository,
  EmailPreviewInput,
  RecipientValidation
} from '../../domain/models'

const recipientValidationBatchSize = 100

export const marketingActions = (repository: MarketingRepository) => ({
  templates: () => repository.templates(),
  preview: (input: EmailPreviewInput) => repository.preview(input),
  async validateRecipients(
    emails: string[],
    signal: AbortSignal,
    onProgress: (completed: number) => void
  ) {
    const results: RecipientValidation[] = []
    for (let offset = 0; offset < emails.length; offset += recipientValidationBatchSize) {
      signal.throwIfAborted()
      const batch = emails.slice(offset, offset + recipientValidationBatchSize)
      const items = await repository.validateRecipients(batch, signal)
      signal.throwIfAborted()
      const byEmail = new Map(items.map((item) => [item.email, item]))
      if (items.length !== batch.length || batch.some((email) => !byEmail.has(email))) {
        throw new Error('La validación no devolvió un resultado para cada destinatario.')
      }
      results.push(...items)
      onProgress(results.length)
    }
    return results
  },
  list: (skip = 0) => repository.list(skip),
  r15Requests: (skip = 0, limit = 30) => repository.r15Requests(skip, limit),
  dispatch: (input: DispatchInput) => repository.dispatch(input),
  testDirect: (input: DirectTestInput) => repository.testDirect(input),
  send: (id: string) => repository.send(id),
  test: (id: string, email: string) => repository.test(id, email),
  recipients: (id: string, skip = 0, clickedOnly = false) =>
    repository.recipients(id, skip, clickedOnly),
  clients: (q: string, skip = 0) => repository.clients(q, skip),
  configuration: () => repository.configuration()
})
