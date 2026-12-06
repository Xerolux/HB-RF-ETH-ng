/**
 * Close a hand-rolled dialog with the Escape key, the way BModal does.
 *
 * Usage:
 *   const open = ref(false)
 *   useEscapeToClose(open, close)
 *
 * The listener only exists while `open` is true, and is removed on unmount.
 */
import { onUnmounted, watch } from 'vue'

export function useEscapeToClose(open, close) {
  const onKeydown = (event) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    close()
  }

  watch(open, (value) => {
    if (value) window.addEventListener('keydown', onKeydown, true)
    else window.removeEventListener('keydown', onKeydown, true)
  }, { immediate: true })

  onUnmounted(() => window.removeEventListener('keydown', onKeydown, true))
}
