import { expect, test, type BrowserContext } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

const requestsLocation = '/app/marketing?tab=r15'
const requestsEndpoint = '/marketing/r15/requests'
const submittedAt = '2026-12-03T17:45:00Z'

function fakeRequest(index: number) {
  const isBrazilian = index % 2 === 0
  return {
    id: '00000000-0000-4000-8000-' + String(index).padStart(12, '0'),
    recipient_id: '00000000-0000-4000-8001-' + String(index).padStart(12, '0'),
    recipient_email: 'invitacion-' + index + '@example.test',
    campaign: 'BRASPER_R15_2026',
    locale: isBrazilian ? 'pt-BR' : 'es',
    full_name: 'Solicitud Ficticia ' + String(index).padStart(2, '0'),
    email: 'formulario-' + index + '@example.test',
    whatsapp_country_code: isBrazilian ? '+55' : '+51',
    whatsapp_number: isBrazilian ? '11900000000' : '900000000',
    nationality: isBrazilian ? 'BR' : 'PE',
    privacy_consent: true,
    marketing_optin: false,
    status: 'pending',
    created_at: submittedAt
  }
}

type ListQuery = { skip: string | null; limit: string | null }

function listResponse(items: ReturnType<typeof fakeRequest>[], skip = 0, total = items.length) {
  return { items, total, skip, limit: 30 }
}

async function mockBackoffice(
  context: BrowserContext,
  baseURL: string | undefined,
  options: {
    permissions?: string[]
    list?: (query: ListQuery, attempt: number) => { json: unknown; status?: number }
  } = {}
) {
  const appOrigin = new URL(baseURL ?? 'http://localhost:5173').origin
  const permissions = options.permissions ?? ['marketing.view']
  const queries: ListQuery[] = []
  const cors = {
    'access-control-allow-origin': appOrigin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'authorization,content-type,x-client-app',
    'access-control-allow-methods': 'GET,POST,OPTIONS'
  }

  await context.routeWebSocket('**/*', (socket) => socket.close())
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (!['fetch', 'xhr'].includes(request.resourceType())) {
      return url.origin === appOrigin ? route.continue() : route.abort()
    }

    const respond = (json: unknown, status = 200) => route.fulfill({ json, status, headers: cors })
    if (url.pathname.endsWith(requestsEndpoint)) {
      if (request.method() !== 'GET') return respond({ detail: 'Método inesperado' }, 405)
      const query = { skip: url.searchParams.get('skip'), limit: url.searchParams.get('limit') }
      queries.push(query)
      const result = options.list?.(query, queries.length) ?? {
        json: listResponse([fakeRequest(1), fakeRequest(2)]),
        status: 200
      }
      return respond(result.json, result.status)
    }

    switch (url.pathname) {
      case '/auth/refresh':
        return respond({ access_token: 'qa-r15-token' })
      case '/auth/me':
        return respond({
          id: 'qa-r15',
          email: 'operador@example.test',
          role: 'marketing',
          permissions
        })
      case '/marketing/templates':
        return respond({ items: [] })
      case '/marketing/configuration':
        return respond({ ready: true, from_email: 'marketing@example.test' })
      case '/marketing/campaigns':
        return respond({ items: [], total: 0 })
      default:
        return respond([])
    }
  })

  return queries
}

test('abre el enlace directo y muestra los datos de las solicitudes R$15', async ({
  page,
  context,
  baseURL
}) => {
  const queries = await mockBackoffice(context, baseURL)
  await page.goto(requestsLocation)

  await expect(page).toHaveURL(requestsLocation)
  await expect(page.getByRole('heading', { name: 'Solicitudes R$15', exact: true })).toBeVisible()
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader')).toHaveText([
    'Nombre',
    'Estado',
    'Correo',
    'WhatsApp',
    'Nacionalidad',
    'Fecha de solicitud (Perú)'
  ])
  const peru = table.getByRole('row').filter({ hasText: 'Solicitud Ficticia 01' })
  await expect(peru.getByRole('rowheader')).toHaveText('Solicitud Ficticia 01')
  await expect(peru.getByRole('cell')).toHaveText([
    'Pendiente de revisión',
    'formulario-1@example.test',
    '+51 900000000',
    'Peruana',
    /03\/12\/2026.*12:45/
  ])
  const brazil = table.getByRole('row').filter({ hasText: 'Solicitud Ficticia 02' })
  await expect(brazil).toContainText('+55 11900000000')
  await expect(brazil).toContainText('Brasileña')
  expect(queries).toEqual([{ skip: '0', limit: '30' }])
})

