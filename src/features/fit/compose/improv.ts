/**
 * A solo written over the chords: an improvisation on paper, to play, to study and to change.
 *
 * The line is built the way improvisers are taught to build one, in three layers:
 *
 *   1. TARGETS. On the strong places (where a chord starts, the first note of a bar, the middle of a bar) the line lands
 *      on a note that says the chord: its 3rd or its 7th first, a colour for a lyrical line, the blue notes for a blues
 *      one. Each target is the candidate nearest to where the shape of the solo wants to be (its contour over the whole
 *      stretch: an arch, a rise, a fall, a wave) and to the target before it, so the targets themselves make a line.
 *   2. RHYTHM. Each beat takes a figure from the vocabulary of the style (eighth-note lines for bebop, triplets and
 *      space for the blues, the syncopated long–short of bossa, long notes for a lyrical line), weighted by how busy
 *      and how spacious the line is asked to be. A rhythm heard once comes back: the bars of a phrase reuse the
 *      rhythm, and the ups and downs, of the bar that opened it. That is what makes it a solo and not a scale.
 *   3. THE WAY BETWEEN TARGETS. From one target to the next the line goes by the notes of the chord's own scale (the
 *      one the harmony desk names, chosen from the chord, the key and where the chord goes), by its arpeggio, or by a
 *      leap; and it ARRIVES by an approach note: a half step from below, a scale step from above, or an enclosure
 *      (the note above, then the note below, then the target). A dominant may step outside (a half step up) and come
 *      back in before it resolves.
 *
 * Everything is on the bass: inside the register asked for and the range of the strings. Wide leaps are allowed when
 * asked for; the arranger then finds where the hand goes.
 */
import { parseChord, type ParsedChord } from '../../../theory/chordParse'
import { INST } from '../../../theory/instrument'
import { mod } from '../../../theory/notes'
import { improvOver } from './harmony'
import { barTicks, beatTicks, cleanSong, keyOf, noteName, spellMidi, type SChord, type SNote, type Song } from './song'
import { keyHome } from './suggest'

export type SoloStyle = 'bebop' | 'blues' | 'bossa' | 'lyrical' | 'modal'
export type SoloRegister = 'low' | 'mid' | 'high' | 'wide'
export type SoloContour = 'arch' | 'rise' | 'fall' | 'wave' | 'free'

export interface SoloOpts {
  style: SoloStyle
  /** 1 sparse · 2 medium · 3 busy. */
  density: 1 | 2 | 3
  register: SoloRegister
  contour: SoloContour
  /** 0 by step … 1 wide leaps. */
  leaps: number
  /** 0 the scale only … 1 many chromatic approach notes and enclosures. */
  chromatic: number
  /** 0 no rests … 1 a lot of air. */
  space: number
  /** 0 every bar new … 1 the opening idea comes back in every phrase. */
  motif: number
  /** 0 inside the chord … 1 side-slips and altered notes on the dominants. */
  outside: number
  /** Another number, another take. */
  seed: number
}

export const DEFAULT_SOLO: SoloOpts = { style: 'bebop', density: 2, register: 'mid', contour: 'arch', leaps: 0.3, chromatic: 0.5, space: 0.3, motif: 0.6, outside: 0.1, seed: 1 }

export const SOLO_STYLES: { id: SoloStyle; name: string; say: string }[] = [
  { id: 'bebop', name: 'Bebop', say: 'Eighth-note lines that aim at the 3rds and 7ths, with chromatic approach notes and enclosures.' },
  { id: 'blues', name: 'Blues', say: 'The blues scale of the key over every chord, triplets, bends of rhythm and a lot of space.' },
  { id: 'bossa', name: 'Bossa', say: 'Long–short syncopation, colours held (9ths, 13ths), few notes, the line floats over the bar line.' },
  { id: 'lyrical', name: 'Lyrical', say: 'Long notes on the colours of each chord, moving by step: a melody more than a run.' },
  { id: 'modal', name: 'Modal', say: 'The scale more than the chord: fourths, pentatonic shapes, the same idea moved up and down.' },
]

