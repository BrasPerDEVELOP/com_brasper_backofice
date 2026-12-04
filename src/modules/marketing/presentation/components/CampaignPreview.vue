<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import type { EmailPreviewInput, TemplateKey } from '../../domain/models'
import { marketingActions } from '../../application/use_cases/marketing'
import { MarketingApiAdapter } from '../../infrastructure/marketing_api_adapter'

const props = defineProps<{ templateKey: TemplateKey | null; subject: string; body: string }>()
const preview = shallowRef<{ input: EmailPreviewInput; html: string } | null>(null)
const error = shallowRef('')
const busy = shallowRef(false)
const mobile = shallowRef(false)
const actions = marketingActions(new MarketingApiAdapter())
const input = computed<EmailPreviewInput>(() => ({
  template_key: props.templateKey,
  subject: props.subject,
  body: props.body
}))
const activePreview = computed(() =>
  !busy.value && !error.value && preview.value?.input.template_key === props.templateKey
    ? preview.value
    : null
)
const dirty = computed(
  () =>
    !activePreview.value ||
    activePreview.value.input.subject !== input.value.subject ||
    activePreview.value.input.body !== input.value.body
)
const previewSandbox = computed(() =>
  !dirty.value && props.templateKey?.startsWith('brasper_r15_')
    ? 'allow-popups allow-popups-to-escape-sandbox'
    : ''
)
let generation = 0

async function refresh() {
  const current = ++generation
  const requestedInput = input.value
  busy.value = true
  error.value = ''
  try {
    const html = await actions.preview(requestedInput)
    if (current === generation) {
      preview.value = { input: requestedInput, html }
    }
  } catch {
    if (current === generation) {
      preview.value = null
      error.value = 'No se pudo generar la vista previa. Vuelve a intentarlo.'
    }
  } finally {
    if (current === generation) busy.value = false
  }
}

watch(
  input,
  (next, previous) => {
    if (!previous || next.template_key !== previous.template_key) {
      preview.value = null
      void refresh()
      return
    }
    generation++
    busy.value = false
    error.value = ''
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  generation++
})
</script>

<template>
  <section class="email-preview rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <div class="preview-heading">
        <h3 class="font-semibold">Vista previa del correo</h3>
        <span v-if="!busy && !error" class="preview-state" :class="{ pending: dirty }">{{
          dirty ? 'Cambios pendientes' : 'Actualizada'
        }}</span>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="rounded border px-2 py-1"
          :aria-pressed="!mobile"
          @click="mobile = false"
        >
          Escritorio
        </button>
        <button
          type="button"
          class="rounded border px-2 py-1"
          :aria-pressed="mobile"
          @click="mobile = true"
        >
          Móvil
        </button>
        <button
          type="button"
          class="rounded bg-emerald-700 px-2 py-1 text-white disabled:opacity-50"
          :disabled="busy"
          @click="refresh"
        >
          {{ busy ? 'Generando…' : 'Actualizar vista previa' }}
        </button>
      </div>
    </div>
    <p v-if="dirty && !busy && !error" class="text-xs text-amber-800">
      El contenido cambió. Actualiza la vista previa para revisar la última versión.
    </p>
    <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
    <div v-if="busy" role="status" class="preview-loading">Preparando tu correo…</div>
    <div v-if="activePreview" class="preview-canvas overflow-x-auto">
      <iframe
        :key="previewSandbox"
        :srcdoc="activePreview.html"
        :sandbox="previewSandbox"
        referrerpolicy="no-referrer"
        title="Vista previa de la campaña de correo"
        class="mx-auto block border-0 bg-white"
        :style="{
          width: mobile ? '360px' : '640px',
          maxWidth: 'none',
          height: mobile ? '1960px' : '1640px'
        }"
      />
    </div>
    <p class="text-xs text-slate-500">
      Esta plantilla se usa también en las pruebas y el envío masivo. Cada destinatario recibirá su
      propio enlace de baja. El aspecto puede variar según la aplicación de correo.
    </p>
  </section>
</template>

<style scoped>
.preview-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.preview-state {
  font-size: 10px;
  font-weight: 650;
  color: #167652;
  background: #e4f5ed;
  border-radius: 20px;
  padding: 4px 8px;
}
.preview-state.pending {
  background: #fff1d6;
  color: #94620d;
}
.preview-loading {
  display: grid;
  place-items: center;
  min-height: 300px;
  background: #edf1f7;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  color: #64748b;
  font-size: 13px;
}
</style>
