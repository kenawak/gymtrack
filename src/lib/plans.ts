import { exercises, modeOf, type Exercise, type MuscleId } from './catalog'
import { fits, type Kit } from './fit'
import type { Intake } from './coach-schema'

export type { Kit }
import { db, getKv, setKv, uid, ROUTINE_COLORS, type Routine, type RoutineItem, type Session } from './db'
import { startOfDay } from './format'

// ---- What the user tells us ----

export type Goal = 'muscle' | 'strength' | 'fit'
export type Level = 'beginner' | 'intermediate' | 'advanced'
export type Where = 'gym' | 'home'
export type Focus = 'chest' | 'back' | 'shoulders' | 'arms' | 'abs' | 'glutes' | 'legs'

export interface PlanInput {
  goal: Goal
  level: Level
  where: Where
  kit: Kit[]
  days: number
  minutes: number
  focus: Focus[]
}

export interface Plan {
  id: string
  name: string
  templateId?: string
  input: PlanInput
  /** Training weekdays, Monday = 0. */
  weekdays: number[]
  dayIds: string[]
  startedAt: number
  /** Set when the AI coach wrote the plan. */
  coach?: { summary: string; progression: string; ai: boolean }
  /** The answers the plan was built from, kept so the coach can revise it later. */
  intake?: Intake
}

export const GOALS: { id: Goal; label: string; text: string }[] = [
  { id: 'muscle', label: 'Build muscle', text: 'Look bigger and more defined. 8–12 reps, steady overload.' },
  { id: 'strength', label: 'Get stronger', text: 'Lift heavier on the big lifts. Lower reps, longer rests.' },
  { id: 'fit', label: 'Get fit and lean', text: 'Burn more, move better. Higher reps, short rests, finishers.' },
]

export const LEVELS: { id: Level; label: string; text: string }[] = [
  { id: 'beginner', label: 'New to this', text: 'Less than 6 months of regular training' },
  { id: 'intermediate', label: 'Some experience', text: 'Training on and off for a year or so' },
  { id: 'advanced', label: 'Experienced', text: 'Years of consistent lifting' },
]

export const KIT: { id: Kit; label: string }[] = [
  { id: 'Dumbbell', label: 'Dumbbells' },
  { id: 'Band', label: 'Resistance bands' },
  { id: 'Kettlebell', label: 'Kettlebell' },
  { id: 'bar', label: 'Pull-up bar' },
  { id: 'bench', label: 'Bench' },
]

export const FOCUS: { id: Focus; label: string; muscles: MuscleId[] }[] = [
  { id: 'chest', label: 'Chest', muscles: ['chest'] },
  { id: 'back', label: 'Back', muscles: ['back', 'trapezius', 'lowerback'] },
  { id: 'shoulders', label: 'Shoulders', muscles: ['shoulders'] },
  { id: 'arms', label: 'Arms', muscles: ['biceps', 'triceps', 'forearm'] },
  { id: 'abs', label: 'Abs', muscles: ['abdomen', 'obliques'] },
  { id: 'glutes', label: 'Glutes', muscles: ['glutes'] },
  { id: 'legs', label: 'Legs', muscles: ['quads', 'hamstrings', 'calves'] },
]

export const MINUTES = [30, 45, 60, 75]

// ---- Movement patterns. Each resolves to a real exercise for the user's kit and level. ----

type Pattern =
  | 'squat' | 'lunge' | 'hinge' | 'glute' | 'hamcurl' | 'calves'
  | 'hpush' | 'ipush' | 'fly' | 'vpush' | 'lateral' | 'rear'
  | 'hpull' | 'vpull' | 'biceps' | 'triceps' | 'core' | 'finisher'

interface PatternSpec {
  muscles?: MuscleId[]
  include: RegExp
  exclude?: RegExp
  /** Earlier entries rank higher; anything else falls back to catalogue order. */
  prefer?: RegExp[]
  compound?: boolean
  lower?: boolean
}

