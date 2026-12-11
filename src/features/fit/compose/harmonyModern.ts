/**
 * Modern harmony for the analysis of harmony.ts: what is not a progression of functions. Pure functions over the chords
 * (root, kind, bass, start and length in beats); nothing here reads the key area, so harmony.ts can call it from inside
 * `analysed` and let the result override the key of the chords it explains.
 *
 *   hybrid     a triad or seventh chord over a bass that is not one of its tones (B♭/C) is one chord of the bass (C9sus4);
 *   vamp       1–4 chords repeated at least twice in a row, with no dominant that resolves out of the loop: a loop to
 *              practise as one pattern. (A chord held 8 beats or more is a vamp too, but only as a guard for the modal
 *              rules: it gets no mark of its own, the `modal` mark says what it is.)
 *   modal      a vamp read as a mode: the tonic is the chord held longest (the first, on a tie); Dorian, Phrygian, Aeolian
 *              on a minor chord, Mixolydian, Lydian on a major or dominant one; the numerals inside are degrees of the mode;
 *   shift      one chord held 8 beats or more and the same kind a half step above or below it (the "So What" shape): two modal areas;
 *   sus        a dominant sus chord that nothing resolves (no plain dominant of its root after it on the same bass, nothing a
 *              fifth below it) is a tonic colour (Mixolydian), not a dominant waiting;
 *   parallel   three dominants or more moving by a constant step that is no resolution (G7 F7 E♭7 D♭7).
 */
import { parseChord, type ParsedChord } from '../../../theory/chordParse'
import { mod } from '../../../theory/notes'
import { ctxOf, type Ctx } from './suggest'
import { TPQ, type SChord } from './song'

type Kind = Ctx['kind']

const NOTE = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
const NOTE_MIN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']

// ───────────── the chords ─────────────

/** A triad or seventh chord over a bass that is not one of its tones, read as one chord of the bass. */
export interface Hybrid {
  /** The pitch class of the bass: the root of the chord it is read as. */
  bass: number
  kind: Kind
  /** The quality of the chord it is read as, as a numeral writes it: "9sus4" (V9sus4), "7sus♭9", "13♯11", "m7", "m7♭5". */
  q: string
  /** The chord it is read as: "C9sus4". */
  name: string
  /** A sus dominant (the 4th instead of the 3rd). */
  sus: boolean
  say: string
}

interface HybridRow {
  shape: string
  n: number
  kind: Kind | 'lyd'
  q: string
  sus: boolean
  why: string
}

/**
 * The commonest rows of the table of hybrid chords. `shape` is the chord over the bass (its semitones from its own root),
 * `n` the distance from the bass up to the root of that chord.
 */
const HYBRIDS: HybridRow[] = [
  { shape: '0,4,7', n: 10, kind: 'dom', q: '9sus4', sus: true, why: 'a major triad a whole step under the bass is the 7th, 9th and 11th of a dominant: the sus dominant' },
  { shape: '0,4,7', n: 2, kind: 'lyd', q: '13♯11', sus: false, why: 'a major triad a whole step over the bass is its 9th, ♯11 and 13th: the Lydian colour' },
  { shape: '0,4,7', n: 1, kind: 'dom', q: '7sus♭9', sus: true, why: 'a major triad a half step over the bass is its ♭9, 4th and ♭13th: the altered dominant with no 3rd and no 7th' },
  { shape: '0,4,7', n: 3, kind: 'min', q: 'm7', sus: false, why: 'a major triad a minor third over the bass is its ♭3, 5th and ♭7th' },
  { shape: '0,3,7', n: 3, kind: 'hdim', q: 'm7♭5', sus: false, why: 'a minor triad a minor third over the bass is its ♭3, ♭5 and ♭7th' },
  { shape: '0,4,7,11', n: 10, kind: 'dom', q: '13sus4', sus: true, why: 'a major seventh chord a whole step under the bass is the 7th, 9th, 11th and 13th of a dominant: the sus dominant with its 13th' },
]

/** One chord of the piece with what the modern rules need of it. `root` and `kind` are the bass chord's when it is a hybrid. */
export interface MC {
  id: number
  sym: string
  root: number
  kind: Kind
  /** The lowest note: the bass of a slash chord, else the root. */
  bass: number
  /** Start and length, in beats (quarter notes). */
  t: number
  d: number
  /** A sus chord (also a hybrid that reads as one). */
  sus: boolean
  /** A major chord with a ♯11 (Cmaj7♯11, or a hybrid read as one). */
  lyd: boolean
  /** The chord has a 7th. */
  seventh: boolean
  hyb: Hybrid | null
}

/**
 * The chords of the piece as the analysis reads them: `X` is what harmony.ts works with (a hybrid chord is the chord of its bass),
 * `M` what the modern rules read. Both are null for a symbol that cannot be read.
 */
