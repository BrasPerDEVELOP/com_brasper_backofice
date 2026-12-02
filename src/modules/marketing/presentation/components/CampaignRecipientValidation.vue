<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import type { RecipientValidation, RecipientValidationStatus } from '../../domain/models'

const props = defineProps<{
  recipientCount: number
  readyCount: number | null
  observed: RecipientValidation[]
  progress: number | null
  disabled: boolean
  error: string
}>()
const emit = defineEmits<{ validate: []; removeObserved: [] }>()

const pageSize = 100
const page = shallowRef(0)
const visibleObservations = computed(() =>
  props.observed.slice(page.value * pageSize, (page.value + 1) * pageSize)
)
watch(
  () => props.observed,
  () => {
    page.value = 0
  }
)

const statusLabels: Record<RecipientValidationStatus, string> = {
  ready: 'Sin observaciones',
  invalid: 'Dirección o dominio inválido',
  blocked: 'Buzón bloqueado por un rechazo previo',
  unsubscribed: 'Baja de marketing',
  unverified: 'Dominio sin verificar'
}
const formatCount = (count: number) => count.toLocaleString('es-PE')
</script>

<template>
  <section class="space-y-3 rounded-lg border border-slate-200 p-3 text-sm">
    <div class="space-y-1">
      <h4 class="font-semibold text-slate-900">Validación de destinatarios</h4>
      <p class="text-slate-600">
        Revisa el formato, el dominio y las exclusiones registradas sin enviar correos. La
        existencia del buzón puede quedar sin confirmar.
      </p>
    </div>
    <button type="button" :disabled="disabled || progress !== null" @click="emit('validate')">
      Validar destinatarios
    </button>
    <div role="status">
      <p v-if="progress !== null" class="text-slate-700">
        Validando {{ formatCount(progress) }} de {{ formatCount(recipientCount) }} destinatarios…
      </p>
      <p v-else-if="readyCount !== null" class="font-medium text-slate-900">
        {{ formatCount(readyCount) }} sin observaciones · {{ formatCount(observed.length) }} con
        observaciones
      </p>
    </div>
    <p v-if="error" role="alert" class="text-red-700">{{ error }}</p>
    <template v-if="observed.length">
      <p class="text-slate-600">
        Corrige los correos o vuelve a validar los dominios sin verificar. También puedes quitar los
        correos con observaciones y continuar con los restantes.
      </p>
      <button type="button" :disabled="disabled" @click="emit('removeObserved')">
        Quitar correos con observaciones
      </button>
      <ul
        aria-label="Correos con observaciones"
        class="max-h-64 divide-y divide-slate-200 overflow-auto rounded-lg border border-slate-200"
      >
        <li
          v-for="item in visibleObservations"
          :key="item.email"
          class="p-2 [overflow-wrap:anywhere]"
        >
          <span class="block font-medium text-slate-900">{{ item.email }}</span>
          <span class="block text-slate-700">{{ statusLabels[item.status] }}</span>
          <span v-if="item.detail" class="block text-slate-600">{{ item.detail }}</span>
        </li>
      </ul>
      <div v-if="observed.length > pageSize" class="flex flex-wrap items-center gap-2">
        <button type="button" :disabled="page === 0" @click="page -= 1">Anterior</button>
        <span class="text-slate-600"
          >Página {{ page + 1 }} de {{ Math.ceil(observed.length / pageSize) }}</span
        >
        <button
          type="button"
          :disabled="(page + 1) * pageSize >= observed.length"
          @click="page += 1"
        >
          Siguiente
        </button>
      </div>
    </template>
  </section>
</template>