const PATTERNS: Record<Pattern, PatternSpec> = {
  squat: {
    muscles: ['quads'],
    include: /squat|leg press/i,
    exclude: /jump|thrust|overhead|sissy|reach|shrimp|skater|cossack|pistol|zercher|hack|belt|landmine|bench (front )?squat|wide|narrow|one leg|single.leg|split/i,
    prefer: [/^barbell full squat$|^bodyweight squat$|goblet squat/i, /front squat|^leg press$|banded squat|dumbbell squat|kettlebell front squat/i],
    compound: true,
    lower: true,
  },
  lunge: {
    muscles: ['quads', 'glutes'],
    include: /lunge|split squat|step-?up|bulgarian/i,
    exclude: /jump|curtsy|lateral|deficit|pass through/i,
    prefer: [/bulgarian|^split squats?$|dumbbell single leg split squat/i, /reverse lunge|walking lunge|step-?up/i],
    compound: true,
    lower: true,
  },
  hinge: {
    muscles: ['hamstrings', 'glutes', 'lowerback'],
    include: /deadlift|good morning|swing|hip thrust|glute bridge|back extension/i,
    exclude: /single.leg|rack pull|march|landmine|trap bar|glute-focused|kettlebell sumo/i,
    prefer: [/romanian deadlift|^barbell deadlift$/i, /kettlebell swing|hip thrust|glute bridge/i],
    compound: true,
    lower: true,
  },
  glute: {
    muscles: ['glutes'],
    include: /thrust|bridge|kickback|abduction|clamshell|donkey kick|fire hydrant|frog pump/i,
    exclude: /side lying|march|single.leg/i,
    prefer: [/hip thrust/i, /glute bridge/i, /kickback|abduction/i],
    lower: true,
  },
  hamcurl: {
    muscles: ['hamstrings'],
    include: /curl|nordic|walkout/i,
    prefer: [/^lying leg curl$|^seated leg curl$|leg curl/i, /stability ball|walkout|towel|banded/i],
    lower: true,
  },
  calves: { muscles: ['calves'], include: /calf raise/i, exclude: /donkey|rocking|one leg/i, prefer: [/standing calf raise/i], lower: true },
  hpush: {
    muscles: ['chest'],
    include: /bench press|push-?up|chest press|floor press/i,
    exclude: /incline|decline|close.grip|clap|explosive|typewriter|archer|one.arm|hindu|wall|chest tap|pseudo|wide|reverse grip|single.arm|smith|diamond|weighted|knee|ring/i,
    prefer: [/^barbell bench press$|^push-up$|^dumbbell bench press$/i, /machine chest press|floor press/i],
    compound: true,
  },
  ipush: {
    muscles: ['chest'],
    include: /incline|decline push-?up|dip/i,
    exclude: /fly|row|curl|walk|cable|decline bench|decline dumbbell|weighted|negative|assisted|ring|smith/i,
    prefer: [/dumbbell incline bench press|^barbell incline bench press$/i, /decline push-?up|incline push-?up|chest dip/i],
    compound: true,
  },
  fly: { muscles: ['chest'], include: /fly|pec deck|crossover/i, exclude: /decline|incline|ring/i, prefer: [/dumbbell fly|cable fly|pec deck/i] },
  vpush: {
    muscles: ['shoulders'],
    include: /press|pike/i,
    exclude: /bench press|leg|pallof|landmine|feet-elevated|single.arm|one arm|smith|behind|clean/i,
    prefer: [/standing overhead press|seated dumbbell shoulder press|^barbell seated overhead press$/i, /pike push-?up|arnold|lever shoulder press/i],
    compound: true,
  },
  lateral: { muscles: ['shoulders'], include: /lateral raise/i, exclude: /rear|lying/i, prefer: [/dumbbell lateral raise|cable lateral raise/i] },
  rear: {
    muscles: ['shoulders', 'back', 'trapezius'],
    include: /rear|face pull|pull-apart|reverse fly|reverse pec|prone t|prone y|superman|snow angel/i,
    exclude: /row|lying/i,
    prefer: [/face pull|reverse pec deck|rear delt fly/i, /band pull-apart|prone [ty] raise/i],
  },
  hpull: {
    muscles: ['back'],
    include: /row/i,
    exclude: /upright|^rowing|rear delt|incline row|t-bar|single-arm cable|meadows|ring|weighted|vertical|wide row|smith/i,
    prefer: [/barbell bent over row|dumbbell bent over row|^one-arm dumbbell row$|cable seated row|^inverted row$|banded row|towel row/i, /machine|pendlay|chest-supported/i],
    compound: true,
  },
  vpull: {
    muscles: ['back'],
    include: /pull-?up|chin-?up|pulldown/i,
    exclude: /scapular|commando|archer|l-sit|towel|negative|bench pull|high pull|band muscle|weighted|ring|close-grip|reverse-grip/i,
    prefer: [/^pull-up$|^cable pulldown$|wide-grip lat pulldown|banded lat pulldown/i, /chin-up|assisted pull-up|neutral-grip/i],
    compound: true,
  },
  biceps: { muscles: ['biceps'], include: /curl/i, exclude: /leg|wrist|concentration|spider|drag|ring|zottman|stork|bayesian/i, prefer: [/^barbell curl$|dumbbell biceps curl|band biceps curl/i, /hammer|ez-bar|preacher/i] },
  triceps: {
    muscles: ['triceps'],
    include: /pushdown|extension|skull|dip|diamond|close.grip push|kickback/i,
    exclude: /incline|decline|lying close|ring|weighted|single|reverse|kneeling|v-bar/i,
    prefer: [/rope tricep pushdown|^cable pushdown$|skull ?crusher|dumbbell overhead/i, /diamond push-?up|chair dip|bench dip|triceps dip/i],
  },
  core: {
    muscles: ['abdomen', 'obliques'],
    include: /./,
    exclude: /stretch|dragon|flag|lever|hollow rock|v-up|toe touch|ab wheel|ring|decline sit|weighted|captain|flutter|seal|heel tap|plank jack/i,
    prefer: [/^plank$|plank hold|dead bug|crunch|leg raise/i, /russian twist|bicycle|mountain climber|pallof/i],
  },
  finisher: {
    include: /burpee|mountain climber|jumping jack|high knees|jump rope|skater hop|squat thrust|fast feet/i,
    prefer: [/burpee|mountain climber|jumping jack|high knees/i],
  },
}

