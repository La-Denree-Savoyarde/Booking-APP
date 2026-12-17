import { computed, onBeforeUnmount, onDeactivated, onActivated, ref, watch } from 'vue'
import { createDayCache } from './dayCache'
import { bookingError } from './reservations'
import { useMinuteClock } from '../../../packages/shared/useMinuteClock'
import { monthStart, restaurantToday, shiftDay, shiftMonth, weekday } from '../../../packages/shared/dates'

export function useReservationCalendar() {
  const { now } = useMinuteClock()
  const today = ref(restaurantToday(now.value))
  const day = ref(today.value)
  const cache = createDayCache()
  const sync = computed(() => cache.entries.get(day.value)?.readAt)
  const online = ref(navigator.onLine)
  const foreground = ref(!document.hidden)
  const failure = ref('')
  const failedDays = ref(new Set<string>())
  const loading = ref(false)
  const revision = ref(0)
  const serviceMode = ref(false)
  const visible = ref(true)
  const monthly = ref(false)

  const week = computed(() => {
    const monday = shiftDay(day.value, -weekday(day.value))
    return Array.from({ length: 7 }, (_, index) => shiftDay(monday, index))
  })
  const firstOfMonth = computed(() => monthStart(day.value))
  const month = computed(() => {
    const end = shiftMonth(firstOfMonth.value, 1)
    const dates: string[] = []
    for (let date = firstOfMonth.value; date < end; date = shiftDay(date, 1)) dates.push(date)
    return dates
  })
  const dates = computed(() => (monthly.value ? month.value : week.value))

  let force = false
  function reload() {
    force = true
    revision.value++
  }
  watch(
    [day, monthly, revision, serviceMode, visible, foreground, online],
    async (_, __, cleanup) => {
      if (!visible.value || !foreground.value || !online.value || serviceMode.value) {
        cache.retain(
          serviceMode.value && visible.value && foreground.value && online.value ? [restaurantToday()] : [],
        )
        loading.value = false
        return
      }
      let active = true
      cleanup(() => {
        active = false
      })
      cache.retain(dates.value)
      const fresh = force
      // Resolve the selected day first, then progressively fill the nearest dates.
      const index = dates.value.indexOf(day.value)
      const queue = dates.value
        .map((date, i) => ({ date, distance: Math.abs(index - i) }))
        .filter(({ date }) => fresh || !cache.fresh(date))
        .sort((a, b) => a.distance - b.distance)
        .map(({ date }) => date)
      force = false
      loading.value = true
      failure.value = ''
      failedDays.value.clear()
      async function loadDays() {
        while (active && queue.length) {
          const date = queue.shift()!
          try {
            await cache.read(date, fresh)
          } catch (cause) {
            if (!active) return
            failedDays.value.add(date)
            failure.value = bookingError(cause)
            if (cause instanceof Error && 'status' in cause && [401, 403, 429].includes(Number(cause.status)))
              queue.length = 0
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, loadDays))
      if (active) loading.value = false
    },
    { immediate: true },
  )
  function resume() {
    foreground.value = !document.hidden
    online.value = navigator.onLine
    if (!visible.value || !foreground.value) return
    const current = restaurantToday()
    if (day.value === today.value) day.value = current
    today.value = current
    revision.value++
  }
  watch(now, (current) => {
    if (today.value !== restaurantToday(current)) resume()
  })
  function reconnect() {
    force = true
    resume()
  }
  function pause() {
    window.removeEventListener('online', reconnect)
    window.removeEventListener('offline', resume)
    document.removeEventListener('visibilitychange', resume)
  }
  onDeactivated(() => {
    pause()
    visible.value = false
    serviceMode.value = false
  })
  onBeforeUnmount(() => {
    pause()
    cache.clear()
  })
  onActivated(() => {
    visible.value = true
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', resume)
    document.addEventListener('visibilitychange', resume)
    resume()
  })
  return {
    now,
    day,
    today,
    cache,
    sync,
    online,
    failure,
    failedDays,
    loading,
    revision,
    serviceMode,
    monthly,
    dates,
    firstOfMonth,
    reload,
  }
}
