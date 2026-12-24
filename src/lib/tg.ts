// Telegram Mini App glue. Everything here is a no-op in a normal browser or installed PWA.
import type { WebApp } from 'telegram-web-app'

const SCRIPT = 'https://telegram.org/js/telegram-web-app.js?59'
const BG = '#0A0908'

export let tg: WebApp | null = null

const launchedFromTelegram = () =>
  location.hash.includes('tgWebApp') || !!sessionStorage.getItem('__telegram__initParams')

function loadScript(src: string, timeout = 4000) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.async = true
    const timer = setTimeout(() => reject(new Error('timeout')), timeout)
    s.onload = () => {
      clearTimeout(timer)
      resolve()
    }
    s.onerror = () => {
      clearTimeout(timer)
      reject(new Error('failed'))
    }
    document.head.appendChild(s)
  })
}

function applySafeArea(w: WebApp) {
  const top = (w.safeAreaInset?.top ?? 0) + (w.contentSafeAreaInset?.top ?? 0)
  const bottom = (w.safeAreaInset?.bottom ?? 0) + (w.contentSafeAreaInset?.bottom ?? 0)
  document.documentElement.style.setProperty('--tg-top', `${top}px`)
  document.documentElement.style.setProperty('--tg-bottom', `${bottom}px`)
}

export async function initTelegram() {
  if (!launchedFromTelegram()) return false
  try {
    await loadScript(SCRIPT)
  } catch {
    return false
  }
  const w = window.Telegram?.WebApp
  if (!w?.initData) return false
  tg = w
  w.ready()
  w.expand()
  if (w.isVersionAtLeast('7.7')) w.disableVerticalSwipes()
  if (w.isVersionAtLeast('6.1')) {
    w.setHeaderColor(BG)
    w.setBackgroundColor(BG)
  }
  if (w.isVersionAtLeast('7.10')) w.setBottomBarColor(BG)
  if (w.isVersionAtLeast('8.0')) {
    applySafeArea(w)
    w.onEvent('safeAreaChanged', () => applySafeArea(w))
    w.onEvent('contentSafeAreaChanged', () => applySafeArea(w))
  }
  document.documentElement.dataset.telegram = 'true'
  return true
}

export const tgFirstName = () => tg?.initDataUnsafe?.user?.first_name ?? ''

const vibrate = (ms: number | number[]) => {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* not supported */
  }
}

export const haptic = {
  tap() {
    if (tg?.isVersionAtLeast('6.1')) tg.HapticFeedback.impactOccurred('light')
  },
  select() {
    if (tg?.isVersionAtLeast('6.1')) tg.HapticFeedback.selectionChanged()
  },
  success() {
    if (tg?.isVersionAtLeast('6.1')) tg.HapticFeedback.notificationOccurred('success')
    else vibrate(30)
  },
  alarm() {
    if (tg?.isVersionAtLeast('6.1')) tg.HapticFeedback.notificationOccurred('warning')
    vibrate([200, 100, 200])
  },
}

/** Show Telegram's back button while `active`, calling `onBack` when it is tapped. */
export function bindBackButton(active: boolean, onBack: () => void) {
  if (!tg?.isVersionAtLeast('6.1')) return () => {}
  const bb = tg.BackButton
  if (active) {
    bb.show()
    bb.onClick(onBack)
  } else bb.hide()
  return () => bb.offClick(onBack)
}

export function confirmClose(on: boolean) {
  if (!tg?.isVersionAtLeast('6.2')) return
  if (on) tg.enableClosingConfirmation()
  else tg.disableClosingConfirmation()
}
