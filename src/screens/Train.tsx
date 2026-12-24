import { ArrowsClockwiseIcon, HeartbeatIcon, ListChecksIcon, PlayIcon, PlusIcon, XIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Art } from '../components/Art'
import { BodyMap } from '../components/BodyMap'
import { Button, Card, IconButton, Label } from '../components/ui'
import { exercises, forMuscle, getExercise, MUSCLES, muscleLabel, suggest, type MuscleId } from '../lib/catalog'
import { useProfile, useRoutines } from '../lib/data'
import { useLive } from '../lib/live'
import { useNav, usePicker } from '../lib/nav'
import { haptic } from '../lib/tg'

/** "Chest & Triceps", "Push", "Legs", "Full body"… from the tapped muscles. */
export function sessionName(muscles: MuscleId[]) {
  const s = new Set(muscles)
  const only = (...ids: MuscleId[]) => muscles.length > 0 && muscles.every((m) => ids.includes(m))
  if (only('chest', 'shoulders', 'triceps') && s.size >= 2) return 'Push'
  if (only('back', 'biceps', 'trapezius', 'lowerback', 'forearm') && s.size >= 2) return 'Pull'
  if (only('quads', 'hamstrings', 'glutes', 'calves')) return 'Legs'
  if (only('abdomen', 'obliques')) return 'Core'
  if (s.size >= 6) return 'Full body'
  if (s.size <= 2) return muscles.map(muscleLabel).join(' & ')
  return `${muscleLabel(muscles[0])} & more`
}

