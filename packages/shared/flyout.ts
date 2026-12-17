// Native details keeps the menu operable during prerender and on older browsers.
const listeners = new WeakMap<HTMLDetailsElement, AbortController>()
export const vFlyout = {
  mounted(root: HTMLDetailsElement) {
    const panel = root.querySelector('div')!
    const trigger = root.querySelector('summary')!
    const controller = new AbortController()
    listeners.set(root, controller)
    const options = { signal: controller.signal }
    const native = typeof panel.showPopover === 'function'
    const close = () => {
      root.open = false
    }
    function position() {
      if (!root.open || !native) return
      const anchor = trigger.getBoundingClientRect()
      panel.style.top = anchor.bottom + 4 + 'px'
      panel.style.right = document.documentElement.clientWidth - anchor.right + 'px'
    }
    if (native) {
      panel.popover = 'auto'
      panel.addEventListener(
        'toggle',
        () => {
          if (!panel.matches(':popover-open')) close()
        },
        options,
      )
      root.addEventListener(
        'toggle',
        () => {
          if (root.open) {
            position()
            panel.showPopover()
          } else if (panel.matches(':popover-open')) panel.hidePopover()
        },
        options,
      )
      window.addEventListener('resize', position, options)
    } else {
      document.addEventListener(
        'click',
        (e) => {
          if (!root.contains(e.target as Node)) close()
        },
        options,
      )
    }
    document.addEventListener(
      'keydown',
      (e) => {
        if (root.open && e.key === 'Escape') {
          close()
          trigger.focus()
        }
      },
      options,
    )
    panel.addEventListener(
      'click',
      (e) => {
        if ((e.target as Element).closest('a')) close()
      },
      options,
    )
  },
  unmounted(root: HTMLDetailsElement) {
    listeners.get(root)?.abort()
  },
}