test('navega desde Marketing y pagina en el servidor de 30 en 30', async ({
  page,
  context,
  baseURL
}) => {
  const firstPage = Array.from({ length: 30 }, (_, index) => fakeRequest(index + 1))
  const queries = await mockBackoffice(context, baseURL, {
    list: ({ skip }) => ({
      json: skip === '30' ? listResponse([fakeRequest(31)], 30, 31) : listResponse(firstPage, 0, 31)
    })
  })
  await page.goto('/app/marketing')
  await page.getByRole('link', { name: 'Solicitudes R$15', exact: true }).click()
  await expect(page).toHaveURL(requestsLocation)

  const table = page.getByRole('table')
  const pagination = page.getByRole('navigation', { name: 'Paginación de solicitudes' })
  const previous = pagination.getByRole('button', { name: 'Anterior', exact: true })
  const next = pagination.getByRole('button', { name: 'Siguiente', exact: true })
  await expect(table.getByRole('row')).toHaveCount(31)
  await expect(previous).toBeDisabled()

  await next.click()
  await expect(table.getByText('Solicitud Ficticia 31', { exact: true })).toBeVisible()
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(next).toBeDisabled()

  await previous.click()
  await expect(table.getByText('Solicitud Ficticia 01', { exact: true })).toBeVisible()
  await expect(table.getByRole('row')).toHaveCount(31)
  expect(queries).toEqual([
    { skip: '0', limit: '30' },
    { skip: '30', limit: '30' },
    { skip: '0', limit: '30' }
  ])

  await page.getByRole('link', { name: 'Campañas', exact: true }).click()
  await expect(page).toHaveURL('/app/marketing')
})

test('muestra el error de carga y permite reintentar hasta ver el estado vacío', async ({
  page,
  context,
  baseURL
}) => {
  const queries = await mockBackoffice(context, baseURL, {
    list: (_query, attempt) =>
      attempt === 1
        ? { status: 503, json: { detail: 'Fallo simulado' } }
        : { json: listResponse([]) }
  })
  await page.goto(requestsLocation)

  await expect(
    page.getByText('No se pudieron cargar las solicitudes.', { exact: true })
  ).toBeVisible()
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click()
  await expect(page.getByText('Todavía no hay solicitudes R$15.', { exact: true })).toBeVisible()
  await expect(
    page.getByText('No se pudieron cargar las solicitudes.', { exact: true })
  ).toHaveCount(0)
  expect(queries).toEqual([
    { skip: '0', limit: '30' },
    { skip: '0', limit: '30' }
  ])
})

test('bloquea el enlace directo sin permiso de Marketing y evita consultar el listado', async ({
  page,
  context,
  baseURL
}) => {
  const queries = await mockBackoffice(context, baseURL, { permissions: ['profile.view'] })
  await page.goto(requestsLocation)

  await expect(page).toHaveURL('/app/perfil')
  await expect(page.getByRole('heading', { name: 'Perfil de usuario' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Solicitudes R$15' })).toHaveCount(0)
  expect(queries).toEqual([])
})

test('mantiene el listado móvil dentro del ancho de la página', async ({
  page,
  context,
  baseURL
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockBackoffice(context, baseURL, {
    list: () => ({
      json: listResponse([
        { ...fakeRequest(1), email: 'contacto-ficticio-con-correo-largo-para-probar@example.test' }
      ])
    })
  })
  await page.goto(requestsLocation)

  await expect(page.getByRole('heading', { name: 'Solicitudes R$15', exact: true })).toBeVisible()
  await expect(page.getByText('Solicitud Ficticia 01', { exact: true })).toBeVisible()
  const region = page.getByRole('region', { name: 'Tabla de solicitudes R$15' })
  const status = region.getByText('Pendiente de revisión', { exact: true })
  await expect(status).toBeVisible()
  const [regionBox, statusBox] = await Promise.all([region.boundingBox(), status.boundingBox()])
  if (!regionBox || !statusBox)
    throw new Error('No se pudo medir el estado dentro del listado móvil')
  expect(statusBox.x).toBeGreaterThanOrEqual(regionBox.x)
  expect(statusBox.x + statusBox.width).toBeLessThanOrEqual(regionBox.x + regionBox.width)
  await expect
    .poll(() => region.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBeGreaterThan(0)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0)
})
