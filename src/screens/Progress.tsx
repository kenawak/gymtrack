import { ChartLineUpIcon, ClockCounterClockwiseIcon, TrophyIcon } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { Art } from '../components/Art'
import { BodyMap } from '../components/BodyMap'
import { Bars, Heatmap } from '../components/Charts'
import { Button, Card, Empty, Label, Page, Stat } from '../components/ui'
import { getExercise, modeOf, MUSCLES, type MuscleId } from '../lib/catalog'
import { useProfile, useStats } from '../lib/data'
import { fmtDate, plural, tonnage, trim, weight } from '../lib/format'
import { useNav } from '../lib/nav'
import { e1rm } from '../lib/stats'

export function Progress() {
  const stats = useStats()
  const profile = useProfile()
  const push = useNav((n) => n.push)

  const records = useMemo(() => {
    if (!stats) return []
    return [...stats.bests.values()]
      .filter((b) => modeOf(getExercise(b.exId)) === 'weight' && b.set.kg)
      .sort((a, b) => e1rm(b.set.kg, b.set.reps) - e1rm(a.set.kg, a.set.reps))
      .slice(0, 6)
  }, [stats])

  if (!stats || !profile) return null
  const u = profile.unit
  const total = tonnage(stats.totalVolume, u)
  const month = new Date()
  month.setDate(1)
  month.setHours(0, 0, 0, 0)
  const monthSessions = stats.sessions.filter((s) => s.startedAt >= month.getTime()).length

  if (!stats.totalSessions) {
    return (
      <Page kicker="Progress" title="Your numbers">
        <div className="mt-4">
          <Empty
            icon={ChartLineUpIcon}
            title="Nothing to chart yet"
            text="Every set you tick shows up here: volume, records, estimated maxes and a year of consistency."
            action={<Button onClick={() => push({ name: 'train' })}>Start a workout</Button>}
          />
        </div>
      </Page>
    )
  }

  const heat: Partial<Record<MuscleId, number>> = {}
  const top = Math.max(1, ...stats.muscles30.values())
  for (const [m, v] of stats.muscles30) heat[m] = v / top
  const ranked = MUSCLES.map((m) => ({ ...m, sets: stats.muscles30.get(m.id) ?? 0 })).sort((a, b) => b.sets - a.sets)
  const fmtVol = (v: number) => {
    const t = tonnage(v, u)
    return `${t.value} ${t.unit}`
  }

  return (
    <Page
      kicker="Progress"
      title={
        <>
          <span className="text-accent">{total.value} {total.unit}</span> lifted
        </>
      }
      actions={<Button size="sm" variant="secondary" icon={ClockCounterClockwiseIcon} onClick={() => push({ name: 'history' })}>History</Button>}
    >
      <p className="-mt-1 text-[14px] font-semibold text-ink-2">
        {plural(stats.totalSessions, 'workout')} so far, {monthSessions} this month.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat label="Sessions" value={stats.totalSessions} />
        <Stat label="Sets" value={stats.totalSets.toLocaleString('en')} />
        <Stat label="Time" value={Math.round(stats.totalMs / 3600000)} unit="h" />
        <Stat label="Records" value={stats.recordsBeaten} sub={stats.streak ? `${stats.streak}-day streak` : undefined} />
      </div>

      <Card className="mt-3 p-4">
        <div className="mb-3 flex items-center justify-between">
          <Label>Consistency</Label>
          <span className="text-[12px] font-bold text-ink-3">Best streak {stats.bestStreak} days</span>
        </div>
        <Heatmap
          days={stats.days}
          label={(sets, d) => `${fmtDate(d.getTime(), { weekday: 'short', month: 'short', day: 'numeric' })} · ${sets ? plural(sets, 'set') : 'rest'}`}
        />
      </Card>

      <Card className="mt-3 p-4">
        <Label className="mb-2">Weekly volume</Label>
        <Bars
          format={fmtVol}
          data={stats.weeks.map((w) => ({
            label: fmtDate(w.start, { month: 'numeric', day: 'numeric' }),
            value: w.volume,
            tip: `Week of ${fmtDate(w.start)} · ${plural(w.sessions, 'workout')}`,
          }))}
        />
      </Card>

      <Card className="mt-3 p-4">
        <Label>Muscles, last 30 days</Label>
        <div className="mt-2 flex items-center gap-3">
          <BodyMap sex={profile.sex} heat={heat} className="w-[58%] shrink-0" />
          <div className="flex flex-1 flex-col gap-1.5">
            {ranked.slice(0, 6).map((m) => (
              <div key={m.id}>
                <div className="flex justify-between text-[12.5px] font-bold">
                  <span>{m.label}</span>
                  <span className="num text-ink-3">{trim(m.sets, 0)}</span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-raised-3">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${(m.sets / top) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {records.length > 0 && (
        <>
          <div className="mt-6 mb-2 flex items-center gap-2">
            <TrophyIcon size={15} weight="fill" className="text-warn" />
            <Label>Best lifts</Label>
          </div>
          <div className="flex flex-col gap-1.5">
            {records.map((b) => {
              const e = getExercise(b.exId)!
              return (
                <Card key={b.exId} onClick={() => push({ name: 'exercise', id: b.exId })} className="flex items-center gap-3 p-2.5">
                  <div className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-raised-2 text-ink-2">
                    <Art exId={b.exId} className="size-10" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-bold">{e.name}</div>
                    <div className="text-[12.5px] font-semibold text-ink-3">
                      {weight(b.set.kg, u)} {u} × {b.set.reps} · {fmtDate(b.at)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-[18px] font-bold">{weight(e1rm(b.set.kg, b.set.reps), u)}</div>
                    <div className="label">est. 1RM</div>
                  </div>
                </Card>
              )
            })}
          </div>
        </>
      )}
      {stats.totalKm > 0 && (
        <p className="mt-4 text-[13px] font-semibold text-ink-3">
          Cardio: {trim(stats.totalKm)} km covered.
        </p>
      )}
    </Page>
  )
}
