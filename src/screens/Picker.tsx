import { CheckIcon, XIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Button, IconButton, Label } from '../components/ui'
import { getExercise } from '../lib/catalog'
import { useNav, usePicker } from '../lib/nav'
import { haptic } from '../lib/tg'
import { ExerciseRow, Filters, SearchBox, useExerciseSearch } from './Library'

export function Picker({ purpose }: { purpose: 'live' | 'routine' }) {
  const pop = useNav((n) => n.pop)
  const onPick = usePicker((p) => p.onPick)
  const s = useExerciseSearch()
  const [picked, setPicked] = useState<string[]>([])
  const toggle = (id: string) => {
    haptic.select()
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  }
  return (
    <div className="glow min-h-full pb-[calc(var(--safe-bottom)+100px)]">
      <div className="sticky top-0 z-10 bg-page/85 px-4 pt-[calc(var(--safe-top)+10px)] pb-2 backdrop-blur-xl">
        <div className="mb-3 flex items-center gap-2">
          <IconButton icon={XIcon} label="Close" onClick={pop} />
          <h1 className="flex-1 text-[22px] font-black tracking-[-0.03em]">Add exercises</h1>
        </div>
        <SearchBox value={s.query} onChange={s.setQuery} />
        <Filters group={s.group} setGroup={s.setGroup} equipment={s.equipment} setEquipment={s.setEquipment} />
      </div>
      <div className="px-4">
        <Label className="mt-2 mb-1">{s.results.length} found</Label>
        {s.results.slice(0, 200).map((e) => {
          const on = picked.includes(e.id)
          return (
            <ExerciseRow
              key={e.id}
              e={e}
              onClick={() => toggle(e.id)}
              right={
                <span className={`mr-1 grid size-7 shrink-0 place-items-center rounded-full ${on ? 'bg-accent text-on-accent' : 'border border-line-2'}`}>
                  {on && <CheckIcon size={14} weight="bold" />}
                </span>
              }
            />
          )
        })}
      </div>
      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-page via-page/95 to-transparent px-4 pt-6 pb-[calc(var(--safe-bottom)+16px)]">
          <Button
            size="lg"
            className="w-full"
            onClick={() => {
              onPick?.(picked)
              pop()
            }}
          >
            {purpose === 'live' ? 'Add' : 'Pick'} {picked.length === 1 ? getExercise(picked[0])?.name : `${picked.length} exercises`}
          </Button>
        </div>
      )}
    </div>
  )
}
