import { CaretLeftIcon, CheckIcon, MinusIcon, PlusIcon, type Icon } from '@phosphor-icons/react'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNav, useToasts } from '../lib/nav'
import { haptic } from '../lib/tg'

export function Label({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`label ${className}`}>{children}</div>
}

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-card border border-line bg-raised ${onClick ? 'press cursor-pointer' : ''} ${className}`}
    >
      {children}
    </div>
  )
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'white'

export function Button({
  children,
  onClick,
  variant = 'primary',
  icon: I,
  className = '',
  disabled,
  size = 'md',
}: {
  children?: ReactNode
  onClick?: () => void
  variant?: Variant
  icon?: Icon
  className?: string
  disabled?: boolean
  size?: 'sm' | 'md' | 'lg'
}) {
  const styles: Record<Variant, string> = {
    primary: 'bg-accent text-on-accent shadow-[0_8px_24px_-8px_rgb(217_161_132/0.6)]',
    white: 'bg-ink text-page',
    secondary: 'bg-raised-2 text-ink border border-line',
    ghost: 'text-ink-2',
    danger: 'bg-danger-soft text-danger',
  }
  const sizes = { sm: 'h-9 px-3.5 text-[13px] gap-1.5', md: 'h-12 px-5 text-[15px] gap-2', lg: 'h-14 px-6 text-base gap-2' }
  return (
    <button
      disabled={disabled}
      onClick={() => {
        haptic.tap()
        onClick?.()
      }}
      className={`press inline-flex shrink-0 items-center justify-center rounded-full font-extrabold tracking-tight disabled:opacity-40 ${styles[variant]} ${sizes[size]} ${className}`}
    >
      {I && <I size={size === 'sm' ? 15 : 18} weight="bold" />}
      {children}
    </button>
  )
}

export function IconButton({ icon: I, onClick, label, className = '', tone = 'raised' }: { icon: Icon; onClick?: () => void; label: string; className?: string; tone?: 'raised' | 'plain' | 'accent' }) {
  const t = { raised: 'bg-raised-2 border border-line text-ink', plain: 'text-ink-2', accent: 'bg-accent-soft text-accent' }[tone]
  return (
    <button
      aria-label={label}
      onClick={() => {
        haptic.tap()
        onClick?.()
      }}
      className={`press grid size-10 shrink-0 place-items-center rounded-full ${t} ${className}`}
    >
      <I size={18} weight="bold" />
    </button>
  )
}

export function Pill({ children, active, onClick, className = '' }: { children: ReactNode; active?: boolean; onClick?: () => void; className?: string }) {
  return (
    <button
      onClick={() => {
        haptic.select()
        onClick?.()
      }}
      className={`press h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold whitespace-nowrap transition-colors ${
        active ? 'bg-ink text-page' : 'border border-line bg-raised text-ink-2'
      } ${className}`}
    >
      {children}
    </button>
  )
}

export function Tag({ children, tone = 'muted', icon: I }: { children: ReactNode; tone?: 'muted' | 'accent' | 'sage' | 'info' | 'warn' | 'danger'; icon?: Icon }) {
  const t = {
    muted: 'bg-raised-2 text-ink-2',
    accent: 'bg-accent-soft text-accent',
    sage: 'bg-sage-soft text-sage',
    info: 'bg-info-soft text-info',
    warn: 'bg-warn-soft text-warn',
    danger: 'bg-danger-soft text-danger',
  }[tone]
  return (
    <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-bold ${t}`}>
      {I && <I size={12} weight="bold" />}
      {children}
    </span>
  )
}

