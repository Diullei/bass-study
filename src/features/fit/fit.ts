/**
 * The chord fitter: put a chord under one hand, as close as possible to where the hand is.
 *
 *   1. The notes to play. The chord's tones, less what the settings leave out (the 5th first, then the implied
 *      tensions, …), never more notes than the bass has strings or the player asked for.
 *   2. Every placement on the neck: one note per string, rising from string to string, the asked note at the bottom,
 *      no wider than the hand opens where it sits (millimetres, not frets: see theory/fingering).
 *   3. The voicing asked for (closed, open, drop 2, drop 3) is a hard rule; the window is not. Shapes inside the
 *      window come first; when there is none, the nearest one outside it, and how far the hand has to move.
 *   4. Each shape that is left is fingered for real: four fingers, barres, reach. A shape no hand holds is not offered.
 *   5. Nothing anywhere: the chord cannot be played that way. The fitter then tries the settings one by one and says
 *      which change would make it possible.
 */
import { fingerings, handReach, tipGap, type Fingering, type HandSize } from '../../theory/fingering'
import { INST } from '../../theory/instrument'
import type { ParsedChord, PTone } from '../../theory/chordParse'
import { LIMITS } from '../chords/voicing'

export type VoicingKind = 'any' | 'closed' | 'open' | 'drop2' | 'drop3'
export type RootMode = 'bass' | 'free' | 'none'
export type Density = 'full' | 'essential' | 'shell'

export interface FitOpts {
  voicing: VoicingKind
  root: RootMode
  density: Density
  /** The most notes at once (never more than the strings). */
  maxNotes: number
  /** Open strings may ring as chord notes. */
  open: boolean
  /** Rank shapes by how clear they sound low on the neck (the low interval limits, Law 2). */
  clarity: boolean
  hand: HandSize
  /** Strings the player keeps silent (indexes, 0 = lowest). */
  off: number[]
}

/** The part of the neck the hand covers: fret spaces `from` to `to`, both included. */
export interface Win {
  from: number
  to: number
}

/** The highest fret on the neck drawn and searched. */
export const NECK_FRETS = 24

export interface Placed {
  str: number
  fret: number
  midi: number
  tone: PTone
}

export interface Fit {
  notes: Placed[]
  fingering: Fingering
  /** Lowest and highest fretted fret (0 when only open strings sound). */
  lo: number
  hi: number
  /** Frets the hand has to move from the window to play it: + up the neck, - down; 0 inside. */
  shift: number
  /** Frets of the shape outside the window. */
  outside: number
  /** Tones of the chord not in the shape. */
  left: PTone[]
  mud: number
  /** Closed, open, drop 2 … */
  kind: string
  score: number
  /** What leaving notes out cost (0 = every wanted note is there). */
  setCost: number
  /** "x-8-x-9-9": a token per string, low to high. */
  shape: string
}

export interface Tip {
  label: string
  patch: Partial<FitOpts>
}

export interface FitResult {
  status: 'fits' | 'near' | 'impossible'
  best: Fit | null
  inside: Fit[]
  near: Fit[]
  /** Why nothing fits anywhere. */
  why?: string
  /** Settings that would make it possible. */
  tips: Tip[]
  /** Notes the settings leave out of every shape. */
  planLeft: PTone[]
  /** The window holds the chord only without some of its colours: the nearest shape outside it that keeps more of them. */
  fuller?: Fit
  /** The window holds the chord, but only in a voicing that sounds clearly worse than `best`, which lies outside it. */
  poorInside?: Fit
}

// ───────────── what to play ─────────────

interface NoteSet {
  set: PTone[]
  left: PTone[]
  cost: number
}

/** The tone that must sound lowest, or null (any). */
function bassPc(ch: ParsedChord, o: FitOpts): number | null {
  if (ch.bass) return ch.bass.pc
  return o.root === 'bass' ? ch.rootPc : null
}

