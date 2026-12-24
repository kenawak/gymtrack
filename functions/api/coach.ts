// POST /api/coach: the AI coach. Builds and revises training plans and writes meal plans.
// Runs as a Cloudflare Pages Function so the Anthropic key never reaches the browser.
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import { exercises } from '../../src/lib/catalog'
import {
  available,
  catalogFor,
  describeIntake,
  MealsOut,
  PlanOut,
  type CoachRequest,
  type CoachResponse,
  type FoodPrefs,
  type Intake,
  type Targets,
} from '../../src/lib/coach-schema'

interface Env {
  ANTHROPIC_API_KEY?: string
  TELEGRAM_BOT_TOKEN?: string
  /** KV namespace for per-user daily limits. Optional: without it there are no limits. */
  AI_LIMITS?: KVNamespace
}

const MODEL = 'claude-opus-5-5'
const LIMIT_TELEGRAM = 25
const LIMIT_ANON = 8

const PLAN_SYSTEM = `You are an experienced strength and conditioning coach. You write weekly training plans that real people stick to: simple, effective, and fitted to their goal, schedule, equipment and preferences.

You are given facts about one person and a catalogue of the exercises they can do with their equipment (one per line: id | name | main muscle | equipment | level | mode). Use only exercises from that catalogue, referenced by their exact id.

How to build the plan:
- One workout per training day, in the order they will be done. The days rotate, so a missed day just shifts.
- Fit the session length: budget about 3 minutes per working set for compound lifts (4 for heavy strength work) and 2 for isolation and core.
- Build muscle: each muscle trained about twice a week, roughly 10–20 hard sets per muscle per week, 6–12 reps on compounds and 10–15 on isolation, 60–120 s rest.
- Get stronger: build around squat, hinge, press and pull patterns at 3–6 reps with 2–3 min rest; accessories at 6–10.
- Lose weight: keep lifting heavy enough to hold on to muscle (mostly 6–12 reps), keep rests shorter (45–75 s), and when time allows end most days with 10–20 minutes of steady cardio or a short conditioning finisher.
- Gain weight: muscle-building structure with an emphasis on big compound lifts.
- General fitness: full-body days, moderate reps, a little conditioning.
- Beginners get fewer exercises (4–5 a day), simple movements, full-body or upper/lower splits.
- Favourite exercises are a promise: include every favourite at least once a week in the slot where it fits naturally, replacing the closest alternative rather than stacking redundant movements.
- Take anything the person says to avoid seriously. Leave out exercises that load an injured area and pick a safer alternative for that muscle.
- Order each day: main compound first, then secondary compounds, then isolation, then core or cardio.
- Give a rep range (for example 8–12), not a single number. The app adds weight automatically once every set reaches the top of the range, so the range is the progression.
- Timed holds: repsMin and repsMax 0, seconds 20–60. Cardio: one set, repsMin and repsMax 0, seconds = minutes × 60.

Write the summary to the person ("you"), in plain words, two sentences at most: why this plan suits their goal, and which favourites or limits you honoured.`

const MEALS_SYSTEM = `You are a sports nutritionist who writes simple, realistic meal plans people can actually cook and afford.

Write one typical day of eating for the person described. The daily totals of your items must land within 5% of the calorie and protein targets given, and close to the carb and fat targets. Use foods that are easy to find where the person lives, guided by their cuisine preference; use common household amounts or grams; keep each meal to two to four items. Respect their diet:
- vegetarian: no meat or fish
- vegan: no animal products
- fasting: Orthodox fasting style, no animal products at all

Leave out any food they say to avoid. Give honest per-item calories and macros. Tips are two or three short, practical lines tied to their goal.`

// ---- Request checks ----

function bad(message: string, status = 400): Response {
  const body: CoachResponse = { ok: false, error: 'bad_request', message }
  return Response.json(body, { status })
}

const ids = new Set(exercises.map((e) => e.id))

