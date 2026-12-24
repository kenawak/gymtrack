import {
  BarbellIcon,
  CaretLeftIcon,
  CalendarBlankIcon,
  CaretRightIcon,
  CheckIcon,
  HouseIcon,
  LightningIcon,
  PencilSimpleIcon,
  PlantIcon,
  PlayIcon,
  SparkleIcon,
  TrendUpIcon,
  TrophyIcon,
  CrownSimpleIcon,
  XIcon,
  type Icon,
} from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type ReactNode } from 'react'
import { Art } from '../components/Art'
import { Button, Card, IconButton, Label, Page, Sheet, Tag } from '../components/ui'
import { getExercise, modeOf } from '../lib/catalog'
import { useRoutines, useSessions } from '../lib/data'
import { db, getKv, type Routine, type RoutineItem } from '../lib/db'
import { fmtDate, seconds } from '../lib/format'
import { useLive } from '../lib/live'
import { checkMedals } from '../lib/medals'
import { toast, useNav } from '../lib/nav'
import {
  buildPlan,
  DEFAULT_WEEKDAYS,
  describe,
  endPlan,
  FOCUS,
  GOALS,
  KIT,
  LEVELS,
  MINUTES,
  planStatus,
  startPlan,
  TEMPLATES,
  type DraftDay,
  type Goal,
  type Level,
  type Plan,
  type PlanInput,
} from '../lib/plans'
import { haptic } from '../lib/tg'

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const WEEK_LONG = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const GOAL_ICON: Record<Goal, Icon> = { muscle: BarbellIcon, strength: TrophyIcon, fit: LightningIcon }
const LEVEL_ICON: Record<Level, Icon> = { beginner: PlantIcon, intermediate: TrendUpIcon, advanced: CrownSimpleIcon }

export const usePlan = () => useLiveQuery(() => getKv<Plan | null>('plan', null))

export const itemText = (it: RoutineItem) => {
  const mode = modeOf(getExercise(it.exId))
  if (mode === 'time' || it.sec) return `${it.sets} × ${seconds(it.sec ?? 30)}`
  if (mode === 'cardio') return `${it.sets} × time`
  return `${it.sets} × ${it.reps ?? 10}${it.repsMax ? `–${it.repsMax}` : ''}`
}

// ---- The quiz ----

type Step = 'goal' | 'where' | 'days' | 'focus' | 'level' | 'preview'
const STEPS: Step[] = ['goal', 'where', 'days', 'focus', 'level', 'preview']

