import { CaretRightIcon, MagnifyingGlassIcon, XIcon } from '@phosphor-icons/react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Art } from '../components/Art'
import { Label, Page, Pill } from '../components/ui'
import { EQUIPMENT, exercises, GROUPS, muscleLabel, search, type Exercise } from '../lib/catalog'
import { useStats } from '../lib/data'
import { useNav } from '../lib/nav'

export function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex h-11 items-center gap-2 rounded-full border border-line bg-raised px-3.5">
      <MagnifyingGlassIcon size={17} weight="bold" className="shrink-0 text-ink-3" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`Search ${exercises.length} exercises`}
        className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none placeholder:text-ink-3"
      />
      {value && (
        <button aria-label="Clear" onClick={() => onChange('')} className="text-ink-3">
          <XIcon size={16} weight="bold" />
        </button>
      )}
    </div>
  )
}

export function Filters({ group, setGroup, equipment, setEquipment }: { group?: string; setGroup: (g?: string) => void; equipment?: string; setEquipment: (e?: string) => void }) {
  return (
    <>
      <div className="scroll-hide -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4">
        <Pill active={!group} onClick={() => setGroup(undefined)}>
          All
        </Pill>
        {GROUPS.map((g) => (
          <Pill key={g.id} active={group === g.id} onClick={() => setGroup(group === g.id ? undefined : g.id)}>
            {g.label}
          </Pill>
        ))}
      </div>
      <div className="scroll-hide -mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4">
        {EQUIPMENT.map((e) => (
          <button
            key={e}
            onClick={() => setEquipment(equipment === e ? undefined : e)}
            className={`press h-7 shrink-0 rounded-full px-3 text-[12px] font-bold ${equipment === e ? 'bg-accent-soft text-accent' : 'text-ink-3'}`}
          >
            {e}
          </button>
        ))}
      </div>
    </>
  )
}

export function useExerciseSearch() {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<string>()
  const [equipment, setEquipment] = useState<string>()
  const q = useDeferredValue(query)
  const results = useMemo(() => search(q, { group, equipment }), [q, group, equipment])
  return { query, setQuery, group, setGroup, equipment, setEquipment, results }
}

export function ExerciseRow({ e, right, onClick, meta }: { e: Exercise; right?: React.ReactNode; onClick: () => void; meta?: string }) {
  return (
    <button onClick={onClick} className="press flex w-full items-center gap-3 rounded-[18px] p-1.5 text-left">
      <div className="grid size-14 shrink-0 place-items-center rounded-[15px] border border-line bg-raised text-ink/85">
        <Art exId={e.id} className="size-12" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold">{e.name}</div>
        <div className="mt-0.5 truncate text-[12.5px] font-semibold text-ink-3">
          {meta ?? `${muscleLabel(e.primary)} · ${e.equipment} · ${e.level}`}
        </div>
      </div>
      {right ?? <CaretRightIcon size={15} className="mr-1 text-ink-3" />}
    </button>
  )
}

export function Library({ back }: { back?: boolean }) {
  const push = useNav((n) => n.push)
  const stats = useStats()
  const s = useExerciseSearch()
  const shown = s.results.slice(0, 120)
  const [more, setMore] = useState(false)
  const list = more ? s.results : shown
  return (
    <Page
      back={back}
      kicker={`${exercises.length} exercises, animated`}
      title="Exercises"
      below={
        <div className="mt-2">
          <SearchBox value={s.query} onChange={s.setQuery} />
          <Filters group={s.group} setGroup={s.setGroup} equipment={s.equipment} setEquipment={s.setEquipment} />
        </div>
      }
    >
      <Label className="mt-3 mb-1">{s.results.length} found</Label>
      <div className="flex flex-col">
        {list.map((e) => {
          const n = stats?.history.get(e.id)?.length
          return <ExerciseRow key={e.id} e={e} onClick={() => push({ name: 'exercise', id: e.id })} meta={n ? `${muscleLabel(e.primary)} · ${e.equipment} · done ${n}×` : undefined} />
        })}
      </div>
      {!more && s.results.length > shown.length && (
        <button onClick={() => setMore(true)} className="press mt-3 h-11 w-full rounded-full bg-raised text-[14px] font-bold text-ink-2">
          Show all {s.results.length}
        </button>
      )}
    </Page>
  )
}
