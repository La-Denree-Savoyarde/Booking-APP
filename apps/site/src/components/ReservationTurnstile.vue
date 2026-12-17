<script lang="ts">
type Turnstile = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
      'timeout-callback': () => void
    },
  ) => string
  remove: (id: string) => void
}

let pending: Promise<Turnstile> | undefined
function loadWidget() {
  const browser = window as Window & { turnstile?: Turnstile }
  if (browser.turnstile) return Promise.resolve(browser.turnstile)
  return (pending ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      script.remove()
      pending = undefined
      reject(new Error('Turnstile indisponible'))
    }
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onerror = fail
    script.onload = () => (browser.turnstile ? resolve(browser.turnstile) : fail())
    document.head.append(script)
  }))
}
</script>

<script setup lang="ts">
import { phone } from '../contact'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from '../publicLanguage'

const emit = defineEmits<{ 'update:modelValue': [token: string] }>()
defineProps<{ modelValue: string }>()
const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim()
const host = ref<HTMLElement>()
const error = ref<'unavailable' | 'failed'>()
let generation = 0
let remove: (() => void) | undefined

function clear() {
  generation++
  emit('update:modelValue', '')
  remove?.()
  remove = undefined
}

async function reset() {
  clear()
  error.value = undefined
  if (!sitekey) {
    error.value = 'unavailable'
    return
  }
  const current = generation
  function update(token = '', message?: 'failed') {
    if (current !== generation) return
    error.value = message
    emit('update:modelValue', token)
  }
  const fail = () => update('', 'failed')
  try {
    const api = await loadWidget()
    if (current !== generation || !host.value) return
    const id = api.render(host.value, {
      sitekey,
      callback: (token) => update(token),
      'expired-callback': () => update(),
      'timeout-callback': fail,
      'error-callback': fail,
    })
    remove = () => api.remove(id)
  } catch {
    fail()
  }
}

onMounted(reset)
onBeforeUnmount(clear)
defineExpose({ reset })
</script>

<template>
  <div ref="host"></div>
  <p v-if="error" role="alert">
    {{
      error === 'unavailable'
        ? t('La vérification de sécurité est indisponible.', 'The security check is unavailable.')
        : t('La vérification a échoué.', 'The security check failed.')
    }}
    <button v-if="sitekey" type="button" @click="reset">{{ t('Réessayer', 'Try again') }}</button>
    <a :href="phone.href">{{ t('Appeler le restaurant', 'Call the restaurant') }}</a>
  </p>
</template>
