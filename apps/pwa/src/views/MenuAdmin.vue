<script setup lang="ts">
import StaffButton from '../components/StaffButton.vue'
import StaffDialog from '../components/StaffDialog.vue'
import DishActions from '../components/DishActions.vue'
import HoldDelete from '../components/HoldDelete.vue'
import LoadingRows from '../../../../packages/shared/LoadingRows.vue'
import { inject, computed, onActivated, onDeactivated, ref } from 'vue'
import { useDishPhoto } from '../useDishPhoto'
import { useDishForm } from '../useDishForm'
import { useDishVisibility } from '../useDishVisibility'
import { useMenuSections } from '../useMenuSections'
import AppIcon from '../components/AppIcon.vue'
import '../adminForms.css'
import { categoryOf, groupMenu, moveOrders, sortItems } from '../../../../packages/shared/menuOrder'
import { publishedPhoto } from '../../../../packages/shared/menuApi'
import {
  cleanSectionName,
  customDescriptionLimit,
  sectionNameLimit,
  validSectionName,
} from '../../../../packages/shared/menuSections'
import { UnconfirmedWrite } from '../bookingApi'
import { checkMenuItem, createMenuApi, sameDish, type MenuItem } from '../menuApi'

const offline = inject('offline', ref(false))
const formatPrice = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })

const api = createMenuApi()
const items = ref<MenuItem[]>()
const { pending, failure: visibilityError, confirmation, toggle } = useDishVisibility(api, items)
const { customSections, sectionOptions, groups, rubric, visibility, search, uniqueSectionKey } =
  useMenuSections(items)
const customSection = computed(() => customSections.value.get(category.value))
const sectionDialog = ref<InstanceType<typeof StaffDialog>>()
const deleteDish = ref<InstanceType<typeof HoldDelete>>()
const canReorder = computed(() => !search.value.trim() && visibility.value === 'all')
const sectionName = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')
const publicItems = ref<MenuItem[]>()
const previewGroups = computed(() => groupMenu(publicItems.value ?? []))
const previewOpen = ref(false)
const previewError = ref('')

const {
  source,
  photo,
  photoBusy,
  previewCanvas,
  zoom,
  horizontal,
  vertical,
  startDrag,
  pan,
  endDrag,
  clamp,
  choosePhoto,
  croppedJpeg,
  resetCrop,
  clearPhoto,
} = useDishPhoto(busy, error)
const {
  title,
  description,
  price,
  visible,
  editingItem,
  nameInput,
  dialog,
  category,
  resetForm: clearFields,
  editItem: openFields,
  dishInput,
} = useDishForm(photo, clearPhoto)
const groupItems = computed(() => {
  const current = editingItem.value
  return current ? (items.value ?? []).filter((i) => categoryOf(i) === categoryOf(current)) : []
})
const position = computed(() => groupItems.value.findIndex((i) => i.id === editingItem.value?.id))
onDeactivated(() => {
  dialog.value?.close()
  sectionDialog.value?.close()
})
function cancelPhotoChoice() {
  clearPhoto()
  photo.value = (editingItem.value && publishedPhoto(editingItem.value)) || ''
}

function removePhoto(item: MenuItem) {
  if (offline.value || photoBusy.value) return
  void run(async () => {
    await verifyItem(item)
    await api.removePhoto(item.id)
    const updated = { ...item, photo_url: undefined }
    editingItem.value = updated
    items.value = items.value?.map((entry) => (entry.id === item.id ? updated : entry))
    clearPhoto()
    notice.value = 'Photo supprimée. Le plat est conservé.'
    if (previewOpen.value) await loadPreview()
  })
}
function add() {
  cancelEdit()
  category.value = sectionOptions.value.find(({ key }) => key === rubric.value)?.key ?? ''
  dialog.value?.showModal()
}
async function loadMenu() {
  const menu = await api.list()
  items.value = sortItems(menu.items)
  customSections.value = menu.sections
}

