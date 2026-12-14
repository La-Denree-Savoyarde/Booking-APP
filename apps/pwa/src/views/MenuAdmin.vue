<script setup lang="ts">
import { inject, computed, nextTick, onActivated, onDeactivated, ref, shallowRef } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import '../adminForms.css'
import { categories, categoryOf, customSectionKey, moveOrders, nextOrder } from '../../../../packages/shared/menuOrder'
import { cleanSectionName, customDescriptionLimit, sectionNameLimit, validSectionName } from '../../../../packages/shared/menuSections'
import { createMenuApi, type MenuItem } from '../menuApi'

import { publishedPhoto } from '../../../../packages/shared/menuApi'
const offline = inject('offline', ref(false))
const formatPrice = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const sortItems = (items: MenuItem[]) => [...items].sort((a, b) =>
  (a.display_order ?? 0) - (b.display_order ?? 0),
)

const api = createMenuApi()
const items = ref<MenuItem[]>()
const customSections = ref(new Map<string, string>())
const sectionOptions = computed(() => [
  ...categories.map(name => ({ key: name, name })),
  ...[...customSections.value].map(([key, name]) => ({ key, name })),
])
const customSection = computed(() => customSections.value.get(category.value))
const sectionDialog = ref<HTMLDialogElement>()
const sectionName = ref('')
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

const dialog = ref<HTMLDialogElement>()
const photo = ref('')
const photoBusy = ref(false)
const rubric = ref('')
const groupItems = computed(() => {
  const current = editingItem.value
  return current ? (items.value ?? []).filter(i => categoryOf(i) === categoryOf(current)) : []
})
const position = computed(()=>groupItems.value.findIndex(i=>i.id===editingItem.value?.id))
onDeactivated(() => {
  dialog.value?.close()
  sectionDialog.value?.close()
})
const source = shallowRef<HTMLImageElement>()
const zoom = ref(1)
const horizontal = ref(50)
const vertical = ref(50)
let generation = 0
function clearPhoto() {
  generation++
  source.value = undefined
  photo.value = ''
  photoBusy.value = false
}
function crop(preview = false) {
  const image = source.value
  if (!image) return
  const width = Math.min(image.width, image.height * 1.5) / zoom.value
  const height = width / 1.5
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(Math.min(preview ? 510 : 1200, width)))
  canvas.height = Math.max(1, Math.round(canvas.width / 1.5))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Recadrage impossible.')
  ctx.drawImage(image, (image.width - width) * horizontal.value / 100, (image.height - height) * vertical.value / 100,
    width, height, 0, 0, canvas.width, canvas.height)
  if (!preview) return canvas
  photo.value = canvas.toDataURL('image/jpeg', .82)
}
async function choosePhoto(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  input.value = ''
  const id = ++generation
  const url = URL.createObjectURL(file)
  photoBusy.value = true
  error.value = ''
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (id !== generation) return
    zoom.value = 1
    horizontal.value = vertical.value = 50
    source.value = image
    crop(true)
  } catch {
    if (id === generation) error.value = 'Photo illisible. Essayez une image JPEG ou PNG.'
  } finally {
    URL.revokeObjectURL(url)
    if (id === generation) photoBusy.value = false
  }
}
function add(){
  cancelEdit()
  category.value = sectionOptions.value.find(({ key }) => key === rubric.value)?.key ?? ''
  dialog.value?.showModal()
}
const category = ref('')
const search = ref('')
const visibility = ref('all')
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const filteredItems = computed(() => {
  const query = normalize(search.value.trim())
  return (items.value ?? []).filter(item =>
    (visibility.value === 'all' || item.is_visible === (visibility.value === 'visible'))
    && (!rubric.value || (categoryOf(item)??'À classer')===rubric.value)
    && normalize(item.title + ' ' + (item.description ?? '')).includes(query),
  )
})

const groups = computed(() => [...sectionOptions.value, { key: undefined, name: 'À classer' }].map(({ key, name }) => ({
  category: key,
  label: name,
  entries: filteredItems.value.filter(item => categoryOf(item) === key),
})).filter(group => group.entries.length))

async function loadMenu() {
  const menu = await api.list()
  items.value = sortItems(menu.items)
  customSections.value = menu.sections
}

function openSectionDialog() {
  sectionName.value = ''
  error.value = ''
  notice.value = ''
  sectionDialog.value?.showModal()
}

