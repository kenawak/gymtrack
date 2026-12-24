import { ArrowRightIcon, CheckIcon, ForkKnifeIcon, PlayIcon, ScalesIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Art } from '../components/Art'
import { Button, Card, Label, Page } from '../components/ui'
import { WeightLog } from '../components/WeightLog'
import { getExercise } from '../lib/catalog'
import { mealTotals, useMealPlan } from '../lib/coach'
import { useProfile, useRoutines, useStats, useWeights } from '../lib/data'
import type { Routine, Session } from '../lib/db'
import { dayKey, duration, fmtDate, plural, relativeDay, startOfWeek, tonnage, toUnit, trim } from '../lib/format'
import { useLive } from '../lib/live'
import { useNav } from '../lib/nav'
import { planStatus } from '../lib/plans'
import { sessionTotals } from '../lib/stats'
import { tgFirstName } from '../lib/tg'
import { CoachCta } from './Coach'
import { usePlan } from './Plans'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Late one' : h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening'
}

export function Today() {
  const profile = useProfile()
  const stats = useStats()
  const routines = useRoutines()
  const plan = usePlan()
  const push = useNav((n) => n.push)
  const start = useLive((l) => l.start)
  const live = useLive((l) => l.session)
  if (!profile || !stats || plan === undefined) return null

  const name = profile.name || tgFirstName()
  const st = plan && routines ? planStatus(plan, routines, stats.sessions) : null
  const week = startOfWeek(Date.now())
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(week)
    d.setDate(d.getDate() + i)
    return d
  })
  const startRoutine = async (r: Routine) => {
    if (live) return push({ name: 'live' })
    await start({ name: r.name, routineId: r.id, items: r.items })
    push({ name: 'live' })
  }

  return (
    <Page kicker={fmtDate(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' })} title={`${greeting()}${name ? `, ${name}` : ''}`}>
      {!plan ? (
        <div className="mt-2">
          <CoachCta />
          <button onClick={() => push({ name: 'train' })} className="mt-3 w-full text-center text-[13.5px] font-bold text-ink-2">
            Or just start a workout
          </button>
        </div>
      ) : (
        <Card className="dots relative mt-2 overflow-hidden p-5">
          <Label>{st ? `Week ${st.week} · ${plan.name}` : plan.name}</Label>
          <h2 className="mt-2 text-[30px] leading-[1.05] font-black tracking-[-0.04em]">
            {live ? (
              <>
                Workout <span className="text-accent">in progress</span>
              </>
            ) : st?.next && st.trainToday ? (
              <>
                Today: <span className="text-accent">{st.next.name}</span>
              </>
            ) : st?.next && st.doneToday ? (
              <>
                Done for today. <span className="text-accent">{st.next.name}</span> is next.
              </>
            ) : st?.next ? (
              <>
                Rest day. <span className="text-accent">{st.next.name}</span> on {fmtDate(st.nextDate.getTime(), { weekday: 'long' })}.
              </>
            ) : (
              plan.name
            )}
          </h2>
          {st?.next && !live && (
            <button onClick={() => push({ name: 'routine', id: st.next!.id })} className="mt-3 flex items-center gap-2 text-left">
              <div className="flex -space-x-2">
                {st.next.items.slice(0, 4).map((it) => (
                  <div key={it.exId} className="grid size-9 place-items-center rounded-full border-2 border-raised bg-raised-2 text-ink/85">
                    <Art exId={it.exId} className="size-7" />
                  </div>
                ))}
              </div>
              <span className="text-[13px] font-semibold text-ink-2">
                {st.next.items.length} exercises · about {plan.intake?.minutes ?? plan.input.minutes} min
              </span>
            </button>
          )}
          <div className="mt-5 flex justify-between">
            {days.map((d, k) => {
              const key = dayKey(d)
              const trained = stats.days.has(key)
              const today = key === dayKey(Date.now())
              const planned = plan.weekdays.includes(k)
              return (
                <div key={key} className="relative flex flex-col items-center gap-1.5">
                  {planned && !trained && <span className="absolute -bottom-2 size-1 rounded-full bg-accent" />}
                  <span className={`label ${today ? 'text-ink' : ''}`}>{d.toLocaleDateString('en', { weekday: 'narrow' })}</span>
                  <span
                    className={`grid size-9 place-items-center rounded-full text-[13px] font-extrabold ${
                      trained ? 'bg-accent text-on-accent' : today ? 'border-2 border-accent/70 text-ink' : 'bg-raised-2 text-ink-3'
                    }`}
                  >
                    {trained ? <CheckIcon size={15} weight="bold" /> : d.getDate()}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="mt-5 flex gap-2">
            {live ? (
              <Button icon={PlayIcon} className="flex-1" onClick={() => push({ name: 'live' })}>
                Back to your workout
              </Button>
            ) : st?.next ? (
              <Button icon={PlayIcon} variant={st.trainToday ? 'primary' : 'secondary'} className="flex-1" onClick={() => startRoutine(st.next!)}>
                {st.trainToday ? `Start ${st.next.name}` : 'Train anyway'}
              </Button>
            ) : null}
          </div>
        </Card>
      )}

      <WeightRow unit={profile.unit} />
      <MealsRow />
    </Page>
  )
}

function WeightRow({ unit }: { unit: 'kg' | 'lb' }) {
  const weights = useWeights()
  const [open, setOpen] = useState(false)
  if (!weights) return null
  const last = weights[weights.length - 1]
  const today = last && new Date(last.at).toDateString() === new Date().toDateString()
  const weekAgo = weights.filter((w) => w.at <= Date.now() - 6 * 86400000).pop()
  const delta = last && weekAgo ? last.kg - weekAgo.kg : null
  return (
    <>
      <Card onClick={() => setOpen(true)} className="mt-3 flex items-center gap-3 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-info-soft text-info">
          <ScalesIcon size={21} weight="bold" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-extrabold">{today ? `${trim(toUnit(last.kg, unit))} ${unit} today` : "Log today's weight"}</div>
          <div className="text-[13px] font-semibold text-ink-2">
            {delta != null
              ? `${delta > 0 ? '+' : ''}${trim(toUnit(delta, unit))} ${unit} vs a week ago`
              : today
                ? 'Your trend shows up in Progress'
                : last
                  ? `Last: ${trim(toUnit(last.kg, unit))} ${unit}, ${relativeDay(last.at).toLowerCase()}`
                  : 'Takes two seconds'}
          </div>
        </div>
        <ArrowRightIcon size={16} className="text-ink-3" />
      </Card>
      <WeightLog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

function MealsRow() {
  const meals = useMealPlan()
  const { setTab } = useNav()
  if (meals === undefined) return null
  const t = meals ? mealTotals(meals.out.meals) : null
  return (
    <Card onClick={() => setTab('plan')} className="mt-3 flex items-center gap-3 p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sage-soft text-sage">
        <ForkKnifeIcon size={21} weight="bold" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-extrabold">{meals ? `${meals.targets.kcal.toLocaleString('en')} kcal today` : 'Get a meal plan'}</div>
        <div className="text-[13px] font-semibold text-ink-2">
          {meals && t ? `${meals.targets.protein} g protein · ${meals.out.meals.length} meals planned` : 'Your coach writes a day of eating for your goal'}
        </div>
      </div>
      <ArrowRightIcon size={16} className="text-ink-3" />
    </Card>
  )
}

export function SessionRow({ session, unit, onClick }: { session: Session; unit: 'kg' | 'lb'; onClick: () => void }) {
  const t = sessionTotals(session)
  const vol = tonnage(t.volume, unit)
  const names = session.exercises.map((e) => getExercise(e.exId)?.name).filter(Boolean)
  return (
    <Card onClick={onClick} className="flex items-center gap-3 p-3.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-[16px] font-extrabold">{session.name}</span>
          <span className="label shrink-0">{relativeDay(session.startedAt)}</span>
        </div>
        <div className="mt-0.5 truncate text-[13px] font-semibold text-ink-3">{names.join(', ')}</div>
        <div className="mt-2 flex gap-3 text-[12.5px] font-bold text-ink-2">
          <span>{duration(t.ms)}</span>
          <span>{plural(t.sets, 'set')}</span>
          {t.volume > 0 && (
            <span>
              {vol.value} {vol.unit}
            </span>
          )}
        </div>
      </div>
      <ArrowRightIcon size={16} className="text-ink-3" />
    </Card>
  )
}