export function readChords(cs: SChord[], endTicks: number): { X: (Ctx | null)[]; M: (MC | null)[] } {
  const base = cs.map((c) => ctxOf(c.sym))
  const parsed = cs.map((c) => {
    const r = parseChord(c.sym)
    return r.ok ? r.chord : null
  })
  const rowOf = (i: number): { row: HybridRow; bass: number } | null => {
    const p = parsed[i]
    if (!p || !p.bass || p.inversion != null || p.tones.some((t) => t.pc === p.bass!.pc)) return null
    const shape = p.tones
      .map((t) => t.semi)
      .sort((a, b) => a - b)
      .join(',')
    const n = mod(p.rootPc - p.bass.pc, 12)
    const row = HYBRIDS.find((r) => r.shape === shape && r.n === n)
    return row ? { row, bass: p.bass.pc } : null
  }
  const rows = cs.map((_, i) => rowOf(i))
  // A MOVING BASS UNDER ONE CHORD. Two chords or more in a row with the SAME root and the same quality (base kind, sus) whose slash
  // bass changes (C C/B C/B♭ C/A) are one chord over a moving bass, not a chord and then hybrids of the bass notes: no chord of
  // the run is read as a hybrid (B7sus♭9, B♭13♯11, Am7), each stays the chord it is written as (so its numeral is the shared
  // chord's, nothing resolves inside the run), and the bass line (bass cliché, bassline: analysePatterns) is what is marked.
  // This must be decided before the hybrids are read, or the rewritten kinds hide the run from every rule that follows.
  const bassPc = (i: number) => (parsed[i] ? (parsed[i]!.bass ? parsed[i]!.bass!.pc : parsed[i]!.rootPc) : -1)
  const sameChord = (a: number, b: number) =>
    !!parsed[a] && !!parsed[b] && !!base[a] && !!base[b] && parsed[a]!.rootPc === parsed[b]!.rootPc && base[a]!.kind === base[b]!.kind && /sus/i.test(cs[a].sym) === /sus/i.test(cs[b].sym)
  for (let i = 0; i < cs.length; ) {
    let j = i
    while (j + 1 < cs.length && sameChord(j + 1, i)) j++
    if (j > i) {
      let moves = false
      for (let k = i + 1; k <= j; k++) moves = moves || bassPc(k) !== bassPc(i)
      if (moves) for (let k = i; k <= j; k++) rows[k] = null
    }
    i = j + 1
  }
  const X: (Ctx | null)[] = []
  const M: (MC | null)[] = []
  cs.forEach((c, i) => {
    const b = base[i]
    const p = parsed[i]
    if (!b || !p) {
      X.push(null)
      M.push(null)
      return
    }
    let hyb: Hybrid | null = null
    const hr = rows[i]
    if (hr) {
      // the Lydian triad is a dominant when the chord goes on a fifth (or a half step) down from the bass, else a major chord
      const nx = rows[i + 1] ? rows[i + 1]!.bass : (base[i + 1]?.root ?? -1)
      const goes = nx >= 0 && [7, 1].includes(mod(hr.bass - nx, 12)) && !(base[i + 1] && rows[i + 1] && nx === hr.bass)
      const kind: Kind = hr.row.kind === 'lyd' ? (goes ? 'dom' : 'maj') : hr.row.kind
      const q = hr.row.kind === 'lyd' && kind === 'maj' ? 'maj13♯11' : hr.row.q
      const name = NOTE[hr.bass] + q
      hyb = { bass: hr.bass, kind, q, name, sus: hr.row.sus, say: `${p.symbol} is one sound: ${hr.row.why}. Read it as ${name} for the analysis.` }
    }
    const next = cs[i + 1]
    const d = ((next ? next.t : endTicks) - c.t) / TPQ
    X.push(hyb ? { root: hyb.bass, kind: hyb.kind } : b)
    M.push({
      id: c.id,
      sym: c.sym,
      root: hyb ? hyb.bass : b.root,
      kind: hyb ? hyb.kind : b.kind,
      bass: p.bass ? p.bass.pc : p.rootPc,
      t: c.t / TPQ,
      d,
      sus: hyb ? hyb.sus : /sus/i.test(c.sym),
      lyd: (hyb ? hyb.q === 'maj13♯11' : b.kind === 'maj' && /[#♯]11/.test(c.sym)) || false,
      seventh: p.tones.some((t) => t.role === 'seventh'),
      hyb,
    })
  })
  return { X, M }
}

// ───────────── blocks, loops, modes ─────────────

/** Consecutive chords that are the same chord (root, kind, sus): one block, with its total length. */
interface Block {
  /** First and last chord (index in the piece). */
  s: number
  e: number
  root: number
  kind: Kind
  sus: boolean
  lyd: boolean
  seventh: boolean
  /** Total length in beats. */
  d: number
  key: string
}

function blocksOf(M: (MC | null)[]): Block[] {
  const out: Block[] = []
  M.forEach((m, i) => {
    if (!m) return
    const key = `${m.root}|${m.kind}|${m.sus ? 1 : 0}`
    const last = out[out.length - 1]
    if (last && last.e === i - 1 && last.key === key) {
      last.e = i
      last.d += m.d
      last.lyd = last.lyd || m.lyd
      last.seventh = last.seventh || m.seventh
    } else out.push({ s: i, e: i, root: m.root, kind: m.kind, sus: m.sus, lyd: m.lyd, seventh: m.seventh, d: m.d, key })
  })
  return out
}

/** A dominant resolves into the next chord when that is a fifth below it, a half step below it (the tritone substitute) or a whole step above it (the backdoor). */
const resolvesInto = (a: { kind: Kind; root: number }, b: { root: number; kind: Kind }) => {
  const up = mod(b.root - a.root, 12)
  return a.kind === 'dom' && (up === 5 || up === 11 || (up === 2 && b.kind === 'maj'))
}

export interface ModalArea {
  /** First and last chord of the area (indexes in the piece). */
  s: number
  e: number
  tonic: number
  /** The key the area is heard in: a minor mode is "its minor key", a major mode "its major key". */
  minor: boolean
  mode: 'Dorian' | 'Phrygian' | 'Aeolian' | 'Mixolydian' | 'Lydian'
  /** "D Dorian", "G Mixolydian". */
  name: string
  /** At most 12 letters: "D Dorian", "G Mixolyd.". */
  label: string
  via: 'loop' | 'held' | 'shift' | 'closed' | 'sus'
}

export interface Vamp {
  s: number
  e: number
  /** How many times the pattern is played. */
  reps: number
}

export interface Parallel {
  s: number
  e: number
  step: number
}

export interface Modern {
  areas: ModalArea[]
  vamps: Vamp[]
  parallel: Parallel[]
  /** The modal area each chord is in, or null. */
  areaOf: (ModalArea | null)[]
}

type Row = Partial<Record<number, Kind[]>>
const MINOR_MODES: { mode: 'Dorian' | 'Phrygian' | 'Aeolian'; rows: Row; chars: [number, Kind[]][] }[] = [
  {
    mode: 'Phrygian',
    rows: { 0: ['min'], 1: ['maj'], 3: ['maj'], 5: ['min'], 7: ['hdim'], 8: ['maj'], 10: ['min'] },
    chars: [[1, ['maj']]],
  },
  {
    // the natural 6th: the chord of the IV (major or 7), the minor ii, the ø of the VI
    mode: 'Dorian',
    rows: { 0: ['min'], 2: ['min'], 3: ['maj'], 5: ['maj', 'dom'], 7: ['min'], 9: ['hdim', 'min'], 10: ['maj'] },
    chars: [
      [5, ['maj', 'dom']],
      [2, ['min']],
      [9, ['hdim', 'min']],
    ],
  },
  {
    // the ♭6 and ♭7 as major chords, or the minor iv and v
    mode: 'Aeolian',
    rows: { 0: ['min'], 2: ['hdim'], 3: ['maj'], 5: ['min'], 7: ['min'], 8: ['maj', 'dom'], 10: ['maj', 'dom'] },
    chars: [
      [8, ['maj', 'dom']],
      [10, ['maj', 'dom']],
      [5, ['min']],
      [7, ['min']],
    ],
  },
]
const MAJOR_MODES: { mode: 'Mixolydian' | 'Lydian'; rows: Row; chars: [number, Kind[]][] }[] = [
  {
    mode: 'Mixolydian',
    rows: { 0: ['maj', 'dom'], 2: ['min'], 4: ['min'], 5: ['maj'], 7: ['min'], 9: ['min'], 10: ['maj', 'dom'] },
    chars: [[10, ['maj', 'dom']]],
  },
  {
    mode: 'Lydian',
    rows: { 0: ['maj'], 2: ['maj', 'dom'], 4: ['min'], 6: ['hdim', 'min'], 7: ['maj'], 9: ['min'], 11: ['min'] },
    chars: [[2, ['maj', 'dom']]],
  },
]

/** The mode of a set of blocks around a tonic block, or null (no mode fits, or two do). */
function modeOf(tonic: Block, bs: Block[]): ModalArea['mode'] | null {
  const rels = bs.map((b) => ({ rel: mod(b.root - tonic.root, 12), kind: b.kind, sus: b.sus }))
  const fits = (rows: Row) => rels.every((r) => !r.sus && !!rows[r.rel]?.includes(r.kind))
  const found: ModalArea['mode'][] = []
  if (tonic.sus) return null
  if (tonic.kind === 'min') {
    for (const m of MINOR_MODES) if (fits(m.rows) && rels.some((r) => m.chars.some(([rel, ks]) => r.rel === rel && ks.includes(r.kind)))) found.push(m.mode)
  } else if (tonic.kind === 'maj' || tonic.kind === 'dom') {
    for (const m of MAJOR_MODES) {
      const has = rels.some((r) => m.chars.some(([rel, ks]) => r.rel === rel && ks.includes(r.kind)))
      if (fits(m.rows) && (has || (m.mode === 'Lydian' && tonic.lyd))) found.push(m.mode)
    }
  }
  return found.length === 1 ? found[0] : null
}

const areaName = (tonic: number, mode: ModalArea['mode']) => `${(mode === 'Mixolydian' || mode === 'Lydian' ? NOTE : NOTE_MIN)[tonic]} ${mode}`
const areaLabel = (tonic: number, mode: ModalArea['mode']) => `${(mode === 'Mixolydian' || mode === 'Lydian' ? NOTE : NOTE_MIN)[tonic]} ${mode === 'Mixolydian' ? 'Mixolyd.' : mode}`

/**
 * Everything modern in one pass over the chords: the vamps, the modal areas, the parallel dominants.
 * The rules claim chords in this order, each chord at most once: the half-step shift, the loops, the held chords, the
 * whole piece that returns to its first chord, the sus tonics.
 */
export function analyseModern(M: (MC | null)[]): Modern {
  const B = blocksOf(M)
  const areas: ModalArea[] = []
  const vamps: Vamp[] = []
  const taken = new Set<number>() // block indexes
  const free = (a: number, b: number) => {
    for (let j = a; j <= b; j++) if (taken.has(j)) return false
    return true
  }
  const claim = (a: number, b: number, tonic: Block, mode: ModalArea['mode'], via: ModalArea['via']) => {
    for (let j = a; j <= b; j++) taken.add(j)
    const t = tonic.root
    areas.push({ s: B[a].s, e: B[b].e, tonic: t, minor: mode === 'Dorian' || mode === 'Phrygian' || mode === 'Aeolian', mode, name: areaName(t, mode), label: areaLabel(t, mode), via })
  }
  /** No dominant of blocks a..b resolves into the next block (the one after b, or, for a loop, the first), and none comes in from before. */
  const quiet = (a: number, b: number, cyclic: boolean, tonic: Block) => {
    for (let j = a; j <= b; j++) {
      const nxt = j < b ? B[j + 1] : (B[j + 1] ?? (cyclic ? B[a] : undefined))
      if (nxt && resolvesInto(B[j], nxt)) return false
    }
    const prev = B[a - 1]
    if (prev && prev.e === B[a].s - 1 && B[a].root === tonic.root && resolvesInto(prev, B[a])) return false
    return true
  }
  /** The block that is held longest, the first on a tie. */
  const longest = (a: number, b: number) => {
    let best = a
    for (let j = a + 1; j <= b; j++) if (B[j].d > B[best].d) best = j
    return B[best]
  }

  // 1. the half-step shift: one chord held 8 beats or more, the same kind a half step above or below it
  const family = (b: Block) => (b.sus && b.kind === 'dom' ? 'sus' : b.kind === 'min' ? 'min' : b.kind === 'maj' && b.seventh ? 'maj7' : '')
  for (let j = 0; j + 1 < B.length; j++) {
    const a = B[j]
    const b = B[j + 1]
    const f = family(a)
    if (!f || f !== family(b) || a.e + 1 !== b.s) continue
    if (![1, 11].includes(mod(b.root - a.root, 12)) || Math.max(a.d, b.d) < 8 || Math.min(a.d, b.d) < 2) continue
    const mode = f === 'min' ? 'Dorian' : f === 'maj7' ? 'Lydian' : 'Mixolydian'
    for (const k of [j, j + 1]) if (!taken.has(k)) claim(k, k, B[k], mode, 'shift')
    // and the first chord again after it: the way back
    const z = B[j + 2]
    if (z && z.key === a.key && !taken.has(j + 2)) claim(j + 2, j + 2, z, mode, 'shift')
  }

  // 2. loops: 2 to 4 chords, played at least twice in a row (and the start of one more time)
  for (let i = 0; i < B.length; ) {
    let best: { n: number; end: number; reps: number } | null = null
    for (let n = 2; n <= 4 && i + 2 * n <= B.length; n++) {
      let reps = 1
      let k = i + n
      // the same chords, in the same order, each as long as before
      const again = (x: number, y: number) => B[x].key === B[y].key && B[x].d === B[y].d && B[x].s === B[x - 1].e + 1
      while (k + n <= B.length && B.slice(k, k + n).every((_, x) => again(k + x, i + x))) (reps++, (k += n))
      if (reps < 2) continue
      let extra = 0
      while (k + extra < B.length && extra < n && again(k + extra, i + extra)) extra++
      const end = k + extra - 1
      if (!best || end - i > best.end - i) best = { n, end, reps }
    }
    if (!best || !free(i, best.end)) {
      i++
      continue
    }
    const tonic = longest(i, i + best.n - 1)
    if (quiet(i, best.end, true, tonic)) {
      const win = B.slice(i, best.end + 1)
      let mode = modeOf(tonic, win)
      const whole = i === 0 && best.end === B.length - 1
      // Im7 – IV7 looped is also a ii–V looped (Dm7 G7 Dm7 G7: D Dorian, or a ii–V of C that has not arrived): in the middle
      // of a piece it is the ii–V, and the key is read from what follows. Only a loop that is the whole piece is Dorian.
      if (mode === 'Dorian' && !whole && win.some((b) => b.kind === 'dom' && mod(b.root - tonic.root, 12) === 5)) mode = null
      // a loop is shown as a vamp when it is a mode, or when it is all there is
      if (mode || whole) vamps.push({ s: B[i].s, e: B[best.end].e, reps: best.reps })
      if (mode) claim(i, best.end, tonic, mode, 'loop')
    }
    i = best.end + 1
  }

  // 3. held chords: the piece is 2 to 4 chords and one of them is held 8 beats or more (Footprints: Cm7 Fm7 Cm7); a piece with
  // more to it is a progression, and a held chord in it is not read as a mode
  if (B.length >= 2 && B.length <= 4 && B.every((_, k) => !taken.has(k) && (k === 0 || B[k].s === B[k - 1].e + 1)) && B.some((b) => b.d >= 8) && B.every((b) => !b.sus && ['min', 'maj', 'dom', 'hdim'].includes(b.kind))) {
    const tonic = longest(0, B.length - 1)
    const mode = modeOf(tonic, B)
    // The held chord is the tonic only when the piece is built on it: it opens or closes the piece (Cm7 Fm7 Cm7). A chord held in
    // the middle of a progression (C G/B Am Am/G F: the Am is two bars only because of its inversion) is a step of it, not a home,
    // and a diatonic progression that happens to fit a mode (A Aeolian = C major) is read in its major key.
    if (mode && (tonic === B[0] || tonic === B[B.length - 1]) && quiet(0, B.length - 1, false, tonic)) claim(0, B.length - 1, tonic, mode, 'held')
  }

  // 4. the whole piece that comes back to its first chord (3 to 5 chords, no dominant resolving, a major mode): a loop played once
  if (B.length >= 3 && B.length <= 5 && B.every((_, k) => !taken.has(k)) && B.every((b, k) => k === 0 || b.s === B[k - 1].e + 1) && B[0].key === B[B.length - 1].key) {
    const tonic = B[0]
    const mode = modeOf(tonic, B)
    // (a minor mode is not claimed here: Am7 Bm7 Cmaj7 Bm7 Am7 is A minor with a borrowed ii, and a ii–V–i comes back to its i too)
    if ((mode === 'Mixolydian' || mode === 'Lydian') && quiet(0, B.length - 1, true, tonic)) {
      vamps.push({ s: B[0].s, e: B[B.length - 1].e, reps: 1 })
      claim(0, B.length - 1, tonic, mode, 'closed')
    }
  }

  // 5. sus chords nothing resolves: a tonic colour
  B.forEach((b, j) => {
    if (taken.has(j) || !b.sus || b.kind !== 'dom') return
    const nxt = B[j + 1]
    if (nxt && b.e + 1 === nxt.s && ((!nxt.sus && nxt.kind === 'dom' && nxt.root === b.root) || [5, 11].includes(mod(nxt.root - b.root, 12)))) return
    // the dominant may come later over the same bass note (a dominant pedal: G7sus4 F/G Em7/G G7)
    for (let k = b.e + 1; k < M.length && M[k] && M[k]!.bass === b.root; k++) if (M[k]!.kind === 'dom' && !M[k]!.sus && M[k]!.root === b.root) return
    claim(j, j, b, 'Mixolydian', 'sus')
  })

  // parallel dominants: three or more, each the same step from the one before, a step that resolves nothing
  const parallel: Parallel[] = []
  const D = (i: number) => (M[i]?.kind === 'dom' ? M[i]!.root : -1)
  for (let i = 0; i + 2 < M.length; ) {
    let j = i
    const step = D(i) >= 0 && D(i + 1) >= 0 ? mod(D(i + 1) - D(i), 12) : -1
    if ([1, 2, 3, 4, 8, 9, 10].includes(step)) while (j + 1 < M.length && D(j + 1) >= 0 && D(j) >= 0 && mod(D(j + 1) - D(j), 12) === step) j++
    if (j - i >= 2) parallel.push({ s: i, e: j, step })
    i = Math.max(j, i + 1)
  }

  const areaOf: (ModalArea | null)[] = M.map(() => null)
  for (const a of areas) for (let i = a.s; i <= a.e; i++) areaOf[i] = a
  areas.sort((x, y) => x.s - y.s)
  vamps.sort((x, y) => x.s - y.s)
  return { areas, vamps, parallel, areaOf }
}

// ───────────── batch 2: lines, planing, chains, substitutions ─────────────
//
//   bassline   four chords or more whose bass notes (slash bass, else root) step the same way, one of them an inversion or slash chord,
//              the line a third or more; not the roots of plain diatonic chords walking a scale, not a chain of tritone substitutes;
//              one chord over a moving bass (C C/D C/E) is a line from three chords, unless the bass only falls by half steps
//              (that is the cliché);
//   cliche     (bass) one root, one kind, the bass falling by half steps through three chords or more: Cm Cm/B Cm/B♭ Cm/A (and
//              C C/B C/B♭ C/A: readChords keeps such a run from being read as hybrids, see "a moving bass under one chord");
//   approach   a chord two beats long or less, the quality of the chord after it (major or minor) a half step above or below it,
//              not a chord of the key it leads into, not a dominant (a dominant a half step above is the tritone substitute);
//   planing    three chords or more of one quality (the same notes over each root), roots that differ and never move by a fifth,
//              not all chords of one key, no dominants (parallel has them), nothing inside a mode;
//   subchain   three dominants or more, each root a half step under the one before (E♭7 D7 D♭7);
//   sideslip   a ii–V and then the same ii–V a half step lower (or higher) that resolves: X Y X′ Y′ Z, the first pair is the slip;
//   mediant    two major chords or two minor chords a major or minor third apart that no key holds together, the second not a
//              dominant going on; not inside a major-third cycle (`thirds`), which is marked as a whole;
//   thirds     (Coltrane substitution) IIm7 – V7 of ♭VI – ♭VImaj7 – V7 of III – IIImaj7 – V7 – Imaj7, and the short form
//              IIm7 – V7 – ♭VImaj7 – V7 – Imaj7 (the ii–V–I that visits the key a major third under home on the way);
//   turnaround Lady Bird: Imaj7 – ♭III7 or ♭IIImaj7 – ♭VImaj7 – ♭II7 or ♭IImaj7;
//   cadence    Andalusian: Im – ♭VII – ♭VI – V(7), the bass falling by step.

/** A mark of the second batch: chords s..e (indexes in the piece). */
export interface Pattern {
  s: number
  e: number
  kind: 'bassline' | 'cliche' | 'approach' | 'planing' | 'subchain' | 'sideslip' | 'mediant' | 'thirds' | 'turnaround' | 'cadence'
  /** At most 12 letters. */
  label: string
  say: string
}

export interface KeyLike {
  tonic: number
  minor: boolean
}

export interface Patterns {
  marks: Pattern[]
  /** Side-slips: the slipped pair and the key it is heard in (the key a half step off the real one). */
  slips: { s: number; e: number; key: KeyLike }[]
  /** Coltrane substitutions: the chords and the home key their numerals are read in. */
  coltrane: { s: number; e: number; home: KeyLike }[]
  /** Approach chords and the chord they lead to. */
  approaches: { at: number; to: number }[]
}

type PC = ParsedChord

const MAJOR_SET = [0, 2, 4, 5, 7, 9, 11]
const MINOR_SET = [0, 2, 3, 5, 7, 8, 10, 11]
const stepName = (pcs: number[]) => pcs.map((p) => NOTE[p]).join(' ')

/** The quality as written (without root and bass): "maj7", "m11", "sus4", "maj7♯11". */
function qualityName(p: PC): string {
  return p.symbol.replace(/^[A-G][♭♯]?/, '').replace(/\/.*$/, '').replace(/[()]/g, '')
}
/** Same notes over the root, same sus. */
const shapeOf = (p: PC) => [...new Set(p.tones.map((t) => mod(t.semi, 12)))].sort((a, b) => a - b).join(',')
const inKey = (pcs: number[], k: KeyLike) => pcs.every((pc) => (k.minor ? MINOR_SET : MAJOR_SET).includes(mod(pc - k.tonic, 12)))
/** A chord of the key (its root, 3rd, 5th and 7th are in the scale) and not a sus chord. */
const diatonicIn = (m: MC, p: PC, k: KeyLike | null) => !!k && !m.sus && inKey(p.tones.filter((t) => t.role !== 'tension' && t.role !== 'bass').map((t) => t.pc), k)

/**
 * The patterns of the second batch. `P` are the parsed chords, `K` the key each chord is heard in (null: unknown), `modern` the
 * modal areas of batch 1 (nothing here is drawn inside a mode), `thirds` the ranges of the key-centre cycles already marked.
 */
export function analysePatterns(M: (MC | null)[], P: (PC | null)[], K: (KeyLike | null)[], modern: Modern, thirds: { s: number; e: number }[]): Patterns {
  const out: Patterns = { marks: [], slips: [], coltrane: [], approaches: [] }
  const n = M.length
  const modal = (i: number) => !!modern.areaOf[i]
  const ok = (i: number) => i >= 0 && i < n && !!M[i] && !!P[i]
  const bass = (i: number) => M[i]!.bass
  const slash = (i: number) => !!P[i]!.bass && P[i]!.bass!.pc !== P[i]!.rootPc
  const push = (s: number, e: number, kind: Pattern['kind'], label: string, say: string) => out.marks.push({ s, e, kind, label, say })

  // ── a stepwise bass line, and the bass line cliché ──
  const stepOf = (i: number) => {
    const up = mod(bass(i + 1) - bass(i), 12)
    const down = mod(bass(i) - bass(i + 1), 12)
    return up === 1 || up === 2 ? up : down === 1 || down === 2 ? -down : 0
  }
  for (let i = 0; i + 2 < n; ) {
    if (!ok(i)) {
      i++
      continue
    }
    let j = i
    let dir = 0
    let span = 0
    while (j + 1 < n && ok(j) && ok(j + 1)) {
      const st = stepOf(j)
      if (!st || (dir && Math.sign(st) !== dir)) break
      dir = Math.sign(st)
      span += Math.abs(st)
      j++
    }
    const idx = Array.from({ length: j - i + 1 }, (_, k) => i + k)
    const anySlash = idx.some(slash)
    const sameRoot = idx.every((k) => P[k]!.rootPc === P[i]!.rootPc)
    // one chord over a moving bass (C C/D C/E): three chords are a line; a fall by half steps only is the cliché, marked below
    const oneChord = sameRoot && j - i >= 2 && !(dir < 0 && span === j - i)
    if (j - i < 3 && !oneChord) {
      i++
      continue
    }
    const subs = idx.every((k) => M[k]!.kind === 'dom') && idx.every((k, x) => x === 0 || mod(P[k - 1]!.rootPc - P[k]!.rootPc, 12) === 1)
    if (anySlash && (oneChord || (!sameRoot && span >= 3)) && !subs && !idx.some(modal)) {
      const notes = stepName(idx.map(bass))
      push(i, j, 'bassline', dir < 0 ? 'bass ↓' : 'bass ↑', `a bass line ${dir < 0 ? 'falling' : 'rising'} by step (${notes}): some of the chords above it are inversions or slash chords, so hear them against the bass, not as separate chords`)
      i = j
    } else i++
  }
  // the bass of one chord walking down by half steps: Cm Cm/B Cm/B♭ Cm/A
  for (let i = 0; i + 2 < n; ) {
    if (!ok(i)) {
      i++
      continue
    }
    let j = i
    while (j + 1 < n && ok(j + 1) && P[j + 1]!.rootPc === P[i]!.rootPc && M[j + 1]!.kind === M[i]!.kind && bass(j + 1) === mod(bass(j) - 1, 12)) j++
    const idx = Array.from({ length: j - i + 1 }, (_, k) => i + k)
    if (j - i >= 2 && idx.some(slash)) {
      push(i, j, 'cliche', 'bass cliché', `a line cliché in the bass: ${NOTE[P[i]!.rootPc]}${M[i]!.kind === 'min' ? 'm' : ''} stays and the bass walks down by half steps (${stepName(idx.map(bass))})`)
      i = j
    } else i++
  }

  // ── planing: one quality moving, no function ──
  // A seventh chord or a bigger one (a plain triad is not a structure) or a sus chord, three different roots or more, each step
  // the same interval or every step three half steps or less (so a run of mediants is not planing), never a fifth.
  const signed = (st: number) => (st > 6 ? st - 12 : st)
  const planed = new Set<number>()
  const structure = (i: number) => ok(i) && !M[i]!.hyb && M[i]!.kind !== 'dom' && (M[i]!.sus || P[i]!.tones.length >= 4)
  for (let i = 0; i + 2 < n; ) {
    if (!structure(i)) {
      i++
      continue
    }
    let j = i
    let first = 0
    let constant = true
    let small = true
    while (j + 1 < n && structure(j + 1) && shapeOf(P[j + 1]!) === shapeOf(P[i]!) && M[j + 1]!.sus === M[i]!.sus) {
      const st = signed(mod(P[j + 1]!.rootPc - P[j]!.rootPc, 12))
      if (st === 0 || Math.abs(st) === 5 || Math.abs(st) === 7) break
      const f = j === i ? st : first
      const c: boolean = constant && st === f
      const sm: boolean = small && Math.abs(st) <= 3
      if (!c && !sm) break
      first = f
      constant = c
      small = sm
      j++
    }
    const idx = Array.from({ length: j - i + 1 }, (_, k) => i + k)
    const oneKey = () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].some((t) => idx.every((k) => diatonicIn(M[k]!, P[k]!, { tonic: t, minor: false })))
    // (a cycle of thirds is marked as `thirds`)
    const cycle = thirds.some((t) => i >= t.s && j <= t.e)
    if (new Set(idx.map((k) => P[k]!.rootPc)).size >= 3 && !idx.some(modal) && !cycle && !oneKey()) {
      const q = qualityName(P[i]!)
      const label = `planing ${q}`.length <= 12 ? `planing ${q}` : 'planing'
      push(i, j, 'planing', label, `constant structure: the same chord (${q}) moves in parallel, ${stepName(idx.map((k) => P[k]!.rootPc))}, so each chord is its own colour: do not look for a key or a resolution`)
      idx.forEach((k) => planed.add(k))
      i = j
    } else i++
  }

  // ── a chain of tritone-substitute dominants ──
  for (let i = 0; i + 2 < n; ) {
    if (!ok(i) || M[i]!.kind !== 'dom') {
      i++
      continue
    }
    let j = i
    while (j + 1 < n && ok(j + 1) && M[j + 1]!.kind === 'dom' && mod(M[j]!.root - M[j + 1]!.root, 12) === 1) j++
    if (j - i >= 2 && !Array.from({ length: j - i + 1 }, (_, k) => i + k).some(modal)) {
      push(i, j, 'subchain', 'sub chain', `dominants falling by half steps (${stepName(Array.from({ length: j - i + 1 }, (_, k) => M[i + k]!.root))}): each is the tritone substitute of the one that would follow it`)
      i = j
    } else i++
  }

  // ── a side-slip: the ii–V a half step away from its real place, then the real one ──
  const iiV = (a: number) => ok(a) && ok(a + 1) && (M[a]!.kind === 'min' || M[a]!.kind === 'hdim') && M[a + 1]!.kind === 'dom' && mod(M[a]!.root - M[a + 1]!.root, 12) === 7 && !M[a]!.hyb && !M[a + 1]!.hyb
  for (let a = 0; a + 4 < n; a++) {
    if (!iiV(a) || !iiV(a + 2) || modal(a) || modal(a + 2)) continue
    const d = mod(M[a + 2]!.root - M[a]!.root, 12)
    if ((d !== 1 && d !== 11) || M[a + 2]!.kind !== M[a]!.kind || mod(M[a + 3]!.root - M[a + 1]!.root, 12) !== d) continue
    // a ii–V chain that falls by half steps all the way (Am7 D7 A♭m7 D♭7 Gm7 C7) is a chromatic sequence, not a slip
    if (iiV(a - 2) && mod(M[a]!.root - M[a - 2]!.root, 12) === d) continue
    // the real pair resolves, down a fifth, to a major or minor chord
    const z = M[a + 4]
    if (!z || !(z.kind === 'maj' || z.kind === 'min') || mod(M[a + 3]!.root - z.root, 12) !== 7) continue
    // the slipped pair is heard in the key a half step off the key of the real one
    const real = K[a + 4]
    const target = mod(M[a + 1]!.root - 7, 12)
    out.slips.push({ s: a, e: a + 1, key: { tonic: target, minor: !!real && real.minor && z.kind === 'min' } })
    push(a, a + 1, 'sideslip', 'side-slip', `a side-slip: the ii–V is played a half step ${d === 1 ? 'above' : 'below'} its real place (${NOTE[M[a + 2]!.root]}${M[a + 2]!.kind === 'min' ? 'm' : 'ø'} ${NOTE[M[a + 3]!.root]}) and then slides back: tension from the wrong key, and the release`)
  }

  // ── the Coltrane substitution of a ii–V–I ──
  for (let i = 0; i + 4 < n; i++) {
    if (!ok(i) || M[i]!.kind !== 'min') continue
    const I = mod(M[i]!.root - 2, 12)
    const is = (k: number, rel: number, kind: Ctx['kind']) => ok(i + k) && M[i + k]!.root === mod(I + rel, 12) && M[i + k]!.kind === kind && !M[i + k]!.hyb
    if (!(is(1, 3, 'dom') && is(2, 8, 'maj'))) continue
    let e = -1
    let say = ''
    if (is(3, 11, 'dom') && is(4, 4, 'maj') && is(5, 7, 'dom') && is(6, 0, 'maj')) {
      e = i + 6
      say = 'a ii–V–I spread over three keys a major third apart (the Coltrane substitution)'
    } else if (is(3, 7, 'dom') && is(4, 0, 'maj')) {
      e = i + 4
      say = `a ii–V–I that stops on the way in the key a major third under home (${NOTE[mod(I + 8, 12)]}): the short Coltrane substitution`
    }
    if (e < 0 || Array.from({ length: e - i + 1 }, (_, k) => i + k).some(modal)) continue
    out.coltrane.push({ s: i, e, home: { tonic: I, minor: false } })
    push(i, e, 'thirds', 'maj 3rds', say)
    i = e - 1
  }

  // ── Lady Bird and the Andalusian cadence ──
  for (let i = 0; i + 3 < n; i++) {
    if (!ok(i) || !ok(i + 1) || !ok(i + 2) || !ok(i + 3)) continue
    const c = M[i]!.root
    const at = (k: number, rel: number, kinds: Ctx['kind'][]) => M[i + k]!.root === mod(c + rel, 12) && kinds.includes(M[i + k]!.kind) && !M[i + k]!.hyb
    const after = M[i + 4]
    if (at(0, 0, ['maj']) && at(1, 3, ['maj', 'dom']) && at(2, 8, ['maj']) && at(3, 1, ['maj', 'dom']) && (!after || after.root === c) && !modal(i)) {
      push(i, i + 3, 'turnaround', 'Lady Bird', `the Lady Bird turnaround: ${NOTE[c]}, ♭III, ♭VI and ♭II (${NOTE[c]} ${NOTE[mod(c + 3, 12)]} ${NOTE[mod(c + 8, 12)]} ${NOTE[mod(c + 1, 12)]}): the ♭III and ♭VI colour the tonic and the ♭II stands in for the V (its tritone substitute), so the four chords lead back to the ${NOTE[c]}`)
      i += 3
    } else if (at(0, 0, ['min']) && at(1, 10, ['maj', 'dom']) && at(2, 8, ['maj', 'dom']) && at(3, 7, ['maj', 'dom']) && [1, 2].includes(mod(bass(i) - bass(i + 1), 12)) && [1, 2].includes(mod(bass(i + 1) - bass(i + 2), 12)) && [1, 2].includes(mod(bass(i + 2) - bass(i + 3), 12)) && !modal(i)) {
      push(i, i + 3, 'cadence', 'Andalusian', `the Andalusian cadence: ${NOTE[c]}m ${NOTE[mod(c + 10, 12)]} ${NOTE[mod(c + 8, 12)]} ${NOTE[mod(c + 7, 12)]}, the bass falling by step from the tonic to the dominant: a descending tetrachord, not a cycle of fifths`)
      i += 3
    }
  }

  // ── approach chords and chromatic mediants (need the key) ──
  const inThirds = (a: number, b: number) => thirds.some((t) => a >= t.s && b <= t.e)
  for (let i = 0; i + 1 < n; i++) {
    if (!ok(i) || !ok(i + 1) || modal(i) || modal(i + 1)) continue
    const a = M[i]!
    const b = M[i + 1]!
    if (a.hyb || b.hyb || a.sus || b.sus) continue
    const st = mod(b.root - a.root, 12)
    // approach: a short chord a half step off the chord after it, the same quality
    if (a.d <= 2 && (a.kind === 'maj' || a.kind === 'min') && a.kind === b.kind && (st === 1 || st === 11) && !planed.has(i) && !planed.has(i + 1)) {
      const key = K[i + 1] ?? K[i]
      if (key && !diatonicIn(a, P[i]!, key)) {
        out.approaches.push({ at: i, to: i + 1 })
        push(i, i + 1, 'approach', 'appr.', `a chromatic approach chord: ${P[i]!.symbol} is a half step ${st === 1 ? 'below' : 'above'} ${P[i + 1]!.symbol} and has its quality, so it leans into it with no function of its own`)
      }
    }
    // chromatic mediant: the same quality a third away, no key holds both, the second does not go on as a dominant
    if ((a.kind === 'maj' || a.kind === 'min') && a.kind === b.kind && [3, 4, 8, 9].includes(st) && !inThirds(i, i + 1)) {
      const k1 = K[i]
      const k2 = K[i + 1]
      const together = [k1, k2].some((k) => !!k && diatonicIn(a, P[i]!, k) && diatonicIn(b, P[i + 1]!, k))
      const c = M[i + 2]
      // the second chord going on down a fifth or a half step is a V, a ii or a link of a chain, not a colour
      const goes = !!c && [7, 1].includes(mod(b.root - c.root, 12))
      // a minor chord of the parallel key (the minor iv: Dm7 Fm7) is borrowed, not a mediant; a major one (C A♭, C E♭) is a mediant
      const parallel = b.kind === 'min' && [k1, k2].some((k) => !!k && diatonicIn(b, P[i + 1]!, { tonic: k.tonic, minor: !k.minor }))
      if (!together && !goes && !parallel && !(planed.has(i) && planed.has(i + 1))) push(i, i + 1, 'mediant', 'mediant', `a chromatic mediant: ${P[i]!.symbol} to ${P[i + 1]!.symbol}, two ${a.kind === 'maj' ? 'major' : 'minor'} chords a ${st === 3 || st === 9 ? 'minor' : 'major'} third apart with a note in common and no key holding both: a colour change, not a function`)
    }
  }
  out.marks.sort((x, y) => x.s - y.s || x.e - y.e)
  return out
}