async function verifyItem(item: MenuItem) {
  await loadMenu()
  return checkMenuItem(item, items.value ?? [])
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
    if (!validSectionName(name))
      throw new Error('Indiquez un nom de rubrique valide de 80 caractères maximum.')
    await loadMenu()
    const key = uniqueSectionKey(name)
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
    await verifyItem(item)
    const changes = moveOrders(items.value ?? [], item.id, delta)
    if (!changes.length) throw new Error('La carte a changé. Vérifiez l’ordre avant de réessayer.')
    let failed = false
    try {
      for (const { entry, order } of changes) {
        const { id, title, description, price_cents, is_visible, customSection } = entry
        await api.update(id, {
          title,
          description,
          price_cents,
          is_visible,
          customSection,
          display_order: order,
        })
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
    if (editingItem.value?.id === item.id)
      editingItem.value = items.value?.find((i) => i.id === item.id) ?? item
    if (failed)
      throw new Error(
        'Le déplacement a pu être enregistré en partie. La liste a été relue. Vérifiez l’ordre puis réessayez.',
      )
    notice.value = `Position de « ${item.title} » enregistrée.`
  })
}

function removeItem(item: MenuItem) {
  if (offline.value || photoBusy.value) return
  void run(async () => {
    await verifyItem(item)
    await api.remove(item.id)
    items.value = items.value?.filter((existing) => existing.id !== item.id)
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
    // Other menu operations can reload or reorder the entire list.
    if (pending.size) await Promise.all(pending.values())
    await action()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Une erreur est survenue.'
  } finally {
    busy.value = false
  }
}

onActivated(() => {
  if (pending.size) return
  void run(async () => {
    await loadMenu()
    if (previewOpen.value) await loadPreview()
  })
})

let previewRequest = 0
async function loadPreview() {
  const request = ++previewRequest
  previewError.value = ''
  try {
    const published = await api.listPublic()
    if (request === previewRequest) publicItems.value = published
  } catch (cause) {
    if (request !== previewRequest) return
    previewError.value = cause instanceof Error ? cause.message : 'L’aperçu est indisponible.'
  }
}

function togglePreview() {
  if (busy.value) return
  previewOpen.value = !previewOpen.value
  if (previewOpen.value) void run(loadPreview)
  else {
    previewRequest++
    publicItems.value = undefined
  }
}

function refresh() {
  visibilityError.value = ''
  void run(async () => {
    await loadMenu()
    notice.value = 'Carte actualisée.'
    if (previewOpen.value) await loadPreview()
  })
}

let unconfirmedAdd = false
function resetForm() {
  unconfirmedAdd = false
  clearFields()
}

function editItem(item: MenuItem) {
  error.value = notice.value = ''
  return openFields(item)
}

async function reviewDeletion(item: MenuItem) {
  await editItem(item)
  deleteDish.value?.focus()
}

function cancelEdit() {
  resetForm()
  error.value = ''
  notice.value = ''
}

function saveItem() {
  if (!items.value || busy.value || photoBusy.value || offline.value) return
  const currentItems = items.value
  const original = editingItem.value
  void run(async () => {
    const input = dishInput(currentItems, customSection.value)
    const jpeg = await croppedJpeg()
    let item: MenuItem
    if (original) {
      const unchanged = sameDish(original, input)
      if (!unchanged || jpeg) await verifyItem(original)
      item = unchanged ? original : await api.update(original.id, input)
    } else {
      if (
        unconfirmedAdd &&
        !window.confirm('Avez-vous vérifié que le plat ne figure pas déjà dans la carte ?')
      )
        return
      try {
        item = await api.add(input)
      } catch (cause) {
        if (cause instanceof UnconfirmedWrite) unconfirmedAdd = true
        throw cause
      }
    }
    items.value = sortItems([...(items.value ?? []).filter((existing) => existing.id !== item.id), item])
    let reloadPhoto = false
    if (jpeg) {
      // Keep the saved ID so a retry never creates a second dish.
      editingItem.value = item
      try {
        const url = await api.uploadPhoto(item.id, jpeg)
        if (url && publishedPhoto({ ...item, photo_url: url })) {
          items.value = items.value.map((entry) =>
            entry.id === item.id ? { ...entry, photo_url: url } : entry,
          )
        } else reloadPhoto = true
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : ''
        throw new Error(
          'Plat enregistré. Envoi de la photo non confirmé. ' + detail + ' Réessayez avec Enregistrer.',
          { cause },
        )
      }
    }
    notice.value = `${original ? 'Modification enregistrée.' : 'Plat ajouté.'} ${item.is_visible ? 'Visible sur le site.' : 'Masqué sur le site.'}`
    dialog.value?.close()
    resetForm()
    if (reloadPhoto) {
      try {
        await loadMenu()
      } catch {
        notice.value = 'Photo envoyée. Actualisez la carte pour la voir.'
      }
    }
    if (previewOpen.value) await loadPreview()
  })
}

async function changeVisibility(item: MenuItem) {
  if (busy.value || offline.value || pending.has(item.id)) return
  await toggle(item)
  if (previewOpen.value && !pending.size && !busy.value) await loadPreview()
}
</script>
<template>
  <section class="admin">
    <div class="row">
      <h1>La carte</h1>
      <StaffButton variant="primary" :busy="busy" :disabled="!items || offline" @click="add"
        ><AppIcon name="plus" /> Ajouter</StaffButton
      >
    </div>
    <p v-if="items">
      {{ items.filter((i) => i.is_visible).length }} sur {{ items.length }} visibles sur le site
    </p>
    <p v-if="busy" role="status">Chargement…</p>
    <LoadingRows v-if="busy && !items" />
    <p v-if="notice" class="note" role="status">{{ notice }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="visibility-status" role="status">{{ confirmation }}</div>
    <div v-if="visibilityError" role="alert" class="visibility-error">
      {{ visibilityError }}
      <button class="plain" aria-label="Fermer le message" @click="visibilityError = ''">
        <AppIcon name="x" />
      </button>
    </div>
    <input v-model="search" type="search" aria-label="Rechercher un plat" placeholder="Rechercher un plat" />
    <div class="row filters">
      <select v-model="rubric" aria-label="Rubrique">
        <option value="">Toutes les rubriques</option>
        <option v-for="section in sectionOptions" :key="section.key" :value="section.key">
          {{ section.name }}
        </option>
        <option>À classer</option>
      </select>
      <select v-model="visibility" aria-label="Visibilité">
        <option value="all">Tous</option>
        <option value="visible">Visibles</option>
        <option value="hidden">Masqués</option>
      </select>
    </div>
    <div class="row menu-actions">
      <button class="plain" :disabled="busy || !items || offline" @click="openSectionDialog">
        Nouvelle rubrique
      </button>
      <button class="plain" :disabled="busy" @click="refresh">Actualiser</button>
      <button class="plain" :disabled="busy" :aria-expanded="previewOpen" @click="togglePreview">
        {{ previewOpen ? 'Fermer l’aperçu' : 'Aperçu public' }}
      </button>
    </div>
    <section v-if="previewOpen" class="note">
      <h2>Carte du site</h2>
      <p v-if="previewError" role="alert">{{ previewError }}</p>
      <LoadingRows v-else-if="!publicItems" />
      <p v-else-if="!publicItems.length">Aucun plat visible.</p>
      <section v-for="group in previewGroups" :key="group.id">
        <h3>{{ group.name }}</h3>
        <p v-for="i in group.dishes" :key="i.id">
          <img
            v-if="publishedPhoto(i)"
            class="preview"
            :src="publishedPhoto(i)"
            alt=""
            loading="lazy"
          /><strong>{{ i.title }}</strong> · {{ formatPrice.format(i.price_cents / 100)
          }}<small>{{ i.description }}</small>
        </p>
      </section>
    </section>
    <p v-if="items && !groups.length">
      {{ items.length ? 'Aucun plat ne correspond aux filtres.' : 'Ajoutez votre premier plat.' }}
    </p>
    <section v-for="group in groups" :key="group.id">
      <h3>{{ group.name }}</h3>
      <small v-if="!group.category">Touchez un plat pour choisir sa rubrique.</small>
      <div class="box">
        <div
          v-for="(item, index) in group.dishes"
          :key="item.id"
          class="row line"
          :class="{ saving: pending.has(item.id) }"
        >
          <button
            class="plain row grow dish"
            :disabled="busy || offline || pending.has(item.id)"
            :aria-label="'Modifier ' + item.title"
            @click="editItem(item)"
          >
            <img
              v-if="publishedPhoto(item)"
              :src="publishedPhoto(item)"
              alt=""
              loading="lazy"
              decoding="async"
            />
            <span v-else class="placeholder"><AppIcon name="image-plus" /></span>
            <span class="grow"
              >{{ item.title }}<small>{{ item.description }}</small
              >{{ formatPrice.format(item.price_cents / 100) }}</span
            >
          </button>
          <button
            class="plain toggle"
            role="switch"
            :aria-label="'Afficher ' + item.title + ' sur le site'"
            :aria-checked="pending.has(item.id) ? !item.is_visible : item.is_visible"
            :aria-busy="pending.has(item.id) || undefined"
            :aria-disabled="pending.has(item.id) || undefined"
            :disabled="busy || offline"
            @click="changeVisibility(item)"
          >
            <span></span>{{ pending.has(item.id) ? 'Envoi…' : item.is_visible ? 'Visible' : 'Masqué' }}
          </button>
          <DishActions
            :name="item.title"
            :disabled="busy || offline || pending.has(item.id)"
            :can-raise="!!group.category && canReorder && index > 0"
            :can-lower="!!group.category && canReorder && index < group.dishes.length - 1"
            @edit="editItem(item)"
            @move="move(item, $event)"
            @remove="reviewDeletion(item)"
          />
        </div>
      </div>
    </section>
    <StaffDialog ref="sectionDialog" title-id="section-title" title="Nouvelle rubrique" :busy="busy">
      <form @submit.prevent="saveSection">
        <label
          >Nom de la rubrique<input
            v-model="sectionName"
            :maxlength="sectionNameLimit"
            :disabled="busy"
            required
            autofocus
        /></label>
        <p v-if="error" role="alert">{{ error }}</p>
        <StaffButton variant="primary" wide type="submit" :busy="busy" :disabled="offline"
          >Créer la rubrique</StaffButton
        >
      </form>
    </StaffDialog>
    <StaffDialog
      ref="dialog"
      title-id="dish-title"
      :title="editingItem ? 'Modifier le plat' : 'Ajouter un plat'"
      :busy="busy || photoBusy"
      @close="resetForm"
    >
      <form @submit.prevent="saveItem">
        <fieldset :disabled="busy || photoBusy || offline">
          <label>Nom<input ref="nameInput" v-model="title" maxlength="150" required /></label>
          <label
            >Rubrique<select v-model="category" :required="!editingItem || !!categoryOf(editingItem)">
              <option value="" :disabled="!editingItem || !!categoryOf(editingItem)">
                {{ editingItem ? 'À classer' : 'Choisir une rubrique' }}
              </option>
              <option v-for="section in sectionOptions" :key="section.key" :value="section.key">
                {{ section.name }}
              </option>
            </select></label
          >
          <label>Prix (€)<input v-model="price" inputmode="decimal" required /></label>
          <label
            >Description<textarea
              v-model="description"
              :maxlength="customDescriptionLimit(customSection)"
              rows="2"
            ></textarea>
          </label>
          <label class="check"><input v-model="visible" type="checkbox" />Afficher le plat sur le site</label>
          <label
            >Prendre une photo<input type="file" accept="image/*" capture="environment" @change="choosePhoto"
          /></label>
          <label>Choisir dans la galerie<input type="file" accept="image/*" @change="choosePhoto" /></label>
          <small>Enregistrer envoie la photo recadrée et remplace la photo existante.</small>
          <p v-if="photoBusy" role="status">Préparation de la photo…</p>
          <div v-if="source" class="crop-controls">
            <small>Faites glisser la photo pour la cadrer ou utilisez les flèches du clavier.</small>
            <canvas
              ref="previewCanvas"
              class="crop-frame"
              tabindex="0"
              aria-label="Recadrer la photo avec les flèches"
              @pointerdown="startDrag"
              @pointermove="pan"
              @lostpointercapture="endDrag"
              @keydown.left.prevent="horizontal = clamp(horizontal + 5)"
              @keydown.right.prevent="horizontal = clamp(horizontal - 5)"
              @keydown.up.prevent="vertical = clamp(vertical + 5)"
              @keydown.down.prevent="vertical = clamp(vertical - 5)"
            />
            <label
              >Zoom · {{ Math.round(zoom * 100) }} %<input
                v-model.number="zoom"
                type="range"
                min="1"
                max="3"
                step=".05"
            /></label>
            <div class="crop-actions">
              <button type="button" @click="resetCrop">Réinitialiser</button>
              <button type="button" @click="cancelPhotoChoice">Annuler le choix</button>
            </div>
          </div>
          <template v-else-if="photo && editingItem">
            <img class="preview" :src="photo" alt="Photo actuelle du plat" />
            <HoldDelete
              label="Supprimer la photo"
              :question="
                'Supprimer définitivement la photo de « ' + editingItem.title + ' » ? Le plat sera conservé.'
              "
              @remove="removePhoto(editingItem)"
            />
          </template>
          <template v-if="editingItem && categoryOf(editingItem) && category === categoryOf(editingItem)">
            <h3>Ordre dans la rubrique</h3>
            <small>Le déplacement est enregistré immédiatement.</small>
            <div class="row order-actions">
              <button type="button" :disabled="position <= 0" @click="move(editingItem, -1)">↑ Monter</button>
              <span>{{ position + 1 }} / {{ groupItems.length }}</span>
              <button
                type="button"
                :disabled="position < 0 || position >= groupItems.length - 1"
                @click="move(editingItem, 1)"
              >
                ↓ Descendre
              </button>
            </div>
          </template>
          <p v-if="error" role="alert">{{ error }}</p>
          <p v-if="notice" role="status">{{ notice }}</p>
          <StaffButton variant="primary" wide type="submit">{{
            busy ? 'Enregistrement…' : 'Enregistrer'
          }}</StaffButton>
          <HoldDelete
            v-if="editingItem"
            ref="deleteDish"
            label="Supprimer le plat"
            :question="
              'Supprimer définitivement « ' +
              editingItem.title +
              ' » de la carte ? Pour le conserver, vous pouvez simplement le masquer.'
            "
            @remove="removeItem(editingItem)"
          />
        </fieldset>
      </form>
    </StaffDialog>
  </section>
</template>
<style scoped>
.admin .filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 7.5rem;
  margin: 0.6rem 0;
}
.admin .menu-actions {
  display: grid;
  grid-template-columns: auto auto auto;
}
@media (max-width: 379px) {
  .admin .filters {
    grid-template-columns: minmax(0, 1fr);
  }
  .admin .menu-actions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.25rem;
  }
  .menu-actions button:first-child {
    grid-column: 1 / -1;
  }
}
.admin .line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 4.5rem var(--control-height);
  column-gap: 4px;
}
.admin .dish {
  padding: 0;
  overflow-wrap: anywhere;
}
@media (max-width: 380px) {
  .admin .line {
    padding-inline: 6px;
  }
  .admin .dish {
    flex-wrap: wrap;
    gap: 6px;
  }
  .admin .dish .grow {
    min-width: min(100%, 5rem);
  }
}
.dish img,
.placeholder {
  flex: none;
  width: 54px;
  height: 58px;
  object-fit: cover;
  border-radius: 10px;
  background: var(--mint);
  display: grid;
  place-items: center;
}
.admin .toggle {
  /* Keep the same row height for Visible, Envoi… and Masqué across system fonts. */
  padding-inline: 0;
  white-space: nowrap;
  font-size: 0.8rem;
}
.admin .line.saving button {
  cursor: progress;
  opacity: 1;
}
.visibility-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.admin .visibility-error {
  position: fixed;
  z-index: 4;
  bottom: calc(76px + var(--safe-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: min(94%, 34rem);
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 3px 16px #38130c26;
}
.visibility-error button {
  flex: none;
  width: var(--control-height);
}
.toggle span {
  display: block;
  width: 44px;
  padding: 3px;
  border-radius: 20px;
  background: #657872;
  margin: 0 auto 0.25rem;
  transition: background var(--motion-fast);
}
.toggle span::before {
  content: '';
  display: block;
  width: 19px;
  height: 19px;
  background: white;
  border-radius: 100%;
  transition: transform var(--motion-slide) var(--motion-spring);
}
.toggle:active span::before {
  transform: scaleX(1.28) scaleY(0.88);
  transform-origin: left;
}
.toggle[aria-checked='true'] span {
  background: #13765d;
}
.toggle[aria-checked='true'] span::before {
  transform: translateX(19px);
}
.toggle[aria-checked='true']:active span::before {
  transform-origin: right;
  transform: translateX(19px) scaleX(1.28) scaleY(0.88);
}
.preview {
  display: block;
  width: 100%;
  max-height: 180px;
  object-fit: contain;
  margin: 1rem 0;
  border-radius: 0.4rem;
}
.crop-frame {
  display: block;
  width: 100%;
  aspect-ratio: 3/2;
  border-radius: 0.65rem;
  margin: 0.6rem 0;
  touch-action: none;
  cursor: grab;
}
.crop-frame:active {
  cursor: grabbing;
}
.crop-controls input[type='range'] {
  accent-color: var(--pine);
  border: none;
  margin: 0;
  padding: 0;
  min-height: var(--control-height);
}
.crop-controls label {
  margin: 0;
}
.crop-actions {
  display: flex;
  gap: 0.65rem;
  flex-wrap: wrap;
}
.crop-actions button {
  flex: 1 1 auto;
}
.admin .order-actions {
  margin-top: 0.65rem;
  gap: 0.4rem;
}
.order-actions span {
  flex: none;
  font-variant-numeric: tabular-nums;
}
.order-actions button {
  padding-inline: 0.45rem;
}
</style>