export function Stat({ label, value, unit, sub, className = '' }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[18px] border border-line bg-raised p-3.5 ${className}`}>
      <Label>{label}</Label>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="num text-[26px] leading-none font-bold">{value}</span>
        {unit && <span className="text-[13px] font-bold text-ink-3">{unit}</span>}
      </div>
      {sub && <div className="mt-1.5 text-[12px] font-semibold text-ink-3">{sub}</div>}
    </div>
  )
}

/** Full-height screen with a sticky header. Pushed screens get a back button. */
export function Page({
  title,
  kicker,
  children,
  back,
  actions,
  below,
  className = '',
}: {
  title?: ReactNode
  kicker?: ReactNode
  children: ReactNode
  back?: boolean
  actions?: ReactNode
  /** Extra controls that stick with the header, like a search box. */
  below?: ReactNode
  className?: string
}) {
  const pop = useNav((n) => n.pop)
  return (
    <div className={`glow min-h-full pb-36 ${className}`}>
      <header className="sticky top-0 z-20 bg-page/80 px-4 pt-[calc(var(--safe-top)+10px)] pb-2 backdrop-blur-xl">
        <div className="flex min-h-10 items-center gap-2">
          {back && <IconButton icon={CaretLeftIcon} label="Back" onClick={pop} className="-ml-1" />}
          <div className="min-w-0 flex-1">
            {kicker && <Label className="mb-0.5">{kicker}</Label>}
            {title && <h1 className="truncate text-[26px] leading-tight font-black tracking-[-0.03em]">{title}</h1>}
          </div>
          {actions}
        </div>
        {below}
      </header>
      <div className="px-4">{children}</div>
    </div>
  )
}

/** Bottom sheet. Rendered into <body> so it sits above the dock whatever screen opens it. */
export function Sheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: ReactNode }) {
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="animate-fade absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-sheet relative max-h-[88vh] overflow-y-auto rounded-t-[28px] border-t border-line-2 bg-raised px-4 pt-2.5 pb-[calc(var(--safe-bottom)+20px)]">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-raised-3" />
        {title && <h2 className="mb-3 text-[21px] font-black tracking-[-0.02em]">{title}</h2>}
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  format = (v) => String(v),
  placeholder = '–',
  done,
}: {
  value: number | undefined
  onChange: (v: number) => void
  step: number
  min?: number
  format?: (v: number) => string
  placeholder?: string
  done?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const bump = (d: number) => {
    haptic.select()
    onChange(Math.max(min, Math.round(((value ?? 0) + d) * 100) / 100))
  }
  return (
    <div className={`flex h-11 items-center rounded-full ${done ? 'bg-sage-soft' : 'bg-raised-2'}`}>
      <button aria-label="Less" onClick={() => bump(-step)} className="press grid h-full w-9 place-items-center text-ink-3">
        <MinusIcon size={14} weight="bold" />
      </button>
      {editing ? (
        <input
          autoFocus
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const v = parseFloat(text.replace(',', '.'))
            if (!Number.isNaN(v)) onChange(Math.max(min, v))
            setEditing(false)
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="num w-full min-w-0 bg-transparent text-center text-[17px] font-bold outline-none"
        />
      ) : (
        <button
          onClick={() => {
            setText(value != null ? format(value) : '')
            setEditing(true)
          }}
          className={`num min-w-0 flex-1 text-center text-[17px] font-bold ${value == null ? 'text-ink-3' : done ? 'text-sage' : ''}`}
        >
          {value != null ? format(value) : placeholder}
        </button>
      )}
      <button aria-label="More" onClick={() => bump(step)} className="press grid h-full w-9 place-items-center text-ink-3">
        <PlusIcon size={14} weight="bold" />
      </button>
    </div>
  )
}

export function Check({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      aria-label={on ? 'Mark not done' : 'Mark done'}
      onClick={onClick}
      className={`press grid size-11 shrink-0 place-items-center rounded-full transition-colors ${on ? 'bg-sage text-page' : 'border border-line-2 text-ink-3'}`}
    >
      <CheckIcon size={18} weight="bold" className={on ? 'animate-pop' : ''} />
    </button>
  )
}

export function Empty({ icon: I, title, text, action }: { icon: Icon; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="dots flex flex-col items-center rounded-card border border-dashed border-line-2 px-6 py-10 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-accent-soft text-accent">
        <I size={26} weight="duotone" />
      </div>
      <div className="mt-4 text-[17px] font-extrabold">{title}</div>
      <p className="mt-1 max-w-64 text-[14px] leading-snug text-ink-2">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Toasts() {
  const toasts = useToasts((t) => t.toasts)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+12px)] z-[70] flex flex-col items-center gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`animate-rise flex items-center gap-2 rounded-full border border-line-2 bg-raised-2/95 px-4 py-2.5 text-[14px] font-bold shadow-2xl backdrop-blur ${
            t.tone === 'danger' ? 'text-danger' : t.tone === 'sage' ? 'text-sage' : 'text-ink'
          }`}
        >
          <span className={`size-2 rounded-full ${t.tone === 'danger' ? 'bg-danger' : t.tone === 'sage' ? 'bg-sage' : 'bg-accent'}`} />
          {t.text}
        </div>
      ))}
    </div>
  )
}

/** Re-render every `ms` — for running clocks. */
export function useTick(ms = 1000, on = true) {
  const [, set] = useState(0)
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => set((x) => x + 1), ms)
    return () => clearInterval(t)
  }, [ms, on])
}

export function Ring({ progress, size = 44, stroke = 4, children, color = 'var(--color-accent)' }: { progress: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-raised-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))}
          style={{ transition: 'stroke-dashoffset 400ms ease' }}
        />
      </svg>
      {children}
    </div>
  )
}
