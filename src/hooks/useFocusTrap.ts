import { useEffect, type RefObject } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

function tabbables(root: HTMLElement) {
  // tabIndex === -1 is for programmatic focus only — never part of the Tab cycle.
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.tabIndex !== -1 && !el.hasAttribute('disabled'),
  )
}

/** Keep Tab inside an open dialog and restore focus when it closes. */
export function useFocusTrap(active: boolean, containerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!active) return
    const root = containerRef.current
    if (!root) return

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null

    if (!root.contains(document.activeElement)) {
      // Prefer an explicit start control; never rely on tabIndex=-1 nodes in the Tab order.
      const preferred =
        root.querySelector<HTMLElement>('[data-initial-focus]') ??
        tabbables(root).find((el) => el.tagName !== 'A') ??
        tabbables(root)[0]
      preferred?.focus({ preventScroll: true })
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const list = tabbables(root)
      if (list.length === 0) return
      const first = list[0]
      const last = list[list.length - 1]
      const current = document.activeElement
      if (event.shiftKey && (current === first || !root.contains(current))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && current === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [active, containerRef])
}
