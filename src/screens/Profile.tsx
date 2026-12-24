import {
  ArrowSquareOutIcon,
  BarbellIcon,
  CheckIcon,
  CalendarCheckIcon,
  CaretRightIcon,
  CloudArrowDownIcon,
  DownloadSimpleIcon,
  FlameIcon,
  LightningIcon,
  SparkleIcon,
  TrashIcon,
  UploadSimpleIcon,
  UserIcon,
} from '@phosphor-icons/react'
import { useRef, useState, type ReactNode } from 'react'
import { Button, Card, Label, Page, Sheet } from '../components/ui'
import artIndex from '../data/art-index.json'
import { clearSample, eraseAll, loadSample, makeBackup, restoreBackup, saveProfile, useHasSample, useProfile, useStats } from '../lib/data'
import type { Profile as P } from '../lib/db'
import { clock, compact, dayKey, plural, tonnage, weight } from '../lib/format'
import type { CoachGoal } from '../lib/coach-schema'

const GOAL_LABEL: Record<CoachGoal, string> = { lose: 'Lose weight', gain: 'Gain weight', muscle: 'Build muscle', strength: 'Get stronger', fit: 'Stay fit' }
import { toast, useNav } from '../lib/nav'
import { levelOf } from '../lib/stats'
import { haptic, tg } from '../lib/tg'
import { MedalTile, useMedals } from './Medals'
import { usePlan } from './Plans'

