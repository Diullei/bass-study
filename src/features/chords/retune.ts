/**
 * The chord method is written for a five-string bass tuned B E A D G. This module moves what it writes to the bass in
 * Settings: every shape keeps its notes (the same pitches, so the same chord and the same voicing), each note goes to a
 * string the current bass has, and the shape stays as close as it can to where it was written.
 *
 * A note lower than the lowest string can reach goes up an octave: on a bass without the low B, a root at B‑3 has no
 * other place (and a high harmonic that no lower-tuned string has goes down an octave). A harmonic is kept a harmonic
 * where some string has it at that pitch, and is fretted otherwise.
 * When the shape has more notes than the bass has strings for (five notes on four strings), or a note has no place the
 * hand can reach, one note is left out: a doubled note first, then the bottom note (the loop or the thumb has the root).
 */
import { fingerings } from '../../theory/fingering'
import { INST, onInstrument, REF } from '../../theory/instrument'
import { HARM } from './voicing'

interface Cand {
  str: number
  tok: string
  fret: number
  /** Pressed by a finger (for the reach test). */
  pressed: boolean
  harm: boolean
  cost: number
}

/** The highest fret a moved note may use (the shape checker's limit). */
const MAX_FRET = 20

/** The places on the current bass that sound `midi`, the way the note was played (fretted, natural or artificial harmonic). */
function placesFor(kind: 'f' | 'h' | 'a', midi: number, refStr: number, refFret: number): Cand[] {
  const out: Cand[] = []
  const refId = REF.ids[refStr]
  INST.open.forEach((o, str) => {
    // the same string of the same name stays the cheapest choice; then the nearest place along the neck
    const same = INST.ids[str] === refId ? 0 : 0.25
    if (kind === 'h') {
      for (const h of Object.keys(HARM).map(Number)) if (o + HARM[h] === midi) out.push({ str, tok: `h${h}`, fret: h, pressed: false, harm: true, cost: same + Math.abs(h - refFret) * 0.05 })
    }
    if (kind === 'a') {
      const f = midi - 12 - o
      if (f >= 1 && f <= 12) out.push({ str, tok: `a${f}`, fret: f, pressed: true, harm: false, cost: same + Math.abs(f - refFret) * 0.3 })
    }
    const f = midi - o
    // a harmonic that has no harmonic place left is fretted: a different technique, so it costs more
    if (f >= 0 && f <= MAX_FRET) out.push({ str, tok: String(f), fret: f, pressed: f > 0, harm: false, cost: same + Math.abs(f - refFret) * 0.3 + (kind === 'f' ? 0 : 3) })
  })
  return out
}

const cache = new Map<string, string>()
onInstrument(() => cache.clear())

/** A shape of the method (B E A D G) on the current bass: the same notes, one token per string of the current bass. */
export function retuneShape(shape: string): string {
  if (INST.reference) return shape
  const hit = cache.get(shape)
  if (hit != null) return hit
  const toks = shape.split('-')
  if (toks.length !== REF.open.length) return shape
  const notes: { kind: 'f' | 'h' | 'a'; midi: number; str: number; fret: number }[] = []
  toks.forEach((t, str) => {
    if (t === 'x' || t === '') return
    const kind = t[0] === 'h' ? 'h' : t[0] === 'a' ? 'a' : 'f'
    const f = kind === 'f' ? +t : +t.slice(1)
    const midi = REF.open[str] + (kind === 'h' ? (HARM[f] ?? 12) : kind === 'a' ? f + 12 : f)
    notes.push({ kind, midi, str, fret: f })
  })
  // each note: its places, then the same an octave higher (only when the bass cannot sound it at all, it wins)
  const cands = notes.map((n) => {
    const here = placesFor(n.kind, n.midi, n.str, n.fret)
    const up = placesFor(n.kind, n.midi + 12, n.str, n.fret).map((c) => ({ ...c, cost: c.cost + 12 }))
    // a high harmonic that no string of a lower-tuned bass has: the same note an octave down
    const down = placesFor(n.kind, n.midi - 12, n.str, n.fret).map((c) => ({ ...c, cost: c.cost + 13 }))
    return [...here, ...up, ...down].sort((a, b) => a.cost - b.cost)
  })
  let best: { cost: number; pick: Cand[] } | null = null
  // what leaving a note out costs: a doubled pitch class least, then the bottom note, then any other
  const pcs = notes.map((n) => n.midi % 12)
  const dropCost = (i: number) => (pcs.filter((p) => p === pcs[i]).length > 1 ? 15 : i === 0 ? 20 : 30)
  // the notes keep their order across the strings: each one on a higher string than the one before
  const walk = (i: number, from: number, acc: Cand[], cost: number) => {
    if (best && cost >= best.cost) return
    if (i === notes.length) {
      if (acc.length < Math.min(2, notes.length)) return
      const pressed = acc.filter((c) => c.pressed && !c.harm)
      // the hand must hold the fretted notes; a harmonic shape may be played in two moves (harmonics first)
      const held = !pressed.length || fingerings(pressed.map((c) => ({ str: c.str, fret: c.fret })), 'large').length > 0
      const total = cost + (held ? 0 : 40)
      if (!best || total < best.cost) best = { cost: total, pick: [...acc] }
      return
    }
    for (const c of cands[i]) if (c.str >= from) walk(i + 1, c.str + 1, [...acc, c], cost + c.cost)
    walk(i + 1, from, acc, cost + dropCost(i))
  }
  walk(0, 0, [], 0)
  const out = INST.open.map(() => 'x')
  for (const c of (best as { pick: Cand[] } | null)?.pick ?? []) out[c.str] = c.tok
  const res = out.join('-')
  cache.set(shape, res)
  return res
}

