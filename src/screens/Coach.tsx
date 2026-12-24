import {
  ArrowUpIcon,
  BarbellIcon,
  CaretLeftIcon,
  ChartLineDownIcon,
  ChartLineUpIcon,
  CrownSimpleIcon,
  HeartbeatIcon,
  HouseIcon,
  MagnifyingGlassIcon,
  PlantIcon,
  SparkleIcon,
  TrendUpIcon,
  TrophyIcon,
  XIcon,
  type Icon,
} from '@phosphor-icons/react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Art } from '../components/Art'
import { Button, Card, IconButton, Label, Sheet, Stepper } from '../components/ui'
import { exercises, getExercise, search } from '../lib/catalog'
import { callCoach, CoachError, fallbackPlan, FAVORITE_SUGGESTIONS, intakeToInput, planToDraft } from '../lib/coach'
import type { Activity, CoachGoal, Intake, Level, PlanOut } from '../lib/coach-schema'
import { logWeight, saveProfile, useProfile, useWeights } from '../lib/data'
import { fromUnit, toUnit, trim } from '../lib/format'
import { checkMedals } from '../lib/medals'
import { toast, useNav } from '../lib/nav'
import { DEFAULT_WEEKDAYS, KIT, MINUTES, startPlan, type DraftDay } from '../lib/plans'
import { haptic } from '../lib/tg'
import { Chip, DayCard, Option, Question, usePlan, WeekdayPicker } from './Plans'

const GOALS: { id: CoachGoal; label: string; text: string; icon: Icon }[] = [
  { id: 'lose', label: 'Lose weight', text: 'Drop fat and keep the muscle', icon: ChartLineDownIcon },
  { id: 'gain', label: 'Gain weight', text: 'Put on size and eat more', icon: ChartLineUpIcon },
  { id: 'muscle', label: 'Build muscle', text: 'Look more muscular and defined', icon: BarbellIcon },
  { id: 'strength', label: 'Get stronger', text: 'Lift heavier on the big lifts', icon: TrophyIcon },
  { id: 'fit', label: 'Stay fit', text: 'Feel good, move well, stay healthy', icon: HeartbeatIcon },
]

const ACTIVITY: { id: Activity; label: string }[] = [
  { id: 'low', label: 'Mostly sitting' },
  { id: 'medium', label: 'On my feet a bit' },
  { id: 'high', label: 'Very active' },
]

const LEVELS: { id: Level; label: string; text: string; icon: Icon }[] = [
  { id: 'beginner', label: 'New', text: 'Under 6 months', icon: PlantIcon },
  { id: 'intermediate', label: 'Some', text: 'About a year', icon: TrendUpIcon },
  { id: 'advanced', label: 'Lots', text: 'Years', icon: CrownSimpleIcon },
]

type Step = 'goal' | 'body' | 'training' | 'likes' | 'building' | 'preview'
const QUIZ: Step[] = ['goal', 'body', 'training', 'likes']

