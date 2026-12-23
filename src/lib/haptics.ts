/**
 * Small vibrations for taps and answers. Android browsers support navigator.vibrate. iPhones do not, but
 * recent iOS versions tick when a native switch control flips, so a hidden one is flipped instead (best effort:
 * where that is not supported, nothing happens). Learners can turn vibration off in Settings.
 */
const PREF_KEY = 'pyquest:v1:haptics'

export type Haptic = 'tap' | 'good' | 'bad' | 'big'

const PATTERN: Record<Haptic, number[]> = { tap: [8], good: [14, 50, 22], bad: [40, 40, 40], big: [20, 40, 20, 40, 60] }

export const hapticsOn = (): boolean => {
  try {
    return localStorage.getItem(PREF_KEY) !== 'off'
  } catch {
    return true
  }
}

export const setHaptics = (on: boolean): void => {
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off')
  } catch (err) {
    console.error('Could not save the vibration setting', err)
  }
}

let iosSwitch: HTMLLabelElement | null = null

const flipIosSwitch = (): void => {
  if (!iosSwitch) {
    const label = document.createElement('label')
    label.setAttribute('aria-hidden', 'true')
    label.style.display = 'none'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.tabIndex = -1
    input.setAttribute('switch', '')
    label.appendChild(input)
    document.body.appendChild(label)
    iosSwitch = label
  }
  iosSwitch.click()
}

/** Call from a tap or key handler: browsers only allow vibration right after the player does something. */
export const haptic = (kind: Haptic): void => {
  if (!hapticsOn()) return
  if (typeof navigator.vibrate === 'function') navigator.vibrate(PATTERN[kind])
  else if (navigator.maxTouchPoints > 0) flipIosSwitch()
}
