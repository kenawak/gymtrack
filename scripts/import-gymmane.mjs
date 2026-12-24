#!/usr/bin/env node
// Pulls exercise data, body map, medals and art from GymMane (GPL-3.0, art CC BY-SA 4.0)
// and writes them into src/data and public/. Safe to re-run to pick up upstream changes.
//
//   node scripts/import-gymmane.mjs            # clone or update .cache/gymmane, then import
//   GYMMANE_DIR=/path/to/GymMane node scripts/import-gymmane.mjs
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const upstream = 'https://github.com/InlitX/GymMane.git'
const src = process.env.GYMMANE_DIR ?? join(root, '.cache/gymmane')
const sparse = [
  '/assets/art/',
  '/assets/badges/',
  '/assets/audio/rest_over.wav',
  '/lib/catalog/',
  '/lib/l10n/app_en.arb',
  '/LICENSE',
  '/CREDITS.md',
  '/ADDITIONAL_TERMS.md',
]

const git = (...args) => execFileSync('git', ['-C', src, ...args], { encoding: 'utf8' }).trim()

if (!process.env.GYMMANE_DIR) {
  if (!existsSync(join(src, '.git'))) {
    mkdirSync(dirname(src), { recursive: true })
    execFileSync('git', ['clone', '--depth', '1', '--filter=blob:none', '--no-checkout', upstream, src], { stdio: 'inherit' })
    git('sparse-checkout', 'set', '--no-cone', ...sparse)
    git('checkout')
  } else {
    git('sparse-checkout', 'set', '--no-cone', ...sparse)
    git('pull', '--ff-only', '--depth', '1')
  }
}
const commit = git('rev-parse', 'HEAD')

// ---- A small parser for the Dart constant literals GymMane keeps its data in ----

function tokenize(text) {
  const out = []
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (/\s/.test(c)) { i++; continue }
    if (text.startsWith('//', i)) { i = text.indexOf('\n', i); if (i < 0) break; continue }
    if (text.startsWith('/*', i)) { i = text.indexOf('*/', i) + 2; continue }
    const raw = c === 'r' && (text[i + 1] === "'" || text[i + 1] === '"')
    if (raw || c === "'" || c === '"') {
      const q = raw ? text[i + 1] : c
      i += raw ? 2 : 1
      let s = ''
      while (text[i] !== q) {
        if (!raw && text[i] === '\\') {
          const n = text[i + 1]
          s += n === 'n' ? '\n' : n === 't' ? '\t' : n
          i += 2
        } else s += text[i++]
      }
      i++
      const prev = out[out.length - 1]
      if (prev?.t === 'str') prev.v += s // adjacent literals concatenate
      else out.push({ t: 'str', v: s })
      continue
    }
    const num = /^-?\d+(\.\d+)?/.exec(text.slice(i, i + 32))
    if (num) { out.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue }
    const id = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*/.exec(text.slice(i, i + 200))
    if (id) { if (id[0] !== 'const') out.push({ t: 'id', v: id[0] }); i += id[0].length; continue }
    out.push({ t: 'p', v: c })
    i++
  }
  return out
}

function parseValue(toks, pos) {
  let p = pos
  const tok = toks[p]
  const is = (v) => toks[p]?.t === 'p' && toks[p].v === v
  if (tok.t === 'str' || tok.t === 'num') return [tok.v, p + 1]
  if (tok.t === 'p' && tok.v === '<') { // typed literal: <String>[...]
    while (!is('>')) p++
    return parseValue(toks, p + 1)
  }
  if (tok.t === 'p' && tok.v === '[') {
    const list = []
    p++
    while (!is(']')) {
      const [v, n] = parseValue(toks, p)
      list.push(v)
      p = n
      if (is(',')) p++
    }
    return [list, p + 1]
  }
  if (tok.t === 'p' && tok.v === '{') {
    const map = {}
    p++
    while (!is('}')) {
      const [k, n] = parseValue(toks, p)
      p = n + 1 // skip ':'
      const [v, m] = parseValue(toks, p)
      map[k] = v
      p = m
      if (is(',')) p++
    }
    return [map, p + 1]
  }
  if (tok.t === 'id') {
    p++
    if (!is('(')) return [{ ref: tok.v }, p]
    const obj = { __type: tok.v }
    const args = []
    p++
    while (!is(')')) {
      if (toks[p].t === 'id' && toks[p + 1]?.v === ':') {
        const [v, n] = parseValue(toks, p + 2)
        obj[toks[p].v] = v
        p = n
      } else {
        const [v, n] = parseValue(toks, p)
        args.push(v)
        p = n
      }
      if (is(',')) p++
    }
    if (args.length) obj.args = args
    return [obj, p + 1]
  }
  throw new Error(`Unexpected token ${JSON.stringify(tok)} at ${p}`)
}

