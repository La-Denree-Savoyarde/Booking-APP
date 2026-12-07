<script setup lang="ts">
import { nextTick, ref, shallowRef } from 'vue'
import { createMenuApi, type MenuItem } from './menuApi'

const baseUrl = (import.meta.env.VITE_MENU_API_BASE_URL as string | undefined)?.trim()
const formatPrice = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const sortItems = (items: MenuItem[]) => [...items].sort((a, b) =>
  (a.display_order ?? Infinity) - (b.display_order ?? Infinity) || a.title.localeCompare(b.title, 'fr'),
)

const api = shallowRef<ReturnType<typeof createMenuApi>>()
const key = ref('')
const items = ref<MenuItem[]>([])
const busy = ref(false)
const error = ref('')
const notice = ref('')
const title = ref('')
const description = ref('')
const price = ref('')
const visible = ref(false)
const editingItem = shallowRef<MenuItem>()
const nameInput = ref<HTMLInputElement>()
const publicItems = ref<MenuItem[]>()
const previewOpen = ref(false)
const previewError = ref('')

async function run(action: () => Promise<void>) {
  if (busy.value) return
  error.value = ''
  notice.value = ''
  busy.value = true
  try {
    await action()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Une erreur est survenue.'
  } finally {
    busy.value = false
  }
}

function connect() {
  if (!baseUrl || !key.value.trim()) return
  const client = createMenuApi(baseUrl, key.value.trim())
  void run(async () => {
    items.value = sortItems(await client.list())
    api.value = client
    key.value = ''
  })
}

function disconnect() {
  api.value = undefined
  items.value = []
  error.value = ''
  notice.value = ''
  previewOpen.value = false
  publicItems.value = undefined
  previewError.value = ''
  resetForm()
}

async function loadPreview(client: NonNullable<typeof api.value>) {
  publicItems.value = undefined
  previewError.value = ''
  try {
    publicItems.value = await client.listPublic()
  } catch (cause) {
    previewError.value = cause instanceof Error ? cause.message : 'L’aperçu est indisponible.'
  }
}

function togglePreview() {
  if (busy.value) return
  const client = api.value
  if (!client) return
  previewOpen.value = !previewOpen.value
  if (previewOpen.value) void run(() => loadPreview(client))
}

function refresh() {
  const client = api.value
  if (!client) return
  void run(async () => {
    items.value = sortItems(await client.list())
    notice.value = 'Carte actualisée.'
    if (previewOpen.value) await loadPreview(client)
  })
}

function resetForm() {
  editingItem.value = undefined
  title.value = ''
  description.value = ''
  price.value = ''
  visible.value = false
}

async function editItem(item: MenuItem) {
  editingItem.value = item
  title.value = item.title
  description.value = item.description ?? ''
  const digits = String(item.price_cents).padStart(3, '0')
  price.value = digits.slice(0, -2) + ',' + digits.slice(-2)
  visible.value = item.is_visible
  error.value = ''
  notice.value = ''
  await nextTick()
  nameInput.value?.focus()
}

function cancelEdit() {
  resetForm()
  error.value = ''
  notice.value = ''
}

function saveItem() {
  const client = api.value
  if (!client || busy.value) return
  const amount = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(price.value.trim())
  const cents = amount ? Number(amount[1] + (amount[2] ?? '').padEnd(2, '0')) : NaN
  if (!title.value.trim() || !Number.isSafeInteger(cents)) {
    notice.value = ''
    error.value = 'Indiquez un nom de plat et un prix positif ou nul à deux décimales au maximum.'
    return
  }

  const original = editingItem.value
  const input = {
    title: title.value.trim(),
    description: description.value.trim(),
    price_cents: cents,
    is_visible: visible.value,
  }
  void run(async () => {
    const item = original
      ? await client.update(original.id, { ...input, display_order: original.display_order })
      : await client.add(input)
    items.value = sortItems([...items.value.filter(existing => existing.id !== item.id), item])
    notice.value = `${original ? 'Modification enregistrée.' : 'Plat ajouté.'} ${item.is_visible ? 'Visible sur le site.' : 'Masqué sur le site.'}`
    resetForm()
    if (previewOpen.value) await loadPreview(client)
  })
}

function changeVisibility(item: MenuItem) {
  const client = api.value
  if (!client) return
  void run(async () => {
    const updated = await client.setVisibility(item, !item.is_visible)
    items.value = sortItems(items.value.map(existing => existing.id === updated.id ? updated : existing))
    notice.value = updated.is_visible ? 'Plat visible sur le site.' : 'Plat masqué sur le site.'
    if (previewOpen.value) await loadPreview(client)
  })
}
</script>

