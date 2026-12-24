import { ArrowsClockwiseIcon, CalendarBlankIcon, CaretRightIcon, ForkKnifeIcon, PlayIcon, SlidersHorizontalIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Button, Card, IconButton, Label, Page, Sheet, Tag } from '../components/ui'
import { callCoach, CoachError, mealTotals, planAsCoachOut, planToDraft, saveFoodPrefs, saveMealPlan, useFoodPrefs, useMealPlan, type MealPlan } from '../lib/coach'
import type { FoodPrefs, Intake } from '../lib/coach-schema'
import { useProfile, useRoutines, useSessions, useWeights } from '../lib/data'
import { setKv, type Routine } from '../lib/db'
import { fmtDate } from '../lib/format'
import { useLive } from '../lib/live'
import { toast, useNav } from '../lib/nav'
import { targetsFor } from '../lib/nutrition'
import { endPlan, planStatus, replacePlanDays } from '../lib/plans'
import { haptic } from '../lib/tg'
import { CoachAsk, CoachCta, CoachNote } from './Coach'
import { Chip, DayCard, usePlan, WeekdayPicker } from './Plans'

export function PlanHub({ back, initial = 'training' }: { back?: boolean; initial?: 'training' | 'meals' }) {
  const [tab, setTab] = useState<'training' | 'meals'>(initial)
  return (
    <Page
      back={back}
      kicker="Your plan"
      title={tab === 'training' ? 'Training' : 'Meals'}
      below={
        <div className="mt-2 flex rounded-full border border-line bg-raised p-1">
          {(['training', 'meals'] as const).map((t) => (
            <button
              key={t}
              onClick={() => (haptic.select(), setTab(t))}
              className={`h-9 flex-1 rounded-full text-[14px] font-extrabold transition-colors ${tab === t ? 'bg-ink text-page' : 'text-ink-3'}`}
            >
              {t === 'training' ? 'Training' : 'Meals'}
            </button>
          ))}
        </div>
      }
    >
      <div className="mt-3">{tab === 'training' ? <Training /> : <Meals />}</div>
    </Page>
  )
}

