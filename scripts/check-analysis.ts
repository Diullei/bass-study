/**
 * Checks the harmonic analysis (harmony.ts) against the corpus (src/features/fit/compose/corpus).
 * Run it with `npm run check:analysis` (see scripts/check-analysis.mjs, which bundles this file).
 * Flags: --all  --id <id>  --concept <text>  --json  --failing-ids (only the ids of the failing non-future cases, one a line)
 *   --dump  every case: one line a chord `id | index | symbol | numeral | key`, one line a mark `id | kind:first-last | label`,
 *           one a borrowing `id | borrow:index | text` (diff two dumps to see what a change of the analysis did to the corpus)
 */
import { borrowings, keyName, localKeys, modes, relations, romans, unsureChords } from '../src/features/fit/compose/harmony'
import { cleanSong, KEY_NAMES, type Song } from '../src/features/fit/compose/song'
import { parseChord } from '../src/theory/chordParse'
import type { Case } from '../src/features/fit/compose/corpus/types'

const KINDS = ['resolve', 'sub', 'iiV', 'iiSub', 'backdoor', 'deceptive', 'dim', 'plagal', 'cycle', 'pedal', 'cliche', 'thirds', 'vamp', 'modal', 'parallel', 'hybrid', 'bassline', 'approach', 'planing', 'subchain', 'sideslip', 'mediant', 'turnaround', 'cadence']

interface Result {
  id: string
  concept: string
  future: boolean
  ok: boolean
  problems: string[]
  corpusErrors: string[]
}