const rank = new Map(exercises.map((e, i) => [e.id, i]))

// Loaded lifts first in a gym, whatever kit there is first at home.
const EQUIP_GYM: Record<string, number> = { Barbell: 0, Dumbbell: 0, Cable: 1, Machine: 1, Kettlebell: 2, Bodyweight: 3, Weighted: 3, Band: 4 }
const EQUIP_HOME: Record<string, number> = { Dumbbell: 0, Kettlebell: 1, Band: 2, Bodyweight: 2 }
const BODYWEIGHT_FIRST: Pattern[] = ['vpull', 'core', 'finisher']

function candidates(p: Pattern, input: PlanInput) {
  const spec = PATTERNS[p]
  const list = exercises.filter(
    (e) =>
      (!spec.muscles || spec.muscles.includes(e.primary)) &&
      spec.include.test(e.name) &&
      !spec.exclude?.test(e.name) &&
      !/smith|heel-elevated/i.test(e.name) &&
      fits(e, input) &&
      (p === 'finisher' || p === 'core' || modeOf(e) === 'weight'),
  )
  const tier = (e: Exercise) => {
    const i = spec.prefer?.findIndex((r) => r.test(e.name)) ?? -1
    const pref = i < 0 ? 9 : i
    let equip = BODYWEIGHT_FIRST.includes(p) ? 0 : ((input.where === 'gym' ? EQUIP_GYM : EQUIP_HOME)[e.equipment] ?? 3)
    if (input.goal === 'strength' && e.equipment === 'Barbell') equip = -1
    return pref * 10 + equip
  }
  const lvl = (e: Exercise) =>
    input.level === 'beginner' ? (e.level === 'Beginner' ? 0 : 1) : e.level === 'Advanced' && input.level !== 'advanced' ? 1 : 0
  const score = (e: Exercise) => tier(e) * 10000 + lvl(e) * 1000 + rank.get(e.id)!
  return list.sort((a, b) => score(a) - score(b)).map((e) => ({ e, tier: tier(e) }))
}

