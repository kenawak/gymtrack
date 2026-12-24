import { ArrowDownIcon, ArrowUpIcon, CalendarCheckIcon, CaretRightIcon, PlayIcon, PlusIcon, StackIcon, TrashIcon, XIcon } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Art } from '../components/Art'
import { Button, Card, Empty, IconButton, Label, Page, Sheet } from '../components/ui'
import { getExercise, modeOf, muscleLabel } from '../lib/catalog'
import { useRoutines } from '../lib/data'
import { db, ROUTINE_COLORS, uid, type Routine, type RoutineItem } from '../lib/db'
import { useLive } from '../lib/live'
import { checkMedals } from '../lib/medals'
import { toast, useNav, usePicker } from '../lib/nav'
import { haptic } from '../lib/tg'
import { usePlan } from './Plans'

export function Routines() {
  const routines = useRoutines()?.filter((r) => !r.planId)
  const plan = usePlan()
  const push = useNav((n) => n.push)
  const start = useLive((l) => l.start)
  const live = useLive((l) => l.session)
  return (
    <Page back kicker="Plans you come back to" title="Routines" actions={<IconButton icon={PlusIcon} label="New routine" tone="accent" onClick={() => push({ name: 'routine' })} />}>
      {routines?.length === 0 && !plan && (
        <div className="mt-4">
          <Empty
            icon={StackIcon}
            title="No routines yet"
            text="Save a workout you like as a routine, or build one here: Push, Pull, Legs, whatever you run."
            action={<Button onClick={() => push({ name: 'routine' })}>Build a routine</Button>}
          />
        </div>
      )}
      {plan && (
        <Card onClick={() => push({ name: 'plan' })} className="dots mt-2 flex items-center gap-3 border-accent/30 p-4">
          <CalendarCheckIcon size={22} weight="duotone" className="text-accent" />
          <div className="min-w-0 flex-1">
            <div className="label">Your plan</div>
            <div className="text-[17px] font-black tracking-tight">{plan.name}</div>
          </div>
          <CaretRightIcon size={15} className="text-ink-3" />
        </Card>
      )}
      <div className="mt-2 flex flex-col gap-2">
        {routines?.map((r) => (
          <Card key={r.id} onClick={() => push({ name: 'routine', id: r.id })} className="relative overflow-hidden p-4 pl-5">
            <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: r.color }} />
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[18px] font-black tracking-tight">{r.name}</div>
                <div className="mt-0.5 line-clamp-2 text-[13px] font-semibold text-ink-3">
                  {r.items.map((i) => getExercise(i.exId)?.name).join(' · ')}
                </div>
              </div>
              <button
                aria-label={`Start ${r.name}`}
                onClick={async (e) => {
                  e.stopPropagation()
                  if (live) return push({ name: 'live' })
                  await start({ name: r.name, routineId: r.id, items: r.items })
                  push({ name: 'live' })
                }}
                className="press grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent"
              >
                <PlayIcon size={18} weight="fill" />
              </button>
            </div>
          </Card>
        ))}
      </div>
    </Page>
  )
}

