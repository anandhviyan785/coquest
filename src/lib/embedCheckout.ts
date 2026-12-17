/**
 * Opens Polar checkout as a pop-up over CoQuest instead of a separate page. The package loads only
 * when someone buys, so it adds nothing to the first page load.
 */

/** How long Polar gets to show the checkout before CoQuest sends the buyer to Polar's page instead. */
const LOAD_TIMEOUT_MS = 15000

export type EmbedOutcome =
  | { kind: 'paid'; returnPath: string } // payment done: show this CoQuest path (it carries ?checkout_id)
  | { kind: 'closed' } // the buyer closed the pop-up
  | { kind: 'unavailable' } // the pop-up could not load: open Polar's page instead

/** "/plans?checkout_id=…" from Polar's success URL, when it points back at this site; null otherwise. */
export const returnPathOf = (successURL: string, origin: string): string | null => {
  try {
    const url = new URL(successURL)
    return url.origin === origin ? `${url.pathname}${url.search}` : null
  } catch {
    return null
  }
}

/** Removes what Polar's script adds to the page: the checkout frame, its spinner and the scroll lock. */
const removeOverlay = () => {
  document.querySelectorAll('iframe[src*="polar.sh"]').forEach((frame) => frame.remove())
  document.querySelectorAll('.polar-loader-spinner').forEach((spinner) => spinner.parentElement?.remove())
  document.body.classList.remove('polar-no-scroll')
}

const timeout = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))

/** Shows the checkout pop-up and resolves once the buyer has paid, closed it, or it failed to load. */
export async function openEmbeddedCheckout(url: string): Promise<EmbedOutcome> {
  try {
    const { PolarEmbedCheckout } = await import('@polar-sh/checkout/embed')
    const opening = PolarEmbedCheckout.create(url, { theme: 'dark' })
    const checkout = await Promise.race([opening, timeout(LOAD_TIMEOUT_MS)])
    if (!checkout) {
      // Never loaded (for example the site is not on Polar's embed list): remove the empty overlay.
      void opening.then((late) => late.close()).catch(() => undefined)
      removeOverlay()
      console.warn('Polar checkout did not load in the pop-up; opening its page instead')
      return { kind: 'unavailable' }
    }
    return await new Promise<EmbedOutcome>((resolve) => {
      checkout.addEventListener('success', (event) => {
        const path = returnPathOf(event.detail.successURL, window.location.origin)
        if (!path) return resolve({ kind: 'paid', returnPath: '/plans' })
        event.preventDefault() // stay in the app instead of reloading the page
        checkout.close()
        resolve({ kind: 'paid', returnPath: path })
      })
      checkout.addEventListener('close', () => resolve({ kind: 'closed' }))
    })
  } catch (err) {
    console.warn('Could not open the Polar checkout pop-up', err)
    return { kind: 'unavailable' }
  }
}