/** A small seeded generator: the same settings and seed always give the same solo. */
function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function pick<T>(r: () => number, xs: [T, number][]): T {
  const total = xs.reduce((a, x) => a + Math.max(0, x[1]), 0)
  let v = r() * total
  for (const [x, w] of xs) if ((v -= Math.max(0, w)) <= 0) return x
  return xs[xs.length - 1][0]
}

/** Rhythm figures: lengths in ticks, a negative length is a rest. `beats`: how many beats the figure takes. */
interface Fig {
  d: number[]
  beats: 1 | 2
}
const F = {
  q: { d: [12], beats: 1 } as Fig,
  ee: { d: [6, 6], beats: 1 } as Fig,
  re: { d: [-6, 6], beats: 1 } as Fig,
  er: { d: [6, -6], beats: 1 } as Fig,
  see: { d: [3, 3, 6], beats: 1 } as Fig,
  ees: { d: [6, 3, 3], beats: 1 } as Fig,
  ssss: { d: [3, 3, 3, 3], beats: 1 } as Fig,
  trip: { d: [4, 4, 4], beats: 1 } as Fig,
  r: { d: [-12], beats: 1 } as Fig,
  h: { d: [24], beats: 2 } as Fig,
  dqe: { d: [18, 6], beats: 2 } as Fig,
  eqe: { d: [6, 12, 6], beats: 2 } as Fig,
  rqe: { d: [-6, 12, 6], beats: 2 } as Fig,
}
/** The figures of a style, with how often each comes at sparse / medium / busy. */
const VOCAB: Record<SoloStyle, [Fig, number, number, number][]> = {
  bebop: [[F.ee, 3, 7, 6], [F.q, 3, 2, 0.5], [F.re, 2, 2, 1], [F.trip, 0, 1, 2], [F.see, 0, 1, 2], [F.ees, 0, 1, 2], [F.ssss, 0, 0, 1.5], [F.r, 2, 1, 0.3], [F.h, 1.5, 0.3, 0], [F.eqe, 1, 1, 0.5]],
  blues: [[F.ee, 2, 4, 5], [F.q, 3, 3, 1], [F.trip, 1, 3, 4], [F.re, 2, 2, 1], [F.dqe, 2, 1.5, 0.5], [F.r, 3, 2, 1], [F.h, 2, 1, 0], [F.see, 0, 0.5, 1.5]],
  bossa: [[F.dqe, 4, 4, 2], [F.eqe, 3, 4, 4], [F.rqe, 2, 2, 2], [F.q, 3, 2, 1], [F.ee, 1, 2, 4], [F.h, 3, 1.5, 0.5], [F.r, 2, 1, 0.5], [F.re, 1, 1.5, 2]],
  lyrical: [[F.h, 5, 3, 1], [F.q, 4, 4, 3], [F.dqe, 3, 3, 2], [F.ee, 0.5, 1.5, 3], [F.r, 2, 1.5, 1], [F.eqe, 1, 1.5, 2]],
  modal: [[F.q, 3, 3, 1.5], [F.ee, 2, 4, 5], [F.h, 3, 1.5, 0.5], [F.dqe, 2, 2, 1], [F.ssss, 0, 0.5, 2], [F.see, 0, 1, 1.5], [F.r, 2, 1.5, 1], [F.eqe, 1, 1.5, 1.5]],
}
/** Compound meters (6/8, 9/8, 12/8): the beat is a dotted quarter. */
const COMPOUND: [number[], number, number, number][] = [[[18], 4, 2, 1], [[6, 6, 6], 1, 4, 6], [[12, 6], 3, 3, 2], [[6, 12], 1, 2, 2], [[-6, 6, 6], 1, 1.5, 1.5], [[-18], 2, 1, 0.3]]

