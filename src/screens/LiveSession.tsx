import {
  ArrowDownIcon,
  ArrowsClockwiseIcon,
  ArrowUpIcon,
  CaretDownIcon,
  DotsThreeIcon,
  FlagCheckeredIcon,
  InfoIcon,
  PlusIcon,
  TargetIcon,
  TimerIcon,
  TrashIcon,
  TrendUpIcon,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Art } from '../components/Art'
import { Button, Check, Empty, IconButton, Label, Ring, Sheet, Stepper, Tag, useTick } from '../components/ui'
import { getExercise, modeOf, muscleLabel } from '../lib/catalog'
import { useProfile, useStats } from '../lib/data'
import type { Profile, SessionExercise, SetType, WorkSet } from '../lib/db'
import { clock, fromUnit, plural, seconds, toUnit, tonnage, trim, weight } from '../lib/format'
import { useLive } from '../lib/live'
import { toast, useNav, usePicker } from '../lib/nav'
import { primeBell, ringBell } from '../lib/sound'
import { lastSets, sessionTotals } from '../lib/stats'
import { haptic } from '../lib/tg'

const TYPES: SetType[] = ['normal', 'warmup', 'drop', 'failure']
const TYPE_MARK: Record<SetType, string> = { normal: '', warmup: 'W', drop: 'D', failure: 'F' }