export function Train() {
  const profile = useProfile()
  const routines = useRoutines()
  const { pop, replace, push } = useNav()
  const start = useLive((l) => l.start)
  const setOnPick = usePicker((p) => p.setOnPick)
  const [selected, setSelected] = useState<MuscleId[]>([])
  const [step, setStep] = useState<1 | 2>(1)
  const [plan, setPlan] = useState<string[]>([])

  const equipment = useMemo(() => (profile?.equipment.length ? new Set(profile.equipment) : undefined), [profile])

  const toggle = (m: MuscleId) => {
    haptic.select()
    setSelected((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))
  }

  const begin = async (name: string, ids: string[]) => {
    await start({ name, items: ids.map((exId) => ({ exId })) })
    replace({ name: 'live' })
  }

  const swap = (i: number) => {
    const cur = getExercise(plan[i])
    if (!cur) return
    const options = forMuscle(cur.primary, equipment).filter((e) => !plan.includes(e.id) || e.id === cur.id)
    const next = options[(options.findIndex((e) => e.id === cur.id) + 1) % options.length]
    haptic.select()
    setPlan((p) => p.map((id, k) => (k === i ? next.id : id)))
  }

  const addMore = () => {
    setOnPick((ids) => setPlan((p) => [...p, ...ids.filter((id) => !p.includes(id))]))
    push({ name: 'pick', purpose: 'routine' })
  }

  if (step === 2) {
    return (
      <div className="glow min-h-full px-4 pt-[calc(var(--safe-top)+10px)] pb-[calc(var(--safe-bottom)+110px)]">
        <div className="flex items-center justify-between">
          <IconButton icon={XIcon} label="Back" onClick={() => setStep(1)} />
          <Label>Step 2 of 2</Label>
          <div className="size-10" />
        </div>
        <h1 className="mt-4 text-[30px] leading-none font-black tracking-[-0.04em]">
          {sessionName(selected)}
          <span className="text-accent">.</span>
        </h1>
        <p className="mt-2 text-[14px] font-semibold text-ink-2">
          {plan.length} exercises picked for you. Swap any you don't like, or add your own.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          {plan.map((id, i) => {
            const e = getExercise(id)!
            return (
              <Card key={id} className="animate-rise flex items-center gap-3 p-2.5" >
                <div className="grid size-16 shrink-0 place-items-center rounded-[16px] bg-raised-2 text-ink">
                  <Art exId={id} className="size-14" eager />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[15px] leading-tight font-extrabold">{e.name}</div>
                  <div className="mt-0.5 text-[12.5px] font-semibold text-ink-3">
                    {muscleLabel(e.primary)} · {e.equipment}
                  </div>
                </div>
                <IconButton icon={ArrowsClockwiseIcon} label="Swap" tone="plain" onClick={() => swap(i)} />
                <IconButton icon={XIcon} label="Remove" tone="plain" onClick={() => setPlan((p) => p.filter((_, k) => k !== i))} />
              </Card>
            )
          })}
          <button onClick={addMore} className="press flex h-14 items-center justify-center gap-2 rounded-card border border-dashed border-line-2 text-[14px] font-bold text-ink-2">
            <PlusIcon size={16} weight="bold" /> Add exercise
          </button>
        </div>
        <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-page via-page/95 to-transparent px-4 pt-6 pb-[calc(var(--safe-bottom)+16px)]">
          <Button icon={PlayIcon} size="lg" className="w-full" disabled={!plan.length} onClick={() => begin(sessionName(selected), plan)}>
            Start workout
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="glow min-h-full px-4 pt-[calc(var(--safe-top)+10px)] pb-[calc(var(--safe-bottom)+110px)]">
      <div className="flex items-center justify-between">
        <IconButton icon={XIcon} label="Close" onClick={pop} />
        <Label>Step 1 of 2</Label>
        <div className="size-10" />
      </div>
      <h1 className="mt-4 text-[30px] leading-none font-black tracking-[-0.04em]">
        Choose your <span className="text-accent">focus</span>
      </h1>
      <p className="mt-2 text-[14px] font-semibold text-ink-2">Tap the muscles you want to train, front and back.</p>

      <Card className="dots mt-5 px-2 py-4">
        <BodyMap sex={profile?.sex} selected={new Set(selected)} onToggle={toggle} className="mx-auto w-full" />
      </Card>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {MUSCLES.map((m) => {
          const on = selected.includes(m.id)
          return (
            <button
              key={m.id}
              onClick={() => toggle(m.id)}
              className={`press flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-bold transition-colors ${
                on ? 'bg-accent text-on-accent' : 'border border-line bg-raised text-ink-2'
              }`}
            >
              {m.label}
              {on && <XIcon size={11} weight="bold" />}
            </button>
          )
        })}
      </div>

      <Label className="mt-7 mb-2.5">Or start with</Label>
      <div className="grid grid-cols-2 gap-2">
        <Card onClick={() => begin('Workout', [])} className="p-3.5">
          <ListChecksIcon size={22} weight="duotone" className="text-accent" />
          <div className="mt-2 text-[15px] font-extrabold">Empty workout</div>
          <div className="text-[12.5px] font-semibold text-ink-3">Add exercises as you go</div>
        </Card>
        <Card
          onClick={() =>
            begin(
              'Cardio',
              ['running', 'cycling', 'rowing'].flatMap((art) => exercises.find((e) => e.art === art)?.id ?? []),
            )
          }
          className="p-3.5"
        >
          <HeartbeatIcon size={22} weight="duotone" className="text-sage" />
          <div className="mt-2 text-[15px] font-extrabold">Cardio</div>
          <div className="text-[12.5px] font-semibold text-ink-3">Run, bike or row by time and distance</div>
        </Card>
      </div>
      {!!routines?.length && (
        <div className="scroll-hide -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
          {routines.map((r) => (
            <button
              key={r.id}
              onClick={async () => {
                await start({ name: r.name, routineId: r.id, items: r.items })
                replace({ name: 'live' })
              }}
              className="press flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-raised pr-4 pl-3 text-[13.5px] font-bold"
            >
              <span className="size-2.5 rounded-full" style={{ background: r.color }} />
              {r.name}
            </button>
          ))}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-page via-page/95 to-transparent px-4 pt-6 pb-[calc(var(--safe-bottom)+16px)]">
        <Button
          variant="white"
          size="lg"
          className="w-full"
          disabled={!selected.length}
          onClick={() => {
            setPlan(suggest(selected, equipment).map((e) => e.id))
            setStep(2)
          }}
        >
          Continue{selected.length ? ` with ${selected.length} ${selected.length === 1 ? 'muscle' : 'muscles'}` : ''}
        </Button>
      </div>
    </div>
  )
}
