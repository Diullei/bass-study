/**
 * Searching the neck. `find` lists every playable way to put a set of degrees under one hand,
 * ranked by clarity (Law 2). `voiceLead` picks one shape per chord of a progression so the hand
 * moves as little as possible and the voices move by small steps (Law 4).
 */
import { fingerings, handReach, tipGap, type HandSize } from '../../theory/fingering'
import { DEG, FAM, LIMITS, OPEN, parseSym, shapeOf, type ChordSym } from './voicing'

/** The highest fret a shape may use. */
export const TOP_FRET = 19
/**
 * Past about fret 16 the neck meets the body: the thumb leaves the back of the neck and the hand comes round the
 * cutaway. The G string stays easy to reach; each lower string is further round, so it costs more.
 */
const heel = (S: number[], fs: number[]) => S.reduce((c, str, i) => c + (fs[i] > 16 ? (fs[i] - 16) * (0.3 + 0.25 * (OPEN.length - 1 - str)) : 0), 0)
/** The width of a fret in the middle of the neck (frets 5 to 8), in mm: the unit the hand's width is counted in. */
const MID_FRET = 35

const holdCache = new Map<string, { cost: number; stretch: number } | null>()
/** The most comfortable fingering of a set of frets for this hand (its effort and stretch), or null: the hand cannot hold it. */
function hold(S: number[], fs: number[], hand: HandSize) {
  const k = `${hand}|${S.join()}|${fs.join()}`
  let h = holdCache.get(k)
  if (h === undefined) {
    const f = fingerings(S.map((str, i) => ({ str, fret: fs[i] })), hand)[0]
    h = f ? { cost: f.cost, stretch: f.stretch } : null
    holdCache.set(k, h)
  }
  return h
}

export type Layer = 'root2' | 'pair' | 'shell' | 'grand' | 'rootless' | 'grid' | 'quartal' | 'triad'

export const LAYERS: { value: Layer; label: string; what: string; ch: number }[] = [
  { value: 'root2', label: 'Root shells (2 notes)', what: 'root + 7th or root + 10th', ch: 4 },
  { value: 'pair', label: 'Guide-tone pairs', what: '3rd and 7th on the D and G strings', ch: 5 },
  { value: 'shell', label: 'Shells (3 notes)', what: 'root, 3rd, 7th: forms A, B and C', ch: 6 },
  { value: 'grand', label: 'Grand (4 notes)', what: 'a shell plus one colour on top', ch: 11 },
  { value: 'rootless', label: 'Rootless (3 notes)', what: '3rd, 7th and a colour; the root comes first or from the loop', ch: 12 },
  { value: 'grid', label: 'Four-string grid', what: '3rd and 7th on E and A, two colours on D and G', ch: 14 },
  { value: 'quartal', label: 'Fourths (3 notes)', what: 'three notes of the chord stacked in fourths; the root comes from the loop', ch: 16 },
  { value: 'triad', label: 'Triads (3 notes)', what: 'root, 3rd and 5th in any inversion', ch: 17 },
]

export type DomColour = 'auto' | 'plain' | 'altered'

type Kind = 'maj7' | '6' | 'm7' | 'm6' | 'mmaj' | '7' | 'sus' | 'hdim' | 'dim'

const KIND: Record<string, Kind> = { maj: 'maj7', tri: 'maj7', six: '6', min: 'm7', mtri: 'm7', m6: 'm6', mmaj: 'mmaj', dom: '7', sus: 'sus', hdim: 'hdim', dim: 'dim', dtri: 'dim' }
export const kindOf = (c: ChordSym): Kind => KIND[c.fam]

const PAIR: Record<Kind, string[]> = {
  maj7: ['3', '7'], '6': ['3', '6'], m7: ['♭3', '♭7'], m6: ['♭3', '6'], mmaj: ['♭3', '7'], '7': ['3', '♭7'], sus: ['4', '♭7'], hdim: ['♭3', '♭7'], dim: ['♭3', '°7'],
}

