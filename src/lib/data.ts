import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db, defaultProfile, getKv, setKv, uid, ROUTINE_COLORS, type Profile, type Routine, type Session, type Weight, type WorkSet } from './db'
import { getExercise, modeOf } from './catalog'
import { checkMedals } from './medals'
import { computeStats } from './stats'
import { tgFirstName } from './tg'
import type { Plan } from './plans'

export function useProfile() {
  return useLiveQuery(async () => ((await db.kv.get('profile'))?.value as Profile | undefined) ?? null)
}

export async function saveProfile(patch: Partial<Profile>) {
  const current = await getKv<Profile | null>('profile', null)
  await setKv('profile', { ...(current ?? defaultProfile()), ...patch })
}

export function useSessions() {
  return useLiveQuery(() => db.sessions.orderBy('startedAt').toArray())
}

export function useStats() {
  const sessions = useSessions()
  return useMemo(() => (sessions ? computeStats(sessions) : undefined), [sessions])
}

export function useRoutines() {
  return useLiveQuery(() => db.routines.orderBy('createdAt').toArray())
}

export function useWeights() {
  return useLiveQuery(() => db.weights.orderBy('at').toArray())
}

/** One weigh-in per day: logging again the same day replaces it. */
export async function logWeight(kg: number, at = Date.now()) {
  const day = new Date(at).toDateString()
  const same = (await db.weights.toArray()).find((w) => new Date(w.at).toDateString() === day)
  await db.weights.put({ id: same?.id ?? uid(), at, kg: Math.round(kg * 10) / 10 })
}

export function useEarned() {
  return useLiveQuery(() => getKv<Record<string, number>>('medals', {}))
}

// ---- Sample data, so a first look never lands on empty screens ----

const SAMPLE = 'sample-'

// [exercise id, sets, starting kg]; ids from the GymMane catalogue. Unknown ids are skipped.
const PPL: { name: string; color: string; items: [string, number, number][] }[] = [
  {
    name: 'Push',
    color: ROUTINE_COLORS[0],
    items: [['EIeI8Vf', 4, 70], ['ns0SIbU', 3, 24], ['3d7wHyd', 3, 18], ['DsgkuIt', 3, 10], ['rope-tricep-pushdown', 3, 25]],
  },
  {
    name: 'Pull',
    color: ROUTINE_COLORS[1],
    items: [['lBDjFxJ', 4, 0], ['eZyBC3j', 4, 60], ['RVwzP10', 3, 55], ['face-pull', 3, 20], ['slDvUAU', 3, 14]],
  },
  {
    name: 'Legs',
    color: ROUTINE_COLORS[2],
    items: [['qXTaZnJ', 4, 90], ['wQ2c4XD', 3, 80], ['7zdxRTl', 3, 140], ['C5jncD2', 3, 40], ['8ozhUIZ', 4, 60]],
  },
]

export async function loadSample() {
  const now = Date.now()
  const day = 86400000
  const routines: Routine[] = PPL.map((r, i) => ({
    id: `${SAMPLE}r${i}`,
    name: r.name,
    color: r.color,
    createdAt: now - 80 * day + i,
    items: r.items.filter(([id]) => getExercise(id)).map(([exId, sets]) => ({ exId, sets, reps: 8, repsMax: 12, rest: 90 })),
    planId: `${SAMPLE}plan`,
  }))
  const plan: Plan = {
    id: `${SAMPLE}plan`,
    name: 'Push Pull Legs',
    templateId: 'ppl',
    input: { goal: 'muscle', level: 'intermediate', where: 'gym', kit: [], days: 3, minutes: 60, focus: [] },
    weekdays: [0, 2, 4],
    dayIds: routines.map((r) => r.id),
    startedAt: now - 70 * day,
  }
  const sessions: Session[] = []
  // Ten weeks of push/pull/legs, three or four days a week, slowly getting stronger.
  let k = 0
  for (let d = 70; d >= 1; d--) {
    const date = new Date(now - d * day)
    const dow = date.getDay()
    if (![1, 2, 4, 6].includes(dow) || (dow === 6 && d % 14 < 7)) continue
    const r = PPL[k % 3]
    const weeks = (70 - d) / 7
    date.setHours(dow === 6 ? 10 : 18, 15 + (d % 4) * 7, 0, 0)
    const start = date.getTime()
    const exercises = r.items
      .filter(([id]) => getExercise(id))
      .map(([exId, setCount, base], j) => {
        const mode = modeOf(getExercise(exId))
        const kg = base ? Math.round((base * (1 + weeks * 0.025)) / 2.5) * 2.5 : undefined
        const sets: WorkSet[] = Array.from({ length: setCount }, (_, s) =>
          mode === 'time'
            ? { sec: 45 + weeks * 3, done: true }
            : { reps: Math.max(5, (kg ? 10 : 9) - s - (weeks > 6 && j === 0 ? 2 : 0) + Math.round(weeks / 4)), kg, done: true },
        )
        return { key: `${k}-${j}`, exId, sets }
      })
    sessions.push({ id: `${SAMPLE}${k}`, name: r.name, routineId: `${SAMPLE}r${k % 3}`, startedAt: start, endedAt: start + (52 + (d % 5) * 4) * 60000, exercises })
    k++
  }
  // A slow, slightly noisy gain from 78 kg, like real scale readings.
  const weights: Weight[] = Array.from({ length: 30 }, (_, i) => {
    const d = 70 - i * 2.4
    const morning = new Date(now - Math.max(1, Math.round(d)) * day)
    morning.setHours(7, 0, 0, 0)
    return { id: `${SAMPLE}w${i}`, at: morning.getTime(), kg: Math.round((78 + (70 - d) * 0.025 + Math.sin(i * 1.7) * 0.4) * 10) / 10 }
  })
  await db.transaction('rw', db.sessions, db.routines, db.kv, db.weights, async () => {
    await db.routines.bulkPut(routines)
    await db.sessions.bulkPut(sessions)
    await db.weights.bulkPut(weights)
    const p = await getKv<Profile | null>('profile', null)
    const body = { goal: 'muscle' as const, heightCm: 178, birthYear: new Date().getFullYear() - 27, activity: 'medium' as const }
    if (!p) await setKv('profile', { ...defaultProfile(), name: tgFirstName(), ...body })
    else if (!p.heightCm) await setKv('profile', { ...p, ...body })
    if (!(await getKv('plan', null))) await setKv('plan', plan)
    await setKv('sample', true)
  })
  await checkMedals()
}