/** A place named in the method's text (string and fret of B E A D G) on the current bass: the same note, the nearest place. */
export function retunePlace(id: string, fret: number): { str: number; fret: number } | null {
  const r = REF.ids.indexOf(id)
  if (r < 0) return null
  const midi = REF.open[r] + fret
  let best: { str: number; fret: number; c: number } | null = null
  INST.open.forEach((o, str) => {
    const f = midi - o
    if (f < 0 || f > MAX_FRET) return
    const c = Math.abs(f - fret) + (INST.ids[str] === id ? 0 : 0.5)
    if (!best || c < best.c) best = { str, fret: f, c }
  })
  return best
}

/** Five fret tokens joined by hyphens: a shape written in the method's text or tables. */
const SHAPE_IN_TEXT = /(?<![\w-])((?:x|[ha]?\d{1,2})(?:-(?:x|[ha]?\d{1,2})){4})(?![\w-])/g
/** A place in the method's text: string letter, a non-breaking hyphen, the fret (E‑8). */
const PLACE_IN_TEXT = /(?<![A-Za-z0-9♭♯‑-])([BEADG])‑(\d{1,2})(?![\d‑])/g

/** Text of the method with its shapes and places moved to the current bass. */
export function retuneText(text: string): string {
  if (INST.reference) return text
  return text
    .replace(SHAPE_IN_TEXT, (m) => retuneShape(m))
    .replace(PLACE_IN_TEXT, (m, id: string, f: string) => {
      const p = retunePlace(id, +f)
      return p ? `${INST.names[p.str]}‑${p.fret}` : m
    })
}

type Node = Record<string, unknown>

/** Write into `live` the strings of `orig`, moved to the current bass. Same shape of tree on both sides. */
function apply(live: unknown, orig: unknown) {
  if (!live || typeof live !== 'object' || !orig || typeof orig !== 'object') return
  for (const k of Object.keys(orig)) {
    const o = (orig as Node)[k]
    if (typeof o === 'string') (live as Node)[k] = retuneText(o)
    else apply((live as Node)[k], o)
  }
}

const registered: { live: unknown; orig: unknown }[] = []

/**
 * The method's content (chapters, laws, tables of shapes): kept as written, and shown on the current bass. Call once per
 * data module; the strings inside are rewritten now and each time the bass changes, always from the original text.
 */
export function onTheBass<T>(data: T): T {
  const entry = { live: data as unknown, orig: structuredClone(data) as unknown }
  registered.push(entry)
  apply(entry.live, entry.orig)
  return data
}
onInstrument(() => registered.forEach((e) => apply(e.live, e.orig)))

/** The index on the current bass of a string named in the method (by its B E A D G index), or the nearest one. */
export function refString(refIndex: number): number {
  const i = INST.ids.indexOf(REF.ids[refIndex])
  if (i >= 0) return i
  return Math.max(0, Math.min(INST.open.length - 1, INST.open.findIndex((o) => o >= REF.open[refIndex])))
}
