import type { Profile } from './db'

const LB = 2.2046226218

export const toUnit = (kg: number, unit: Profile['unit']) => (unit === 'lb' ? kg * LB : kg)
export const fromUnit = (v: number, unit: Profile['unit']) => (unit === 'lb' ? v / LB : v)

/** A weight in the user's unit, without trailing zeros: 82.5, 80, 61.2. */
export function weight(kg: number | undefined, unit: Profile['unit']) {
  if (kg == null) return '–'
  const v = toUnit(kg, unit)
  return trim(Math.round(v * 2) / 2)
}

export const trim = (n: number, digits = 1) => String(Number(n.toFixed(digits)))

/** Big totals: 1 280 kg, 14.4 t, 1.2k sets. */
export function tonnage(kg: number, unit: Profile['unit']) {
  const v = toUnit(kg, unit)
  if (unit === 'kg' && v >= 1000) return { value: trim(v / 1000, v >= 100000 ? 0 : 1), unit: 't' }
  if (unit === 'lb' && v >= 10000) return { value: trim(v / 1000, 1), unit: 'k lb' }
  return { value: Math.round(v).toLocaleString('en'), unit }
}

export function compact(n: number) {
  if (n >= 10000) return `${trim(n / 1000, 0)}k`
  if (n >= 1000) return `${trim(n / 1000, 1)}k`
  return String(n)
}

export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export function duration(ms: number) {
  const m = Math.round(ms / 60000)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim()
}

export const seconds = (sec: number) => (sec >= 60 ? clock(sec * 1000) : `${sec}s`)

export const dayKey = (t: number | Date) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const startOfDay = (t: number | Date) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d
}

/** Monday-based week start. */
export const startOfWeek = (t: number | Date) => {
  const d = startOfDay(t)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

export const fmtDate = (t: number, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(t).toLocaleDateString('en', opts)

export function relativeDay(t: number) {
  const days = Math.round((startOfDay(Date.now()).getTime() - startOfDay(t).getTime()) / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return fmtDate(t, { weekday: 'long' })
  return fmtDate(t, { weekday: 'short', month: 'short', day: 'numeric' })
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