/** Colours a chord can take: single (for grand/rootless) and pairs (for the grid). Dominants depend on where they go. */
function colours(k: Kind, dom: string[]): { one: string[]; two: string[][] } {
  switch (k) {
    case 'maj7':
      return { one: ['9', '13', '5'], two: [['9', '13'], ['9', '5']] }
    case '6':
      return { one: ['9', '5'], two: [['9', '5']] }
    case 'm7':
      return { one: ['9', '5', '11'], two: [['9', '11'], ['9', '5']] }
    case 'm6':
    case 'mmaj':
      return { one: ['9', '5'], two: [['9', '5']] }
    case '7':
      return { one: [...dom, '5'], two: [dom] }
    case 'sus':
      return { one: ['9', '13'], two: [['9', '13']] }
    case 'hdim':
      return { one: ['♭5', '11'], two: [['♭5', '9'], ['♭5', 'R']] }
    case 'dim':
      return { one: ['♭5', 'R'], two: [['♭5', 'R']] }
  }
}

/**
 * The colours of a dominant from its destination (Rule 5): to minor ♭9 ♭13, to major 9 13,
 * and a dominant that does not fall a fifth floats: 9 ♯11.
 */
export function domColours(c: ChordSym, next: ChordSym | null, pref: DomColour): { degs: string[]; why: string } {
  if (pref === 'plain') return { degs: ['9', '13'], why: 'plain colours' }
  if (pref === 'altered') return { degs: ['♯9', '♭13'], why: 'altered: the strongest pull' }
  if (!next) return { degs: ['9', '13'], why: 'no destination: plain' }
  const down5 = (c.root - next.root + 12) % 12 === 7
  const minor = ['min', 'm6', 'mmaj', 'mtri', 'hdim'].includes(next.fam)
  if (!down5) return { degs: ['9', '♯11'], why: 'does not fall a fifth: Lydian dominant' }
  return minor ? { degs: ['♭9', '♭13'], why: 'goes to minor: colours from the minor key' } : { degs: ['9', '13'], why: 'goes to major: colours from the major key' }
}

/** Stacks of fourths that still say the chord, low to high (the order is the stack: it is kept). */
const QUARTAL: Partial<Record<Kind, string[][]>> = {
  maj7: [['3', '13', '9'], ['7', '3', '13'], ['13', '9', '5']],
  '6': [['3', '6', '9'], ['6', '9', '5']],
  m7: [['11', '♭7', '♭3'], ['R', '11', '♭7'], ['5', 'R', '11']],
  '7': [['♭7', '3', '13'], ['3', '13', '9']],
  sus: [['R', '4', '♭7'], ['4', '♭7', '9']],
  hdim: [['11', '♭7', '♭3'], ['R', '11', '♭7']],
}
/** The triad inside each kind of chord. */
const TRIAD: Record<Kind, string[]> = {
  maj7: ['R', '3', '5'], '6': ['R', '3', '5'], '7': ['R', '3', '5'], sus: ['R', '4', '5'], m7: ['R', '♭3', '5'], m6: ['R', '♭3', '5'], mmaj: ['R', '♭3', '5'], hdim: ['R', '♭3', '♭5'], dim: ['R', '♭3', '♭5'],
}

