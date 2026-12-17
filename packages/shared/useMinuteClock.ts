import { onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue'

// Align ticks with the start of each minute, including after a hidden tab or KeepAlive pause.
export function useMinuteClock(initial = Date.now(), enabled = true) {
  const now = ref(new Date(initial))
  let timer: number
  function refreshClock() {
    now.value = new Date()
  }
  function tick() {
    window.clearTimeout(timer)
    if (document.hidden) return
    refreshClock()
    timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000))
  }
  function start() {
    document.addEventListener('visibilitychange', tick)
    tick()
  }
  function stop() {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', tick)
  }
  if (enabled) {
    onMounted(start)
    onActivated(start)
    onDeactivated(stop)
    onUnmounted(stop)
  }
  return { now, refreshClock }
}
