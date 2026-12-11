/**
 * The harmony desk of the composer: what a jazz or bossa writer reaches for, as operations on the piece.
 *
 *   - analysis: each chord's place in the key, in Roman numerals, with the dominants that point somewhere named (V/ii, subV);
 *   - progressions: the stock of the style (ii–V–I, turnarounds, blues, the bossa schemes), written into the bars in the key;
 *   - reharmonization: the standard moves (a related ii before a dominant, the tritone substitute, colours chosen by
 *     where the chord goes, back to plain sevenths);
 *   - a bass line from the chords: walking, two-feel, bossa, or roots;
 *   - improvisation: the scale of each chord in its context and the pentatonics over it, from the notebook's own
 *     chord-scale and pentatonic chapters.
 */
import { chordScale, type ChordScale, type ScaleContext } from '../../chords/scales'
import { ladderOf } from '../../pentatonics/ladders'
import { parseChord, type ParsedChord } from '../../../theory/chordParse'
import { INST } from '../../../theory/instrument'
import { mod, nm } from '../../../theory/notes'
import { barTicks, cleanSong, keyOf, midiOfS, spellMidi, TPQ, type SChord, type SNote, type Song } from './song'
import { ctxOf, keyHome, type Ctx } from './suggest'
import { analyseModern, analysePatterns, readChords } from './harmonyModern'

const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SHARPISH = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const NUM = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII']
const isMin = (q: string) => /^m(?!aj)/.test(q) || q.startsWith('dim')
const rootName = (pc: number, q: string) => (isMin(q) ? SHARPISH : FLAT)[mod(pc, 12)]
const nextId = (s: Song) => Math.max(0, ...s.notes.map((n) => n.id), ...s.chords.map((c) => c.id)) + 1