/** When nothing fits a movement (say, no pull-up bar at home), train the nearest one instead. */
const FALLBACK: Partial<Record<Pattern, Pattern[]>> = {
  vpull: ['hpull', 'rear'],
  hpull: ['rear', 'vpull'],
  ipush: ['hpush', 'fly'],
  fly: ['ipush', 'hpush'],
  vpush: ['lateral', 'hpush'],
  lateral: ['vpush', 'rear'],
  rear: ['lateral', 'hpull'],
  triceps: ['hpush'],
  biceps: ['hpull', 'rear'],
  hamcurl: ['hinge', 'glute'],
  glute: ['hinge'],
  calves: ['lunge'],
  squat: ['lunge'],
  lunge: ['squat'],
}

// ---- Splits ----

const DAY: Record<string, { name: string; patterns: Pattern[]; kind: 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' }> = {
  fbA: { name: 'Full Body A', kind: 'full', patterns: ['squat', 'hpush', 'hpull', 'hinge', 'vpush', 'core', 'biceps', 'calves'] },
  fbB: { name: 'Full Body B', kind: 'full', patterns: ['hinge', 'vpull', 'ipush', 'lunge', 'lateral', 'core', 'triceps', 'hamcurl'] },
  fbC: { name: 'Full Body C', kind: 'full', patterns: ['lunge', 'hpush', 'vpull', 'glute', 'rear', 'core', 'biceps', 'triceps'] },
  upA: { name: 'Upper A', kind: 'upper', patterns: ['hpush', 'hpull', 'vpush', 'vpull', 'lateral', 'triceps', 'biceps'] },
  upB: { name: 'Upper B', kind: 'upper', patterns: ['vpull', 'ipush', 'hpull', 'vpush', 'rear', 'biceps', 'triceps'] },
  loA: { name: 'Lower A', kind: 'lower', patterns: ['squat', 'hinge', 'lunge', 'hamcurl', 'calves', 'core', 'glute'] },
  loB: { name: 'Lower B', kind: 'lower', patterns: ['hinge', 'lunge', 'squat', 'glute', 'calves', 'core', 'hamcurl'] },
  push: { name: 'Push', kind: 'push', patterns: ['hpush', 'vpush', 'ipush', 'lateral', 'triceps', 'fly', 'triceps'] },
  pull: { name: 'Pull', kind: 'pull', patterns: ['vpull', 'hpull', 'rear', 'hpull', 'biceps', 'biceps', 'core'] },
  legs: { name: 'Legs', kind: 'legs', patterns: ['squat', 'hinge', 'lunge', 'hamcurl', 'calves', 'glute', 'core'] },
  sA: { name: 'Strength A', kind: 'full', patterns: ['squat', 'hpush', 'hpull', 'core'] },
  sB: { name: 'Strength B', kind: 'full', patterns: ['hinge', 'vpush', 'vpull', 'core'] },
}

function split(input: PlanInput): { name: string; days: string[] } {
  const d = Math.max(2, Math.min(6, input.days))
  if (d === 2) return { name: 'Full Body', days: ['fbA', 'fbB'] }
  if (d === 3) return input.level === 'beginner' || input.goal === 'fit' ? { name: 'Full Body', days: ['fbA', 'fbB', 'fbC'] } : { name: 'Push Pull Legs', days: ['push', 'pull', 'legs'] }
  if (d === 4) return { name: 'Upper / Lower', days: ['upA', 'loA', 'upB', 'loB'] }
  if (d === 5) return { name: 'Upper Lower + PPL', days: ['upA', 'loA', 'push', 'pull', 'legs'] }
  return { name: 'Push Pull Legs ×2', days: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] }
}

const FOCUS_PATTERNS: Record<Focus, { patterns: Pattern[]; days: string[] }> = {
  chest: { patterns: ['ipush', 'fly'], days: ['full', 'upper', 'push'] },
  back: { patterns: ['hpull', 'rear'], days: ['full', 'upper', 'pull'] },
  shoulders: { patterns: ['lateral', 'rear'], days: ['full', 'upper', 'push', 'pull'] },
  arms: { patterns: ['biceps', 'triceps'], days: ['full', 'upper', 'push', 'pull'] },
  abs: { patterns: ['core'], days: ['full', 'upper', 'lower', 'push', 'pull', 'legs'] },
  glutes: { patterns: ['glute', 'hinge'], days: ['full', 'lower', 'legs'] },
  legs: { patterns: ['lunge', 'hamcurl'], days: ['full', 'lower', 'legs'] },
}