interface Ev {
  /** Absolute tick. */
  t: number
  d: number
  bar: number
  /** A place where the line must say the chord. */
  target: boolean
  chord: Ctx | null
}
interface Ctx {
  sym: string
  ch: ParsedChord
  /** The scale of the chord here (pitch classes), from the harmony desk. */
  scale: number[]
  tones: number[]
  guides: number[]
  colours: number[]
  dom: boolean
}

/**
 * Write a solo into the bars [fromBar, toBar). The notes already there are replaced.
 * Returns the new piece and what the line does, in words.
 */
export function writeSolo(song: Song, fromBar: number, toBar: number, o: SoloOpts): { song: Song; say: string[]; why?: string } {
  const BT = barTicks(song)
  const L = beatTicks(song)
  const beats = Math.round(BT / L)
  const K = keyOf(song.key)
  const r = rng(o.seed * 7919 + fromBar * 31 + toBar)
  const cs = [...song.chords].sort((a, b) => a.t - b.t)
  if (!cs.length) return { song, say: [], why: 'Write the chords first: the solo is built on them.' }
  const { major, minor } = keyHome(song.key)
  const tonic = minor ? mod(major + 9, 12) : major
  const blues = [0, 3, 5, 6, 7, 10].map((x) => mod(tonic + x, 12))

  // ── the harmony under every moment ──
  const cache = new Map<string, Ctx | null>()
  const ctxAt = (t: number): Ctx | null => {
    let cur: SChord | null = null
    let next: SChord | null = null
    for (const c of cs) {
      if (c.t <= t) cur = c
      else if (!next) next = c
    }
    if (!cur) cur = cs[0]
    const k = cur.sym + '>' + (next?.sym ?? '')
    if (!cache.has(k)) {
      const p = parseChord(cur.sym)
      if (!p.ok) cache.set(k, null)
      else {
        const im = improvOver(song, cur.sym, next?.sym ?? null)
        const tones = p.chord.tones.filter((x) => x.role !== 'tension').map((x) => x.pc)
        const scale = im?.scale ? im.scale.notes.map((n) => n.pc) : [...new Set([...p.chord.tones.map((x) => x.pc), ...K.nat.map((n) => mod([0, 2, 4, 5, 7, 9, 11][n.l] + n.a, 12))])]
        const guides = p.chord.tones.filter((x) => x.role === 'third' || x.role === 'seventh' || x.role === 'sixth').map((x) => x.pc)
        const colours = im?.scale ? im.scale.notes.filter((n) => n.role === 'colour').map((n) => n.pc) : p.chord.tones.filter((x) => x.role === 'tension').map((x) => x.pc)
        const sev = p.chord.tones.find((x) => x.role === 'seventh')
        const third = p.chord.tones.find((x) => x.role === 'third')
        cache.set(k, { sym: p.chord.symbol, ch: p.chord, scale, tones, guides: guides.length ? guides : tones, colours, dom: sev?.alt === -1 && third?.alt === 0 })
      }
    }
    return cache.get(k) ?? null
  }

  // ── the register ──
  const floor = INST.open[0] + 1
  const ceil = INST.open[INST.open.length - 1] + 22
  const [lo0, hi0] = o.register === 'low' ? [floor, 50] : o.register === 'mid' ? [38, 58] : o.register === 'high' ? [45, 67] : [floor + 2, 67]
  const lo = Math.max(floor, lo0)
  const hi = Math.min(ceil, hi0)
  const nBars = toBar - fromBar
  const start = fromBar * BT
  const shape = (x: number) => {
    switch (o.contour) {
      case 'rise':
        return 0.2 + 0.65 * x
      case 'fall':
        return 0.85 - 0.65 * x
      case 'wave':
        return 0.5 + 0.32 * Math.sin(x * Math.PI * 2 * Math.max(1, Math.round(nBars / 4)))
      case 'free':
        return 0.5 + 0.35 * Math.sin(x * 7.3 + o.seed) * Math.cos(x * 3.1 + o.seed * 0.7)
      default:
        return 0.3 + 0.55 * Math.sin(x * Math.PI)
    }
  }

  // ── rhythm: bar by bar, a phrase reuses the rhythm of the bar that opened it ──
  const table = VOCAB[o.style]
  const col = o.density
  const restW = 0.3 + 2.2 * o.space
  const figure = (beat: number): number[] => {
    if (L !== 12) {
      return pick(r, COMPOUND.map((x) => [x[0], x[col] * (x[0][0] < 0 ? restW : 1)] as [number[], number])).map((d) => (d / 18) * L)
    }
    const opts = table.filter((x) => x[0].beats === 1 || (beat % 2 === 0 && beat + 1 < beats)).map((x) => [x[0], x[col] * (x[0].d.some((d) => d < 0) ? restW : 1)] as [Fig, number])
    return pick(r, opts).d
  }
  const barRhythm = (): number[] => {
    const out: number[] = []
    let used = 0
    let beat = 0
    while (used < BT) {
      const f = figure(beat)
      const len = f.reduce((a, d) => a + Math.abs(d), 0)
      if (used + len > BT) {
        out.push(BT - used)
        break
      }
      out.push(...f)
      used += len
      beat = Math.round(used / L)
    }
    return out
  }
  const rhythms: number[][] = []
  const reused: number[] = []
  /** A bar that answers another: the bar it takes its rhythm and its ups and downs from. */
  const answers = new Map<number, number>()
  for (let b = 0; b < nBars; b++) {
    const opener = b - (b % 4)
    // the second and fourth bars of a phrase answer the bar before; the third may answer the first
    if (b > opener && r() < o.motif * (b % 2 === 1 ? 0.9 : 0.55)) {
      const src = b % 2 === 1 ? b - 1 : opener
      rhythms.push(rhythms[src])
      reused.push(fromBar + b + 1)
      answers.set(fromBar + b, fromBar + src)
    } else rhythms.push(barRhythm())
  }
  // the stretch ends on a long note: two pick-up eighths, then the rest of the bar held
  const WRITABLE = [48, 36, 24, 18, 12, 9, 8, 6, 4, 3]
  if (nBars > 1 && L === 12 && WRITABLE.includes(BT - 12)) {
    rhythms[nBars - 1] = o.style === 'lyrical' || o.density === 1 ? (WRITABLE.includes(BT) ? [BT] : [12, BT - 12]) : [6, 6, BT - 12]
    answers.delete(toBar - 1)
  }
  const evs: Ev[] = []
  rhythms.forEach((rh, b) => {
    let t = (fromBar + b) * BT
    for (const d of rh) {
      if (d > 0) evs.push({ t, d, bar: fromBar + b, target: false, chord: ctxAt(t) })
      t += Math.abs(d)
    }
  })
  if (!evs.length) return { song, say: [], why: 'These settings leave no notes: ask for less space.' }

  // ── targets: the first note of each bar, of each chord, and of the second half of a bar ──
  let lastBar = -1
  let lastChord = ''
  let lastHalf = -1
  for (const e of evs) {
    const half = Math.floor(((e.t % BT) / BT) * 2) + e.bar * 2
    const newChord = !!e.chord && e.chord.sym !== lastChord
    if (e.bar !== lastBar || newChord || (half !== lastHalf && e.d >= 6 && o.density < 3)) e.target = true
    lastBar = e.bar
    lastHalf = half
    if (e.chord) lastChord = e.chord.sym
  }
  evs[evs.length - 1].target = true

  // ── pitches ──
  const nearest = (pcs: number[], want: number, not?: number) => {
    let best = -1
    for (let m = lo; m <= hi; m++) if (pcs.includes(mod(m, 12)) && m !== not && (best < 0 || Math.abs(m - want) < Math.abs(best - want))) best = m
    return best < 0 ? Math.max(lo, Math.min(hi, Math.round(want))) : best
  }
  const stepFrom = (pcs: number[], p: number, dir: number) => {
    for (let m = p + dir; m >= lo - 12 && m <= hi + 12; m += dir) if (pcs.includes(mod(m, 12))) return m
    return p + dir
  }
  const fit = (m: number) => {
    while (m > hi) m -= 12
    while (m < lo) m += 12
    return m
  }
  const targetPcs = (c: Ctx | null, last: boolean) => {
    if (!c) return blues
    if (last) return [c.ch.rootPc, ...c.guides.slice(0, 1)]
    if (o.style === 'lyrical' || o.style === 'bossa') return [...c.guides, ...c.colours]
    if (o.style === 'blues') return [...c.guides, ...c.tones.filter((p) => blues.includes(p))]
    if (o.style === 'modal') return [...c.tones, ...c.colours]
    return c.guides
  }
  const total = Math.max(1, nBars * BT)
  const pitch: number[] = new Array(evs.length).fill(0)
  let prevT = -1
  evs.forEach((e, i) => {
    if (!e.target) return
    const want = lo + (hi - lo) * shape((e.t - start) / total)
    const pcs = targetPcs(e.chord, i === evs.length - 1)
    let best = -1
    let bestCost = Infinity
    for (let m = lo; m <= hi; m++) {
      if (!pcs.includes(mod(m, 12))) continue
      const c = Math.abs(m - want) + (prevT >= 0 ? Math.abs(m - prevT) * 0.35 + (m === prevT ? 3 : 0) : 0) + r() * 1.5
      if (c < bestCost) (bestCost = c), (best = m)
    }
    pitch[i] = best < 0 ? nearest(pcs, want) : best
    prevT = pitch[i]
  })

  // the way between: each run of notes from one target to the next
  let chromatics = 0
  let enclosures = 0
  let outsideN = 0
  let leapsN = 0
  const dirs = new Map<number, number[]>()
  let i = 0
  while (i < evs.length) {
    if (!evs[i].target) {
      i++
      continue
    }
    let j = i + 1
    while (j < evs.length && !evs[j].target) j++
    if (j >= evs.length) break
    const goal = pitch[j]
    let p = pitch[i]
    const n = j - i - 1
    // the ups and downs of this bar, kept so that a bar that answers it can move the same way
    const bar = evs[i].bar
    const copyFrom = answers.has(bar) ? dirs.get(answers.get(bar)!) : undefined
    const mine: number[] = []
    for (let k = 1; k <= n; k++) {
      const e = evs[i + k]
      const c = e.chord
      const left = n - k + 1
      const scale = !c ? blues : o.style === 'blues' && r() < 0.65 ? blues : c.scale
      let m: number
      if (left === 1) {
        // the note that arrives: a half step from below, a scale step from above, or the far side of an enclosure
        const chrom = r() < o.chromatic * (o.style === 'bebop' ? 1 : o.style === 'blues' ? 0.8 : 0.45)
        const fromAbove = p > goal || (p === goal && r() < 0.5)
        m = chrom ? goal + (fromAbove ? 1 : -1) : stepFrom(scale, goal, fromAbove ? 1 : -1)
        if (chrom) chromatics++
      } else if (left === 2 && n >= 2 && r() < o.chromatic * (o.style === 'bebop' ? 0.6 : 0.25)) {
        // an enclosure: the scale note above the target now, the half step below it next
        m = stepFrom(scale, goal, 1)
        pitch[i + k] = fit(m)
        pitch[i + k + 1] = fit(goal - 1)
        mine.push(1, -1)
        p = pitch[i + k + 1]
        enclosures++
        chromatics++
        k++
        continue
      } else {
        const gap = goal - p
        const want = copyFrom?.[mine.length] ?? (Math.abs(gap) > left * 3 ? Math.sign(gap) : Math.abs(gap) < left ? (r() < 0.5 ? 1 : -1) : Math.sign(gap) || (r() < 0.5 ? 1 : -1))
        const dir = want || 1
        const move = pick(r, [
          ['step', 1.6 - o.leaps * 0.6],
          ['arp', 0.5 + o.leaps + (o.style === 'bebop' ? 0.4 : 0)],
          ['leap', o.leaps * (o.style === 'modal' ? 1.4 : 0.9)],
          ['out', c?.dom ? o.outside * 0.9 : o.outside * 0.2],
        ] as [string, number][])
        if (move === 'step') m = stepFrom(scale, p, dir)
        else if (move === 'arp') m = stepFrom(c ? c.tones : scale, p, dir)
        else if (move === 'leap') {
          // a fourth to an octave, onto a chord tone (fourths for a modal line)
          const jump = o.style === 'modal' ? 5 : 5 + Math.floor(r() * 8)
          m = nearest(o.style === 'modal' ? scale : (c?.tones ?? scale), p + dir * jump, p)
          leapsN++
        } else {
          // outside: the scale a half step up, to be pulled back in by the next note
          m = stepFrom(scale.map((x) => mod(x + 1, 12)), p, dir)
          outsideN++
        }
        if (m === p) m = stepFrom(scale, p, dir)
        mine.push(Math.sign(m - p) || dir)
      }
      m = fit(m)
      pitch[i + k] = m
      p = m
    }
    if (!dirs.has(bar)) dirs.set(bar, mine)
    i = j
  }
  // notes after the last target of a run that was cut short
  for (let k = 0; k < evs.length; k++) if (!pitch[k]) pitch[k] = nearest(evs[k].chord?.scale ?? blues, k ? pitch[k - 1] : (lo + hi) / 2)

  // ── on paper ──
  let id = Math.max(0, ...song.notes.map((n) => n.id), ...song.chords.map((c) => c.id)) + 1
  const WR = WRITABLE
  const fresh: SNote[] = evs.map((e, k) => {
    const m = pitch[k]
    const tone = e.chord?.ch.tones.find((x) => x.pc === mod(m, 12))
    const sp = tone ? { n: tone.note, o: Math.round((m - [0, 2, 4, 5, 7, 9, 11][tone.note.l] - tone.note.a) / 12) - 1 } : spellMidi(m, K, k && m < pitch[k - 1] ? 'down' : 'up')
    return { id: id++, t: e.t, d: WR.find((w) => w <= e.d) ?? 3, ...sp }
  })
  const keep = song.notes.filter((n) => n.t < fromBar * BT || n.t >= toBar * BT)
  const firstT = evs.filter((e) => e.target).slice(0, 4)
  const say = [
    `${SOLO_STYLES.find((x) => x.id === o.style)!.name}, ${fresh.length} notes in ${nBars} bar${nBars > 1 ? 's' : ''}, from ${noteName(spellMidi(Math.min(...pitch), K))} to ${noteName(spellMidi(Math.max(...pitch), K))}: ${o.contour === 'free' ? 'a free shape' : `the shape of ${o.contour === 'arch' ? 'an arch' : o.contour === 'wave' ? 'a wave' : o.contour === 'rise' ? 'a rise' : 'a fall'}`}.`,
    `It lands on ${firstT.map((e) => { const k = evs.indexOf(e); const t = e.chord?.ch.tones.find((x) => x.pc === mod(pitch[k], 12)); return `${t ? t.label : 'a colour'} of ${e.chord?.sym ?? 'the key'}` }).join(', ')}${evs.filter((e) => e.target).length > 4 ? ' …' : ''}: the notes that say each chord, on the strong places.`,
    chromatics || enclosures ? `${chromatics} chromatic approach note${chromatics === 1 ? '' : 's'}${enclosures ? `, ${enclosures} enclosure${enclosures === 1 ? '' : 's'} (the note above, the note below, then the target)` : ''}.` : 'It arrives on each target by a step of the scale.',
    reused.length ? `The rhythm and the direction of the opening bar come back in bar${reused.length > 1 ? 's' : ''} ${reused.join(', ')}.` : 'Every bar has its own rhythm.',
    ...(leapsN ? [`${leapsN} leap${leapsN > 1 ? 's' : ''} of a fourth or more.`] : []),
    ...(outsideN ? [`${outsideN} note${outsideN > 1 ? 's' : ''} outside the scale (a half step up), resolved by the next note.`] : []),
  ]
  return { song: cleanSong({ ...song, notes: [...keep, ...fresh] }), say }
}

