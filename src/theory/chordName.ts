/**
 * Naming a chord from its notes: the reverse of the chord-symbol reader.
 *
 * Every pitch class is tried as the root, the twelve of them, so a rootless voicing still gets its name. For one root,
 * each interval above it gets the job it most likely has (the 3rd before the ♯9, the ♭5 before the ♯11 when there is no
 * 5th, the 6 before the 13 when there is no 7th …), and a symbol is written from those jobs. A second reading puts the
 * bass under a simpler chord (C/D besides D9sus4). Every symbol is then read back with the chord reader: a name is
 * kept only when it gives back exactly the notes that were played, so a name can always be taken to the fitter as it is.
 *
 * The ranking, in plain words (a lower cost is likelier; every rule is a number below):
 *   1. The clearest FUNCTION wins, not the note that happens to be lowest. A reading with a 3rd (major or minor) and a 7th
 *      or 6th (Am7, Am11, Cmaj7) beats one with no 3rd, even when it is a slash chord with a chord tone in the bass
 *      (Am11/G over Gsus2sus4).
 *   2. The plain sus readings musicians really write stay strong: sus2, sus4, 7sus4, 9sus4 (D7sus4/G is a real reading of
 *      G A C D, after Am11/G). Two suspensions at once (sus2sus4), a "no3", a pile of adds (two or more) or more than two
 *      alterations are a LAST RESORT: dropped whenever anything else explains the notes, and lower when they are all there is.
 *   3. The bass: a chord tone (inversion) is cheap (3rd, 5th), the 7th or 6th is fine (Am7/G), a tension (9, 11, 13) is
 *      dearer, a bass outside the chord is dearest (C/D, D/C are slash readings of an upper chord over a foreign bass).
 *   4. Omissions as musicians take them: the 5th may be missing at no cost; the root only in a rootless reading, which is
 *      offered as such (a 3rd and a 7th must be there; two notes only when they are the tritone of a dominant 7th); an
 *      11 chord may leave out its 9 (Am11 for A C D G), a 13 its 11.
 *   5. The simplest symbol that names all the notes: Am11 for A C D G (♭3, 11, ♭7), not Am7add11 or C6/9/A. Every
 *      alteration and every add costs; a dim or aug chord with colours on it is dear; a minor chord with a 6th and an 11 is too.
 *   6. A quartal stack (three or more notes a fourth apart) is tagged as such; its tertian readings (Am11 …) are offered too.
 *   7. With a context (see NameContext) the readings are re-ranked by function: the chord the chart writes first (when the
 *      notes are a voicing of it), then a reading diatonic to the key over a foreign one, then one that connects with the
 *      chord before or after (ii–V, V–I: a root a fifth above the next chord's root; the same notes carried over).
 */
import { parseChord, type ParsedChord, type PTone } from './chordParse'
import { LET, mod, NAT } from './notes'

export interface ChordName {
  /** As the chord reader writes it: B♭13(♯11)/D. */
  symbol: string
  /** As typed (ASCII), for the fitter and the address. */
  typed: string
  chord: ParsedChord
  /** Lower is likelier. */
  cost: number
  /** "root position", "3rd in the bass", "rootless: C implied", "slash: a D bass under a C triad". */
  tags: string[]
  /** The degree of each played note in this reading, in the order given. */
  degrees: string[]
  /** The root is not played. */
  rootless: boolean
  /** A short reason for this reading: why it ranks where it does, with the context when there is one. */
  why?: string
}

/** What the chart and the key tell about this moment; every part is optional. */
export interface NameContext {
  /** Key signature as the app names it: C, G, Em, B♭, F♯m. */
  key?: string
  /** Chord symbols around this moment. */
  prev?: string | null
  next?: string | null
  /** The chord symbol written at this moment in the chart. */
  expect?: string | null
}

// how a root is spelled: flats on the black keys, but the sharp a minor chord is written with (C♯m, F♯m, G♯m)
const ROOT_MAJ = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const ROOT_MIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

interface Reading {
  q: string
  cost: number
  why: string[]
  /** A last resort: sus2sus4, no3, a pile of adds or more than two alterations. */
  last: boolean
  /** What each interval above the root does, for the cost of the bass: the 3rd (or the sus note), the 5th, the 7th (or 6th). */
  roles: Record<number, 'third' | 'sus' | 'fifth' | 'seventh'>
}

