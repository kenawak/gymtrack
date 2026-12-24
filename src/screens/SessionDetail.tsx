import { ArrowsClockwiseIcon, BookmarkSimpleIcon, TrashIcon, TrophyIcon } from '@phosphor-icons/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Art } from '../components/Art'
import { Button, Card, Label, Page, Sheet, Stat } from '../components/ui'
import { getExercise, modeOf } from '../lib/catalog'
import { useProfile, useSessions } from '../lib/data'
import { db, ROUTINE_COLORS, uid } from '../lib/db'
import { clock, duration, fmtDate, seconds, tonnage, trim, weight } from '../lib/format'
import { useLive } from '../lib/live'
import { checkMedals } from '../lib/medals'
import { toast, useNav } from '../lib/nav'
import { computeStats, recordsIn, sessionTotals } from '../lib/stats'

export function SessionDetail({ id }: { id: string }) {
  const session = useLiveQuery(() => db.sessions.get(id), [id])
  const all = useSessions()
  const profile = useProfile()
  const { pop, push } = useNav()
  const start = useLive((l) => l.start)
  const live = useLive((l) => l.session)
  const [confirm, setConfirm] = useState(false)

  const records = useMemo(() => {
    if (!session || !all) return new Set<string>()
    const before = computeStats(all.filter((s) => s.startedAt < session.startedAt)).bests
    return new Set(recordsIn(session, before).map((r) => r.exId))
  }, [session, all])

  if (!session || !profile) return <Page back>{null}</Page>
  const u = profile.unit
  const t = sessionTotals(session)
  const vol = tonnage(t.volume, u)

  return (
    <Page back kicker={fmtDate(session.startedAt, { weekday: 'long', month: 'long', day: 'numeric' })} title={session.name}>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Stat label="Time" value={duration(t.ms).replace(' min', '')} unit={t.ms < 3600000 ? 'min' : undefined} />
        <Stat label="Sets" value={t.sets} />
        <Stat label="Volume" value={t.volume ? vol.value : '–'} unit={t.volume ? vol.unit : undefined} />
      </div>
      <Label className="mt-2 text-right">
        Started {new Date(session.startedAt).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })} · {clock(t.ms)}
      </Label>

      <div className="mt-4 flex flex-col gap-2">
        {session.exercises.map((e) => {
          const ex = getExercise(e.exId)
          const mode = modeOf(ex)
          return (
            <Card key={e.key} className="p-3">
              <button onClick={() => push({ name: 'exercise', id: e.exId })} className="flex w-full items-center gap-3 text-left">
                <div className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-raised-2 text-ink-2">
                  <Art exId={e.exId} className="size-10" />
                </div>
                <div className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{ex?.name ?? 'Unknown exercise'}</div>
                {records.has(e.exId) && <TrophyIcon size={18} weight="fill" className="shrink-0 text-warn" />}
              </button>
              <div className="mt-2.5 flex flex-col gap-1">
                {e.sets.map((x, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-[12px] bg-raised-2/60 px-3 py-2 text-[14px] font-bold">
                    <span className={`num w-5 ${x.type === 'warmup' ? 'text-warn' : 'text-ink-3'}`}>{x.type === 'warmup' ? 'W' : i + 1}</span>
                    <span className="num flex-1">
                      {mode === 'time'
                        ? seconds(x.sec ?? 0)
                        : mode === 'cardio'
                          ? `${trim((x.sec ?? 0) / 60, 0)} min${x.km ? ` · ${x.km} km` : ''}`
                          : x.kg
                            ? `${weight(x.kg, u)} ${u} × ${x.reps}`
                            : `${x.reps} reps`}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )
        })}
      </div>

      <div className="mt-5 flex flex-col gap-2">
        <Button
          icon={ArrowsClockwiseIcon}
          disabled={!!live}
          onClick={async () => {
            await start({ name: session.name, routineId: session.routineId, items: session.exercises.map((e) => ({ exId: e.exId, sets: e.sets.length })) })
            push({ name: 'live' })
          }}
        >
          {live ? 'Finish your current workout first' : 'Do this workout again'}
        </Button>
        <Button
          variant="secondary"
          icon={BookmarkSimpleIcon}
          onClick={async () => {
            const n = await db.routines.count()
            await db.routines.add({
              id: uid(),
              name: session.name,
              color: ROUTINE_COLORS[n % ROUTINE_COLORS.length],
              createdAt: Date.now(),
              items: session.exercises.map((e) => ({ exId: e.exId, sets: e.sets.length, reps: e.sets[0]?.reps, sec: e.sets[0]?.sec })),
            })
            await checkMedals()
            toast(`Saved "${session.name}" as a routine`, 'sage')
          }}
        >
          Save as routine
        </Button>
        <Button variant="ghost" icon={TrashIcon} onClick={() => setConfirm(true)}>
          Delete workout
        </Button>
      </div>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete this workout?">
        <p className="text-[15px] font-semibold text-ink-2">Its sets come out of your stats and records. This can't be undone.</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            size="lg"
            variant="danger"
            icon={TrashIcon}
            onClick={async () => {
              await db.sessions.delete(session.id)
              setConfirm(false)
              pop()
              toast('Workout deleted')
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
