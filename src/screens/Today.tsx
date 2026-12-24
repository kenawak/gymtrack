import { ArrowRightIcon, CalendarCheckIcon, CheckIcon, FlameIcon, PlayIcon, PlusIcon, SparkleIcon } from '@phosphor-icons/react'
import { Art } from '../components/Art'
import { planStatus } from '../lib/plans'
import { usePlan } from './Plans'
import { Button, Card, Empty, Label, Page } from '../components/ui'
import { getExercise } from '../lib/catalog'
import { loadSample, useProfile, useRoutines, useStats } from '../lib/data'
import type { Routine, Session } from '../lib/db'
import { dayKey, duration, fmtDate, plural, relativeDay, startOfWeek, tonnage } from '../lib/format'
import { useLive } from '../lib/live'
import { toast, useNav } from '../lib/nav'
import { sessionTotals } from '../lib/stats'
import { tgFirstName } from '../lib/tg'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Late one' : h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening'
}

export function Today() {
  const profile = useProfile()
  const stats = useStats()
  const allRoutines = useRoutines()
  const routines = allRoutines?.filter((r) => !r.planId)
  const plan = usePlan()
  const push = useNav((n) => n.push)
  const start = useLive((l) => l.start)
  const live = useLive((l) => l.session)
  if (!profile || !stats) return null
  const st = plan && allRoutines ? planStatus(plan, allRoutines, stats.sessions) : null

  const name = profile.name || tgFirstName()
  const goal = plan?.weekdays.length ?? profile.weeklyGoal
  const week = startOfWeek(Date.now())
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(week)
    d.setDate(d.getDate() + i)
    return d
  })
  const done = stats.thisWeek
  const weekVolume = stats.weeks[11].volume
  const weekSets = stats.sessions.filter((s) => s.startedAt >= week.getTime()).reduce((n, s) => n + sessionTotals(s).sets, 0)
  const vol = tonnage(weekVolume, profile.unit)
  const recent = [...stats.sessions].reverse().slice(0, 3)

  const startRoutine = async (r: Routine) => {
    if (live) return push({ name: 'live' })
    await start({ name: r.name, routineId: r.id, items: r.items })
    push({ name: 'live' })
  }

  return (
    <Page kicker={fmtDate(Date.now(), { weekday: 'long', month: 'long', day: 'numeric' })} title={`${greeting()}${name ? `, ${name}` : ''}`}>
      <Card className="dots relative mt-2 overflow-hidden p-5">
        <Label>{st && plan ? `Week ${st.week} · ${plan.name}` : 'This week'}</Label>
        <h2 className="mt-2 text-[30px] leading-[1.05] font-black tracking-[-0.04em]">
          {st?.next && !live ? (
            st.trainToday ? (
              <>
                Today: <span className="text-accent">{st.next.name}</span>
              </>
            ) : st.doneToday ? (
              <>
                Done for today. <span className="text-accent">{st.next.name}</span> is next.
              </>
            ) : (
              <>
                Rest day. <span className="text-accent">{st.next.name}</span> on {fmtDate(st.nextDate.getTime(), { weekday: 'long' })}.
              </>
            )
          ) : done >= goal ? (
            <>
              Goal hit. <span className="text-accent">{plural(done, 'workout')}</span> in.
            </>
          ) : done === 0 ? (
            <>
              Fresh week. <span className="text-accent">{goal} workouts</span> to go.
            </>
          ) : (
            <>
              <span className="text-accent">
                {done} of {goal}
              </span>{' '}
              workouts done
            </>
          )}
        </h2>
        {st?.next && !live && (
          <button onClick={() => push({ name: 'plan' })} className="mt-3 flex items-center gap-2 text-left">
            <div className="flex -space-x-2">
              {st.next.items.slice(0, 4).map((it) => (
                <div key={it.exId} className="grid size-9 place-items-center rounded-full border-2 border-raised bg-raised-2 text-ink/85">
                  <Art exId={it.exId} className="size-7" />
                </div>
              ))}
            </div>
            <span className="text-[13px] font-semibold text-ink-2">
              {st.next.items.length} exercises · about {plan!.input.minutes} min
            </span>
          </button>
        )}
        <div className="mt-5 flex justify-between">
          {days.map((d, k) => {
            const key = dayKey(d)
            const trained = stats.days.has(key)
            const today = key === dayKey(Date.now())
            const future = d.getTime() > Date.now()
            const planned = plan?.weekdays.includes(k)
            return (
              <div key={key} className="relative flex flex-col items-center gap-1.5">
                {planned && !trained && <span className="absolute -bottom-2 size-1 rounded-full bg-accent" />}
                <span className={`label ${today ? 'text-ink' : ''}`}>{d.toLocaleDateString('en', { weekday: 'narrow' })}</span>
                <span
                  className={`grid size-9 place-items-center rounded-full text-[13px] font-extrabold ${
                    trained
                      ? 'bg-accent text-on-accent'
                      : today
                        ? 'border-2 border-accent/70 text-ink'
                        : future
                          ? 'bg-raised-2/50 text-ink-3'
                          : 'bg-raised-2 text-ink-3'
                  }`}
                >
                  {trained ? <CheckIcon size={15} weight="bold" /> : d.getDate()}
                </span>
              </div>
            )
          })}
        </div>
        {live ? (
          <Button icon={PlayIcon} className="mt-5 w-full" onClick={() => push({ name: 'live' })}>
            Back to your workout
          </Button>
        ) : st?.next ? (
          <div className="mt-5 flex gap-2">
            <Button icon={PlayIcon} variant={st.trainToday ? 'primary' : 'secondary'} className="flex-1" onClick={() => startRoutine(st.next!)}>
              {st.trainToday ? `Start ${st.next.name}` : 'Train anyway'}
            </Button>
            <Button variant="secondary" onClick={() => push({ name: 'train' })}>
              Freestyle
            </Button>
          </div>
        ) : (
          <Button icon={PlayIcon} className="mt-5 w-full" onClick={() => push({ name: 'train' })}>
            Start a workout
          </Button>
        )}
      </Card>

      {plan === null && (
        <Card onClick={() => push({ name: 'plans' })} className="mt-3 flex items-center gap-3 border-accent/25 p-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
            <CalendarCheckIcon size={21} weight="bold" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-extrabold">Follow a plan</div>
            <div className="text-[13px] font-semibold text-ink-2">Ready-made or built for your days, kit and goals</div>
          </div>
          <ArrowRightIcon size={16} className="text-ink-3" />
        </Card>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <MiniStat label="Volume" value={vol.value} unit={vol.unit} />
        <MiniStat label="Sets" value={String(weekSets)} />
        <MiniStat label="Streak" value={String(stats.streak)} unit={stats.streak === 1 ? 'day' : 'days'} icon />
      </div>

      <div className="mt-7 mb-3 flex items-end justify-between">
        <Label>{plan ? 'Your plan' : 'Routines'}</Label>
        <button onClick={() => push(plan ? { name: 'plan' } : { name: 'routines' })} className="text-[13px] font-bold text-ink-2">
          {plan ? 'Open plan' : 'See all'}
        </button>
      </div>
      <div className="scroll-hide -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
        {(plan ? (plan.dayIds.map((id) => allRoutines?.find((r) => r.id === id)).filter(Boolean) as Routine[]) : routines)?.map((r) => (
          <RoutineCard key={r.id} routine={r} onStart={() => startRoutine(r)} onOpen={() => push({ name: 'routine', id: r.id })} />
        ))}
        <button
          onClick={() => push({ name: 'routine' })}
          className="press flex h-[132px] w-[120px] shrink-0 flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line-2 text-ink-2"
        >
          <PlusIcon size={22} weight="bold" />
          <span className="text-[13px] font-bold">New routine</span>
        </button>
      </div>

      <div className="mt-7 mb-3 flex items-end justify-between">
        <Label>Recent</Label>
        {recent.length > 0 && (
          <button onClick={() => push({ name: 'history' })} className="text-[13px] font-bold text-ink-2">
            History
          </button>
        )}
      </div>
      {recent.length ? (
        <div className="flex flex-col gap-2">
          {recent.map((s) => (
            <SessionRow key={s.id} session={s} unit={profile.unit} onClick={() => push({ name: 'session', id: s.id })} />
          ))}
        </div>
      ) : (
        <Empty
          icon={SparkleIcon}
          title="Your first workout goes here"
          text="Tap the muscles you want to train and a session builds itself. Or look around with a few weeks of made-up training."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await loadSample()
                toast('Sample data loaded', 'sage')
              }}
            >
              Try with sample data
            </Button>
          }
        />
      )}
    </Page>
  )
}

