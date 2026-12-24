// Calorie and macro targets. Plain arithmetic, not AI: the numbers must be predictable and
// the same every time. The AI only turns them into meals.
import type { CoachGoal, Intake, Targets } from './coach-schema'

const ACTIVITY = { low: 1.4, medium: 1.55, high: 1.7 }

/** Mifflin–St Jeor resting energy, then activity, then the goal's surplus or deficit. */
export function targetsFor(i: Pick<Intake, 'sex' | 'age' | 'heightCm' | 'weightKg' | 'activity' | 'goal'>): Targets {
  const bmr = 10 * i.weightKg + 6.25 * i.heightCm - 5 * i.age + (i.sex === 'male' ? 5 : -161)
  const tdee = bmr * ACTIVITY[i.activity]
  const adjust: Record<CoachGoal, number> = { lose: -0.2, gain: 0.12, muscle: 0.06, strength: 0.05, fit: 0 }
  let kcal = tdee * (1 + adjust[i.goal])
  if (i.goal === 'lose') kcal = Math.max(kcal, tdee - 750, i.sex === 'male' ? 1500 : 1200)
  kcal = Math.round(kcal / 10) * 10
  const proteinPerKg = i.goal === 'lose' ? 2.2 : i.goal === 'fit' ? 1.6 : 2.0
  const protein = Math.round(i.weightKg * proteinPerKg)
  const fat = Math.round(Math.max(0.7 * i.weightKg, (kcal * 0.27) / 9))
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  return { kcal, protein, carbs, fat }
}

/** Expected weekly change for the goal, in kg (negative = losing). */
export const weeklyPace = (goal: CoachGoal, weightKg: number) =>
  goal === 'lose' ? -weightKg * 0.006 : goal === 'gain' ? weightKg * 0.004 : goal === 'muscle' ? weightKg * 0.002 : 0