/** The note sets worth searching, cheapest first. */
export function noteSets(ch: ParsedChord, o: FitOpts): NoteSet[] {
  const max = Math.max(2, Math.min(o.maxNotes, INST.open.length))
  const bass = ch.bass
  let tones = [...ch.tones]
  if (bass && bass.role === 'bass') tones = [bass, ...tones]
  const isBass = (t: PTone) => !!bass && t.pc === bass.pc
  const removed: PTone[] = []
  if (o.root === 'none') {
    tones = tones.filter((t) => {
      if (t.role !== 'root' || isBass(t)) return true
      removed.push(t)
      return false
    })
  }
  const shellRole = (t: PTone) => t.role === 'root' || t.role === 'third' || t.role === 'seventh' || t.role === 'sixth' || isBass(t)
  const hasSev = tones.some((t) => t.role === 'seventh' || t.role === 'sixth')
  tones = tones.filter((t) => {
    let keep = true
    if (o.density === 'essential' && t.weight <= 4 && tones.length > 3 && !isBass(t)) keep = false
    // a shell is root, 3rd and 7th; a triad keeps its 5th (it has nothing else); an altered 5th stays (it is the chord)
    if (o.density === 'shell' && !shellRole(t) && !(t.role === 'fifth' && (!hasSev || t.alt !== 0))) keep = false
    if (!keep) removed.push(t)
    return keep
  })
  // the root at the bottom (or the slash bass) is never dropped; nor are the 3rd and the 7th
  const fixed = (t: PTone) => isBass(t) || (t.role === 'root' && o.root === 'bass') || t.weight >= 9
  const must = tones.filter(fixed)
  const opt = tones.filter((t) => !fixed(t))
  const out: NoteSet[] = []
  // a named colour is the point of the symbol: leaving it out costs more than any mud or stretch; the plain 5th costs little
  const dropCost = (t: PTone) => (t.role === 'root' ? 16 : t.weight >= 8 ? 25 : t.weight >= 6 ? 12 : 1 + t.weight * 1.5)
  for (let mask = 0; mask < 1 << opt.length; mask++) {
    const set = [...must]
    const left = [...removed]
    let cost = 0
    opt.forEach((t, i) => {
      if (mask & (1 << i)) set.push(t)
      else {
        left.push(t)
        cost += dropCost(t)
      }
    })
    if (set.length > max || set.length < Math.min(2, tones.length)) continue
    out.push({ set, left, cost })
  }
  if (!out.length) {
    // too many notes the chord needs: keep the most important ones that fit
    const rank = (t: PTone) => t.weight + (isBass(t) ? 10 : 0) + (t.role === 'root' && o.root === 'bass' ? 5 : 0)
    const sorted = [...tones].sort((a, b) => rank(b) - rank(a))
    const set = sorted.slice(0, max)
    out.push({ set, left: [...removed, ...sorted.slice(max)], cost: 20 })
  }
  return out.sort((a, b) => a.cost - b.cost).slice(0, 16)
}

// ───────────── what a voicing is ─────────────

/** Closed: all the notes inside one octave. Drop k: a closed voicing with its kth note from the top moved an octave down. */
export function voicingKind(ps: number[]): { closed: boolean; drop2: boolean; drop3: boolean; label: string } {
  const n = ps.length
  const span = ps[n - 1] - ps[0]
  const closed = span < 12
  const dropOf = (k: number) => {
    if (n < k + 1 || closed) return false
    const up = [...ps.slice(1), ps[0] + 12].sort((a, b) => a - b)
    return up[n - 1] - up[0] < 12 && up.indexOf(ps[0] + 12) === n - k
  }
  const drop2 = dropOf(2)
  const drop3 = dropOf(3)
  const label = closed ? 'closed' : drop2 ? 'drop 2' : drop3 ? 'drop 3' : span >= 24 ? 'wide open' : 'open'
  return { closed, drop2, drop3, label }
}

const kindOk = (k: ReturnType<typeof voicingKind>, want: VoicingKind) =>
  want === 'any' || (want === 'closed' && k.closed) || (want === 'open' && !k.closed) || (want === 'drop2' && k.drop2) || (want === 'drop3' && k.drop3)

/** How far neighbours sit below their clear floors (Law 2). A root at the bottom under a 6th or more passes. */
export function mudOf(notes: Placed[]): number {
  let mud = 0
  for (let k = 1; k < notes.length; k++) {
    const a = notes[k - 1].midi
    const iv = notes[k].midi - a
    if (iv >= 12) continue
    if (k === 1 && notes[0].tone.role === 'root' && iv >= 8) continue
    if (LIMITS[iv] != null && a < LIMITS[iv]) mud += LIMITS[iv] - a
  }
  return mud
}

// ───────────── how good it sounds ─────────────

const isGuide = (t: PTone) => t.role === 'third' || t.role === 'seventh' || t.role === 'sixth'

