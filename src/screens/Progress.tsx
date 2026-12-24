import { ClockCounterClockwiseIcon, PlusIcon, ScalesIcon, TrendUpIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Art } from '../components/Art'
import { Heatmap, Line } from '../components/Charts'
import { Button, Card, Empty, Label, Page, Tag } from '../components/ui'
import { WeightLog } from '../components/WeightLog'
import { getExercise, modeOf } from '../lib/catalog'
import { useProfile, useRoutines, useStats, useWeights } from '../lib/data'
import type { Weight } from '../lib/db'
import { fmtDate, plural, toUnit, trim, weight } from '../lib/format'
import { useNav } from '../lib/nav'
import { increment } from '../lib/plans'
import { isWork, type Stats } from '../lib/stats'
import { usePlan } from './Plans'

export function Progress() {
  const stats = useStats()
  const profile = useProfile()
  const push = useNav((n) => n.push)
  if (!stats || !profile) return null
  return (
    <Page kicker="Progress" title="How it's going">
      <WeightCard unit={profile.unit} target={profile.targetKg} />
      <Lifts stats={stats} unit={profile.unit} />
      <Card className="mt-3 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <Label>Consistency</Label>
          <span className="text-[12.5px] font-bold text-ink-3">
            {plural(stats.totalSessions, 'workout')} · best streak {stats.bestStreak}
          </span>
        </div>
        <Heatmap days={stats.days} weeks={16} label={(sets, d) => `${fmtDate(d.getTime(), { weekday: 'short', month: 'short', day: 'numeric' })} · ${sets ? plural(sets, 'set') : 'rest'}`} />
      </Card>
      <Button variant="secondary" icon={ClockCounterClockwiseIcon} className="mt-3 w-full" onClick={() => push({ name: 'history' })}>
        Workout history
      </Button>
    </Page>
  )
}

/** 7-day trailing average, which hides day-to-day water swings. */
function smooth(ws: Weight[]) {
  return ws.map((w) => {
    const near = ws.filter((x) => x.at <= w.at && x.at > w.at - 7 * 86400000)
    return { t: w.at, v: near.reduce((s, x) => s + x.kg, 0) / near.length }
  })
}

function WeightCard({ unit, target }: { unit: 'kg' | 'lb'; target?: number }) {
  const weights = useWeights()
  const [open, setOpen] = useState(false)
  if (!weights) return null
  if (!weights.length) {
    return (
      <>
        <Empty icon={ScalesIcon} title="Track your weight" text="A quick weigh-in a few times a week shows whether you're moving toward your goal." action={<Button icon={PlusIcon} onClick={() => setOpen(true)}>Log weight</Button>} />
        <WeightLog open={open} onClose={() => setOpen(false)} />
      </>
    )
  }
  const recent = weights.filter((w) => w.at > Date.now() - 120 * 86400000)
  const trend = smooth(recent.length >= 2 ? recent : weights)
  const now = trend[trend.length - 1].v
  const monthAgo = trend.find((p) => p.t >= Date.now() - 30 * 86400000) ?? trend[0]
  const change = now - monthAgo.v
  const fmt = (kg: number) => `${trim(toUnit(kg, unit))} ${unit}`
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <div>
          <Label>Weight</Label>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="num text-[34px] leading-none font-bold">{trim(toUnit(now, unit))}</span>
            <span className="text-[14px] font-bold text-ink-3">{unit}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {weights.length > 1 ? (
              <Tag tone={Math.abs(change) < 0.2 ? 'muted' : change < 0 ? 'info' : 'sage'}>
                {change > 0 ? '+' : ''}
                {trim(toUnit(change, unit))} {unit} in 30 days
              </Tag>
            ) : (
              <Tag>First weigh-in</Tag>
            )}
            {target && <Tag>Goal {fmt(target)}</Tag>}
          </div>
        </div>
        <Button size="sm" icon={PlusIcon} onClick={() => setOpen(true)}>
          Log
        </Button>
      </div>
      {trend.length >= 2 && (
        <div className="mt-3">
          <Line compact points={trend.map((p) => ({ t: p.t, v: toUnit(p.v, unit) }))} format={(v) => `${trim(v)} ${unit}`} height={90} />
        </div>
      )}
      <WeightLog open={open} onClose={() => setOpen(false)} />
    </Card>
  )
}