export function LiveSession() {
  const live = useLive()
  const profile = useProfile()
  const stats = useStats()
  const { pop, push, reset } = useNav()
  const setOnPick = usePicker((p) => p.setOnPick)
  const [open, setOpen] = useState<string | null>(null)
  const [menu, setMenu] = useState<SessionExercise | null>(null)
  const [finishing, setFinishing] = useState(false)
  useTick(1000, !!live.session)

  const s = live.session
  const current = s?.exercises.find((e) => e.sets.some((x) => !x.done))
  const openKey = open ?? current?.key ?? null

  if (!s || !profile) {
    return (
      <div className="px-4 pt-[calc(var(--safe-top)+60px)]">
        <Empty icon={TimerIcon} title="No workout running" text="Start one from Today." action={<Button onClick={pop}>Back</Button>} />
      </div>
    )
  }

  const t = sessionTotals(s)
  const vol = tonnage(t.volume, profile.unit)
  const doneEx = s.exercises.filter((e) => e.sets.length && e.sets.every((x) => x.done)).length

  const addExercises = () => {
    setOnPick((ids) => void live.addExercises(ids))
    push({ name: 'pick', purpose: 'live' })
  }

  const toggle = (e: SessionExercise, i: number) => {
    primeBell()
    live.toggleSet(e.key, i, profile.restSec)
    const after = useLive.getState().session?.exercises.find((x) => x.key === e.key)
    if (after?.sets.every((x) => x.done)) {
      const next = useLive.getState().session?.exercises.find((x) => x.sets.some((y) => !y.done))
      setOpen(next?.key ?? null)
    }
  }

  return (
    <div className="glow min-h-full pb-[calc(var(--safe-bottom)+150px)]">
      <header className="sticky top-0 z-20 bg-page/85 px-4 pt-[calc(var(--safe-top)+8px)] pb-3 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <IconButton icon={CaretDownIcon} label="Minimize" onClick={pop} />
          <div className="flex flex-1 items-center gap-2">
            <span className="pulse-dot size-2 rounded-full bg-accent" />
            <Label className="text-ink-2">In progress</Label>
          </div>
          <span className="num text-[20px] font-bold">{clock(Date.now() - s.startedAt)}</span>
          <Button size="sm" variant="white" icon={FlagCheckeredIcon} onClick={() => setFinishing(true)} className="ml-1">
            Finish
          </Button>
        </div>
        <div className="mt-3 flex gap-1">
          {s.exercises.map((e) => {
            const d = e.sets.filter((x) => x.done).length
            return (
              <div key={e.key} className="h-1 flex-1 overflow-hidden rounded-full bg-raised-3">
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${e.sets.length ? (d / e.sets.length) * 100 : 0}%` }} />
              </div>
            )
          })}
        </div>
        <div className="mt-2 flex justify-between">
          <Label>
            {s.name} · {doneEx} of {s.exercises.length} done
          </Label>
          <Label>
            {plural(t.sets, 'set')}
            {t.volume ? ` · ${vol.value} ${vol.unit}` : ''}
          </Label>
        </div>
      </header>

      <div className="flex flex-col gap-2.5 px-4 pt-1">
        {s.exercises.map((e) =>
          e.key === openKey ? (
            <ExerciseCard key={e.key} ex={e} profile={profile} last={lastSets(stats, e.exId)} onToggle={(i) => toggle(e, i)} onMenu={() => setMenu(e)} />
          ) : (
            <CollapsedRow key={e.key} ex={e} onClick={() => setOpen(e.key)} />
          ),
        )}
        <button
          onClick={addExercises}
          className="press flex h-14 items-center justify-center gap-2 rounded-card border border-dashed border-line-2 text-[14px] font-bold text-ink-2"
        >
          <PlusIcon size={16} weight="bold" /> Add exercise
        </button>
      </div>

      <RestBar />

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu ? getExercise(menu.exId)?.name : ''}>
        {menu && (
          <div className="flex flex-col gap-1.5">
            <MenuItem icon={InfoIcon} label="How to do it" onClick={() => (setMenu(null), push({ name: 'exercise', id: menu.exId }))} />
            <MenuItem
              icon={ArrowsClockwiseIcon}
              label="Swap for another exercise"
              onClick={() => {
                setMenu(null)
                setOnPick((ids) => ids[0] && void live.replaceExercise(menu.key, ids[0]))
                push({ name: 'pick', purpose: 'live' })
              }}
            />
            <MenuItem icon={ArrowUpIcon} label="Move up" onClick={() => (live.moveExercise(menu.key, -1), setMenu(null))} />
            <MenuItem icon={ArrowDownIcon} label="Move down" onClick={() => (live.moveExercise(menu.key, 1), setMenu(null))} />
            <MenuItem icon={TrashIcon} label="Remove from workout" danger onClick={() => (live.removeExercise(menu.key), setMenu(null))} />
          </div>
        )}
      </Sheet>

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Finish workout?">
        <FinishBody
          done={t.sets}
          left={s.exercises.reduce((n, e) => n + e.sets.filter((x) => !x.done).length, 0)}
          onFinish={async () => {
            setFinishing(false)
            const summary = await live.finish()
            reset()
            if (!summary) toast('Nothing was ticked, so nothing was saved')
          }}
          onDiscard={async () => {
            setFinishing(false)
            await live.discard()
            reset()
            toast('Workout discarded')
          }}
          onCancel={() => setFinishing(false)}
        />
      </Sheet>
    </div>
  )
}

function FinishBody({ done, left, onFinish, onDiscard, onCancel }: { done: number; left: number; onFinish: () => void; onDiscard: () => void; onCancel: () => void }) {
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  return (
    <div>
      <p className="text-[15px] font-semibold text-ink-2">
        {done ? (
          <>
            <span className="font-extrabold text-ink">{plural(done, 'set')}</span> will be saved.
            {left > 0 && ` ${left} unticked ${left === 1 ? 'set is' : 'sets are'} left out.`}
          </>
        ) : (
          'No sets are ticked yet, so there is nothing to save.'
        )}
      </p>
      <div className="mt-5 flex flex-col gap-2">
        {done > 0 && (
          <Button size="lg" icon={FlagCheckeredIcon} onClick={onFinish}>
            Finish and save
          </Button>
        )}
        <Button size="lg" variant="secondary" onClick={onCancel}>
          Keep going
        </Button>
        {confirmDiscard ? (
          <Button size="lg" variant="danger" icon={TrashIcon} onClick={onDiscard}>
            Yes, throw this workout away
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>
            Discard workout
          </Button>
        )}
      </div>
    </div>
  )
}

function MenuItem({ icon: I, label, onClick, danger }: { icon: typeof InfoIcon; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`press flex h-13 items-center gap-3 rounded-[16px] bg-raised-2 px-4 text-[15px] font-bold ${danger ? 'text-danger' : ''}`}>
      <I size={19} weight="bold" className={danger ? '' : 'text-ink-2'} />
      {label}
    </button>
  )
}

function CollapsedRow({ ex, onClick }: { ex: SessionExercise; onClick: () => void }) {
  const e = getExercise(ex.exId)
  const done = ex.sets.filter((x) => x.done).length
  const all = ex.sets.length > 0 && done === ex.sets.length
  return (
    <button onClick={onClick} className={`press flex items-center gap-3 rounded-card border border-line bg-raised p-2.5 text-left ${all ? 'opacity-60' : ''}`}>
      <div className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-raised-2">
        <Art exId={ex.exId} className="size-10" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-extrabold">{e?.name}</div>
        <div className="text-[12.5px] font-semibold text-ink-3">{e && muscleLabel(e.primary)}</div>
      </div>
      <Ring progress={ex.sets.length ? done / ex.sets.length : 0} size={38} stroke={3.5} color={all ? 'var(--color-sage)' : undefined}>
        <span className="num text-[11px] font-bold">
          {done}/{ex.sets.length}
        </span>
      </Ring>
    </button>
  )
}

function ExerciseCard({
  ex,
  profile,
  last,
  onToggle,
  onMenu,
}: {
  ex: SessionExercise
  profile: Profile
  last?: WorkSet[]
  onToggle: (i: number) => void
  onMenu: () => void
}) {
  const e = getExercise(ex.exId)
  const live = useLive()
  const ref = useRef<HTMLDivElement>(null)
  const mode = modeOf(e)
  const u = profile.unit
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [])
  if (!e) return null
  const lastText =
    last &&
    last
      .map((x) =>
        mode === 'time' ? seconds(x.sec ?? 0) : mode === 'cardio' ? `${trim((x.sec ?? 0) / 60, 0)} min${x.km ? ` · ${x.km} km` : ''}` : x.kg ? `${weight(x.kg, u)} × ${x.reps}` : `${x.reps} reps`,
      )
      .join('  ·  ')

  return (
    <div ref={ref} className="animate-rise scroll-mt-40 overflow-hidden rounded-card border border-line-2 bg-raised">
      <div className="dots relative grid h-44 place-items-center bg-raised-2/60">
        <Art exId={ex.exId} animate eager className="size-40 text-ink" />
        <div className="absolute top-3 left-3 flex gap-1.5">
          <Tag tone="accent">{muscleLabel(e.primary)}</Tag>
          <Tag>{e.equipment}</Tag>
        </div>
        <IconButton icon={DotsThreeIcon} label="Exercise options" onClick={onMenu} className="absolute top-2.5 right-2.5" />
      </div>
      <div className="p-3.5">
        <h2 className="text-[21px] leading-tight font-black tracking-[-0.02em]">{e.name}</h2>
        {(ex.target || ex.bump) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ex.target && (ex.target.reps || ex.target.sec) && (
              <Tag icon={TargetIcon}>
                {ex.sets.length} × {ex.target.sec ? seconds(ex.target.sec) : `${ex.target.reps}${ex.target.repsMax ? `–${ex.target.repsMax}` : ''}`}
              </Tag>
            )}
            {ex.target?.rest && <Tag icon={TimerIcon}>{clock(ex.target.rest * 1000)} rest</Tag>}
            {ex.bump && (
              <Tag tone="sage" icon={TrendUpIcon}>
                +{weight(ex.bump, u)} {u}, you hit {ex.target?.repsMax} on every set
              </Tag>
            )}
          </div>
        )}
        {lastText && (
          <div className="mt-1 truncate text-[12.5px] font-semibold whitespace-pre text-ink-3">
            <span className="label mr-1.5">Last</span>
            {lastText}
          </div>
        )}

        <div className="mt-3.5 mb-1.5 grid grid-cols-[34px_1fr_1fr_44px] items-center gap-2 px-0.5">
          <Label>Set</Label>
          {mode === 'weight' && (
            <>
              <Label className="text-center">Reps</Label>
              <Label className="text-center">{u}</Label>
            </>
          )}
          {mode === 'time' && <Label className="col-span-2 text-center">Time</Label>}
          {mode === 'cardio' && (
            <>
              <Label className="text-center">Minutes</Label>
              <Label className="text-center">km</Label>
            </>
          )}
          <span />
        </div>
        <div className="flex flex-col gap-1.5">
          {ex.sets.map((x, i) => {
            const type = x.type ?? 'normal'
            const n = ex.sets.slice(0, i + 1).filter((y) => (y.type ?? 'normal') !== 'warmup').length
            return (
              <div key={i} className="grid grid-cols-[34px_1fr_1fr_44px] items-center gap-2">
                <button
                  onClick={() => {
                    haptic.select()
                    live.updateSet(ex.key, i, { type: TYPES[(TYPES.indexOf(type) + 1) % TYPES.length] })
                  }}
                  onContextMenu={(ev) => {
                    ev.preventDefault()
                    if (ex.sets.length > 1) live.removeSet(ex.key, i)
                  }}
                  aria-label="Set type"
                  className={`num grid h-11 place-items-center rounded-full text-[15px] font-bold ${
                    type === 'warmup' ? 'bg-warn-soft text-warn' : type === 'drop' ? 'bg-info-soft text-info' : type === 'failure' ? 'bg-danger-soft text-danger' : 'text-ink-2'
                  }`}
                >
                  {TYPE_MARK[type] || n}
                </button>
                {mode === 'weight' && (
                  <>
                    <Stepper value={x.reps} step={1} min={0} done={x.done} onChange={(v) => live.updateSet(ex.key, i, { reps: Math.round(v) })} />
                    <Stepper
                      value={x.kg != null ? Math.round(toUnit(x.kg, u) * 4) / 4 : undefined}
                      step={u === 'kg' ? 2.5 : 5}
                      done={x.done}
                      placeholder={e.equipment === 'Bodyweight' ? 'BW' : '–'}
                      format={(v) => trim(v, 2)}
                      onChange={(v) => live.updateSet(ex.key, i, { kg: v ? fromUnit(v, u) : undefined })}
                    />
                  </>
                )}
                {mode === 'time' && (
                  <div className="col-span-2">
                    <Stepper value={x.sec} step={5} done={x.done} format={(v) => seconds(v)} onChange={(v) => live.updateSet(ex.key, i, { sec: Math.round(v) })} />
                  </div>
                )}
                {mode === 'cardio' && (
                  <>
                    <Stepper value={x.sec != null ? x.sec / 60 : undefined} step={1} done={x.done} format={(v) => trim(v, 0)} onChange={(v) => live.updateSet(ex.key, i, { sec: Math.round(v * 60) })} />
                    <Stepper value={x.km} step={0.5} done={x.done} format={(v) => trim(v, 2)} onChange={(v) => live.updateSet(ex.key, i, { km: v || undefined })} />
                  </>
                )}
                <Check on={x.done} onClick={() => onToggle(i)} />
              </div>
            )
          })}
        </div>
        <div className="mt-2.5 flex gap-2">
          <button onClick={() => live.addSet(ex.key)} className="press flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-raised-2 text-[13.5px] font-bold text-ink-2">
            <PlusIcon size={14} weight="bold" /> Add set
          </button>
          {ex.sets.length > 1 && (
            <button
              onClick={() => live.removeSet(ex.key, ex.sets.length - 1)}
              aria-label="Remove last set"
              className="press grid h-10 w-12 place-items-center rounded-full bg-raised-2 text-ink-3"
            >
              <TrashIcon size={15} weight="bold" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Rings the bell when rest runs out, wherever the user is in the app. */
export function RestAlarm() {
  const rest = useLive((l) => l.rest)
  const endRest = useLive((l) => l.endRest)
  useEffect(() => {
    if (!rest) return
    const fire = () => {
      ringBell()
      haptic.alarm()
      toast('Rest is over. Next set.')
      endRest()
    }
    const left = rest.endsAt - Date.now()
    if (left <= 0) return fire()
    const t = setTimeout(fire, left)
    return () => clearTimeout(t)
  }, [rest, endRest])
  return null
}

/** Rest countdown that rides above the workout once a set is ticked. */
function RestBar() {
  const rest = useLive((l) => l.rest)
  const { nudgeRest, endRest } = useLive()
  useTick(250, !!rest)
  const left = rest ? rest.endsAt - Date.now() : 0
  if (!rest || left <= 0) return null
  return (
    <div className="animate-rise fixed inset-x-3 bottom-[calc(var(--safe-bottom)+12px)] z-30 flex items-center gap-3 rounded-[26px] border border-accent/25 bg-raised-2/95 p-3 shadow-[0_20px_50px_-10px_rgb(0_0_0/0.9)] backdrop-blur-xl">
      <Ring progress={left / (rest.total * 1000)} size={56} stroke={4.5}>
        <TimerIcon size={20} weight="bold" className="text-accent" />
      </Ring>
      <div className="min-w-0 flex-1">
        <Label>Resting</Label>
        <div className="num text-[30px] leading-none font-bold">{clock(left + 999)}</div>
      </div>
      <button onClick={() => nudgeRest(-15)} className="press num h-11 rounded-full bg-raised-3 px-3 text-[14px] font-bold">
        −15
      </button>
      <button onClick={() => nudgeRest(15)} className="press num h-11 rounded-full bg-raised-3 px-3 text-[14px] font-bold">
        +15
      </button>
      <button onClick={endRest} className="press h-11 rounded-full bg-accent px-4 text-[14px] font-extrabold text-on-accent">
        Skip
      </button>
    </div>
  )
}