/**
 * What an arranger listens for, beyond the clear floors: the voicing should say the chord it names.
 *
 *   - The bottom is the root. With the root free, an inversion is a choice, not an accident: the 3rd or the 7th at the
 *     bottom costs something, the 5th (a 6/4 chord, it wants to resolve) and a tension cost more.
 *   - The top voice is what the ear follows: a guide tone or a named colour sings the chord; the root on top makes it
 *     sound like a plain triad of the root, the plain 5th on top sounds empty.
 *   - The guide tones (3rd, 7th) belong in the middle: under E2 they turn to rumble.
 *   - A minor 9th between two upper voices, or a half step between neighbours down in the bass, rubs.
 *   - The root as a bass note stays in the bass register, and the whole shape within about two octaves.
 */
export function musicCost(notes: Placed[], ch: ParsedChord, o: Pick<FitOpts, 'root'>): number {
  const n = notes.length
  const ps = notes.map((x) => x.midi)
  const low = notes[0].tone
  const top = notes[n - 1].tone
  let c = 0
  if (!ch.bass && o.root === 'free') {
    if (low.role === 'third') c += 10
    else if (low.role === 'seventh' || low.role === 'sixth') c += 11
    else if (low.role === 'fifth') c += 14
    else if (low.role !== 'root') c += 15
  }
  if (n >= 3) {
    if (top.role === 'root') c += ch.tones.length <= 3 ? 3 : 4
    else if (top.role === 'fifth' && top.alt === 0) c += ch.tones.length <= 3 ? 1 : 2.5
    else if (isGuide(top) || (top.role === 'tension' && top.named)) c -= 0.5
  }
  notes.forEach((x, i) => {
    if (isGuide(x.tone) && i > 0 && x.midi < 40) c += (40 - x.midi) * 0.4
  })
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const iv = ps[j] - ps[i]
      if (iv >= 13 && iv % 12 === 1 && notes[i].tone.role !== 'root') c += 3
      if (iv === 1 && ps[i] < 55) c += 2
    }
  if (low.role === 'root' && ps[0] > 45) c += (ps[0] - 45) * 0.25
  if (ps[n - 1] - ps[0] > 26) c += (ps[n - 1] - ps[0] - 26) * 0.4
  return c
}

// ───────────── the search ─────────────

interface Cand {
  notes: Placed[]
  left: PTone[]
  setCost: number
  lo: number
  hi: number
  mud: number
  kind: string
  base: number
}

const fingCache = new Map<string, Fingering | null>()
function fingerOf(notes: Placed[], hand: HandSize): Fingering | null {
  const k = hand + '|' + notes.map((n) => `${n.str}:${n.fret}`).join(',') + '|' + INST.key
  let f = fingCache.get(k)
  if (f === undefined) {
    f = fingerings(notes.map((n) => ({ str: n.str, fret: n.fret })), hand)[0] ?? null
    if (fingCache.size > 20000) fingCache.clear()
    fingCache.set(k, f)
  }
  return f
}

const candCache = new Map<string, Cand[]>()

