import { useState } from 'react'
import { Label, Page, Sheet } from '../components/ui'
import { useEarned, useRoutines, useStats } from '../lib/data'
import { compact, fmtDate } from '../lib/format'
import { medalSrc, medalViews, type MedalView } from '../lib/medals'

export function useMedals() {
  const stats = useStats()
  const routines = useRoutines()
  const earned = useEarned()
  if (!stats || !routines || !earned) return null
  return medalViews(stats, { routines: routines.length, onboarded: true, now: Date.now() }, earned)
}

export function MedalTile({ m, onClick }: { m: MedalView; onClick?: () => void }) {
  const on = !!m.earnedAt
  return (
    <button onClick={onClick} className="press flex flex-col items-center text-center">
      <img src={medalSrc(m.id)} alt="" loading="lazy" className={`aspect-square w-full max-w-[84px] ${on ? '' : 'opacity-40 grayscale'}`} />
      <span className={`mt-1 text-[11.5px] leading-tight font-bold ${on ? '' : 'text-ink-3'}`}>{m.name}</span>
      {!on && m.goal > 1 && (
        <span className="mt-1 h-1 w-12 overflow-hidden rounded-full bg-raised-3">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${(m.value / m.goal) * 100}%` }} />
        </span>
      )}
    </button>
  )
}

export function Medals() {
  const medals = useMedals()
  const [open, setOpen] = useState<MedalView | null>(null)
  if (!medals) return <Page back>{null}</Page>
  const earned = medals.filter((m) => m.earnedAt).sort((a, b) => b.earnedAt! - a.earnedAt!)
  const locked = medals.filter((m) => !m.earnedAt).sort((a, b) => b.value / b.goal - a.value / a.goal)
  return (
    <Page back kicker={`${earned.length} of ${medals.length} earned`} title="Medals">
      {earned.length > 0 && (
        <>
          <Label className="mt-3 mb-3">Earned</Label>
          <div className="grid grid-cols-4 gap-x-2 gap-y-4">
            {earned.map((m) => (
              <MedalTile key={m.id} m={m} onClick={() => setOpen(m)} />
            ))}
          </div>
        </>
      )}
      <Label className="mt-7 mb-3">Up next</Label>
      <div className="grid grid-cols-4 gap-x-2 gap-y-4">
        {locked.map((m) => (
          <MedalTile key={m.id} m={m} onClick={() => setOpen(m)} />
        ))}
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && (
          <div className="flex flex-col items-center pb-2 text-center">
            <img src={medalSrc(open.id)} alt="" className={`animate-pop size-40 ${open.earnedAt ? '' : 'opacity-50 grayscale'}`} />
            <h2 className="mt-2 text-[24px] font-black tracking-tight">{open.name}</h2>
            <p className="mt-1 max-w-72 text-[14.5px] font-semibold text-ink-2">{open.line}</p>
            <div className="mt-4 rounded-full bg-raised-2 px-4 py-2 text-[13px] font-bold">
              {open.earnedAt ? `Earned ${fmtDate(open.earnedAt, { month: 'long', day: 'numeric', year: 'numeric' })}` : `${compact(open.value)} of ${compact(open.goal)}${open.unit ? ` ${open.unit}` : ''}`}
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  )
}
