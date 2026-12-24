import { LightningIcon, TrophyIcon } from '@phosphor-icons/react'
import { Button, Label, Sheet } from '../components/ui'
import { getExercise, modeOf } from '../lib/catalog'
import { useProfile } from '../lib/data'
import { duration, seconds, tonnage, weight } from '../lib/format'
import { useLive } from '../lib/live'
import { medalSrc } from '../lib/medals'
import { sessionTotals } from '../lib/stats'

export function SummarySheet() {
  const summary = useLive((l) => l.summary)
  const close = useLive((l) => l.closeSummary)
  const profile = useProfile()
  if (!summary || !profile) return null
  const { session, records, medals, xp } = summary
  const t = sessionTotals(session)
  const vol = tonnage(t.volume, profile.unit)
  return (
    <Sheet open onClose={close}>
      <div className="dots -mx-4 -mt-2 px-4 pt-4 pb-2 text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-accent text-on-accent shadow-[0_10px_40px_-6px_rgb(217_161_132/0.8)] animate-pop">
          <TrophyIcon size={30} weight="fill" />
        </div>
        <Label className="mt-4">Workout saved</Label>
        <h2 className="mt-1.5 text-[30px] leading-none font-black tracking-[-0.04em]">
          {session.name} <span className="text-accent">done.</span>
        </h2>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[13px] font-extrabold text-accent">
          <LightningIcon size={14} weight="fill" /> +{xp} XP
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Tile label="Time" value={duration(t.ms)} />
        <Tile label="Sets" value={String(t.sets)} />
        <Tile label="Volume" value={t.volume ? `${vol.value} ${vol.unit}` : '–'} />
      </div>

      {records.length > 0 && (
        <>
          <Label className="mt-5 mb-2">New records</Label>
          <div className="flex flex-col gap-1.5">
            {records.map((r) => {
              const e = getExercise(r.exId)
              const mode = modeOf(e)
              return (
                <div key={r.exId} className="flex items-center gap-3 rounded-[16px] bg-raised-2 px-3.5 py-3">
                  <TrophyIcon size={18} weight="fill" className="text-warn" />
                  <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold">{e?.name}</span>
                  <span className="num text-[15px] font-bold text-accent">
                    {mode === 'time' ? seconds(r.set.sec ?? 0) : mode === 'cardio' ? `${r.set.km ?? 0} km` : r.set.kg ? `${weight(r.set.kg, profile.unit)} × ${r.set.reps}` : `${r.set.reps} reps`}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}

      {medals.length > 0 && (
        <>
          <Label className="mt-5 mb-2">Medals earned</Label>
          <div className="flex flex-wrap gap-3">
            {medals.map((m) => (
              <div key={m.id} className="flex w-[84px] flex-col items-center text-center">
                <img src={medalSrc(m.id)} alt="" className="animate-pop size-[72px]" />
                <span className="mt-1 text-[12px] leading-tight font-bold">{m.name}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <Button size="lg" className="mt-6 w-full" onClick={close}>
        Nice
      </Button>
    </Sheet>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[16px] bg-raised-2 px-3 py-3 text-center">
      <Label>{label}</Label>
      <div className="num mt-1 text-[18px] font-bold">{value}</div>
    </div>
  )
}
