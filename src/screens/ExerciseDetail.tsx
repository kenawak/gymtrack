import { PlayIcon, PlusIcon } from '@phosphor-icons/react'
import { Art } from '../components/Art'
import { BodyMap } from '../components/BodyMap'
import { Line } from '../components/Charts'
import { Button, Card, Label, Page, Tag } from '../components/ui'
import { getExercise, modeOf, muscleLabel } from '../lib/catalog'
import { useProfile, useStats } from '../lib/data'
import { fmtDate, seconds, trim, weight } from '../lib/format'
import { useLive } from '../lib/live'
import { toast, useNav } from '../lib/nav'
import { e1rm, isWork } from '../lib/stats'

export function ExerciseDetail({ id }: { id: string }) {
  const e = getExercise(id)
  const stats = useStats()
  const profile = useProfile()
  const { push, pop } = useNav()
  const live = useLive()
  if (!e || !profile) return <Page back>{null}</Page>
  const u = profile.unit
  const mode = modeOf(e)
  const history = stats?.history.get(id) ?? []
  const best = stats?.bests.get(id)

  const points = history.map((h) => ({
    t: h.at,
    v: Math.max(
      ...h.sets.filter(isWork).map((x) => (mode === 'time' ? x.sec ?? 0 : mode === 'cardio' ? x.km ?? 0 : x.kg ? e1rm(x.kg, x.reps) : x.reps ?? 0)),
    ),
  }))
  const fmt = (v: number) =>
    mode === 'time' ? seconds(Math.round(v)) : mode === 'cardio' ? `${trim(v)} km` : best?.set.kg ? `${weight(v, u)} ${u}` : `${Math.round(v)} reps`
  const chartTitle = mode === 'time' ? 'Longest hold' : mode === 'cardio' ? 'Distance' : best?.set.kg ? 'Estimated 1RM' : 'Most reps'

  return (
    <Page back kicker={`${e.equipment} · ${e.level}`} title={e.name}>
      <Card className="dots mt-2 grid aspect-[4/3] place-items-center overflow-hidden">
        <Art exId={id} animate eager className="size-[78%] text-ink" />
      </Card>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Tag tone="accent">{muscleLabel(e.primary)}</Tag>
        {e.secondary.map((m) => (
          <Tag key={m}>{muscleLabel(m)}</Tag>
        ))}
        {mode !== 'weight' && <Tag tone="info">{mode === 'time' ? 'Timed' : 'Cardio'}</Tag>}
      </div>

      <div className="mt-4">
        {live.session ? (
          <Button
            icon={PlusIcon}
            className="w-full"
            onClick={async () => {
              await live.addExercises([id])
              toast(`Added to ${live.session?.name}`, 'sage')
              pop()
            }}
          >
            Add to current workout
          </Button>
        ) : (
          <Button
            icon={PlayIcon}
            className="w-full"
            onClick={async () => {
              await live.start({ name: e.name.replace(/^(Barbell|Dumbbell|Cable|Machine) /, ''), items: [{ exId: id }] })
              push({ name: 'live' })
            }}
          >
            Start a workout with this
          </Button>
        )}
      </div>

      {points.length >= 2 && (
        <Card className="mt-3 p-4">
          <Label className="mb-2">{chartTitle}</Label>
          <Line points={points} format={fmt} />
        </Card>
      )}

      {history.length > 0 && (
        <>
          <Label className="mt-6 mb-2">Your history · {history.length}×</Label>
          <div className="flex flex-col gap-1.5">
            {[...history]
              .reverse()
              .slice(0, 6)
              .map((h) => (
                <div key={h.sessionId} className="flex items-center gap-3 rounded-[16px] border border-line bg-raised px-3.5 py-2.5">
                  <span className="label w-14 shrink-0">{fmtDate(h.at)}</span>
                  <span className="num flex min-w-0 flex-1 gap-3 overflow-hidden text-[14px] font-bold whitespace-nowrap">
                    {h.sets.map((x, i) => (
                      <span key={i}>
                        {mode === 'time'
                          ? seconds(x.sec ?? 0)
                          : mode === 'cardio'
                            ? `${trim((x.sec ?? 0) / 60, 0)}′${x.km ? ` ${x.km}km` : ''}`
                            : x.kg
                              ? `${weight(x.kg, u)}×${x.reps}`
                              : `${x.reps}`}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
          </div>
        </>
      )}

      {e.steps.length > 0 && (
        <>
          <Label className="mt-6 mb-2">How to do it</Label>
          <ol className="flex flex-col gap-2">
            {e.steps.map((s, i) => (
              <li key={i} className="flex gap-3 rounded-[16px] bg-raised px-3.5 py-3 text-[14.5px] leading-snug font-semibold text-ink-2">
                <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-bold text-accent">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      <Label className="mt-6 mb-2">Muscles worked</Label>
      <Card className="p-3">
        <BodyMap sex={profile.sex} selected={new Set([e.primary])} secondary={new Set(e.secondary)} className="w-full" />
      </Card>
    </Page>
  )
}
