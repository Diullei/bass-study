/**
 * Chord ideas: which chords could stand over a stretch of the piece, and why.
 *
 * The vocabulary is the one of jazz and bossa nova, read from the key of the piece:
 *   - the seven chords of the key, and the tonic minor side (i6, i(maj7), iiø, V7♭9);
 *   - secondary dominants (V of ii, of iii, of IV, of V, of vi) and their tritone substitutes (a dominant a half step
 *     above the chord it goes to);
 *   - chords borrowed from the minor key (iv, ♭VImaj7, ♭IIImaj7, ♭IImaj7) and the backdoor dominant (♭VII7);
 *   - passing diminished chords and the sus dominant.
 *
 * Each candidate is weighed three ways:
 *   1. The melody. A note that is a chord tone counts most, a good tension (9, 11 on minor, ♯11 on major, 13) less, an
 *      altered tension counts a little on a dominant only, and an avoid note (the 4th over a major 3rd, the ♭6 on minor)
 *      counts against. Long notes and notes on strong beats weigh more.
 *   2. The motion. From the chord before and to the chord after: a root falling a fifth, a ii going to its V, a V
 *      resolving, a tritone substitute sliding down a half step.
 *   3. How usual the chord is in the key.
 */
import { nameChord } from '../../../theory/chordName'
import { parseChord } from '../../../theory/chordParse'
import { mod } from '../../../theory/notes'
import { barTicks, beatTicks, midiOfS, type Song } from './song'

export interface Idea {
  sym: string
  /** What it is in the key: "ii", "V of ii", "tritone sub of V", "borrowed iv" … */
  role: string
  /** Why it fits here, in words. */
  why: string
  score: number
}

type Q = 'maj7' | '6' | 'm7' | 'm6' | 'm(maj7)' | '7' | '7sus4' | 'm7b5' | 'dim7' | '7b9'