/** Every placement of the chord on the whole neck that the voicing rules allow (the window plays no part here). */
function candidates(ch: ParsedChord, o: FitOpts): Cand[] {
  const key = [ch.symbol, ch.tones.map((t) => t.pc).join(','), ch.bass?.pc, o.voicing, o.root, o.density, o.maxNotes, o.open, o.clarity, o.hand, o.off.join('.'), INST.key].join('|')
  const hit = candCache.get(key)
  if (hit) return hit
  const OPEN = INST.open
  const S = OPEN.length
  const reach = handReach(o.hand)
  const low = bassPc(ch, o)
  const out: Cand[] = []
  const minFret = o.open ? 0 : 1
  for (const ns of noteSets(ch, o)) {
    const set = ns.set
    const n = set.length
    const max = Math.min(o.maxNotes, S)
    const acc: Placed[] = []
    const uses = new Array(n).fill(0)
    // a doubling (the same note an octave away on another string) fills the chord out: the root and a plain 5th may double;
    // the 3rd, the 7th and the colours never do (a doubled 3rd or 7th sounds heavy, a doubled tension sounds wrong)
    const doubles = set.map((t) => (t.role === 'root' || (t.role === 'fifth' && t.alt === 0)) && !(ch.bass && ch.bass.pc === t.pc && t.role !== 'root'))
    const record = (lo: number, hi: number) => {
      const notes = acc.slice()
      const ps = notes.map((p) => p.midi)
      // closed, open, drop: judged on the chord's own notes, the lowest of each; a doubling an octave away does not change it
      const own = notes.filter((p, i) => notes.findIndex((q) => q.tone.pc === p.tone.pc) === i).map((p) => p.midi)
      const k = voicingKind(own)
      if (!kindOk(k, o.voicing)) return
      const mud = mudOf(notes)
      const heel = notes.reduce((c, p) => c + (p.fret > 16 ? (p.fret - 16) * (0.25 + 0.2 * (S - 1 - p.str)) : 0), 0)
      // the lowest note far up in the treble does not sound like a bass chord; the root low and clear does
      const high = Math.max(0, ps[0] - 50) * 0.15
      const music = musicCost(notes, ch, o)
      // a note other than the root at the very bottom of the bass growls: keep shapes without the root a little higher
      const growl = notes[0].tone.role !== 'root' ? Math.max(0, 33 - ps[0]) * 0.5 : 0
      // every string that sounds a good note makes the chord fuller: what is left of the bonus after the checks above
      const fill = -FILL * (notes.length - own.length)
      out.push({
        notes,
        left: ns.left,
        setCost: ns.cost,
        lo: Number.isFinite(lo) ? lo : 0,
        hi: Number.isFinite(hi) ? hi : 0,
        mud,
        kind: k.label + (notes.length > own.length ? ` + ${notes.length - own.length} doubled` : ''),
        base: ns.cost + mud * (o.clarity ? 1 : 0.12) + heel + high + music + (o.clarity ? growl : 0) + fill,
      })
    }
    const walk = (str: number, placed: number, distinct: number, last: number, lo: number, hi: number) => {
      if (distinct === n && str === S) return record(lo, hi)
      if (str >= S || S - str < n - distinct) return
      // this string stays silent
      walk(str + 1, placed, distinct, last, lo, hi)
      if (placed >= max || o.off.includes(str)) return
      // with as many notes left to place as strings left, every string must sound a new one
      const mustNew = S - str === n - distinct
      for (let i = 0; i < n; i++) {
        if (uses[i] && (!doubles[i] || mustNew)) continue
        if (!uses[i] && placed + (n - distinct) > max) continue
        if (uses[i] && placed + 1 + (n - distinct) > max) continue
        const t = set[i]
        if (placed === 0 && low != null && t.pc !== low) continue
        for (let f = minFret; f <= NECK_FRETS; f++) {
          const m = OPEN[str] + f
          if ((m % 12) !== t.pc || m <= last) continue
          let nlo = lo
          let nhi = hi
          if (f > 0) {
            nlo = Math.min(lo, f)
            nhi = Math.max(hi, f)
            if (tipGap(nlo, nhi) > reach) continue
          }
          uses[i]++
          acc.push({ str, fret: f, midi: m, tone: t })
          walk(str + 1, placed + 1, distinct + (uses[i] === 1 ? 1 : 0), m, nlo, nhi)
          acc.pop()
          uses[i]--
        }
      }
    }
    walk(0, 0, 0, -1, Infinity, -Infinity)
  }
  if (candCache.size > 60) candCache.clear()
  candCache.set(key, out)
  return out
}

const shapeText = (notes: Placed[]) => INST.open.map((_, s) => notes.find((n) => n.str === s)?.fret ?? 'x').join('-')

/** Where the window must move to hold frets lo–hi: 0 inside. */
function shiftOf(lo: number, hi: number, w: Win) {
  if (lo === 0 && hi === 0) return { shift: 0, outside: 0 }
  const outside = Math.max(0, w.from - lo) + Math.max(0, hi - w.to)
  if (!outside) return { shift: 0, outside: 0 }
  const width = w.to - w.from
  // the smallest move of the window that holds the shape (or its nearer edge, when the shape is wider than the window)
  const shift = hi - lo > width ? Math.round((lo + hi) / 2 - (w.from + w.to) / 2) : lo < w.from ? lo - w.from : hi - w.to
  return { shift, outside }
}

function finish(cs: Cand[], w: Win, o: FitOpts, limit: number, budget: number, order: (c: Cand) => number): Fit[] {
  const sorted = cs.map((c) => ({ c, k: order(c) })).sort((a, b) => a.k - b.k)
  const out: Fit[] = []
  let tried = 0
  for (const { c } of sorted) {
    if (out.length >= limit || tried >= budget) break
    tried++
    const f = fingerOf(c.notes, o.hand)
    if (!f) continue
    const { shift, outside } = shiftOf(c.lo, c.hi, w)
    out.push({ notes: c.notes, fingering: f, lo: c.lo, hi: c.hi, shift, outside, left: c.left, mud: c.mud, kind: c.kind, score: c.base + f.cost, setCost: c.setCost, shape: shapeText(c.notes) })
  }
  return out
}

