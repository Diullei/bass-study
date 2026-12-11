/**
 * Naming a chord from its notes: the reverse of the chord-symbol reader.
 *
 * Every pitch class is tried as the root, the twelve of them, so a rootless voicing still gets its name. For one root,
 * each interval above it gets the job it most likely has (the 3rd before the ♯9, the ♭5 before the ♯11 when there is no
 * 5th, the 6 before the 13 when there is no 7th …), and a symbol is written from those jobs. A second reading puts the
 * bass under a simpler chord (C/D besides D9sus4). Every symbol is then read back with the chord reader: a name is
 * kept only when it gives back exactly the notes that were played, so a name can always be taken to the fitter as it is.
 *
 * The names are ranked by how a musician would say them: the bass as root first; plain chords before altered ones;
 * an inversion or a slash when the bass is not the root; a rootless reading last, only when the notes hold a 3rd and a 7th.
 */
import { parseChord, type ParsedChord, type PTone } from './chordParse'
import { mod } from './notes'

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
}

// how a root is spelled: flats on the black keys, but the sharp a minor chord is written with (C♯m, F♯m, G♯m)
const ROOT_MAJ = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const ROOT_MIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

interface Reading {
  q: string
  cost: number
  why: string[]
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
      return { q: '5', cost: 1.5, why: ['power chord'] }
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
  } else {
    let ext = ''
    const top = t13 ? 13 : t11 && (min3 || !third) ? 11 : t9 ? 9 : 0
    if (seventh) {
      // C13 needs no 9 played (it is implied); C11 is a minor or a sus sound (over a major 3rd the 11 is an avoid note)
      if (top === 13) ext = '13'
      else if (top === 11 && t9) ext = '11'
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
    if (sus24) q += 'sus2sus4'
    else if (sus4) q += 'sus4'
    else if (sus2) q += 'sus2'
    if (!third && !sus4 && !sus2) q += 'no3'
    // colours that only a dominant carries easily
    if (!dominant && (t9b || sharp9)) cost += 3
    if (!dominant && t13b && !min3) cost += 2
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
  if (six) cost += 0.5
  if (!p5 && !b5 && !s5 && I.size >= 2) cost += 0.2
  return { q: q + altTxt + addTxt, cost, why }
}

const ORD = ['root', '3rd', '5th', '7th']

/**
 * The likely names of a set of notes (MIDI), lowest first. Notes an octave apart count once; the lowest note is the bass.
 * Gives up to `limit` names, likeliest first; none for fewer than two different notes.
 */
export function nameChord(midis: number[], limit = 8): ChordName[] {
  if (!midis.length) return []
  const sorted = [...midis].sort((a, b) => a - b)
  const P = [...new Set(sorted.map((m) => mod(m, 12)))]
  if (P.length < 2) return []
  const bass = mod(sorted[0], 12)
  const out: ChordName[] = []
  const seen = new Set<string>()

  const accept = (typed: string, cost: number, tags: string[], rootPc: number, upper?: number[]) => {
    const r = parseChord(typed)
    if (!r.ok) return
    const c = r.chord
    // read it back: the name must give exactly these notes (a named note that is not played is fine only when the
    // reader marks it as one that may be left out: the 5th, an implied 9th or 11th)
    const tonePcs = new Set([...c.tones.map((t) => t.pc), ...(c.bass ? [c.bass.pc] : [])])
    if (P.some((p) => !tonePcs.has(p))) return
    // what the name says must sound: not the plain 5th (any chord may leave it out), not a missing root of a rootless reading
    const need = c.tones.filter((t) => t.weight >= 6 && !(t.role === 'fifth' && t.alt === 0) && !(t.role === 'root' && !P.includes(t.pc)))
    if (need.some((t) => !P.includes(t.pc))) return
    if (!upper && c.bass && c.bass.pc !== bass) return
    if (seen.has(c.symbol)) return
    seen.add(c.symbol)
    const degreeOf = (m: number): string => {
      const p = mod(m, 12)
      const t: PTone | undefined = c.tones.find((x) => x.pc === p) ?? (c.bass?.pc === p ? c.bass : undefined)
      return t ? t.label : '?'
    }
    out.push({ symbol: c.symbol, typed, chord: c, cost, tags, degrees: midis.map(degreeOf), rootless: !P.includes(rootPc) })
  }

  for (let r = 0; r < 12; r++) {
    const I = new Set(P.map((p) => mod(p - r, 12)).filter((k) => k !== 0))
    const rootPlayed = P.includes(r)
    if (!rootPlayed) {
      // a rootless reading needs the chord's guide tones: a 3rd and a 7th (or 6th) above the missing root
      const g3 = I.has(3) || I.has(4)
      const g7 = I.has(10) || I.has(11)
      if (!g3 || !g7 || P.length < 3) continue
    }
    const rd = readIntervals(I)
    if (!rd) continue
    const minor = /^m(?!aj)/.test(rd.q) || rd.q.startsWith('dim')
    const rootName = (minor ? ROOT_MIN : ROOT_MAJ)[r]
    const tags = [...rd.why]
    let cost = rd.cost
    let typed = rootName + rd.q
    if (!rootPlayed) {
      cost += 5.5
      tags.unshift(`rootless: ${rootName.replace('b', '♭').replace('#', '♯')} implied`)
    }
    if (bass !== r) {
      const bi = mod(bass - r, 12)
      const role = bi === 3 || bi === 4 ? 1 : bi === 6 || bi === 7 || bi === 8 ? 2 : bi === 9 || bi === 10 || bi === 11 ? 3 : -1
      if (rootPlayed) {
        cost += role === 1 ? 2 : role === 2 ? 3 : role === 3 ? 2.6 : 4.5
        tags.unshift(role > 0 ? `${ORD[role]} in the bass` : 'a colour in the bass')
      }
      typed += '/' + ROOT_MAJ[bass]
    } else tags.unshift('root position')
    accept(typed, cost, tags, r)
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
      accept(`${rootName}${rd.q}/${ROOT_MAJ[bass]}`, rd.cost + 2.6 + (bi === 2 || bi === 10 ? 0 : 0.8), [`slash: ${ROOT_MAJ[bass].replace('b', '♭').replace('#', '♯')} bass under ${rootName.replace('b', '♭').replace('#', '♯')}${rd.q.replace('b', '♭').replace('#', '♯')}`], r, others)
    }
  }
  out.sort((a, b) => a.cost - b.cost)
  // far-fetched readings are left out: they are names nobody would say for these notes
  return out.filter((x) => x.cost <= out[0].cost + 5.5).slice(0, limit)
}
