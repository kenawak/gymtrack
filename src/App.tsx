import { BarbellIcon, ChartLineUpIcon, HouseIcon, PlayIcon, UserIcon, type Icon } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Toasts, useTick } from './components/ui'
import { useProfile } from './lib/data'
import { useLive } from './lib/live'
import { useNav, type Screen, type Tab } from './lib/nav'
import { bindBackButton, haptic } from './lib/tg'
import { clock } from './lib/format'
import { getExercise } from './lib/catalog'
import { Today } from './screens/Today'
import { Progress } from './screens/Progress'
import { Library } from './screens/Library'
import { Profile } from './screens/Profile'
import { ExerciseDetail } from './screens/ExerciseDetail'
import { SessionDetail } from './screens/SessionDetail'
import { Train } from './screens/Train'
import { LiveSession, RestAlarm } from './screens/LiveSession'
import { History } from './screens/History'
import { RoutineEditor, Routines } from './screens/Routines'
import { Medals } from './screens/Medals'
import { Picker } from './screens/Picker'
import { Welcome } from './screens/Welcome'
import { SummarySheet } from './screens/Summary'
import { PlanLibrary, PlanOverview, Planner } from './screens/Plans'

function renderScreen(s: Screen): ReactNode {
  switch (s.name) {
    case 'exercise':
      return <ExerciseDetail id={s.id} />
    case 'session':
      return <SessionDetail id={s.id} />
    case 'train':
      return <Train />
    case 'live':
      return <LiveSession />
    case 'history':
      return <History />
    case 'routines':
      return <Routines />
    case 'routine':
      return <RoutineEditor id={s.id} />
    case 'medals':
      return <Medals />
    case 'pick':
      return <Picker purpose={s.purpose} />
    case 'settings':
      return <Profile />
    case 'planner':
      return <Planner template={s.template} />
    case 'plans':
      return <PlanLibrary />
    case 'plan':
      return <PlanOverview />
  }
}

const TABS: { id: Tab; icon: Icon; label: string }[] = [
  { id: 'today', icon: HouseIcon, label: 'Today' },
  { id: 'progress', icon: ChartLineUpIcon, label: 'Progress' },
  { id: 'library', icon: BarbellIcon, label: 'Exercises' },
  { id: 'profile', icon: UserIcon, label: 'You' },
]

function Dock() {
  const { tab, setTab, push } = useNav()
  const session = useLive((l) => l.session)
  const button = (t: (typeof TABS)[number]) => (
    <button
      key={t.id}
      aria-label={t.label}
      onClick={() => {
        haptic.select()
        setTab(t.id)
      }}
      className={`press grid size-12 place-items-center rounded-full transition-colors ${tab === t.id ? 'bg-raised-3 text-ink' : 'text-ink-3'}`}
    >
      <t.icon size={22} weight={tab === t.id ? 'fill' : 'regular'} />
    </button>
  )
  return (
    <nav className="fixed inset-x-0 bottom-[calc(var(--safe-bottom)+12px)] z-30 flex justify-center">
      <div className="flex items-center gap-1 rounded-full border border-line-2 bg-raised/85 p-1.5 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl">
        {TABS.slice(0, 2).map(button)}
        <button
          aria-label={session ? 'Back to workout' : 'Start a workout'}
          onClick={() => {
            haptic.tap()
            push(session ? { name: 'live' } : { name: 'train' })
          }}
          className="press mx-1 grid size-13 place-items-center rounded-full bg-accent text-on-accent shadow-[0_6px_20px_-4px_rgb(217_161_132/0.7)]"
        >
          <PlayIcon size={22} weight="fill" />
        </button>
        {TABS.slice(2).map(button)}
      </div>
    </nav>
  )
}

/** Floating "workout in progress" pill, shown everywhere except the workout itself. */
function LivePill() {
  const session = useLive((l) => l.session)
  const rest = useLive((l) => l.rest)
  const push = useNav((n) => n.push)
  useTick(1000, !!session)
  if (!session) return null
  const current = session.exercises.find((e) => e.sets.some((x) => !x.done)) ?? session.exercises[session.exercises.length - 1]
  const resting = rest && rest.endsAt > Date.now()
  return (
    <button
      onClick={() => push({ name: 'live' })}
      className="press animate-rise fixed inset-x-4 bottom-[calc(var(--safe-bottom)+84px)] z-30 flex items-center gap-3 rounded-full border border-accent/30 bg-raised-2/95 py-2.5 pr-4 pl-3 text-left shadow-2xl backdrop-blur-xl"
    >
      <span className="pulse-dot size-2.5 shrink-0 rounded-full bg-accent" />
      <span className="min-w-0 flex-1 truncate text-[14px] font-bold">
        {current ? getExercise(current.exId)?.name : session.name}
      </span>
      <span className="num text-[15px] font-bold text-accent">
        {resting ? `Rest ${clock(rest.endsAt - Date.now())}` : clock(Date.now() - session.startedAt)}
      </span>
    </button>
  )
}

export function App() {
  const profile = useProfile()
  const { tab, stack, pop } = useNav()
  const load = useLive((l) => l.load)
  const loaded = useLive((l) => l.loaded)

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => bindBackButton(stack.length > 0, pop), [stack.length, pop])

  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
  }, [tab])

  if (profile === undefined || !loaded) return <div className="glow h-full" />
  if (profile === null) return <Welcome />

  const top = stack[stack.length - 1]
  const fullscreen = top && ['live', 'pick', 'train', 'planner'].includes(top.name)

  return (
    <>
      {/* Every layer keeps its own scroll; only the top one is visible. */}
      <main ref={mainRef} hidden={stack.length > 0} className="fixed inset-0 overflow-y-auto overscroll-contain">
        {tab === 'today' && <Today />}
        {tab === 'progress' && <Progress />}
        {tab === 'library' && <Library />}
        {tab === 'profile' && <Profile />}
      </main>
      {stack.map((s, i) => (
        <section key={i} hidden={i !== stack.length - 1} className="fixed inset-0 overflow-y-auto overscroll-contain bg-page">
          {renderScreen(s)}
        </section>
      ))}
      {!fullscreen && <LivePill />}
      {!fullscreen && <Dock />}
      <RestAlarm />
      <SummarySheet />
      <Toasts />
    </>
  )
}
