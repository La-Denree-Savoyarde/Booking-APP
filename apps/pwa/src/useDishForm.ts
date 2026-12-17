import { nextTick, ref, shallowRef, type Ref } from 'vue'
import { categoryOf, nextOrder } from '../../../packages/shared/menuOrder'
import { publishedPhoto, type MenuItemInput } from '../../../packages/shared/menuApi'
import type StaffDialog from './components/StaffDialog.vue'
import type { MenuItem } from './menuApi'

export function useDishForm(photo: Ref<string>, clearPhoto: () => void) {
  const title = ref('')
  const description = ref('')
  const price = ref('')
  const visible = ref(false)
  const editingItem = shallowRef<MenuItem>()
  const nameInput = ref<HTMLInputElement>()
  const dialog = ref<InstanceType<typeof StaffDialog>>()
  const category = ref('')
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
    await nextTick()
    dialog.value?.showModal()
    nameInput.value?.focus()
  }

  function dishInput(items: MenuItem[], customSection?: string): MenuItemInput {
    // Parse decimal digits directly so rounding never changes the amount in cents.
    const amount = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(price.value.trim())
    const cents = amount ? Number(amount[1] + (amount[2] ?? '').padEnd(2, '0')) : NaN
    if (!title.value.trim() || !Number.isSafeInteger(cents)) {
      throw new Error('Indiquez un nom de plat et un prix positif ou nul à deux décimales au maximum.')
    }
    const original = editingItem.value
    const previous = original && categoryOf(original)
    if (!category.value && (!original || previous)) throw new Error('Choisissez une rubrique.')
    const order =
      category.value && category.value !== previous
        ? nextOrder(category.value, items)
        : original?.display_order
    return {
      title: title.value.trim(),
      description: description.value.trim(),
      price_cents: cents,
      is_visible: visible.value,
      display_order: order,
      customSection,
    }
  }
  return {
    title,
    description,
    price,
    visible,
    editingItem,
    nameInput,
    dialog,
    category,
    resetForm,
    editItem,
    dishInput,
  }
}
