import { create } from 'zustand'
import { getExercise, modeOf } from './catalog'
import { db, getKv, setKv, uid, type RoutineItem, type Session, type SessionExercise, type WorkSet } from './db'

type Item = Pick<RoutineItem, 'exId'> & Partial<RoutineItem>
import { checkMedals, type MedalView } from './medals'
import { computeStats, isWork, recordsIn, sessionTotals, type Record } from './stats'
import { increment } from './plans'
import { confirmClose, haptic } from './tg'

export interface Rest {
  endsAt: number
  total: number
}

export interface Summary {
  session: Session
  records: Record[]
  medals: MedalView[]
  xp: number
}

interface Live {
  session: Session | null
  rest: Rest | null
  summary: Summary | null
  loaded: boolean
  load: () => Promise<void>
  start: (opts: { name: string; routineId?: string; items: Item[] }) => Promise<void>
  addExercises: (ids: string[]) => Promise<void>
  removeExercise: (key: string) => void
  replaceExercise: (key: string, exId: string) => Promise<void>
  moveExercise: (key: string, dir: -1 | 1) => void
  updateSet: (key: string, i: number, patch: Partial<WorkSet>) => void
  addSet: (key: string) => void
  removeSet: (key: string, i: number) => void
  toggleSet: (key: string, i: number, restSec: number) => void
  startRest: (sec: number) => void
  nudgeRest: (sec: number) => void
  endRest: () => void
  finish: () => Promise<Summary | null>
  discard: () => Promise<void>
  closeSummary: () => void
}

async function lastFor(exId: string): Promise<WorkSet[] | undefined> {
  const sessions = await db.sessions.orderBy('startedAt').reverse().toArray()
  for (const s of sessions) {
    if (!s.endedAt) continue
    const e = s.exercises.find((x) => x.exId === exId)
    const work = e?.sets.filter(isWork)
    if (work?.length) return work
  }
}

/**
 * New sets for an exercise: last time's numbers, else the plan's target, else a sane default.
 * Plans use double progression: once every set reaches the top of the rep range, the weight
 * goes up and the reps start again from the bottom.
 */
async function seed(exId: string, item?: Item): Promise<SessionExercise> {
  const mode = modeOf(getExercise(exId))
  const last = await lastFor(exId)
  const count = item?.sets ?? last?.length ?? (mode === 'cardio' ? 1 : 3)
  const topKg = Math.max(0, ...(last ?? []).map((x) => x.kg ?? 0))
  const earned = !!(item?.repsMax && last?.length && topKg > 0 && last.every((x) => (x.reps ?? 0) >= item.repsMax!))
  const bump = earned ? increment(exId) : undefined
  const sets: WorkSet[] = Array.from({ length: count }, (_, i) => {
    const prev = last?.[Math.min(i, (last?.length ?? 1) - 1)]
    if (mode === 'time') return { sec: prev?.sec ?? item?.sec ?? 30, done: false }
    if (mode === 'cardio') return { sec: prev?.sec ?? item?.sec ?? 1200, km: prev?.km, done: false }
    if (bump) return { reps: item?.reps ?? prev?.reps ?? 10, kg: topKg + bump, done: false }
    return { reps: prev?.reps ?? item?.reps ?? 10, kg: prev?.kg, done: false }
  })
  const target = item && (item.reps || item.sec || item.rest) ? { reps: item.reps, repsMax: item.repsMax, sec: item.sec, rest: item.rest } : undefined
  return { key: uid(), exId, sets, target, bump }
}

const persist = (session: Session | null, rest: Rest | null) => {
  void setKv('live', session)
  void setKv('rest', rest)
  confirmClose(!!session)
}

