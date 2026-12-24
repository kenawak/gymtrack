import { useState } from 'react'
import { logWeight, useProfile, useWeights } from '../lib/data'
import { fromUnit, toUnit, trim } from '../lib/format'
import { toast } from '../lib/nav'
import { Button, Sheet, Stepper } from './ui'

/** Bottom sheet to log today's weight, prefilled with the last weigh-in. */
export function WeightLog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile()
  const weights = useWeights()
  const unit = profile?.unit ?? 'kg'
  const last = weights?.[weights.length - 1]?.kg
  const [value, setValue] = useState<number | null>(null)
  const shown = value ?? Number(trim(toUnit(last ?? 70, unit)))
  return (
    <Sheet open={open} onClose={onClose} title="Today's weight">
      <p className="-mt-1 mb-4 text-[13.5px] font-semibold text-ink-2">Same time each day works best, ideally in the morning.</p>
      <Stepper value={shown} step={unit === 'kg' ? 0.1 : 0.2} min={20} onChange={(v) => setValue(v)} format={(v) => `${trim(v)} ${unit}`} />
      <Button
        size="lg"
        className="mt-4 w-full"
        onClick={async () => {
          await logWeight(fromUnit(shown, unit))
          toast(`Logged ${trim(shown)} ${unit}`, 'sage')
          setValue(null)
          onClose()
        }}
      >
        Save
      </Button>
    </Sheet>
  )
}