/** The symbol (after the root) for the intervals `I` above a root; null when they do not make a chord this way. */
function readIntervals(I: Set<number>): Reading | null {
  const has = (k: number) => I.has(k)
  const why: string[] = []
  let cost = 0
  const maj3 = has(4)
  const min3 = has(3) && !maj3
  const sharp9 = has(3) && maj3
  let p5 = has(7)
  // with no perfect 5th, the tritone is the ♭5 and the minor 6th the ♯5; with one, they are the ♯11 and the ♭13
  const b7 = has(10)
  const M7 = has(11)
  // over a major 3rd and a 7th the tritone is the ♯11 (C9♯11, Cmaj7♯11), not a ♭5
  const b5 = has(6) && !p5 && !(maj3 && (b7 || M7))
  const s5 = has(8) && !p5 && !min3
  const dim7 = min3 && b5 && has(9) && !b7 && !M7
  const seventh = b7 || M7 || dim7
  const six = has(9) && !seventh
  const sus4 = !maj3 && !min3 && has(5)
  const sus2 = !maj3 && !min3 && has(2) && !sus4
  // the 2nd and the 4th together: over a 7th it is a 9sus4; with no 7th, sus2sus4
  const sus24 = !maj3 && !min3 && has(2) && has(5) && !seventh
  const third = maj3 || min3
  const used = new Set<number>([0])
  const use = (...ks: number[]) => ks.forEach((k) => used.add(k))

  let q = ''
  // ── the chord itself ──
  if (!third && !sus4 && !sus2) {
    // no 3rd at all
    if (p5 && !b7 && !M7 && I.size <= 2) {
      use(7)
      return { q: '5', cost: 1.5, why: ['power chord'], last: false, roles: { 7: 'fifth' } }
    }
    if (!b7 && !M7) return null
    cost += 3
    why.push('no 3rd')
  }
  if (min3 && b5 && b7) {
    q = 'm7b5'
    use(3, 6, 10)
  } else if (dim7) {
    q = 'dim7'
    use(3, 6, 9)
  } else if (min3 && b5 && !seventh) {
    q = 'dim'
    use(3, 6)
  } else if (min3 && b5 && M7) {
    q = 'dim(maj7)'
    use(3, 6, 11)
    cost += 2
  } else if (maj3 && s5 && !seventh) {
    q = 'aug'
    use(4, 8)
  } else {
    if (min3) {
      q = 'm'
      use(3)
    } else if (maj3) use(4)
    if (sharp9) use(3)
    if (p5) use(7)
    if (b7) use(10)
    if (M7) use(11)
    if (six) use(9)
    if (sus4) use(5)
    if (sus2 || sus24) use(2)
  }

  // ── tensions ──
  const t9b = has(1)
  const t9 = has(2) && (third || (sus4 && !sus24))
  const t11 = has(5) && third
  const t11s = has(6) && !b5
  const t13b = has(8) && !s5
  const t13 = has(9) && seventh && !dim7
  if (t9b) use(1)
  if (t9) use(2)
  if (t11) use(5)
  if (t11s) use(6)
  if (t13b) use(8)
  if (t13) use(9)
  if (b5 && !q.includes('b5') && !q.startsWith('dim')) use(6)
  if (s5 && q !== 'aug') use(8)
  for (const k of I) if (!used.has(k)) return null

  const alts: string[] = []
  const adds: string[] = []
  const dominant = b7 && !min3 && !q.startsWith('m7b5')
  // the 7th and the extensions
  if (q === 'm7b5' || q === 'dim7' || q === 'dim' || q === 'dim(maj7)' || q === 'aug') {
    if (t9b) alts.push('b9')
    if (t9) adds.push('9')
    if (t11) adds.push('11')
    if (t13b) alts.push('b13')
    if (q === 'dim7' && t11s) adds.push('#11')
    // colours on a diminished or augmented chord are rarely meant (E°♭13 is C7/E); on a half-diminished chord they are fine
    cost += (alts.length + adds.length) * (q === 'm7b5' ? 0.8 : 2.2)
  } else {
    let ext = ''
    const top = t13 ? 13 : t11 && (min3 || !third) ? 11 : t9 ? 9 : 0
    if (seventh) {
      // C13 needs no 9 played (it is implied); C11 is a minor or a sus sound (over a major 3rd the 11 is an avoid note)
      if (top === 13) ext = '13'
      else if (top === 11 && (t9 || (min3 && b7))) ext = '11'
      else if (top === 9 || (top === 11 && t9)) ext = '9'
      else ext = '7'
      if (ext === '13' && t11 && min3) {
        /* m13: the 11 is part of it */
      } else if (t11 && ext !== '11') adds.push('11')
      if (ext === '7' && t13 && !t9) {
        /* unreachable: 13 is the ext */
      }
    } else if (six) {
      ext = t9 ? '6/9' : '6'
      if (t11) adds.push('11')
    } else {
      if (t9) adds.push('9')
      if (t11) adds.push('11')
    }
    if (ext === '9' || ext === '11' || ext === '13' || ext === '6/9') {
      /* the 9 is in the name */
    } else if (t9 && seventh) adds.push('9')
    if (M7) q += min3 ? '(maj' + (ext === '7' ? '7' : ext) + ')' : 'maj' + (ext === '7' ? '7' : ext)
    else q += ext
    if (q === 'm(maj7)' || q.startsWith('m(maj')) cost += 0.8
    if (t9b) alts.push('b9')
    if (sharp9) alts.push('#9')
    if (t11s) alts.push('#11')
    if (t13b) alts.push('b13')
    if (b5) alts.push('b5')
    if (s5) alts.push('#5')
    if (six && min3 && t11) cost += 1.5
    if (sus24) q += 'sus2sus4'
    else if (sus4) q += 'sus4'
    else if (sus2) q += 'sus2'
    if (!third && !sus4 && !sus2) q += 'no3'
    // colours that only a dominant carries easily
    if (!dominant && (t9b || sharp9)) cost += 3
    if (!dominant && t13b && !min3) cost += 2
    if (!dominant && t13b && min3) cost += 1.2
    if (maj3 && t11 && !(b7 && sus4)) cost += 2.5
    if (sharp9 && !b7) cost += 3
    // an altered note on a chord with no 7th is rarely how anyone writes it (Em♭13 is C/E)
    if (!seventh && !six && alts.length) cost += 3
    if (six && (sus4 || sus2)) cost += 2
    if (M7 && sus2) cost += 2.5
  }
  // in the symbol: alterations in order, adds as add9 / add11
  const addTxt = adds.map((a) => (seventh || six ? `(${a})` : `add${a}`)).join('')
  const altTxt = alts.length > 1 ? `(${alts.join(',')})` : alts.join('')
  cost += alts.length * 1.1 + adds.length * 1.3
  cost += (t9 ? 0.25 : 0) + (t13 ? 0.35 : 0) + (t11 && min3 ? 0.35 : 0)
  // a sus chord is heard as one with its 5th or its 7th: two notes a 4th or a 2nd apart are an interval, not a sus chord
  if (sus2 || sus4 || sus24) cost += I.size < 2 ? 4 : 1
  if (sus24) cost += 3
  if (six) cost += 0.5
  if (!p5 && !b5 && !s5 && I.size >= 2) cost += 0.2
  // the roles of the intervals, for the cost of the bass
  const roles: Reading['roles'] = {}
  if (maj3) roles[4] = 'third'
  if (min3) roles[3] = 'third'
  if (sus4 || sus24) roles[5] = 'sus'
  if (sus2 || sus24) roles[2] = 'sus'
  if (p5) roles[7] = 'fifth'
  else if (b5 || q.includes('dim') || q.includes('m7b5')) roles[6] = 'fifth'
  else if (s5) roles[8] = 'fifth'
  if (b7) roles[10] = 'seventh'
  if (M7) roles[11] = 'seventh'
  if (dim7 || six) roles[9] = 'seventh'
  // a last resort: two suspensions, no 3rd at all, a pile of adds, more than two alterations, colours on a dim or aug chord
  const dimAug = q.startsWith('dim') || q === 'aug'
  const last = sus24 || q.includes('no3') || adds.length >= 2 || alts.length > 2 || (dimAug && alts.length + adds.length > 0) || (six && min3 && t11)
  if (alts.length > 2) cost += 1.5
  return { q: q + altTxt + addTxt, cost, why, last, roles }
}

