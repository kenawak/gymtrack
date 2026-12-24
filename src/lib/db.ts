import Dexie, { type EntityTable } from 'dexie'
import type { Activity, CoachGoal } from './coach-schema'

export type SetType = 'normal' | 'warmup' | 'drop' | 'failure'

export interface WorkSet {
  reps?: number
  kg?: number
  sec?: number
  km?: number
  done: boolean
  type?: SetType
}

export interface SessionExercise {
  key: string
  exId: string
  sets: WorkSet[]
  note?: string
  /** What the plan asks for, shown while training and used for progression. */
  target?: { reps?: number; repsMax?: number; sec?: number; rest?: number }
  /** Weight added since last time because every set hit the top of the range. */
  bump?: number
}

export interface Session {
  id: string
  name: string
  startedAt: number
  endedAt?: number
  routineId?: string
  exercises: SessionExercise[]
  note?: string
}

export interface RoutineItem {
  exId: string
  sets: number
  reps?: number
  /** Top of the rep range; reaching it on every set means add weight next time. */
  repsMax?: number
  sec?: number
  rest?: number
}

export interface Routine {
  id: string
  name: string
  color: string
  items: RoutineItem[]
  createdAt: number
  /** Set when this routine is a day of the active plan. */
  planId?: string
}

export interface Profile {
  name: string
  unit: 'kg' | 'lb'
  sex: 'male' | 'female'
  restSec: number
  weeklyGoal: number
  bodyweight?: number
  equipment: string[]
  createdAt: number
  // Filled in by the coach intake; used for meal targets and plan changes.
  goal?: CoachGoal
  heightCm?: number
  birthYear?: number
  activity?: Activity
  targetKg?: number
}

export interface Weight {
  id: string
  at: number
  kg: number
}

interface Kv {
  key: string
  value: unknown
}

export const db = new Dexie('gymtrack') as Dexie & {
  sessions: EntityTable<Session, 'id'>
  routines: EntityTable<Routine, 'id'>
  kv: EntityTable<Kv, 'key'>
  weights: EntityTable<Weight, 'id'>
}

db.version(1).stores({
  sessions: 'id, startedAt, routineId',
  routines: 'id, createdAt',
  kv: 'key',
})
db.version(2).stores({ weights: 'id, at' })

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export async function getKv<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return (row?.value as T) ?? fallback
}

export const setKv = (key: string, value: unknown) => db.kv.put({ key, value })

export const defaultProfile = (): Profile => ({
  name: '',
  unit: 'kg',
  sex: 'male',
  restSec: 90,
  weeklyGoal: 3,
  equipment: [],
  createdAt: Date.now(),
})

export async function finishedSessions() {
  const all = await db.sessions.orderBy('startedAt').toArray()
  return all.filter((s) => s.endedAt)
}

export const ROUTINE_COLORS = ['#d9a184', '#8fa377', '#7fa8c9', '#e0b15a', '#c98fa8', '#a89bd9']
