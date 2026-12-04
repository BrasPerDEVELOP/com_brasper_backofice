import { expect, test, type Route } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

const defaultKey = 'brasper_peru_pt_v1'
const spanishKey = 'brasper_r15_es_v1'
const portugueseKey = 'brasper_r15_pt_v1'
const campaignHost = 'https://brasper.example.test'
const templates = [
  { key: defaultKey, name: 'Servicios', language: 'pt-BR', default_subject: 'Serviços' },
  { key: spanishKey, name: 'R$15 · Español', language: 'es', default_subject: 'Solicita R$15' },
  {
    key: portugueseKey,
    name: 'R$15 · Portugués',
    language: 'pt-BR',
    default_subject: 'Solicite R$15'
  }
].map((item) => ({ ...item, default_body: 'Mensaje de ejemplo' }))

test('cambiar la plantilla renueva el correo y conserva la edición manual del texto', async ({
  page,
  context,
  baseURL
}) => {
  const pending: Route[] = []
  const appOrigin = new URL(baseURL ?? 'http://localhost:5173').origin
  const cors = {
    'access-control-allow-origin': appOrigin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'authorization,content-type,x-client-app',
    'access-control-allow-methods': 'GET,POST,OPTIONS'
  }
  await context.routeWebSocket('**/*', (ws) => ws.close())
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === campaignHost) {
      return route.fulfill({ contentType: 'text/html', body: '<h1>Landing R$15</h1>' })
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (!['fetch', 'xhr'].includes(request.resourceType())) {
      return url.origin === appOrigin ? route.continue() : route.abort()
    }
    if (url.pathname === '/marketing/preview') {
      pending.push(route)
      return
    }
    const respond = (json: unknown) => route.fulfill({ json, headers: cors })
    switch (url.pathname) {
      case '/auth/refresh':
        return respond({ access_token: 'qa-token' })
      case '/auth/me':
        return respond({
          id: 'qa-marketing',
          email: 'qa@example.com',
          role: 'admin',
          permissions: ['marketing.view', 'marketing.create', 'marketing.send']
        })
      case '/marketing/templates':
        return respond({ items: templates })
      case '/marketing/configuration':
        return respond({ ready: true, from_email: 'qa@example.com' })
      case '/marketing/campaigns':
        return respond({ items: [], total: 0 })
      default:
        return respond([])
    }
  })
  await page.goto('/app/marketing')

  async function nextPreview(key: string) {
    await expect.poll(() => pending.length).toBeGreaterThan(0)
    const route = pending.shift()
    if (!route) throw new Error('No se capturó la solicitud de vista previa')
    expect(route.request().postDataJSON().template_key).toBe(key)
    return route
  }
  const fulfill = (route: Route, href: string, cta: string) =>
    route.fulfill({ json: { html: `<a target="_blank" href="${href}">${cta}</a>` }, headers: cors })
  const iframe = page.locator('iframe[title="Vista previa de la campaña de correo"]')
  const preview = page.frameLocator('iframe[title="Vista previa de la campaña de correo"]')
  async function expectLanding(cta: string, path: string) {
    const link = preview.getByRole('link', { name: cta })
    await expect(link).toHaveAttribute('href', campaignHost + path)
    await expect(iframe).toHaveAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox')
    const popupPromise = context.waitForEvent('page')
    await link.click()
    const popup = await popupPromise
    await expect(popup).toHaveURL(campaignHost + path)
    await popup.close()
  }

  await fulfill(await nextPreview(defaultKey), 'https://wa.me/00000', 'COTAR PELO WHATSAPP')
  await expect(preview.getByRole('link', { name: 'COTAR PELO WHATSAPP' })).toBeVisible()
  await expect(iframe).toHaveAttribute('sandbox', '')

  await page.getByText('R$15 · Español', { exact: true }).click()
  await expect(iframe).toHaveCount(0)
  await expect(page.getByText('Preparando tu correo…')).toBeVisible()
  const delayedSpanish = await nextPreview(spanishKey)

  await page.getByText('R$15 · Portugués', { exact: true }).click()
  await fulfill(
    await nextPreview(portugueseKey),
    campaignHost + '/br/meu-presente',
    'QUERO MEUS R$15'
  )
  await fulfill(delayedSpanish, campaignHost + '/es/mi-regalo', 'QUIERO MIS R$15')
  await expectLanding('QUERO MEUS R$15', '/br/meu-presente')

  await page.getByText('R$15 · Español', { exact: true }).click()
  await fulfill(await nextPreview(spanishKey), campaignHost + '/es/mi-regalo', 'QUIERO MIS R$15')
  await expectLanding('QUIERO MIS R$15', '/es/mi-regalo')
  await page.getByRole('textbox', { name: 'Asunto' }).fill('Solicitud actualizada')
  await expect(page.getByText('Cambios pendientes')).toBeVisible()
  await expect(iframe).toHaveAttribute('sandbox', '')
  expect(pending).toHaveLength(0)

  await page.getByRole('button', { name: 'Actualizar vista previa' }).click()
  await expect(iframe).toHaveCount(0)
  const failed = await nextPreview(spanishKey)
  expect(failed.request().postDataJSON().subject).toBe('Solicitud actualizada')
  await failed.fulfill({ status: 500, json: { detail: 'Fallo simulado' }, headers: cors })
  await expect(page.getByRole('alert')).toContainText('No se pudo generar la vista previa')
  await expect(iframe).toHaveCount(0)

  await page.getByRole('button', { name: 'Actualizar vista previa' }).click()
  await fulfill(await nextPreview(spanishKey), campaignHost + '/es/mi-regalo', 'QUIERO MIS R$15')
  await expect(page.getByText('Actualizada')).toBeVisible()
})