const flat = (s: string) => s.replace(/b/g, '♭').replace(/#/g, '♯')
const normRoman = (s: string) => {
  const i = s.indexOf(': ')
  return flat((i >= 0 ? s.slice(i + 2) : s).replace(/ ᴹᴵ/g, '')).trim()
}
const normKey = (s: string) => flat(s).trim()
/** Diminished: dim7 = °7 and dim = °. */
const dimNorm = (s: string) => s.replace(/dim/g, '°')
/** The accepted readings of an expected value: "a | b". */
const alts = (s: string) => s.split(' | ').map((x) => x.trim())

/** Problems with the case itself. */
function validate(c: Case): string[] {
  const e: string[] = []
  if (!KEY_NAMES.includes(c.key)) e.push(`key "${c.key}" is not a key name`)
  const n = c.chords.length
  if (n === 0) e.push('no chords')
  c.chords.forEach((s, i) => {
    const r = parseChord(s)
    if (!r.ok) e.push(`chord[${i}] "${s}" cannot be read: ${r.error}`)
  })
  if (c.beats && c.beats.length !== n) e.push(`beats has ${c.beats.length} entries, chords ${n}`)
  if (c.beats && c.beats.some((b) => !(b >= 0))) e.push('beats must be numbers from 0')
  if (c.beats && c.beats.some((b, i) => i > 0 && b <= c.beats![i - 1])) e.push('beats must be strictly increasing')
  if (c.romans && c.romans.length !== n) e.push(`romans has ${c.romans.length} entries, chords ${n}`)
  if (c.modes && c.modes.length !== n) e.push(`modes has ${c.modes.length} entries, chords ${n}`)
  for (const u of c.unsure ?? []) if (!Number.isInteger(u) || u < 0 || u >= n) e.push(`unsure index ${u} out of range`)
  if (c.keys && c.keys.length !== n) e.push(`keys has ${c.keys.length} entries, chords ${n}`)
  for (const m of [...(c.marks ?? []), ...(c.noMarks ?? [])]) {
    if (KINDS.includes(m)) continue
    const p = parseMark(m)
    if (!p) e.push(`mark "${m}" is not "kind" or "kind:first-last"`)
    else {
      if (!KINDS.includes(p.kind)) e.push(`mark "${m}": unknown kind "${p.kind}"`)
      if (p.a < 0 || p.b >= n || p.a > p.b) e.push(`mark "${m}": index out of range (0..${n - 1})`)
    }
  }
  for (const b of [...(c.borrowed ?? []), ...(c.borrowedMaybe ?? [])]) if (!Number.isInteger(b) || b < 0 || b >= n) e.push(`borrowed index ${b} out of range`)
  return e
}

function parseMark(m: string) {
  const x = /^([A-Za-z]+):(\d+)-(\d+)$/.exec(m)
  return x ? { kind: x[1], a: +x[2], b: +x[3] } : null
}

function build(c: Case): { song: Song; ids: number[] } | null {
  const beats = c.beats ?? c.chords.map((_, i) => i * 4)
  const last = Math.max(0, ...beats)
  const bars = Math.max(1, Math.ceil((last + 1) / 4))
  const song = cleanSong({ title: c.id, ts: [4, 4], tempo: 120, bars, key: c.key, notes: [], chords: c.chords.map((sym, i) => ({ id: i + 1, t: beats[i] * 12, sym })) })
  if (song.chords.length !== c.chords.length) return null
  const ids = [...song.chords].sort((a, b) => a.t - b.t).map((x) => x.id)
  return { song, ids }
}

interface Marked {
  kind: string
  a: number
  b: number
}

function marksOf(song: Song, ids: number[]): Marked[] {
  const idx = new Map(ids.map((id, i) => [id, i]))
  return relations(song).map((r) => {
    const first = r.ids?.length ? r.ids[0] : r.from
    const last = r.ids?.length ? r.ids[r.ids.length - 1] : r.to
    return { kind: r.kind, a: idx.get(first) ?? -1, b: idx.get(last) ?? -1 }
  })
}

function check(c: Case): Result {
  const res: Result = { id: c.id, concept: c.concept, future: !!c.future, ok: true, problems: [], corpusErrors: validate(c) }
  if (res.corpusErrors.length) {
    res.ok = false
    return res
  }
  const b = build(c)
  if (!b) {
    res.corpusErrors.push('the song builder dropped some chords (too many bars, over 64?)')
    res.ok = false
    return res
  }
  const { song, ids } = b
  const rm = romans(song)
  const lk = localKeys(song)
  c.romans?.forEach((want, i) => {
    if (want == null) return
    const got = rm.get(ids[i])
    if (got == null || !alts(want).some((w) => dimNorm(normRoman(w)) === dimNorm(normRoman(got)))) res.problems.push(`roman[${i}] ${c.chords[i]}: expected ${want}, got ${got == null ? '(none)' : normRoman(got)}`)
  })
  c.keys?.forEach((want, i) => {
    if (want == null) return
    const k = lk.get(ids[i])
    const got = k ? keyName(k) : '(none)'
    if (!alts(want).some((w) => normKey(w) === normKey(got))) res.problems.push(`key[${i}] ${c.chords[i]}: expected ${normKey(want)}, got ${normKey(got)}`)
  })
  const md = modes(song)
  c.modes?.forEach((want, i) => {
    if (want == null) return
    const got = md.get(ids[i]) ?? '(none)'
    if (!alts(want).some((w) => normKey(w) === normKey(got))) res.problems.push(`mode[${i}] ${c.chords[i]}: expected ${normKey(want)}, got ${normKey(got)}`)
  })
  if (c.unsure) {
    const un = unsureChords(song)
    const got = ids.map((id, i) => (un.has(id) ? i : -1)).filter((i) => i >= 0)
    const want = [...new Set(c.unsure)].sort((x, y) => x - y)
    if (got.join() !== want.join()) res.problems.push(`unsure: expected [${want.join(',')}], got [${got.join(',')}]`)
  }
  const marks = marksOf(song, ids)
  const has = (m: string) => {
    if (KINDS.includes(m)) return marks.some((x) => x.kind === m)
    const p = parseMark(m)!
    return marks.some((x) => x.kind === p.kind && x.a === p.a && x.b === p.b)
  }
  for (const m of c.marks ?? []) if (!has(m)) res.problems.push(`mark missing: ${m}`)
  for (const m of c.noMarks ?? []) if (has(m)) res.problems.push(`mark not wanted: ${m}`)
  if (c.borrowed) {
    const bor = borrowings(song)
    const maybe = new Set(c.borrowedMaybe ?? [])
    const got = ids.map((id, i) => (bor.has(id) ? i : -1)).filter((i) => i >= 0 && !maybe.has(i))
    const want = [...new Set(c.borrowed)].filter((i) => !maybe.has(i)).sort((x, y) => x - y)
    if (got.join() !== want.join()) res.problems.push(`borrowed: expected [${want.join(',')}], got [${got.join(',')}]`)
  }
  res.ok = res.problems.length === 0
  return res
}

/** The whole analysis of a case as stable one-line records, for diffing. */
function dumpLines(c: Case): string[] {
  const b = build(c)
  if (!b) return [`${c.id} | could not build`]
  const { song, ids } = b
  const rm = romans(song)
  const lk = localKeys(song)
  const bor = borrowings(song)
  const L: string[] = []
  ids.forEach((id, i) => {
    const k = lk.get(id)
    L.push(`${c.id} | ${i} | ${c.chords[i]} | ${rm.get(id) ?? '-'} | ${k ? keyName(k) : '-'}`)
  })
  const marks = marksOf(song, ids)
  relations(song).forEach((r, j) => L.push(`${c.id} | ${r.kind}:${marks[j].a}-${marks[j].b} | ${r.label ?? ''}`))
  ids.forEach((id, i) => bor.has(id) && L.push(`${c.id} | borrow:${i} | ${bor.get(id)}`))
  const md = modes(song)
  ids.forEach((id, i) => md.has(id) && L.push(`${c.id} | mode:${i} | ${md.get(id)}`))
  const un = unsureChords(song)
  ids.forEach((id, i) => un.has(id) && L.push(`${c.id} | unsure:${i} | ${c.chords[i]}`))
  return L
}

function dump(c: Case): string {
  const b = build(c)
  if (!b) return 'could not build the song'
  const { song, ids } = b
  const rm = romans(song)
  const lk = localKeys(song)
  const bor = borrowings(song)
  const L: string[] = [`${c.id} (${c.concept}) in ${c.key}${c.future ? '  [future]' : ''}`, 'chords:']
  ids.forEach((id, i) => {
    const k = lk.get(id)
    L.push(`  [${i}] ${c.chords[i].padEnd(10)} beat ${String((c.beats ?? [])[i] ?? i * 4).padEnd(4)} ${(rm.get(id) ?? '-').padEnd(18)} ${k ? keyName(k) : '-'}`)
  })
  L.push('marks:')
  const marks = marksOf(song, ids)
  if (!marks.length) L.push('  (none)')
  relations(song).forEach((r, j) => L.push(`  ${r.kind}:${marks[j].a}-${marks[j].b}${r.label ? '  ' + r.label : ''}${r.say ? '  ' + r.say : ''}`))
  const md0 = modes(song)
  if (md0.size) L.splice(2, 0, `modes: ${ids.map((id) => md0.get(id) ?? '-').join(' | ')}`)
  const un0 = unsureChords(song)
  if (un0.size) L.splice(2, 0, `unsure: ${ids.map((id, i) => (un0.has(id) ? c.chords[i] : '')).filter(Boolean).join(' ')}`)
  L.push('borrowings:')
  if (!bor.size) L.push('  (none)')
  ids.forEach((id, i) => bor.has(id) && L.push(`  [${i}] ${c.chords[i]}: ${bor.get(id)}`))
  return L.join('\n')
}

export function main(groups: { name: string; cases: Case[] }[], argv: string[]): number {
  const corpus = groups.flatMap((g) => g.cases)
  const flag = (f: string) => argv.includes(f)
  const arg = (f: string) => {
    const i = argv.indexOf(f)
    return i >= 0 ? argv[i + 1] : undefined
  }
  if (flag('--dump')) {
    for (const c of corpus) for (const l of dumpLines(c)) console.log(l)
    return 0
  }
  const id = arg('--id')
  const concept = arg('--concept')?.toLowerCase()
  let cases = corpus
  if (id) cases = cases.filter((c) => c.id === id)
  if (concept) cases = cases.filter((c) => c.concept.toLowerCase().includes(concept))

  const seen = new Set<string>()
  const global: string[] = []
  for (const c of corpus) {
    if (seen.has(c.id)) global.push(`duplicate id: ${c.id}`)
    seen.add(c.id)
  }
  if (id && !cases.length) {
    console.log(`no case with id ${id}`)
    return 1
  }

  const results = cases.map(check)
  const corpusErrs = results.flatMap((r) => r.corpusErrors.map((e) => `${r.id}: ${e}`)).concat(global)
  const real = results.filter((r) => !r.future)
  const fut = results.filter((r) => r.future)
  const failed = real.filter((r) => !r.ok)
  const summary = {
    cases: results.length,
    passed: real.filter((r) => r.ok).length,
    failed: failed.length,
    futurePassing: fut.filter((r) => r.ok).length,
    futureFailing: fut.filter((r) => !r.ok).length,
    corpusErrors: corpusErrs.length,
  }
  const byConcept = new Map<string, { failed: number; total: number }>()
  for (const r of real) {
    const e = byConcept.get(r.concept) ?? { failed: 0, total: 0 }
    e.total++
    if (!r.ok) e.failed++
    byConcept.set(r.concept, e)
  }
  const table = [...byConcept].filter(([, v]) => v.failed).sort((a, b) => b[1].failed - a[1].failed || b[1].failed / b[1].total - a[1].failed / a[1].total)
  const code = failed.length || corpusErrs.length ? 1 : 0

  if (flag('--failing-ids')) {
    for (const r of failed) console.log(r.id)
    return code
  }
  if (flag('--json')) {
    console.log(JSON.stringify({ results: results.map((r) => ({ id: r.id, concept: r.concept, future: r.future, ok: r.ok, problems: [...r.corpusErrors.map((e) => 'corpus: ' + e), ...r.problems] })), corpusErrors: corpusErrs, byConcept: table.map(([concept, v]) => ({ concept, ...v })), summary }, null, 2))
    return code
  }
  if (id) {
    console.log(dump(cases[0]))
    console.log('')
  }
  for (const r of results) {
    if (r.ok && !flag('--all') && !id) continue
    console.log(`${r.ok ? '✓' : '✗'} ${r.id} (${r.concept})${r.future ? ' [future]' : ''}`)
    for (const e of r.corpusErrors) console.log(`  corpus error: ${e}`)
    for (const p of r.problems) console.log(`  ${p}`)
  }
  if (global.length) for (const g of global) console.log(`corpus error: ${g}`)
  console.log('')
  if (groups.length > 1 && !id && !concept) {
    const byId = new Map(results.map((r) => [r.id, r]))
    for (const g of groups) {
      const rs = g.cases.map((c) => byId.get(c.id)).filter((r): r is Result => !!r)
      const real = rs.filter((r) => !r.future)
      console.log(`${g.name.padEnd(14)} cases: ${rs.length}  passed: ${real.filter((r) => r.ok).length}  failed: ${real.filter((r) => !r.ok).length}  future passing: ${rs.filter((r) => r.future && r.ok).length}  future failing: ${rs.filter((r) => r.future && !r.ok).length}`)
    }
    console.log('total'.padEnd(14) + ' ' + `cases: ${summary.cases}  passed: ${summary.passed}  failed: ${summary.failed}  future passing: ${summary.futurePassing}  future failing: ${summary.futureFailing}  corpus errors: ${summary.corpusErrors}`)
  } else console.log(`cases: ${summary.cases}  passed: ${summary.passed}  failed: ${summary.failed}  future passing: ${summary.futurePassing}  future failing: ${summary.futureFailing}  corpus errors: ${summary.corpusErrors}`)
  if (table.length) {
    console.log('\nfailures by concept (failed/total):')
    const w = Math.max(...table.map(([c]) => c.length))
    for (const [c, v] of table) console.log(`  ${c.padEnd(w)}  ${v.failed}/${v.total}`)
  }
  return code
}
