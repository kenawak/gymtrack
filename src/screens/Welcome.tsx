import { BarbellIcon, MedalIcon, PersonSimpleRunIcon, WifiSlashIcon } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { Art } from '../components/Art'
import { Button, Label } from '../components/ui'
import { exercises } from '../lib/catalog'
import { loadSample, saveProfile } from '../lib/data'
import { checkMedals, MEDAL_COUNT } from '../lib/medals'
import { useNav } from '../lib/nav'
import { tgFirstName } from '../lib/tg'

const SHOWCASE = ['EIeI8Vf', 'qXTaZnJ', 'lBDjFxJ'].filter((id) => exercises.some((e) => e.id === id))

export function Welcome() {
  const [name, setName] = useState(tgFirstName())
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg')
  const [sex, setSex] = useState<'male' | 'female'>('male')
  const [busy, setBusy] = useState(false)

  const go = async (plan = true) => {
    setBusy(true)
    await saveProfile({ name: name.trim(), unit, sex, createdAt: Date.now() })
    await checkMedals()
    // Straight into picking a plan, so the first screen after this already has a workout on it.
    if (plan) useNav.getState().push({ name: 'planner' })
  }

  return (
    <div className="glow dots fixed inset-0 overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pt-[calc(var(--safe-top)+28px)] pb-[calc(var(--safe-bottom)+24px)]">
        <div className="flex items-center gap-2.5">
          <div className="grid size-10 place-items-center rounded-[12px] bg-gradient-to-br from-[#ecc0a6] to-[#c98d6e] text-on-accent">
            <BarbellIcon size={22} weight="fill" className="-rotate-30" />
          </div>
          <span className="text-[19px] font-black tracking-tight">GymTrack</span>
        </div>

        <div className="mt-8 flex justify-center gap-1">
          {SHOWCASE.map((id, i) => (
            <div key={id} className="animate-rise grid size-[104px] place-items-center rounded-[26px] border border-line bg-raised" style={{ animationDelay: `${i * 90}ms` }}>
              <Art exId={id} animate eager className="size-[88px] text-ink" />
            </div>
          ))}
        </div>

        <h1 className="mt-8 text-[40px] leading-[0.98] font-black tracking-[-0.045em]">
          Tap a muscle.
          <br />
          Log the set.
          <br />
          <span className="text-accent">Watch it add up.</span>
        </h1>
        <div className="mt-5 flex flex-col gap-2.5 text-[14.5px] font-semibold text-ink-2">
          <Point icon={PersonSimpleRunIcon}>{exercises.length} exercises, each one animated</Point>
          <Point icon={WifiSlashIcon}>No account, works offline, data stays on your phone</Point>
          <Point icon={MedalIcon}>{`Records, streaks, levels and ${MEDAL_COUNT} medals to earn`}</Point>
        </div>

        <div className="mt-8 flex flex-col gap-3">
          <div>
            <Label className="mb-1.5">What should we call you?</Label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="h-12 w-full rounded-full border border-line bg-raised px-4 text-[16px] font-bold outline-none placeholder:text-ink-3 focus:border-accent/50"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Choice label="Units" value={unit} options={['kg', 'lb']} onChange={setUnit} />
            <Choice label="Body map" value={sex} options={['male', 'female']} labels={['Male', 'Female']} onChange={setSex} />
          </div>
        </div>

        <div className="mt-auto pt-8">
          <Button size="lg" className="w-full" disabled={busy} onClick={() => go()}>
            Build my plan
          </Button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await go(false)
              await loadSample()
            }}
            className="mt-3 w-full text-[14px] font-bold text-ink-2"
          >
            Or look around with sample data
          </button>
        </div>
      </div>
    </div>
  )
}

function Point({ icon: I, children }: { icon: typeof MedalIcon; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
        <I size={15} weight="bold" />
      </span>
      {children}
    </div>
  )
}

function Choice<T extends string>({ label, value, options, labels, onChange }: { label: string; value: T; options: T[]; labels?: string[]; onChange: (v: T) => void }) {
  return (
    <div>
      <Label className="mb-1.5">{label}</Label>
      <div className="flex rounded-full border border-line bg-raised p-1">
        {options.map((o, i) => (
          <button key={o} onClick={() => onChange(o)} className={`h-9 flex-1 rounded-full text-[13.5px] font-extrabold transition-colors ${value === o ? 'bg-ink text-page' : 'text-ink-3'}`}>
            {labels?.[i] ?? o}
          </button>
        ))}
      </div>
    </div>
  )
}
