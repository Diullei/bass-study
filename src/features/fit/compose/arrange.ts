/**
 * The arranger: where to play every note of the piece on the neck, and how to voice each chord around it.
 *
 * The piece is cut into steps: a step starts wherever a written note or a chord symbol starts. At a step:
 *
 *   - Written notes only: every place on the neck that sounds them (one string each, four fingers can hold them).
 *   - A chord symbol starts: a voicing built AROUND the written notes. The written notes are fixed (that exact pitch);
 *     the chord's tones fill the other strings: the root low when it fits, the 3rd and the 7th wanted, colours welcome,
 *     the written note stays the top voice (it is the line), and nothing muddy down low. With no written note, the
 *     voicing is the chord alone.
 *
 * Then the whole piece is solved at once (Viterbi): each step's own cost (comfort, clarity, how well it says the chord)
 * plus the cost of moving the hand from each step to the next. The hand stays where it is when it can, and when it
 * has to move it moves where the next bars want it, not only the next note. That is the difference from fingering one
 * note at a time: a shift is placed early, at a long note or a rest, so the hard spot is already under the hand.
 */
import { parseChord, type ParsedChord, type PTone } from '../../../theory/chordParse'
import { fingerings, handReach, tipGap, tipX, type Fingering, type HandSize } from '../../../theory/fingering'
import { INST } from '../../../theory/instrument'
import { mod } from '../../../theory/notes'
import { mudOf, musicCost, type Placed } from '../fit'
import { midiOfS, type SNote, type Song } from './song'

export interface ArrOpts {
  hand: HandSize
  /** Add the chord's tones under the written notes where a chord symbol starts. */
  fill: boolean
  /** Complete the chord under every written note, not only where its symbol starts (a chord-melody). */
  every: boolean
  /**
   * Which chord notes are added: full (all that fit) · shell (root, 3rd, 7th: the jazz skeleton) ·
   * rootless (3rd, 7th and colours: the root is the bass player's own line, or the band's).
   */
  style: 'full' | 'shell' | 'rootless'
  /** The most notes at once, written ones included. */
  maxNotes: number
  /** Open strings may ring. */
  open: boolean
  /** Keep the written notes on top of the voicing (the line is the melody). */
  melodyTop: boolean
  /** The highest fret to use. */
  topFret: number
}

export interface StepNote extends Placed {
  /** The id of the written note, or null for a note the arranger added from the chord. */
  noteId: number | null
}

export interface Step {
  t: number
  /** The chord voiced here: the symbol that starts here, or (when every note is completed) the one sounding. */
  chord: ParsedChord | null
  /** The chord sounding here (started here or earlier). */
  under: string | null
  notes: StepNote[]
  fingering: Fingering | null
  /** The index finger's fret (the hand position), or null with only open strings. */
  pos: number | null
  /** Written notes no string of this bass reaches. */
  lost: number[]
  /** Frets the hand moved to get here from the step before (+ up the neck). */
  move: number
}

export interface Arrangement {
  steps: Step[]
  /** Where each written note is played. */
  where: Map<number, { str: number; fret: number }>
}

const pseudo = (m: number, ch: ParsedChord | null): PTone => {
  const pc = mod(m, 12)
  const t = ch?.tones.find((x) => x.pc === pc)
  if (t) return t
  // a written note outside the chord: a passing tone, a colour the symbol does not name
  return { num: 0, alt: 0, label: ch ? ['R', '♭9', '9', '♯9', '3', '11', '♯11', '5', '♭13', '13', '♭7', '7'][mod(pc - ch.rootPc, 12)] : '', semi: 0, pc, note: { l: 0, a: 0 }, role: 'tension', weight: 0, named: false }
}

interface Cand {
  notes: StepNote[]
  f: Fingering
  cost: number
  pos: number | null
}

