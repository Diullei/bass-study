/**
 * Checks the chord-naming engine (src/theory/chordName.ts) against the table of cases (src/theory/chordNameCases.ts).
 * Run it with `npm run check:naming` (scripts/check-naming.mjs bundles this file). Exit code 1 when a case fails.
 * Flags:
 *   --all                 list every case, not only the failing ones
 *   --id <id>             only this case
 *   --save <file>         write the ids of the passing cases (to compare a later run with)
 *   --compare <file>      list the cases that passed in <file> and fail now (exit 1), and the ones fixed since
 *   --dump "G2 D3 A3 C4"  the ranked names of some notes (low to high); with --ctx '{"key":"G","expect":"Am11"}'
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { nameChord } from '../src/theory/chordName'
import { CASES, type NameCase } from '../src/theory/chordNameCases'
import { parseNote } from '../src/theory/notes'

/** One plain form for comparing names: ♭ ♯ as b #, no brackets, commas or spaces. */
const norm = (s: string) => s.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/°/g, 'dim').replace(/[(),\s]/g, '')
const list = (x: string | string[] | undefined) => (x == null ? [] : Array.isArray(x) ? x : [x])
const midisOf = (notes: string[]) => notes.map((n) => parseNote(n).m)

function run(c: NameCase, limit = 8) {
  return nameChord(midisOf(c.notes), limit, c.ctx)
}

function check(c: NameCase): string[] {
  const names = run(c)
  const syms = names.map((n) => norm(n.symbol))
  const typed = names.map((n) => norm(n.typed))
  const has = (want: string, upto: number) => {
    const w = norm(want)
    return syms.slice(0, upto).includes(w) || typed.slice(0, upto).includes(w)
  }
  const p: string[] = []
  const shown = names.slice(0, 4).map((n) => n.symbol).join(' | ') || '(none)'
  if (c.first) {
    const ok = list(c.first).some((w) => has(w, 1))
    if (!ok) p.push(`first: wanted ${list(c.first).join(' or ')}, got ${shown}`)
  }
  if (c.within) {
    const miss = c.within.names.filter((w) => !has(w, c.within!.top))
    if (miss.length) p.push(`within ${c.within.top}: missing ${miss.join(', ')}; got ${names.slice(0, c.within.top).map((n) => n.symbol).join(' | ')}`)
  }
  for (const w of c.never ?? []) if (has(w, 3)) p.push(`never in the top 3: ${w}; got ${shown}`)
  return p
}

export function main(argv: string[], cacheDir: string): number {
  const arg = (f: string) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : undefined)
  const dump = arg('--dump')
  if (dump) {
    const ctx = arg('--ctx') ? JSON.parse(arg('--ctx')!) : undefined
    const names = nameChord(midisOf(dump.split(/\s+/)), 8, ctx)
    for (const n of names) console.log(`${n.cost.toFixed(2).padStart(6)}  ${n.symbol.padEnd(18)} ${n.degrees.join(' ').padEnd(16)} ${n.tags.join('; ')}${(n as { why?: string }).why ? '  [' + (n as { why?: string }).why + ']' : ''}`)
    return 0
  }
  const only = arg('--id')
  const cases = CASES.filter((c) => !only || c.id === only)
  const ids = new Set<string>()
  const dup = CASES.map((c) => c.id).filter((id, i, a) => a.indexOf(id) !== i)
  if (dup.length) console.log(`duplicate ids: ${dup.join(', ')}`)
  const passed: string[] = []
  let failed = 0
  const t0 = performance.now()
  for (const c of cases) {
    if (ids.has(c.id)) continue
    ids.add(c.id)
    let p: string[]
    try {
      p = check(c)
    } catch (e) {
      p = [`error: ${(e as Error).message}`]
    }
    if (p.length === 0) passed.push(c.id)
    else failed++
    if (p.length || argv.includes('--all')) console.log(`${p.length ? 'FAIL' : 'ok  '} ${c.id}  [${c.notes.join(' ')}]${c.ctx ? ' ctx=' + JSON.stringify(c.ctx) : ''}  (${c.note})${p.map((x) => '\n       ' + x).join('')}`)
  }
  const ms = performance.now() - t0
  console.log(`\n${passed.length}/${cases.length} cases pass, ${failed} fail  (${ms.toFixed(0)} ms for the whole table)`)
  const save = arg('--save')
  if (save) writeFileSync(save, JSON.stringify(passed))
  const cmp = arg('--compare')
  let code = failed ? 1 : 0
  if (cmp) {
    const before: string[] = JSON.parse(readFileSync(cmp, 'utf8'))
    const regress = before.filter((id) => !passed.includes(id))
    const fixed = passed.filter((id) => !before.includes(id))
    console.log(`compared with ${cmp}: ${before.length} passed before, ${fixed.length} fixed, ${regress.length} regressed${regress.length ? ': ' + regress.join(', ') : ''}`)
    if (regress.length) code = 1
  }
  void cacheDir
  return code
}