function Training() {
  const plan = usePlan()
  const routines = useRoutines()
  const sessions = useSessions()
  const { push } = useNav()
  const live = useLive()
  const [schedule, setSchedule] = useState(false)
  const [ending, setEnding] = useState(false)
  if (plan === undefined || !routines || !sessions) return null

  if (!plan) {
    return (
      <div className="flex flex-col gap-2.5">
        <CoachCta />
        <Card onClick={() => push({ name: 'plans' })} className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-extrabold">Pick a ready-made plan</div>
            <div className="text-[13px] font-semibold text-ink-2">Nine proven plans for gym or home</div>
          </div>
          <CaretRightIcon size={15} className="text-ink-3" />
        </Card>
      </div>
    )
  }

  const days = plan.dayIds.map((id) => routines.find((r) => r.id === id)).filter(Boolean) as Routine[]
  const st = planStatus(plan, routines, sessions)
  const go = async (r: Routine) => {
    if (live.session) return push({ name: 'live' })
    await live.start({ name: r.name, routineId: r.id, items: r.items })
    push({ name: 'live' })
  }

  return (
    <>
      <div className="flex items-baseline justify-between">
        <span className="text-[20px] font-black tracking-tight">{plan.name}</span>
        <span className="label">Week {st.week}</span>
      </div>
      {plan.coach?.summary && <CoachNote text={plan.coach.summary} sub={plan.coach.progression} />}

      {st.next && (
        <Card className="mt-3 flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <Label>{st.trainToday ? 'Today' : st.doneToday ? 'Up next' : `Next · ${fmtDate(st.nextDate.getTime(), { weekday: 'long' })}`}</Label>
            <div className="mt-0.5 truncate text-[20px] font-black tracking-tight">{st.next.name}</div>
          </div>
          <Button icon={PlayIcon} variant={st.trainToday ? 'primary' : 'secondary'} onClick={() => go(st.next!)}>
            {live.session ? 'Resume' : 'Start'}
          </Button>
        </Card>
      )}

      {plan.intake && (
        <div className="mt-3">
          <CoachAsk
            placeholder="Ask your coach to change anything"
            ask={async (message) => {
              const { plan: out } = await callCoach({ action: 'revise', intake: plan.intake!, plan: planAsCoachOut(plan, routines), message })
              const draft = planToDraft(out!)
              return {
                reply: out!.reply,
                preview: (
                  <div className="flex flex-col gap-2">
                    {draft.days.map((d) => (
                      <DayCard key={d.key} day={d} />
                    ))}
                  </div>
                ),
                apply: () => replacePlanDays(draft, { summary: out!.summary, progression: out!.progression, ai: true }),
              }
            }}
          />
        </div>
      )}

      <div className="mt-5 mb-2 flex items-center justify-between">
        <Label>Rotation · {days.length} workouts</Label>
        <button onClick={() => setSchedule(true)} className="flex items-center gap-1 text-[13px] font-bold text-ink-2">
          <CalendarBlankIcon size={14} weight="bold" /> Days
        </button>
      </div>
      <div className="flex flex-col gap-2">
        {days.map((d) => (
          <DayCard
            key={d.id}
            day={d}
            onClick={() => push({ name: 'routine', id: d.id })}
            right={d.id === st.next?.id ? <Tag tone="accent">Next</Tag> : <CaretRightIcon size={13} className="text-ink-3" />}
          />
        ))}
      </div>
      <p className="mt-2 text-[12.5px] font-semibold text-ink-3">Hit the top of the rep range on every set and the weight goes up next time.</p>

      <div className="mt-5 flex justify-center gap-5 text-[13px] font-bold text-ink-3">
        <button onClick={() => push({ name: 'coach' })}>Rebuild with coach</button>
        <button onClick={() => push({ name: 'plans' })}>Ready-made plans</button>
        <button onClick={() => setEnding(true)}>End plan</button>
      </div>

      <Sheet open={schedule} onClose={() => setSchedule(false)} title="Training days">
        <WeekdayPicker value={plan.weekdays} onChange={(w) => w.length && void setKv('plan', { ...plan, weekdays: w })} />
        <p className="mt-3 text-[13px] font-semibold text-ink-3">Workouts keep their order and land on these days.</p>
        <Button size="lg" className="mt-4 w-full" onClick={() => setSchedule(false)}>
          Done
        </Button>
      </Sheet>
      <Sheet open={ending} onClose={() => setEnding(false)} title="End this plan?">
        <p className="text-[15px] font-semibold text-ink-2">Finished workouts and records stay. You can start a new plan any time.</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button size="lg" variant="danger" onClick={async () => (await endPlan(), setEnding(false), toast('Plan ended'))}>
            End plan
          </Button>
          <Button size="lg" variant="secondary" onClick={() => setEnding(false)}>
            Keep going
          </Button>
        </div>
      </Sheet>
    </>
  )
}

// ---- Meals ----

const DIETS: { id: FoodPrefs['diet']; label: string }[] = [
  { id: 'any', label: 'Anything' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'fasting', label: 'Fasting (Tsom)' },
]

function useIntake(): Intake | null | undefined {
  const plan = usePlan()
  const profile = useProfile()
  const weights = useWeights()
  if (plan === undefined || profile === undefined || weights === undefined) return undefined
  if (!profile?.heightCm || !profile.birthYear) return null
  const weightKg = weights[weights.length - 1]?.kg ?? plan?.intake?.weightKg
  if (!weightKg) return null
  return {
    ...(plan?.intake ?? { where: 'gym', kit: [], weekdays: plan?.weekdays ?? [0, 2, 4], minutes: 60, level: 'beginner', favorites: [], avoid: '' }),
    goal: profile.goal ?? plan?.intake?.goal ?? 'muscle',
    sex: profile.sex,
    age: new Date().getFullYear() - profile.birthYear,
    heightCm: profile.heightCm,
    weightKg,
    targetKg: profile.targetKg,
    activity: profile.activity ?? 'medium',
  }
}