/** Whether the chord can be played at all with these settings (anywhere on the neck). */
function possible(ch: ParsedChord, o: FitOpts): boolean {
  const cs = candidates(ch, o)
  const sorted = [...cs].sort((a, b) => a.base - b.base)
  for (let i = 0; i < Math.min(sorted.length, 600); i++) if (fingerOf(sorted[i].notes, o.hand)) return true
  return false
}

const VNAME: Record<VoicingKind, string> = { any: '', closed: 'a closed voicing', open: 'an open voicing', drop2: 'a drop 2 voicing', drop3: 'a drop 3 voicing' }

/** What one more string adds when it doubles a good note: the chord is fuller. Bad doublings lose it to the checks. */
const FILL = 4

/** What moving the hand one fret out of the window is worth, against how the voicing sounds and feels. */
const MOVE_COST = 3

/** Fit the chord to the window. */
export function fitChord(ch: ParsedChord, w: Win, o: FitOpts): FitResult {
  const plan = noteSets(ch, o)
  const planLeft = plan.length ? plan[0].left.filter((t) => plan.every((p) => p.left.includes(t))) : []
  const cs = candidates(ch, o)
  const inC = cs.filter((c) => shiftOf(c.lo, c.hi, w).outside === 0)
  const outC = cs.filter((c) => shiftOf(c.lo, c.hi, w).outside > 0)
  // inside: the clearest, easiest shape; a little extra for the fuller shapes
  const inside = finish(inC, w, o, 10, 500, (c) => c.base).sort((a, b) => a.score - b.score)
  // outside: the nearest first, then the best of the nearest
  const near = finish(outC, w, o, 10, 700, (c) => shiftOf(c.lo, c.hi, w).outside * 3 + c.base).sort((a, b) => a.outside * 3 + a.score - (b.outside * 3 + b.score))
  if (inside.length) {
    const b = inside[0]
    // the window is a wish, not a cage: a voicing that sounds clearly better a fret or two away wins over a poor one inside
    const better = near.find((f) => f.score + f.outside * MOVE_COST < b.score - 3)
    if (better) return { status: 'near', best: better, inside, near, tips: [], planLeft, poorInside: b }
    const fuller = near.filter((f) => f.setCost < b.setCost - 5).sort((x, y) => x.outside - y.outside || x.setCost - y.setCost || x.score - y.score)[0]
    return { status: 'fits', best: b, inside, near, tips: [], planLeft, fuller }
  }
  if (near.length) return { status: 'near', best: near[0], inside, near, tips: [], planLeft }
  // impossible: say why, and what would work
  const n = plan[0]?.set.length ?? 0
  const tips: Tip[] = []
  const tryPatch = (label: string, patch: Partial<FitOpts>) => {
    if (tips.length < 4 && possible(ch, { ...o, ...patch })) tips.push({ label, patch })
  }
  if (o.voicing !== 'any') tryPatch('Any voicing', { voicing: 'any' })
  if (o.voicing === 'closed') tryPatch('Open voicing', { voicing: 'open' })
  if (o.root === 'bass' && !ch.bass) tryPatch('Root anywhere', { root: 'free' })
  if (o.root !== 'none') tryPatch('Rootless', { root: 'none' })
  if (o.density === 'full') tryPatch('Essential notes', { density: 'essential' })
  if (o.density !== 'shell') tryPatch('Shell only', { density: 'shell' })
  if (o.maxNotes < INST.open.length) tryPatch(`Up to ${o.maxNotes + 1} notes`, { maxNotes: o.maxNotes + 1 })
  if (o.maxNotes > 2) tryPatch(`Only ${o.maxNotes - 1} notes`, { maxNotes: o.maxNotes - 1 })
  if (!o.open) tryPatch('Open strings', { open: true })
  if (o.hand === 'average') tryPatch('Large hand', { hand: 'large' })
  const what = VNAME[o.voicing]
  const bottom = ch.bass ? ` with ${ch.bass.label === 'R' ? 'the root' : ch.bass.label} in the bass` : o.root === 'bass' ? ' with the root in the bass' : o.root === 'none' ? ' without the root' : ''
  const need = o.voicing === 'drop3' ? 4 : o.voicing === 'drop2' ? 3 : 0
  const why = need && n < need
    ? `A ${o.voicing === 'drop3' ? 'drop 3' : 'drop 2'} voicing needs at least ${need} notes, and these settings give ${n}.`
    : n
    ? `No placement of these ${n} notes${what ? ` as ${what}` : ''}${bottom} rises from string to string and fits under four fingers on this bass (${INST.names.join(' ')}).`
    : 'There are no notes left to play with these settings.'
  return { status: 'impossible', best: null, inside: [], near: [], why, tips, planLeft }
}