/** For each quality: chord tones, good tensions, altered tensions (dominants), avoid notes — half steps above the root. */
const TONES: Record<Q, { tones: number[]; tens: number[]; alt: number[]; avoid: number[] }> = {
  maj7: { tones: [0, 4, 7, 11], tens: [2, 6, 9], alt: [], avoid: [5] },
  '6': { tones: [0, 4, 7, 9], tens: [2, 6, 11], alt: [], avoid: [5] },
  m7: { tones: [0, 3, 7, 10], tens: [2, 5, 9], alt: [], avoid: [8] },
  m6: { tones: [0, 3, 7, 9], tens: [2, 5, 11], alt: [], avoid: [8] },
  'm(maj7)': { tones: [0, 3, 7, 11], tens: [2, 5, 9], alt: [], avoid: [8] },
  '7': { tones: [0, 4, 7, 10], tens: [2, 9, 6], alt: [1, 3, 8], avoid: [5, 11] },
  '7b9': { tones: [0, 4, 7, 10, 1], tens: [8, 3, 6], alt: [9], avoid: [5, 11, 2] },
  '7sus4': { tones: [0, 5, 7, 10], tens: [2, 9], alt: [1], avoid: [4, 11] },
  m7b5: { tones: [0, 3, 6, 10], tens: [5, 8, 2], alt: [], avoid: [7] },
  dim7: { tones: [0, 3, 6, 9], tens: [2, 5, 8, 11], alt: [], avoid: [] },
}
const DEG = ['R', '♭9', '9', '♭3', '3', '11', '♯11', '5', '♭13', '13', '♭7', '7']
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SHARPISH = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SHARP_KEYS = ['G', 'D', 'A', 'E', 'B', 'F#', 'Em', 'Bm', 'F#m', 'C#m', 'G#m']
/** How a root is written in this piece: with sharps in a sharp key (G♯7, not A♭7, in E major). */
const rootIn = (key: string, pc: number, minorish: boolean) => (SHARP_KEYS.includes(key) ? SHARP : minorish ? SHARPISH : FLAT)[mod(pc, 12)]
const pretty = (s: string) => s.replace(/b(?=\d|$|m|\/|\()/g, '♭').replace(/^([A-G])b/, '$1♭').replace(/#/g, '♯')

interface Cand {
  /** Half steps above the tonic of the major key. */
  at: number
  q: Q
  role: string
  /** How usual it is. */
  prior: number
  /** For a chord that wants to go somewhere: where (half steps above the major tonic). */
  to?: number
  minorSide?: boolean
}

const VOCAB: Cand[] = [
  { at: 0, q: 'maj7', role: 'I: home', prior: 1.4 },
  { at: 0, q: '6', role: 'I6: home, at rest', prior: 0.9 },
  { at: 2, q: 'm7', role: 'ii', prior: 1.3, to: 7 },
  { at: 4, q: 'm7', role: 'iii', prior: 0.8 },
  { at: 5, q: 'maj7', role: 'IV', prior: 1.1 },
  { at: 7, q: '7', role: 'V', prior: 1.3, to: 0 },
  { at: 7, q: '7sus4', role: 'V sus', prior: 0.3, to: 0 },
  { at: 9, q: 'm7', role: 'vi', prior: 1.0 },
  { at: 11, q: 'm7b5', role: 'ii of the relative minor', prior: 0.7, to: 4, minorSide: true },
  { at: 4, q: '7b9', role: 'V of the relative minor', prior: 0.6, to: 9, minorSide: true },
  { at: 9, q: 'm6', role: 'relative minor, as a tonic', prior: 0.3, minorSide: true },
  { at: 9, q: 'm(maj7)', role: 'relative minor, with its leading tone', prior: 0, minorSide: true },
  { at: 9, q: '7', role: 'V of ii', prior: 0.3, to: 2 },
  { at: 11, q: '7', role: 'V of iii', prior: 0, to: 4 },
  { at: 0, q: '7', role: 'V of IV', prior: 0.3, to: 5 },
  { at: 2, q: '7', role: 'V of V', prior: 0.3, to: 7 },
  { at: 1, q: '7', role: 'tritone sub of V', prior: 0, to: 0 },
  { at: 3, q: '7', role: 'tritone sub of V of ii', prior: -0.3, to: 2 },
  { at: 8, q: '7', role: 'tritone sub of V of V', prior: -0.3, to: 7 },
  { at: 6, q: '7', role: 'tritone sub of V of IV', prior: -0.4, to: 5 },
  { at: 5, q: 'm7', role: 'iv, borrowed from minor', prior: 0.1, to: 0 },
  { at: 5, q: 'm6', role: 'iv6, borrowed from minor', prior: 0, to: 0 },
  { at: 10, q: '7', role: 'backdoor dominant (♭VII7)', prior: 0.1, to: 0 },
  { at: 8, q: 'maj7', role: '♭VImaj7, borrowed', prior: -0.1 },
  { at: 3, q: 'maj7', role: '♭IIImaj7, borrowed', prior: -0.2 },
  { at: 1, q: 'maj7', role: '♭IImaj7 (Neapolitan)', prior: -0.3, to: 0 },
  { at: 1, q: 'dim7', role: 'passing diminished, up to ii', prior: -0.3, to: 2 },
  { at: 3, q: 'dim7', role: 'passing diminished', prior: -0.4, to: 4 },
  { at: 6, q: 'm7b5', role: '♯ivø, down to IV or V', prior: -0.4 },
]

/** The same chords, named from the minor tonic when the piece is in the relative minor. */
const MINOR_ROLE: Record<string, string> = {
  '9m7': 'i: home',
  '9m6': 'i6: home, at rest',
  '9m(maj7)': 'i with its leading tone',
  '11m7b5': 'ii',
  '47b9': 'V',
  '2m7': 'iv',
  '0maj7': '♭III: the relative major',
  '06': '♭III6',
  '5maj7': '♭VI',
  '77': '♭VII: V of the relative major',
  '4m7': 'v, the modal one',
  '97': 'I7: V of iv',
}

export interface Ctx {
  root: number
  kind: 'dom' | 'min' | 'maj' | 'hdim' | 'dim' | 'other'
}
export function ctxOf(sym: string | null): Ctx | null {
  if (!sym) return null
  const r = parseChord(sym)
  if (!r.ok) return null
  const c = r.chord
  const third = c.tones.find((t) => t.role === 'third')
  const sev = c.tones.find((t) => t.role === 'seventh')
  const five = c.tones.find((t) => t.role === 'fifth')
  const kind = third?.alt === -1 && five?.alt === -1 ? (sev?.alt === -2 ? 'dim' : 'hdim') : third?.alt === -1 ? 'min' : sev?.alt === -1 ? 'dom' : third ? 'maj' : 'other'
  return { root: c.rootPc, kind }
}

/** How well chord b follows chord a: the strong motions of functional harmony. */
function motion(a: Ctx, b: { root: number; dom: boolean; minor: boolean }): { v: number; say: string } {
  const down = mod(a.root - b.root, 12)
  if (down === 7) {
    if ((a.kind === 'min' || a.kind === 'hdim') && b.dom) return { v: 3.2, say: 'ii–V' }
    if (a.kind === 'dom') return { v: 3, say: 'the dominant resolves' }
    return { v: 1.8, say: 'the root falls a fifth' }
  }
  if (down === 1 && a.kind === 'dom') return { v: 2.4, say: 'slides down a half step' }
  if (down === 11 && a.kind === 'dim') return { v: 1.8, say: 'the diminished chord passes up' }
  if (down === 0) return { v: -0.6, say: '' }
  if (down === 2 || down === 10 || down === 1 || down === 11) return { v: 0.5, say: 'moves by step' }
  if (down === 3 || down === 4 || down === 8 || down === 9) return { v: 0.3, say: 'moves by a third' }
  return { v: 0, say: '' }
}

/** The tonic of the major key the piece's signature belongs to, and whether the piece is in its relative minor. */
export function keyHome(key: string): { major: number; minor: boolean } {
  const minor = key.endsWith('m')
  const name = minor ? key.slice(0, -1) : key
  const tonic = mod([0, 2, 4, 5, 7, 9, 11]['CDEFGAB'.indexOf(name[0])] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0), 12)
  return { major: minor ? mod(tonic + 3, 12) : tonic, minor }
}

/** Chord ideas for the stretch [from, to) of the piece, best first. */
export function chordIdeas(song: Song, from: number, to: number, limit = 8): Idea[] {
  const { major, minor } = keyHome(song.key)
  const BT = barTicks(song)
  const beat = beatTicks(song)
  // the melody of the stretch, each note with its weight
  const mel = song.notes
    .filter((n) => n.t < to && n.t + n.d > from)
    .map((n) => {
      const len = Math.min(to, n.t + n.d) - Math.max(from, n.t)
      const strong = (n.t % BT) % (beat * 2) === 0 ? 1.5 : (n.t % BT) % beat === 0 ? 1.15 : 0.8
      return { pc: mod(midiOfS(n), 12), w: (len / 12) * strong, name: 'CDEFGAB'[n.n.l] + (n.n.a === 1 ? '♯' : n.n.a === -1 ? '♭' : '') }
    })
  const total = mel.reduce((a, m) => a + m.w, 0) || 1
  let before: string | null = null
  let after: string | null = null
  for (const c of song.chords) {
    if (c.t < from) before = c.sym
    if (c.t >= to && after == null) after = c.sym
  }
  const A = ctxOf(before)
  const N = ctxOf(after)
  // the guide tones (3rd, 7th or 6th) of the neighbours: a good chord lets them stay or move by a half step
  const guidesOf = (sym: string | null) => {
    const r = sym ? parseChord(sym) : null
    return r && r.ok ? r.chord.tones.filter((t) => t.role === 'third' || t.role === 'seventh' || t.role === 'sixth').map((t) => t.pc) : []
  }
  const gBefore = guidesOf(before)
  const gAfter = guidesOf(after)
  const dist = (a: number, b: number) => Math.min(mod(a - b, 12), mod(b - a, 12))
  /** How far, on average, each note of `from` is from the nearest note of `to` (0 = all held). */
  const lead = (from: number[], to: number[]) => (from.length && to.length ? from.reduce((sum, x) => sum + Math.min(...to.map((y) => dist(x, y))), 0) / from.length : null)
  const out: Idea[] = []
  for (const c of VOCAB) {
    const root = mod(major + c.at, 12)
    const T = TONES[c.q]
    let fit = 0
    const hits: string[] = []
    let clash = ''
    for (const m of mel) {
      const iv = mod(m.pc - root, 12)
      if (T.tones.includes(iv)) {
        fit += 2 * m.w
        if (!hits.some((h) => h.startsWith(m.name + ' '))) hits.push(`${m.name} is its ${DEG[iv] === 'R' ? 'root' : DEG[iv]}`)
      } else if (T.tens.includes(iv)) fit += 1 * m.w
      else if (T.alt.includes(iv)) fit += 0.4 * m.w
      else if (T.avoid.includes(iv)) {
        fit -= 3 * m.w
        clash = `${m.name} rubs against it`
      } else fit -= 1.5 * m.w
    }
    // the melody's verdict, on the same scale whatever the length of the stretch
    fit = (fit / total) * 3
    const dom = c.q === '7' || c.q === '7b9' || c.q === '7sus4'
    const isMin = /^m(?!aj)/.test(c.q)
    const me = { root, dom, minor: isMin }
    let flow = 0
    const says: string[] = []
    if (A) {
      const m = motion(A, me)
      flow += m.v
      if (m.say && m.v > 1) says.push(`after ${pretty(before!)}: ${m.say}`)
    }
    if (N) {
      const kind: Ctx['kind'] = c.q === 'm7b5' ? 'hdim' : c.q === 'dim7' ? 'dim' : dom ? 'dom' : me.minor ? 'min' : 'maj'
      const m = motion({ root, kind }, { root: N.root, dom: N.kind === 'dom', minor: N.kind === 'min' })
      flow += m.v * 0.9
      if (m.say && m.v > 1) says.push(`into ${pretty(after!)}: ${m.say}`)
      // a chord that wants to go somewhere and does not get there
      if (c.to != null && mod(major + c.to, 12) !== N.root && c.prior < 0.5) flow -= 1
    }
    // voice leading: the neighbours' guide tones into this chord's notes, and this chord's guide tones into the next
    const mine = T.tones.map((iv) => mod(root + iv, 12))
    const myGuides = T.tones.filter((iv) => iv === 3 || iv === 4 || iv === 5 || iv === 9 || iv === 10 || iv === 11).map((iv) => mod(root + iv, 12))
    const inL = lead(gBefore, mine)
    const outL = lead(myGuides, gAfter.length ? [...gAfter, N!.root] : [])
    let smooth = 0
    if (inL != null) smooth += (1.3 - inL) * 0.8
    if (outL != null) smooth += (1.3 - outL) * 0.8
    if ((inL == null || inL <= 0.5) && (outL == null || outL <= 0.5) && (inL != null || outL != null)) says.push('the guide tones hold or move by half steps')
    flow += smooth
    const prior = c.prior + (c.minorSide ? (minor ? 1.1 : 0) : 0) + (minor && c.at === 9 && c.q === 'm7' ? 0.5 : 0)
    const name = rootIn(song.key, root, isMin || c.q === 'dim7')
    const why = [hits.slice(0, 3).join(', '), clash, ...says].filter(Boolean).join(' · ')
    out.push({ sym: name + c.q, role: (minor && MINOR_ROLE[`${c.at}${c.q}`]) || c.role, why: why || (mel.length ? 'the melody sits on its colours' : 'no melody here: by the motion of the roots'), score: fit + flow + prior })
  }
  const seen = new Set<string>()
  return out
    .sort((a, b) => b.score - a.score)
    .filter((x) => !seen.has(x.sym) && seen.add(x.sym))
    .slice(0, limit)
}

/** Other ways to play one chord: its tritone substitute, its richer forms, the chords that share its notes. */
export function variations(sym: string): Idea[] {
  const r = parseChord(sym)
  if (!r.ok) return []
  const c = ctxOf(sym)!
  const root = c.root
  const N = (pc: number, minor = false) => (minor ? SHARPISH : FLAT)[mod(pc, 12)]
  const out: Idea[] = []
  const add = (s: string, role: string, why: string) => out.push({ sym: s, role, why, score: 0 })
  if (c.kind === 'dom') {
    add(N(root + 6) + '7', 'tritone substitute', 'the same 3rd and 7th, swapped: the bass slides down a half step')
    add(N(root) + '13', 'richer', 'the 13 on top: bright, for a dominant going to major')
    add(N(root) + '7b9', 'darker', 'the ♭9: for a dominant going to minor')
    add(N(root) + '7alt', 'altered', 'every tension bent: the strongest pull home')
    add(N(root) + '9sus4', 'sus', 'the 4th in place of the 3rd: floats, the bossa and modal sound')
    add(N(root + 7, true) + 'm7', 'its ii, before it', 'put the related ii in the first half of the bar: a ii–V')
  } else if (c.kind === 'maj') {
    add(N(root) + '6/9', 'at rest', 'no 7th: the bossa nova ending chord')
    add(N(root) + 'maj9', 'richer', 'the 9 on top')
    add(N(root) + 'maj7#11', 'lydian', 'the ♯11: open and bright')
    add(N(root + 9, true) + 'm7', 'relative minor', 'three notes in common: a softer colour')
    add(N(root + 4, true) + 'm7', 'iii for I', 'the upper part of the same chord, without its root')
  } else if (c.kind === 'min') {
    add(N(root, true) + 'm9', 'richer', 'the 9 on top')
    add(N(root, true) + 'm11', 'open', 'the 11: stacked fourths, a modal sound')
    add(N(root, true) + 'm6', 'tonic minor', 'the 6 in place of the 7: a minor chord at rest')
    add(N(root, true) + 'm(maj7)', 'line cliché', 'the leading tone: for a line that walks down from the root')
    add(N(root + 3) + 'maj7', 'relative major', 'three notes in common: a brighter colour')
  } else if (c.kind === 'hdim') {
    add(N(root + 3, true) + 'm6', 'the same notes', 'a minor 6th chord on its 3rd: the same four notes, another bass')
    add(N(root + 6) + '7', 'tritone away', 'a dominant on its ♭5: slides into the V')
  } else if (c.kind === 'dim') {
    add(N(root + 11) + '7b9', 'the dominant it hides', 'a diminished 7th is a 7♭9 chord without its root')
  }
  return out.filter((x) => parseChord(x.sym).ok)
}

export type HarmStyle = 'plain' | 'jazz'

/**
 * Harmonize the piece: a chord for every bar that has notes and no chord, chosen for the whole piece at once.
 *
 * It is a search over all the bars together (dynamic programming), not one bar after the other, so a bar can take a
 * weaker chord for its own melody when that makes the phrase work. What is weighed:
 *   - the melody of each bar against each chord (chord tones, colours, avoid notes; long and strong notes weigh more);
 *   - the grammar of functional harmony from one bar to the next: tonic goes anywhere, subdominant goes to dominant
 *     (or back to tonic, a plagal move), dominant goes to tonic (or, deceptively, to its relative). A dominant falling
 *     back to a subdominant is a retrogression and costs;
 *   - root motion and voice leading: a root falling a fifth, a ii into its V, guide tones that hold or move by half steps;
 *   - the phrase: every fourth bar leans to a cadence (the dominant: a half cadence; or the tonic), the last bar is home;
 *   - the chords already written are kept and count as neighbours.
 * `plain` uses the chords of the key (and the V of its relative minor); `jazz` adds secondary dominants, tritone
 * substitutes, borrowed chords and passing diminished chords.
 */
export function harmonize(song: Song, style: HarmStyle = 'jazz', /** Only these bars get chords (the others are neighbours): [from, to). */ range?: [number, number]): Song {
  const BT = barTicks(song)
  const beat = beatTicks(song)
  const { major, minor } = keyHome(song.key)
  const tonicRoot = minor ? mod(major + 9, 12) : major
  const vocab = style === 'plain' ? VOCAB.filter((c) => c.prior >= 0.6 || (c.minorSide && c.prior >= 0.3)) : VOCAB
  interface Opt {
    sym: string | null
    root: number
    kind: Ctx['kind']
    fam: Fam | null
    tones: number[]
    guides: number[]
    own: number
    fixed: boolean
  }
  const dist = (a: number, b: number) => Math.min(mod(a - b, 12), mod(b - a, 12))
  const kindOfQ = (q: Q): Ctx['kind'] => (q === 'm7b5' ? 'hdim' : q === 'dim7' ? 'dim' : q === '7' || q === '7b9' || q === '7sus4' ? 'dom' : /^m(?!aj)/.test(q) ? 'min' : 'maj')
  const cols: Opt[][] = []
  const bars: number[] = []
  for (let b = 0; b < song.bars; b++) {
    const from = b * BT
    const here = song.chords.filter((c) => c.t >= from && c.t < from + BT).sort((x, y) => x.t - y.t)
    if (here.length) {
      // a bar that has its chords is a fixed neighbour: the last chord of the bar is what the next bar hears
      const c = ctxOf(here[here.length - 1].sym)
      const r = parseChord(here[here.length - 1].sym)
      if (c && r.ok) {
        const tones = r.chord.tones.map((t) => t.pc)
        cols.push([{ sym: null, root: c.root, kind: c.kind, fam: familyOf(mod(c.root - major, 12), c.kind), tones, guides: r.chord.tones.filter((t) => t.role === 'third' || t.role === 'seventh' || t.role === 'sixth').map((t) => t.pc), own: 0, fixed: true }])
        bars.push(b)
      }
      continue
    }
    if (range && (b < range[0] || b >= range[1])) continue
    const mel = song.notes
      .filter((n) => n.t < from + BT && n.t + n.d > from)
      .map((n) => ({ pc: mod(midiOfS(n), 12), w: ((Math.min(from + BT, n.t + n.d) - Math.max(from, n.t)) / 12) * ((n.t % BT) % (beat * 2) === 0 ? 1.5 : (n.t % BT) % beat === 0 ? 1.15 : 0.8) }))
    if (!mel.length) continue
    const total = mel.reduce((a, m) => a + m.w, 0) || 1
    const opts: Opt[] = []
    for (const c of vocab) {
      const root = mod(major + c.at, 12)
      const T = TONES[c.q]
      let fit = 0
      for (const m of mel) {
        const iv = mod(m.pc - root, 12)
        fit += (T.tones.includes(iv) ? 2 : T.tens.includes(iv) ? 1 : T.alt.includes(iv) ? 0.4 : T.avoid.includes(iv) ? -3 : -1.5) * m.w
      }
      const isMin = /^m(?!aj)/.test(c.q)
      const kind = kindOfQ(c.q)
      const prior = c.prior + (c.minorSide ? (minor ? 1.1 : 0) : 0) + (minor && c.at === 9 && c.q === 'm7' ? 0.5 : 0)
      // the phrase: a cadence every fourth bar, home at the end, a stable start
      let phrase = 0
      const fam = familyOf(c.at, kind)
      if (b === song.bars - 1) phrase += root === tonicRoot && fam === 'T' ? 3 : -1
      else if ((b + 1) % 4 === 0) phrase += kind === 'dom' && mod(root - tonicRoot, 12) === 7 ? 0.9 : fam === 'T' ? 0.8 : 0
      else if (b % 4 === 0) phrase += fam === 'T' || (fam === 'SD' && c.at === 2) ? 0.4 : 0
      opts.push({ sym: rootIn(song.key, root, isMin || c.q === 'dim7') + c.q, root, kind, fam, tones: T.tones.map((iv) => mod(root + iv, 12)), guides: T.tones.filter((iv) => [3, 4, 5, 9, 10, 11].includes(iv)).map((iv) => mod(root + iv, 12)), own: (fit / total) * 3 + prior + phrase, fixed: false })
    }
    cols.push(opts.sort((x, y) => y.own - x.own).slice(0, 10))
    bars.push(b)
  }
  if (!cols.some((c) => c.some((o) => !o.fixed))) return song
  // how well b follows a
  const link = (a: Opt, b: Opt) => {
    let v = motion({ root: a.root, kind: a.kind }, { root: b.root, dom: b.kind === 'dom', minor: b.kind === 'min' }).v
    // the grammar of functions
    if (a.fam && b.fam) {
      if (a.fam === 'D' && b.fam === 'SD') v -= 1.6
      else if (a.fam === 'SD' && b.fam === 'D') v += 0.9
      else if (a.fam === 'D' && b.fam === 'T') v += 1
      else if (a.fam === 'T' && b.fam === 'SD') v += 0.4
    }
    // an unresolved dominant that is not the key's own V
    if (a.kind === 'dom' && mod(a.root - b.root, 12) !== 7 && mod(a.root - b.root, 12) !== 1 && mod(a.root - tonicRoot, 12) !== 7) v -= 1.2
    // guide tones that hold or step
    if (a.guides.length && b.tones.length) v += (1.3 - a.guides.reduce((sum, x) => sum + Math.min(...b.tones.map((y) => dist(x, y))), 0) / a.guides.length) * 0.7
    // the same chord again: fine now and then, dull as a habit
    if (a.root === b.root && a.kind === b.kind) v -= 0.4
    return v
  }
  let score = cols[0].map((o) => o.own)
  const back: number[][] = []
  for (let i = 1; i < cols.length; i++) {
    const near = bars[i] === bars[i - 1] + 1
    const row: number[] = []
    score = cols[i].map((o) => {
      let best = -Infinity
      let arg = 0
      cols[i - 1].forEach((p, j) => {
        const v = score[j] + (near ? link(p, o) : link(p, o) * 0.4) + o.own
        if (v > best) (best = v), (arg = j)
      })
      row.push(arg)
      return best
    })
    back.push(row)
  }
  let j = score.indexOf(Math.max(...score))
  const pick = [j]
  for (let i = back.length - 1; i >= 0; i--) pick.unshift((j = back[i][j]))
  let id = Math.max(0, ...song.notes.map((n) => n.id), ...song.chords.map((c) => c.id)) + 1
  const add = cols.map((c, i) => ({ o: c[pick[i]], b: bars[i] })).filter((x) => !x.o.fixed && x.o.sym)
  return { ...song, chords: [...song.chords, ...add.map((x) => ({ id: id++, t: x.b * BT, sym: x.o.sym! }))].sort((x, y) => x.t - y.t) }
}

// ───────────── everything that could stand in a chord's place, by what it does ─────────────


export type Fit = 'fits' | 'colour' | 'clash' | 'none'

/** How a chord sits with the melody of a stretch: every long note a chord tone, a colour, or a note that rubs. */
export function melodyFit(song: Song, sym: string, from: number, to: number): { fit: Fit; say: string } {
  const r = parseChord(sym)
  const mel = song.notes.filter((n) => n.t < to && n.t + n.d > from)
  if (!r.ok || !mel.length) return { fit: 'none', say: '' }
  const tones = r.chord.tones.map((t) => t.pc)
  const third = r.chord.tones.find((t) => t.role === 'third')
  let worst: Fit = 'fits'
  let say = ''
  for (const n of mel) {
    const pc = mod(midiOfS(n), 12)
    const name = 'CDEFGAB'[n.n.l] + (n.n.a === 1 ? '♯' : n.n.a === -1 ? '♭' : '')
    if (tones.includes(pc)) continue
    // a half step above a chord tone (the 4th over a major 3rd, the ♭9 over a root that is not a dominant's): it rubs
    const rub = tones.some((t) => mod(pc - t, 12) === 1) && !(r.chord.tones.some((t) => t.role === 'seventh' && t.alt === -1) && third?.alt === 0)
    const long = Math.min(to, n.t + n.d) - Math.max(from, n.t) >= 12
    if (rub && long) {
      worst = 'clash'
      say = `${name} in the melody rubs against it`
    } else if (worst !== 'clash') {
      worst = 'colour'
      if (!say) say = `${name} in the melody becomes its ${DEG[mod(pc - r.chord.rootPc, 12)]}`
    }
  }
  return { fit: worst, say: say || 'every melody note is one of its notes' }
}

export interface SubGroup {
  title: string
  /** What the group is, in a few words. */
  say: string
  items: (Idea & { fit: Fit; fitSay: string })[]
}

type Fam = 'T' | 'SD' | 'D'
const FAM_NAME: Record<Fam, string> = { T: 'tonic: rest', SD: 'subdominant: moving away', D: 'dominant: wanting to resolve' }
/** The job of a chord in the key, from its degree (half steps above the major tonic) and its kind. */
function familyOf(d: number, kind: Ctx['kind']): Fam | null {
  if (kind === 'dom') return d === 5 ? 'SD' : 'D'
  if (kind === 'dim') return 'D'
  if (kind === 'hdim') return d === 11 ? 'D' : 'SD'
  if (kind === 'maj') return d === 0 || d === 3 ? 'T' : d === 5 || d === 1 || d === 8 || d === 10 ? 'SD' : d === 7 ? 'D' : null
  if (kind === 'min') return d === 9 || d === 4 || d === 0 ? 'T' : d === 2 || d === 5 ? 'SD' : null
  return null
}

/**
 * What could stand in the place of one chord, sorted by what a writer wants from the change:
 * the same job done by another chord (function substitutes), more or other colour on the same chord, chords borrowed
 * from the parallel key, the chord's mirror in the key (negative harmony). Each says why, and how it sits with the
 * melody of the stretch.
 */
export function substitutes(song: Song, sym: string, from: number, to: number, nextSym: string | null): { family: string; groups: SubGroup[] } {
  const me = ctxOf(sym)
  const r = parseChord(sym)
  if (!me || !r.ok) return { family: '', groups: [] }
  const { major, minor } = keyHome(song.key)
  const d = mod(me.root - major, 12)
  const fam = familyOf(d, me.kind)
  const next = ctxOf(nextSym)
  const N = (pc: number, q: string) => rootIn(song.key, pc, /^m(?!aj)/.test(q) || q.startsWith('dim')) + q
  const cur = r.chord.symbol
  const mk = (s: string, role: string, why: string) => {
    const p = parseChord(s)
    if (!p.ok || p.chord.symbol === cur) return null
    const f = melodyFit(song, s, from, to)
    return { sym: s, role, why, score: 0, fit: f.fit, fitSay: f.say }
  }
  const pack = (xs: (ReturnType<typeof mk> | null)[]) => {
    const seen = new Set<string>()
    return xs.filter((x): x is NonNullable<typeof x> => !!x && !seen.has(x.sym) && !!seen.add(x.sym))
  }
  const K = (off: number) => major + off
  const groups: SubGroup[] = []

  // 1. the same job
  let same: (ReturnType<typeof mk> | null)[] = []
  const secondary = me.kind === 'dom' && !(d === 7) && next && mod(me.root - next.root, 12) === 7
  if (secondary || (me.kind === 'dom' && fam === 'D')) {
    const target = next && (mod(me.root - next.root, 12) === 7 || mod(me.root - next.root, 12) === 1) ? next.root : mod(me.root - 7, 12)
    const toMin = next?.kind === 'min' || next?.kind === 'hdim'
    same = [
      mk(N(target + 1, '7'), 'tritone substitute', 'The dominant a tritone away has the same 3rd and 7th, swapped: the same pull, and the bass slides down a half step.'),
      mk(N(target + 11, 'dim7'), 'leading-tone diminished', 'The diminished 7th a half step below the target: it is the V7♭9 without its root.'),
      mk(N(target + 10, '7'), 'backdoor dominant', 'A dominant a whole step below the target: it resolves upward, softer than the V. One of the four dominants a minor third apart that share a diminished chord.'),
      mk(N(target + 4, '7'), 'dominant a third away', 'The fourth member of the same family of dominants (minor thirds apart): an unexpected door to the same chord.'),
      mk(N(target + 7, '9sus4'), 'sus dominant', 'The 4th in place of the 3rd: the pull is there, the half-step tension is not. Bossa and modal writing.'),
      mk(N(target + 7, toMin ? '7b9' : '13'), 'the plain V', 'The V itself, with the colour its target asks for.'),
      mk(N(target + 5, toMin ? 'm6' : 'm6'), 'minor plagal (iv6)', 'The minor iv with its 6th has the tritone of the backdoor dominant in it: a dominant feeling without a dominant chord.'),
    ]
  } else if (fam === 'T') {
    same = minor
      ? [mk(N(K(9), 'm6'), 'i6', 'The minor tonic at rest on its 6th.'), mk(N(K(9), 'm(maj7)'), 'i(maj7)', 'The minor tonic with its leading tone.'), mk(N(K(0), 'maj7'), '♭III', 'The relative major: the tonic without its root, brighter.'), mk(N(K(5), 'maj7'), '♭VI', 'A tonic substitute a third below: the deceptive resting place.'), mk(N(K(9), 'm9'), 'i9', 'The tonic minor with its 9.')]
      : [mk(N(K(4), 'm7'), 'iii for I', 'The upper three notes of Imaj7: the tonic without its root.'), mk(N(K(9), 'm7'), 'vi for I', 'The relative minor: three notes in common, a darker rest. The deceptive cadence lands here.'), mk(N(K(0), '6/9'), 'I 6/9', 'The tonic with no 7th: complete rest, the bossa ending.'), mk(N(K(0), 'maj7'), 'I', 'The tonic itself.'), mk(N(K(6), 'm7b5'), '♯ivø', 'A tonic substitute from the Lydian side: it holds the 3rd, 5th and 6th of I over a new bass, and wants to step down.')]
  } else if (fam === 'SD') {
    same = [
      mk(N(K(2), 'm7'), 'ii', 'The subdominant jazz prefers: it makes a ii–V with the dominant.'),
      mk(N(K(5), 'maj7'), 'IV', 'The plain subdominant.'),
      mk(N(K(5), 'm6'), 'iv6, borrowed', 'The subdominant minor: its ♭6 falls a half step to the 5th of the tonic.'),
      mk(N(K(2), 'm7b5'), 'iiø, borrowed', 'The ii of the parallel minor: the same ♭6, inside a ii–V.'),
      mk(N(K(10), '7'), '♭VII7', 'The backdoor: subdominant minor with a dominant shape.'),
      mk(N(K(1), 'maj7'), '♭IImaj7', 'The Neapolitan: the subdominant minor over a bass a half step above home.'),
      mk(N(K(8), 'maj7'), '♭VImaj7', 'Subdominant minor on the ♭6: the three chords iv, ♭VI and ♭II share its sound.'),
      mk(N(K(5), '7'), 'IV7', 'The blues subdominant.'),
    ]
  }
  if (same.length) groups.push({ title: 'the same job', say: fam ? `Its job here is ${FAM_NAME[secondary ? 'D' : fam]}. These do the same job.` : 'These do the same job.', items: pack(same) })

  // 2. the same chord, another colour
  const root = me.root
  let col: (ReturnType<typeof mk> | null)[] = []
  if (me.kind === 'dom') {
    const toMin = next?.kind === 'min' || next?.kind === 'hdim'
    col = [
      mk(N(root, '13'), '13', 'Mixolydian with its 13: bright, for a dominant going to major.'),
      mk(N(root, '9#11'), '9♯11', 'Lydian dominant: the major triad a whole step above sits on top. For a dominant that does not fall a fifth.'),
      mk(N(root, '7b9'), '7♭9', toMin ? 'The ♭9 is a note of the minor key it goes to.' : 'The ♭9 borrows the darkness of minor even going to major.'),
      mk(N(root, '13b9'), '13♭9', 'The half–whole diminished scale: ♭9 below, 13 above. The major triad a major sixth above sits on top.'),
      mk(N(root, '7#9'), '7♯9', 'Major and minor 3rd at once: the blues dominant.'),
      mk(N(root, '7alt'), 'altered', 'Every tension bent (♭9 ♯9 ♯11 ♭13): the tritone substitute heard from this root. The strongest pull.'),
      mk(N(root, '7#5'), '7♯5', 'The whole-tone dominant: no half steps, it floats before it falls.'),
      mk(N(root, '7sus4b9'), 'sus♭9', 'The Phrygian dominant sound: a sus chord with a dark 9.'),
    ]
  } else if (me.kind === 'maj') {
    col = [
      mk(N(root, 'maj9'), 'maj9', 'The 9 on top: the usual jazz major.'),
      mk(N(root, '6/9'), '6/9', 'No 7th: rest without the half step between 7 and root. Good under a melody that sits on the root.'),
      mk(N(root, 'maj7#11'), 'maj7♯11', 'Lydian: the ♯11 instead of the avoided 4th. Bright and open; the natural colour of a IV or a ♭II.'),
      mk(N(root, 'maj7#5'), 'maj7♯5', 'Lydian augmented: the major triad a major third above over the root. Tense for a major chord.'),
      mk(N(root, '6'), '6', 'The swing-era major chord.'),
    ]
  } else if (me.kind === 'min') {
    col = [
      mk(N(root, 'm9'), 'm9', 'The 9 on top: the usual jazz minor seventh.'),
      mk(N(root, 'm11'), 'm11', 'Stacked fourths: the modal minor sound.'),
      mk(N(root, 'm6'), 'm6', 'The 6 in place of the 7: a minor chord at rest (melodic minor).'),
      mk(N(root, 'm6/9'), 'm6/9', 'The bossa minor tonic.'),
      mk(N(root, 'm(maj7)'), 'm(maj7)', 'The leading tone: for a line that walks down from the root (line cliché).'),
      mk(N(root, 'm7b5'), 'ø', 'Half-diminished: the same chord with its 5th lowered, the ii of a minor key.'),
    ]
  } else if (me.kind === 'hdim') {
    col = [mk(N(root, 'm11b5'), 'ø11', 'The 11 is the best colour of a half-diminished chord.'), mk(N(root + 3, 'm6'), 'the same four notes', 'A minor 6th chord on its 3rd: the same notes over another bass.'), mk(N(root, 'm7'), 'm7', 'The plain ii of the major key: lighter.')]
  } else if (me.kind === 'dim') {
    col = [mk(N(root + 11, '7b9'), 'the dominant it hides', 'A diminished 7th is a 7♭9 chord without its root.'), mk(N(root + 3, 'dim7'), 'the same chord, a third up', 'A diminished 7th repeats every minor third: any of its four notes can be the bass.')]
  }
  if (col.length) groups.push({ title: 'other colours', say: 'The same root and the same job, another sound.', items: pack(col) })

  // 3. borrowed from the parallel key: the chord on the same degree of the other mode
  const tonic = minor ? mod(major + 9, 12) : major
  const deg = mod(me.root - tonic, 12)
  const PAR_MIN: Record<number, [string, string]> = { 0: ['m7', 'the tonic of the parallel minor'], 2: ['m7b5', 'the ii of the parallel minor'], 3: ['maj7', '♭III of the parallel minor'], 5: ['m7', 'the iv of the parallel minor'], 7: ['m7', 'the v of the parallel minor: no leading tone'], 8: ['maj7', '♭VI of the parallel minor'], 10: ['7', '♭VII of the parallel minor'] }
  const PAR_MAJ: Record<number, [string, string]> = { 0: ['maj7', 'the tonic of the parallel major (a Picardy ending)'], 2: ['m7', 'the ii of the parallel major'], 4: ['m7', 'iii of the parallel major'], 5: ['maj7', 'the IV of the parallel major: Dorian brightness'], 7: ['7', 'the V of the parallel major'], 9: ['m7', 'vi of the parallel major'] }
  const table = minor ? PAR_MAJ : PAR_MIN
  const bor: (ReturnType<typeof mk> | null)[] = []
  for (const off of [0, -1, 1, -2, 2]) {
    const t = table[mod(deg + off, 12)]
    if (t) bor.push(mk(N(tonic + mod(deg + off, 12), t[0]), 'borrowed', `Modal interchange: ${t[1]}${off ? ', on the degree next to this one' : ', on the same degree'}.`))
  }
  if (bor.some(Boolean)) groups.push({ title: 'borrowed', say: `From the parallel ${minor ? 'major' : 'minor'} key: the same tonic, the other mode.`, items: pack(bor).slice(0, 4) })

  // 4. the mirror: negative harmony. Every note is reflected around the axis between the tonic and its fifth.
  const axis = 2 * tonic + 7
  const mirrored = r.chord.tones.filter((t) => t.role !== 'tension').map((t) => mod(axis - t.pc, 12))
  // the reflection of the root's fifth is the new chord's natural bass
  const fifthPc = r.chord.tones.find((t) => t.role === 'fifth')?.pc ?? mod(me.root + 7, 12)
  const low = mod(axis - fifthPc, 12)
  const stack = [low, ...mirrored.filter((p) => p !== low)]
  let m = 36
  const midis = stack.map((p) => {
    while (mod(m, 12) !== p) m++
    return m++
  })
  // its plainest name, whatever note ends up lowest: the mirror is a set of notes, not an inversion
  const cands = nameChord(midis, 8, { key: song.key }).filter((x) => !x.rootless)
  const named = cands.find((x) => !/b13|#|add|\(|sus|no3/.test(x.typed.replace(/\/.*$/, '').slice(1))) ?? cands[0]
  if (named) {
    const it = mk(named.typed.replace(/\/[A-G][#b]?$/, ''), 'mirror', `Negative harmony: each note of ${cur} reflected around the middle of the key (between the tonic and its fifth). The pull is the same, pointed the other way: what rose now falls.`)
    if (it) groups.push({ title: 'the mirror', say: 'The chord turned upside down inside the key.', items: [it] })
  }
  return { family: fam ? FAM_NAME[secondary ? 'D' : fam] : '', groups: groups.filter((g) => g.items.length) }
}