export const useLive = create<Live>((set, get) => {
  const edit = (fn: (s: Session) => Session) => {
    const s = get().session
    if (!s) return
    const next = fn(s)
    set({ session: next })
    persist(next, get().rest)
  }
  const editEx = (key: string, fn: (e: SessionExercise) => SessionExercise) =>
    edit((s) => ({ ...s, exercises: s.exercises.map((e) => (e.key === key ? fn(e) : e)) }))

  return {
    session: null,
    rest: null,
    summary: null,
    loaded: false,

    async load() {
      const [session, rest] = await Promise.all([getKv<Session | null>('live', null), getKv<Rest | null>('rest', null)])
      set({ session, rest: rest && rest.endsAt > Date.now() ? rest : null, loaded: true })
      confirmClose(!!session)
    },

    async start({ name, routineId, items }) {
      const exercises = await Promise.all(items.map((it) => seed(it.exId, it)))
      const session: Session = { id: uid(), name, routineId, startedAt: Date.now(), exercises }
      set({ session, rest: null })
      persist(session, null)
    },

    async addExercises(ids) {
      const added = await Promise.all(ids.map((id) => seed(id)))
      edit((s) => ({ ...s, exercises: [...s.exercises, ...added] }))
    },

    removeExercise: (key) => edit((s) => ({ ...s, exercises: s.exercises.filter((e) => e.key !== key) })),

    async replaceExercise(key, exId) {
      const fresh = await seed(exId)
      editEx(key, () => ({ ...fresh, key }))
    },

    moveExercise: (key, dir) =>
      edit((s) => {
        const list = [...s.exercises]
        const i = list.findIndex((e) => e.key === key)
        const j = i + dir
        if (i < 0 || j < 0 || j >= list.length) return s
        ;[list[i], list[j]] = [list[j], list[i]]
        return { ...s, exercises: list }
      }),

    updateSet: (key, i, patch) => editEx(key, (e) => ({ ...e, sets: e.sets.map((x, k) => (k === i ? { ...x, ...patch } : x)) })),

    addSet: (key) =>
      editEx(key, (e) => {
        const last = e.sets[e.sets.length - 1]
        return { ...e, sets: [...e.sets, last ? { ...last, done: false, type: undefined } : { reps: 10, done: false }] }
      }),

    removeSet: (key, i) => editEx(key, (e) => ({ ...e, sets: e.sets.filter((_, k) => k !== i) })),

    toggleSet(key, i, restSec) {
      const s = get().session
      const ex = s?.exercises.find((e) => e.key === key)
      if (!s || !ex) return
      const done = !ex.sets[i].done
      editEx(key, (e) => ({ ...e, sets: e.sets.map((x, k) => (k === i ? { ...x, done } : x)) }))
      if (!done) return
      haptic.success()
      const mode = modeOf(getExercise(ex.exId))
      const lastOfAll = s.exercises.every((e) => e.sets.every((x, k) => x.done || (e.key === key && k === i)))
      const rest = ex.target?.rest ?? restSec
      if (mode !== 'cardio' && !lastOfAll && rest > 0) get().startRest(rest)
    },

    startRest(sec) {
      const rest = { endsAt: Date.now() + sec * 1000, total: sec }
      set({ rest })
      persist(get().session, rest)
    },

    nudgeRest(sec) {
      const r = get().rest
      if (!r) return
      const rest = { endsAt: Math.max(Date.now() + 1000, r.endsAt + sec * 1000), total: Math.max(1, r.total + sec) }
      set({ rest })
      persist(get().session, rest)
    },

    endRest() {
      set({ rest: null })
      persist(get().session, null)
    },

    async finish() {
      const s = get().session
      if (!s) return null
      // Keep only what was actually done; drop exercises with nothing ticked.
      const exercises = s.exercises
        .map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) }))
        .filter((e) => e.sets.length)
      const session: Session = { ...s, exercises, endedAt: Date.now() }
      const before = computeStats(await db.sessions.toArray()).bests
      const records = exercises.length ? recordsIn(session, before) : []
      if (exercises.length) await db.sessions.put(session)
      set({ session: null, rest: null })
      persist(null, null)
      if (!exercises.length) return null
      const medals = await checkMedals()
      const t = sessionTotals(session)
      const summary = { session, records, medals, xp: 50 + t.sets * 5 + records.length * 100 }
      set({ summary })
      haptic.success()
      return summary
    },

    async discard() {
      set({ session: null, rest: null })
      persist(null, null)
    },

    closeSummary: () => set({ summary: null }),
  }
})