export function Profile() {
  const profile = useProfile()
  const stats = useStats()
  const medals = useMedals()
  const hasSample = useHasSample()
  const push = useNav((n) => n.push)
  const plan = usePlan()
  const [erase, setErase] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)
  const [paste, setPaste] = useState(false)
  const [pasted, setPasted] = useState('')
  const [offline, setOffline] = useState<number | null>(null)
  const file = useRef<HTMLInputElement>(null)
  if (!profile || !stats) return null

  const lvl = levelOf(stats.xp)
  const vol = tonnage(stats.totalVolume, profile.unit)
  const shownMedals = medals
    ? [...medals.filter((m) => m.earnedAt).sort((a, b) => b.earnedAt! - a.earnedAt!), ...medals.filter((m) => !m.earnedAt).sort((a, b) => b.value / b.goal - a.value / a.goal)].slice(0, 4)
    : []
  const set = (patch: Partial<P>) => void saveProfile(patch)

  const exportBackup = async () => {
    const json = JSON.stringify(await makeBackup())
    const name = `gymtrack-backup-${dayKey(Date.now())}.json`
    if (tg) {
      // Telegram's in-app browser can't save files, so hand the backup over as text.
      await navigator.clipboard.writeText(json)
      toast('Backup copied. Paste it into Saved Messages.', 'sage')
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast('Backup saved', 'sage')
  }

  const importText = async (text: string) => {
    try {
      const n = await restoreBackup(text)
      toast(`Restored ${plural(n, 'workout')}`, 'sage')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That backup could not be read', 'danger')
    }
  }

  const saveDrawings = async () => {
    if (!navigator.serviceWorker?.controller) {
      toast('Install the app to your home screen first', 'danger')
      return
    }
    const names = artIndex as string[]
    let done = 0
    setOffline(0)
    const queue = [...names]
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        for (let n = queue.shift(); n; n = queue.shift()) {
          await fetch(`/art/${n}.txt`).catch(() => {})
          setOffline(++done / names.length)
        }
      }),
    )
    setOffline(null)
    toast('All drawings saved for offline', 'sage')
  }

  return (
    <Page kicker="You" title={profile.name || 'Your profile'}>
      <Card className="dots relative mt-2 overflow-hidden p-4">
        <div className="flex items-center gap-3.5">
          <div className="grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ecc0a6] to-[#b98f72] text-[26px] font-black text-on-accent">
            {profile.name ? profile.name.slice(0, 1).toUpperCase() : <UserIcon size={28} weight="bold" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between">
              <span className="text-[20px] font-black tracking-tight">Level {lvl.level}</span>
              <span className="num text-[12.5px] font-bold text-ink-3">
                {lvl.into} / {lvl.need} XP
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-raised-3">
              <div className="h-full rounded-full bg-gradient-to-r from-accent-deep to-accent transition-all" style={{ width: `${lvl.progress * 100}%` }} />
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Mini icon={<LightningIcon size={14} weight="fill" className="text-accent" />} value={compact(stats.totalSessions)} label="workouts" />
          <Mini icon={<FlameIcon size={14} weight="fill" className="text-accent" />} value={String(stats.streak)} label="day streak" />
          <Mini value={`${vol.value}`} label={`${vol.unit === 't' ? 'tonnes' : vol.unit} lifted`} />
        </div>
      </Card>

      <div className="mt-6 mb-3 flex items-end justify-between">
        <Label>Medals</Label>
        <button onClick={() => push({ name: 'medals' })} className="text-[13px] font-bold text-ink-2">
          See all {medals?.length}
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {shownMedals.map((m) => (
          <MedalTile key={m.id} m={m} onClick={() => push({ name: 'medals' })} />
        ))}
      </div>

      <Card onClick={() => push(plan ? { name: 'plan' } : { name: 'plans' })} className="mt-7 flex items-center gap-3 p-4">
        <CalendarCheckIcon size={22} weight="duotone" className="text-accent" />
        <div className="min-w-0 flex-1">
          <div className="label">Your plan</div>
          <div className="text-[16px] font-extrabold">{plan ? plan.name : 'No plan yet. Pick one'}</div>
        </div>
        <CaretRightIcon size={15} className="text-ink-3" />
      </Card>

      <Label className="mt-7 mb-2">Body & goal</Label>
      <Card className="divide-y divide-line">
        <Row label="Goal">
          <button onClick={() => setGoalOpen(true)} className="flex items-center gap-1 text-[15px] font-bold text-ink-2">
            {GOAL_LABEL[profile.goal ?? 'muscle']} <CaretRightIcon size={13} />
          </button>
        </Row>
        <Row label="Height">
          <Nudge value={profile.heightCm ? `${profile.heightCm} cm` : '–'} onLess={() => set({ heightCm: (profile.heightCm ?? 172) - 1 })} onMore={() => set({ heightCm: (profile.heightCm ?? 172) + 1 })} />
        </Row>
        <Row label="Age">
          <Nudge
            value={profile.birthYear ? String(new Date().getFullYear() - profile.birthYear) : '–'}
            onLess={() => set({ birthYear: (profile.birthYear ?? new Date().getFullYear() - 25) + 1 })}
            onMore={() => set({ birthYear: (profile.birthYear ?? new Date().getFullYear() - 25) - 1 })}
          />
        </Row>
        {(profile.goal === 'lose' || profile.goal === 'gain') && (
          <Row label="Goal weight">
            <Nudge
              value={profile.targetKg ? `${weight(profile.targetKg, profile.unit)} ${profile.unit}` : '–'}
              onLess={() => set({ targetKg: (profile.targetKg ?? 70) - (profile.unit === 'kg' ? 0.5 : 0.4536) })}
              onMore={() => set({ targetKg: (profile.targetKg ?? 70) + (profile.unit === 'kg' ? 0.5 : 0.4536) })}
            />
          </Row>
        )}
        <Row label="Day to day">
          <Segment value={profile.activity ?? 'medium'} options={['low', 'medium', 'high']} labels={['Low', 'Mid', 'High']} onChange={(activity) => set({ activity })} />
        </Row>
      </Card>

      <Label className="mt-7 mb-2">Settings</Label>
      <Card className="divide-y divide-line">
        <Row label="Name">
          <input
            defaultValue={profile.name}
            onBlur={(e) => set({ name: e.target.value.trim() })}
            placeholder="Your name"
            className="w-36 bg-transparent text-right text-[15px] font-bold outline-none placeholder:text-ink-3"
          />
        </Row>
        <Row label="Units">
          <Segment value={profile.unit} options={['kg', 'lb']} onChange={(unit) => set({ unit })} />
        </Row>
        <Row label="Body map">
          <Segment value={profile.sex} options={['male', 'female']} labels={['Male', 'Female']} onChange={(sex) => set({ sex })} />
        </Row>
        <Row label="Rest timer">
          <Nudge value={clock(profile.restSec * 1000)} onLess={() => set({ restSec: Math.max(0, profile.restSec - 15) })} onMore={() => set({ restSec: profile.restSec + 15 })} />
        </Row>
        {!plan && (
          <Row label="Weekly goal">
            <Nudge value={plural(profile.weeklyGoal, 'day')} onLess={() => set({ weeklyGoal: Math.max(1, profile.weeklyGoal - 1) })} onMore={() => set({ weeklyGoal: Math.min(7, profile.weeklyGoal + 1) })} />
          </Row>
        )}
</Card>

      <Card className="mt-3">
        <Action icon={BarbellIcon} label="Exercise library" onClick={() => push({ name: 'library' })} />
      </Card>

      <Label className="mt-7 mb-2">Your data</Label>
      <p className="mb-2.5 text-[13px] leading-snug font-semibold text-ink-3">
        Everything stays on this device. No account, no server. Back up now and then.
      </p>
      <Card className="divide-y divide-line">
        <Action icon={DownloadSimpleIcon} label={tg ? 'Copy backup' : 'Export backup'} onClick={exportBackup} />
        <Action icon={UploadSimpleIcon} label="Restore a backup" onClick={() => (tg ? setPaste(true) : file.current?.click())} />
        <Action
          icon={CloudArrowDownIcon}
          label={offline != null ? `Saving drawings… ${Math.round(offline * 100)}%` : 'Save all drawings for offline'}
          onClick={() => offline == null && void saveDrawings()}
        />
        {hasSample ? (
          <Action icon={SparkleIcon} label="Remove sample data" onClick={async () => (await clearSample(), toast('Sample data removed'))} />
        ) : (
          <Action icon={SparkleIcon} label="Try with sample data" onClick={async () => (await loadSample(), toast('Sample data loaded', 'sage'))} />
        )}
        <Action icon={TrashIcon} label="Erase everything" danger onClick={() => setErase(true)} />
      </Card>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (f) await importText(await f.text())
          e.target.value = ''
        }}
      />

      <Label className="mt-7 mb-2">About</Label>
      <Card className="p-4">
        <div className="text-[15px] font-extrabold">Based on GymMane by InlitX</div>
        <p className="mt-1.5 text-[13px] leading-relaxed font-semibold text-ink-3">
          GymTrack is free software under the GNU GPL v3. Exercise data and the body map come from GymMane; medals and plans are GymTrack's own. Exercise drawings are from Workout Guide by Bryl
          Lim, Everkinetic and Open Exercise Art by Alex Mollard, under CC BY-SA 4.0. Fonts: Nunito, Archivo and Space Mono, under the SIL Open Font License.
        </p>
        <a href="https://github.com/InlitX/GymMane" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-bold text-accent">
          GymMane on GitHub <ArrowSquareOutIcon size={13} weight="bold" />
        </a>
      </Card>
      <p className="mt-4 text-center text-[12px] font-semibold text-ink-3">GymTrack {__APP_VERSION__}</p>

      <Sheet open={goalOpen} onClose={() => setGoalOpen(false)} title="Your goal">
        <div className="flex flex-col gap-1.5">
          {(Object.keys(GOAL_LABEL) as CoachGoal[]).map((g) => (
            <button
              key={g}
              onClick={() => {
                set({ goal: g })
                setGoalOpen(false)
              }}
              className={`press flex h-13 items-center justify-between rounded-[16px] px-4 text-[15px] font-bold ${profile.goal === g ? 'bg-accent-soft text-accent' : 'bg-raised-2'}`}
            >
              {GOAL_LABEL[g]}
              {profile.goal === g && <CheckIcon size={16} weight="bold" />}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[12.5px] font-semibold text-ink-3">Changes your calorie target. To rebuild your training around it, ask the coach on the Plan tab.</p>
      </Sheet>

      <Sheet open={erase} onClose={() => setErase(false)} title="Erase everything?">
        <p className="text-[15px] font-semibold text-ink-2">
          All workouts, routines, medals and settings on this device are deleted. There is no undo, so export a backup first if you might want it.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            size="lg"
            variant="danger"
            icon={TrashIcon}
            onClick={async () => {
              await eraseAll()
              setErase(false)
            }}
          >
            Erase everything
          </Button>
          <Button size="lg" variant="secondary" onClick={() => setErase(false)}>
            Cancel
          </Button>
        </div>
      </Sheet>

      <Sheet open={paste} onClose={() => setPaste(false)} title="Restore a backup">
        <p className="text-[14px] font-semibold text-ink-2">Paste the backup text you copied earlier.</p>
        <textarea
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          className="mt-3 h-32 w-full rounded-[16px] border border-line bg-raised-2 p-3 font-mono text-[12px] outline-none"
        />
        <Button
          size="lg"
          className="mt-3 w-full"
          disabled={!pasted.trim()}
          onClick={async () => {
            await importText(pasted)
            setPaste(false)
            setPasted('')
          }}
        >
          Restore
        </Button>
      </Sheet>
    </Page>
  )
}

function Mini({ icon, value, label }: { icon?: ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-[14px] bg-raised-2/70 py-2.5">
      <div className="flex items-center justify-center gap-1">
        {icon}
        <span className="num text-[18px] font-bold">{value}</span>
      </div>
      <div className="label mt-0.5 text-[9.5px]">{label}</div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
      <span className="text-[15px] font-bold">{label}</span>
      {children}
    </div>
  )
}

function Segment<T extends string>({ value, options, labels, onChange }: { value: T; options: T[]; labels?: string[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-full bg-raised-2 p-1">
      {options.map((o, i) => (
        <button
          key={o}
          onClick={() => {
            haptic.select()
            onChange(o)
          }}
          className={`h-8 rounded-full px-3.5 text-[13px] font-extrabold transition-colors ${value === o ? 'bg-ink text-page' : 'text-ink-3'}`}
        >
          {labels?.[i] ?? o}
        </button>
      ))}
    </div>
  )
}

function Nudge({ value, onLess, onMore }: { value: string; onLess: () => void; onMore: () => void }) {
  return (
    <div className="flex h-9 items-center rounded-full bg-raised-2">
      <button aria-label="Less" onClick={onLess} className="press h-full px-3 text-[17px] font-bold text-ink-3">
        −
      </button>
      <span className="num min-w-14 text-center text-[14px] font-bold">{value}</span>
      <button aria-label="More" onClick={onMore} className="press h-full px-3 text-[17px] font-bold text-ink-3">
        +
      </button>
    </div>
  )
}

function Action({ icon: I, label, onClick, danger }: { icon: typeof TrashIcon; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`press flex min-h-14 w-full items-center gap-3 px-4 text-left text-[15px] font-bold ${danger ? 'text-danger' : ''}`}>
      <I size={19} weight="bold" className={danger ? '' : 'text-ink-2'} />
      <span className="flex-1">{label}</span>
      {!danger && <CaretRightIcon size={14} className="text-ink-3" />}
    </button>
  )
}
