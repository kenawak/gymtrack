// Talking to the AI coach from the app, plus the offline fallbacks when it can't be reached.
import { useLiveQuery } from 'dexie-react-hooks'
import { exercises, getExercise, modeOf } from './catalog'
import type { CoachRequest, CoachResponse, FoodPrefs, Intake, MealsOut, PlanOut, Targets } from './coach-schema'
import { getKv, setKv, type Routine } from './db'
import { buildPlan, MINUTES, type DraftDay, type Plan, type PlanInput } from './plans'
import { tg } from './tg'

export class CoachError extends Error {
  constructor(
    public kind: 'unavailable' | 'limit' | 'offline' | 'failed' | 'bad_request',
    message: string,
  ) {
    super(message)
  }
}

export async function callCoach(req: CoachRequest) {
  if (!navigator.onLine) throw new CoachError('offline', "You're offline. The coach needs a connection.")
  let res: Response
  try {
    res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-init-data': tg?.initData ?? '' },
      body: JSON.stringify(req),
    })
  } catch {
    throw new CoachError('offline', "Couldn't reach the coach. Check your connection.")
  }
  const data = (await res.json().catch(() => null)) as CoachResponse | null
  if (!data) throw new CoachError('unavailable', 'The coach is not available right now.')
  if (!data.ok) throw new CoachError(data.error, data.message)
  return data
}

// ---- Plans ----

export function planToDraft(p: PlanOut): { name: string; days: DraftDay[] } {
  return {
    name: p.name,
    days: p.days.map((d, i) => ({
      key: `ai${i}`,
      name: d.name,
      items: d.exercises.map((x) => ({
        exId: x.id,
        sets: x.sets,
        reps: x.repsMin || undefined,
        repsMax: x.repsMax || undefined,
        sec: x.seconds || undefined,
        rest: x.restSec,
      })),
    })),
  }
}

/** The active plan in the coach's format, so it can be revised. */
export function planAsCoachOut(plan: Plan, days: Routine[]): PlanOut {
  return {
    name: plan.name,
    summary: plan.coach?.summary ?? '',
    progression: plan.coach?.progression ?? '',
    reply: '',
    days: plan.dayIds
      .map((id) => days.find((d) => d.id === id))
      .filter((d): d is Routine => !!d)
      .map((d) => ({
        name: d.name,
        exercises: d.items.map((it) => ({
          id: it.exId,
          sets: it.sets,
          repsMin: it.reps ?? 0,
          repsMax: it.repsMax ?? it.reps ?? 0,
          seconds: it.sec ?? 0,
          restSec: it.rest ?? 90,
        })),
      })),
  }
}

/** The coach's goals mapped onto the rule-based planner's. */
export function intakeToInput(i: Intake): PlanInput {
  const minutes = MINUTES.reduce((best, m) => (Math.abs(m - i.minutes) < Math.abs(best - i.minutes) ? m : best), 45)
  return {
    goal: i.goal === 'strength' ? 'strength' : i.goal === 'lose' || i.goal === 'fit' ? 'fit' : 'muscle',
    level: i.level,
    where: i.where,
    kit: i.kit,
    days: Math.max(2, Math.min(6, i.weekdays.length)),
    minutes,
    focus: [],
  }
}

/** Without the AI: the rule-based plan, with the person's favourites swapped in where they fit. */
export function fallbackPlan(i: Intake): { name: string; days: DraftDay[] } {
  const draft = buildPlan(intakeToInput(i))
  for (const fav of i.favorites) {
    const f = getExercise(fav)
    if (!f || draft.days.some((d) => d.items.some((it) => it.exId === fav))) continue
    for (const d of draft.days) {
      const k = d.items.findIndex((it) => getExercise(it.exId)?.primary === f.primary && modeOf(getExercise(it.exId)) === modeOf(f))
      if (k >= 0) {
        d.items[k] = { ...d.items[k], exId: fav }
        break
      }
    }
  }
  return draft
}

// ---- Meals ----

export interface MealPlan {
  createdAt: number
  targets: Targets
  prefs: FoodPrefs
  out: MealsOut
}

export const useMealPlan = () => useLiveQuery(() => getKv<MealPlan | null>('meals', null))
export const useFoodPrefs = () => useLiveQuery(() => getKv<FoodPrefs | null>('foodPrefs', null))
export const saveMealPlan = (m: MealPlan | null) => setKv('meals', m)
export const saveFoodPrefs = (p: FoodPrefs) => setKv('foodPrefs', p)

export const mealTotals = (m: MealsOut['meals'][number] | MealsOut['meals']) => {
  const items = Array.isArray(m) ? m.flatMap((x) => x.items) : m.items
  return items.reduce((t, x) => ({ kcal: t.kcal + x.kcal, protein: t.protein + x.protein, carbs: t.carbs + x.carbs, fat: t.fat + x.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 })
}

/** Popular lifts offered as one-tap favourites in the intake. */
export const FAVORITE_SUGGESTIONS = [
  'Barbell Bench Press',
  'Dumbbell Incline Bench Press',
  'Barbell Full Squat',
  'Barbell Deadlift',
  'Pull-up',
  'Hip Thrust',
  'Cable Pulldown',
  'Leg Press',
  'Barbell Curl',
  'Dumbbell Lateral Raise',
  'Push-up',
  'Bulgarian Split Squat',
]
  .map((name) => exercises.find((e) => e.name === name)?.id)
  .filter((id): id is string => !!id)