/** The voicings (or places) of one step: written pitches fixed, chord tones around them. */
function stepCands(written: { id: number; m: number }[], ch: ParsedChord | null, o: ArrOpts): Cand[] {
  const OPEN = INST.open
  const S = OPEN.length
  const reach = handReach(o.hand)
  const minFret = o.open ? 0 : 1
  const W = [...written].sort((a, b) => a.m - b.m)
  const top = W.length ? W[W.length - 1].m : Infinity
  const fill = !ch || !o.fill ? [] : o.style === 'shell' ? ch.tones.filter((t) => t.role === 'root' || t.role === 'third' || t.role === 'seventh' || t.role === 'sixth' || (t.role === 'fifth' && (t.alt !== 0 || ch.tones.length <= 3))) : o.style === 'rootless' ? ch.tones.filter((t) => t.role !== 'root') : ch.tones
  const bassPc = ch ? (ch.bass?.pc ?? ch.rootPc) : null
  const max = Math.max(W.length, Math.min(o.maxNotes, S))
  const raw: { notes: StepNote[]; base: number }[] = []
  const acc: StepNote[] = []
  const usedW = new Array(W.length).fill(false)
  const usedT = new Map<number, number>()
  const walk = (str: number, last: number, lo: number, hi: number, nW: number) => {
    if (str === S) {
      if (nW < W.length || !acc.length) return
      if (ch && !W.length && acc.length < 2) return
      raw.push({ notes: acc.slice(), base: scoreShape(acc, ch, W.length, o.style) })
      return
    }
    if (S - str < W.length - nW) return
    walk(str + 1, last, lo, hi, nW)
    if (acc.length >= max) return
    const tryFret = (f: number, add: () => StepNote, isW: number) => {
      const m = OPEN[str] + f
      if (m <= last || f < minFret || f > o.topFret) return
      let nlo = lo
      let nhi = hi
      if (f > 0) {
        nlo = Math.min(lo, f)
        nhi = Math.max(hi, f)
        if (tipGap(nlo, nhi) > reach) return
      }
      acc.push(add())
      walk(str + 1, m, nlo, nhi, nW + (isW >= 0 ? 1 : 0))
      acc.pop()
    }
    // a written note: its exact pitch, in order (the lowest written note goes on the lowest string used for one)
    const nextW = usedW.indexOf(false)
    if (nextW >= 0) {
      const w = W[nextW]
      const f = w.m - OPEN[str]
      usedW[nextW] = true
      tryFret(f, () => ({ str, fret: f, midi: w.m, tone: pseudo(w.m, ch), noteId: w.id }), nextW)
      usedW[nextW] = false
    }
    // a chord tone, below the line when the line stays on top
    if (fill.length && acc.length + (W.length - usedW.filter(Boolean).length) < max) {
      for (const t of fill) {
        const n = usedT.get(t.pc) ?? 0
        const doubles = t.role === 'root' || (t.role === 'fifth' && t.alt === 0)
        if (n >= (doubles ? 2 : 1)) continue
        if (W.some((w) => mod(w.m, 12) === t.pc) && !doubles) continue
        // the lowest note of a voicing is the root (or the slash bass) when the chord is filled from nothing
        if (!acc.length && bassPc != null && t.pc !== bassPc && o.style !== 'rootless') continue
        for (let f = minFret; f <= o.topFret; f++) {
          const m = OPEN[str] + f
          if (mod(m, 12) !== t.pc) continue
          if (o.melodyTop && m >= top) continue
          usedT.set(t.pc, n + 1)
          tryFret(f, () => ({ str, fret: f, midi: m, tone: t, noteId: null }), -1)
          usedT.set(t.pc, n)
        }
      }
    }
  }
  walk(0, -1, Infinity, -Infinity, 0)
  raw.sort((a, b) => a.base - b.base)
  const out: Cand[] = []
  for (const r of raw) {
    if (out.length >= 36) break
    const all = fingerings(r.notes.map((n) => ({ str: n.str, fret: n.fret })), o.hand)
    if (!all.length) continue
    const fretted = r.notes.filter((n) => n.fret > 0)
    // the same notes under other fingers are the same sound with the hand in another place: the best fingering of each
    // hand position is kept, so a note can be taken by the finger that is already there instead of moving the hand
    const seenPos = new Set<number>()
    for (const f of all) {
      if (seenPos.has(f.pos) || seenPos.size >= (r.notes.length === 1 ? 4 : 2)) continue
      seenPos.add(f.pos)
      out.push({ notes: r.notes, f, cost: r.base + f.cost, pos: fretted.length ? f.pos : null })
    }
  }
  return out
}