export function Planner({ template }: { template?: string }) {
  const { pop, replace } = useNav()
  const preset = TEMPLATES.find((t) => t.id === template)
  const [input, setInput] = useState<PlanInput>(
    preset?.input ?? { goal: 'muscle', level: 'beginner', where: 'gym', kit: [], days: 3, minutes: 45, focus: [] },
  )
  const [weekdays, setWeekdays] = useState<number[]>(DEFAULT_WEEKDAYS[preset?.input.days ?? 3])
  const [step, setStep] = useState<Step>(preset ? 'preview' : 'goal')
  const [busy, setBusy] = useState(false)
  const draft = useMemo(() => buildPlan(input, preset && sameInput(preset.input, input) ? preset.layout : undefined), [input, preset])
  const set = (patch: Partial<PlanInput>) => setInput((i) => ({ ...i, ...patch }))
  const i = STEPS.indexOf(step)
  const next = () => setStep(STEPS[Math.min(STEPS.length - 1, i + 1)])
  const back = () => (i === 0 || (preset && step === 'preview') ? pop() : setStep(STEPS[i - 1]))

  const start = async () => {
    setBusy(true)
    const fromPreset = preset && sameInput(preset.input, input)
    await startPlan(input, fromPreset ? { ...draft, name: preset.name } : draft, [...weekdays].sort(), fromPreset ? preset.id : undefined)
    await checkMedals()
    toast(`${preset?.name ?? draft.name} is your plan now`, 'sage')
    replace({ name: 'plan' })
  }

  return (
    <div className="glow min-h-full px-4 pt-[calc(var(--safe-top)+10px)] pb-[calc(var(--safe-bottom)+120px)]">
      <div className="flex items-center gap-3">
        <IconButton icon={step === 'goal' || (preset && step === 'preview') ? XIcon : CaretLeftIcon} label="Back" onClick={back} />
        <div className="flex flex-1 gap-1">
          {STEPS.map((s, k) => (
            <div key={s} className={`h-1 flex-1 rounded-full transition-colors ${k <= i ? 'bg-accent' : 'bg-raised-3'}`} />
          ))}
        </div>
      </div>

      {step === 'goal' && (
        <Question kicker="Your plan · 1 of 5" title={<>What are you <span className="text-accent">training for?</span></>}>
          {GOALS.map((g) => (
            <Option key={g.id} icon={GOAL_ICON[g.id]} title={g.label} text={g.text} on={input.goal === g.id} onClick={() => (set({ goal: g.id }), next())} />
          ))}
        </Question>
      )}

      {step === 'where' && (
        <Question kicker="2 of 5" title={<>Where do you <span className="text-accent">train?</span></>}>
          <Option icon={BarbellIcon} title="At a gym" text="Barbells, dumbbells, cables and machines" on={input.where === 'gym'} onClick={() => set({ where: 'gym', kit: [] })} />
          <Option icon={HouseIcon} title="At home" text="Bodyweight, plus whatever kit you have" on={input.where === 'home'} onClick={() => set({ where: 'home' })} />
          {input.where === 'home' && (
            <div className="animate-rise mt-2">
              <Label className="mb-2">What do you have at home?</Label>
              <div className="flex flex-wrap gap-1.5">
                {KIT.map((k) => {
                  const on = input.kit.includes(k.id)
                  return (
                    <Chip key={k.id} on={on} onClick={() => set({ kit: on ? input.kit.filter((x) => x !== k.id) : [...input.kit, k.id] })}>
                      {k.label}
                    </Chip>
                  )
                })}
              </div>
              <p className="mt-2 text-[12.5px] font-semibold text-ink-3">Nothing picked means bodyweight only. That works too.</p>
            </div>
          )}
        </Question>
      )}

      {step === 'days' && (
        <Question kicker="3 of 5" title={<>How often can you <span className="text-accent">train?</span></>}>
          <Label className="mb-2">Days a week</Label>
          <div className="grid grid-cols-5 gap-1.5">
            {[2, 3, 4, 5, 6].map((d) => (
              <button
                key={d}
                onClick={() => {
                  haptic.select()
                  set({ days: d })
                  setWeekdays(DEFAULT_WEEKDAYS[d])
                }}
                className={`press num h-14 rounded-[16px] text-[22px] font-bold ${input.days === d ? 'bg-accent text-on-accent' : 'border border-line bg-raised text-ink-2'}`}
              >
                {d}
              </button>
            ))}
          </div>
          <Label className="mt-5 mb-2">On which days</Label>
          <WeekdayPicker value={weekdays} onChange={(w) => (setWeekdays(w), set({ days: Math.max(2, Math.min(6, w.length)) }))} />
          <Label className="mt-5 mb-2">How long per session</Label>
          <div className="grid grid-cols-4 gap-1.5">
            {MINUTES.map((m) => (
              <button
                key={m}
                onClick={() => (haptic.select(), set({ minutes: m }))}
                className={`press h-12 rounded-[16px] text-[15px] font-extrabold ${input.minutes === m ? 'bg-ink text-page' : 'border border-line bg-raised text-ink-2'}`}
              >
                {m} min
              </button>
            ))}
          </div>
        </Question>
      )}

      {step === 'focus' && (
        <Question kicker="4 of 5" title={<>Anything to <span className="text-accent">focus on?</span></>} sub="Pick up to two. Those muscles get extra sets and an extra exercise.">
          <div className="grid grid-cols-2 gap-2">
            {FOCUS.map((f) => {
              const on = input.focus.includes(f.id)
              return (
                <button
                  key={f.id}
                  onClick={() => {
                    haptic.select()
                    set({ focus: on ? input.focus.filter((x) => x !== f.id) : [...input.focus, f.id].slice(-2) })
                  }}
                  className={`press flex h-14 items-center justify-between rounded-[18px] px-4 text-[15px] font-extrabold ${on ? 'bg-accent text-on-accent' : 'border border-line bg-raised'}`}
                >
                  {f.label}
                  {on && <CheckIcon size={16} weight="bold" />}
                </button>
              )
            })}
          </div>
          <button onClick={() => (set({ focus: [] }), next())} className="mt-3 text-[14px] font-bold text-ink-2">
            Keep it balanced
          </button>
        </Question>
      )}

      {step === 'level' && (
        <Question kicker="5 of 5" title={<>How much have you <span className="text-accent">trained?</span></>}>
          {LEVELS.map((l) => (
            <Option key={l.id} icon={LEVEL_ICON[l.id]} title={l.label} text={l.text} on={input.level === l.id} onClick={() => (set({ level: l.id }), next())} />
          ))}
        </Question>
      )}

      {step === 'preview' && (
        <div className="animate-rise mt-6">
          <Label>{preset ? 'Ready-made plan' : 'Built for you'}</Label>
          <h1 className="mt-1.5 text-[32px] leading-none font-black tracking-[-0.04em]">
            {preset?.name ?? draft.name}
            <span className="text-accent">.</span>
          </h1>
          {preset && <p className="mt-2 text-[14.5px] font-semibold text-ink-2">{preset.blurb}</p>}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {describe(input).map((d) => (
              <Tag key={d}>{d}</Tag>
            ))}
            {input.focus.map((f) => (
              <Tag key={f} tone="accent">
                {FOCUS.find((x) => x.id === f)?.label} focus
              </Tag>
            ))}
          </div>
          <Label className="mt-5 mb-2">Your training days</Label>
          <WeekdayPicker value={weekdays} onChange={setWeekdays} />
          <p className="mt-2 text-[12.5px] font-semibold text-ink-3">
            {draft.days.length} workouts rotate through these days. Miss one and the next one just waits for you.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            {draft.days.map((d) => (
              <DayCard key={d.key + d.name} day={d} />
            ))}
          </div>
          <button onClick={() => setStep('goal')} className="mt-4 flex items-center gap-1.5 text-[14px] font-bold text-ink-2">
            <PencilSimpleIcon size={15} weight="bold" /> {preset ? 'Adjust it to me' : 'Change my answers'}
          </button>
        </div>
      )}

      {step !== 'goal' && step !== 'level' && (
        <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-page via-page/95 to-transparent px-4 pt-6 pb-[calc(var(--safe-bottom)+16px)]">
          {step === 'preview' ? (
            <Button size="lg" icon={PlayIcon} className="w-full" disabled={busy || weekdays.length < 1} onClick={start}>
              Start this plan
            </Button>
          ) : (
            <Button size="lg" variant="white" className="w-full" onClick={next}>
              Next
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

const sameInput = (a: PlanInput, b: PlanInput) => JSON.stringify(a) === JSON.stringify(b)

export function Question({ kicker, title, sub, children }: { kicker: string; title: ReactNode; sub?: string; children: ReactNode }) {
  return (
    <div className="animate-rise mt-7">
      <Label>{kicker}</Label>
      <h1 className="mt-1.5 text-[32px] leading-[1.02] font-black tracking-[-0.04em]">{title}</h1>
      {sub && <p className="mt-2 text-[14px] font-semibold text-ink-2">{sub}</p>}
      <div className="mt-6 flex flex-col gap-2">{children}</div>
    </div>
  )
}

export function Option({ icon: I, title, text, on, onClick }: { icon: Icon; title: string; text: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={() => {
        haptic.select()
        onClick()
      }}
      className={`press flex items-center gap-3.5 rounded-card border p-4 text-left transition-colors ${on ? 'border-accent/60 bg-accent-soft' : 'border-line bg-raised'}`}
    >
      <span className={`grid size-11 shrink-0 place-items-center rounded-full ${on ? 'bg-accent text-on-accent' : 'bg-raised-2 text-accent'}`}>
        <I size={21} weight="bold" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16.5px] font-extrabold">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug font-semibold text-ink-2">{text}</span>
      </span>
    </button>
  )
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={() => (haptic.select(), onClick())}
      className={`press flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold ${on ? 'bg-accent text-on-accent' : 'border border-line bg-raised text-ink-2'}`}
    >
      {on && <CheckIcon size={13} weight="bold" />}
      {children}
    </button>
  )
}

export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex justify-between gap-1">
      {WEEK.map((d, k) => {
        const on = value.includes(k)
        return (
          <button
            key={k}
            aria-label={WEEK_LONG[k]}
            onClick={() => {
              haptic.select()
              onChange(on ? value.filter((x) => x !== k) : [...value, k].sort())
            }}
            className={`press grid size-11 place-items-center rounded-full text-[14px] font-extrabold ${on ? 'bg-accent text-on-accent' : 'bg-raised-2 text-ink-3'}`}
          >
            {d}
          </button>
        )
      })}
    </div>
  )
}

export function DayCard({ day, onClick, right }: { day: DraftDay | Routine; onClick?: () => void; right?: ReactNode }) {
  return (
    <Card onClick={onClick} className="p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[17px] font-black tracking-tight">{day.name}</span>
        {right ?? <span className="label">{day.items.length} exercises</span>}
      </div>
      <div className="flex flex-col gap-1">
        {day.items.map((it, k) => (
          <div key={it.exId + k} className="flex items-center gap-2.5">
            <div className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-raised-2 text-ink/85">
              <Art exId={it.exId} className="size-8" />
            </div>
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold">{getExercise(it.exId)?.name}</span>
            <span className="num shrink-0 text-[12.5px] font-bold text-ink-3">{itemText(it)}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ---- Ready-made plans ----

export function PlanLibrary() {
  const push = useNav((n) => n.push)
  return (
    <Page back kicker="Pick one and stick to it" title="Plans">
      <Card onClick={() => push({ name: 'planner' })} className="dots relative mt-2 overflow-hidden border-accent/30 p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-accent text-on-accent">
            <SparkleIcon size={21} weight="fill" />
          </span>
          <div className="flex-1">
            <div className="text-[17px] font-black tracking-tight">Build one for me</div>
            <div className="text-[13px] font-semibold text-ink-2">Five quick questions, a plan that fits your week and your kit</div>
          </div>
          <CaretRightIcon size={16} className="text-ink-3" />
        </div>
      </Card>
      <Label className="mt-6 mb-2">Ready-made</Label>
      <div className="flex flex-col gap-2">
        {TEMPLATES.map((t) => (
          <Card key={t.id} onClick={() => push({ name: 'planner', template: t.id })} className="p-4">
            <div className="flex items-start gap-3">
              <span className={`grid size-10 shrink-0 place-items-center rounded-full ${t.input.where === 'home' ? 'bg-sage-soft text-sage' : 'bg-accent-soft text-accent'}`}>
                {t.input.where === 'home' ? <HouseIcon size={19} weight="bold" /> : (() => {
                  const I = GOAL_ICON[t.input.goal]
                  return <I size={19} weight="bold" />
                })()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[16.5px] font-black tracking-tight">{t.name}</div>
                <p className="mt-0.5 text-[13px] leading-snug font-semibold text-ink-2">{t.blurb}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {describe(t.input).map((d) => (
                    <span key={d} className="rounded-full bg-raised-2 px-2 py-0.5 text-[11px] font-bold text-ink-3">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </Page>
  )
}

// ---- The active plan ----

export function PlanOverview() {
  const plan = usePlan()
  const routines = useRoutines()
  const sessions = useSessions()
  const { push, pop } = useNav()
  const live = useLive()
  const [schedule, setSchedule] = useState(false)
  const [ending, setEnding] = useState(false)
  if (plan === undefined || !routines || !sessions) return <Page back>{null}</Page>
  if (!plan) return <PlanLibrary />

  const days = plan.dayIds.map((id) => routines.find((r) => r.id === id)).filter(Boolean) as Routine[]
  const st = planStatus(plan, routines, sessions)
  const doneThisWeek = sessions.filter((s) => s.endedAt && s.routineId && plan.dayIds.includes(s.routineId) && Date.now() - s.startedAt < 7 * 86400000).length
  const go = async (r: Routine) => {
    if (live.session) return push({ name: 'live' })
    await live.start({ name: r.name, routineId: r.id, items: r.items })
    push({ name: 'live' })
  }

  return (
    <Page back kicker={`Week ${st.week} · started ${fmtDate(plan.startedAt)}`} title={plan.name}>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {describe(plan.input).map((d) => (
          <Tag key={d}>{d}</Tag>
        ))}
      </div>

      {st.next && (
        <Card className="dots mt-4 p-4">
          <Label>{st.trainToday ? 'Today' : st.doneToday ? 'Done for today · up next' : `Up next · ${fmtDate(st.nextDate.getTime(), { weekday: 'long' })}`}</Label>
          <div className="mt-1.5 text-[26px] leading-tight font-black tracking-[-0.03em]">{st.next.name}</div>
          <div className="mt-1 text-[13px] font-semibold text-ink-2">
            {st.next.items.length} exercises · about {plan.input.minutes} min
          </div>
          <Button icon={PlayIcon} className="mt-4 w-full" variant={st.trainToday ? 'primary' : 'secondary'} onClick={() => go(st.next!)}>
            {live.session ? 'Back to your workout' : st.trainToday ? `Start ${st.next.name}` : 'Train anyway'}
          </Button>
        </Card>
      )}

      <div className="mt-5 mb-2 flex items-center justify-between">
        <Label>This week · {doneThisWeek} of {plan.weekdays.length}</Label>
        <button onClick={() => setSchedule(true)} className="flex items-center gap-1 text-[13px] font-bold text-ink-2">
          <CalendarBlankIcon size={14} weight="bold" /> Change days
        </button>
      </div>
      <div className="flex justify-between">
        {WEEK.map((d, k) => (
          <div key={k} className="flex flex-col items-center gap-1.5">
            <span className="label">{d}</span>
            <span className={`size-2 rounded-full ${plan.weekdays.includes(k) ? 'bg-accent' : 'bg-raised-3'}`} />
          </div>
        ))}
      </div>

      <Label className="mt-6 mb-2">The rotation</Label>
      <div className="flex flex-col gap-2">
        {days.map((d) => (
          <DayCard
            key={d.id}
            day={d}
            onClick={() => push({ name: 'routine', id: d.id })}
            right={
              d.id === st.next?.id ? (
                <Tag tone="accent">Next</Tag>
              ) : (
                <span className="flex items-center gap-1 text-[12px] font-bold text-ink-3">
                  Edit <CaretRightIcon size={12} />
                </span>
              )
            }
          />
        ))}
      </div>
      <p className="mt-2 text-[12.5px] font-semibold text-ink-3">
        Hit the top of the rep range on every set and the weight goes up automatically next time.
      </p>

      <div className="mt-6 flex flex-col gap-2">
        <Button variant="secondary" onClick={() => push({ name: 'plans' })}>
          Switch to another plan
        </Button>
        <Button variant="ghost" onClick={() => setEnding(true)}>
          End this plan
        </Button>
      </div>

      <Sheet open={schedule} onClose={() => setSchedule(false)} title="Training days">
        <WeekdayPicker
          value={plan.weekdays}
          onChange={async (w) => {
            if (!w.length) return
            await db.kv.put({ key: 'plan', value: { ...plan, weekdays: w } })
          }}
        />
        <p className="mt-3 text-[13px] font-semibold text-ink-3">The workouts keep their order; they just land on these days.</p>
        <Button size="lg" className="mt-4 w-full" onClick={() => setSchedule(false)}>
          Done
        </Button>
      </Sheet>

      <Sheet open={ending} onClose={() => setEnding(false)} title="End this plan?">
        <p className="text-[15px] font-semibold text-ink-2">Your finished workouts and records stay. You can pick a new plan any time.</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            size="lg"
            variant="danger"
            onClick={async () => {
              await endPlan()
              setEnding(false)
              pop()
              toast('Plan ended')
            }}
          >
            End plan
          </Button>
          <Button size="lg" variant="secondary" onClick={() => setEnding(false)}>
            Keep going
          </Button>
        </div>
      </Sheet>
    </Page>
  )
}