/** Every top-level `const Type name = value;` in a Dart file, as plain JS values. */
function dartConsts(file) {
  const toks = tokenize(readFileSync(file, 'utf8'))
  const out = {}
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].t === 'p' && toks[i].v === '=' && toks[i - 1]?.t === 'id' && toks[i + 1]) {
      // Only declarations at depth 0: walk back to make sure we're not inside a literal.
      try {
        const [v, n] = parseValue(toks, i + 1)
        if (toks[n]?.v === ';') { out[toks[i - 1].v] = v; i = n }
      } catch { /* not a literal we care about */ }
    }
  }
  return out
}

// ---- Exercises ----

const cat = dartConsts(join(src, 'lib/catalog/exercise_catalog.dart'))
const modes = cat.kExerciseModes ?? {}
const exercises = cat.kExercises.map((e) => {
  const x = {
    id: e.id,
    name: e.name,
    primary: e.primary,
    secondary: (e.secondary ?? []).filter((m) => m !== e.primary),
    equipment: e.equipment,
    level: e.difficulty,
    art: e.art,
    steps: e.steps ?? [],
  }
  const mode = modes[e.id]
  if (mode === 'time' || mode === 'cardio') x.mode = mode
  if (e.kind) x.kind = e.kind
  if (e.aliases?.length) x.aliases = e.aliases
  return x
})

// ---- Body map ----

const male = dartConsts(join(src, 'lib/catalog/body_svg.dart'))
const female = dartConsts(join(src, 'lib/catalog/body_svg_female.dart'))
const body = {
  width: male.bodyViewW,
  height: male.bodyViewH,
  male: { base: male.bodyBaseMain, lite: male.bodyBaseLite, fills: male.muscleFills, hits: male.muscleHits },
  female: {
    base: female.femaleBaseMain,
    lite: female.femaleBaseLite,
    fills: female.femaleFills,
    hits: female.femaleHits,
    head: female.femaleHead ?? [],
    headInner: female.femaleHeadInner ?? [],
  },
}

// ---- Medals ----

const arb = JSON.parse(readFileSync(join(src, 'lib/l10n/app_en.arb'), 'utf8'))
const medalIds = readdirSync(join(src, 'assets/badges'))
  .filter((f) => f.endsWith('.webp') && !f.includes('_off'))
  .map((f) => f.replace('.webp', ''))
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const medals = Object.fromEntries(
  medalIds.map((id) => [id, { name: arb[`award${cap(id)}Name`] ?? id, line: arb[`award${cap(id)}Line`] ?? '' }]),
)

// ---- Write ----

const dataDir = join(root, 'src/data')
mkdirSync(dataDir, { recursive: true })
const source = { repo: 'https://github.com/InlitX/GymMane', commit }
writeFileSync(join(dataDir, 'exercises.json'), JSON.stringify({ source, exercises }))
writeFileSync(join(dataDir, 'body.json'), JSON.stringify({ source, ...body }))
writeFileSync(join(dataDir, 'medals.json'), JSON.stringify({ source, medals }, null, 1))

for (const [from, to] of [['assets/art', 'public/art'], ['assets/badges', 'public/medals'], ['assets/audio/rest_over.wav', 'public/sounds/rest-over.wav']]) {
  rmSync(join(root, to), { recursive: true, force: true })
  cpSync(join(src, from), join(root, to), { recursive: true })
}
const art = readdirSync(join(root, 'public/art')).filter((f) => f.endsWith('.txt')).map((f) => f.slice(0, -4))
writeFileSync(join(dataDir, 'art-index.json'), JSON.stringify(art))

const missing = exercises.filter((e) => e.art && !art.includes(e.art)).map((e) => e.id)
console.log(`GymMane ${commit.slice(0, 7)}: ${exercises.length} exercises, ${art.length} drawings, ${medalIds.length} medals`)
console.log(`modes: ${exercises.filter((e) => e.mode === 'time').length} timed, ${exercises.filter((e) => e.mode === 'cardio').length} cardio`)
if (missing.length) console.warn(`exercises without a drawing: ${missing.join(', ')}`)