function saveSection() {
  const name = cleanSectionName(sectionName.value)
  void run(async () => {
    if (!validSectionName(name)) throw new Error('Indiquez un nom de rubrique valide de 80 caractères maximum.')
    await loadMenu()
    const key = customSectionKey(name)
    const usedNames = [...sectionOptions.value.map(option => option.name), 'À classer', 'Autres propositions']
    if (usedNames.some(used => customSectionKey(used) === key)) {
      throw new Error('Une rubrique porte déjà ce nom.')
    }
    await api.addSection(name)
    customSections.value.set(key, name)
    rubric.value = key
    sectionDialog.value?.close()
    notice.value = `Rubrique « ${name} » créée. Vous pouvez y ajouter un plat.`
  })
}

function move(item: MenuItem, delta: -1 | 1) {
  if (busy.value) return
  void run(async () => {
    // Relire les champs avant les PUT complets pour préserver les modifications récentes.
    await loadMenu()
    const changes = moveOrders(items.value ?? [], item.id, delta)
    if (!changes.length) throw new Error('La carte a changé. Vérifiez l’ordre avant de réessayer.')
    let failed = false
    try {
      for (const { entry, order } of changes) {
        const { id, title, description, price_cents, is_visible, customSection } = entry
        await api.update(id, { title, description, price_cents, is_visible, customSection, display_order: order })
      }
    } catch {
      failed = true
    }
    try {
      await loadMenu()
    } catch {
      items.value = undefined
      throw new Error('Impossible de vérifier l’ordre enregistré. Actualisez la carte avant de continuer.')
    } finally {
      if (previewOpen.value) await loadPreview()
    }
    editingItem.value=items.value?.find(i=>i.id===item.id)??item
    if (failed) throw new Error('Le déplacement a pu être enregistré en partie. La liste a été relue. Vérifiez l’ordre puis réessayez.')
    notice.value = `Position de « ${item.title} » enregistrée.`
  })
}

function removeItem(item: MenuItem) {
  if (!window.confirm(`Supprimer définitivement « ${item.title} » de la carte ? Pour le conserver, vous pouvez simplement le masquer.`)) return
  void run(async () => {
    await api.remove(item.id)
    items.value = items.value?.filter(existing => existing.id !== item.id)
    dialog.value?.close()
    notice.value = `« ${item.title} » a été supprimé.`
    if (previewOpen.value) await loadPreview()
  })
}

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

onActivated(() => {
  void run(async () => {
    await loadMenu()
    if(previewOpen.value)await loadPreview()
  })
})

async function loadPreview() {
  publicItems.value = undefined
  previewError.value = ''
  try {
    publicItems.value = await api.listPublic()
  } catch (cause) {
    previewError.value = cause instanceof Error ? cause.message : 'L’aperçu est indisponible.'
  }
}

function togglePreview() {
  if (busy.value) return
  previewOpen.value = !previewOpen.value
  if (previewOpen.value) void run(loadPreview)
}

function refresh() {
  void run(async () => {
    await loadMenu()
    notice.value = 'Carte actualisée.'
    if (previewOpen.value) await loadPreview()
  })
}

function resetForm() {
  clearPhoto()
  category.value = ''
  editingItem.value = undefined
  title.value = ''
  description.value = ''
  price.value = ''
  visible.value = false
}

async function editItem(item: MenuItem) {
  category.value = categoryOf(item) ?? ''
  editingItem.value = item
  photo.value = publishedPhoto(item) ?? ''
  title.value = item.title
  description.value = item.description ?? ''
  const digits = String(item.price_cents).padStart(3, '0')
  price.value = digits.slice(0, -2) + ',' + digits.slice(-2)
  visible.value = item.is_visible
  error.value = ''
  notice.value = ''
  await nextTick()
  dialog.value?.showModal()
  nameInput.value?.focus()
}

function cancelEdit() {
  resetForm()
  error.value = ''
  notice.value = ''
}

function saveItem() {
  if (!items.value || busy.value || photoBusy.value || offline.value) return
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
    customSection: customSection.value,
  }
  void run(async () => {
    if (!category.value && (!original || categoryOf(original))) throw new Error('Choisissez une rubrique.')
    const display_order = category.value && (!original || categoryOf(original) !== category.value)
      ? nextOrder(category.value, items.value ?? [])
      : original?.display_order
    let jpeg: Blob | undefined
    if (source.value) {
      const canvas = crop()
      if (!canvas) throw new Error('Recadrage impossible.')
      jpeg = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Conversion JPEG impossible.')), 'image/jpeg', .82))
    }
    const unchanged = original && original.title === input.title && (original.description ?? '') === input.description
      && original.price_cents === cents && original.is_visible === input.is_visible
      && original.display_order === display_order && original.customSection === input.customSection
    const item = unchanged ? original : original
      ? await api.update(original.id, { ...input, display_order })
      : await api.add({ ...input, display_order })
    items.value = sortItems([...(items.value ?? []).filter(existing => existing.id !== item.id), item])
    if (jpeg) {
      // Keep the saved ID so a retry never creates a second dish.
      editingItem.value = item
      try {
        await api.uploadPhoto(item.id, jpeg)
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : ''
        throw new Error('Plat enregistré. Envoi de la photo non confirmé. ' + detail + ' Réessayez avec Enregistrer.')
      }
    }
    notice.value = `${original ? 'Modification enregistrée.' : 'Plat ajouté.'} ${item.is_visible ? 'Visible sur le site.' : 'Masqué sur le site.'}`
    dialog.value?.close()
    resetForm()
    if (jpeg) {
      try { await loadMenu() }
      catch { notice.value = 'Photo envoyée. Actualisez la carte pour la voir.' }
    }
    if (previewOpen.value) await loadPreview()
  })
}

