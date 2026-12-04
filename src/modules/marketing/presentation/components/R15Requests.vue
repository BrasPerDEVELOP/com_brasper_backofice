<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import { marketingActions } from '../../application/use_cases/marketing'
import type { R15RequestPage } from '../../domain/models'
import { MarketingApiAdapter } from '../../infrastructure/marketing_api_adapter'

const actions = marketingActions(new MarketingApiAdapter())
const pageSize = 30
const page = shallowRef<R15RequestPage | null>(null)
const requestedSkip = shallowRef(0)
const loading = shallowRef(true)
const failed = shallowRef(false)
const nationalities: Record<string, string> = { PE: 'Peruana', BR: 'Brasileña' }
const dateFormat = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})

function requestDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Sin fecha' : dateFormat.format(date)
}

async function load(skip = requestedSkip.value) {
  requestedSkip.value = skip
  loading.value = true
  failed.value = false
  try {
    page.value = await actions.r15Requests(skip, pageSize)
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(() => void load())
</script>

<template>
  <section class="requests-panel" aria-label="Listado de solicitudes R$15">
    <div class="requests-header">
      <p>Registros enviados desde el formulario de la campaña.</p>
      <button type="button" :disabled="loading" @click="load()">Actualizar</button>
    </div>

    <p v-if="loading" class="requests-state" role="status">Cargando solicitudes…</p>
    <div v-else-if="failed" class="requests-state requests-error">
      <p role="alert">No se pudieron cargar las solicitudes.</p>
      <button type="button" @click="load()">Reintentar</button>
    </div>
    <div
      v-else-if="page?.items.length"
      class="requests-scroll"
      role="region"
      aria-label="Tabla de solicitudes R$15"
      tabindex="0"
    >
      <table>
        <thead>
          <tr>
            <th scope="col" class="request-name-heading">Nombre</th>
            <th scope="col" class="request-status-heading">Estado</th>
            <th scope="col">Correo</th>
            <th scope="col">WhatsApp</th>
            <th scope="col">Nacionalidad</th>
            <th scope="col">Fecha de solicitud (Perú)</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="request in page.items" :key="request.id">
            <th scope="row" class="request-name">{{ request.full_name }}</th>
            <td>
              <span class="request-status" :class="{ 'is-pending': request.status === 'pending' }">
                {{ request.status === 'pending' ? 'Pendiente de revisión' : 'Estado desconocido' }}
              </span>
            </td>
            <td class="request-email">{{ request.email }}</td>
            <td class="request-number">
              {{ request.whatsapp_country_code }} {{ request.whatsapp_number }}
            </td>
            <td>{{ nationalities[request.nationality] ?? request.nationality }}</td>
            <td class="request-date">
              <time :datetime="request.created_at">{{ requestDate(request.created_at) }}</time>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="requests-state" role="status">
      {{
        page?.total ? 'No hay solicitudes R$15 en esta página.' : 'Todavía no hay solicitudes R$15.'
      }}
    </p>

    <nav
      v-if="page && page.total > 0 && !failed"
      class="requests-pagination"
      aria-label="Paginación de solicitudes"
    >
      <span aria-live="polite">
        {{ page.total.toLocaleString('es-PE') }}
        {{ page.total === 1 ? 'solicitud' : 'solicitudes' }} · Página
        {{ Math.floor(page.skip / page.limit) + 1 }}
      </span>
      <button
        type="button"
        :disabled="loading || page.skip === 0"
        @click="load(Math.max(0, page.skip - page.limit))"
      >
        Anterior
      </button>
      <button
        type="button"
        :disabled="loading || page.skip + page.limit >= page.total"
        @click="load(page.skip + page.limit)"
      >
        Siguiente
      </button>
    </nav>
  </section>
</template>

<style scoped>
.requests-panel {
  min-width: 0;
  overflow: hidden;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  background: #fff;
}
.requests-header,
.requests-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 16px 24px;
}
.requests-header {
  justify-content: space-between;
  color: #475569;
}
.requests-header button,
.requests-pagination button,
.requests-error button {
  min-height: 40px;
}
.requests-scroll {
  max-width: 100%;
  overflow-x: auto;
  scrollbar-color: #94a3b8 #f1f5f9;
}
.requests-scroll:focus-visible {
  outline: 2px solid #5356bb;
  outline-offset: -2px;
}
.requests-scroll table {
  width: 100%;
  min-width: 49rem;
  border-collapse: collapse;
  text-align: left;
  font-size: 13px;
}
.requests-scroll th,
.requests-scroll td {
  padding: 13px 16px;
  border-top: 1px solid #edf0f5;
  vertical-align: top;
}
.requests-scroll thead th {
  background: #f8fafc;
  color: #475569;
  font-weight: 650;
}
.requests-scroll th:first-child {
  padding-left: 24px;
}
.requests-scroll td:last-child,
.requests-scroll thead th:last-child {
  padding-right: 24px;
}
.request-name,
.request-email {
  max-width: 19rem;
  overflow-wrap: anywhere;
}
.request-name {
  font-weight: 650;
}
.request-number,
.request-date {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.request-status {
  display: inline-block;
  border-radius: 12px;
  padding: 3px 7px;
  background: #f1f5f9;
  color: #475569;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
}
.request-status.is-pending {
  background: #fef3c7;
  color: #854d0e;
}
.requests-state {
  border-top: 1px solid #edf0f5;
  padding: 24px;
  color: #475569;
}
.requests-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  color: #991b1b;
}
.requests-pagination {
  justify-content: flex-end;
  border-top: 1px solid #edf0f5;
  color: #475569;
  font-size: 13px;
}
@media (max-width: 600px) {
  .requests-header,
  .requests-state,
  .requests-pagination {
    padding: 12px 16px;
  }
  .requests-pagination {
    justify-content: flex-start;
  }
  .requests-scroll {
    container-type: inline-size;
  }
  .requests-scroll table {
    table-layout: fixed;
  }
  .requests-scroll th,
  .requests-scroll td {
    padding: 12px 8px;
  }
  .requests-scroll th:first-child {
    padding-left: 16px;
  }
  .request-name-heading {
    width: 100px;
    width: 47cqi;
  }
  .request-status-heading {
    width: 106px;
    width: 51cqi;
  }
  .request-status {
    white-space: normal;
  }
}
</style>
