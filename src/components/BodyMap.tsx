import body from '../data/body.json'
import type { MuscleId } from '../lib/catalog'

type Paths = { base: string[]; lite: string[]; fills: Record<string, string[]>; hits: Record<string, string[]>; head?: string[]; headInner?: string[] }

interface Props {
  sex?: 'male' | 'female'
  /** 0..1 per muscle; drawn in the accent with that much strength. */
  heat?: Partial<Record<MuscleId, number>>
  selected?: Set<string>
  secondary?: Set<string>
  onToggle?: (m: MuscleId) => void
  className?: string
}

export function BodyMap({ sex = 'male', heat, selected, secondary, onToggle, className = '' }: Props) {
  const p = body[sex] as Paths
  const fillFor = (m: string) => {
    if (selected?.has(m)) return { fill: 'var(--color-accent)', opacity: 1 }
    if (secondary?.has(m)) return { fill: 'var(--color-accent)', opacity: 0.38 }
    const h = heat?.[m as MuscleId]
    if (h) return { fill: 'var(--color-accent)', opacity: 0.18 + 0.82 * h }
    return { fill: '#4a4542', opacity: 1 }
  }
  return (
    <svg viewBox={`0 0 ${body.width} ${body.height}`} className={className}>
      {p.base.map((d, i) => (
        <path key={`b${i}`} d={d} fill="#2a2725" />
      ))}
      {p.lite.map((d, i) => (
        <path key={`l${i}`} d={d} fill="#34302e" />
      ))}
      {p.head?.map((d, i) => (
        <path key={`h${i}`} d={d} fill="#2a2725" />
      ))}
      {Object.entries(p.fills).map(([m, ds]) => {
        const f = fillFor(m)
        return ds.map((d, i) => (
          <path
            key={`${m}${i}`}
            d={d}
            fill={f.fill}
            fillOpacity={f.opacity}
            style={{ transition: 'fill-opacity 200ms, fill 200ms' }}
          />
        ))
      })}
      {onToggle &&
        Object.entries(p.hits).map(([m, ds]) =>
          ds.map((d, i) => (
            <path
              key={`hit${m}${i}`}
              d={d}
              fill="transparent"
              className="cursor-pointer"
              onClick={() => onToggle(m as MuscleId)}
            />
          )),
        )}
    </svg>
  )
}
