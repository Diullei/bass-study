/**
 * A chord-symbol reader for anything a lead sheet may write.
 *
 *   root      C  F♯  B♭  Bb  bb  (♭ ♯ b # and double accidentals)
 *   quality   maj M Δ ∆ ^ ma major · m min mi - minor · dim ° o · aug + · ø (half-diminished) · 5 (power chord)
 *   number    6  69  6/9  7  9  11  13   (and 2 = add9, 4 = sus4)
 *   modifiers sus sus2 sus4 sus24 · add9 add2 add11 add4 add13 add6 add♭9 … · ♭5 ♯5 ♭9 ♯9 ♯11 ♭13 (+ and - work too)
 *             alt · no3 no5 omit3 omitR · maj7 inside brackets: m(maj7) dim(maj7)
 *   bass      C/E  Cmaj7/B♭  (any note, a chord tone or not) · C/5th C/♭7 (a degree) · C/1 C/2 C/3 (an inversion)
 *   words     "Cmaj7 2nd inversion", "C first inv", "Dm7 inv 3", "C root position"
 *
 * Brackets, commas and spaces only separate. Every note is spelled from its degree (the 3rd of A♭ is C, not B♯).
 */
import { iv, LET, mod, nm, pc, type Note } from './notes'

/** A chord tone, with how much the chord needs it. */
export interface PTone {
  /** Degree number as written: 1 2 3 4 5 6 7 9 11 13. */
  num: number
  /** Half steps away from the major-scale degree (♭3 = -1, °7 = -2, ♯11 = +1). */
  alt: number
  /** Display: R ♭3 3 4 ♭5 5 ♯5 6 °7 ♭7 7 ♭9 9 ♯9 11 ♯11 ♭13 13. */
  label: string
  /** Half steps above the root, 0–11. */
  semi: number
  pc: number
  note: Note
  /** What it does in the chord. */
  role: 'root' | 'third' | 'fifth' | 'sixth' | 'seventh' | 'tension' | 'bass'
  /** How much the chord needs it: notes are left out from the lowest weight up. 10 = never, 1 = first to go. */
  weight: number
  /** Written in the symbol (a named colour), not only implied by it. */
  named: boolean
}

export interface ParsedChord {
  input: string
  /** The symbol written cleanly: B♭13(♯11)/D. */
  symbol: string
  root: Note
  rootPc: number
  /** The chord's tones, root first, in stacked-thirds order. A slash note outside the chord is not here (see `bass`). */
  tones: PTone[]
  /** The note that must sound lowest, when the symbol asks for one (slash or inversion). */
  bass: PTone | null
  /** 0 root position, 1 first inversion … when the bass is a chord tone. */
  inversion: number | null
  /** "Dominant 13th, ♯11 · 1st inversion". */
  name: string
  /** How a doubtful part was read: "C2 read as Cadd9". */
  notes: string[]
}

export type ParseResult = { ok: true; chord: ParsedChord } | { ok: false; error: string; /** The part of the input that could not be read. */ at?: string }

const MAJOR: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 9: 2, 11: 5, 13: 9 }
const ACC = (a: number) => (a === -2 ? '𝄫' : a === -1 ? '♭' : a === 1 ? '♯' : a === 2 ? '𝄪' : '')
const labelOf = (num: number, alt: number) => (num === 1 ? 'R' : num === 7 && alt === -2 ? '°7' : ACC(alt) + num)
const SEMI_LABEL = ['R', '♭9', '9', '♯9', '3', '11', '♯11', '5', '♭13', '13', '♭7', '7']
const ORD = ['root position', '1st inversion', '2nd inversion', '3rd inversion', '4th inversion', '5th inversion']

/** Unicode and spelling variants → one plain form. Case matters afterwards only for M (major) against m (minor). */
function normalise(s: string): string {
  return s
    .replace(/[♭]/g, 'b')
    .replace(/[♯]/g, '#')
    .replace(/𝄫/g, 'bb')
    .replace(/𝄪/g, '##')
    .replace(/[−–—]/g, '-')
    .replace(/＋/g, '+')
    .replace(/[Δ∆△^]/g, 'maj')
    .replace(/[øØ]7?/g, 'm7b5')
    .replace(/°/g, 'dim')
    .replace(/[［【]/g, '(')
    .replace(/[］】]/g, ')')
}