const candMemo = new Map<string, Cand[]>()
/** The same notes under the same chord come back many times in a piece: searched once. */
function memoCands(written: { id: number; m: number }[], ch: ParsedChord | null, o: ArrOpts): Cand[] {
  const W = [...written].sort((a, b) => a.m - b.m)
  const k = [keyOf(o), ch?.symbol ?? '', W.map((w) => w.m).join(',')].join('|')
  let c = candMemo.get(k)
  if (!c) {
    c = stepCands(W.map((w, i) => ({ id: i, m: w.m })), ch, o)
    if (candMemo.size > 4000) candMemo.clear()
    candMemo.set(k, c)
  }
  // the search numbered the written notes 0, 1, …: give them their real ids
  return c.map((x) => ({ ...x, notes: x.notes.map((n) => (n.noteId == null ? n : { ...n, noteId: W[n.noteId].id })) }))
}

/** How well one shape says its chord, and how clear it sounds. Lower is better. */
function scoreShape(notes: StepNote[], ch: ParsedChord | null, nWritten: number, style: ArrOpts['style'] = 'full'): number {
  let c = 0
  // high on the neck costs a little (the heel), low muddy pairs cost more
  for (const n of notes) if (n.fret > 15) c += (n.fret - 15) * 0.25
  c += mudOf(notes) * 0.9
  if (ch) {
    const pcs = new Set(notes.map((n) => mod(n.midi, 12)))
    // the chord must be heard: its 3rd and 7th first, then the named colours, then the root; a filled voicing is fuller
    for (const t of ch.tones) {
      if (pcs.has(t.pc)) continue
      if (style === 'rootless' && t.role === 'root') continue
      if (style === 'shell' && t.role === 'tension') continue
      c += t.weight >= 9 ? 5 : t.weight >= 6 ? 2.5 : t.role === 'root' ? 2.5 : 0.4
    }
    const low = notes[0]
    if (style === 'rootless') c += 0
    else if (ch.bass) c += mod(low.midi, 12) === ch.bass.pc ? 0 : 4
    else if (low.tone.role !== 'root') c += notes.length - nWritten > 0 ? 3 : 1
    c += musicCost(notes, ch, { root: 'bass' }) * 0.5
    // each added note is worth having, until the hand is full
    c -= Math.min(3, notes.length - nWritten) * 1.2
  }
  return c
}

/** What moving the hand costs: its travel along the neck in mid-neck frets, and a little for any move at all. */
function moveCost(a: Cand, b: Cand): number {
  if (a.pos == null || b.pos == null) return 0
  if (a.pos === b.pos) return 0
  return Math.abs(tipX(a.pos) - tipX(b.pos)) / 33 + 0.6
}

const keyOf = (o: ArrOpts) => [o.hand, o.fill, o.every, o.style, o.maxNotes, o.open, o.melodyTop, o.topFret, INST.key].join('|')
const cache = new Map<string, Arrangement>()