function scheme(p: Pattern, i: number, input: PlanInput, mode: string, focused: boolean) {
  focused = focused && !PATTERNS[p].compound
  const compound = PATTERNS[p].compound
  let sets = 3
  let reps = 10
  let repsMax = 12
  let rest = 75
  if (input.goal === 'muscle') {
    if (compound) [reps, repsMax, rest] = [8, 12, 90]
    else [reps, repsMax, rest] = [10, 15, 60]
    if (i === 0 && input.level !== 'beginner') sets = 4
  } else if (input.goal === 'strength') {
    if (compound && i < 3) [sets, reps, repsMax, rest] = [input.level === 'advanced' ? 5 : 4, 4, 6, 150]
    else if (compound) [reps, repsMax, rest] = [6, 8, 120]
    else [reps, repsMax, rest] = [8, 12, 75]
  } else {
    if (compound) [reps, repsMax, rest] = [12, 15, 45]
    else [reps, repsMax, rest] = [15, 20, 40]
  }
  if (focused && sets < 5) sets++
  if (input.level === 'beginner') sets = Math.min(sets, 3)
  const sec = input.level === 'beginner' ? 30 : input.level === 'intermediate' ? 45 : 60
  if (mode === 'time') return { sets: 3, sec: p === 'finisher' ? 40 : sec, rest: p === 'finisher' ? 20 : 45 }
  // Heavy sets of 4–6 make no sense with bodyweight only; work closer to failure instead.
  if (input.goal === 'strength' && input.where === 'home' && !input.kit.length) [reps, repsMax] = [6, 10]
  return { sets, reps, repsMax, rest }
}

export interface DraftDay {
  key: string
  name: string
  items: RoutineItem[]
}

/** Turn answers into a plan: a split, one exercise per movement slot, sets and reps for the goal. */
export function buildPlan(input: PlanInput, layout?: { name: string; days: string[] }): { name: string; days: DraftDay[] } {
  const sp = layout ?? split(input)
  const slots = Math.max(3, (MINUTES.indexOf(input.minutes) < 0 ? 5 : [4, 5, 6, 7][MINUTES.indexOf(input.minutes)]) - (input.goal === 'strength' ? 1 : 0))
  const used = new Map<string, number>()
  const focusMuscles = new Set(input.focus.flatMap((f) => FOCUS.find((x) => x.id === f)!.muscles))
  const seen = new Map<string, number>()

  const days = sp.days.map((key) => {
    const day = DAY[key]
    const repeat = seen.get(key) ?? 0
    seen.set(key, repeat + 1)
    const fixed = key.startsWith('s')
    const base = day.patterns.slice(0, fixed ? day.patterns.length : slots)
    // Focus adds at most one extra exercise a day; the rest of the emphasis is extra sets.
    const extra = input.focus.flatMap((f) => (FOCUS_PATTERNS[f].days.includes(day.kind) ? FOCUS_PATTERNS[f].patterns : []))
    const patterns = [...base, ...extra.filter((p) => !base.includes(p)).slice(0, 1)]
    if (input.goal === 'fit') patterns.push('finisher')

    const ids: string[] = []
    const arts: string[] = []
    const items: RoutineItem[] = []
    patterns.forEach((p, i) => {
      for (const q of [p, ...(FALLBACK[p] ?? [])]) {
        const list = candidates(q, input).filter(({ e }) => !ids.includes(e.id) && !arts.includes(e.art))
        if (!list.length) continue
        // Among equally good options, take the one used least so far, so A and B days differ.
        const pool = list.filter((c) => c.tier === list[0].tier).slice(0, 3)
        const pick = (fixed ? pool : [...pool].sort((a, b) => (used.get(a.e.id) ?? 0) - (used.get(b.e.id) ?? 0)))[0].e
        used.set(pick.id, (used.get(pick.id) ?? 0) + 1)
        ids.push(pick.id)
        arts.push(pick.art)
        items.push({ exId: pick.id, ...scheme(q, i, input, modeOf(pick), focusMuscles.has(pick.primary)) })
        break
      }
    })
    const repeats = sp.days.filter((k) => k === key).length > 1
    const name = repeats ? `${day.name} ${/ [A-Z]$/.test(day.name) ? repeat + 1 : 'AB'[repeat] ?? repeat + 1}` : day.name
    return { key, name, items }
  })
  return { name: sp.name, days }
}