export async function clearSample() {
  await db.transaction('rw', db.sessions, db.routines, db.kv, db.weights, async () => {
    await db.weights.where('id').startsWith(SAMPLE).delete()
    await db.sessions.where('id').startsWith(SAMPLE).delete()
    await db.routines.where('id').startsWith(SAMPLE).delete()
    if ((await getKv<Plan | null>('plan', null))?.id === `${SAMPLE}plan`) await setKv('plan', null)
    await setKv('sample', false)
    await setKv('medals', {})
  })
  await checkMedals()
}

export const useHasSample = () => useLiveQuery(() => getKv('sample', false))

// ---- Backup ----

export interface Backup {
  app: 'gymtrack'
  version: 1
  exportedAt: number
  profile: Profile | null
  sessions: Session[]
  routines: Routine[]
  medals: Record<string, number>
  plan?: Plan | null
  weights?: Weight[]
  meals?: unknown
  foodPrefs?: unknown
}

export async function makeBackup(): Promise<Backup> {
  const [profile, sessions, routines, medals, plan, weights, meals, foodPrefs] = await Promise.all([
    getKv<Profile | null>('profile', null),
    db.sessions.toArray(),
    db.routines.toArray(),
    getKv<Record<string, number>>('medals', {}),
    getKv<Plan | null>('plan', null),
    db.weights.toArray(),
    getKv('meals', null),
    getKv('foodPrefs', null),
  ])
  return { app: 'gymtrack', version: 1, exportedAt: Date.now(), profile, sessions: sessions.filter((s) => s.endedAt), routines, medals, plan, weights, meals, foodPrefs }
}

/** Merge a backup in: same ids are overwritten, nothing else is removed. */
export async function restoreBackup(raw: string) {
  const b = JSON.parse(raw) as Backup
  if (b.app !== 'gymtrack' || !Array.isArray(b.sessions)) throw new Error('This file is not a GymTrack backup')
  await db.transaction('rw', db.sessions, db.routines, db.kv, db.weights, async () => {
    await db.sessions.bulkPut(b.sessions)
    if (b.weights) await db.weights.bulkPut(b.weights)
    if (b.meals) await setKv('meals', b.meals)
    if (b.foodPrefs) await setKv('foodPrefs', b.foodPrefs)
    await db.routines.bulkPut(b.routines ?? [])
    if (b.profile) await setKv('profile', b.profile)
    if (b.plan) await setKv('plan', b.plan)
    const medals = await getKv<Record<string, number>>('medals', {})
    await setKv('medals', { ...b.medals, ...medals })
  })
  await checkMedals()
  return b.sessions.length
}

export async function eraseAll() {
  await db.transaction('rw', db.sessions, db.routines, db.kv, db.weights, async () => {
    await db.weights.clear()
    await db.sessions.clear()
    await db.routines.clear()
    await db.kv.clear()
  })
}
