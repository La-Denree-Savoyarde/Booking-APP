import { request, ApiError, UnconfirmedWrite } from './bookingApi'
import {
  isMenuItem,
  parseMenu,
  listPublicMenu,
  type MenuItemInput,
  type MenuItem,
} from '../../../packages/shared/menuApi'
import { customSectionKey } from '../../../packages/shared/menuOrder'
import {
  readMenuSection,
  sectionRecordInput,
  sectionRecordName,
  writeMenuSection,
} from '../../../packages/shared/menuSections'
export type { MenuItem } from '../../../packages/shared/menuApi'

export function sameDish(a: MenuItemInput, b: MenuItemInput) {
  return (
    a.title === b.title &&
    a.price_cents === b.price_cents &&
    a.is_visible === b.is_visible &&
    a.display_order === b.display_order &&
    a.customSection === b.customSection &&
    (a.description ?? '') === (b.description ?? '')
  )
}

export function checkMenuItem(original: MenuItem, items: MenuItem[]) {
  const current = items.find((item) => item.id === original.id)
  if (!current || !sameDish(current, original) || (current.photo_url ?? '') !== (original.photo_url ?? '')) {
    throw new Error(
      'Ce plat a changé depuis l’ouverture de la fiche. Vérifiez la carte actualisée avant de continuer.',
    )
  }
  return current
}

export function createMenuApi() {
  async function menuRequest(path = '', method = 'GET', item?: MenuItemInput) {
    try {
      return await request<unknown>('/admin/menu' + path, method, item)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 400)
        throw new Error('Le serveur a refusé les données du plat.', { cause })
      throw cause
    }
  }

  async function write(path: string, method: string, item: MenuItemInput) {
    const result = await menuRequest(path, method, writeMenuSection(item))
    if (!isMenuItem(result)) throw new UnconfirmedWrite()
    return readMenuSection(result)
  }

  async function update(id: string, item: MenuItemInput) {
    const result = await write('/' + encodeURIComponent(id), 'PUT', item)
    if (result.id !== id) throw new Error('Le serveur a renvoyé un autre plat. Actualisez la carte.')
    return result
  }

  return {
    async list() {
      const items: MenuItem[] = []
      const sections = new Map<string, string>()
      for (const entry of parseMenu(await menuRequest())) {
        const name = sectionRecordName(entry)
        if (name) {
          sections.set(customSectionKey(name), name)
        } else {
          items.push(readMenuSection(entry))
        }
      }
      for (const { customSection } of items) {
        if (!customSection) continue
        const key = customSectionKey(customSection)
        if (!sections.has(key)) sections.set(key, customSection)
      }
      return { items, sections }
    },
    listPublic: listPublicMenu,
    add: (item: MenuItemInput) => write('', 'POST', item),
    async addSection(name: string) {
      const record = await write('', 'POST', sectionRecordInput(name))
      if (record.is_visible || sectionRecordName(record) !== name) {
        throw new Error('La rubrique n’a pas pu être confirmée. Actualisez la carte avant de réessayer.')
      }
    },
    removePhoto: (id: string) => request('/admin/menu/' + encodeURIComponent(id) + '/photo', 'DELETE'),
    async uploadPhoto(id: string, photo: Blob) {
      const form = new FormData()
      form.append('photo', photo, 'plat.jpg')
      const result = await request<{ photo_url?: string } | undefined>(
        '/admin/menu/' + encodeURIComponent(id) + '/photo',
        'POST',
        form,
      )
      return typeof result?.photo_url === 'string' ? result.photo_url : undefined
    },
    update,
    remove: (id: string) => menuRequest('/' + encodeURIComponent(id), 'DELETE'),
    setVisibility(item: MenuItem, visible: boolean) {
      const { id, title, description, price_cents, display_order, customSection } = item
      return update(id, {
        title,
        description,
        price_cents,
        display_order,
        customSection,
        is_visible: visible,
      })
    },
  }
}
