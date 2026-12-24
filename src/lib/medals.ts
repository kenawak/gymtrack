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

// Our own names and lines for each medal.
const text: Record<string, { name: string; line: string }> = {
  firstStep: { name: 'Day one', line: 'You showed up. Everything starts here.' },
  firstWorkout: { name: 'First sweat', line: 'One workout logged. The hardest one is behind you.' },
  firstRoutine: { name: 'Game plan', line: 'You have a plan to come back to.' },
  firstRecord: { name: 'New best', line: 'You beat your own best on a lift.' },
  streak3: { name: 'Warming up', line: 'Three training days without falling off.' },
  streak7: { name: 'On a roll', line: 'Seven training days in a row.' },
  streak30: { name: 'Locked in', line: 'Thirty training days and still going.' },
  streak100: { name: 'Unbreakable', line: 'A hundred training days with no long breaks.' },
  streak365: { name: 'Year of iron', line: 'A full year of showing up.' },
  workouts10: { name: 'Ten down', line: 'Ten workouts logged.' },
  workouts50: { name: 'Fifty strong', line: 'Fifty workouts. This is a habit now.' },
  workouts100: { name: 'Centurion', line: 'A hundred workouts in the book.' },
  workouts365: { name: 'One a day', line: '365 workouts, one for every day of a year.' },
  workouts500: { name: 'Five hundred club', line: 'Five hundred workouts. Few get here.' },
  workouts1000: { name: 'Thousand club', line: 'A thousand workouts. Legendary.' },
  tonne1: { name: 'First tonne', line: '1,000 kg lifted across all your sets.' },
  tonnes10: { name: 'Ten tonnes', line: '10,000 kg moved. About a loaded truck.' },
  tonnes100: { name: 'Hundred tonnes', line: '100,000 kg lifted in total.' },
  tonnes1000: { name: 'Mountain mover', line: 'A million kilos. You moved a small mountain.' },
  sets100: { name: 'Hundred sets', line: 'A hundred working sets done.' },
  sets1000: { name: 'Thousand sets', line: 'A thousand working sets done.' },
  sets10000: { name: 'Ten thousand sets', line: 'Ten thousand sets. Absurd. Brilliant.' },
  hours10: { name: 'Ten hours', line: 'Ten hours of training logged.' },
  hours50: { name: 'Fifty hours', line: 'Fifty hours under the bar.' },
  hours100: { name: 'Hundred hours', line: 'A hundred hours of work.' },
  hours500: { name: 'Five hundred hours', line: 'Five hundred hours. That is mastery territory.' },
  km5: { name: 'First 5K', line: '5 km of cardio covered.' },
  km21: { name: 'Half marathon', line: '21 km covered in total.' },
  km42: { name: 'Marathon', line: "42 km. A marathon's worth." },
  km100: { name: 'Hundred K', line: '100 km on your feet, bike or rower.' },
  km250: { name: 'Long road', line: '250 km covered. Keep rolling.' },
  records100: { name: 'Record hunter', line: 'A hundred personal bests beaten.' },
  heavyDay: { name: 'Heavy day', line: '10,000 kg lifted in a single workout.' },
  earlyBird: { name: 'Early bird', line: '25 workouts started before 7am.' },
  exercises75: { name: 'Explorer', line: '75 different exercises tried.' },
  winter: { name: 'Holiday grind', line: 'Five workouts between Dec 20 and Jan 6.' },
}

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
    line: text[d.id]?.line ?? '',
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

/** Locked medals use the same art, greyed out with CSS (see MedalImg). */
export const medalSrc = (id: string) => `/badges/${id}.svg`