<template>
  <p v-if="busy" role="status">Opération en cours…</p>
  <p v-if="notice" class="feedback success" role="status">{{ notice }}</p>
  <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
  <p v-if="!baseUrl" class="panel" role="status">L’accès à la carte est indisponible. L’adresse du serveur n’est pas configurée.</p>
  <form v-else-if="!api" class="panel" @submit.prevent="connect">
    <h2>Accéder à la carte</h2>
    <label>Clé administrateur
      <input v-model="key" type="password" autocomplete="off" :disabled="busy" required />
    </label>
    <button class="primary" type="submit" :disabled="busy">Charger la carte</button>
  </form>
  <template v-else>
    <div class="actions toolbar">
      <button type="button" :disabled="busy || !!editingItem" @click="refresh">Actualiser</button>
      <button type="button" :disabled="busy" :aria-expanded="previewOpen" @click="togglePreview">
        {{ previewOpen ? 'Fermer l’aperçu public' : 'Aperçu public' }}
      </button>
      <button type="button" :disabled="busy" @click="disconnect">Fermer l’accès à la carte</button>
    </div>
    <section v-if="previewOpen" class="panel preview" aria-labelledby="public-menu-title">
      <h2 id="public-menu-title">Aperçu de la carte publique</h2>
      <p v-if="previewError" class="feedback error" role="alert">{{ previewError }}</p>
      <p v-else-if="!publicItems" role="status">Chargement de l’aperçu…</p>
      <p v-else-if="!publicItems.length">Aucun plat sur la carte publique.</p>
      <ul v-else>
        <li v-for="item in publicItems" :key="item.id">
          <div class="item-heading"><h3>{{ item.title }}</h3><strong>{{ formatPrice.format(item.price_cents / 100) }}</strong></div>
          <p v-if="item.description" class="description">{{ item.description }}</p>
          <p v-if="!item.is_visible" class="feedback error">Le serveur public renvoie ce plat marqué comme masqué.</p>
        </li>
      </ul>
    </section>
    <div class="columns">
      <section class="panel" aria-labelledby="menu-list-title">
        <h2 id="menu-list-title">Plats de la carte</h2>
        <p v-if="!items.length">La carte est vide.</p>
        <ul v-else>
          <li v-for="item in items" :key="item.id">
            <div class="item-heading">
              <h3>{{ item.title }}</h3>
              <strong>{{ formatPrice.format(item.price_cents / 100) }}</strong>
            </div>
            <p v-if="item.description" class="description">{{ item.description }}</p>
            <div class="actions">
              <span class="status" :class="{ visible: item.is_visible }">{{ item.is_visible ? 'Visible' : 'Masqué' }}</span>
              <button
                type="button" :disabled="busy || !!editingItem"
                :aria-label="'Modifier ' + item.title"
                @click="editItem(item)"
              >Modifier</button>
              <button
                type="button" :disabled="busy || editingItem?.id === item.id"
                :aria-label="(item.is_visible ? 'Masquer ' : 'Afficher ') + item.title"
                @click="changeVisibility(item)"
              >{{ item.is_visible ? 'Masquer' : 'Afficher' }}</button>
            </div>
          </li>
        </ul>
      </section>
      <form class="panel" aria-labelledby="menu-form-title" @submit.prevent="saveItem">
        <h2 id="menu-form-title">{{ editingItem ? 'Modifier le plat' : 'Ajouter un plat' }}</h2>
        <fieldset :disabled="busy">
          <label>Nom <input ref="nameInput" v-model="title" required maxlength="150" /></label>
          <label>Description <textarea v-model="description" maxlength="1000" rows="4"></textarea></label>
          <label>Prix (€) <input v-model="price" inputmode="decimal" required /></label>
          <label class="checkbox"><input v-model="visible" type="checkbox" /> Afficher sur le site</label>
          <div class="actions">
            <button class="primary" type="submit">{{ editingItem ? 'Enregistrer les modifications' : 'Ajouter le plat' }}</button>
            <button v-if="editingItem" type="button" @click="cancelEdit">Annuler</button>
          </div>
        </fieldset>
      </form>
    </div>
  </template>
</template>

<style scoped>
.panel { border: 1px solid #dae3e2; border-radius: 1rem; background: white; padding: 1rem; min-width: 0; }
.columns { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); align-items: start; gap: 1rem; }
.toolbar { margin-bottom: 1rem; }
.preview { margin-bottom: 1rem; }
.actions, .item-heading { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.item-heading { justify-content: space-between; }
h2 { font-size: 1.16rem; margin: 0 0 1rem; }
h3 { font-size: 1rem; margin: 0; }
ul { padding: 0; margin: 0; list-style: none; }
li { border-top: 1px solid #dae3e2; padding: .8rem 0; overflow-wrap: anywhere; }
li .actions { margin-top: .55rem; }
.description { white-space: pre-wrap; margin: .5rem 0; }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
label { display: grid; gap: .3rem; margin-bottom: .8rem; font-weight: 600; }
button, input, textarea { color: inherit; background: white; border: 1px solid #aabfbd; border-radius: .55rem; min-height: 44px; padding: .45rem .6rem; font: inherit; }
input, textarea { width: 100%; min-width: 0; }
.checkbox { display: flex; gap: .5rem; align-items: center; min-height: 44px; }
.checkbox input { width: 1.15rem; min-height: 0; accent-color: #006961; }
button { cursor: pointer; }
button:disabled { cursor: default; opacity: .6; }
.primary { background: #006961; color: white; border-color: #006961; }
.status { padding: .25rem .55rem; border-radius: 1rem; background: #e5edf0; font-size: .85rem; }
.visible, .success { background: #d4f3e6; color: #075949; }
.feedback { padding: .65rem .75rem; border-radius: .55rem; }
.error { background: #fff0e9; color: #8a321e; }
:focus-visible { outline: 3px solid #a75c15; outline-offset: 2px; }
@media (max-width: 670px) { .columns { grid-template-columns: 1fr; } }
</style>