/** The colours a symbol asks for by name: G13 → 13, Dm9 → 9, G7♯9♭13 → ♯9 ♭13, G7alt → ♯9 ♭13. */
export function namedColours(c: ChordSym): string[] {
  const r = c.rest.replace(/^m7b5/, 'm7').replace(/sus4?/, '')
  if (r.includes('alt')) return ['♯9', '♭13']
  const out: string[] = []
  if (r.includes('b9')) out.push('♭9')
  if (r.includes('#9')) out.push('♯9')
  if (/(?<![b#\d])9/.test(r)) out.push('9')
  if (r.includes('#11')) out.push('♯11')
  else if (/(?<![#\d])11/.test(r)) out.push('11')
  if (r.includes('b13')) out.push('♭13')
  else if (/(?<![b\d])13/.test(r)) out.push('13')
  if (r.includes('#5')) out.push('♯5')
  return out.filter((d) => FAM[c.fam][DEG[d]] != null)
}

/** The degree sets to search for a chord in a layer (alternatives). */
export function degreeSets(c: ChordSym, layer: Layer, dom: string[]): string[][] {
  const k = kindOf(c)
  const P = PAIR[k]
  const N = namedColours(c)
  // a symbol that names its colours gets them: one on a shell or a rootless shape, two on the grid
  if (N.length && layer !== 'triad' && layer !== 'quartal' && layer !== 'pair' && layer !== 'root2') {
    if (layer === 'grid') return [[...P, N[0], N[1] ?? (k === 'maj7' || k === 'm7' ? '5' : dom.find((d) => DEG[d] !== DEG[N[0]] && Math.abs(DEG[d] - DEG[N[0]]) > 1) ?? '5')]]
    if (layer === 'rootless') return N.slice(0, 2).map((x) => [...P, x])
    return N.slice(0, 2).map((x) => ['R', ...P, x])
  }
  const C = colours(k, dom)
  switch (layer) {
    case 'root2':
      return [['R', P[1]], ['R', P[0]]]
    case 'pair':
      return [P]
    case 'shell':
      return k === 'hdim' ? [['R', '♭3', '♭7'], ['R', '♭5', '♭7', '♭3']] : [['R', ...P]]
    case 'grand':
      return C.one.map((x) => ['R', ...P, x])
    case 'rootless':
      return C.one.filter((x) => x !== 'R').map((x) => [...P, x])
    case 'grid':
      return C.two.map((t) => [...P, ...t])
    case 'quartal':
      return QUARTAL[k] ?? C.one.filter((x) => x !== 'R').map((x) => [...P, x])
    case 'triad':
      return [TRIAD[k]]
  }
}

/**
 * Which strings a layer may use, by how high the string is tuned (MIDI of the open string), so it means the same on any bass:
 * the guide-tone pair lives on the strings from about D2 up (D and G on a B E A D G bass, also a high C string);
 * the shapes without a root stay off a low B. Null = any string.
 */
const FLOOR: Record<Layer, number | null> = { root2: null, pair: 36, shell: null, grand: null, rootless: 26, grid: 26, quartal: 26, triad: 26 }
const stringsFor = (layer: Layer | null) => {
  const f = layer ? FLOOR[layer] : null
  return OPEN.map((o, i) => (f == null || o >= f ? i : -1)).filter((i) => i >= 0)
}

export interface Found {
  shape: string
  /** Degrees low to high. */
  degs: string[]
  midis: number[]
  /** Clarity cost: how far neighbours sit below their clear floors (Law 2), plus the width and strain of the hand. Lower is better. */
  score: number
  mud: number
  lo: number
  hi: number
  /** The hand can hold it: four fingers, each reach measured in millimetres where the shape sits on the neck. */
  held: boolean
}

function* combos(n: number, k: number, start = 0, acc: number[] = []): Generator<number[]> {
  if (acc.length === k) return yield acc
  for (let i = start; i < n; i++) yield* combos(n, k, i + 1, [...acc, i])
}
function* perms<T>(xs: T[]): Generator<T[]> {
  if (xs.length <= 1) return yield xs
  for (let i = 0; i < xs.length; i++) for (const p of perms([...xs.slice(0, i), ...xs.slice(i + 1)])) yield [xs[i], ...p]
}

/**
 * Every placement of `degs` over `root` (pitch class), within frets lo–hi, that is no wider than the hand.
 * The width is measured in millimetres, not in frets: the frets get narrower up the neck, so the same hand
 * covers three frets at the nut, four in the middle, five and more above the 12th fret. The count of possible
 * shapes grows with the position. `held` says whether four fingers can really hold the shape.
 */
export function find(root: number, degs: string[], layer: Layer | null = null, lo = 1, hi = TOP_FRET, hand: HandSize = 'average'): Found[] {
  const reach = handReach(hand)
  const pcs = degs.map((d) => (root + DEG[d]) % 12)
  const n = degs.length
  const out: Found[] = []
  const allowed = stringsFor(layer)
  // fourths and triads may put any note at the bottom: the root is not the bass of the shape
  const free = layer === 'quartal' || layer === 'triad'
  const hasRoot = !free && degs.includes('R')
  for (const strs of combos(allowed.length, n)) {
    const S = strs.map((i) => allowed[i])
    // the grid: four neighbouring strings
    if (layer === 'grid' && (S.length !== 4 || S[3] - S[0] !== 3)) continue
    for (const order of perms([...Array(n).keys()])) {
      if (hasRoot && degs[order[0]] !== 'R') continue
      // a stack of fourths keeps its order; a triad may turn (its inversions) but not skip a string
      if (layer === 'quartal' && order.some((o, j) => o !== j)) continue
      if (free && S[n - 1] - S[0] !== n - 1) continue
      const opts = S.map((s, j) => {
        const r: number[] = []
        for (let f = lo; f <= hi; f++) if ((OPEN[s] + f) % 12 === pcs[order[j]]) r.push(f)
        return r
      })
      const walk = (j: number, fs: number[]) => {
        if (j === n) {
          const low = Math.min(...fs)
          const high = Math.max(...fs)
          const wide = tipGap(low, high)
          if (wide > reach) return
          const ps = S.map((s, k) => OPEN[s] + fs[k])
          for (let k = 1; k < n; k++) if (ps[k] <= ps[k - 1]) return
          if (ps[n - 1] - ps[0] > 28) return
          if (hasRoot && ps[0] > 43) return
          let mud = 0
          for (let k = 1; k < n; k++) {
            const iv = ps[k] - ps[k - 1]
            const rootLow = hasRoot && k === 1
            if (rootLow && iv >= 8) continue
            if (LIMITS[iv] != null && ps[k - 1] < LIMITS[iv]) mud += LIMITS[iv] - ps[k - 1]
          }
          const frets: (number | null)[] = OPEN.map(() => null)
          S.forEach((s, k) => (frets[s] = fs[k]))
          const gaps = S[n - 1] - S[0] + 1 - n
          const h = hold(S, fs, hand)
          // the strain of the widest reach: free up to 80% of what the hand opens, then it climbs fast (the same curve as the fingering)
          const r = h ? h.stretch : 1.1
          const strain = r > 0.8 ? 60 * (r - 0.8) * (r - 0.8) : 0
          out.push({
            shape: shapeOf(frets),
            degs: order.map((o) => degs[o]),
            midis: ps,
            score: mud + (wide / MID_FRET) * 0.6 + (hasRoot ? 0 : gaps * 2) + strain + heel(S, fs),
            mud,
            lo: low,
            hi: high,
            held: !!h,
          })
          return
        }
        for (const f of opts[j]) walk(j + 1, [...fs, f])
      }
      walk(0, [])
    }
  }
  return out.sort((a, b) => a.score - b.score)
}

export interface Voiced {
  sym: string
  shape: string
  degs: string[]
  /** Why these colours (dominants). */
  why?: string
}

/** Cost of moving the hand and the voices from one shape to the next (Law 4). */
function moveCost(a: Found, b: Found) {
  // the hand's travel, in mid-neck frets: a shift of three frets is a shorter trip high on the neck than near the nut
  const travel = tipGap((a.lo + a.hi) / 2, (b.lo + b.hi) / 2) / MID_FRET
  const k = Math.min(a.midis.length, b.midis.length)
  let voices = 0
  for (let i = 1; i <= k; i++) voices += Math.abs(a.midis[a.midis.length - i] - b.midis[b.midis.length - i])
  const top = Math.abs(a.midis[a.midis.length - 1] - b.midis[b.midis.length - 1])
  return travel * 1.2 + voices * 0.35 + (top > 7 ? 4 : 0)
}

/**
 * One shape per chord, chosen together: each chord's own clarity plus the cost of every move.
 * Repeated chords keep their shape. `around` (a fret) pulls the whole progression towards a hand position.
 */
export type Style = 'near' | 'closed' | 'open' | 'jump'

/** The form of a shape: which strings it uses and what each one holds (root, 3rd, 7th, other). Two chords of one form are the same grip, moved. */
const formOf = (f: Found) =>
  f.shape.split('-').map((t) => (t === 'x' ? 'x' : 'o')).join('') +
  f.degs.map((d) => (d === 'R' ? 'R' : /3|4/.test(d) && !/13/.test(d) ? 'T' : /7|6/.test(d) ? 'S' : 'c')).join('')

export function voiceLead(syms: string[], layer: Layer, pref: DomColour = 'auto', around = 9, style: Style = 'near', hand: HandSize = 'average', /** Keep only some of the shapes (an exercise about one interval, say). Ignored for a chord that would be left with none. */ keep?: (f: Found) => boolean): Voiced[] {
  const C = syms.map(parseSym)
  const cands = C.map((c, i) => {
    const next = C.slice(i + 1).find((x) => x.sym !== c.sym) ?? C[0]
    const dc = kindOf(c) === '7' ? domColours(c, next === c ? null : next, pref) : null
    const sets = degreeSets(c, layer, dc?.degs ?? ['9', '13'])
    const search = (S: string[][]) => S.flatMap((d) => find(c.root, d.filter((x) => FAM[c.fam][DEG[x]] != null || x === '6' || x === '°7'), layer, 1, TOP_FRET, hand))
    // a half-diminished shell shows its ♭5 when the hand can reach it: without it the shape is a plain m7
    const withB5 = kindOf(c) === 'hdim' && layer === 'shell' ? search(sets.filter((d) => d.includes('♭5'))) : []
    const found = withB5.length ? withB5 : search(sets)
    const kept = keep ? found.filter(keep) : found
    const every = kept.length ? kept : found
    // shapes the hand cannot hold are left out, unless nothing else exists
    const held = every.filter((f) => f.held)
    const all = held.length ? held : every
    const best = all
      .map((f) => {
        // closed packs the notes (small pitch span), open spreads them; both still move by the nearest way
        const wide = f.midis[f.midis.length - 1] - f.midis[0]
        const spread = style === 'closed' ? wide * 0.45 : style === 'open' ? (28 - wide) * 0.9 : 0
        // the place on the neck asked for: a soft pull near it, a firm one beyond four frets, so "low" and "high" mean it
        const away = Math.abs((f.lo + f.hi) / 2 - around)
        return { f, own: f.score + away * 0.25 + Math.max(0, away - 4) + spread }
      })
      .sort((a, b) => a.own - b.own)
      .slice(0, 40)
    return { best, why: dc?.why }
  })
  if (cands.some((x) => !x.best.length)) {
    return C.map((c, i) => ({ sym: c.sym, shape: cands[i].best[0]?.f.shape ?? OPEN.map(() => 'x').join('-'), degs: cands[i].best[0]?.f.degs ?? [], why: cands[i].why }))
  }
  // Viterbi over the candidates
  let cost = cands[0].best.map((x) => x.own)
  const back: number[][] = []
  for (let i = 1; i < C.length; i++) {
    const same = C[i].sym === C[i - 1].sym
    const row: number[] = []
    const next = cands[i].best.map((b) => {
      let m = Infinity
      let arg = 0
      cands[i - 1].best.forEach((a, j) => {
        // jump: one grip for every chord, so the hand travels and the fingers do not change
        const move = style === 'jump' ? (formOf(a.f) === formOf(b.f) ? 0 : 30) + moveCost(a.f, b.f) * 0.05 : moveCost(a.f, b.f)
        const c = cost[j] + (same ? (a.f.shape === b.f.shape ? 0 : 50) : move) + b.own
        if (c < m) (m = c), (arg = j)
      })
      row.push(arg)
      return m
    })
    back.push(row)
    cost = next
  }
  let j = cost.indexOf(Math.min(...cost))
  const pickIdx = [j]
  for (let i = back.length - 1; i >= 0; i--) {
    j = back[i][j]
    pickIdx.unshift(j)
  }
  return C.map((c, i) => {
    const f = cands[i].best[pickIdx[i]].f
    return { sym: c.sym, shape: f.shape, degs: f.degs, why: cands[i].why }
  })
}
