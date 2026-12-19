import { onScopeDispose, ref, shallowReactive, type Ref } from 'vue'
import { UnconfirmedWrite } from './bookingApi'
import { checkMenuItem, type createMenuApi, type MenuItem } from './menuApi'

export function useDishVisibility(api: ReturnType<typeof createMenuApi>, items: Ref<MenuItem[] | undefined>) {
  const pending = shallowReactive(new Map<string, Promise<void>>())
  const failure = ref('')
  const confirmation = ref('')
  let reading: ReturnType<typeof api.list> | undefined
  let disposed = false
  onScopeDispose(() => {
    disposed = true
  })

  // Only share a GET that is still in flight. A later write always requires a fresh check.
  function readForWrite() {
    reading ??= api.list().finally(() => {
      reading = undefined
    })
    return reading
  }

  function reconcile(id: string, snapshot: MenuItem[]) {
    const list = items.value
    const index = list?.findIndex((item) => item.id === id) ?? -1
    if (!list || index < 0) return
    const current = snapshot.find((item) => item.id === id)
    if (current) list[index] = current
    else list.splice(index, 1)
    return current
  }

  async function save(item: MenuItem) {
    const visible = !item.is_visible
    try {
      // PUT replaces the whole dish. Check for conflicts without replacing the displayed menu.
      const snapshot = await readForWrite()
      if (disposed) return
      let latest: MenuItem
      try {
        latest = checkMenuItem(item, snapshot.items)
      } catch (conflict) {
        reconcile(item.id, snapshot.items)
        throw conflict
      }
      const saved = await api.setVisibility(latest, visible)
      if (saved.is_visible !== visible) throw new UnconfirmedWrite()
      // Keep the row, its photo and filtered position until the server confirms the change.
      item.is_visible = visible
      confirmation.value = `« ${item.title} » est maintenant ${visible ? 'visible' : 'masqué'} sur le site.`
    } catch (cause) {
      if (cause instanceof UnconfirmedWrite && !disposed) {
        // A lost response can follow a successful write. Read once and never replay the PUT.
        const snapshot = await api.list().catch(() => undefined)
        if (snapshot && reconcile(item.id, snapshot.items)?.is_visible === visible) return
      }
      const reason = cause instanceof Error ? cause.message : 'Impossible de modifier la visibilité.'
      failure.value = `« ${item.title} » · ${reason}`
    } finally {
      pending.delete(item.id)
    }
  }

  function toggle(item: MenuItem) {
    const active = pending.get(item.id)
    if (active) return active
    failure.value = confirmation.value = ''
    const task = save(item)
    pending.set(item.id, task)
    return task
  }

  return { pending, failure, confirmation, toggle }
}