/** Sets up the plan with the AI coach: four short screens, then a plan to review. */
export function CoachIntake() {
  const profile = useProfile()
  const weights = useWeights()
  const plan = usePlan()
  const { pop, setTab } = useNav()
  const [step, setStep] = useState<Step>('goal')
  const [intake, setIntake] = useState<Intake | null>(null)
  const [result, setResult] = useState<{ draft: { name: string; days: DraftDay[] }; out?: PlanOut; note?: string } | null>(null)

  // Start from what we already know about the person.
  useEffect(() => {
    if (intake || profile === undefined || weights === undefined || plan === undefined) return
    const last = weights[weights.length - 1]?.kg
    setIntake(
      plan?.intake ?? {
        goal: profile?.goal ?? 'muscle',
        sex: profile?.sex ?? 'male',
        age: profile?.birthYear ? new Date().getFullYear() - profile.birthYear : 25,
        heightCm: profile?.heightCm ?? 172,
        weightKg: last ?? 70,
        targetKg: profile?.targetKg,
        activity: profile?.activity ?? 'medium',
        where: 'gym',
        kit: [],
        weekdays: DEFAULT_WEEKDAYS[3],
        minutes: 60,
        level: 'beginner',
        favorites: [],
        avoid: '',
      },
    )
  }, [intake, profile, weights, plan])

  if (!intake || !profile) return <div className="glow min-h-full" />
  const set = (patch: Partial<Intake>) => setIntake((i) => (i ? { ...i, ...patch } : i))
  const qi = QUIZ.indexOf(step)
  const back = () => (step === 'goal' ? pop() : step === 'preview' ? setStep('likes') : setStep(QUIZ[qi - 1]))

  const build = async () => {
    setStep('building')
    try {
      const { plan: out } = await callCoach({ action: 'plan', intake })
      setResult({ draft: planToDraft(out!), out })
    } catch (e) {
      const note =
        e instanceof CoachError && e.kind === 'limit'
          ? e.message
          : "The AI coach isn't available right now, so this plan is built from our standard rules. You can ask the coach to tailor it later."
      setResult({ draft: fallbackPlan(intake), note })
    }
    setStep('preview')
  }

  const start = async () => {
    if (!result) return
    await saveProfile({
      goal: intake.goal,
      sex: intake.sex,
      heightCm: intake.heightCm,
      birthYear: new Date().getFullYear() - intake.age,
      activity: intake.activity,
      targetKg: intake.targetKg,
      weeklyGoal: intake.weekdays.length,
    })
    const lastKg = weights?.[weights.length - 1]?.kg
    if (lastKg == null || Math.abs(lastKg - intake.weightKg) >= 0.1) await logWeight(intake.weightKg)
    await startPlan(intakeToInput(intake), result.draft, intake.weekdays, undefined, {
      intake,
      coach: { summary: result.out?.summary ?? '', progression: result.out?.progression ?? '', ai: !!result.out },
    })
    await checkMedals()
    toast(`${result.draft.name} is your plan now`, 'sage')
    setTab('plan')
  }

  if (step === 'building') return <Building goal={intake.goal} />

  return (
    <div className="glow min-h-full px-4 pt-[calc(var(--safe-top)+10px)] pb-[calc(var(--safe-bottom)+120px)]">
      <div className="flex items-center gap-3">
        <IconButton icon={step === 'goal' ? XIcon : CaretLeftIcon} label="Back" onClick={back} />
        {step !== 'preview' && (
          <div className="flex flex-1 gap-1">
            {QUIZ.map((s, k) => (
              <div key={s} className={`h-1 flex-1 rounded-full transition-colors ${k <= qi ? 'bg-accent' : 'bg-raised-3'}`} />
            ))}
          </div>
        )}
      </div>

      {step === 'goal' && (
        <Question kicker="Your coach · 1 of 4" title={<>What's the <span className="text-accent">goal?</span></>}>
          {GOALS.map((g) => (
            <Option key={g.id} icon={g.icon} title={g.label} text={g.text} on={intake.goal === g.id} onClick={() => (set({ goal: g.id }), setStep('body'))} />
          ))}
        </Question>
      )}

      {step === 'body' && <BodyStep intake={intake} set={set} unit={profile.unit} />}
      {step === 'training' && <TrainingStep intake={intake} set={set} />}
      {step === 'likes' && <LikesStep intake={intake} set={set} />}
      {step === 'preview' && result && <Preview intake={intake} result={result} setResult={setResult} />}

      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-page via-page/95 to-transparent px-4 pt-6 pb-[calc(var(--safe-bottom)+16px)]">
        {step === 'preview' ? (
          <Button size="lg" className="w-full" onClick={start}>
            Start this plan
          </Button>
        ) : step === 'likes' ? (
          <Button size="lg" icon={SparkleIcon} className="w-full" onClick={build}>
            Build my plan
          </Button>
        ) : step !== 'goal' ? (
          <Button size="lg" variant="white" className="w-full" disabled={step === 'training' && !intake.weekdays.length} onClick={() => setStep(QUIZ[qi + 1])}>
            Next
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <Label>{label}</Label>
        {hint && <span className="text-[12px] font-semibold text-ink-3">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-full border border-line bg-raised p-1">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => (haptic.select(), onChange(o.id))}
          className={`h-9 flex-1 rounded-full text-[13.5px] font-extrabold transition-colors ${value === o.id ? 'bg-ink text-page' : 'text-ink-3'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function BodyStep({ intake, set, unit }: { intake: Intake; set: (p: Partial<Intake>) => void; unit: 'kg' | 'lb' }) {
  const wants = intake.goal === 'lose' || intake.goal === 'gain'
  const ftIn = (cm: number) => `${Math.floor(cm / 30.48)}′${Math.round((cm / 2.54) % 12)}″`
  return (
    <Question kicker="2 of 4" title={<>A bit about <span className="text-accent">you</span></>} sub="Used to set your calories and pick sensible weights. It stays on your phone.">
      <Field label="Body">
        <Segmented value={intake.sex} options={[{ id: 'male', label: 'Male' }, { id: 'female', label: 'Female' }]} onChange={(sex) => set({ sex })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Age">
          <Stepper value={intake.age} step={1} min={13} onChange={(v) => set({ age: Math.round(v) })} />
        </Field>
        <Field label="Height" hint={unit === 'lb' ? ftIn(intake.heightCm) : 'cm'}>
          <Stepper value={intake.heightCm} step={1} min={120} onChange={(v) => set({ heightCm: Math.round(v) })} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Weight" hint={unit}>
          <Stepper value={Number(trim(toUnit(intake.weightKg, unit)))} step={unit === 'kg' ? 0.5 : 1} min={30} onChange={(v) => set({ weightKg: fromUnit(v, unit) })} format={(v) => trim(v)} />
        </Field>
        {wants && (
          <Field label="Goal weight" hint={unit}>
            <Stepper
              value={Number(trim(toUnit(intake.targetKg ?? intake.weightKg + (intake.goal === 'lose' ? -5 : 5), unit)))}
              step={unit === 'kg' ? 0.5 : 1}
              min={30}
              onChange={(v) => set({ targetKg: fromUnit(v, unit) })}
              format={(v) => trim(v)}
            />
          </Field>
        )}
      </div>
      <Field label="Day to day">
        <div className="grid grid-cols-3 gap-1.5">
          {ACTIVITY.map((a) => (
            <button
              key={a.id}
              onClick={() => (haptic.select(), set({ activity: a.id }))}
              className={`press h-12 rounded-[16px] px-2 text-[12.5px] leading-tight font-extrabold ${intake.activity === a.id ? 'bg-accent text-on-accent' : 'border border-line bg-raised text-ink-2'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </Field>
    </Question>
  )
}

function TrainingStep({ intake, set }: { intake: Intake; set: (p: Partial<Intake>) => void }) {
  return (
    <Question kicker="3 of 4" title={<>How you <span className="text-accent">train</span></>}>
      <Field label="Where">
        <div className="grid grid-cols-2 gap-2">
          <PlaceCard icon={BarbellIcon} label="Gym" on={intake.where === 'gym'} onClick={() => set({ where: 'gym', kit: [] })} />
          <PlaceCard icon={HouseIcon} label="Home" on={intake.where === 'home'} onClick={() => set({ where: 'home' })} />
        </div>
      </Field>
      {intake.where === 'home' && (
        <div className="animate-rise flex flex-wrap gap-1.5">
          {KIT.map((k) => {
            const on = intake.kit.includes(k.id)
            return (
              <Chip key={k.id} on={on} onClick={() => set({ kit: on ? intake.kit.filter((x) => x !== k.id) : [...intake.kit, k.id] })}>
                {k.label}
              </Chip>
            )
          })}
        </div>
      )}
      <Field label="Which days" hint={`${intake.weekdays.length} a week`}>
        <WeekdayPicker value={intake.weekdays} onChange={(w) => set({ weekdays: w })} />
      </Field>
      <Field label="Time per session">
        <div className="grid grid-cols-4 gap-1.5">
          {MINUTES.map((m) => (
            <button
              key={m}
              onClick={() => (haptic.select(), set({ minutes: m }))}
              className={`press h-11 rounded-[14px] text-[14px] font-extrabold ${intake.minutes === m ? 'bg-ink text-page' : 'border border-line bg-raised text-ink-2'}`}
            >
              {m}′
            </button>
          ))}
        </div>
      </Field>
      <Field label="Experience">
        <div className="grid grid-cols-3 gap-1.5">
          {LEVELS.map((l) => (
            <button
              key={l.id}
              onClick={() => (haptic.select(), set({ level: l.id }))}
              className={`press flex flex-col items-center gap-0.5 rounded-[16px] py-2.5 ${intake.level === l.id ? 'bg-accent text-on-accent' : 'border border-line bg-raised text-ink-2'}`}
            >
              <l.icon size={18} weight="bold" />
              <span className="text-[13.5px] font-extrabold">{l.label}</span>
              <span className={`text-[11px] font-semibold ${intake.level === l.id ? 'text-on-accent/70' : 'text-ink-3'}`}>{l.text}</span>
            </button>
          ))}
        </div>
      </Field>
    </Question>
  )
}

function PlaceCard({ icon: I, label, on, onClick }: { icon: Icon; label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={() => (haptic.select(), onClick())}
      className={`press flex h-14 items-center justify-center gap-2 rounded-[18px] text-[15px] font-extrabold ${on ? 'bg-accent text-on-accent' : 'border border-line bg-raised'}`}
    >
      <I size={19} weight="bold" /> {label}
    </button>
  )
}

function LikesStep({ intake, set }: { intake: Intake; set: (p: Partial<Intake>) => void }) {
  const [q, setQ] = useState('')
  const results = useMemo(() => (q.trim().length > 1 ? search(q).slice(0, 6) : []), [q])
  const toggle = (id: string) => {
    haptic.select()
    set({ favorites: intake.favorites.includes(id) ? intake.favorites.filter((x) => x !== id) : [...intake.favorites, id].slice(-12) })
  }
  const shown = [...new Set([...intake.favorites, ...FAVORITE_SUGGESTIONS])]
  return (
    <Question kicker="4 of 4" title={<>Your <span className="text-accent">favourites</span></>} sub="Exercises you love go in your plan. Pick any, or skip.">
      <div className="flex flex-wrap gap-1.5">
        {shown.map((id) => (
          <Chip key={id} on={intake.favorites.includes(id)} onClick={() => toggle(id)}>
            {getExercise(id)?.name.replace(/^(Barbell|Cable) /, '')}
          </Chip>
        ))}
      </div>
      <div className="flex h-11 items-center gap-2 rounded-full border border-line bg-raised px-3.5">
        <MagnifyingGlassIcon size={16} weight="bold" className="text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${exercises.length} exercises`} className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none placeholder:text-ink-3" />
      </div>
      {results.length > 0 && (
        <div className="flex flex-col">
          {results.map((e) => (
            <button key={e.id} onClick={() => (toggle(e.id), setQ(''))} className="press flex items-center gap-3 rounded-[14px] p-1.5 text-left">
              <div className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-raised text-ink/85">
                <Art exId={e.id} className="size-9" />
              </div>
              <span className="flex-1 truncate text-[14px] font-bold">{e.name}</span>
              <span className="text-[12px] font-bold text-accent">{intake.favorites.includes(e.id) ? 'Added' : 'Add'}</span>
            </button>
          ))}
        </div>
      )}
      <Field label="Anything to avoid?">
        <textarea
          value={intake.avoid}
          onChange={(e) => set({ avoid: e.target.value.slice(0, 400) })}
          placeholder="Bad knee, no running, hate burpees, only 1 day of legs…"
          className="h-24 w-full resize-none rounded-[18px] border border-line bg-raised p-3.5 text-[14.5px] font-semibold outline-none placeholder:text-ink-3 focus:border-accent/50"
        />
      </Field>
    </Question>
  )
}

const STEPS_TEXT: Record<CoachGoal, string[]> = {
  lose: ['Reading your goal', 'Keeping the muscle, burning the fat', 'Fitting it into your week', 'Setting rep ranges that progress'],
  gain: ['Reading your goal', 'Picking big lifts that build size', 'Fitting it into your week', 'Setting rep ranges that progress'],
  muscle: ['Reading your goal', 'Balancing every muscle twice a week', 'Fitting it into your week', 'Setting rep ranges that progress'],
  strength: ['Reading your goal', 'Building around the big lifts', 'Fitting it into your week', 'Setting heavy sets that progress'],
  fit: ['Reading your goal', 'Mixing strength and conditioning', 'Fitting it into your week', 'Setting rep ranges that progress'],
}

function Building({ goal }: { goal: CoachGoal }) {
  const [k, setK] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setK((x) => Math.min(x + 1, 3)), 2600)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="glow dots flex min-h-full flex-col items-center justify-center px-8 text-center">
      <div className="pulse-dot grid size-20 place-items-center rounded-full bg-accent text-on-accent">
        <SparkleIcon size={34} weight="fill" className="animate-pulse" />
      </div>
      <h1 className="mt-6 text-[26px] leading-tight font-black tracking-[-0.03em]">Your coach is building your plan</h1>
      <div className="mt-6 flex flex-col gap-2.5 text-left">
        {STEPS_TEXT[goal].map((s, i) => (
          <div key={s} className={`flex items-center gap-2.5 text-[14.5px] font-bold transition-opacity duration-500 ${i <= k ? 'opacity-100' : 'opacity-25'}`}>
            <span className={`size-2 rounded-full ${i < k ? 'bg-sage' : i === k ? 'pulse-dot bg-accent' : 'bg-raised-3'}`} />
            {s}
          </div>
        ))}
      </div>
    </div>
  )
}

function Preview({
  intake,
  result,
  setResult,
}: {
  intake: Intake
  result: { draft: { name: string; days: DraftDay[] }; out?: PlanOut; note?: string }
  setResult: (r: { draft: { name: string; days: DraftDay[] }; out?: PlanOut; note?: string }) => void
}) {
  const favs = intake.favorites.filter((id) => result.draft.days.some((d) => d.items.some((it) => it.exId === id)))
  return (
    <div className="animate-rise mt-5">
      <Label>{result.out ? 'Built by your coach' : 'Built for you'}</Label>
      <h1 className="mt-1.5 text-[32px] leading-none font-black tracking-[-0.04em]">
        {result.draft.name}
        <span className="text-accent">.</span>
      </h1>
      {result.out?.summary ? (
        <CoachNote text={result.out.summary} sub={result.out.progression} />
      ) : (
        result.note && <p className="mt-3 rounded-[16px] bg-warn-soft px-3.5 py-3 text-[13.5px] leading-snug font-semibold text-warn">{result.note}</p>
      )}
      {favs.length > 0 && (
        <p className="mt-3 text-[13px] font-semibold text-ink-2">
          Your favourites are in: <span className="font-extrabold text-ink">{favs.map((id) => getExercise(id)?.name).join(', ')}</span>
        </p>
      )}
      <div className="mt-4 flex flex-col gap-2">
        {result.draft.days.map((d) => (
          <DayCard key={d.key + d.name} day={d} />
        ))}
      </div>
      {result.out && (
        <div className="mt-4">
          <CoachAsk
            placeholder="Not quite? Tell your coach what to change"
            ask={async (message) => {
              const { plan } = await callCoach({ action: 'revise', intake, plan: result.out!, message })
              return {
                reply: plan!.reply,
                preview: (
                  <div className="flex flex-col gap-2">
                    {planToDraft(plan!).days.map((d) => (
                      <DayCard key={d.key} day={d} />
                    ))}
                  </div>
                ),
                apply: async () => setResult({ draft: planToDraft(plan!), out: plan! }),
              }
            }}
          />
        </div>
      )}
    </div>
  )
}

export function CoachNote({ text, sub }: { text: string; sub?: string }) {
  return (
    <div className="mt-3 rounded-[20px] border border-accent/25 bg-accent-soft/60 p-3.5">
      <div className="flex items-center gap-1.5">
        <SparkleIcon size={13} weight="fill" className="text-accent" />
        <Label className="text-accent">Coach</Label>
      </div>
      <p className="mt-1.5 text-[14.5px] leading-snug font-semibold">{text}</p>
      {sub && <p className="mt-1.5 text-[13px] leading-snug font-semibold text-ink-2">{sub}</p>}
    </div>
  )
}

/** "Ask your coach" box. The answer is shown for review before anything changes. */
export function CoachAsk({
  placeholder,
  ask,
}: {
  placeholder: string
  ask: (message: string) => Promise<{ reply: string; preview: ReactNode; apply: () => Promise<void> }>
}) {
  const [text, setText] = useState('')
  const [state, setState] = useState<
    { kind: 'idle' } | { kind: 'busy'; message: string } | { kind: 'done'; reply: string; preview: ReactNode; apply: () => Promise<void> } | { kind: 'error'; message: string }
  >({ kind: 'idle' })
  const send = async () => {
    const message = text.trim()
    if (!message) return
    haptic.tap()
    setState({ kind: 'busy', message })
    try {
      const r = await ask(message)
      setState({ kind: 'done', ...r })
      setText('')
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : 'Something went wrong' })
    }
  }
  return (
    <>
      <div className="flex items-center gap-2 rounded-[22px] border border-accent/30 bg-raised p-1.5 pl-3.5">
        <SparkleIcon size={16} weight="fill" className="shrink-0 text-accent" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 500))}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-[14.5px] font-semibold outline-none placeholder:text-ink-3"
        />
        <button aria-label="Send to coach" disabled={!text.trim()} onClick={send} className="press grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent disabled:opacity-30">
          <ArrowUpIcon size={16} weight="bold" />
        </button>
      </div>
      <Sheet open={state.kind !== 'idle'} onClose={() => state.kind !== 'busy' && setState({ kind: 'idle' })}>
        {state.kind === 'busy' && (
          <div className="flex flex-col items-center py-8 text-center">
            <div className="pulse-dot grid size-14 place-items-center rounded-full bg-accent text-on-accent">
              <SparkleIcon size={24} weight="fill" className="animate-pulse" />
            </div>
            <p className="mt-4 text-[16px] font-extrabold">Your coach is on it</p>
            <p className="mt-1 max-w-64 text-[13.5px] font-semibold text-ink-2">"{state.message}"</p>
          </div>
        )}
        {state.kind === 'error' && (
          <div className="py-4">
            <p className="text-[15px] font-semibold text-ink-2">{state.message}</p>
            <Button className="mt-4 w-full" variant="secondary" onClick={() => setState({ kind: 'idle' })}>
              OK
            </Button>
          </div>
        )}
        {state.kind === 'done' && (
          <div>
            <CoachNote text={state.reply || 'Here is the updated version.'} />
            <div className="mt-4 max-h-[48vh] overflow-y-auto">{state.preview}</div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setState({ kind: 'idle' })}>
                Keep mine
              </Button>
              <Button
                onClick={async () => {
                  await state.apply()
                  setState({ kind: 'idle' })
                  toast('Updated', 'sage')
                }}
              >
                Use this
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  )
}

/** Small card on Today and in Plan that opens the intake. */
export function CoachCta({ title = 'Let your coach build your plan', text = 'Your goal, your days, your favourite lifts. Ready in about a minute.' }: { title?: string; text?: string }) {
  const push = useNav((n) => n.push)
  return (
    <Card onClick={() => push({ name: 'coach' })} className="dots relative overflow-hidden border-accent/30 p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
          <SparkleIcon size={22} weight="fill" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-black tracking-tight">{title}</div>
          <div className="mt-0.5 text-[13px] leading-snug font-semibold text-ink-2">{text}</div>
        </div>
      </div>
    </Card>
  )
}
