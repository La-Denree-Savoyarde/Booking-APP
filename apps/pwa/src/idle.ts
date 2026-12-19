// Defer optional work until the browser has time to paint the current screen.
export function whenIdle(task: () => void) {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(task, { timeout: 1500 })
    return () => window.cancelIdleCallback(id)
  }
  const timer = window.setTimeout(task, 250)
  return () => window.clearTimeout(timer)
}