function checkIntake(i: unknown): Intake | null {
  const x = i as Intake
  if (!x || typeof x !== 'object') return null
  const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && v >= lo && v <= hi
  if (!['lose', 'gain', 'muscle', 'strength', 'fit'].includes(x.goal)) return null
  if (!['male', 'female'].includes(x.sex) || !['low', 'medium', 'high'].includes(x.activity)) return null
  if (!num(x.age, 13, 95) || !num(x.heightCm, 120, 230) || !num(x.weightKg, 30, 300)) return null
  if (x.targetKg != null && !num(x.targetKg, 30, 300)) return null
  if (!['gym', 'home'].includes(x.where) || !Array.isArray(x.kit) || x.kit.length > 5) return null
  if (!Array.isArray(x.weekdays) || !x.weekdays.length || x.weekdays.length > 7 || !x.weekdays.every((d) => num(d, 0, 6))) return null
  if (!num(x.minutes, 15, 150) || !['beginner', 'intermediate', 'advanced'].includes(x.level)) return null
  if (!Array.isArray(x.favorites) || x.favorites.length > 12 || !x.favorites.every((id) => ids.has(id))) return null
  if (typeof x.avoid !== 'string' || x.avoid.length > 400) return null
  return x
}

function checkPrefs(p: unknown): FoodPrefs | null {
  const x = p as FoodPrefs
  if (!x || !['any', 'vegetarian', 'vegan', 'fasting'].includes(x.diet)) return null
  if (typeof x.cuisine !== 'string' || x.cuisine.length > 80 || typeof x.avoid !== 'string' || x.avoid.length > 300) return null
  if (typeof x.mealsPerDay !== 'number' || x.mealsPerDay < 2 || x.mealsPerDay > 6) return null
  return x
}

// ---- Who is asking, and have they asked too much today ----

async function verifyTelegram(initData: string, botToken: string): Promise<number | null> {
  const params = new URLSearchParams(initData)
  const hash = params.get('hash')
  if (!hash) return null
  params.delete('hash')
  const check = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n')
  const enc = new TextEncoder()
  const hmac = async (key: ArrayBuffer | Uint8Array, data: string) => {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    return crypto.subtle.sign('HMAC', k, enc.encode(data))
  }
  const secret = await hmac(enc.encode('WebAppData'), botToken)
  const sig = [...new Uint8Array(await hmac(secret, check))].map((b) => b.toString(16).padStart(2, '0')).join('')
  if (sig !== hash) return null
  const age = Date.now() / 1000 - Number(params.get('auth_date') ?? 0)
  if (age > 7 * 86400) return null
  try {
    return (JSON.parse(params.get('user') ?? '{}') as { id?: number }).id ?? null
  } catch {
    return null
  }
}

async function overLimit(request: Request, env: Env) {
  if (!env.AI_LIMITS) return false
  const init = request.headers.get('x-telegram-init-data')
  const tgUser = init && env.TELEGRAM_BOT_TOKEN ? await verifyTelegram(init, env.TELEGRAM_BOT_TOKEN) : null
  const who = tgUser ? `tg:${tgUser}` : `ip:${request.headers.get('cf-connecting-ip') ?? 'unknown'}`
  const limit = tgUser ? LIMIT_TELEGRAM : LIMIT_ANON
  const key = `rl:${who}:${new Date().toISOString().slice(0, 10)}`
  const used = Number(await env.AI_LIMITS.get(key)) || 0
  if (used >= limit) return true
  await env.AI_LIMITS.put(key, String(used + 1), { expirationTtl: 2 * 86400 })
  return false
}

// ---- Calling Claude ----

async function ask<T extends z.ZodType>(env: Env, system: string, user: string, schema: T): Promise<z.infer<T>> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: zodOutputFormat(schema) },
    system,
    messages: [{ role: 'user', content: user }],
  })
  if (response.stop_reason === 'refusal') throw new Error('The coach declined this request')
  if (response.stop_reason === 'max_tokens') throw new Error('The answer was cut short')
  if (!response.parsed_output) throw new Error('The coach replied in an unexpected format')
  return response.parsed_output as z.infer<T>
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v || 0)))

/** Keep only exercises that exist and suit the person's kit, with sane numbers. */
function cleanPlan(plan: PlanOut, intake: Intake): PlanOut {
  const days = plan.days
    .map((d) => ({
      name: d.name.slice(0, 40),
      exercises: d.exercises
        .filter((x) => {
          const e = exercises.find((y) => y.id === x.id)
          return e && available(e, intake)
        })
        .map((x) => ({
          id: x.id,
          sets: clamp(x.sets, 1, 8),
          repsMin: clamp(x.repsMin, 0, 50),
          repsMax: clamp(Math.max(x.repsMax, x.repsMin), 0, 60),
          seconds: clamp(x.seconds, 0, 3600),
          restSec: clamp(x.restSec, 15, 300),
        })),
    }))
    .filter((d) => d.exercises.length >= 2)
  if (!days.length) throw new Error('The plan came back without usable exercises')
  return { ...plan, name: plan.name.slice(0, 40), days }
}