// ---- Ready-made plans: presets of the same answers, so they adapt like a custom plan ----

export interface Template {
  id: string
  name: string
  blurb: string
  input: PlanInput
  layout?: { name: string; days: string[] }
}

export const TEMPLATES: Template[] = [
  {
    id: 'starter',
    name: 'Starter Full Body',
    blurb: 'Three short full-body days. The best first plan for anyone new to the gym.',
    input: { goal: 'muscle', level: 'beginner', where: 'gym', kit: [], days: 3, minutes: 45, focus: [] },
  },
  {
    id: 'ppl',
    name: 'Push Pull Legs',
    blurb: 'The classic split: chest, shoulders and triceps; back and biceps; then legs.',
    input: { goal: 'muscle', level: 'intermediate', where: 'gym', kit: [], days: 3, minutes: 60, focus: [] },
  },
  {
    id: 'upperlower',
    name: 'Upper / Lower',
    blurb: 'Four days, each muscle twice a week. Great balance of size and strength.',
    input: { goal: 'muscle', level: 'intermediate', where: 'gym', kit: [], days: 4, minutes: 60, focus: [] },
  },
  {
    id: 'strength',
    name: 'Strength Basics',
    blurb: 'Squat, bench, row; deadlift, press, pull-ups. Heavy sets of 4–6, add weight every week.',
    input: { goal: 'strength', level: 'intermediate', where: 'gym', kit: [], days: 3, minutes: 60, focus: [] },
    // Two days rotated over three sessions a week: A B A, then B A B.
    layout: { name: 'Strength Basics', days: ['sA', 'sB'] },
  },
  {
    id: 'home-zero',
    name: 'Home, No Equipment',
    blurb: 'Full body with nothing but the floor. Push-ups, squats, lunges, core.',
    input: { goal: 'fit', level: 'beginner', where: 'home', kit: [], days: 3, minutes: 30, focus: [] },
  },
  {
    id: 'home-db',
    name: 'Home Dumbbells',
    blurb: 'A pair of dumbbells and a little floor space. Upper and lower days.',
    input: { goal: 'muscle', level: 'beginner', where: 'home', kit: ['Dumbbell'], days: 4, minutes: 45, focus: [] },
  },
  {
    id: 'glutes',
    name: 'Glutes & Legs',
    blurb: 'Upper / lower with extra glute and leg work on every lower day.',
    input: { goal: 'muscle', level: 'intermediate', where: 'gym', kit: [], days: 4, minutes: 60, focus: ['glutes', 'legs'] },
  },
  {
    id: 'lean',
    name: 'Lean & Fit',
    blurb: 'Higher reps, short rests and a conditioning finisher to end each day.',
    input: { goal: 'fit', level: 'beginner', where: 'gym', kit: [], days: 4, minutes: 45, focus: ['abs'] },
  },
  {
    id: 'busy',
    name: 'Busy Week',
    blurb: 'Two full-body sessions. Enough to keep progressing when time is short.',
    input: { goal: 'muscle', level: 'beginner', where: 'gym', kit: [], days: 2, minutes: 45, focus: [] },
  },
]

export const DEFAULT_WEEKDAYS: Record<number, number[]> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
}

export const describe = (i: PlanInput) =>
  [`${i.days} days a week`, `${i.minutes} min`, i.where === 'gym' ? 'Gym' : i.kit.length ? 'Home + kit' : 'Home, no kit', LEVELS.find((l) => l.id === i.level)!.label]

// ---- Saving and following a plan ----

export const getPlan = () => getKv<Plan | null>('plan', null)

