import { getExercise, modeOf, type MuscleId } from './catalog'
import type { Session, WorkSet } from './db'
import { dayKey, startOfDay, startOfWeek } from './format'

export const isWork = (s: WorkSet) => s.done && s.type !== 'warmup'
export const setVolume = (s: WorkSet) => (s.kg ?? 0) * (s.reps ?? 0)

/** Estimated one-rep max (Epley), trusted up to 12 reps. */
export function e1rm(kg?: number, reps?: number) {
  if (!kg || !reps) return 0
  return reps === 1 ? kg : kg * (1 + Math.min(reps, 12) / 30)
}

export function sessionTotals(s: Session) {
  let volume = 0
  let sets = 0
  let reps = 0
  let km = 0
  for (const e of s.exercises) {
    for (const x of e.sets) {
      if (!isWork(x)) continue
      sets++
      volume += setVolume(x)
      reps += x.reps ?? 0
      km += x.km ?? 0
    }
  }
  return { volume, sets, reps, km, ms: (s.endedAt ?? Date.now()) - s.startedAt }
}

/** Score that decides whether a set beats the previous best, by how the exercise is logged. */
export function setScore(exId: string, x: WorkSet) {
  const mode = modeOf(getExercise(exId))
  if (mode === 'time') return x.sec ?? 0
  if (mode === 'cardio') return x.km || (x.sec ?? 0) / 60
  return x.kg ? e1rm(x.kg, x.reps) : (x.reps ?? 0) / 100 // bodyweight: more reps wins
}

export interface Best {
  exId: string
  score: number
  set: WorkSet
  at: number
}

export interface Record {
  exId: string
  set: WorkSet
  score: number
  previous: number
}

/** Records beaten in `session`, given the best scores before it. */
export function recordsIn(session: Session, before: Map<string, Best>) {
  const out: Record[] = []
  for (const e of session.exercises) {
    let top: WorkSet | null = null
    let topScore = 0
    for (const x of e.sets) {
      if (!isWork(x)) continue
      const sc = setScore(e.exId, x)
      if (sc > topScore) {
        topScore = sc
        top = x
      }
    }
    const prev = before.get(e.exId)
    if (top && prev && topScore > prev.score + 1e-9) out.push({ exId: e.exId, set: top, score: topScore, previous: prev.score })
  }
  return out
}

export interface Stats {
  sessions: Session[]
  totalSessions: number
  totalVolume: number
  totalSets: number
  totalMs: number
  totalKm: number
  distinctExercises: number
  recordsBeaten: number
  heaviestSession: number
  earlySessions: number
  winterBest: number
  streak: number
  bestStreak: number
  thisWeek: number
  days: Map<string, { sets: number; volume: number }>
  bests: Map<string, Best>
  history: Map<string, { at: number; sessionId: string; sets: WorkSet[] }[]>
  weeks: { start: number; volume: number; sessions: number }[]
  muscles30: Map<MuscleId, number>
  xp: number
}

const DAY = 86400000