const compactPlan = (p: PlanOut) =>
  JSON.stringify({
    name: p.name,
    days: p.days.map((d) => ({
      name: d.name,
      exercises: d.exercises.map((x) => ({ ...x, name: exercises.find((e) => e.id === x.id)?.name })),
    })),
  })

const targetsLine = (t: Targets) => `Daily targets: ${t.kcal} kcal, ${t.protein} g protein, ${t.carbs} g carbs, ${t.fat} g fat.`

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.ANTHROPIC_API_KEY) {
    const body: CoachResponse = { ok: false, error: 'unavailable', message: 'The AI coach is not set up yet.' }
    return Response.json(body, { status: 503 })
  }
  let req: CoachRequest
  try {
    req = (await request.json()) as CoachRequest
  } catch {
    return bad('Expected JSON')
  }
  const intake = checkIntake((req as { intake?: unknown }).intake)
  if (!intake) return bad('Some of your details look off. Check them and try again.')
  if ((req.action === 'revise' || req.action === 'meals') && typeof req.message === 'string' && req.message.length > 500) {
    return bad('Keep the message under 500 characters.')
  }
  if (await overLimit(request, env)) {
    const body: CoachResponse = { ok: false, error: 'limit', message: "You've asked the coach a lot today. Try again tomorrow." }
    return Response.json(body, { status: 429 })
  }

  try {
    const person = describeIntake(intake)
    if (req.action === 'plan' || req.action === 'revise') {
      const catalog = `Exercise catalogue (only these are available to this person):\n${catalogFor(intake)}`
      const user =
        req.action === 'plan'
          ? `${person}\n\n${catalog}\n\nWrite their plan. Leave "reply" empty.`
          : `${person}\n\n${catalog}\n\nTheir current plan:\n${compactPlan(req.plan)}\n\nThey asked: "${req.message.trim()}"\n\nReturn the full updated plan. Change only what the request needs and keep everything else as it is. In "reply", say in one or two sentences what you changed. If the request is unsafe or not about training, return the plan unchanged and explain why in "reply".`
      const plan = cleanPlan(await ask(env, PLAN_SYSTEM, user, PlanOut), intake)
      const body: CoachResponse = { ok: true, plan }
      return Response.json(body)
    }
    if (req.action === 'meals') {
      const prefs = checkPrefs(req.prefs)
      if (!prefs) return bad('Check your food preferences and try again.')
      const food = `Diet: ${prefs.diet}. Cuisine they like: ${prefs.cuisine || 'no preference'}. Meals per day (snacks count): ${prefs.mealsPerDay}. Foods to avoid: ${prefs.avoid || 'none'}.`
      const user = req.current
        ? `${person}\n${targetsLine(req.targets)}\n${food}\n\nTheir current day of eating:\n${JSON.stringify(req.current.meals)}\n\nThey asked: "${(req.message ?? '').trim()}"\n\nReturn the full updated day. Change only what the request needs. Say what you changed in "reply".`
        : `${person}\n${targetsLine(req.targets)}\n${food}\n\nWrite their day of eating. Leave "reply" empty.`
      const meals = await ask(env, MEALS_SYSTEM, user, MealsOut)
      const body: CoachResponse = { ok: true, meals }
      return Response.json(body)
    }
    return bad('Unknown action')
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      const body: CoachResponse = { ok: false, error: 'unavailable', message: 'The AI coach is not set up correctly.' }
      return Response.json(body, { status: 503 })
    }
    if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError) {
      const body: CoachResponse = { ok: false, error: 'failed', message: 'The coach is busy. Try again in a minute.' }
      return Response.json(body, { status: 503 })
    }
    const body: CoachResponse = { ok: false, error: 'failed', message: e instanceof Error ? e.message : 'Something went wrong' }
    return Response.json(body, { status: 502 })
  }
}
