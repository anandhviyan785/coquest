import { useEffect } from 'react'
import { haptic } from './haptics'

/** A light tick on every button and link. Answers add their own stronger pattern on top. */
export function useTapHaptics(): void {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // Only real taps: the iPhone fallback works by clicking a hidden switch, which must not count.
      if (event.isTrusted && event.target instanceof Element && event.target.closest('button, a[href], [role="radio"], [role="switch"]')) haptic('tap')
    }
    // Capture phase, so an answer's own pattern comes after the tick and replaces it.
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}