/** The chord symbol without its root and its slash bass: "m7♭5", "13", "maj9". */
function qualityOf(sym: string): string {
  const m = sym.replace(/♭/g, 'b').replace(/♯/g, '#').match(/^[A-G][#b]?(.*?)(\/[A-G][#b]?)?$/)
  return m ? m[1] : ''
}

// ───────────── analysis ─────────────

/** A key the music passes through: its tonic and its mode. */
export interface KeyArea {
  tonic: number
  minor: boolean
}

/** How well a chord belongs to a key: 0 or less for the key's own chords (its tonic and dominant most), more the further it is. */
function belongs(root: number, kind: Ctx['kind'], k: KeyArea): number {
  const d = mod(root - k.tonic, 12)
  if (!k.minor) {
    if (d === 0 && kind === 'maj') return -0.6
    if (d === 7 && kind === 'dom') return -0.3
    if (d === 2 && kind === 'min') return -0.2
    if ((d === 4 || d === 9) && kind === 'min') return 0
    if (d === 5 && kind === 'maj') return 0
    if (d === 11 && kind === 'hdim') return 0.1
    // the blues: the tonic and the IV as dominant sevenths are at home in a major key
    if (kind === 'dom' && d === 0) return 0.4
    if (kind === 'dom' && d === 5) return 0.5
    if (kind === 'dom' && [9, 11, 2, 4].includes(d)) return 1.2 // a secondary dominant
    if (kind === 'dom' && (d === 1 || d === 10)) return 1.5 // tritone substitute, backdoor
    if ((d === 5 && kind === 'min') || (kind === 'maj' && [1, 3, 8].includes(d)) || (d === 2 && kind === 'hdim')) return 1.6 // borrowed
    if (kind === 'dim') return 1.5
    // any dominant can be someone's V or its substitute, any minor seventh someone's ii: far, but not foreign
    return kind === 'dom' ? 1.7 : kind === 'min' ? 2.2 : 3
  }
  if (d === 0 && kind === 'min') return -0.6
  if (d === 7 && kind === 'dom') return -0.3
  if (d === 2 && kind === 'hdim') return -0.2
  if (d === 5 && kind === 'min') return 0
  if (d === 8 && kind === 'maj') return 0
  if (d === 3 && kind === 'maj') return 0.2
  if (d === 10 && kind === 'dom') return 0.3
  if (d === 8 && kind === 'dom') return 0.9 // the ♭VI7 of the minor key (an Aeolian colour, or the German sixth)
  if (d === 11 && kind === 'dim') return 0.3
  if (d === 7 && kind === 'min') return 0.6
  if (d === 2 && kind === 'min') return 1
  if (kind === 'dom' && [0, 2, 5, 1].includes(d)) return 1.3
  if (d === 9 && kind === 'hdim') return 0.8
  if (kind === 'dim') return 1.5
  return kind === 'dom' ? 1.7 : kind === 'min' ? 2.2 : 3
}

/**
 * The key each chord is heard in. A piece does not stay in the key of its signature: it leans on other keys for a few
 * bars (a ii–V–I somewhere else, the relative minor). All 24 keys are tried for every chord, and the path through the
 * piece is chosen at once: each chord in the key it belongs to best, and a price for every change of key (a small one
 * between a major key and its relative minor, which share their notes). So one borrowed chord does not make a new key,
 * and a real ii–V–I elsewhere does.
 */
export function keyAreas(song: Song): Map<number, KeyArea> {
  const cs = [...song.chords].sort((a, b) => a.t - b.t)
  const X = cs.map((c) => ctxOf(c.sym))
  const keys: KeyArea[] = []
  for (let t = 0; t < 12; t++) keys.push({ tonic: t, minor: false }, { tonic: t, minor: true })
  const home = keyHome(song.key)
  const homeMinor = mod(home.major + 9, 12)
  // The signature is the writer's own word on the key: the pair (its major key and the relative minor) is at home all
  // through the piece, and the piece starts in the key the signature names, so a first chord that fits both (Fm7 in
  // A♭: VIm7, or Im7 of F minor) is read in the key of the signature, and leaving it costs more at the start.
  const signature: KeyArea = home.minor ? { tonic: homeMinor, minor: true } : { tonic: home.major, minor: false }
  const prior = (k: KeyArea) => ((!k.minor && k.tonic === home.major) || (k.minor && k.tonic === homeMinor) ? -0.8 : 0)
  const move = (a: KeyArea, b: KeyArea) => {
    if (a.tonic === b.tonic && a.minor === b.minor) return 0
    const relative = (!a.minor && b.minor && mod(a.tonic + 9, 12) === b.tonic) || (a.minor && !b.minor && mod(a.tonic + 3, 12) === b.tonic)
    return relative ? 0.5 : a.tonic === b.tonic ? 1.4 : 2.2
  }
  const start = (k: KeyArea) => (move(signature, k) === 0 ? 0 : move(signature, k) + 0.6)
  // A dominant that resolves down a fifth onto a chord is the best proof of that chord's key (V7–I, V7–i): the pair
  // counts for the key of the target on top of what each chord is worth there, and so, less, does the ii before it.
  const tonicOf = (i: number, k: KeyArea) => {
    const t = X[i]
    return !!t && t.root === k.tonic && (t.kind === 'maj' ? !k.minor : t.kind === 'min' && k.minor)
  }
  const cadence = (i: number, k: KeyArea) => {
    const a = X[i]
    const b = X[i + 1]
    if (!a || !b) return 0
    if (a.kind === 'dom' && mod(a.root - b.root, 12) === 7 && tonicOf(i + 1, k)) return -1
    if (minorish(a) && b.kind === 'dom' && mod(a.root - b.root, 12) === 7 && X[i + 2] && mod(b.root - X[i + 2]!.root, 12) === 7 && tonicOf(i + 2, k)) return -0.5
    return 0
  }
  const here = (i: number, k: KeyArea) => (X[i] ? belongs(X[i]!.root, X[i]!.kind, k) : 0) + prior(k) + cadence(i, k)
  const out = new Map<number, KeyArea>()
  if (!cs.length) return out
  let cost = keys.map((k) => here(0, k) + start(k))
  const back: number[][] = []
  for (let i = 1; i < cs.length; i++) {
    const row: number[] = []
    cost = keys.map((k, kk) => {
      let best = Infinity
      let arg = 0
      keys.forEach((p, pp) => {
        const v = cost[pp] + move(p, k)
        if (v < best) (best = v), (arg = pp)
      })
      row.push(arg)
      void kk
      return best + here(i, k)
    })
    back.push(row)
  }
  let j = cost.indexOf(Math.min(...cost))
  const pick = [j]
  for (let i = back.length - 1; i >= 0; i--) pick.unshift((j = back[i][j]))
  // A key area needs evidence: its own tonic chord, or its dominant. The relative key of the signature that has neither
  // (Em7♭5 A7 Cm7 F7 in B♭: no G minor chord, no D7) is only the signature's own notes read from another degree, so it is
  // not chosen over the signature's key: a ii–V that does not resolve, at the start, does not make a new key.
  const path = pick.map((j) => keys[j])
  const relativeOfSignature = (k: KeyArea) => k.minor !== signature.minor && k.tonic === mod(signature.tonic + (signature.minor ? 3 : 9), 12)
  for (let s = 0; s < path.length; ) {
    let e = s
    while (e + 1 < path.length && path[e + 1] === path[s]) e++
    const k = path[s]
    if (relativeOfSignature(k)) {
      let evidence = false
      for (let m = s; m <= e && !evidence; m++) evidence = tonicOf(m, k) || (X[m]?.kind === 'dom' && X[m]!.root === mod(k.tonic + 7, 12))
      if (!evidence) for (let m = s; m <= e; m++) path[m] = signature
    }
    s = e + 1
  }
  cs.forEach((c, i) => out.set(c.id, path[i]))
  return out
}

const KEYNAME = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
const KEYNAME_MIN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']
export const keyName = (k: KeyArea) => (k.minor ? KEYNAME_MIN[k.tonic] + ' minor' : KEYNAME[k.tonic] + ' major')

/** The chords in time order with what the analysis needs of each: its kind and root, and the key it is heard in. */
function analysed(song: Song) {
  const cs = [...song.chords].sort((a, b) => a.t - b.t)
  // a hybrid chord (B♭/C) is read as the chord of its bass (C9sus4); the others as written
  const { X, M: MC } = readChords(cs, song.bars * barTicks(song))
  const areas = keyAreas(song)
  const K = cs.map((c) => areas.get(c.id) ?? null)
  // A few chords that would be "another key" with no cadence in them are not a modulation: they are colours of the key
  // before them (modal interchange). A stretch of three chords or fewer, with no dominant that resolves inside it or
  // into it, stays in the key it came from.
  const same = (p: KeyArea | null, q: KeyArea | null) => !!p && !!q && p.tonic === q.tonic && p.minor === q.minor
  const cadence = (i: number) => !!X[i] && !!X[i + 1] && X[i]!.kind === 'dom' && [7, 1].includes(mod(X[i]!.root - X[i + 1]!.root, 12))
  for (let i = 1; i < cs.length; ) {
    if (!K[i] || !K[i - 1] || same(K[i], K[i - 1])) {
      i++
      continue
    }
    let j = i
    while (j + 1 < cs.length && same(K[j + 1], K[i])) j++
    const short = j - i + 1 <= 3
    let cad = cadence(i - 1)
    for (let m = i; m < j; m++) cad = cad || cadence(m)
    if (short && !cad && j + 1 < cs.length) {
      for (let m = i; m <= j; m++) K[m] = K[i - 1]
      i = j + 1
    } else i = j + 1
  }
  // Tonicization is not modulation. A key area that only leans on a chord of the key before it (a V7 or a ii–V aimed at a
  // diatonic degree that is not the tonic: V7/VIm, V7/IV, IIm7♭5/IIIm) is no new key: its chords stay in the key before
  // it, and the target keeps its own degree. A tonic OUTSIDE the key before it (a ii–V–I in E♭ inside C) is a modulation
  // and keeps its area. One exception: the relative key reached by a full dominant and left alone (nothing falls a fifth from
  // it), after a cadence in the key before, is where the music comes to rest: an area of its own (Autumn Leaves).
  const nonTonic = (x: Ctx, k: KeyArea) => mod(x.root - k.tonic, 12) !== 0
  const fits = (i: number, k: KeyArea, depth = 0): boolean => {
    const a = X[i]
    const b = X[i + 1]
    if (!a) return true
    if (belongs(a.root, a.kind, k) <= 0.7) return true
    if (!b || depth > 8) return false
    const down = mod(a.root - b.root, 12)
    if (a.kind === 'dom' && (down === 7 || down === 1)) return nonTonic(b, k) && fits(i + 1, k, depth + 1)
    if (minorish(a) && b.kind === 'dom' && down === 7) return fits(i + 1, k, depth + 1)
    return false
  }
  // the relative key of P (its relative minor, or its relative major) closed by a full dominant that nothing follows
  // down a fifth, after a cadence in P itself: two keys that share their notes, each with its own cadence
  const resting = (e: number, s: number, P: KeyArea, Q: KeyArea) => {
    const a = X[e]
    const before = X[e - 1]
    const next = X[e + 1]
    const relative = Q.minor !== P.minor && Q.tonic === mod(P.tonic + (P.minor ? 3 : 9), 12)
    if (!relative || !a || a.root !== Q.tonic || a.kind !== (Q.minor ? 'min' : 'maj')) return false
    if (!before || before.kind !== 'dom' || mod(before.root - a.root, 12) !== 7) return false
    if (next && mod(a.root - next.root, 12) === 7) return false
    for (let m = 0; m + 1 < s; m++) if (X[m]?.kind === 'dom' && X[m + 1] && X[m + 1]!.root === P.tonic && mod(X[m]!.root - P.tonic, 12) === 7) return true
    return false
  }
  for (let s = 1; s < cs.length; ) {
    if (!K[s] || !K[s - 1] || same(K[s], K[s - 1])) {
      s++
      continue
    }
    const P = K[s - 1]!
    let e = s
    while (e + 1 < cs.length && same(K[e + 1], K[s])) e++
    let all = true
    for (let m = s; m <= e && all; m++) all = fits(m, P)
    if (all && !resting(e, s, P, K[s]!)) for (let m = s; m <= e; m++) K[m] = P
    s = e + 1
  }
  // A chord that only prepares the next one is heard in the key of what it prepares: a dominant that resolves (down a
  // fifth or a half step), and the ii before such a dominant. Read from the end, so a whole ii–V–I takes the key of its I.
  for (let i = cs.length - 2; i >= 0; i--) {
    const a = X[i]
    const b = X[i + 1]
    if (!a || !b || !K[i + 1]) continue
    const down = mod(a.root - b.root, 12)
    if (a.kind === 'dom' && (down === 7 || down === 1)) K[i] = K[i + 1]
    else if ((a.kind === 'min' || a.kind === 'hdim') && b.kind === 'dom' && (down === 7 || down === 1)) K[i] = K[i + 1]
  }
  // The Picardy third: a close on the major chord of the tonic of a minor key area (Cm Fm G7 C) is that key with a raised
  // third, not a new key: the last two or three chords, a V7 and its major tonic, stay in the minor key.
  const n = cs.length - 1
  if (n > 1 && X[n]?.kind === 'maj' && K[n] && !K[n]!.minor && X[n]!.root === K[n]!.tonic) {
    let s = n
    while (s - 1 >= 0 && same(K[s - 1], K[n]) && n - s < 2) s--
    const before = s > 0 ? K[s - 1] : null
    if (before && before.minor && before.tonic === K[n]!.tonic && !same(before, K[n])) for (let m = s; m <= n; m++) K[m] = before
  }
  // A deceptive cadence does not change the key: the V of a key that goes up a step (V7 → VIm, V7 → ♭VI) is still in
  // that key, and so are the chords after it for as long as they belong to it.
  for (let i = 0; i + 1 < cs.length; i++) {
    const a = X[i]
    const b = X[i + 1]
    const k = K[i]
    const other = K[i + 1]
    if (!a || !b || !k || !other || (other.tonic === k.tonic && other.minor === k.minor)) continue
    const up = mod(b.root - a.root, 12)
    if (a.kind !== 'dom' || mod(a.root - k.tonic, 12) !== 7 || !(up === 1 || up === 2)) continue
    for (let j = i + 1; j < cs.length && K[j] === other && X[j] && belongs(X[j]!.root, X[j]!.kind, k) <= 0.7; j++) K[j] = k
  }
  // Modern harmony: a vamp or a held chord that is a mode, a sus chord that is a tonic. Its chords are heard in the key of
  // the mode (D Dorian is "D minor", G Mixolydian "G major"), whatever the cadence rules above made of them.
  const M = analyseModern(MC)
  M.areas.forEach((a) => {
    const k = { tonic: a.tonic, minor: a.minor }
    for (let i = a.s; i <= a.e; i++) if (K[i]) K[i] = k
  })
  // Second batch (harmonyModern.ts): a side-slipped ii–V is heard in the key a half step off the real one, and a chromatic approach
  // chord in the key of the chord it leans into.
  const P = cs.map((c) => {
    const r = parseChord(c.sym)
    return r.ok ? r.chord : null
  })
  const PT = analysePatterns(MC, P, K, M, thirdsOf(X))
  PT.slips.forEach((s) => {
    for (let i = s.s; i <= s.e; i++) if (K[i]) K[i] = s.key
  })
  PT.approaches.forEach((a) => {
    if (K[a.to]) K[a.at] = K[a.to]
  })
  return { cs, X, K, M, MC, P, PT }
}

/**
 * Key centres a third apart: three major chords or more (each with or without its own V, or its own ii–V, before it) whose roots
 * step by the same major or minor third. `s`..`e` are the first and last of those chords.
 */
function thirdsOf(X: (Ctx | null)[]): { s: number; e: number; major: boolean }[] {
  const out: { s: number; e: number; major: boolean }[] = []
  const tonics = X.map((_, i) => i).filter((i) => X[i]?.kind === 'maj')
  // the chords between two centres: nothing, a V, or a ii–V that falls onto the centre
  const lead = (t: number, u: number) => {
    if (u - t <= 2) return true
    return u - t === 3 && !!X[u - 2] && !!X[u - 1] && minorish(X[u - 2]!) && X[u - 1]!.kind === 'dom' && mod(X[u - 2]!.root - X[u - 1]!.root, 12) === 7 && mod(X[u - 1]!.root - X[u]!.root, 12) === 7
  }
  for (let a = 0; a + 2 < tonics.length; ) {
    let b = a
    const step = mod(X[tonics[a + 1]]!.root - X[tonics[a]]!.root, 12)
    if ([3, 4, 8, 9].includes(step)) while (b + 1 < tonics.length && lead(tonics[b], tonics[b + 1]) && mod(X[tonics[b + 1]]!.root - X[tonics[b]]!.root, 12) === step) b++
    if (b - a >= 2) out.push({ s: tonics[a], e: tonics[b], major: step === 4 || step === 8 })
    a = Math.max(b, a + 1)
  }
  return out
}

/** The key every chord is heard in, with what the analysis knows (a dominant in the key of its target, a deceptive cadence in its own). */
export function localKeys(song: Song): Map<number, KeyArea> {
  const { cs, K } = analysed(song)
  const out = new Map<number, KeyArea>()
  cs.forEach((c, i) => K[i] && out.set(c.id, K[i]!))
  return out
}

/**
 * Where a chord that is not of its key comes from, in words: modal interchange (a chord borrowed from the parallel
 * minor or major, or from a mode on the same tonic). Chords of the key, and chords that only prepare the next one
 * (secondary dominants and their related ii, the chords named II…/x), are not here.
 */
export function borrowings(song: Song): Map<number, string> {
  const { cs, X, K, M } = analysed(song)
  const out = new Map<number, string>()
  cs.forEach((c, i) => {
    const me = X[i]
    const k = K[i]
    if (!me || !k) return
    // the chords of a mode are its own, not borrowed
    if (M.areaOf[i]) return
    const next = X[i + 1]
    const down = next ? mod(me.root - next.root, 12) : -1
    // a related ii (named II…/x in the numerals) is a preparation, not a colour: Cm7 before F7 B♭7 in F
    if (iiTarget(X, K, i)) return
    // a chord on its way down a fifth or a half step is doing a dominant's (or a ii's) work: not a borrowed colour
    if (me.kind === 'dom' && (down === 7 || down === 1)) return
    // … and so is the ii of a dominant that resolves like that: Dm7 G7 Cmaj7, but not Fm7 B♭7 Cmaj7 (the backdoor pair goes
    // up a whole step to the I, so both chords are borrowed), and not the ø of a major key (Dm7♭5 in C comes from C minor)
    const goesOn = !!X[i + 2] && !!next && [7, 1].includes(mod(next.root - X[i + 2]!.root, 12))
    const iiOfMinor = me.kind === 'hdim' && !k.minor && mod(me.root - k.tonic, 12) === 2
    if (minorish(me) && next?.kind === 'dom' && (down === 7 || down === 1) && goesOn && !iiOfMinor) return
    // back-cycling: a ii put a fifth over a ii
    if (minorish(me) && next && minorish(next) && down === 7) return
    const d = mod(me.root - k.tonic, 12)
    const tonic = (k.minor ? KEYNAME_MIN : KEYNAME)[k.tonic]
    const say = (mode: string, what: string) => out.set(c.id, `${what}: borrowed from ${tonic} ${mode}`)
    if (!k.minor) {
      if (d === 5 && me.kind === 'min') say('minor (the parallel minor)', 'the minor IV')
      else if (d === 2 && me.kind === 'hdim') say('minor (the parallel minor)', 'the half-diminished II')
      else if (d === 8 && me.kind === 'maj') say('minor (the parallel minor)', 'the ♭VI')
      else if (d === 3 && me.kind === 'maj') say('minor (the parallel minor)', 'the ♭III')
      else if (d === 10 && (me.kind === 'maj' || me.kind === 'dom')) say(me.kind === 'dom' ? 'minor (the backdoor dominant)' : 'Mixolydian or minor', 'the ♭VII')
      else if (d === 1 && me.kind === 'maj') say('Phrygian (the Neapolitan chord)', 'the ♭II')
      else if (d === 7 && me.kind === 'min') say('Mixolydian', 'the minor V')
      else if (d === 0 && me.kind === 'min') say('minor (the parallel minor)', 'the minor I')
      else if (d === 6 && me.kind === 'hdim') say('Lydian', 'the ♯IV half-diminished')
    } else {
      if (d === 5 && (me.kind === 'maj' || me.kind === 'dom')) say('Dorian (or melodic minor)', 'the major IV')
      else if (d === 2 && me.kind === 'min') say('Dorian', 'the minor II')
      else if (d === 9 && me.kind === 'hdim') say('Dorian (or melodic minor)', 'the VI half-diminished')
      else if (d === 1 && me.kind === 'maj') say('Phrygian (the Neapolitan chord)', 'the ♭II')
      else if (d === 0 && me.kind === 'maj') say('major (the parallel major: a Picardy third)', 'the major I')
      else if (d === 7 && me.kind === 'min') say('natural minor (Aeolian)', 'the minor V')
    }
  })
  return out
}

const minorish = (c: Ctx) => c.kind === 'min' || c.kind === 'hdim'

/**
 * The target a chord is the related ii of: the minor (or half-diminished) chord before a dominant that falls a fifth or a
 * half step, when that dominant goes on to a non-tonic chord (or is the blues' tonic dominant that heads for the IV).
 * '' when the chord is no related ii (or is one of the key's own ii chords, which need no name).
 */
function iiTarget(X: (Ctx | null)[], K: (KeyArea | null)[], i: number): string {
  const me = X[i]
  const k = K[i]
  const next = X[i + 1]
  const after = X[i + 2] ?? null
  if (!me || !k || !next || !minorish(me) || next.kind !== 'dom') return ''
  const down = mod(me.root - next.root, 12)
  if (down !== 7 && down !== 1) return ''
  const goes = after ? mod(next.root - after.root, 12) : -1
  const tonicDom = !after && !k.minor && mod(next.root - k.tonic, 12) === 0 && down === 7
  const degree = (c: Ctx) => NUM[mod(c.root - k.tonic, 12)] + (minorish(c) ? 'm' : '')
  const target = tonicDom ? 'IV' : after && (goes === 7 || goes === 1) && mod(after.root - k.tonic, 12) !== 0 ? degree(after) : ''
  return target && (belongs(me.root, me.kind, k) > 0.5 || me.kind === 'hdim') ? target : ''
}

/**
 * The tonic as a dominant seventh that goes to the IV (a blues: C7 F7 C7, G7 Cm7 G7 in G): the chord is the I7, not the V7 of
 * the IV, and nothing resolves from it. The chord is a dominant on the tonic of its key area, a fifth above the next chord, and
 * the next chord is a dominant too (I7 – IV7) or the key area opens on a dominant seventh on its own tonic. Not when its own ii
 * has just prepared it, and not after the major-seventh or sixth form of the tonic (Cmaj7 C7 F): then the tonic has been heard.
 */
function bluesTonic(X: (Ctx | null)[], K: (KeyArea | null)[], i: number): boolean {
  const me = X[i]
  const next = X[i + 1]
  const k = K[i]
  if (!me || !next || !k || me.kind !== 'dom' || k.minor || mod(me.root - k.tonic, 12) !== 0 || mod(me.root - next.root, 12) !== 7) return false
  if (!!X[i - 1] && minorish(X[i - 1]!) && mod(X[i - 1]!.root - me.root, 12) === 7) return false
  if (next.kind === 'dom') return true
  const same = (a: number, b: number) => !!K[a] && !!K[b] && K[a]!.tonic === K[b]!.tonic && K[a]!.minor === K[b]!.minor
  let s = i
  while (s > 0 && same(s - 1, i)) s--
  const first = X[s]
  const before = X[i - 1]
  const afterTonic = !!before && before.kind === 'maj' && before.root === me.root
  return !afterTonic && !!first && first.kind === 'dom' && k.tonic === first.root
}

/**
 * The Roman numeral of every chord, each in the key it is heard in. Where the key changes, the numeral is headed by
 * the new key ("B♭: IIm9"). A chord is named by what it does, when it does something:
 *   V7/x      a dominant that resolves down a fifth to a chord that is not the tonic;
 *   subV7/x   a dominant that resolves down a half step (a tritone substitute);
 *   II…/x     the ii that goes with such a dominant ("IIm7/II  V7/II  IIm7"), and a chord foreign to the key that falls
 *             a fifth onto a ii or a V: it is the ii of the key a step below it ("IIm7♭5/V": back-cycling);
 * and by its degree in the key otherwise.
 */
export function romans(song: Song): Map<number, string> {
  return romansDetail(song).out
}

/** The numerals, and the chords whose numeral a functional rule wrote (V7/x, subV7, II…/x, a diminished chord's, a hybrid's …) and not just the degree. */
function romansDetail(song: Song): { out: Map<number, string>; named: Set<number> } {
  const { cs, X, K: K0, M, MC, PT } = analysed(song)
  // inside a Coltrane substitution the numerals are read from the home I: Dm7 E♭7 A♭maj7 B7 Emaj7 G7 Cmaj7 is IIm7 V7/♭VI ♭VImaj7 V7/III IIImaj7 V7 Imaj7
  const K = K0.map((k, i) => PT.coltrane.find((c) => i >= c.s && i <= c.e)?.home ?? k)
  const lent = borrowings(song)
  const out = new Map<number, string>()
  const named = new Set<number>()
  let last: KeyArea | null = null
  const deg = (pc: number, k: KeyArea) => NUM[mod(pc - k.tonic, 12)]
  const targetOf = (c: Ctx, k: KeyArea) => deg(c.root, k) + (minorish(c) ? 'm' : '')
  cs.forEach((c, i) => {
    const me = X[i]
    const k = K[i]
    if (!me || !k) return
    // a diminished chord is always written with the degree sign: I°7, ♯IV°7
    // a hybrid chord has the quality of the chord it is read as (B♭/C: V9sus4)
    const q = MC[i]?.hyb ? MC[i]!.hyb!.q : qualityOf(c.sym).replace(/b/g, '♭').replace(/#/g, '♯').replace(/^dim/, '°')
    const d = mod(me.root - k.tonic, 12)
    const next = X[i + 1] ?? null
    let label = NUM[d] + q
    const down = next ? mod(me.root - next.root, 12) : -1
    // inside a mode a chord is its degree of the mode, whatever it would be called in a progression
    if (M.areaOf[i]) {
      if (!last || last.tonic !== k.tonic || last.minor !== k.minor) label = `${k.minor ? KEYNAME_MIN[k.tonic] + 'm' : KEYNAME[k.tonic]}: ${label}`
      last = k
      out.set(c.id, label)
      return
    }
    if (me.kind === 'dom' && !next && d === 0 && !k.minor && !!X[i - 1] && minorish(X[i - 1]!) && mod(X[i - 1]!.root - me.root, 12) === 7) {
      // the tonic dominant that ends the piece after its own ii: it is on its way to the IV (V7/IV)
      label = 'V7/IV'
    } else if (me.kind === 'dom' && next) {
      const nd = mod(next.root - k.tonic, 12)
      // the blues: the tonic as a dominant going to a IV that is a dominant too is the I7 (I7 – IV7), unless its own ii
      // has just prepared it; going to a IV that is a major or a minor chord it is V7/IV (C7 – Fmaj7)
      if (bluesTonic(X, K, i)) label = 'I' + q
      // in a minor key the dominant on the subtonic is that key's own ♭VII7 (the V of its ♭III), not a secondary dominant
      else if (down === 7 && k.minor && d === 10) label = '♭VII' + q
      else if (down === 7 && nd !== 0) label = `V7/${targetOf(next, k)}`
      else if (down === 7 && d === 7) label = 'V' + q
      else if (down === 1) label = nd === 0 ? 'subV7' : `subV7/${targetOf(next, k)}`
    } else if (me.kind === 'dim') {
      // A diminished chord is named from the chord it leaves when it is a half step from where it goes (♯I°7 on the way up,
      // ♭III°7 on the way down), and otherwise from the chord before it when that is a half step away (♯IV°7 rising from
      // IV); the leading tone's own chord stays VII°7. A plain degree only: never a ♯ or ♭ on top of one.
      const toNext = next ? mod(next.root - me.root, 12) : -1
      const fromPrev = X[i - 1] ? mod(me.root - X[i - 1]!.root, 12) : -1
      const lean = toNext === 1 ? 1 : toNext === 11 ? -1 : fromPrev === 1 ? 1 : fromPrev === 11 ? -1 : 0
      const from = lean ? NUM[mod(d - lean, 12)] : ''
      label = (lean && !/[♭♯]/.test(from) ? (lean > 0 ? '♯' : '♭') + from : NUM[d]) + q
    } else if (minorish(me) && next) {
      // the ii of a dominant that is itself going somewhere else than home
      if (next.kind === 'dom' && (down === 7 || down === 1)) {
        const target = iiTarget(X, K, i)
        if (target) label = `II${q}/${target}`
      }
      // back-cycling: a chord that is not of the key falls a fifth onto a ii or a V: the ii of the key a step below it
      else if (down === 7 && (minorish(next) || next.kind === 'dom') && belongs(me.root, me.kind, k) > 0.5) label = `II${q}/${deg(me.root + 10, k)}`
    }
    // A dominant seventh on II, III, VI or VII of a major key (or on I or II of a minor one) is the secondary dominant of the
    // degree a fifth below it, whether or not that chord follows: D7 in C is V7/V when it falls to G7, when its ii comes
    // first (D7 Dm7 G7 C), when it slides into Dm7 and when nothing follows. A dominant that already has a name from where it
    // goes (a resolution, a tritone substitute, a blues I7) keeps it; the backdoor ♭VII7 and the tritone ♭II7 keep their degree.
    if (me.kind === 'dom' && label === NUM[d] + q) {
      const target = (k.minor ? { 0: 'IVm', 2: 'V' } : { 2: 'V', 4: 'VIm', 9: 'IIm', 11: 'IIIm' })[d as 0]
      if (target) label = `V7/${target}`
    }
    if (label !== NUM[d] + q || MC[i]?.hyb || me.kind === 'dim') named.add(c.id)
    // MI: modal interchange, a chord borrowed from a mode on the same tonic
    if (lent.has(c.id)) label += ' ᴹᴵ'
    if (!last || last.tonic !== k.tonic || last.minor !== k.minor) label = `${k.minor ? KEYNAME_MIN[k.tonic] + 'm' : KEYNAME[k.tonic]}: ${label}`
    last = k
    out.set(c.id, label)
  })
  return { out, named }
}

/** The mode heard at a chord that is inside a modal passage (a vamp, a held chord, a sus tonic): "D Dorian", "G Mixolydian". */
export function modes(song: Song): Map<number, string> {
  const { cs, M } = analysed(song)
  const out = new Map<number, string>()
  cs.forEach((c, i) => M.areaOf[i] && out.set(c.id, M.areaOf[i]!.name))
  return out
}

/**
 * The chords the analysis has no explanation for: not of the key they are heard in (`belongs` over 0.5), not borrowed,
 * not named by what they do (V7/x, subV7, II…/x, a diminished chord's name, a hybrid's), not in a mode, and in no mark at all
 * (pair or group). The composer shows them with a "?".
 */
export function unsureChords(song: Song): Set<number> {
  const { cs, X, K, M } = analysed(song)
  const lent = borrowings(song)
  const { named } = romansDetail(song)
  const marked = new Set<number>()
  for (const r of relations(song)) {
    marked.add(r.from)
    marked.add(r.to)
    r.ids?.forEach((id) => marked.add(id))
  }
  const out = new Set<number>()
  cs.forEach((c, i) => {
    const me = X[i]
    const k = K[i]
    if (!me || !k || M.areaOf[i]) return
    // the plain triads of the key are its own chords (belongs() leaves out the major V and the minor key's ♭VII)
    const d = mod(me.root - k.tonic, 12)
    const triad = me.kind === 'maj' ? (k.minor ? [3, 8, 10] : [0, 5, 7]) : me.kind === 'min' ? (k.minor ? [0, 5, 7] : [2, 4, 9]) : []
    if (belongs(me.root, me.kind, k) > 0.5 && !triad.includes(d) && !lent.has(c.id) && !named.has(c.id) && !marked.has(c.id)) out.add(c.id)
  })
  return out
}

// ───────────── progressions ─────────────

export interface Progression {
  id: string
  name: string
  group: 'Jazz' | 'Turnarounds' | 'Blues' | 'Bossa' | 'Minor'
  /** In which tonic it is written: the major key of the signature, or its relative minor. */
  home: 'major' | 'minor'
  /** One string a bar: chords as "half steps above the tonic:quality"; two in a bar share it. */
  bars: string[]
  say: string
}

export const PROGRESSIONS: Progression[] = [
  { id: '251', group: 'Jazz', home: 'major', name: 'ii – V – I', bars: ['2:m7', '7:7', '0:maj7', '0:maj7'], say: 'The sentence of jazz harmony: tension prepared, tension, rest.' },
  { id: '251s', group: 'Jazz', home: 'major', name: 'ii – V – I, short', bars: ['2:m7 7:7', '0:maj7'], say: 'The same in two bars: half a bar each for the ii and the V.' },
  { id: 'cycle', group: 'Jazz', home: 'major', name: 'The falling-fifths cycle (Autumn Leaves)', bars: ['2:m7', '7:7', '0:maj7', '5:maj7', '11:m7b5', '4:7b9', '9:m6', '9:m6'], say: 'ii–V–I–IV in the major key, then ii–V–i in its relative minor: every root a fifth below the last.' },
  { id: 'backdoor', group: 'Jazz', home: 'major', name: 'Backdoor ii – V', bars: ['5:m7', '10:7', '0:maj7', '0:maj7'], say: 'iv and ♭VII7, borrowed from minor: home is reached from a whole step below.' },
  { id: 'plagal', group: 'Jazz', home: 'major', name: 'IV – iv – I', bars: ['5:maj7', '5:m6', '0:maj7', '0:maj7'], say: 'The major IV turns minor on its way home: one voice falls by half steps.' },
  { id: 'bridge', group: 'Jazz', home: 'major', name: 'Dominant cycle (rhythm-changes bridge)', bars: ['4:7', '4:7', '9:7', '9:7', '2:7', '2:7', '7:7', '7:7'], say: 'Four dominants, each the V of the next, two bars each.' },
  { id: 'coltrane', group: 'Jazz', home: 'major', name: 'Coltrane cycle', bars: ['0:maj7 3:7', '8:maj7 11:7', '4:maj7 7:7', '0:maj7'], say: 'Three tonics a major third apart, each reached by its own V.' },
  { id: 'ladybird', group: 'Turnarounds', home: 'major', name: 'Lady Bird turnaround', bars: ['0:maj7 3:maj7', '8:maj7 1:maj7'], say: 'Four major sevenths: I, ♭III, ♭VI, ♭II. A turnaround with no dominant in it.' },
  { id: 'turn', group: 'Turnarounds', home: 'major', name: 'I – VI7 – ii – V', bars: ['0:maj7 9:7', '2:m7 7:7'], say: 'The turnaround: two bars that bring the form back to its top.' },
  { id: 'turn3', group: 'Turnarounds', home: 'major', name: 'iii – VI7 – ii – V', bars: ['4:m7 9:7', '2:m7 7:7'], say: 'The same with iii for I: the bass keeps falling in fifths.' },
  { id: 'turnsub', group: 'Turnarounds', home: 'major', name: 'Tritone turnaround', bars: ['0:maj7 3:7', '2:m7 1:7'], say: 'I ♭III7 | ii ♭II7: the dominants replaced by their tritone substitutes, the bass walks down by half steps.' },
  { id: 'rhythm', group: 'Turnarounds', home: 'major', name: 'Rhythm changes, first four', bars: ['0:6 9:7', '2:m7 7:7', '4:m7 9:7', '2:m7 7:7'], say: 'Two turnarounds in a row, the second starting on iii.' },
  { id: 'blues', group: 'Blues', home: 'major', name: 'Jazz blues, 12 bars', bars: ['0:7', '5:7', '0:7', '7:m7 0:7', '5:7', '6:dim7', '0:7', '4:m7b5 9:7b9', '2:m7', '7:7', '0:7 9:7', '2:m7 7:7'], say: 'The blues with its jazz clothes on: a ii–V into the IV, a passing diminished, a ii–V–I at the end.' },
  { id: 'mblues', group: 'Blues', home: 'minor', name: 'Minor blues, 12 bars', bars: ['0:m7', '5:m7', '0:m7', '0:m7', '5:m7', '5:m7', '0:m7', '0:m7', '8:7', '7:7b9', '0:m7', '2:m7b5 7:7b9'], say: 'i and iv, then ♭VI7 – V7 home.' },
  { id: 'bossa1', group: 'Bossa', home: 'major', name: 'I – II7 – ii – ♭II7 (bossa, 8 bars)', bars: ['0:maj7', '0:maj7', '2:7', '2:7', '2:m7', '1:7', '0:maj7', '1:7'], say: 'The bossa scheme: the major II7 that does not resolve as a V, then home by the tritone substitute.' },
  { id: 'bossa2', group: 'Bossa', home: 'major', name: 'Descending bossa (8 bars)', bars: ['0:maj7', '11:m7b5 4:7b9', '9:m7', '7:m7 0:7', '5:maj7', '5:m6', '4:m7 9:7', '2:m7 7:7'], say: 'The bass comes down the scale, each step reached by its own ii–V.' },
  { id: 'bossam', group: 'Bossa', home: 'minor', name: 'Minor bossa (8 bars)', bars: ['0:m9', '0:m9', '5:m9', '5:m9', '2:m7b5', '7:7b9', '0:m6/9', '0:m6/9'], say: 'i, iv, then ii–V–i: the minor bossa standard scheme.' },
  { id: '251m', group: 'Minor', home: 'minor', name: 'ii – V – i (minor)', bars: ['2:m7b5', '7:7b9', '0:m6', '0:m6'], say: 'The minor sentence: half-diminished, a dominant with its ♭9, the minor tonic at rest on its 6th.' },
  { id: 'turnm', group: 'Minor', home: 'minor', name: 'Minor turnaround', bars: ['0:m6 9:m7b5', '2:m7b5 7:7b9'], say: 'i – viø – iiø – V: two bars back to the top.' },
  { id: 'cliche', group: 'Minor', home: 'minor', name: 'Line cliché', bars: ['0:m', '0:m(maj7)', '0:m7', '0:m6'], say: 'One minor chord, one voice walking down from the root: 8, 7, ♭7, 6.' },
  { id: 'andal', group: 'Minor', home: 'minor', name: 'i – ♭VII – ♭VI – V', bars: ['0:m7', '10:7', '8:maj7', '7:7b9'], say: 'The descending minor cadence.' },
]

/** Write a progression into the piece from bar `bar` on, in the piece's key. The bars it covers lose their old chords; the piece grows when it is too short. */
export function insertProgression(song: Song, p: Progression, bar: number): Song {
  const { major } = keyHome(song.key)
  const tonic = p.home === 'minor' ? mod(major + 9, 12) : major
  const BT = barTicks(song)
  const bars = Math.min(64, Math.max(song.bars, bar + p.bars.length))
  const from = bar * BT
  const to = Math.min(bars, bar + p.bars.length) * BT
  let id = nextId(song)
  const chords: SChord[] = song.chords.filter((c) => c.t < from || c.t >= to)
  p.bars.forEach((b, i) => {
    if (bar + i >= bars) return
    const toks = b.split(' ')
    toks.forEach((tk, k) => {
      const [off, q] = tk.split(':')
      chords.push({ id: id++, t: (bar + i) * BT + Math.round((k * BT) / toks.length / TPQ) * TPQ, sym: rootName(tonic + +off, q) + q })
    })
  })
  return cleanSong({ ...song, bars, chords })
}

// ───────────── reharmonization ─────────────

export type Reharm = 'related2' | 'tritone' | 'colour' | 'plain'
export const REHARMS: { id: Reharm; name: string; say: string }[] = [
  { id: 'related2', name: 'Put a ii before each V', say: 'A dominant that lasts a bar or more gives its first half to its related ii (iiø when it goes to minor).' },
  { id: 'tritone', name: 'Tritone substitutes', say: 'Each dominant that falls a fifth is replaced by the dominant a tritone away: the bass then slides down by half steps.' },
  { id: 'colour', name: 'Colours by destination', say: 'Dominants take 13 going to major, ♭9 going to minor, ♯11 when they do not resolve; major chords take the 9, minor chords the 9.' },
  { id: 'plain', name: 'Back to plain sevenths', say: 'Every chord reduced to its seventh chord: the skeleton, to start again from.' },
]

/** Apply one standard reharmonization to the chords that start in [from, to). */
export function reharmonize(song: Song, how: Reharm, from: number, to: number): Song {
  const cs = [...song.chords].sort((a, b) => a.t - b.t)
  const BT = barTicks(song)
  const end = song.bars * BT
  let id = nextId(song)
  const out: SChord[] = []
  cs.forEach((c, i) => {
    const inRange = c.t >= from && c.t < to
    const me = ctxOf(c.sym)
    const next = ctxOf(cs[i + 1]?.sym ?? null)
    const until = cs[i + 1]?.t ?? end
    const falls = !!next && me != null && mod(me.root - next.root, 12) === 7
    const toMinor = next?.kind === 'min' || next?.kind === 'hdim'
    if (!inRange || !me) return void out.push(c)
    const q = qualityOf(c.sym)
    if (how === 'related2') {
      const prev = ctxOf(cs[i - 1]?.sym ?? null)
      const hasTwo = !!prev && mod(prev.root - me.root, 12) === 7 && (prev.kind === 'min' || prev.kind === 'hdim')
      // room for two chords: at least two beats, and the halves on whole beats
      if (me.kind === 'dom' && !hasTwo && until - c.t >= TPQ * 2 && ((until - c.t) / 2) % TPQ === 0) {
        const two = toMinor || /b9|alt|b13/.test(q) ? 'm7b5' : 'm7'
        out.push({ ...c, sym: rootName(me.root + 7, two) + two })
        out.push({ id: id++, t: c.t + (until - c.t) / 2, sym: c.sym })
        return
      }
    } else if (how === 'tritone') {
      if (me.kind === 'dom' && falls) return void out.push({ ...c, sym: FLAT[mod(me.root + 6, 12)] + (toMinor ? '7' : '7') })
    } else if (how === 'colour') {
      const plainDom = /^(7|9)$/.test(q)
      if (me.kind === 'dom' && (plainDom || q === '13' || q === '7b9')) return void out.push({ ...c, sym: FLAT[me.root] + (falls ? (toMinor ? '7b9' : '13') : '9#11') })
      if (me.kind === 'maj' && /^(maj7|M7|)$/.test(q)) return void out.push({ ...c, sym: FLAT[me.root] + 'maj9' })
      if (me.kind === 'maj' && q === '6') return void out.push({ ...c, sym: FLAT[me.root] + '6/9' })
      if (me.kind === 'min' && /^(m7|m|min7|-7)$/.test(q)) return void out.push({ ...c, sym: SHARPISH[me.root] + 'm9' })
    } else if (how === 'plain') {
      const r = parseChord(c.sym)
      if (r.ok) {
        const six = r.chord.tones.some((t) => t.role === 'sixth')
        const plain = me.kind === 'dom' ? '7' : me.kind === 'hdim' ? 'm7b5' : me.kind === 'dim' ? 'dim7' : me.kind === 'min' ? (six ? 'm6' : 'm7') : me.kind === 'maj' ? (six ? '6' : 'maj7') : q
        return void out.push({ ...c, sym: rootName(me.root, plain) + plain })
      }
    }
    out.push(c)
  })
  return { ...song, chords: out.sort((a, b) => a.t - b.t) }
}

// ───────────── a bass line from the chords ─────────────

export type LineStyle = 'walk' | 'two' | 'bossa' | 'roots'
export const LINE_STYLES: { id: LineStyle; name: string; say: string }[] = [
  { id: 'walk', name: 'Walking', say: 'Four quarters a bar: the root on the chord, chord tones, and an approach note a half step from the next root.' },
  { id: 'two', name: 'Two-feel', say: 'Root and fifth in half notes, with a pick-up into the next chord: the first chorus of a swing tune.' },
  { id: 'bossa', name: 'Bossa', say: 'Root, the fifth on the "and" of two, and the next root a little early: the bossa bass figure.' },
  { id: 'roots', name: 'Roots', say: 'One long root for each chord: the ground to build on.' },
]

/**
 * Write a bass line into the bars [fromBar, toBar) that have chords and (unless `over`) no notes yet.
 * The line stays in the bass register, moves by the nearest way, and lands on the root where a chord starts.
 */
export function writeLine(song: Song, style: LineStyle, fromBar: number, toBar: number, over: boolean): { song: Song; bars: number; why?: string } {
  if (song.ts[1] !== 4) return { song, bars: 0, why: 'The line writer works in 2/4, 3/4, 4/4 and 5/4 for now.' }
  const BT = barTicks(song)
  const K = keyOf(song.key)
  const lo = Math.max(INST.open[0] + 1, 28)
  const hi = 52
  const cs = [...song.chords].sort((a, b) => a.t - b.t)
  const chordAtT = (t: number) => {
    let best: SChord | null = null
    for (const c of cs) if (c.t <= t) best = c
    return best
  }
  const parsed = new Map<string, ParsedChord | null>()
  const read = (sym: string) => {
    if (!parsed.has(sym)) {
      const r = parseChord(sym)
      parsed.set(sym, r.ok ? r.chord : null)
    }
    return parsed.get(sym)!
  }
  // the pitch class nearest to `near`, inside the register
  const place = (pc: number, near: number, not?: number) => {
    let best = -1
    for (let m = lo; m <= hi; m++) if (mod(m, 12) === pc && m !== not && (best < 0 || Math.abs(m - near) < Math.abs(best - near))) best = m
    return best
  }
  let id = nextId(song)
  let last = 38
  const fresh: SNote[] = []
  let written = 0
  const keep = song.notes.filter((n) => {
    const b = Math.floor(n.t / BT)
    return !(over && b >= fromBar && b < toBar && chordAtT((b + 1) * BT - 1))
  })
  const put = (t: number, d: number, m: number, ch: ParsedChord | null) => {
    const tone = ch?.tones.find((x) => x.pc === mod(m, 12))
    const sp = tone ? { n: tone.note, o: Math.round((m - [0, 2, 4, 5, 7, 9, 11][tone.note.l] - tone.note.a) / 12) - 1 } : spellMidi(m, K, m > last ? 'up' : 'down')
    fresh.push({ id: id++, t, d, ...sp })
    last = m
  }
  for (let b = fromBar; b < Math.min(toBar, song.bars); b++) {
    const from = b * BT
    if (!chordAtT(from + BT - 1)) continue
    if (!over && song.notes.some((n) => n.t >= from && n.t < from + BT)) continue
    written++
    const beats = song.ts[0]
    // the chord of each beat, and the one that follows the bar
    const at = Array.from({ length: beats + 1 }, (_, k) => chordAtT(from + k * TPQ))
    const rootOf = (c: SChord | null) => (c ? (read(c.sym)?.bass?.pc ?? read(c.sym)?.rootPc ?? null) : null)
    const starts = (k: number) => k === 0 || at[k]?.id !== at[k - 1]?.id
    const nextRootAfter = (k: number) => {
      for (let j = k + 1; j <= beats; j++) if (at[j]?.id !== at[k]?.id || j === beats) return { beat: j, pc: rootOf(at[j]) ?? rootOf(at[k]) }
      return { beat: beats, pc: rootOf(at[k]) }
    }
    if (style === 'roots') {
      for (let k = 0; k < beats; k++) {
        if (!starts(k) || rootOf(at[k]) == null) continue
        const nx = nextRootAfter(k)
        const len = (nx.beat - k) * TPQ
        put(from + k * TPQ, [48, 36, 24, 12].find((x) => x <= len) ?? 12, place(rootOf(at[k])!, last), read(at[k]!.sym))
      }
      continue
    }
    if (style === 'bossa' && beats === 4) {
      // two halves: root (dotted quarter), then on the "and" of 2 the fifth (or the next root, early, at the end of the bar)
      for (const h of [0, 2]) {
        const c = at[h]
        const ch = c ? read(c.sym) : null
        if (!ch) continue
        const r = place(ch.bass?.pc ?? ch.rootPc, last)
        put(from + h * TPQ, 18, r, ch)
        const fifth = ch.tones.find((x) => x.role === 'fifth')?.pc ?? mod(ch.rootPc + 7, 12)
        const nextC = at[h + 2]
        const early = h === 2 && nextC && nextC.id !== c!.id ? rootOf(nextC) : null
        put(from + h * TPQ + 18, 6, place(early ?? fifth, r, early == null ? undefined : -1), early != null ? read(nextC!.sym) : ch)
      }
      continue
    }
    if (style === 'two') {
      for (let k = 0; k < beats; k += 2) {
        const c = at[k]
        const ch = c ? read(c.sym) : null
        if (!ch) continue
        const len = Math.min(2, beats - k)
        const isRoot = starts(k) || k === 0
        const fifth = ch.tones.find((x) => x.role === 'fifth')?.pc ?? mod(ch.rootPc + 7, 12)
        const m = place(isRoot ? (ch.bass?.pc ?? ch.rootPc) : fifth, last, isRoot ? undefined : last)
        const nx = nextRootAfter(k)
        // the last quarter of the bar is a pick-up into a new chord
        if (len === 2 && k + 2 >= beats && nx.pc != null && at[beats]?.id !== c!.id) {
          put(from + k * TPQ, TPQ, m, ch)
          const target = place(nx.pc, m)
          put(from + (k + 1) * TPQ, TPQ, Math.max(lo, Math.min(hi, target + (m < target ? -1 : 1))), null)
        } else put(from + k * TPQ, len * TPQ, m, ch)
      }
      continue
    }
    // walking: root where the chord starts, an approach note before the next chord, chord tones between
    for (let k = 0; k < beats; k++) {
      const c = at[k]
      const ch = c ? read(c.sym) : null
      if (!ch) continue
      const nx = nextRootAfter(k)
      const t = from + k * TPQ
      if (starts(k)) put(t, TPQ, place(ch.bass?.pc ?? ch.rootPc, last), ch)
      else if (nx.beat === k + 1 && nx.pc != null && (at[k + 1]?.id !== c!.id || k + 1 === beats)) {
        // a half step from the next root, from the side the line is on; a whole step when that note is the one just played
        const target = place(nx.pc, last)
        let m = target + (last < target ? -1 : 1)
        if (m === last) m = target + (last < target ? -2 : 2)
        if (m < lo || m > hi) m = target + (m < lo ? 1 : -1)
        put(t, TPQ, m, null)
      } else {
        // a chord tone, the nearest one that is not the note just played: the 3rd and the 5th first, then the 7th
        const want = ch.tones.filter((x) => x.role === 'third' || x.role === 'fifth' || x.role === 'seventh' || x.role === 'sixth')
        const opts = want.map((x) => place(x.pc, last, last)).filter((m) => m >= 0)
        const m = opts.sort((a, b) => Math.abs(a - last) - Math.abs(b - last) || a - b)[k % 2 === 0 ? 0 : Math.min(1, opts.length - 1)] ?? place(ch.rootPc, last)
        put(t, TPQ, m, ch)
      }
    }
  }
  if (!written) return { song, bars: 0, why: over ? 'There are no chords in these bars: write the chords first.' : 'Every bar with chords already has notes. Choose “write over the notes” to replace them.' }
  return { song: cleanSong({ ...song, notes: [...keep.filter((n) => !fresh.some((f) => Math.floor(f.t / BT) === Math.floor(n.t / BT) && over)), ...fresh] }), bars: written }
}

// ───────────── improvisation ─────────────

export interface Improv {
  scale: ChordScale | null
  /** The chord's 3rd and 7th: the notes a line aims at. */
  guides: string[]
  /** Pentatonics that work over the chord, from the inside one to the most colourful: "E♭ major pentatonic (from the ♭3)". */
  pents: string[]
}

const PENT_Q: Record<Ctx['kind'], string> = { min: 'm7', maj: 'maj7', dom: '7', hdim: 'm7♭5', dim: 'm7♭5', other: 'maj7' }

/** The semitones from the tonic of a mode to the tonic of the major key whose notes it plays: D Dorian is C major, a step under. */
const MODE_UNDER: Record<string, number> = { Dorian: 2, Phrygian: 4, Lydian: 5, Mixolydian: 7, Aeolian: 9 }

/**
 * What to play over the chord `sym`, going to `next`, in the key of the piece. `at` is the id of the chord in the piece, when
 * known: a chord inside a modal area (a vamp, a held chord, a sus tonic) takes the area's mode, rotated to the chord.
 *
 * Choice of the scale (the rest is `chordScale`, from the notebook's chord-scale chapter):
 *   - in a modal area: the notes of the area's mode started on the chord (G7 in D Dorian: G Mixolydian);
 *   - a dominant that is a tritone substitute (a half step over the next chord), the backdoor ♭VII7 (a whole step under the next
 *     chord) or a II7 that goes nowhere a fifth down: Lydian dominant, the ♯11 being the root of the dominant it stands for;
 *   - a V7 that falls a fifth onto a minor chord, or a symbol that writes alt, ♯9 or ♭13 (and no natural 9, 11 or 13 that the
 *     altered scale does not have): the altered scale;
 *   - m(maj7) and m6: melodic minor (chordScale).
 */
export function improvOver(song: Song, sym: string, next: string | null, area?: KeyArea | null, at?: number | null): Improv | null {
  const r = parseChord(sym)
  const me = ctxOf(sym)
  if (!r.ok || !me) return null
  // the key the chord is heard in, when the analysis knows it; else the key of the signature
  const { major, minor } = area ? { major: area.minor ? mod(area.tonic + 3, 12) : area.tonic, minor: area.minor } : keyHome(song.key)
  let scale: ChordScale | null = null
  try {
    const plainSym = (s: string) => s.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/m\(maj(\d+)\)/, 'mMaj$1').replace(/\/[A-G][#b]?$/, '').replace('6/9', '69')
    const q = plainSym(qualityOf(sym))
    const nx = ctxOf(next)
    const ctx: ScaleContext = { key: major, minor, next: next ? plainSym(next) : undefined }
    let why = ''
    const modalArea = at != null ? (() => {
      const { cs, M } = analysed(song)
      const i = cs.findIndex((c) => c.id === at)
      return i >= 0 ? M.areaOf[i] : null
    })() : null
    if (modalArea) {
      ctx.key = mod(modalArea.tonic - MODE_UNDER[modalArea.mode], 12)
      ctx.minor = false
      why = `${modalArea.name}: inside a mode every chord takes the mode's notes, started on its own root`
    } else if (me.kind === 'dom' && !/b9|#9|b13|#5|b5|alt|sus|add|dim/.test(q)) {
      const d = mod(me.root - major, 12)
      const sub = !!nx && mod(me.root - nx.root, 12) === 1
      const backdoor = !!nx && !minor && d === 10 && mod(nx.root - me.root, 12) === 2
      const secondDegree = !!nx && !minor && d === 2 && mod(me.root - nx.root, 12) !== 7
      if (sub || backdoor || secondDegree) {
        ctx.force = 'lydDom'
        why = sub
          ? 'a tritone substitute: the Lydian dominant, whose ♯11 is the root of the dominant it replaces'
          : backdoor
            ? 'the backdoor dominant (♭VII7 into the I): the Lydian dominant, with the ♯11 over it'
            : 'a II7 that does not fall a fifth is not a V of anything: the Lydian dominant, the dominant colour with the ♯11'
      }
    }
    if (!ctx.force && !modalArea && me.kind === 'dom') {
      const tokens = q.replace(/[b#](5|9|11|13)/g, '')
      const natural = /(9|11|13)/.test(tokens.replace(/^[A-G][#b]?/, ''))
      const writes = /alt|#9|b13/.test(q) && !/sus/.test(q)
      const toMinor = !!nx && (nx.kind === 'min' || nx.kind === 'hdim') && mod(me.root - nx.root, 12) === 7 && !/sus|#11/.test(q)
      if ((writes || toMinor) && !natural) {
        ctx.force = 'altered'
        why = writes ? 'the symbol writes an altered tension: the altered scale has them all (♭9 ♯9 ♭5 ♯5), every note bent' : 'a V7 that resolves to a minor chord: the altered scale, every tension pulling to the key of the chord it goes to'
      }
    }
    scale = chordScale(plainSym(sym), ctx)
    if (scale && why) scale = { ...scale, why }
  } catch {
    scale = null
  }
  const guides = r.chord.tones.filter((t) => t.role === 'third' || t.role === 'seventh' || t.role === 'sixth').map((t) => `${nm(t.note)} (${t.label})`)
  const altered = me.kind === 'dom' && /alt|#9|b13|#5/.test(qualityOf(sym))
  const sixth = me.kind === 'min' && /^m6/.test(qualityOf(sym))
  const ladder = ladderOf(altered ? '7alt' : sixth ? 'm6' : PENT_Q[me.kind])
  const pents = ladder.rungs.slice(0, 3).map((p) => `${FLAT[mod(me.root + p.semis, 12)].replace('b', '♭')} ${p.kind} pentatonic (${p.role})`)
  return { scale, guides, pents }
}

export const midiRange = (song: Song) => (song.notes.length ? [Math.min(...song.notes.map(midiOfS)), Math.max(...song.notes.map(midiOfS))] : [0, 0])

// ───────────── how one chord goes into the next ─────────────

/**
 * The voice leading from one chord to the next, in words: the notes they share (hold them), and the notes that
 * move by a half or a whole step (the guide-tone lines an arranger writes and an improviser plays).
 */
export function resolution(a: string, b: string): string[] {
  const A = parseChord(a)
  const B = parseChord(b)
  if (!A.ok || !B.ok) return []
  const out: string[] = []
  const tb = B.chord.tones
  for (const t of A.chord.tones) {
    if (t.role === 'root') continue
    const same = tb.find((x) => x.pc === t.pc)
    if (same) {
      out.push(`${nm(t.note)} stays: the ${t.label} becomes the ${same.label === 'R' ? 'root' : same.label}`)
      continue
    }
    const down1 = tb.find((x) => x.pc === mod(t.pc - 1, 12))
    const up1 = tb.find((x) => x.pc === mod(t.pc + 1, 12))
    const down2 = tb.find((x) => x.pc === mod(t.pc - 2, 12))
    const go = down1 ?? up1 ?? down2
    if (go && (t.role === 'third' || t.role === 'seventh' || t.role === 'sixth' || t.named)) {
      const how = go === down1 ? 'falls a half step' : go === up1 ? 'rises a half step' : 'falls a whole step'
      out.push(`${nm(t.note)} ${how} to ${nm(go.note)}: the ${t.label} goes to the ${go.label === 'R' ? 'root' : go.label}`)
    }
  }
  const ra = A.chord.rootPc
  const rb = B.chord.rootPc
  const d = mod(ra - rb, 12)
  out.unshift(d === 7 ? 'the bass falls a fifth' : d === 1 ? 'the bass slides down a half step' : d === 0 ? 'the bass stays' : d === 5 ? 'the bass falls a fourth' : d === 11 ? 'the bass rises a half step' : d === 2 ? 'the bass falls a whole step' : d === 10 ? 'the bass rises a whole step' : 'the bass leaps')
  return out.slice(0, 5)
}

// ───────────── a passage: the chords chosen on the page ─────────────

export interface Bridge {
  id: string
  name: string
  /** The chords that go between, in order. */
  syms: string[]
  why: string
}

const qOf = (c: Ctx) => (c.kind === 'min' ? 'm7' : c.kind === 'hdim' ? 'm7b5' : c.kind === 'dom' ? '7' : c.kind === 'dim' ? 'dim7' : 'maj7')

/** Ways to get from chord a to chord b: the chords a writer puts between two chords, each with its reason. */
export function bridges(a: string, b: string): Bridge[] {
  const A = ctxOf(a)
  const B = ctxOf(b)
  if (!A || !B) return []
  const minor = B.kind === 'min' || B.kind === 'hdim'
  const out: Bridge[] = []
  const add = (id: string, name: string, syms: string[], why: string) => {
    if (syms.every((x) => parseChord(x).ok) && !syms.includes(a.replace(/♭/g, 'b').replace(/♯/g, '#'))) out.push({ id, name, syms, why })
  }
  const V = FLAT[mod(B.root + 7, 12)] + (minor ? '7b9' : '7')
  const two = rootName(B.root + 2, minor ? 'm7b5' : 'm7') + (minor ? 'm7b5' : 'm7')
  const target = pretty(b)
  if (!(A.kind === 'dom' && mod(A.root - B.root, 12) === 7)) add('V', `its dominant`, [V], `${pretty(V)} is the V of ${target}: it pulls into it${minor ? ', with the ♭9 a minor chord asks for' : ''}.`)
  add('sub', 'the tritone substitute', [FLAT[mod(B.root + 1, 12)] + '7'], `A dominant a half step above ${target}: the same pull as its V, and the bass slides down into it.`)
  add('25', 'its own ii – V', [two, V], `${pretty(two)} then ${pretty(V)}: a whole ii–V aimed at ${target}, the strongest way to arrive.`)
  const up = mod(B.root - A.root, 12)
  if (up === 2) add('dimUp', 'a passing diminished chord', [SHARPISH[mod(A.root + 1, 12)] + 'dim7'], `The bass climbs by half steps: the diminished chord between is the V7♭9 of ${target} without its root.`)
  if (up === 10) add('dimDown', 'a passing diminished chord', [SHARPISH[mod(B.root + 1, 12)] + 'dim7'], `The bass comes down by half steps through a diminished chord: the old swing way from one chord to the one below.`)
  add('slip', 'a side-slip', [rootName(B.root + 1, qOf(B)) + qOf(B)], `The same chord a half step above ${target}, then down: colour by approach, the whole shape slides one fret.`)
  if (B.kind === 'maj') add('back', 'the backdoor dominant', [FLAT[mod(B.root + 10, 12)] + '7'], `♭VII7 of ${target}: home reached from a whole step below, softer than the V.`)
  // longer roads and gentler ones
  add('back2', 'back-cycling: two dominants', [FLAT[mod(B.root + 2, 12)] + '7', V], `A dominant of the dominant, then the dominant: each a fifth above the next. The cycle can be started further back still.`)
  add('sub25', 'a tritone ii – V', [rootName(B.root + 8, 'm7') + 'm7', FLAT[mod(B.root + 1, 12)] + '7'], `The ii–V of the key a tritone away: it lands on ${target} from a half step above. Very chromatic, very smooth in the bass.`)
  add('side', 'a side-stepped ii – V', [rootName(B.root + 3, 'm7') + 'm7', FLAT[mod(B.root + 8, 12)] + '7'], `A ii–V a half step above the real one: "outside", then the ear is pulled back in when ${target} arrives.`)
  if (B.kind === 'maj') add('back25', 'a backdoor ii – V', [rootName(B.root + 5, 'm7') + 'm7', FLAT[mod(B.root + 10, 12)] + '7'], `iv and ♭VII7, borrowed from the minor key of ${target}: home from a whole step below.`)
  add('ltdim', 'the leading-tone diminished', [SHARPISH[mod(B.root + 11, 12)] + 'dim7'], `The diminished 7th a half step below ${target}: all four of its notes move by step into the chord.`)
  if (B.kind === 'maj' || B.kind === 'dom') add('ctdim', 'the common-tone diminished', [SHARPISH[B.root] + 'dim7'], `A diminished 7th on the root of ${target} itself: the bass does not move, the upper voices open into the chord.`)
  add('plagal', minor ? 'its minor iv' : 'its IV, then minor', minor ? [rootName(B.root + 5, 'm6') + 'm6'] : [FLAT[mod(B.root + 5, 12)] + 'maj7', rootName(B.root + 5, 'm6') + 'm6'], `A plagal arrival: the fourth above ${target}${minor ? '' : ', major then minor'}. No dominant: the "amen" way home.`)
  if (!minor) add('sus', 'the sus dominant', [FLAT[mod(B.root + 7, 12)] + '9sus4'], `The V with its 4th held: it floats into ${target} instead of pulling. The bossa and modal sound.`)
  return out
}

const pretty = (s: string) => {
  const r = parseChord(s)
  return r.ok ? r.chord.symbol : s
}

/** Put the chords of a bridge between chords a and b (by id): they take the second half of a's time. Null when there is no room. */
export function applyBridge(song: Song, aId: number, bId: number, br: Bridge): Song | null {
  const a = song.chords.find((c) => c.id === aId)
  const b = song.chords.find((c) => c.id === bId)
  if (!a || !b || b.t <= a.t) return null
  const span = b.t - a.t
  const n = br.syms.length
  // the old chord keeps the first half; the new ones share the second, each on a whole beat
  const each = span / 2 / n
  if (each < TPQ || each % TPQ !== 0 || (span / 2) % TPQ !== 0) return null
  if (song.chords.some((c) => c.t > a.t && c.t < b.t)) return null
  let id = nextId(song)
  const add = br.syms.map((sym, i) => ({ id: id++, t: a.t + span / 2 + i * each, sym }))
  return { ...song, chords: [...song.chords, ...add].sort((x, y) => x.t - y.t) }
}

/** What a run of chords is, in words: the cadences and the devices in it. */
export function readPassage(song: Song, syms: string[]): string[] {
  const C = syms.map((x) => ctxOf(x))
  const out: string[] = []
  const { major, minor } = keyHome(song.key)
  const tonic = minor ? mod(major + 9, 12) : major
  // the whole passage first: a chain of falling fifths is one gesture, not a row of separate moves
  {
    let run = 0
    for (let i = 0; i + 1 < C.length; i++) {
      const a = C[i]
      const b = C[i + 1]
      if (a && b && (mod(a.root - b.root, 12) === 7 || (a.kind === 'dom' && mod(a.root - b.root, 12) === 1))) run++
      else break
    }
    if (run >= 2 && run === C.length - 1) out.push(`${syms.map(pretty).join(' → ')}: one chain of falling fifths (${run} links). Each chord is the ii or the V of the next: back-cycling from the last chord, the way a turnaround is built.`)
  }
  for (let i = 0; i + 1 < C.length; i++) {
    const a = C[i]
    const b = C[i + 1]
    if (!a || !b) continue
    const down = mod(a.root - b.root, 12)
    const c = C[i + 2]
    const names = `${pretty(syms[i])} → ${pretty(syms[i + 1])}`
    if ((a.kind === 'min' || a.kind === 'hdim') && b.kind === 'dom' && down === 7) {
      if (c && mod(b.root - c.root, 12) === 7) {
        out.push(`${pretty(syms[i])} → ${pretty(syms[i + 1])} → ${pretty(syms[i + 2])}: a ii–V–${c.kind === 'min' ? 'i' : 'I'} ${mod(c.root - tonic, 12) === 0 ? 'home' : `to ${pretty(syms[i + 2])}`}. Prepared tension, tension, rest.`)
        i++
      } else if (c && mod(b.root - c.root, 12) === 1) {
        out.push(`${pretty(syms[i])} → ${pretty(syms[i + 1])} → ${pretty(syms[i + 2])}: a ii–V whose dominant is a tritone substitute; it resolves down a half step.`)
        i++
      } else out.push(`${names}: a ii–V. It wants the chord a fifth below ${pretty(syms[i + 1])}.`)
    } else if (a.kind === 'dom' && down === 7) out.push(`${names}: the dominant resolves down a fifth (V–${b.kind === 'min' ? 'i' : 'I'}). Its 3rd and 7th move by half steps into the new chord.`)
    else if (a.kind === 'dom' && down === 1) out.push(`${names}: a tritone substitute resolving. The bass slides down a half step.`)
    else if (a.kind === 'dom' && down === 10) out.push(`${names}: a deceptive move. The dominant goes up a step instead of home.`)
    else if (a.kind === 'dom' && mod(b.root - a.root, 12) === 2 && b.kind === 'maj') out.push(`${names}: the backdoor. A dominant a whole step below a major chord.`)
    else if (a.kind === 'dim' && (down === 11 || down === 1)) out.push(`${names}: a passing diminished chord, a half step from where it goes.`)
    else if (down === 7 && (a.kind === 'min' || a.kind === 'hdim') && (b.kind === 'min' || b.kind === 'hdim')) out.push(`${names}: back-cycling. ${pretty(syms[i])} stands a fifth over ${pretty(syms[i + 1])}, as a ii stands over its V: a ii put before a ii.`)
    else if (down === 7) out.push(`${names}: the root falls a fifth, the strongest root motion.`)
    else if (down === 5 && a.kind === 'maj' && b.kind === 'maj') out.push(`${names}: a plagal move (IV–I colour): the root falls a fourth.`)
    else if (down === 0 && a.kind === 'dom' && b.kind === 'dom') out.push(`${names}: the same dominant. ${/sus/.test(syms[i]) && !/sus/.test(syms[i + 1]) ? 'The 4th of the sus chord falls to the 3rd: the tension is held back, then let in.' : 'Only its colour changes; it still wants the same resolution.'}`)
    else if (down === 6 && a.kind === 'dom' && b.kind === 'dom') out.push(`${names}: the dominant and its tritone substitute. They share the same 3rd and 7th (swapped), so the tension stays and only the bass moves: from a fifth over the goal to a half step over it.`)
    else if (down === 0) out.push(`${names}: the same root, another colour.`)
    else if (down === 3 || down === 4 || down === 8 || down === 9) out.push(`${names}: roots a third apart. They share two or three notes: a change of colour more than of function.`)
    else out.push(`${names}: the roots move by step.`)
  }
  return out
}


// ───────────── a passage rewritten ─────────────

export interface Rewrite {
  id: string
  name: string
  why: string
  /** The new chords, each with the tick it starts on. */
  chords: { t: number; sym: string }[]
}

/** Where a chord stops sounding: the next different chord (the same symbol written again goes on), or the end. */
function endOfRun(song: Song, last: SChord): number {
  const all = [...song.chords].sort((x, y) => x.t - y.t)
  const after = all.find((c) => c.t > last.t && c.sym !== last.sym)
  return after ? after.t : song.bars * barTicks(song)
}

/**
 * Other ways to write a chosen run of chords, when it is a shape the style knows. The run keeps its length:
 * the new chords take its place, bar for bar.
 */
export function rewrites(song: Song, ids: number[]): Rewrite[] {
  const all = [...song.chords].sort((a, b) => a.t - b.t)
  const cs = all.filter((c) => ids.includes(c.id))
  if (cs.length < 2) return []
  const X = cs.map((c) => ctxOf(c.sym))
  if (X.some((x) => !x)) return []
  const out: Rewrite[] = []
  const end = endOfRun(song, cs[cs.length - 1])
  const [a, b, c] = X as Ctx[]
  const iiV = cs.length >= 2 && (a.kind === 'min' || a.kind === 'hdim') && b.kind === 'dom' && mod(a.root - b.root, 12) === 7
  const full = iiV && cs.length >= 3 && mod(b.root - c.root, 12) === 7
  const home = mod(b.root - 7, 12)
  const toMin = full ? c.kind === 'min' : false
  if (iiV) {
    out.push({ id: 'tt', name: 'ii – ♭II7', why: 'The V replaced by its tritone substitute: the bass goes down by half steps, ii – ♭II – I.', chords: [{ t: cs[0].t, sym: cs[0].sym }, { t: cs[1].t, sym: FLAT[mod(b.root + 6, 12)] + '7' }] })
    out.push({ id: 'ttii', name: 'tritone ii – V', why: 'Both chords moved a tritone: ♭vi – ♭II7. The whole ii–V arrives from the other side of the circle.', chords: [{ t: cs[0].t, sym: rootName(a.root + 6, 'm7') + 'm7' }, { t: cs[1].t, sym: FLAT[mod(b.root + 6, 12)] + '7' }] })
    if (!toMin) out.push({ id: 'bd', name: 'backdoor ii – V', why: 'iv – ♭VII7 instead of ii – V: the same home, reached from a whole step below.', chords: [{ t: cs[0].t, sym: rootName(home + 5, 'm7') + 'm7' }, { t: cs[1].t, sym: FLAT[mod(home + 10, 12)] + '7' }] })
    out.push({ id: 'sus', name: 'V sus for the ii – V', why: 'One chord for two: the ii over the bass of the V (a sus chord), then the V. Less motion, more space.', chords: [{ t: cs[0].t, sym: FLAT[b.root] + '9sus4' }, { t: cs[1].t, sym: cs[1].sym }] })
    out.push({ id: 'dom2', name: 'II7 – V7', why: 'The ii made a dominant (V of V): brighter, the bossa and blues way.', chords: [{ t: cs[0].t, sym: FLAT[a.root] + '7' }, { t: cs[1].t, sym: cs[1].sym }] })
  }
  if (full && !toMin) {
    // Coltrane: the ii–V–I split into three tonics a major third apart, each reached by its dominant
    const t0 = cs[0].t
    const span = end - t0
    const slot = span / 8
    if (slot >= TPQ * 2 && slot % TPQ === 0) {
      const I = c.root
      const seq = [rootName(a.root, 'm7') + 'm7', FLAT[mod(I + 3, 12)] + '7', FLAT[mod(I + 8, 12)] + 'maj7', FLAT[mod(I + 11, 12)] + '7', FLAT[mod(I + 4, 12)] + 'maj7', FLAT[mod(I + 7, 12)] + '7', FLAT[I] + 'maj7']
      const at = [0, 1, 2, 3, 4, 5, 6]
      out.push({ id: 'coltrane', name: 'Coltrane changes', why: 'Between the ii and the I, two more tonics a major third apart (♭VI and III), each reached by its own dominant. The octave is cut in three.', chords: seq.map((sym, i) => ({ t: t0 + at[i] * slot, sym })) })
    }
  }
  // a pedal: the bass of the arrival under everything before it
  if (cs.length >= 2) {
    const bassPc = (X[X.length - 1] as Ctx).root
    const bassName = FLAT[bassPc]
    out.push({ id: 'pedal', name: `${bassName.replace('b', '♭')} pedal`, why: `The bass holds the root of the last chord while the harmony moves over it: tension by standing still. Release when the chord arrives.`, chords: cs.map((x, i) => ({ t: x.t, sym: i === cs.length - 1 || ctxOf(x.sym)!.root === bassPc ? x.sym : x.sym.replace(/\/[A-G][#b♭♯]?$/, '') + '/' + bassName })) })
  }
  return out.filter((r) => r.chords.every((x) => parseChord(x.sym).ok))
}

/** Put a rewrite in place of the chosen chords. */
export function applyRewrite(song: Song, ids: number[], rw: Rewrite): Song {
  const cs = song.chords.filter((c) => ids.includes(c.id)).sort((a, b) => a.t - b.t)
  if (!cs.length) return song
  const from = cs[0].t
  const to = endOfRun(song, cs[cs.length - 1])
  let id = nextId(song)
  // the chosen chords keep their ids where they can: the card stays open on the rewritten run
  return { ...song, chords: [...song.chords.filter((c) => c.t < from || c.t >= to), ...rw.chords.map((x, i) => ({ id: cs[i]?.id ?? id++, t: x.t, sym: x.sym }))].sort((a, b) => a.t - b.t) }
}

// ───────────── the analysis drawn on the page ─────────────

/**
 * The marks of jazz harmonic analysis.
 * Between two chords next to each other:
 *   resolve    a solid arrow: a dominant resolving down a fifth;
 *   sub        a dashed arrow: a dominant resolving down a half step (a tritone substitute);
 *   iiV        a solid bracket: a ii and its V (roots a fifth apart);
 *   iiSub      a dashed bracket: a ii and the tritone substitute of its V (roots a half step apart);
 *   backdoor   a dotted arrow: a dominant a whole step under the chord it goes to (♭VII7 → I);
 *   deceptive  a dotted arrow: a dominant that goes up a step instead of home (V7 → VIm, V7 → ♭VI);
 *   dim        a dotted arrow: a diminished chord a half step from the chord it leads to;
 *   plagal     a dotted arrow: a minor chord falling a fourth to a major one (IVm → I).
 * Over four chords or more (`ids`; a plain ii–V–I has its bracket and arrow already):
 *   cycle      a line over the chords: every root falls a fifth (a tritone substitute may stand for a link).
 * Over three chords or more:
 *   pedal      the chords change over one bass note;
 *   cliche     one chord, and one voice inside it walking by half steps (Cm · Cm(maj7) · Cm7 · Cm6);
 *   thirds     key centres a major third apart (the Coltrane cycle), or a minor third apart.
 * Modern harmony, group marks too (see harmonyModern.ts; they may cover one chord or two, and have `label` and `say`):
 *   vamp       a loop: 1 to 4 chords played twice or more with no dominant resolving out of it (label "vamp ×2");
 *   modal      a mode: the chords are degrees of one tonic (label "D Dorian", "G Mixolyd."); inside it there is no ii–V, no
 *              resolving dominant and no cycle: those marks are not drawn there;
 *   parallel   dominants in parallel: three or more moving by a constant step that resolves nothing (label "parallel 7ths");
 *   hybrid     a triad or seventh over a bass that is not one of its tones: one chord of the bass, ONE mark for the chord
 *              (`ids` has one id; the label is the chord it is read as: "C9sus4"). Its numeral is the degree of the bass with
 *              that quality: V9sus4, V7sus♭9, V13sus4, V13♯11, Imaj13♯11, Im7, IIm7♭5.
 *   bassline   (second batch, harmonyModern.ts) a bass line stepping one way under four chords or more, some of them inversions: label "bass ↓" / "bass ↑";
 *   cliche     also the bass of one chord falling by half steps (Cm Cm/B Cm/B♭ Cm/A): label "bass cliché";
 *   approach   a short chord a half step off the chord it leads to, of its quality: label "appr.";
 *   planing    one chord quality moving in parallel, three chords or more, no fifths, no key holding them: label "planing maj7";
 *   subchain   three dominants or more falling by half steps: label "sub chain";
 *   sideslip   a ii–V a half step off its real place, played before the real one: label "side-slip";
 *   mediant    two chords of one quality a third apart that no key holds: label "mediant";
 *   thirds     also a Coltrane substitution of a ii–V–I (one mark over the whole pattern, in place of the cycle inside it);
 *   turnaround the Lady Bird turnaround: label "Lady Bird";
 *   cadence    the Andalusian cadence: label "Andalusian".
 * The `pedal` mark names its class in the label ("V pedal G", "I pedal C": the degree of the bass in the key).
 */
export interface Relation {
  from: number
  to: number
  kind: 'resolve' | 'sub' | 'iiV' | 'iiSub' | 'backdoor' | 'deceptive' | 'dim' | 'plagal' | 'cycle' | 'pedal' | 'cliche' | 'thirds' | 'vamp' | 'modal' | 'parallel' | 'hybrid' | 'bassline' | 'approach' | 'planing' | 'subchain' | 'sideslip' | 'mediant' | 'turnaround' | 'cadence'
  /** For a mark over several chords: every chord of it, in order. */
  ids?: number[]
  /** The few letters written on such a mark. */
  label?: string
  /** What it is, in a sentence. */
  say?: string
}

export const RELATION_SAYS: Record<Relation['kind'], string> = {
  resolve: 'the dominant resolves down a fifth',
  sub: 'a tritone substitute resolves down a half step',
  iiV: 'ii – V',
  iiSub: 'ii – tritone substitute of its V',
  backdoor: 'the backdoor: a dominant a whole step under the chord it goes to',
  deceptive: 'a deceptive move: the dominant goes up a step instead of home',
  dim: 'a passing diminished chord, a half step from where it leads',
  plagal: 'a minor plagal move: the minor chord falls a fourth to the major one',
  cycle: 'a chain of falling fifths: every root a fifth under the one before',
  pedal: 'a pedal point: the chords change over one bass note',
  cliche: 'a line cliché: the chord stays, one voice inside it walks by half steps',
  thirds: 'key centres a third apart: a symmetric cycle',
  vamp: 'a loop: the same few chords come round again with nothing resolving out of them',
  modal: 'a mode: the chords are degrees of one tonic, not a progression of functions',
  parallel: 'dominant sevenths in parallel: none resolves, each is a colour',
  hybrid: 'a triad over a bass that is not in it: one chord of the bass note',
  bassline: 'a bass line that walks by step under the chords: hear the chords against it',
  approach: 'an approach chord: a half step off the chord it leads to, with its quality',
  planing: 'constant structure: one chord quality moving in parallel, each chord a colour',
  subchain: 'dominants falling by half steps: each the tritone substitute of the next',
  sideslip: 'a side-slip: a ii–V a half step off its real place, then the real one',
  mediant: 'a chromatic mediant: two chords of one quality a third apart that no key holds',
  turnaround: 'a named turnaround: four chords that lead back to the tonic',
  cadence: 'a named cadence: a stock closing formula',
}

export function relations(song: Song): Relation[] {
  const { cs, X, K: areas, M, MC, PT } = analysed(song)
  const out: Relation[] = []
  // inside a mode nothing is a ii–V, a resolution or a link of a cycle
  const modal = (i: number) => !!M.areaOf[i]
  // the diminished fifth of the cycle only counts inside a key: from the IV of a major key (F to Bø in C), or the ♭VI of
  // a minor one (E♭ to Aø in G minor), not from a tonic to its ♯IV (C to F♯ø)
  const diminishedFifth = (i: number) => {
    const k = areas[i]
    return !!k && mod(X[i]!.root - k.tonic, 12) === (k.minor ? 8 : 5)
  }
  /** Does chord i lead to chord i+1 as a link of the cycle: a fifth down, or a dominant a half step down? */
  const link = (i: number) => {
    const a = X[i]
    const b = X[i + 1]
    if (!a || !b || modal(i) || modal(i + 1)) return false
    const down = mod(a.root - b.root, 12)
    // a fifth down; a tritone substitute (or the ii before one) a half step down; and the one diminished fifth of the
    // cycle inside a key (IV → VIIø, as E♭maj7 → Am7♭5 in G minor)
    // … and a dominant that only changes its dress stays the same link: the sus resolving into the plain seventh
    // (B7sus4 → B7), and the dominant handing over to its own tritone substitute (B7 → F7)
    const sameDominant = a.kind === 'dom' && b.kind === 'dom' && (down === 0 || down === 6)
    return down === 7 || sameDominant || ((a.kind === 'dom' || (minorish(a) && b.kind === 'dom')) && down === 1) || (a.kind === 'maj' && b.kind === 'hdim' && down === 6 && diminishedFifth(i))
  }
  for (let i = 0; i + 1 < cs.length; i++) {
    const a = X[i]
    const b = X[i + 1]
    if (!a || !b || modal(i) || modal(i + 1)) continue
    // a hybrid chord over the same bass as its neighbour (G7sus4 → Em7/G): the bass does not move, so nothing resolves
    if ((MC[i]?.hyb || MC[i + 1]?.hyb) && MC[i]!.bass === MC[i + 1]!.bass) continue
    const down = mod(a.root - b.root, 12)
    const pair = (kind: Relation['kind']) => out.push({ from: cs[i].id, to: cs[i + 1].id, kind })
    // the blues' own I7 (C7 F7): the tonic, not a dominant resolving
    if (a.kind === 'dom' && down === 7 && bluesTonic(X, areas, i)) continue
    if (a.kind === 'dom' && down === 7) pair('resolve')
    else if (a.kind === 'dom' && down === 1) pair('sub')
    // a ii and the dominant a fifth below it are always a ii–V (Abm7 Db7 is a ii–V even if Db7 then goes home as a tritone
    // substitute); iiSub is only for a dominant a half step below the ii (Dm7 Db7)
    else if (minorish(a) && b.kind === 'dom' && down === 7) pair('iiV')
    else if (minorish(a) && b.kind === 'dom' && down === 1) pair('iiSub')
    else if (a.kind === 'dom' && down === 10 && b.kind === 'maj') pair('backdoor')
    else if (a.kind === 'dom' && (down === 10 || down === 11) && (b.kind === 'min' || b.kind === 'maj')) pair('deceptive')
    else if (a.kind === 'dom' && down === 3 && b.kind === 'min') pair('deceptive') // V7 to IIIm: the root falls a minor third
    else if (a.kind === 'dim' && (down === 11 || down === 1)) pair('dim')
    else if (a.kind === 'min' && b.kind === 'maj' && down === 5) pair('plagal')
  }
  // the chains: three chords or more, each a link to the next
  for (let i = 0; i + 2 < cs.length; ) {
    let j = i
    while (j + 1 < cs.length && link(j)) j++
    if (j - i >= 3) out.push({ from: cs[i].id, to: cs[j].id, kind: 'cycle', label: '5ths', ids: cs.slice(i, j + 1).map((c) => c.id) })
    i = Math.max(j, i + 1)
  }
  const group = (i: number, j: number, kind: Relation['kind'], label: string, say: string) => out.push({ from: cs[i].id, to: cs[j].id, kind, label, say, ids: cs.slice(i, j + 1).map((c) => c.id) })
  const P = cs.map((c) => {
    const r = parseChord(c.sym)
    return r.ok ? r.chord : null
  })
  const note = (pc: number) => KEYNAME[mod(pc, 12)]
  // pedal points: three chords or more over one bass note, and not all the same chord
  const bassOf = (i: number) => (P[i] ? (P[i]!.bass?.pc ?? P[i]!.rootPc) : -1)
  for (let i = 0; i + 2 < cs.length; ) {
    let j = i
    while (j + 1 < cs.length && bassOf(j + 1) === bassOf(i) && bassOf(i) >= 0) j++
    const roots = new Set(cs.slice(i, j + 1).map((_, k) => P[i + k]?.rootPc))
    const slash = cs.slice(i, j + 1).some((_, k) => P[i + k]?.bass && P[i + k]!.bass!.pc !== P[i + k]!.rootPc)
    if (j - i >= 2 && roots.size >= 2 && slash) {
      // its class, from the degree of the bass in the key: a dominant pedal (V) is released by the I, a tonic pedal (I) holds home
      const k = areas[i]
      const n = note(bassOf(i))
      const deg = k ? NUM[mod(bassOf(i) - k.tonic, 12)] : ''
      const kn = k ? keyName(k) : ''
      const label = !deg ? `${n} pedal` : `${deg} pedal ${n}`.length <= 12 ? `${deg} pedal ${n}` : `${deg} ped. ${n}`
      const say = !deg
        ? `a pedal point on ${n}: the chords change over one bass note`
        : deg === 'V'
          ? `a dominant pedal on ${n} (the V of ${kn}): the bass holds the dominant while the chords change over it, and the I releases it`
          : deg === 'I'
            ? `a tonic pedal on ${n} (the I of ${kn}): the bass holds home while the chords change over it`
            : `a pedal on ${n} (the ${deg} of ${kn}): the chords change over one bass note`
      group(i, j, 'pedal', label, say)
    }
    i = Math.max(j, i + 1)
  }
  // line clichés: the same root three times or more, and one voice a half step further each time
  for (let i = 0; i + 2 < cs.length; ) {
    let best = i
    let dirBest = 0
    if (P[i]) {
      const rel = (k: number) => new Set(P[k]!.tones.map((t) => mod(t.pc - P[k]!.rootPc, 12)))
      for (const start of [0, 11, 10, 9, 8, 7])
        for (const dir of [-1, 1]) {
          let j = i
          let tone = start
          if (!rel(i).has(mod(tone, 12))) continue
          while (j + 1 < cs.length && P[j + 1] && P[j + 1]!.rootPc === P[i]!.rootPc && rel(j + 1).has(mod(tone + dir, 12)) && !rel(j + 1).has(mod(tone, 12)) === (mod(tone, 12) !== 0)) {
            tone += dir
            j++
          }
          if (j > best) (best = j), (dirBest = dir)
        }
    }
    if (best - i >= 2 && !PT.marks.some((m) => m.kind === 'cliche' && i >= m.s && best <= m.e)) group(i, best, 'cliche', 'line cliché', `a line cliché: ${note(P[i]!.rootPc)} stays, one voice inside it walks ${dirBest > 0 ? 'up' : 'down'} by half steps`)
    i = Math.max(best, i + 1)
  }
  // symmetric cycles: three key centres (major chords, each with or without its own V before it) a third apart. A Coltrane
  // substitution of a ii–V–I (second batch) is one cycle of its own that takes the place of the one inside it.
  thirdsOf(X)
    .filter((t) => !PT.coltrane.some((c) => t.s >= c.s && t.e <= c.e))
    .forEach((t) => group(t.s, t.e, 'thirds', t.major ? 'maj 3rds' : 'min 3rds', t.major ? 'key centres a major third apart: the octave cut in three (the Coltrane cycle)' : 'key centres a minor third apart: the octave cut in four'))
  // modern harmony (harmonyModern.ts)
  M.vamps.forEach((v) => group(v.s, v.e, 'vamp', v.reps > 1 ? `vamp ×${v.reps}` : 'vamp', `a loop: ${v.e - v.s + 1} chords that come round again with no dominant resolving out of them: practise it as one pattern and hear the key from where it rests`))
  M.areas.forEach((a) =>
    group(a.s, a.e, 'modal', a.label, a.via === 'sus' ? `${a.name}: a sus chord that resolves nothing is a tonic colour, not a dominant waiting` : `${a.name}: the chords are degrees of ${areaTonic(a.tonic)}${a.minor ? ' minor' : ''}, a mode, so there is no ii–V and nothing resolves`),
  )
  M.parallel.forEach((p) => group(p.s, p.e, 'parallel', 'parallel 7ths', 'dominant sevenths in parallel: none resolves, each is a colour (blues or Mixolydian), not the V of the next'))
  MC.forEach((m, i) => m?.hyb && group(i, i, 'hybrid', m.hyb.name, m.hyb.say))
  PT.marks.forEach((m) => group(m.s, m.e, m.kind, m.label, m.say))
  return out
}

const areaTonic = (pc: number) => KEYNAME[mod(pc, 12)]
