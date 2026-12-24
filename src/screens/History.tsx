import { ClockCounterClockwiseIcon } from '@phosphor-icons/react'
import { Empty, Label, Page } from '../components/ui'
import { useProfile, useSessions } from '../lib/data'
import { fmtDate, plural } from '../lib/format'
import { useNav } from '../lib/nav'
import { SessionRow } from './Today'

export function History() {
  const sessions = useSessions()
  const profile = useProfile()
  const push = useNav((n) => n.push)
  if (!sessions || !profile) return null
  const done = sessions.filter((s) => s.endedAt).reverse()
  const months = new Map<string, typeof done>()
  for (const s of done) {
    const k = fmtDate(s.startedAt, { month: 'long', year: 'numeric' })
    months.set(k, [...(months.get(k) ?? []), s])
  }
  return (
    <Page back kicker={plural(done.length, 'workout')} title="History">
      {done.length === 0 && (
        <div className="mt-4">
          <Empty icon={ClockCounterClockwiseIcon} title="No workouts yet" text="Finished workouts land here, newest first." />
        </div>
      )}
      {[...months].map(([month, list]) => (
        <div key={month} className="mt-4">
          <Label className="mb-2">
            {month} · {list.length}
          </Label>
          <div className="flex flex-col gap-2">
            {list.map((s) => (
              <SessionRow key={s.id} session={s} unit={profile.unit} onClick={() => push({ name: 'session', id: s.id })} />
            ))}
          </div>
        </div>
      ))}
    </Page>
  )
}
