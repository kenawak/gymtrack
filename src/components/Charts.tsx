import { useState, type PointerEvent } from 'react'
import { dayKey, fmtDate, startOfWeek } from '../lib/format'

// One hue (copper) for every magnitude; more = stronger. Text never takes the series color.
const HEAT = ['var(--color-heat-0)', 'rgb(217 161 132 / 0.28)', 'rgb(217 161 132 / 0.5)', 'rgb(217 161 132 / 0.75)', 'var(--color-accent)']

/** GitHub-style consistency grid: weeks across, Monday–Sunday down. */
export function Heatmap({ days, weeks = 20, label }: { days: Map<string, { sets: number }>; weeks?: number; label: (sets: number, date: Date) => string }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null)
  const start = startOfWeek(Date.now())
  start.setDate(start.getDate() - (weeks - 1) * 7)
  const max = Math.max(1, ...[...days.values()].map((d) => d.sets))
  const level = (sets: number) => (sets <= 0 ? 0 : Math.min(4, Math.ceil((sets / max) * 4)))
  const cols = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = new Date(start)
      date.setDate(date.getDate() + w * 7 + d)
      return { date, sets: days.get(dayKey(date))?.sets ?? 0, future: date.getTime() > Date.now() }
    }),
  )
  const months = cols.map((c, i) => (i === 0 || c[0].date.getMonth() !== cols[i - 1][0].date.getMonth() ? fmtDate(c[0].date.getTime(), { month: 'short' }) : ''))
  return (
    <div className="relative" onPointerLeave={() => setTip(null)}>
      <div className="mb-1.5 flex gap-[3px] pl-5">
        {months.map((m, i) => (
          <div key={i} className="label w-0 flex-1 overflow-visible text-[9px] whitespace-nowrap">
            {m}
          </div>
        ))}
      </div>
      <div className="flex gap-[3px]">
        <div className="flex w-[17px] flex-col justify-between py-0.5">
          {['M', '', 'W', '', 'F', '', ''].map((d, i) => (
            <span key={i} className="label h-0 text-[9px] leading-none">
              {d}
            </span>
          ))}
        </div>
        {cols.map((col, i) => (
          <div key={i} className="flex flex-1 flex-col gap-[3px]">
            {col.map((c) => (
              <div
                key={c.date.getTime()}
                className="aspect-square w-full rounded-[3px]"
                style={{ background: c.future ? 'transparent' : HEAT[level(c.sets)] }}
                onPointerEnter={(e: PointerEvent<HTMLDivElement>) => {
                  if (c.future) return
                  const r = e.currentTarget
                  // offsetLeft/Top are relative to the positioned wrapper, which is what Tip uses.
                  setTip({ x: r.offsetLeft + r.offsetWidth / 2, y: r.offsetTop, text: label(c.sets, c.date) })
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex items-center justify-end gap-1">
        <span className="label mr-1 text-[9px]">Less</span>
        {HEAT.map((c) => (
          <span key={c} className="size-2.5 rounded-[2px]" style={{ background: c }} />
        ))}
        <span className="label ml-1 text-[9px]">More</span>
      </div>
      {tip && <Tip x={tip.x} y={tip.y} text={tip.text} />}
    </div>
  )
}

function Tip({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-[10px] border border-line-2 bg-raised-3 px-2.5 py-1.5 text-[12px] font-bold whitespace-nowrap shadow-xl"
      style={{ left: Math.max(50, x), top: y - 6 }}
    >
      {text}
    </div>
  )
}

/** Single-series bars, baseline-anchored with rounded tops. Tap or hover a bar for its value. */
export function Bars({ data, format, height = 120 }: { data: { label: string; value: number; tip: string }[]; format: (v: number) => string; height?: number }) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.value))
  const shown = active ?? data.length - 1
  return (
    <div onPointerLeave={() => setActive(null)}>
      <div className="mb-3 flex items-baseline justify-between">
        <span className="num text-[22px] font-bold">{format(data[shown]?.value ?? 0)}</span>
        <span className="label">{data[shown]?.tip}</span>
      </div>
      <div className="relative flex items-end gap-[2px]" style={{ height }}>
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
        {data.map((d, i) => (
          <button
            key={i}
            aria-label={`${d.tip}: ${format(d.value)}`}
            onPointerEnter={() => setActive(i)}
            onClick={() => setActive(i)}
            className="relative flex h-full flex-1 items-end"
          >
            <span
              className="w-full rounded-t-[4px] transition-[height,background] duration-300"
              style={{
                height: d.value ? `${Math.max(3, (d.value / max) * 100)}%` : 2,
                background: d.value ? (i === shown ? 'var(--color-accent)' : 'rgb(217 161 132 / 0.38)') : 'var(--color-raised-3)',
              }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[2px]">
        {data.map((d, i) => (
          <span key={i} className="label flex-1 text-center text-[8.5px]">
            {i % 3 === (data.length - 1) % 3 ? d.label : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Single-series line with a crosshair that follows the finger. */
export function Line({ points, format, height = 110, compact }: { points: { t: number; v: number }[]; format: (v: number) => string; height?: number; compact?: boolean }) {
  const [hover, setHover] = useState<number | null>(null)
  if (points.length < 2) return null
  const W = 320
  const pad = 8
  const vs = points.map((p) => p.v)
  const lo = Math.min(...vs)
  const hi = Math.max(...vs)
  const span = hi - lo || 1
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - pad * 2)
  const y = (v: number) => pad + (1 - (v - lo) / span) * (height - pad * 2)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const h = hover ?? points.length - 1
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const rel = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((rel - pad) / (W - pad * 2)) * (points.length - 1)))))
  }
  return (
    <div>
      {compact ? (
        <div className="mb-1 text-right text-[11.5px] font-bold text-ink-3">
          {fmtDate(points[h].t)} · {format(points[h].v)}
        </div>
      ) : (
        <div className="mb-2 flex items-baseline justify-between">
          <span className="num text-[22px] font-bold">{format(points[h].v)}</span>
          <span className="label">{fmtDate(points[h].t)}</span>
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full touch-none overflow-visible" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="line-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="rgb(217 161 132)" stopOpacity="0.22" />
            <stop offset="1" stopColor="rgb(217 161 132)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={0} x2={W} y1={pad} y2={pad} stroke="var(--color-line)" strokeDasharray="3 4" />
        <line x1={0} x2={W} y1={height - pad} y2={height - pad} stroke="var(--color-line)" strokeDasharray="3 4" />
        <path d={`${d} L${x(points.length - 1)},${height} L${x(0)},${height} Z`} fill="url(#line-fill)" />
        <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(h)} x2={x(h)} y1={0} y2={height} stroke="var(--color-line-2)" />
        <circle cx={x(h)} cy={y(points[h].v)} r={5} fill="var(--color-accent)" stroke="var(--color-raised)" strokeWidth={2} />
      </svg>
    </div>
  )
}