// ───────────── a melody already on the page, varied ─────────────

export interface VaryOpts {
  /** 0 almost as written … 1 freely embellished. */
  amount: number
  seed: number
}

/**
 * Vary the melody written in the bars [fromBar, toBar): the way a player states a tune the second time.
 * The melody stays the frame: every note that starts a bar, lands on a strong beat or is held long keeps its pitch
 * and its place. Around those notes:
 *   - a long note is cut short and the time it leaves is filled with a short run that leads to the next melody note
 *     (scale steps of the chord's own scale, the last one a half step or a step from the target);
 *   - a quarter note becomes two eighths: the note, then a passing tone towards the next one (or a neighbour when the
 *     next note is the same);
 *   - a note comes an eighth early (an anticipation), taking the time from the note before.
 * Notes sounding together (written voicings) are left as they are. Returns the new piece and what was done.
 */
export function varyMelody(song: Song, fromBar: number, toBar: number, o: VaryOpts): { song: Song; say: string[]; why?: string } {
  const BT = barTicks(song)
  const L = beatTicks(song)
  const K = keyOf(song.key)
  const r = rng(o.seed * 104729 + fromBar * 17 + toBar)
  const from = fromBar * BT
  const to = toBar * BT
  const inside = song.notes.filter((n) => n.t >= from && n.t < to)
  if (!inside.length) return { song, say: [], why: 'There is no melody in these bars yet: write it first, then vary it.' }
  const midi = (n: SNote) => 12 * (n.o + 1) + [0, 2, 4, 5, 7, 9, 11][n.n.l] + n.n.a
  // the line: the top note of each moment; the notes under it (written voicings) are not touched
  const byT = new Map<number, SNote[]>()
  for (const n of inside) byT.set(n.t, [...(byT.get(n.t) ?? []), n])
  const line = [...byT.values()].map((g) => g.sort((a, b) => midi(b) - midi(a))[0]).sort((a, b) => a.t - b.t)
  const under = inside.filter((n) => !line.includes(n))
  const cs = [...song.chords].sort((a, b) => a.t - b.t)
  const scaleAt = (t: number): number[] => {
    let cur: SChord | null = null
    let next: SChord | null = null
    for (const c of cs) {
      if (c.t <= t) cur = c
      else if (!next) next = c
    }
    const im = cur ? improvOver(song, cur.sym, next?.sym ?? null) : null
    return im?.scale ? im.scale.notes.map((n) => n.pc) : K.nat.map((n) => mod([0, 2, 4, 5, 7, 9, 11][n.l] + n.a, 12))
  }
  const step = (pcs: number[], p: number, dir: number) => {
    for (let m = p + dir; Math.abs(m - p) < 13; m += dir) if (pcs.includes(mod(m, 12))) return m
    return p + dir
  }
  const out: { t: number; d: number; m: number; keep?: SNote }[] = []
  let fills = 0
  let passing = 0
  let early = 0
  const after = song.notes.filter((n) => n.t >= to).sort((a, b) => a.t - b.t)[0]
  line.forEach((n, i) => {
    const next = line[i + 1] ?? after ?? null
    const p = midi(n)
    const q = next ? midi(next) : p
    const barEnd = (Math.floor(n.t / BT) + 1) * BT
    const end = Math.min(n.t + n.d, barEnd)
    const alone = (byT.get(n.t) ?? []).length === 1
    const scale = scaleAt(n.t)
    const roll = r()
    if (alone && next && L === 12 && n.d >= 24 && roll < o.amount * 0.7) {
      // a long note: hold it for half its length, then walk to the next melody note
      const hold = n.d >= 36 ? n.d - 12 : n.d / 2
      const room = end - (n.t + hold)
      const k = Math.max(1, Math.floor(room / 6))
      out.push({ t: n.t, d: hold, m: p, keep: n })
      let cur = p
      for (let j = 0; j < k; j++) {
        const left = k - j
        const dir = Math.sign(q - cur) || (r() < 0.5 ? 1 : -1)
        // the last note arrives by a half step from below or a scale step from above
        let m = left === 1 && next ? (cur < q ? q - 1 : step(scale, q, 1)) : Math.abs(q - cur) > left * 2 ? step(scale, step(scale, cur, dir), dir) : step(scale, cur, dir)
        if (m === q && left === 1) m = step(scale, q, cur <= q ? -1 : 1)
        // never the same note twice, and the last note of a run is never the melody note it leads to
        if (left === 1 && (m === cur || m === q)) m = [cur < q ? q - 1 : q + 1, cur < q ? q + 1 : q - 1, step(scale, q, 1), step(scale, q, -1)].find((x) => x !== cur && x !== q) ?? q + 1
        else if (m === cur) m = step(scale, cur, cur <= q ? 1 : -1)
        out.push({ t: n.t + hold + j * 6, d: 6, m })
        cur = m
      }
      fills++
    } else if (alone && L === 12 && n.d === 12 && n.t % 12 === 0 && roll < o.amount * 0.55 && next) {
      // a quarter: the note, then a passing tone towards the next one (a neighbour when the next is the same)
      const dir = Math.sign(q - p) || (r() < 0.5 ? 1 : -1)
      const m = Math.abs(q - p) <= 2 && q !== p ? step(scale, p, -dir) : step(scale, p, dir)
      out.push({ t: n.t, d: 6, m: p, keep: n }, { t: n.t + 6, d: 6, m })
      passing++
    } else out.push({ t: n.t, d: end - n.t, m: p, keep: n })
  })
  // anticipations: a melody note on a beat comes an eighth early, taking the time from the note before
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1]
    const b = out[i]
    if (!b.keep || L !== 12 || b.t % 24 !== 0 || b.t % BT === 0) continue
    if (a.t + a.d !== b.t || a.d < 12 || (a.d - 6) % 6 !== 0 || ![6, 12, 18, 30, 42].includes(a.d - 6)) continue
    if ((byT.get(b.t) ?? []).length > 1 || r() > o.amount * 0.35) continue
    if (![18, 30, 42, 54].includes(b.d + 6) && ![12, 18, 24, 36, 48].includes(b.d + 6)) continue
    a.d -= 6
    b.t -= 6
    b.d += 6
    early++
  }
  const WR = [48, 36, 24, 18, 12, 9, 8, 6, 4, 3]
  let id = Math.max(0, ...song.notes.map((n) => n.id), ...song.chords.map((c) => c.id)) + 1
  const fresh: SNote[] = out.map((e, k) => {
    const d = WR.find((w) => w <= e.d) ?? 3
    if (e.keep) return { ...e.keep, id: id++, t: e.t, d }
    return { id: id++, t: e.t, d, ...spellMidi(e.m, K, k && e.m < out[k - 1].m ? 'down' : 'up') }
  })
  if (!fills && !passing && !early) return { song, say: [], why: 'Nothing to vary with this amount: raise it, or try another take.' }
  const keep = song.notes.filter((n) => n.t < from || n.t >= to)
  const kept = out.filter((e) => e.keep).length
  return {
    song: cleanSong({ ...song, notes: [...keep, ...under, ...fresh] }),
    say: [
      `The melody is the frame: its ${kept} notes are all still there, at their pitch.`,
      ...(fills ? [`${fills} long note${fills > 1 ? 's' : ''} cut short and filled with a run into the next melody note.`] : []),
      ...(passing ? [`${passing} quarter note${passing > 1 ? 's' : ''} turned into two eighths, with a passing tone or a neighbour.`] : []),
      ...(early ? [`${early} note${early > 1 ? 's' : ''} played an eighth early (anticipation).`] : []),
    ],
  }
}
