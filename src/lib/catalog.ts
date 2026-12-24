import data from '../data/exercises.json'
import artIndex from '../data/art-index.json'

export type MuscleId =
  | 'chest'
  | 'shoulders'
  | 'biceps'
  | 'abdomen'
  | 'obliques'
  | 'quads'
  | 'forearm'
  | 'trapezius'
  | 'back'
  | 'lowerback'
  | 'triceps'
  | 'glutes'
  | 'hamstrings'
  | 'calves'

export type Mode = 'weight' | 'time' | 'cardio'

export interface Exercise {
  id: string
  name: string
  primary: MuscleId
  secondary: MuscleId[]
  equipment: string
  level: string
  art: string
  steps: string[]
  mode?: 'time' | 'cardio'
  kind?: string
  aliases?: string[]
}

export const MUSCLES: { id: MuscleId; label: string; view: 'front' | 'back' }[] = [
  { id: 'chest', label: 'Chest', view: 'front' },
  { id: 'shoulders', label: 'Shoulders', view: 'front' },
  { id: 'biceps', label: 'Biceps', view: 'front' },
  { id: 'abdomen', label: 'Abs', view: 'front' },
  { id: 'obliques', label: 'Obliques', view: 'front' },
  { id: 'quads', label: 'Quads', view: 'front' },
  { id: 'forearm', label: 'Forearms', view: 'front' },
  { id: 'trapezius', label: 'Traps', view: 'back' },
  { id: 'back', label: 'Back', view: 'back' },
  { id: 'lowerback', label: 'Lower back', view: 'back' },
  { id: 'triceps', label: 'Triceps', view: 'back' },
  { id: 'glutes', label: 'Glutes', view: 'back' },
  { id: 'hamstrings', label: 'Hamstrings', view: 'back' },
  { id: 'calves', label: 'Calves', view: 'back' },
]

export const muscleLabel = (id: string) => MUSCLES.find((m) => m.id === id)?.label ?? id

export const GROUPS: { id: string; label: string; muscles: MuscleId[] }[] = [
  { id: 'chest', label: 'Chest', muscles: ['chest'] },
  { id: 'back', label: 'Back', muscles: ['back', 'lowerback', 'trapezius'] },
  { id: 'legs', label: 'Legs', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { id: 'shoulders', label: 'Shoulders', muscles: ['shoulders'] },
  { id: 'arms', label: 'Arms', muscles: ['biceps', 'triceps', 'forearm'] },
  { id: 'core', label: 'Core', muscles: ['abdomen', 'obliques'] },
]

export const EQUIPMENT = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Band', 'Rings', 'Weighted', 'Other']

export const exercises = data.exercises as Exercise[]
const byId = new Map(exercises.map((e) => [e.id, e]))
const hasArt = new Set(artIndex as string[])

export const getExercise = (id: string) => byId.get(id)
export const modeOf = (e: Exercise | undefined): Mode => e?.mode ?? 'weight'
export const artOf = (e: Exercise | undefined) => (e && hasArt.has(e.art) ? e.art : null)

/** Catalogue order already puts the staple lifts first, so it doubles as a popularity rank. */
const rank = new Map(exercises.map((e, i) => [e.id, i]))

export function forMuscle(muscle: MuscleId, equipment?: Set<string>) {
  return exercises
    .filter((e) => e.primary === muscle && e.kind !== 'sport' && (!equipment || equipment.has(e.equipment)))
    .sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
}

export function search(query: string, filter: { group?: string; equipment?: string } = {}) {
  const q = query.trim().toLowerCase()
  const group = GROUPS.find((g) => g.id === filter.group)
  return exercises.filter((e) => {
    if (group && !group.muscles.includes(e.primary)) return false
    if (filter.equipment && e.equipment !== filter.equipment) return false
    if (!q) return true
    return (
      e.name.toLowerCase().includes(q) ||
      e.aliases?.some((a) => a.toLowerCase().includes(q)) ||
      muscleLabel(e.primary).toLowerCase().includes(q)
    )
  })
}

/** Suggest a session for the muscles someone tapped: a few staples per muscle, big ones first. */
export function suggest(muscles: MuscleId[], equipment?: Set<string>) {
  const per = muscles.length <= 2 ? 3 : muscles.length <= 4 ? 2 : 1
  const picked: Exercise[] = []
  for (const m of muscles) {
    const list = forMuscle(m, equipment).filter((e) => modeOf(e) === 'weight')
    // Mix equipment so a chest day isn't three barbell presses.
    const seen = new Set<string>()
    for (const e of list) {
      if (picked.length && picked.some((p) => p.art === e.art)) continue
      if (seen.has(e.equipment) && list.length > per * 2) continue
      seen.add(e.equipment)
      picked.push(e)
      if (picked.filter((p) => p.primary === m).length >= per) break
    }
  }
  return picked
}
