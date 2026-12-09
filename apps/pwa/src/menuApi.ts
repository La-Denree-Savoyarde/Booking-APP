import { request, ApiError } from './bookingApi'
import { isMenuItem, parseMenu, listPublicMenu, type MenuItemInput, type MenuItem } from '../../../packages/shared/menuApi'
export type { MenuItemInput, MenuItem } from '../../../packages/shared/menuApi'

export function createMenuApi() {
  async function menuRequest(path = '', method = 'GET', item?: MenuItemInput) {
    try {
      return await request<unknown>('/admin/menu' + path, method, item)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 400) throw new Error('Le serveur a refusé les données du plat.')
      throw cause
    }
  }

  async function write(path: string, method: string, item: MenuItemInput) {
    const result = await menuRequest(path, method, item)
    if (!isMenuItem(result)) throw new Error('Réponse du serveur inattendue. Actualisez la carte avant de réessayer.')
    return result
  }

  async function update(id: string, item: MenuItemInput) {
    const result = await write('/' + encodeURIComponent(id), 'PUT', item)
    if (result.id !== id) throw new Error('Le serveur a renvoyé un autre plat. Actualisez la carte.')
    return result
  }

  return {
    list: async () => parseMenu(await menuRequest()),
    listPublic: listPublicMenu,
    add: (item: MenuItemInput) => write('', 'POST', item),
    update,
    remove: (id: string) => menuRequest('/' + encodeURIComponent(id), 'DELETE'),
    setVisibility(item: MenuItem, visible: boolean) {
      const { id, title, description, price_cents, display_order } = item
      return update(id, {
        title, description, price_cents, display_order, is_visible: visible,
      })
    },
  }
}
