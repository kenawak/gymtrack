import meta from '../data/medals.json'
import { db, getKv, setKv } from './db'
import { computeStats, type Stats } from './stats'

export interface MedalCtx {
  routines: number
  onboarded: boolean
  now: number
}

interface MedalDef {
  id: string
  goal: number
  value: (st: Stats, ctx: MedalCtx) => number
  unit?: string
}

const n = (st: Stats) => st.totalSessions
const kg = (st: Stats) => Math.round(st.totalVolume)
const sets = (st: Stats) => st.totalSets
const hours = (st: Stats) => Math.floor(st.totalMs / 3600000)
const streak = (st: Stats) => st.bestStreak
const km = (st: Stats) => Math.floor(st.totalKm)

// Goals follow GymMane's. Nutrition medals are left out until there is nutrition logging.
const DEFS: MedalDef[] = [
  { id: 'firstStep', goal: 1, value: (_, c) => (c.onboarded ? 1 : 0) },
  { id: 'firstWorkout', goal: 1, value: n },
  { id: 'firstRoutine', goal: 1, value: (_, c) => c.routines },
  { id: 'firstRecord', goal: 1, value: (st) => st.recordsBeaten },
  { id: 'streak3', goal: 3, value: streak, unit: 'days' },
  { id: 'streak7', goal: 7, value: streak, unit: 'days' },
  { id: 'workouts10', goal: 10, value: n, unit: 'workouts' },
  { id: 'tonne1', goal: 1000, value: kg, unit: 'kg' },
  { id: 'sets100', goal: 100, value: sets, unit: 'sets' },
  { id: 'hours10', goal: 10, value: hours, unit: 'h' },
  { id: 'workouts50', goal: 50, value: n, unit: 'workouts' },
  { id: 'tonnes10', goal: 10000, value: kg, unit: 'kg' },
  { id: 'hours50', goal: 50, value: hours, unit: 'h' },
  { id: 'streak30', goal: 30, value: streak, unit: 'days' },
  { id: 'sets1000', goal: 1000, value: sets, unit: 'sets' },
  { id: 'workouts100', goal: 100, value: n, unit: 'workouts' },
  { id: 'hours100', goal: 100, value: hours, unit: 'h' },
  { id: 'streak100', goal: 100, value: streak, unit: 'days' },
  { id: 'tonnes100', goal: 100000, value: kg, unit: 'kg' },
  { id: 'workouts365', goal: 365, value: n, unit: 'workouts' },
  { id: 'km5', goal: 5, value: km, unit: 'km' },
  { id: 'km21', goal: 21, value: km, unit: 'km' },
  { id: 'km42', goal: 42, value: km, unit: 'km' },
  { id: 'km100', goal: 100, value: km, unit: 'km' },
  { id: 'km250', goal: 250, value: km, unit: 'km' },
  { id: 'streak365', goal: 365, value: streak, unit: 'days' },
  { id: 'workouts500', goal: 500, value: n, unit: 'workouts' },
  { id: 'workouts1000', goal: 1000, value: n, unit: 'workouts' },
  { id: 'tonnes1000', goal: 1000000, value: kg, unit: 'kg' },
  { id: 'hours500', goal: 500, value: hours, unit: 'h' },
  { id: 'records100', goal: 100, value: (st) => st.recordsBeaten, unit: 'records' },
  { id: 'heavyDay', goal: 10000, value: (st) => Math.round(st.heaviestSession), unit: 'kg in one day' },
  { id: 'earlyBird', goal: 25, value: (st) => st.earlySessions, unit: 'before 7am' },
  { id: 'exercises75', goal: 75, value: (st) => st.distinctExercises, unit: 'exercises' },
  { id: 'sets10000', goal: 10000, value: sets, unit: 'sets' },
  { id: 'winter', goal: 5, value: (st) => st.winterBest, unit: 'holiday workouts' },
]

export const MEDAL_COUNT = DEFS.length

const text = meta.medals as Record<string, { name: string; line: string }>

export interface MedalView {
  id: string
  name: string
  line: string
  goal: number
  value: number
  unit?: string
  earnedAt?: number
}

const inWinter = (t: number) => {
  const d = new Date(t)
  return (d.getMonth() === 11 && d.getDate() >= 20) || (d.getMonth() === 0 && d.getDate() <= 6)
}

export function medalViews(st: Stats, ctx: MedalCtx, earned: Record<string, number>): MedalView[] {
  return DEFS.filter((d) => d.id !== 'winter' || earned.winter || inWinter(ctx.now)).map((d) => ({
    id: d.id,
    name: text[d.id]?.name ?? d.id,
    // GymMane's lines mention the app by name in one place; keep ours neutral.
    line: (text[d.id]?.line ?? '').replace('Welcome to GymMane.', 'Welcome in.'),
    goal: d.goal,
    value: Math.min(d.value(st, ctx), d.goal),
    unit: d.unit,
    earnedAt: earned[d.id],
  }))
}

/** Award anything newly reached and return it, so the caller can celebrate. */
export async function checkMedals(): Promise<MedalView[]> {
  const [sessions, routines, profile, earned] = await Promise.all([
    db.sessions.toArray(),
    db.routines.count(),
    db.kv.get('profile'),
    getKv<Record<string, number>>('medals', {}),
  ])
  const now = Date.now()
  const views = medalViews(computeStats(sessions, now), { routines, onboarded: !!profile, now }, earned)
  const fresh = views.filter((m) => !m.earnedAt && m.value >= m.goal)
  if (!fresh.length) return []
  for (const m of fresh) earned[m.id] = now
  await setKv('medals', earned)
  return fresh.map((m) => ({ ...m, earnedAt: now }))
}

export const medalSrc = (id: string, on = true) => `/medals/${id}${on ? '' : '_off'}.webp`
