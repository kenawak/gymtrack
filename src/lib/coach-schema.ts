// What the app sends the AI coach and what it gets back. Shared by the app and the server
// function, so both sides agree on the shape. Keep this file free of browser-only imports.
import { z } from 'zod'
import { exercises, modeOf, type Exercise } from './catalog'
import { fits, type Kit } from './fit'

export type CoachGoal = 'lose' | 'gain' | 'muscle' | 'strength' | 'fit'
export type Level = 'beginner' | 'intermediate' | 'advanced'
export type Activity = 'low' | 'medium' | 'high'

export interface Intake {
  goal: CoachGoal
  sex: 'male' | 'female'
  age: number
  heightCm: number
  weightKg: number
  targetKg?: number
  activity: Activity
  where: 'gym' | 'home'
  kit: Kit[]
  /** Monday = 0 */
  weekdays: number[]
  minutes: number
  level: Level
  /** Exercise ids the user likes and wants kept in. */
  favorites: string[]
  /** Free text: injuries, exercises they hate, anything else. */
  avoid: string
}

export interface FoodPrefs {
  diet: 'any' | 'vegetarian' | 'vegan' | 'fasting'
  cuisine: string
  mealsPerDay: number
  avoid: string
}

export interface Targets {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

// ---- Responses ----

export const PlanExercise = z.object({
  id: z.string().describe('Exercise id from the catalogue, exactly as written there'),
  sets: z.number().int(),
  repsMin: z.number().int().describe('Bottom of the rep range; 0 for timed or cardio work'),
  repsMax: z.number().int().describe('Top of the rep range; 0 for timed or cardio work'),
  seconds: z.number().int().describe('Seconds per set for timed holds, minutes×60 for cardio; 0 otherwise'),
  restSec: z.number().int(),
})

export const PlanOut = z.object({
  name: z.string().describe('Short plan name, 2–4 words'),
  summary: z.string().describe('One or two plain sentences on why this plan fits the person'),
  progression: z.string().describe('One sentence on how to progress week to week'),
  reply: z.string().describe('When revising: one or two sentences on what changed. Otherwise an empty string'),
  days: z.array(
    z.object({
      name: z.string().describe('Short day name such as "Upper A" or "Legs"'),
      exercises: z.array(PlanExercise),
    }),
  ),
})
export type PlanOut = z.infer<typeof PlanOut>

export const MealsOut = z.object({
  summary: z.string().describe('One sentence on how this day of eating serves the goal'),
  reply: z.string().describe('When revising: one sentence on what changed. Otherwise an empty string'),
  meals: z.array(
    z.object({
      name: z.string().describe('Breakfast, Lunch, Snack, Dinner…'),
      items: z.array(
        z.object({
          food: z.string(),
          amount: z.string().describe('Household or gram amount, e.g. "2 eggs" or "150 g"'),
          kcal: z.number(),
          protein: z.number(),
          carbs: z.number(),
          fat: z.number(),
        }),
      ),
    }),
  ),
  tips: z.array(z.string()).describe('Two or three short, practical tips'),
})
export type MealsOut = z.infer<typeof MealsOut>

// ---- Requests ----

export type CoachRequest =
  | { action: 'plan'; intake: Intake }
  | { action: 'revise'; intake: Intake; plan: PlanOut; message: string }
  | { action: 'meals'; intake: Intake; targets: Targets; prefs: FoodPrefs; current?: MealsOut; message?: string }

export type CoachResponse = { ok: true; plan?: PlanOut; meals?: MealsOut } | { ok: false; error: 'unavailable' | 'limit' | 'bad_request' | 'failed'; message: string }

// ---- Exercise availability, used by both the prompt and validation ----

const HOME_CARDIO = /walk|run|hike|jump rope|jumping jack|high knees|burpee|mountain climber|stair/i

/** Can this person do this exercise with their equipment? Cardio machines count at a gym. */
export function available(e: Exercise, i: Pick<Intake, 'where' | 'kit' | 'level'>) {
  if (modeOf(e) === 'cardio') return i.where === 'gym' || HOME_CARDIO.test(e.name)
  return fits(e, i)
}

/** One line per exercise the person can do. Short on purpose: it goes into every prompt. */
export function catalogFor(i: Pick<Intake, 'where' | 'kit' | 'level'>) {
  return exercises
    .filter((e) => available(e, i))
    .map((e) => `${e.id} | ${e.name} | ${e.primary} | ${e.equipment} | ${e.level}${e.mode ? ` | ${e.mode}` : ''}`)
    .join('\n')
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function describeIntake(i: Intake) {
  const fav = i.favorites.map((id) => exercises.find((e) => e.id === id)?.name).filter(Boolean)
  return [
    `Goal: ${{ lose: 'lose weight (fat)', gain: 'gain weight', muscle: 'build muscle (hypertrophy)', strength: 'get stronger', fit: 'general fitness' }[i.goal]}`,
    `Sex: ${i.sex}, age ${i.age}, ${i.heightCm} cm, ${i.weightKg} kg${i.targetKg ? `, target ${i.targetKg} kg` : ''}`,
    `Daily activity outside training: ${i.activity}`,
    `Experience: ${i.level}`,
    `Trains ${i.weekdays.length} days a week (${i.weekdays.map((d) => DAY_NAMES[d]).join(', ')}), about ${i.minutes} minutes per session`,
    i.where === 'gym' ? 'Trains at a full gym' : `Trains at home with: bodyweight${i.kit.length ? `, ${i.kit.join(', ')}` : ' only'}`,
    fav.length ? `Favourite exercises to keep in the plan: ${fav.join(', ')}` : 'No favourite exercises given',
    i.avoid.trim() ? `Avoid / injuries / notes from the person: "${i.avoid.trim().slice(0, 400)}"` : 'Nothing to avoid',
  ].join('\n')
}