/** Arrange the whole piece. */
export function arrange(song: Song, O: ArrOpts): Arrangement {
  const k = keyOf(O) + '|' + JSON.stringify([song.notes.map((n) => [n.t, n.d, midiOfS(n), n.id]), song.chords.map((c) => [c.t, c.sym])])
  const hit = cache.get(k)
  if (hit) return hit
  const times = [...new Set([...song.notes.map((n) => n.t), ...song.chords.map((c) => c.t)])].sort((a, b) => a - b)
  const chordsAt = new Map(song.chords.map((c) => [c.t, c]))
  const parsed = new Map<string, ParsedChord | null>()
  const read = (sym: string) => {
    if (!parsed.has(sym)) {
      const r = parseChord(sym)
      parsed.set(sym, r.ok ? r.chord : null)
    }
    return parsed.get(sym)!
  }
  const raw = times.map((t) => {
    const startC = chordsAt.get(t)
    let under: string | null = null
    for (const c of song.chords) if (c.t <= t) under = c.sym
    const written = song.notes.filter((n: SNote) => n.t === t).map((n) => ({ id: n.id, m: midiOfS(n) }))
    // three or more notes written together are a voicing the composer made by hand: it is played as written, nothing is added
    const o = written.length >= 3 ? { ...O, fill: false } : O
    const ch = startC ? read(startC.sym) : o.every && o.fill && under && written.length ? read(under) : null
    // a note no string reaches is left out of the search, and reported
    const lo = INST.open[0] + (o.open ? 0 : 1)
    const hi = INST.open[INST.open.length - 1] + o.topFret
    const lost = written.filter((w) => w.m < lo || w.m > hi)
    const ok = written.filter((w) => !lost.includes(w))
    let cands = memoCands(ok, ch, o)
    // "the line on top" is a wish: when the line is too low for the chord to go under it, the chord's notes may go
    // above it, at a price that a missing 3rd or 7th outweighs
    if (ch && o.fill && o.melodyTop && ok.length) {
      const seen = new Set(cands.map((c) => c.notes.map((n) => `${n.str}:${n.fret}`).join() + '|' + c.pos))
      const above = memoCands(ok, ch, { ...o, melodyTop: false }).filter((c) => !seen.has(c.notes.map((n) => `${n.str}:${n.fret}`).join() + '|' + c.pos))
      cands = [...cands, ...above.map((c) => ({ ...c, cost: c.cost + 3 }))].sort((a, b) => a.cost - b.cost).slice(0, 40)
    }
    if (!cands.length && ch) cands = memoCands(ok, null, o).map((c) => ({ ...c, cost: c.cost + 8 }))
    // two written notes no hand holds together: play the lower one, report the other
    if (!cands.length && ok.length > 1) cands = memoCands(ok.slice(0, 1), ch, o).map((c) => ({ ...c, cost: c.cost + 10 }))
    return { t, ch, under, lost: lost.map((w) => w.id), cands }
  })
  // Viterbi over the steps that have something to play
  const live = raw.filter((r) => r.cands.length)
  const pick: number[] = []
  if (live.length) {
    let cost = live[0].cands.map((c) => c.cost)
    const back: number[][] = []
    for (let i = 1; i < live.length; i++) {
      const prev = live[i - 1].cands
      const row: number[] = []
      cost = live[i].cands.map((c) => {
        let m = Infinity
        let arg = 0
        prev.forEach((p, j) => {
          const v = cost[j] + moveCost(p, c) * 2.2 + c.cost
          if (v < m) (m = v), (arg = j)
        })
        row.push(arg)
        return m
      })
      back.push(row)
    }
    let j = cost.indexOf(Math.min(...cost))
    pick.unshift(j)
    for (let i = back.length - 1; i >= 0; i--) pick.unshift((j = back[i][j]))
  }
  const where = new Map<number, { str: number; fret: number }>()
  let li = 0
  let lastPos: number | null = null
  const steps: Step[] = raw.map((r) => {
    if (!r.cands.length) return { t: r.t, chord: r.ch, under: r.under, notes: [], fingering: null, pos: null, lost: r.lost, move: 0 }
    const c = r.cands[pick[li++]]
    c.notes.forEach((n) => n.noteId != null && where.set(n.noteId, { str: n.str, fret: n.fret }))
    const move = c.pos != null && lastPos != null ? c.pos - lastPos : 0
    if (c.pos != null) lastPos = c.pos
    return { t: r.t, chord: r.ch, under: r.under, notes: c.notes, fingering: c.f, pos: c.pos, lost: r.lost, move }
  })
  if (cache.size > 30) cache.clear()
  const out = { steps, where }
  cache.set(k, out)
  return out
}

/** The step sounding at tick t: the last one that starts at or before it. */
export function stepAt(a: Arrangement, t: number): number {
  let k = -1
  a.steps.forEach((s, i) => {
    if (s.t <= t) k = i
  })
  return k
}