const flat = (t: string) => t.replace('b', '♭').replace('#', '♯')

/** What the bass costs when it is a note of the chord (the root is free). */
const BASS_COST = { third: 1, sus: 1.8, fifth: 1.2, seventh: 1.4, tension: 2.8 }
/** A reading with no root played; one that only a foreign bass holds up. */
const ROOTLESS_COST = 4.5
const FOREIGN_BASS_COST = 2.6
/** Readings dearer than the likeliest by more than this are far-fetched: nobody would say them. */
const WINDOW = 6

/** The notes of a key: the major scale, or the natural minor with its raised 7th. Null for a name that is not a key. */
function keyScale(key: string | undefined): { tonic: number; pcs: Set<number> } | null {
  const m = key?.trim().match(/^([A-G])([b#♭♯]?)(m|min|minor)?$/)
  if (!m) return null
  const tonic = mod(NAT[LET.indexOf(m[1])] + (m[2] === 'b' || m[2] === '♭' ? -1 : m[2] ? 1 : 0), 12)
  const steps = m[3] ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11]
  return { tonic, pcs: new Set(steps.map((k) => mod(tonic + k, 12))) }
}

/** A chord symbol of the context, read: its root, its notes, and whether it is a dominant kind (a ♭7 and no minor 3rd). */
function ctxChord(sym: string | null | undefined) {
  if (!sym) return null
  const r = parseChord(sym)
  if (!r.ok) return null
  const c = r.chord
  const has = (semi: number) => c.tones.some((t) => t.semi === semi)
  const dominant = has(10) && !has(3) && !has(11)
  return { root: c.rootPc, pcs: new Set(c.tones.map((t) => t.pc)), dominant }
}

/**
 * The likely names of a set of notes (MIDI), lowest first. Notes an octave apart count once; the lowest note is the bass.
 * Gives up to `limit` names, likeliest first; none for fewer than two different notes.
 * `ctx` (optional) re-ranks the readings by function: see NameContext. Without it only the rules above count.
 */
export function nameChord(midis: number[], limit = 8, ctx?: NameContext): ChordName[] {
  if (!midis.length) return []
  const sorted = [...midis].sort((a, b) => a - b)
  const P = [...new Set(sorted.map((m) => mod(m, 12)))]
  if (P.length < 2) return []
  const bass = mod(sorted[0], 12)
  // a quartal stack: three or more different notes, each a fourth above the one below
  const quartal = P.length >= 3 && (() => {
    const seq = sorted.map((m) => mod(m, 12)).filter((p, i, a) => a.indexOf(p) === i)
    return seq.every((p, i) => i === 0 || mod(p - seq[i - 1], 12) === 5)
  })()
  const out: ChordName[] = []
  const lasts = new Set<ChordName>()
  const seen = new Set<string>()

  const accept = (typed: string, cost: number, tags: string[], rootPc: number, upper?: number[], last = false, expectIt = false) => {
    const r = parseChord(typed)
    if (!r.ok) return
    const c = r.chord
    // read it back: the name must give exactly these notes (a named note that is not played is fine only when the
    // reader marks it as one that may be left out: the 5th, an implied 9th or 11th)
    const tonePcs = new Set([...c.tones.map((t) => t.pc), ...(c.bass ? [c.bass.pc] : [])])
    if (P.some((p) => !tonePcs.has(p))) return
    // what the name says must sound: not the plain 5th (any chord may leave it out), not a missing root of a rootless reading
    // (the chord of the chart is taken as it is written: a voicing of it may leave out any note)
    const need = c.tones.filter((t) => t.weight >= 6 && !(t.role === 'fifth' && t.alt === 0) && !(t.role === 'root' && !P.includes(t.pc)))
    if (!expectIt && need.some((t) => !P.includes(t.pc))) return
    if (!upper && c.bass && c.bass.pc !== bass) return
    if (seen.has(c.symbol)) return
    seen.add(c.symbol)
    const degreeOf = (m: number): string => {
      const p = mod(m, 12)
      const t: PTone | undefined = c.tones.find((x) => x.pc === p) ?? (c.bass?.pc === p ? c.bass : undefined)
      return t ? t.label : '?'
    }
    const n: ChordName = { symbol: c.symbol, typed, chord: c, cost, tags: quartal ? [...tags, 'quartal stack'] : tags, degrees: midis.map(degreeOf), rootless: !P.includes(rootPc) }
    out.push(n)
    if (last) lasts.add(n)
  }

  for (let r = 0; r < 12; r++) {
    const I = new Set(P.map((p) => mod(p - r, 12)).filter((k) => k !== 0))
    const rootPlayed = P.includes(r)
    if (!rootPlayed) {
      // a rootless reading needs the chord's guide tones: a 3rd and a 7th (or 6th) above the missing root; with only two
      // notes, the tritone of a dominant 7th (3rd and ♭7th) is the one guide-tone shell that says a chord
      const g3 = I.has(3) || I.has(4)
      const g7 = I.has(10) || I.has(11)
      const shell = P.length === 2 && I.has(4) && I.has(10)
      if (!g3 || !g7 || (P.length < 3 && !shell)) continue
    }
    const rd = readIntervals(I)
    // a power chord is the root and its 5th: with another bass it is not one
    if (!rd || (rd.q === '5' && bass !== r)) continue
    const minor = /^m(?!aj)/.test(rd.q) || rd.q.startsWith('dim')
    const rootName = (minor ? ROOT_MIN : ROOT_MAJ)[r]
    const tags = [...rd.why]
    let cost = rd.cost
    let typed = rootName + rd.q
    if (!rootPlayed) {
      cost += ROOTLESS_COST
      tags.unshift(`rootless: ${flat(rootName)} implied`)
    }
    if (bass !== r) {
      const bi = mod(bass - r, 12)
      const role = rd.roles[bi]
      if (rootPlayed) {
        cost += role ? BASS_COST[role] : BASS_COST.tension
        tags.unshift(role === 'third' ? '3rd in the bass' : role === 'fifth' ? '5th in the bass' : role === 'seventh' ? (bi === 9 && !rd.roles[10] && !rd.roles[11] ? '6th in the bass' : '7th in the bass') : role === 'sus' ? 'the suspended note in the bass' : 'a colour in the bass')
      }
      typed += '/' + ROOT_MAJ[bass]
    } else tags.unshift('root position')
    accept(typed, cost, tags, r, undefined, rd.last)
  }

  // slash readings: a plain chord over a bass that is not part of it (C/D, D/C, Fmaj7/G)
  const others = P.filter((p) => p !== bass)
  const bassOnce = sorted.filter((m) => mod(m, 12) === bass).length === 1 || others.length >= 3
  if (others.length >= 3 && bassOnce) {
    for (let r = 0; r < 12; r++) {
      if (!others.includes(r) || r === bass) continue
      const I = new Set(others.map((p) => mod(p - r, 12)).filter((k) => k !== 0))
      const rd = readIntervals(I)
      if (!rd || rd.why.length) continue
      // only plain upper chords: a triad or a seventh chord with at most one colour
      if (/[#b]\d|\(|add|sus/.test(rd.q)) continue
      const minor = /^m(?!aj)/.test(rd.q) || rd.q.startsWith('dim')
      const rootName = (minor ? ROOT_MIN : ROOT_MAJ)[r]
      const bi = mod(bass - r, 12)
      // a bass that is a chord tone of the upper chord is an inversion, read above already
      const parsedUpper = parseChord(rootName + rd.q)
      if (parsedUpper.ok && parsedUpper.chord.tones.some((t) => t.pc === bass)) continue
      accept(`${rootName}${rd.q}/${ROOT_MAJ[bass]}`, rd.cost + FOREIGN_BASS_COST + (bi === 2 || bi === 10 ? 0 : 0.8), [`slash: ${flat(ROOT_MAJ[bass])} bass under ${flat(rootName)}${flat(rd.q)}`], r, others)
    }
  }

  // last resorts (sus2sus4, no3, add piles, more than two alterations) only when nothing else explains the notes
  const plain = out.filter((x) => !lasts.has(x))
  let list = plain.length ? plain : out

  if (ctx) list = applyContext(list, ctx, P, bass, accept, out)
  for (const n of list) n.why ??= why(n)
  list.sort((a, b) => a.cost - b.cost)
  // far-fetched readings are left out: they are names nobody would say for these notes
  return list.filter((x) => x.cost <= list[0].cost + WINDOW).slice(0, limit)
}

/** A short reason for the reading, from its tags and its tones. */
function why(n: ChordName): string {
  const t = n.tags
  const parts: string[] = []
  const inBass = t.find((x) => x.endsWith('in the bass'))
  if (t.includes('root position')) parts.push('the bass is the root')
  else if (inBass) parts.push(inBass.replace(/^a /, ''))
  else if (t.some((x) => x.startsWith('slash'))) parts.push('a plain chord over a bass that is not in it')
  else if (t.some((x) => x.startsWith('rootless'))) parts.push('the root is implied by its 3rd and 7th')
  const has = (...l: string[]) => n.degrees.some((d) => l.includes(d))
  if (/sus/.test(n.typed)) parts.push('a suspension: no 3rd')
  else if (has('3', '♭3') && has('7', '♭7', '°7', '6')) parts.push('has a 3rd and a 7th or 6th')
  return parts.join('; ')
}

/** Re-ranks by function: the chart chord, the key, the chords around. Changes the cost and the `why` of the readings. */
function applyContext(
  list: ChordName[],
  ctx: NameContext,
  P: number[],
  bass: number,
  accept: (typed: string, cost: number, tags: string[], rootPc: number, upper?: number[], last?: boolean, expectIt?: boolean) => void,
  all: ChordName[],
): ChordName[] {
  const scale = keyScale(ctx.key)
  const next = ctxChord(ctx.next)
  const prev = ctxChord(ctx.prev)
  const lowest = list.length ? Math.min(...list.map((x) => x.cost)) : 0
  const reasons = new Map<ChordName, string[]>()
  const note = (n: ChordName, r: string) => reasons.set(n, [...(reasons.get(n) ?? []), r])

  let pinned: ChordName | null = null
  // 1. the chart chord, when these notes are a voicing of it (its 3rd, 7th or 6th, and its sus notes are there; the root,
  //    the 5th and the tensions may be left out): first, written over the bass when the bass is not its root
  const exp = ctx.expect ? parseChord(ctx.expect.trim()) : null
  if (exp?.ok) {
    const ec = exp.chord
    const voicing = ec.tones.filter((t) => t.role === 'third' || t.role === 'seventh' || t.role === 'sixth').every((t) => P.includes(t.pc)) && P.every((p) => ec.tones.some((t) => t.pc === p))
    if (voicing) {
      const typed = ctx.expect!.trim().replace(/\/(?!\d)[A-Ga-g][b#♭♯]?$/, '') + (ec.rootPc !== bass ? '/' + ROOT_MAJ[bass] : '')
      const sym = parseChord(typed)
      if (sym.ok) {
        if (!all.some((x) => x.chord.symbol === sym.chord.symbol)) accept(typed, lowest, ['as written in the chart'], ec.rootPc, undefined, false, true)
        const hit = all.find((x) => x.chord.symbol === sym.chord.symbol)
        if (hit) {
          if (!list.includes(hit)) list = [...list, hit]
          pinned = hit
          reasons.set(hit, [`the chart writes ${ctx.expect!.trim()}`])
        }
      }
    }
  }

  for (const n of list) {
    const c = n.chord
    const rootPc = c.rootPc
    // 2. a reading in the key beats a foreign one (the notes the reading names and that sound, and its root)
    if (scale) {
      const named = c.tones.filter((t) => P.includes(t.pc) || t.weight >= 8 || t.role === 'root')
      const foreign = named.filter((t) => !scale.pcs.has(t.pc)).length
      if (foreign === 0) {
        n.cost -= 0.6
        note(n, `diatonic to ${ctx.key}`)
      } else {
        n.cost += Math.min(foreign, 3) * 0.9
        note(n, `${foreign} note${foreign > 1 ? 's' : ''} outside ${ctx.key}`)
      }
    }
    // 3. the chords around it
    const minorSeventh = c.tones.some((t) => t.semi === 3) && c.tones.some((t) => t.semi === 10)
    const dominant = c.tones.some((t) => t.semi === 10) && !c.tones.some((t) => t.semi === 3) && !c.tones.some((t) => t.semi === 11)
    if (next) {
      const sym = ctx.next!.trim()
      if (mod(rootPc - next.root, 12) === 7) {
        // V–I when this is a dominant (or a sus) a fifth above the next root; ii–V when this is a minor 7th a fifth above a dominant
        if (dominant) {
          n.cost -= 2.4
          note(n, `V–I into ${sym}`)
        } else if (minorSeventh && next.dominant) {
          n.cost -= 1.8
          note(n, `ii–V into ${sym}`)
        } else {
          n.cost -= 1
          note(n, `a fifth above ${sym}`)
        }
      } else if (rootPc !== next.root && P.every((p) => next.pcs.has(p))) {
        n.cost -= 0.4
        note(n, `the same notes as ${sym}`)
      }
    }
    if (prev && mod(prev.root - rootPc, 12) === 7) {
      n.cost -= 1
      note(n, `follows ${ctx.prev!.trim()} a fifth down`)
    }
  }
  // the chart chord goes first, the others keep their order below it
  const first = pinned as ChordName | null
  if (first) first.cost = Math.min(...list.filter((x) => x !== first).map((x) => x.cost), lowest + 10) - 1
  for (const n of list) {
    const r = reasons.get(n)
    if (r) n.why = r.join('; ') + (why(n) ? ' · ' + why(n) : '')
  }
  return list
}
