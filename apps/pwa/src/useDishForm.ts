import { nextTick, ref, shallowRef, type Ref } from 'vue'
import { categoryOf } from '../../../packages/shared/menuOrder'
import { publishedPhoto } from '../../../packages/shared/menuApi'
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
  return { title, description, price, visible, editingItem, nameInput, dialog, category, resetForm, editItem }
}