interface LiftRow {
  exId: string
  kg: number
  reps: number
  delta: number
  next: string
  ready: boolean
}

/** Progressive overload at a glance: where each lift is now, how far it moved, what's next. */
function Lifts({ stats, unit }: { stats: Stats; unit: 'kg' | 'lb' }) {
  const plan = usePlan()
  const routines = useRoutines()
  const push = useNav((n) => n.push)
  const rows = useMemo(() => {
    const planItems = plan && routines ? plan.dayIds.flatMap((id) => routines.find((r) => r.id === id)?.items ?? []) : []
    const ids = planItems.length
      ? [...new Set(planItems.map((i) => i.exId))]
      : [...stats.history.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([id]) => id)
    const out: LiftRow[] = []
    for (const id of ids) {
      if (modeOf(getExercise(id)) !== 'weight') continue
      const h = stats.history.get(id)
      if (!h?.length) continue
      const top = (sets: typeof h[number]['sets']) => sets.filter(isWork).reduce((b, x) => ((x.kg ?? 0) > (b.kg ?? 0) || ((x.kg ?? 0) === (b.kg ?? 0) && (x.reps ?? 0) > (b.reps ?? 0)) ? x : b), sets[0])
      const last = h[h.length - 1]
      const cur = top(last.sets)
      if (!cur.kg) continue
      const old = h.find((x) => x.at >= Date.now() - 35 * 86400000) ?? h[0]
      const item = planItems.find((i) => i.exId === id)
      const repsMax = item?.repsMax
      const ready = !!repsMax && last.sets.every((x) => (x.reps ?? 0) >= repsMax)
      const next = ready
        ? `Next: ${weight(cur.kg + increment(id), unit)} ${unit} × ${item?.reps ?? cur.reps}`
        : repsMax
          ? `Next: ${weight(cur.kg, unit)} ${unit}, aim for ${Math.min(repsMax, (cur.reps ?? 0) + 1)} reps`
          : `Next: beat ${cur.reps} reps at ${weight(cur.kg, unit)}`
      out.push({ exId: id, kg: cur.kg, reps: cur.reps ?? 0, delta: cur.kg - (top(old.sets).kg ?? cur.kg), next, ready })
    }
    // Lifts ready to go up first, then the ones that moved most.
    return out.sort((a, b) => Number(b.ready) - Number(a.ready) || b.delta - a.delta)
  }, [plan, routines, stats, unit])
  const [all, setAll] = useState(false)

  if (!rows.length) return null
  return (
    <>
      <div className="mt-6 mb-2 flex items-center gap-1.5">
        <TrendUpIcon size={15} weight="bold" className="text-accent" />
        <Label>Getting stronger</Label>
      </div>
      <div className="flex flex-col gap-1.5">
        {(all ? rows : rows.slice(0, 6)).map((r) => (
          <Card key={r.exId} onClick={() => push({ name: 'exercise', id: r.exId })} className="flex items-center gap-3 p-2.5">
            <div className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-raised-2 text-ink/85">
              <Art exId={r.exId} className="size-10" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-bold">{getExercise(r.exId)?.name}</div>
              <div className={`truncate text-[12.5px] font-bold ${r.ready ? 'text-sage' : 'text-ink-3'}`}>{r.next}</div>
            </div>
            <div className="text-right">
              <div className="num text-[16px] font-bold">
                {weight(r.kg, unit)}
                <span className="text-[12px] text-ink-3"> ×{r.reps}</span>
              </div>
              {r.delta > 0 && <div className="text-[11.5px] font-extrabold text-sage">+{weight(r.delta, unit)} {unit}</div>}
            </div>
          </Card>
        ))}
      </div>
      {rows.length > 6 && !all && (
        <button onClick={() => setAll(true)} className="mt-2 w-full text-center text-[13px] font-bold text-ink-2">
          Show all {rows.length} lifts
        </button>
      )}
    </>
  )
}
