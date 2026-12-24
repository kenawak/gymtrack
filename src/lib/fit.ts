import type { Exercise } from './catalog'

/** Home kit. Bodyweight is always available. */
export type Kit = 'Dumbbell' | 'Band' | 'Kettlebell' | 'bar' | 'bench'

// Things an exercise quietly assumes you have at home. A chair covers bench dips and incline push-ups.
const NEEDS_BAR = /pull-?up|chin-?up|hang|lever|muscle-up|toes to bar|skin the cat|human flag|inverted row|knee raise|leg raise.*hanging|triceps dip|chest dip|parallel bar/i
const needsBench = (e: Exercise) =>
  e.equipment === 'Bodyweight' ? /bench(?! dip)/i.test(e.name) : /bench|incline|decline|preacher|hip thrust/i.test(e.name)

export function fits(e: Exercise, input: { where: 'gym' | 'home'; kit: Kit[]; level: 'beginner' | 'intermediate' | 'advanced' }) {
  if (e.kind === 'sport') return false
  if (input.level === 'beginner' && e.level === 'Advanced') return false
  if (input.where === 'gym') return e.equipment !== 'Other' && e.equipment !== 'Rings'
  const kit = new Set<string>(input.kit)
  if (!['Bodyweight', ...input.kit].includes(e.equipment)) return false
  if (NEEDS_BAR.test(e.name) && !kit.has('bar')) return false
  if (needsBench(e) && !kit.has('bench')) return false
  return true
}