function Meals() {
  const intake = useIntake()
  const meals = useMealPlan()
  const prefs = useFoodPrefs()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  if (intake === undefined || meals === undefined || prefs === undefined) return null
  if (!intake) return <CoachCta title="Your coach needs a few details" text="Height, weight and goal set your calories. Takes a minute." />

  const targets = targetsFor(intake)
  const generate = async (p: FoodPrefs) => {
    setBusy(true)
    try {
      await saveFoodPrefs(p)
      const { meals: out } = await callCoach({ action: 'meals', intake, targets, prefs: p })
      await saveMealPlan({ createdAt: Date.now(), targets, prefs: p, out: out! })
      setEditing(false)
    } catch (e) {
      toast(e instanceof CoachError ? e.message : 'The coach could not write a meal plan right now', 'danger')
    }
    setBusy(false)
  }

  return (
    <>
      <TargetsCard targets={targets} eaten={meals ? mealTotals(meals.out.meals) : undefined} />
      {!meals || editing ? (
        <PrefsForm initial={prefs ?? meals?.prefs} busy={busy} onSubmit={generate} onCancel={meals ? () => setEditing(false) : undefined} />
      ) : (
        <MealDay meals={meals} intake={intake} targets={targets} onEdit={() => setEditing(true)} onRegenerate={() => generate(meals.prefs)} busy={busy} />
      )}
    </>
  )
}

function TargetsCard({ targets, eaten }: { targets: ReturnType<typeof targetsFor>; eaten?: ReturnType<typeof mealTotals> }) {
  const macros = [
    { label: 'Protein', g: targets.protein, color: 'var(--color-accent)' },
    { label: 'Carbs', g: targets.carbs, color: 'var(--color-info)' },
    { label: 'Fat', g: targets.fat, color: 'var(--color-warn)' },
  ]
  return (
    <Card className="dots p-4">
      <Label>Daily target</Label>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="num text-[38px] leading-none font-bold">{targets.kcal.toLocaleString('en')}</span>
        <span className="text-[14px] font-bold text-ink-3">kcal</span>
        {eaten && <span className="ml-auto text-[12.5px] font-bold text-ink-3">plan: {Math.round(eaten.kcal).toLocaleString('en')}</span>}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {macros.map((m) => (
          <div key={m.label}>
            <div className="flex items-baseline justify-between">
              <span className="text-[12.5px] font-bold text-ink-2">{m.label}</span>
              <span className="num text-[14px] font-bold">{m.g} g</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full" style={{ background: m.color }} />
          </div>
        ))}
      </div>
    </Card>
  )
}