function MiniStat({ label, value, unit, icon }: { label: string; value: string; unit?: string; icon?: boolean }) {
  return (
    <div className="rounded-[18px] border border-line bg-raised px-3.5 py-3">
      <Label>{label}</Label>
      <div className="mt-1.5 flex items-baseline gap-1">
        {icon && <FlameIcon size={16} weight="fill" className="self-center text-accent" />}
        <span className="num text-[22px] leading-none font-bold">{value}</span>
        {unit && <span className="text-[12px] font-bold text-ink-3">{unit}</span>}
      </div>
    </div>
  )
}

function RoutineCard({ routine, onStart, onOpen }: { routine: Routine; onStart: () => void; onOpen: () => void }) {
  const names = routine.items.slice(0, 3).map((i) => getExercise(i.exId)?.name.replace(/^(Barbell|Dumbbell|Cable|Machine) /, ''))
  return (
    <div onClick={onOpen} className="press relative flex h-[132px] w-[164px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-card border border-line bg-raised p-3.5">
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: routine.color }} />
      <div className="text-[17px] font-black tracking-tight">{routine.name}</div>
      <div className="mt-1 line-clamp-2 text-[12px] leading-snug font-semibold text-ink-3">{names.join(' · ')}</div>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onStart()
        }}
        className="press mt-auto flex items-center gap-1.5 self-start rounded-full bg-raised-3 py-1.5 pr-3 pl-2.5 text-[12.5px] font-extrabold"
      >
        <PlayIcon size={12} weight="fill" style={{ color: routine.color }} />
        Start
      </button>
    </div>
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
