import { useEffect, useRef, useState } from 'react'
import { artOf, getExercise } from '../lib/catalog'

// Each drawing is a text file with one SVG path per frame (512×512). Cache parsed frames in memory.
const cache = new Map<string, Promise<string[]>>()

export function loadArt(name: string) {
  let p = cache.get(name)
  if (!p) {
    p = fetch(`/art/${name}.txt`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => t.split('\n').filter(Boolean))
    p.catch(() => cache.delete(name))
    cache.set(name, p)
  }
  return p
}

function useInView<T extends Element>(eager: boolean) {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(eager)
  useEffect(() => {
    if (seen || !ref.current) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true)
          io.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    io.observe(ref.current)
    return () => io.disconnect()
  }, [seen])
  return [ref, seen] as const
}

interface Props {
  exId: string
  /** Cycle through the frames. Off shows the first frame only (lists, thumbnails). */
  animate?: boolean
  className?: string
  color?: string
  eager?: boolean
  frame?: number
}

export function Art({ exId, animate = false, className = '', color = 'currentColor', eager = false, frame }: Props) {
  const name = artOf(getExercise(exId))
  const [ref, seen] = useInView<HTMLDivElement>(eager)
  const [frames, setFrames] = useState<string[] | null>(null)
  const [i, setI] = useState(0)

  useEffect(() => {
    if (!seen || !name) return
    let live = true
    loadArt(name).then(
      (f) => live && setFrames(f),
      () => live && setFrames([]),
    )
    return () => {
      live = false
    }
  }, [seen, name])

  useEffect(() => {
    if (!animate || !frames || frames.length < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % frames.length), 900)
    return () => clearInterval(t)
  }, [animate, frames])

  const shown = frame ?? i
  return (
    <div ref={ref} className={`relative ${className}`} aria-hidden>
      {frames?.length ? (
        <svg viewBox="0 0 512 512" className="absolute inset-0 h-full w-full">
          {frames.map((d, k) => (
            <path
              key={k}
              d={d}
              fill={color}
              fillRule="evenodd"
              style={{ opacity: k === shown % frames.length ? 1 : 0, transition: animate ? 'opacity 260ms ease' : undefined }}
            />
          ))}
        </svg>
      ) : null}
    </div>
  )
}
