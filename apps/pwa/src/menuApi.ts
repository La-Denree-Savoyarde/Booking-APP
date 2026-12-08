import { request, ApiError } from './bookingApi'

export type MenuItemInput = {
  title: string
  price_cents: number
  is_visible: boolean
  description?: string
  display_order?: number
}

export type MenuItem = MenuItemInput & { id: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMenuItem(value: unknown): value is MenuItem {
  return isRecord(value)
    && typeof value.id === 'string' && value.id.length > 0
    && typeof value.title === 'string'
    && typeof value.price_cents === 'number'
    && Number.isSafeInteger(value.price_cents) && value.price_cents >= 0
    && typeof value.is_visible === 'boolean'
    && (value.description === undefined || typeof value.description === 'string')
    && (value.display_order === undefined || Number.isInteger(value.display_order))
}

export function createMenuApi() {
  async function menuRequest(path = '', method = 'GET', item?: MenuItemInput, publicMenu = false) {
    try {
      return await request<unknown>(publicMenu ? '/menu' : '/admin/menu' + path, method, item, publicMenu)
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

  async function list(publicMenu = false): Promise<MenuItem[]> {
    const result = await menuRequest('', 'GET', undefined, publicMenu)
    if (!isRecord(result)) throw new Error('Le serveur a renvoyé un format de carte inattendu.')

    const items = Object.values(result).flatMap((group: unknown) => {
      if (!Array.isArray(group) || !group.every(isMenuItem)) {
        throw new Error('Le serveur a renvoyé un format de carte inattendu.')
      }
      return group
    })
    if (new Set(items.map(item => item.id)).size !== items.length) {
      throw new Error('Le serveur a renvoyé plusieurs entrées pour un même plat.')
    }
    return items
  }

  return {
    list: () => list(),
    listPublic: () => list(true),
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