type Third = 'maj' | 'min' | 'sus2' | 'sus4' | 'sus24' | 'none'

interface Build {
  third: Third
  fifth: number // alteration of the 5th, or null-ish via noFifth
  dimTriad: boolean
  seventh: number | null // alt of the 7th: -1 ♭7, 0 maj7, -2 °7
  sixth: boolean
  ext: 9 | 11 | 13 | null
  adds: { num: number; alt: number }[]
  alters: { num: number; alt: number }[]
  omit: Set<number>
  alt: boolean
  power: boolean
  read: string[]
  majSeventh: boolean // maj named
}

/**
 * Read a chord symbol. Never throws: an unreadable symbol comes back with the part that could not be read.
 */
export function parseChord(input: string): ParseResult {
  const raw = input.trim()
  if (!raw) return { ok: false, error: 'Type a chord, e.g. Cmaj7, F♯m7♭5, B♭13(♯11), G/B or Dm7 2nd inversion.' }
  let s = normalise(raw)

  // ── inversion in words ──
  let inversion: number | null = null
  const words: [RegExp, number][] = [
    [/\b(root\s*pos(ition)?|root\s*inv(ersion)?)\b/i, 0],
    [/\b(1st|first)\s*inv(ersion)?\b/i, 1],
    [/\b(2nd|second)\s*inv(ersion)?\b/i, 2],
    [/\b(3rd|third)\s*inv(ersion)?\b/i, 3],
    [/\binv(ersion)?\s*([0-3])\b/i, -1],
  ]
  for (const [re, n] of words) {
    const m = s.match(re)
    if (m) {
      inversion = n >= 0 ? n : +m[2]
      s = s.replace(re, ' ')
    }
  }
  s = s.replace(/\s+/g, '')
  if (!s) return { ok: false, error: 'There is no chord before the inversion.' }

  // ── root ──
  const rm = s.match(/^([A-Ga-g])(bb|##|b|#)?/)
  if (!rm) return { ok: false, error: `A chord starts with its root, a letter from A to G.`, at: s }
  const root: Note = { l: LET.indexOf(rm[1].toUpperCase()), a: rm[2] === 'b' ? -1 : rm[2] === 'bb' ? -2 : rm[2] === '#' ? 1 : rm[2] === '##' ? 2 : 0 }
  let rest = s.slice(rm[0].length)

  // ── slash bass (not the slash of 6/9 or m/maj7) ──
  let bassTxt: string | null = null
  const sl = rest.match(/\/([^/]+)$/)
  if (sl) {
    const before = rest.slice(0, sl.index)
    const tail = sl[1].replace(/\)$/, '')
    const is69 = /6$/.test(before) && /^9/.test(tail)
    const minMaj = /^(maj|Maj|MAJ|M)\d/.test(tail)
    if (!is69 && !minMaj) {
      if (!/^([A-Ga-g](bb|##|b|#)?|[1-3]|(bb|b|#)?\d{1,2}(st|nd|rd|th)?)$/.test(tail))
        return { ok: false, error: `After the slash comes the bass: a note (C/E), a degree (C/5th, C/b7) or an inversion (C/1). “${tail}” is none of these.`, at: tail }
      bassTxt = tail
      rest = before + (sl[1].endsWith(')') ? ')' : '')
    }
  }

  // ── quality ──
  const B: Build = { third: 'maj', fifth: 0, dimTriad: false, seventh: null, sixth: false, ext: null, adds: [], alters: [], omit: new Set(), alt: false, power: false, read: [], majSeventh: false }
  let p = 0
  const at = () => rest.slice(p)
  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = at().match(re)
    if (m) p += m[0].length
    return m
  }

  // the head: maj / minor / dim / aug / half-dim / power
  let head: 'maj' | 'min' | 'dim' | 'aug' | null = null
  if (take(/^(major|Major|MAJOR|maj|Maj|MAJ|Ma|M)(?![a-ln-z])/)) head = 'maj'
  else if (take(/^(minor|Minor|min|Min|mi|m|-)(?!aj)/)) head = 'min'
  else if (take(/^(halfdim|hdim)/i)) {
    head = 'min'
    B.alters.push({ num: 5, alt: -1 })
    B.seventh = -1
  } else if (take(/^(dim|o(?=7|$|\(|maj|M))/)) head = 'dim'
  else if (take(/^(aug|\+)(?=7|9|11|13|$|\(|maj|Maj|M|5$)/i)) {
    head = 'aug'
    take(/^5$/)
  } else if (take(/^5(?=$|\(|\/)/)) B.power = true

  if (head === 'min') {
    B.third = 'min'
    // minor-major: mMaj7 mM7 m(maj7) m/maj7 mΔ7
    const mm = take(/^[(/]?(maj|Maj|MAJ|M)(7|9|11|13)\)?/)
    if (mm) {
      B.majSeventh = true
      B.seventh = 0
      if (mm[2] !== '7') B.ext = +mm[2] as 9 | 11 | 13
    }
  }
  if (head === 'dim') {
    B.third = 'min'
    B.dimTriad = true
  }
  if (head === 'aug') B.fifth = 1

  // the number
  const num = take(/^(6\/9|69|6|7|9|11|13|2|4)(?![0-9])/)
  if (num) {
    const n = num[1]
    const maj = head === 'maj' || B.majSeventh
    const sev = maj ? 0 : head === 'dim' ? -2 : -1
    if (n === '6/9' || n === '69') {
      B.sixth = true
      B.adds.push({ num: 9, alt: 0 })
    } else if (n === '6') B.sixth = true
    else if (n === '7') B.seventh = sev
    else if (n === '2') {
      B.adds.push({ num: 9, alt: 0 })
      B.read.push(`“2” read as add9 (the 3rd stays; write sus2 to leave it out)`)
    } else if (n === '4') {
      B.third = 'sus4'
      B.read.push(`“4” read as sus4`)
    } else {
      B.seventh = sev
      B.ext = +n as 9 | 11 | 13
      if (head === 'dim') B.seventh = -2
    }
  }

  // the modifiers, in any order
  let guard = 0
  while (p < rest.length && guard++ < 40) {
    if (take(/^[(),\s]+/)) continue
    let m: RegExpMatchArray | null
    if ((m = take(/^sus(2sus4|4sus2|24|42|2|4)?/i))) {
      const k = m[1] ?? '4'
      B.third = k === '2' ? 'sus2' : k === '4' ? 'sus4' : 'sus24'
      continue
    }
    if ((m = take(/^add(bb|b|#|\+|-)?(2|4|6|9|11|13)/i))) {
      B.adds.push({ num: +m[2], alt: accOf(m[1]) })
      continue
    }
    if ((m = take(/^(maj|Maj|MAJ|M)(7|9|11|13)/))) {
      B.seventh = 0
      if (m[2] !== '7') B.ext = +m[2] as 9 | 11 | 13
      continue
    }
    if (take(/^alt(ered)?/i)) {
      B.alt = true
      continue
    }
    if ((m = take(/^(no|omit)(R|root|1|3|5|3rd|5th|9|11)(rd|th)?/i))) {
      const w = m[2].toLowerCase()
      B.omit.add(w === 'r' || w === 'root' || w === '1' ? 1 : parseInt(w))
      continue
    }
    if ((m = take(/^(bb|b|#|\+|-)(5|6|9|11|13)/))) {
      B.alters.push({ num: +m[2] === 6 ? 13 : +m[2], alt: accOf(m[1]) })
      continue
    }
    if (take(/^(aug|\+)(?![0-9])/i)) {
      B.alters.push({ num: 5, alt: 1 })
      continue
    }
    if ((m = take(/^dim(5)?/i))) {
      B.alters.push({ num: 5, alt: -1 })
      continue
    }
    // a bare tension in brackets: C7(13), C7(9)
    if ((m = take(/^(9|11|13)/))) {
      B.adds.push({ num: +m[1], alt: 0 })
      continue
    }
    if ((m = take(/^(7|6)/))) {
      if (m[1] === '7') B.seventh = B.seventh ?? -1
      else B.sixth = true
      continue
    }
    const bad = at().match(/^[^()\s,]+/)?.[0] ?? at()
    return { ok: false, error: `Cannot read “${bad}” in “${raw}”.`, at: bad }
  }

  // ── build the tones ──
  type T = { num: number; alt: number; role: PTone['role']; weight: number; named: boolean }
  const T: T[] = []
  const add = (t: T) => {
    const i = T.findIndex((x) => x.num === t.num && x.alt === t.alt)
    if (i >= 0) T[i] = { ...T[i], weight: Math.max(T[i].weight, t.weight), named: T[i].named || t.named }
    else T.push(t)
  }
  const drop = (num: number, alt?: number) => {
    for (let i = T.length - 1; i >= 0; i--) if (T[i].num === num && (alt == null || T[i].alt === alt)) T.splice(i, 1)
  }
  add({ num: 1, alt: 0, role: 'root', weight: 7, named: true })
  if (B.power) add({ num: 5, alt: 0, role: 'fifth', weight: 10, named: true })
  else {
    if (B.third === 'maj') add({ num: 3, alt: 0, role: 'third', weight: 10, named: false })
    else if (B.third === 'min') add({ num: 3, alt: -1, role: 'third', weight: 10, named: true })
    else {
      if (B.third === 'sus2' || B.third === 'sus24') add({ num: 2, alt: 0, role: 'third', weight: 10, named: true })
      if (B.third === 'sus4' || B.third === 'sus24') add({ num: 4, alt: 0, role: 'third', weight: 10, named: true })
    }
    add({ num: 5, alt: B.dimTriad ? -1 : B.fifth, role: 'fifth', weight: B.dimTriad || B.fifth ? 8 : 1, named: B.dimTriad || !!B.fifth })
  }
  // an extension without a 7th written still has one (C9 = C7 + 9)
  if (B.ext && B.seventh == null) B.seventh = -1
  if (B.alt && B.seventh == null) B.seventh = -1
  if (B.seventh != null) add({ num: 7, alt: B.seventh, role: 'seventh', weight: 9, named: true })
  if (B.sixth) add({ num: 6, alt: 0, role: 'sixth', weight: 9, named: true })
  const majorThird = B.third === 'maj'
  if (B.ext) {
    const top = B.ext
    add({ num: 9, alt: 0, role: 'tension', weight: top === 9 ? 8 : 4, named: top === 9 })
    // the 11 under a major 3rd is an avoid note: a 13th chord leaves it out; an 11th chord says it, and the 3rd gives way
    if (top === 11) add({ num: 11, alt: 0, role: 'tension', weight: 8, named: true })
    if (top === 13 && !majorThird) add({ num: 11, alt: 0, role: 'tension', weight: 2, named: false })
    if (top === 13) add({ num: 13, alt: 0, role: 'tension', weight: 8, named: true })
    if (top === 11 && majorThird) {
      const t3 = T.find((t) => t.num === 3)
      if (t3) t3.weight = 3
      B.read.push('the 3rd clashes with the 11th: it is the first note left out')
    }
  }
  for (const a of B.adds) {
    const role = a.num === 6 ? 'sixth' : a.num === 2 || a.num === 4 ? 'tension' : 'tension'
    add({ num: a.num, alt: a.alt, role, weight: 8, named: true })
  }
  for (const a of B.alters) {
    if (a.num === 5) {
      drop(5)
      add({ num: 5, alt: a.alt, role: 'fifth', weight: 8, named: true })
      continue
    }
    // an altered tension replaces the plain one the number implied (C13♭9: the 9 becomes ♭9)
    drop(a.num, 0)
    if (a.num === 11 && a.alt === 1 && majorThird) {
      /* ♯11 is the good 11 over a major 3rd */
    }
    add({ num: a.num, alt: a.alt, role: 'tension', weight: 8, named: true })
  }
  if (B.alt) {
    drop(5)
    drop(9, 0)
    drop(13, 0)
    add({ num: 9, alt: -1, role: 'tension', weight: 6, named: true })
    add({ num: 9, alt: 1, role: 'tension', weight: 6, named: true })
    add({ num: 13, alt: -1, role: 'tension', weight: 6, named: true })
    add({ num: 11, alt: 1, role: 'tension', weight: 3, named: true })
  }
  for (const o of B.omit) {
    if (o === 3) T.filter((t) => t.role === 'third').forEach((t) => drop(t.num, t.alt))
    else drop(o)
  }
  // a triad is three notes: its 5th is a third of the chord, not a note to spare (a 7th chord can do without it)
  if (!T.some((t) => t.role === 'seventh' || t.role === 'sixth' || t.role === 'tension')) T.filter((t) => t.role === 'fifth').forEach((t) => (t.weight = Math.max(t.weight, 7)))
  // a ♭5 and a ♯11 are the same note: keep one
  if (T.some((t) => t.num === 5 && t.alt === -1) && T.some((t) => t.num === 11 && t.alt === 1)) drop(11, 1)
  if (T.some((t) => t.num === 5 && t.alt === 1) && T.some((t) => t.num === 13 && t.alt === -1)) drop(5, 1)

  const order = (t: T) => ({ 1: 0, 3: 1, 2: 1.1, 4: 1.2, 5: 2, 6: 3, 7: 3.1, 9: 4, 11: 5, 13: 6 })[t.num] ?? 9
  T.sort((a, b) => order(a) - order(b) || a.alt - b.alt)

  const rootPc = pc(root)
  const tones: PTone[] = T.map((t) => {
    const semi = mod(MAJOR[t.num] + t.alt, 12)
    const note = iv(root, t.num, semi)
    return { num: t.num, alt: t.alt, label: labelOf(t.num, t.alt), semi, pc: mod(rootPc + semi, 12), note, role: t.role, weight: t.weight, named: t.named }
  })
  // two tones on one pitch (C6 add13): keep the first
  const seen = new Set<number>()
  for (let i = 0; i < tones.length; i++) {
    if (seen.has(tones[i].pc)) tones.splice(i--, 1)
    else seen.add(tones[i].pc)
  }

  // ── the bass ──
  let bass: PTone | null = null
  const notes = [...B.read]
  const stack = tones.filter((t) => ['root', 'third', 'fifth', 'seventh', 'sixth'].includes(t.role))
  const fromInversion = (k: number): ParseResult | null => {
    if (k === 0) {
      bass = tones[0]
      return null
    }
    if (k >= stack.length) return { ok: false, error: `${nm(root)}${rest.slice(0, p)} has ${stack.length} notes in its stack of thirds: there is no ${ORD[k]}.` }
    bass = stack[k]
    return null
  }
  if (bassTxt) {
    const inv = bassTxt.match(/^[1-3]$/)
    const deg = bassTxt.match(/^(bb|b|#)?(\d{1,2})(st|nd|rd|th)?$/)
    const note = bassTxt.match(/^([A-Ga-g])(bb|##|b|#)?$/)
    if (inv) {
      const r = fromInversion(+inv[0])
      if (r) return r
      notes.push(`/${bassTxt} read as the ${ORD[+inv[0]]}`)
    } else if (deg) {
      const n = +deg[2]
      if (!(n in MAJOR)) return { ok: false, error: `“/${bassTxt}”: there is no degree ${n}.`, at: bassTxt }
      const want = deg[1] ? accOf(deg[1]) : null
      const hit = tones.find((t) => (t.num === n || t.num === (n > 7 ? n - 7 : n + 7)) && (want == null || t.alt === want))
      if (hit) bass = hit
      else {
        const alt = want ?? 0
        const semi = mod(MAJOR[n] + alt, 12)
        bass = { num: n, alt, label: labelOf(n, alt), semi, pc: mod(rootPc + semi, 12), note: iv(root, n, semi), role: 'bass', weight: 11, named: true }
      }
    } else if (note) {
      const bn: Note = { l: LET.indexOf(note[1].toUpperCase()), a: note[2] === 'b' ? -1 : note[2] === 'bb' ? -2 : note[2] === '#' ? 1 : note[2] === '##' ? 2 : 0 }
      const hit = tones.find((t) => t.pc === pc(bn))
      if (hit) bass = { ...hit, note: bn }
      else {
        const semi = mod(pc(bn) - rootPc, 12)
        bass = { num: 0, alt: 0, label: SEMI_LABEL[semi], semi, pc: pc(bn), note: bn, role: 'bass', weight: 11, named: true }
      }
    }
  }
  if (inversion != null) {
    if (bassTxt) return { ok: false, error: 'Write the bass once: a slash or an inversion, not both.' }
    const r = fromInversion(inversion)
    if (r) return r
  }
  const b = bass as PTone | null
  let inv: number | null = null
  if (b && b.role !== 'bass') {
    const k = stack.findIndex((t) => t.pc === b.pc)
    inv = k >= 0 ? k : null
    if (b.role === 'root' && inversion == null && !bassTxt?.match(/^[1-3]$/)) {
      // C/C: plain root position
    }
  }
  if (b) {
    // the bass must sound: whatever it is, it is never left out
    const t = tones.find((x) => x.pc === b.pc)
    if (t) t.weight = 11
  }

  const quality = qualityName(tones, B)
  const symbol =
    nm(root) +
    prettyRest(rest) +
    (b ? (inversion != null || bassTxt?.match(/^[1-3]$/) ? '' : '/' + nm(b.note)) : '')
  const invText = b ? (inv != null ? ORD[inv] : b.role === 'bass' ? `${nm(b.note)} in the bass (not in the chord)` : `${nm(b.note)} (the ${b.label}) in the bass`) : null
  return {
    ok: true,
    chord: {
      input: raw,
      symbol: inversion != null || bassTxt?.match(/^[1-3]$/) ? `${symbol} (${ORD[inv ?? 0]})` : symbol,
      root,
      rootPc,
      tones,
      bass: b,
      inversion: inv,
      name: quality + (invText && !(inv === 0 && inversion == null && !bassTxt) ? ' · ' + invText : ''),
      notes,
    },
  }
}

const accOf = (s?: string) => (!s ? 0 : s === 'b' || s === '-' ? -1 : s === 'bb' ? -2 : s === '#' || s === '+' ? 1 : 0)

/** The part after the root, with real accidentals. */
function prettyRest(r: string) {
  return r
    .replace(/bb(?=\d)/g, '𝄫')
    .replace(/b(?=\d)/g, '♭')
    .replace(/#/g, '♯')
    .replace(/(?<=[\d(,])\+(?=\d)/g, '♯')
    .replace(/(?<=[\d(,])-(?=\d)/g, '♭')
    .replace(/^dim/, '°')
    .replace(/^o(?=7|$)/, '°')
}

function qualityName(tones: PTone[], B: Build): string {
  const has = (num: number, alt = 0) => tones.some((t) => t.num === num && t.alt === alt)
  if (B.power) return 'Power chord (root and 5th)'
  const third = B.third === 'maj' ? 'maj' : B.third === 'min' ? 'min' : 'sus'
  const sev = tones.find((t) => t.num === 7)
  const five = tones.find((t) => t.num === 5)
  let base: string
  if (third === 'min' && five?.alt === -1 && sev?.alt === 0) base = 'Diminished major 7th'
  else if (third === 'min' && five?.alt === -1 && sev?.alt === -1) base = 'Half-diminished'
  else if (third === 'min' && five?.alt === -1 && sev?.alt === -2) base = 'Diminished 7th'
  else if (third === 'min' && five?.alt === -1 && !sev) base = 'Diminished triad'
  else if (third === 'maj' && five?.alt === 1 && !sev) base = 'Augmented triad'
  else if (!sev && has(6)) base = third === 'min' ? 'Minor 6th' : third === 'sus' ? 'Suspended 6th' : 'Major 6th'
  else if (!sev) base = third === 'min' ? 'Minor triad' : third === 'sus' ? (B.third === 'sus2' ? 'Suspended 2nd' : B.third === 'sus24' ? 'Suspended 2nd and 4th' : 'Suspended 4th') : 'Major triad'
  else if (sev.alt === 0) base = third === 'min' ? 'Minor-major 7th' : 'Major 7th'
  else base = third === 'min' ? 'Minor 7th' : third === 'sus' ? 'Dominant 7th sus' : 'Dominant 7th'
  if (B.ext && sev) base = base.replace('7th', `${B.ext}th`)
  const extra = tones
    .filter((t) => t.named && (t.role === 'tension' || (t.role === 'fifth' && t.alt !== 0 && !/dim|Diminished|Half|Augmented/.test(base))))
    .filter((t) => !(B.ext && t.num === B.ext && t.alt === 0))
    .map((t) => (B.adds.some((a) => a.num === t.num && a.alt === t.alt) && !(B.sixth && t.num === 9) ? 'add ' : '') + t.label)
  if (B.alt) return base + ' altered (♭9 ♯9 ♯11 ♭13)'
  if (B.sixth && has(9)) return base.replace('6th', '6/9')
  return base + (extra.length ? ', ' + extra.filter((x) => !(B.sixth && x === 'add 9')).join(' ') : '') + (B.omit.size ? ` (no ${[...B.omit].map((o) => (o === 1 ? 'root' : o)).join(', ')})` : '')
}