function PrefsForm({ initial, busy, onSubmit, onCancel }: { initial?: FoodPrefs | null; busy: boolean; onSubmit: (p: FoodPrefs) => void; onCancel?: () => void }) {
  const [p, setP] = useState<FoodPrefs>(initial ?? { diet: 'any', cuisine: '', mealsPerDay: 4, avoid: '' })
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div>
        <Label className="mb-2">How you eat</Label>
        <div className="flex flex-wrap gap-1.5">
          {DIETS.map((d) => (
            <Chip key={d.id} on={p.diet === d.id} onClick={() => setP({ ...p, diet: d.id })}>
              {d.label}
            </Chip>
          ))}
        </div>
      </div>
      <div>
        <Label className="mb-2">Food you like</Label>
        <input
          value={p.cuisine}
          onChange={(e) => setP({ ...p, cuisine: e.target.value.slice(0, 80) })}
          placeholder="Ethiopian, Mediterranean, simple home cooking…"
          className="h-12 w-full rounded-full border border-line bg-raised px-4 text-[15px] font-semibold outline-none placeholder:text-ink-3 focus:border-accent/50"
        />
      </div>
      <div>
        <Label className="mb-2">Meals a day</Label>
        <div className="grid grid-cols-4 gap-1.5">
          {[2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => (haptic.select(), setP({ ...p, mealsPerDay: n }))}
              className={`press num h-11 rounded-[14px] text-[16px] font-bold ${p.mealsPerDay === n ? 'bg-ink text-page' : 'border border-line bg-raised text-ink-2'}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label className="mb-2">Anything to leave out?</Label>
        <input
          value={p.avoid}
          onChange={(e) => setP({ ...p, avoid: e.target.value.slice(0, 300) })}
          placeholder="Lactose, peanuts, pork…"
          className="h-12 w-full rounded-full border border-line bg-raised px-4 text-[15px] font-semibold outline-none placeholder:text-ink-3 focus:border-accent/50"
        />
      </div>
      <Button size="lg" icon={ForkKnifeIcon} disabled={busy} onClick={() => onSubmit(p)}>
        {busy ? 'Your coach is cooking…' : 'Write my meal plan'}
      </Button>
      {onCancel && (
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}

function MealDay({ meals, intake, targets, onEdit, onRegenerate, busy }: { meals: MealPlan; intake: Intake; targets: ReturnType<typeof targetsFor>; onEdit: () => void; onRegenerate: () => void; busy: boolean }) {
  const stale = Math.abs(meals.targets.kcal - targets.kcal) > 100
  return (
    <>
      {meals.out.summary && <CoachNote text={meals.out.summary} />}
      {stale && (
        <button onClick={onRegenerate} className="mt-3 w-full rounded-[16px] bg-warn-soft px-3.5 py-3 text-left text-[13.5px] font-semibold text-warn">
          Your target moved to {targets.kcal.toLocaleString('en')} kcal since this plan was written. Tap to refresh it.
        </button>
      )}
      <div className="mt-3 flex flex-col gap-2">
        {meals.out.meals.map((m) => {
          const t = mealTotals(m)
          return (
            <Card key={m.name} className="p-3.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[16px] font-black tracking-tight">{m.name}</span>
                <span className="num text-[13px] font-bold text-ink-3">
                  {Math.round(t.kcal)} kcal · {Math.round(t.protein)} g P
                </span>
              </div>
              <div className="mt-2 flex flex-col gap-1">
                {m.items.map((it, i) => (
                  <div key={i} className="flex items-baseline gap-2 text-[14px]">
                    <span className="min-w-0 flex-1 font-semibold">
                      {it.food} <span className="text-ink-3">· {it.amount}</span>
                    </span>
                    <span className="num shrink-0 text-[12.5px] font-bold text-ink-3">{Math.round(it.kcal)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )
        })}
      </div>
      {meals.out.tips.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5 px-1">
          {meals.out.tips.map((t) => (
            <li key={t} className="flex gap-2 text-[13.5px] leading-snug font-semibold text-ink-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              {t}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4">
        <CoachAsk
          placeholder="Swap a food, cheaper, more protein…"
          ask={async (message) => {
            const { meals: out } = await callCoach({ action: 'meals', intake, targets, prefs: meals.prefs, current: meals.out, message })
            return {
              reply: out!.reply,
              preview: (
                <div className="flex flex-col gap-1.5">
                  {out!.meals.map((m) => (
                    <div key={m.name} className="rounded-[14px] bg-raised-2 px-3 py-2">
                      <div className="text-[14px] font-extrabold">{m.name}</div>
                      <div className="text-[12.5px] font-semibold text-ink-2">{m.items.map((i) => i.food).join(', ')}</div>
                    </div>
                  ))}
                </div>
              ),
              apply: async () => {
                await saveMealPlan({ ...meals, createdAt: Date.now(), targets, out: out! })
              },
            }
          }}
        />
      </div>
      <div className="mt-4 flex justify-center gap-5">
        <IconButton icon={ArrowsClockwiseIcon} label="Write a new day" tone="plain" onClick={onRegenerate} className={busy ? 'animate-spin' : ''} />
        <IconButton icon={SlidersHorizontalIcon} label="Change food preferences" tone="plain" onClick={onEdit} />
      </div>
    </>
  )
}
