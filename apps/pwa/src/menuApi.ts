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

export function createMenuApi(baseUrl: string, adminKey: string) {
  const root = baseUrl.replace(/\/+$/, '')

  async function request(path = '', method = 'GET', item?: MenuItemInput, publicMenu = false): Promise<unknown> {
    const headers = new Headers({ Accept: 'application/json' })
    if (!publicMenu) headers.set('X-Admin-Key', adminKey)
    if (item) headers.set('Content-Type', 'application/json')
    let response: Response
    try {
      response = await fetch(root + (publicMenu ? '/menu' : '/admin/menu' + path), {
        method,
        headers,
        body: item ? JSON.stringify(item) : undefined,
        cache: 'no-store',
        redirect: 'error',
        credentials: publicMenu ? 'omit' : 'same-origin',
      })
    } catch {
      throw new Error('L’API de la carte est inaccessible. Vérifiez la connexion puis réessayez.')
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(publicMenu ? 'Le serveur refuse l’accès à la carte publique.' : 'Accès à la carte refusé. Vérifiez la clé administrateur.')
    }
    if (response.status === 400) throw new Error('Le serveur a refusé les données du plat.')
    if (response.status === 404 && path) throw new Error('Ce plat est introuvable. Actualisez la carte.')
    if (!response.ok) throw new Error('Le serveur n’a pas pu traiter la demande.')

    try {
      return await response.json()
    } catch {
      throw new Error('La réponse de l’API de la carte est illisible.')
    }
  }

  async function write(path: string, method: string, item: MenuItemInput) {
    const result = await request(path, method, item)
    if (!isMenuItem(result)) throw new Error('Réponse du serveur inattendue. Actualisez la carte avant de réessayer.')
    return result
  }

  async function update(id: string, item: MenuItemInput) {
    const result = await write('/' + encodeURIComponent(id), 'PUT', item)
    if (result.id !== id) throw new Error('Le serveur a renvoyé un autre plat. Actualisez la carte.')
    return result
  }

  async function list(publicMenu = false): Promise<MenuItem[]> {
    const result = publicMenu ? await request('', 'GET', undefined, true) : await request()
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
    setVisibility(item: MenuItem, visible: boolean) {
      const { id, title, description, price_cents, display_order } = item
      return update(id, {
        title, description, price_cents, display_order, is_visible: visible,
      })
    },
  }
}