export function RoutineEditor({ id }: { id?: string }) {
  const existing = useLiveQuery(() => (id ? db.routines.get(id) : undefined), [id])
  const { pop, push } = useNav()
  const setOnPick = usePicker((p) => p.setOnPick)
  const [draft, setDraft] = useState<Routine | null>(null)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (draft) return
    if (id && existing) setDraft(existing)
    else if (!id) {
      void db.routines.count().then((n) =>
        setDraft({ id: uid(), name: '', color: ROUTINE_COLORS[n % ROUTINE_COLORS.length], items: [], createdAt: Date.now() }),
      )
    }
  }, [id, existing, draft])

  if (!draft) return <Page back>{null}</Page>
  const set = (patch: Partial<Routine>) => setDraft({ ...draft, ...patch })
  const setItem = (i: number, patch: Partial<RoutineItem>) => set({ items: draft.items.map((it, k) => (k === i ? { ...it, ...patch } : it)) })
  const move = (i: number, d: -1 | 1) => {
    const items = [...draft.items]
    const j = i + d
    if (j < 0 || j >= items.length) return
    ;[items[i], items[j]] = [items[j], items[i]]
    set({ items })
  }

  const save = async () => {
    await db.routines.put({ ...draft, name: draft.name.trim() || 'My routine' })
    await checkMedals()
    toast(draft.planId ? 'Plan day saved' : id ? 'Routine saved' : 'Routine created', 'sage')
    pop()
  }

  return (
    <Page back kicker={draft.planId ? 'Plan day' : id ? 'Edit routine' : 'New routine'} title={draft.name || 'Untitled'}>
      <input
        value={draft.name}
        onChange={(e) => set({ name: e.target.value })}
        placeholder="Name it: Push, Upper A, Monday…"
        className="mt-1 h-12 w-full rounded-full border border-line bg-raised px-4 text-[16px] font-bold outline-none placeholder:text-ink-3 focus:border-accent/50"
      />
      <div className="mt-3 flex gap-2">
        {ROUTINE_COLORS.map((c) => (
          <button
            key={c}
            aria-label="Color"
            onClick={() => {
              haptic.select()
              set({ color: c })
            }}
            className={`press size-8 rounded-full ${draft.color === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-page' : ''}`}
            style={{ background: c }}
          />
        ))}
      </div>

      <Label className="mt-6 mb-2">{draft.items.length} exercises</Label>
      <div className="flex flex-col gap-2">
        {draft.items.map((it, i) => {
          const e = getExercise(it.exId)
          const mode = modeOf(e)
          return (
            <Card key={`${it.exId}${i}`} className="p-2.5">
              <div className="flex items-center gap-3">
                <div className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-raised-2 text-ink-2">
                  <Art exId={it.exId} className="size-10" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-extrabold">{e?.name}</div>
                  <div className="text-[12px] font-semibold text-ink-3">{e && muscleLabel(e.primary)}</div>
                </div>
                <IconButton icon={ArrowUpIcon} label="Move up" tone="plain" onClick={() => move(i, -1)} className="size-8" />
                <IconButton icon={ArrowDownIcon} label="Move down" tone="plain" onClick={() => move(i, 1)} className="size-8" />
                <IconButton icon={XIcon} label="Remove" tone="plain" onClick={() => set({ items: draft.items.filter((_, k) => k !== i) })} className="size-8" />
              </div>
              <div className="mt-2 flex items-center gap-2 pl-1">
                <Counter label="sets" value={it.sets} min={1} onChange={(v) => setItem(i, { sets: v })} />
                {mode === 'weight' && <Counter label={it.repsMax ? 'min reps' : 'reps'} value={it.reps ?? 10} min={1} onChange={(v) => setItem(i, { reps: v, repsMax: it.repsMax && Math.max(it.repsMax, v) })} />}
                {mode === 'weight' && it.repsMax != null && <Counter label="max" value={it.repsMax} min={it.reps ?? 1} onChange={(v) => setItem(i, { repsMax: v })} />}
                {mode === 'time' && <Counter label="sec" value={it.sec ?? 30} min={5} step={5} onChange={(v) => setItem(i, { sec: v })} />}
              </div>
            </Card>
          )
        })}
        <button
          onClick={() => {
            setOnPick((ids) => setDraft((d) => (d ? { ...d, items: [...d.items, ...ids.map((exId) => ({ exId, sets: 3, reps: 10 }))] } : d)))
            push({ name: 'pick', purpose: 'routine' })
          }}
          className="press flex h-14 items-center justify-center gap-2 rounded-card border border-dashed border-line-2 text-[14px] font-bold text-ink-2"
        >
          <PlusIcon size={16} weight="bold" /> Add exercises
        </button>
      </div>

      <div className="mt-6 flex flex-col gap-2">
        <Button size="lg" disabled={!draft.items.length} onClick={save}>
          Save routine
        </Button>
        {id && !draft.planId && (
          <Button variant="ghost" icon={TrashIcon} onClick={() => setConfirm(true)}>
            Delete routine
          </Button>
        )}
      </div>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete this routine?">
        <p className="text-[15px] font-semibold text-ink-2">Workouts you already did with it stay in your history.</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            size="lg"
            variant="danger"
            onClick={async () => {
              await db.routines.delete(draft.id)
              setConfirm(false)
              pop()
            }}
          >
            Delete
          </Button>
          <Button size="lg" variant="secondary" onClick={() => setConfirm(false)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </Page>
  )
}

function Counter({ label, value, onChange, min = 0, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min?: number; step?: number }) {
  return (
    <div className="flex h-9 items-center rounded-full bg-raised-2">
      <button onClick={() => onChange(Math.max(min, value - step))} className="press h-full px-3 text-[16px] font-bold text-ink-3">
        −
      </button>
      <span className="num min-w-6 text-center text-[15px] font-bold">{value}</span>
      <span className="ml-1 text-[12px] font-bold text-ink-3">{label}</span>
      <button onClick={() => onChange(value + step)} className="press h-full px-3 text-[16px] font-bold text-ink-3">
        +
      </button>
    </div>
  )
}