export async function startPlan(
  input: PlanInput,
  draft: { name: string; days: DraftDay[] },
  weekdays: number[],
  templateId?: string,
  extra?: Pick<Plan, 'coach' | 'intake'>,
) {
  const old = await getPlan()
  const planId = uid()
  const routines: Routine[] = draft.days.map((d, i) => ({
    id: uid() + i,
    name: d.name,
    color: ROUTINE_COLORS[i % ROUTINE_COLORS.length],
    items: d.items,
    createdAt: Date.now() + i,
    planId,
  }))
  const plan: Plan = { id: planId, name: draft.name, templateId, input, weekdays, dayIds: routines.map((r) => r.id), startedAt: Date.now(), ...extra }
  await db.transaction('rw', db.routines, db.kv, async () => {
    if (old) await db.routines.where('id').anyOf(old.dayIds).delete()
    await db.routines.bulkPut(routines)
    await setKv('plan', plan)
    const profile = await getKv<Record<string, unknown> | null>('profile', null)
    if (profile) await setKv('profile', { ...profile, weeklyGoal: weekdays.length })
  })
  return plan
}

/** Swap in new days (after the coach revised the plan), keeping the schedule and start date. */
export async function replacePlanDays(draft: { name: string; days: DraftDay[] }, coach?: Plan['coach']) {
  const plan = await getPlan()
  if (!plan) return
  const routines: Routine[] = draft.days.map((d, i) => ({
    id: uid() + i,
    name: d.name,
    color: ROUTINE_COLORS[i % ROUTINE_COLORS.length],
    items: d.items,
    createdAt: Date.now() + i,
    planId: plan.id,
  }))
  await db.transaction('rw', db.routines, db.kv, async () => {
    await db.routines.where('id').anyOf(plan.dayIds).delete()
    await db.routines.bulkPut(routines)
    await setKv('plan', { ...plan, name: draft.name, dayIds: routines.map((r) => r.id), coach: coach ?? plan.coach })
  })
}

export async function endPlan() {
  const old = await getPlan()
  if (!old) return
  await db.transaction('rw', db.routines, db.kv, async () => {
    await db.routines.where('id').anyOf(old.dayIds).delete()
    await setKv('plan', null)
  })
}

const weekdayOf = (t: number | Date) => (new Date(t).getDay() + 6) % 7
const DAY_MS = 86400000

export interface PlanStatus {
  week: number
  next: Routine | undefined
  /** today has a scheduled session that isn't done yet */
  trainToday: boolean
  doneToday: boolean
  /** when `next` is due, if not today */
  nextDate: Date
}

export function planStatus(plan: Plan, days: Routine[], sessions: Session[], now = Date.now()): PlanStatus {
  const ordered = plan.dayIds.map((id) => days.find((d) => d.id === id)).filter(Boolean) as Routine[]
  const mine = sessions.filter((s) => s.endedAt && s.routineId && plan.dayIds.includes(s.routineId)).sort((a, b) => a.startedAt - b.startedAt)
  const last = mine[mine.length - 1]
  const idx = last ? (plan.dayIds.indexOf(last.routineId!) + 1) % plan.dayIds.length : 0
  const today = startOfDay(now).getTime()
  const doneToday = sessions.some((s) => s.endedAt && s.startedAt >= today)
  const isTrainingDay = plan.weekdays.includes(weekdayOf(now))
  let nextDate = new Date(today)
  if (!isTrainingDay || doneToday) {
    for (let k = 1; k <= 7; k++) {
      const d = new Date(today + k * DAY_MS)
      if (plan.weekdays.includes(weekdayOf(d))) {
        nextDate = d
        break
      }
    }
  }
  return {
    week: Math.floor((today - startOfDay(plan.startedAt).getTime()) / (7 * DAY_MS)) + 1,
    next: ordered[idx],
    trainToday: isTrainingDay && !doneToday,
    doneToday,
    nextDate,
  }
}

/** Weight to add after hitting the top of the rep range on every set. */
export const increment = (exId: string) => {
  const e = exercises.find((x) => x.id === exId)
  const lower = e && ['quads', 'hamstrings', 'glutes', 'lowerback'].includes(e.primary)
  return e?.equipment === 'Dumbbell' || e?.equipment === 'Kettlebell' ? (lower ? 4 : 2) : lower ? 5 : 2.5
}