function changeVisibility(item: MenuItem) {
  void run(async () => {
    const updated = await api.setVisibility(item, !item.is_visible)
    items.value = sortItems((items.value ?? []).map(existing => existing.id === updated.id ? updated : existing))
    notice.value = `« ${updated.title} » est maintenant ${updated.is_visible ? 'visible' : 'masqué'} sur le site.`
    if (previewOpen.value) await loadPreview()
  })
}
</script>
<template>
<section class="admin">
  <div class="row"><h1>La carte</h1><button class="primary" :disabled="busy || !items || offline" @click="add">＋ Ajouter</button></div>
  <p v-if="items">{{ items.filter(i=>i.is_visible).length }} sur {{ items.length }} visibles sur le site</p>
  <p v-if="busy" role="status">Chargement…</p>
  <p v-if="notice" class="note" role="status">{{ notice }}</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <input v-model="search" type="search" aria-label="Rechercher un plat" placeholder="Rechercher un plat">
  <div class="row filters">
    <select v-model="rubric" aria-label="Rubrique">
      <option value="">Toutes les rubriques</option>
      <option v-for="section in sectionOptions" :key="section.key" :value="section.key">{{ section.name }}</option>
      <option>À classer</option>
    </select>
    <select v-model="visibility" aria-label="Visibilité">
      <option value="all">Tous</option><option value="visible">Visibles</option><option value="hidden">Masqués</option>
    </select>
  </div>
  <div class="row menu-actions">
    <button class="plain" :disabled="busy || !items || offline" @click="openSectionDialog">Nouvelle rubrique</button>
    <button class="plain" :disabled="busy" @click="refresh">Actualiser</button>
    <button class="plain" :disabled="busy" :aria-expanded="previewOpen" @click="togglePreview">{{ previewOpen?'Fermer l’aperçu':'Aperçu public' }}</button>
  </div>
  <section v-if="previewOpen" class="note">
    <h2>Carte du site</h2>
    <p v-if="previewError" role="alert">{{ previewError }}</p>
    <p v-else-if="!publicItems">Chargement…</p>
    <p v-else-if="!publicItems.length">Aucun plat visible.</p>
    <p v-for="i in publicItems" :key="i.id"><img v-if="publishedPhoto(i)" class="preview" :src="publishedPhoto(i)" alt="" loading="lazy">{{ i.title }} · {{ formatPrice.format(i.price_cents/100) }}<small>{{ i.description }}</small></p>
  </section>
  <p v-if="items && !groups.length">{{ items.length?'Aucun plat ne correspond aux filtres.':'Ajoutez votre premier plat.' }}</p>
  <section v-for="group in groups" :key="group.label">
    <h3>{{ group.label }}</h3>
    <small v-if="!group.category">Touchez un plat pour choisir sa rubrique.</small>
    <div class="box">
      <div v-for="item in group.entries" :key="item.id" class="row line">
        <button class="plain row grow dish" :disabled="busy || offline" :aria-label="'Modifier '+item.title" @click="editItem(item)">
          <img v-if="publishedPhoto(item)" :src="publishedPhoto(item)" alt="">
          <span v-else class="placeholder"><AppIcon name="image-plus"/></span>
          <span class="grow">{{ item.title }}<small>{{ item.description }}</small>{{ formatPrice.format(item.price_cents/100) }}</span>
        </button>
        <button class="plain toggle" role="switch" :aria-label="'Afficher '+item.title+' sur le site'" :aria-checked="item.is_visible" :disabled="busy || offline" @click="changeVisibility(item)">
          <span></span>{{ item.is_visible?'Visible':'Masqué' }}
        </button>
      </div>
    </div>
  </section>
  <dialog ref="sectionDialog" aria-labelledby="section-title" @cancel="busy && $event.preventDefault()">
    <div class="row"><h2 id="section-title">Nouvelle rubrique</h2>
      <button :disabled="busy" @click="sectionDialog?.close()">Fermer</button>
    </div>
    <form @submit.prevent="saveSection">
      <label>Nom de la rubrique<input v-model="sectionName" :maxlength="sectionNameLimit" :disabled="busy" required autofocus></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button class="primary wide" type="submit" :disabled="busy || offline">Créer la rubrique</button>
    </form>
  </dialog>
  <dialog ref="dialog" aria-labelledby="dish-title" @cancel="(busy||photoBusy) && $event.preventDefault()" @close="resetForm">
    <div class="row"><h2 id="dish-title">{{ editingItem?'Modifier le plat':'Ajouter un plat' }}</h2>
      <button :disabled="busy||photoBusy" @click="dialog?.close()">Fermer</button>
    </div>
    <form @submit.prevent="saveItem">
      <fieldset :disabled="busy || photoBusy || offline">
        <label>Nom<input ref="nameInput" v-model="title" maxlength="150" required></label>
        <label>Rubrique<select v-model="category" :required="!editingItem||!!categoryOf(editingItem)">
          <option value="" :disabled="!editingItem||!!categoryOf(editingItem)">{{ editingItem?'À classer':'Choisir une rubrique' }}</option>
          <option v-for="section in sectionOptions" :key="section.key" :value="section.key">{{ section.name }}</option>
        </select></label>
        <label>Prix (€)<input v-model="price" inputmode="decimal" required></label>
        <label>Description<textarea v-model="description" :maxlength="customDescriptionLimit(customSection)" rows="2"></textarea></label>
        <label class="check"><input v-model="visible" type="checkbox">Afficher le plat sur le site</label>
        <label>Prendre une photo<input type="file" accept="image/*" capture="environment" @change="choosePhoto"></label>
        <label>Choisir dans la galerie<input type="file" accept="image/*" @change="choosePhoto"></label>
        <small>Enregistrer envoie la photo recadrée et remplace la photo existante.</small>
        <p v-if="photoBusy" role="status">Préparation de la photo…</p>
        <div v-if="source" class="crop-controls">
          <label>Zoom<input v-model.number="zoom" type="range" min="1" max="3" step=".05" @input="crop(true)"></label>
          <label>Horizontal<input v-model.number="horizontal" type="range" min="0" max="100" @input="crop(true)"></label>
          <label>Vertical<input v-model.number="vertical" type="range" min="0" max="100" @input="crop(true)"></label>
        </div>
        <img v-if="photo" class="preview" :src="photo" alt="Aperçu du plat">
        <button v-if="source" type="button" @click="clearPhoto(); photo = editingItem && publishedPhoto(editingItem) || ''">Annuler le choix de photo</button>
        <template v-if="editingItem && categoryOf(editingItem) && category===categoryOf(editingItem)">
          <h3>Ordre dans la rubrique</h3>
          <small>Le déplacement est enregistré immédiatement.</small>
          <div class="row"><button type="button" :disabled="position<=0" @click="move(editingItem,-1)">↑ Monter</button>
            <span>{{ position+1 }} / {{ groupItems.length }}</span>
            <button type="button" :disabled="position<0||position>=groupItems.length-1" @click="move(editingItem,1)">↓ Descendre</button></div>
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <button class="primary wide" type="submit">{{ busy?'Enregistrement…':'Enregistrer' }}</button>
        <button v-if="editingItem" type="button" class="danger wide" @click="removeItem(editingItem)">Supprimer le plat</button>
      </fieldset>
    </form>
  </dialog>
</section>
</template>
<style scoped>
.filters { margin:.6rem 0 }
.filters select:first-child { flex:1.7 }
.filters select:last-child { flex:1 }
.menu-actions { flex-wrap:wrap }
.admin .dish { padding:0; overflow-wrap:anywhere }
.dish img,.placeholder { flex:none; width:54px; height:58px; object-fit:cover; border-radius:10px; background:#dff1e8; display:grid; place-items:center }
.admin .toggle { font-size:.8rem }
.toggle span { display:block; width:44px; padding:3px; border-radius:20px; background:#657872; margin:0 auto .25rem }
.toggle span::before { content:''; display:block; width:19px; height:19px; background:white; border-radius:100% }
.toggle[aria-checked=true] span { background:#13765d }
.toggle[aria-checked=true] span::before { margin-left:auto }
.preview { display:block; width:100%; max-height:180px; object-fit:contain; margin:1rem 0 }
.crop-controls input[type="range"] { accent-color: var(--pine); border: none; margin: 0; padding: 0; min-height: 44px; }
.crop-controls label { margin: 0; }
.preview { border-radius: .4rem; }
</style>