export function computeStats(input: Session[], now = Date.now()): Stats {
  const sessions = input.filter((s) => s.endedAt).sort((a, b) => a.startedAt - b.startedAt)
  const days = new Map<string, { sets: number; volume: number }>()
  const bests = new Map<string, Best>()
  const history = new Map<string, { at: number; sessionId: string; sets: WorkSet[] }[]>()
  const muscles30 = new Map<MuscleId, number>()
  const exIds = new Set<string>()
  const winter = new Map<number, number>()
  let totalVolume = 0
  let totalSets = 0
  let totalMs = 0
  let totalKm = 0
  let recordsBeaten = 0
  let heaviestSession = 0
  let earlySessions = 0
  let xp = 0

  for (const s of sessions) {
    const t = sessionTotals(s)
    totalVolume += t.volume
    totalSets += t.sets
    totalMs += Math.min(t.ms, 4 * 3600000)
    totalKm += t.km
    heaviestSession = Math.max(heaviestSession, t.volume)
    const hour = new Date(s.startedAt).getHours()
    if (hour >= 4 && hour < 7) earlySessions++
    const d = new Date(s.startedAt)
    const season = d.getMonth() === 11 && d.getDate() >= 20 ? d.getFullYear() : d.getMonth() === 0 && d.getDate() <= 6 ? d.getFullYear() - 1 : null
    if (season != null) winter.set(season, (winter.get(season) ?? 0) + 1)

    const day = days.get(dayKey(s.startedAt)) ?? { sets: 0, volume: 0 }
    day.sets += t.sets
    day.volume += t.volume
    days.set(dayKey(s.startedAt), day)

    const beaten = recordsIn(s, bests)
    recordsBeaten += beaten.length
    xp += 50 + t.sets * 5 + beaten.length * 100

    for (const e of s.exercises) {
      const work = e.sets.filter(isWork)
      if (!work.length) continue
      exIds.add(e.exId)
      const h = history.get(e.exId) ?? []
      h.push({ at: s.startedAt, sessionId: s.id, sets: work })
      history.set(e.exId, h)
      for (const x of work) {
        const sc = setScore(e.exId, x)
        const prev = bests.get(e.exId)
        if (!prev || sc > prev.score) bests.set(e.exId, { exId: e.exId, score: sc, set: x, at: s.startedAt })
      }
      if (now - s.startedAt < 30 * DAY) {
        const ex = getExercise(e.exId)
        if (ex) {
          muscles30.set(ex.primary, (muscles30.get(ex.primary) ?? 0) + work.length)
          for (const m of ex.secondary) muscles30.set(m, (muscles30.get(m) ?? 0) + work.length / 2)
        }
      }
    }
  }

  // Streak: training days in a row, where up to two rest days between them don't break it.
  const trainDays = [...new Set(sessions.map((s) => startOfDay(s.startedAt).getTime()))].sort((a, b) => a - b)
  let run = 0
  let bestStreak = 0
  for (let i = 0; i < trainDays.length; i++) {
    run = i > 0 && trainDays[i] - trainDays[i - 1] <= 3 * DAY ? run + 1 : 1
    bestStreak = Math.max(bestStreak, run)
  }
  const last = trainDays[trainDays.length - 1]
  const streak = last != null && startOfDay(now).getTime() - last <= 3 * DAY ? run : 0

  const weekStart = startOfWeek(now).getTime()
  const weeks = Array.from({ length: 12 }, (_, i) => ({ start: weekStart - (11 - i) * 7 * DAY, volume: 0, sessions: 0 }))
  for (const s of sessions) {
    const w = weeks.find((w) => s.startedAt >= w.start && s.startedAt < w.start + 7 * DAY)
    if (w) {
      w.sessions++
      w.volume += sessionTotals(s).volume
    }
  }

  return {
    sessions,
    totalSessions: sessions.length,
    totalVolume,
    totalSets,
    totalMs,
    totalKm,
    distinctExercises: exIds.size,
    recordsBeaten,
    heaviestSession,
    earlySessions,
    winterBest: Math.max(0, ...winter.values()),
    streak,
    bestStreak,
    thisWeek: weeks[11].sessions,
    days,
    bests,
    history,
    weeks,
    muscles30,
    xp,
  }
}

/** Each level asks for 100 XP more than the one before: 200, 300, 400… */
export function levelOf(xp: number) {
  let level = 1
  let need = 200
  let floor = 0
  while (xp >= floor + need) {
    floor += need
    level++
    need += 100
  }
  return { level, into: xp - floor, need, progress: (xp - floor) / need }
}

/** What the last time looked like, for the "last: 80 × 8" hint and to prefill sets. */
export function lastSets(stats: Stats | undefined, exId: string) {
  const h = stats?.history.get(exId)
  return h?.[h.length - 1]?.sets
}
