/**
 * A piece written in the composer: a bass part on one staff, chord symbols over it.
 *
 * Time is counted in ticks, 12 to the quarter note, so every duration of the editor is a whole number:
 * 16th 3 · 8th 6 · quarter 12 · half 24 · whole 48, a dot adds half, and the eighth-note triplet is 4.
 * Notes keep their spelling (letter, accidental, octave), not only their pitch: the page writes them as the composer did.
 */
import { makeKey, type Key } from '../../../theory/keys'
import { LET, midiOf, mod, NAT, type Note } from '../../../theory/notes'

export const TPQ = 12

export interface SNote {
  id: number
  /** Start, in ticks from the beginning of the piece. */
  t: number
  /** Length, in ticks. */
  d: number
  n: Note
  /** Octave (scientific: C2 is the C on the second space of the bass clef… one below). */
  o: number
  /** A curved line from this note to the one right after it: a tie when the pitch is the same (one long note), a slur when it is not. */
  tie?: boolean
}

/** The repeat signs: the bars that open with |: and the bars that close with :| (bars from 0). */
export interface Repeats {
  open: number[]
  close: number[]
  /** The bars under the 1st-ending bracket (played the first time only) and under the 2nd (the second time only). */
  e1?: number[]
  e2?: number[]
}

/** A silence the composer wrote down. (The silences nobody wrote are drawn too, in pencil: they are only the gaps.) */
export interface SRest {
  id: number
  t: number
  d: number
}

export interface SChord {
  id: number
  t: number
  sym: string
}

export interface Song {
  title: string
  /** Beats per bar and the beat's note value: [4, 4], [3, 4], [6, 8]. */
  ts: [number, number]
  /** Quarter notes per minute. */
  tempo: number
  bars: number
  /** Key signature, as a key name: C, F, Bb, G, D, Am … */
  key: string
  notes: SNote[]
  chords: SChord[]
  /** The written silences. Older pieces have none. */
  rests?: SRest[]
  reps?: Repeats
}

export const midiOfS = (x: Pick<SNote, 'n' | 'o'>) => midiOf(x.n, x.o)
export const barTicks = (s: Pick<Song, 'ts'>) => (s.ts[0] * TPQ * 4) / s.ts[1]
export const beatTicks = (s: Pick<Song, 'ts'>) => (s.ts[1] === 8 && s.ts[0] % 3 === 0 ? (TPQ * 3) / 2 : (TPQ * 4) / s.ts[1])
export const songTicks = (s: Song) => s.bars * barTicks(s)

export const KEY_NAMES = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']
const keyCache = new Map<string, Key>()
export const keyOf = (name: string) => {
  let k = keyCache.get(name)
  if (!k) keyCache.set(name, (k = makeKey(KEY_NAMES.includes(name) ? name : 'C')))
  return k
}

/** The durations of the palette, longest first. */
export const DURS: { d: number; name: string; key: string }[] = [
  { d: 48, name: 'whole', key: '1' },
  { d: 24, name: 'half', key: '2' },
  { d: 12, name: 'quarter', key: '3' },
  { d: 6, name: 'eighth', key: '4' },
  { d: 3, name: 'sixteenth', key: '5' },
]

/** Diatonic staff step: letter + 7 × octave (G2, the bottom line of the bass clef, is 18). */
export const stepOf = (x: Pick<SNote, 'n' | 'o'>) => x.n.l + 7 * x.o
/** The note on a staff step, with the key signature's accidental. */
export const noteAtStep = (step: number, K: Key): { n: Note; o: number } => {
  const l = mod(step, 7)
  return { n: { l, a: K.sig[l] ?? 0 }, o: Math.floor(step / 7) }
}

/** A pitch spelled for the key (or near it): used when the pitch is changed by half steps. */
export function spellMidi(m: number, K: Key, prefer: 'up' | 'down' | null = null): { n: Note; o: number } {
  const p = mod(m, 12)
  const inKey = K.nat.find((x) => mod(NAT[x.l] + x.a, 12) === p)
  let n: Note
  if (inKey) n = inKey
  else {
    const nat = NAT.indexOf(p)
    if (nat >= 0) n = { l: nat, a: 0 }
    else {
      const flat = prefer === 'down' || (prefer == null && K.flat)
      n = flat ? { l: NAT.indexOf(mod(p + 1, 12)), a: -1 } : { l: NAT.indexOf(mod(p - 1, 12)), a: 1 }
    }
  }
  const o = Math.round((m - NAT[n.l] - n.a) / 12) - 1
  return { n, o }
}

export const noteName = (x: Pick<SNote, 'n' | 'o'>) => LET[x.n.l] + ['𝄫', '♭', '', '♯', '𝄪'][x.n.a + 2] + x.o

/** The chord sounding at tick t: the last one that starts at or before it. */
export function chordAt(s: Song, t: number): SChord | null {
  let best: SChord | null = null
  for (const c of s.chords) if (c.t <= t && (!best || c.t > best.t)) best = c
  return best
}

export const DEFAULT_SONG: Song = {
  title: 'Untitled',
  ts: [4, 4],
  tempo: 96,
  bars: 4,
  key: 'C',
  notes: [],
  chords: [],
}

export const nextId = (s: Song) => Math.max(0, ...s.notes.map((n) => n.id), ...s.chords.map((c) => c.id), ...(s.rests ?? []).map((r) => r.id)) + 1

/** Make a song safe: whole numbers, notes inside the piece, sorted, no two notes of one pitch at one time. */
export function cleanSong(raw: unknown): Song {
  const r = (raw ?? {}) as Partial<Song>
  const ts: [number, number] = Array.isArray(r.ts) && [2, 3, 4, 5, 6, 7, 9, 12].includes(+r.ts[0]) && [4, 8].includes(+r.ts[1]) ? [+r.ts[0], +r.ts[1]] : [4, 4]
  const s: Song = {
    title: typeof r.title === 'string' ? r.title.slice(0, 80) : 'Untitled',
    ts,
    tempo: Math.max(30, Math.min(300, Math.round(Number(r.tempo) || 96))),
    bars: Math.max(1, Math.min(64, Math.round(Number(r.bars) || 4))),
    key: KEY_NAMES.includes(String(r.key)) ? String(r.key) : 'C',
    notes: [],
    chords: [],
  }
  const end = songTicks(s)
  for (const n of Array.isArray(r.notes) ? r.notes : []) {
    const t = Math.round(Number(n.t))
    const d = Math.round(Number(n.d))
    if (!(t >= 0 && t < end && d > 0) || !n.n || !(n.n.l >= 0 && n.n.l <= 6) || Math.abs(n.n.a) > 2) continue
    s.notes.push({ id: Number(n.id) || 0, t, d: Math.min(d, end - t), n: { l: n.n.l, a: n.n.a }, o: Math.round(Number(n.o)), ...(n.tie ? { tie: true } : {}) })
  }
  for (const c of Array.isArray(r.chords) ? r.chords : []) {
    const t = Math.round(Number(c.t))
    if (t >= 0 && t < end && typeof c.sym === 'string' && c.sym.trim()) s.chords.push({ id: Number(c.id) || 0, t, sym: c.sym.trim().slice(0, 24) })
  }
  // a written silence lives only where nothing sounds: one that a note (or another silence) runs into is dropped
  const rests: SRest[] = []
  for (const x of Array.isArray(r.rests) ? r.rests : []) {
    const t = Math.round(Number(x.t))
    const d = Math.round(Number(x.d))
    if (!(t >= 0 && t < end && d > 0)) continue
    const d2 = Math.min(d, (Math.floor(t / barTicks(s)) + 1) * barTicks(s) - t)
    if (s.notes.some((n) => n.t < t + d2 && n.t + n.d > t) || rests.some((q) => q.t < t + d2 && q.t + q.d > t)) continue
    rests.push({ id: 0, t, d: d2 })
  }
  s.rests = rests.sort((a, b) => a.t - b.t)
  const bars = (xs: unknown) => [...new Set((Array.isArray(xs) ? xs : []).map(Number).filter((b) => Number.isInteger(b) && b >= 0 && b < s.bars))].sort((a, b) => a - b)
  const e1 = bars(r.reps?.e1)
  s.reps = { open: bars(r.reps?.open), close: bars(r.reps?.close), e1, e2: bars(r.reps?.e2).filter((b) => !e1.includes(b)) }
  let id = 1
  s.notes.sort((a, b) => a.t - b.t || midiOfS(a) - midiOfS(b)).forEach((n) => (n.id = id++))
  s.chords.sort((a, b) => a.t - b.t).forEach((c) => (c.id = id++))
  s.rests.forEach((x) => (x.id = id++))
  return s
}

// ───────────── the address: a song in a link ─────────────

/** Song → a short text for the page address: base64url of a compact form. */
export function encodeSong(s: Song): string {
  const c = [s.title, s.ts.join('/'), s.tempo, s.bars, s.key, s.notes.map((n) => [n.t, n.d, n.n.l, n.n.a, n.o, ...(n.tie ? [1] : [])].join('.')).join('_'), s.chords.map((x) => `${x.t}.${x.sym}`).join('_'), (s.rests ?? []).map((x) => `${x.t}.${x.d}`).join('_'), [s.reps?.open, s.reps?.close, s.reps?.e1, s.reps?.e2].map((x) => (x ?? []).join('.')).join('!')].join('~')
  const bytes = new TextEncoder().encode(c)
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeSong(txt: string): Song | null {
  try {
    const bin = atob(txt.replace(/-/g, '+').replace(/_/g, '/'))
    return decodePlain(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))))
  } catch {
    return null
  }
}

/** The piece from the text inside the link's code (the fields joined by ~), as decodeSong reads it after base64. */
export function decodePlain(c: string): Song | null {
  try {
    if (c.split('~').length < 7) return null
    const [title, ts, tempo, bars, key, notes, chords, rests, reps] = c.split('~')
    const nums = (x?: string) => (x ? x.split('.').map(Number) : [])
    let id = 1
    return cleanSong({
      title,
      ts: ts.split('/').map(Number),
      tempo: +tempo,
      bars: +bars,
      key,
      notes: (notes ? notes.split('_') : []).map((x) => {
        const [t, d, l, a, o, tie] = x.split('.').map(Number)
        return { id: id++, t, d, n: { l, a }, o, tie: !!tie }
      }),
      chords: (chords ? chords.split('_') : []).map((x) => {
        const i = x.indexOf('.')
        return { id: id++, t: +x.slice(0, i), sym: x.slice(i + 1) }
      }),
      rests: (rests ? rests.split('_') : []).map((x) => {
        const [t, d] = x.split('.').map(Number)
        return { id: id++, t, d }
      }),
      reps: { open: nums(reps?.split('!')[0]), close: nums(reps?.split('!')[1]), e1: nums(reps?.split('!')[2]), e2: nums(reps?.split('!')[3]) },
    })
  } catch {
    return null
  }
}

// ───────────── pieces written as text (the examples) ─────────────

const DUR_LETTER: Record<string, number> = { w: 48, h: 24, q: 12, e: 6, s: 3 }

/**
 * A piece from one line of text per bar: "[Cm7] Eb3q G3q Bb3h".
 * A note is its name, its octave and its length (w h q e s, a dot after it for dotted); notes joined by + sound together;
 * r is a rest; [Sym] writes a chord symbol at that place.
 */
export function fromText(head: Pick<Song, 'title' | 'ts' | 'tempo' | 'key'>, bars: string[]): Song {
  let id = 1
  const s: Song = { ...head, bars: bars.length, notes: [], chords: [], rests: [] }
  const BT = barTicks(s)
  bars.forEach((line, b) => {
    let t = b * BT
    for (const tok of line.trim().split(/\s+/).filter(Boolean)) {
      const ch = tok.match(/^\[(.+)\]$/)
      if (ch) {
        s.chords.push({ id: id++, t, sym: ch[1] })
        continue
      }
      const m = tok.match(/^(r|[A-G][#b]?-?\d(?:\+[A-G][#b]?-?\d)*)([whqes])(\.?)$/)
      if (!m) throw new Error(`bar ${b + 1}: cannot read "${tok}"`)
      const d = DUR_LETTER[m[2]] * (m[3] ? 1.5 : 1)
      if (m[1] === 'r') s.rests!.push({ id: id++, t, d })
      else
        for (const p of m[1].split('+')) {
          const q = p.match(/^([A-G])([#b]?)(-?\d)$/)!
          s.notes.push({ id: id++, t, d, n: { l: LET.indexOf(q[1]), a: q[2] === '#' ? 1 : q[2] === 'b' ? -1 : 0 }, o: +q[3] })
        }
      t += d
    }
  })
  return cleanSong(s)
}

/**
 * A jazz arrangement for bass over the chord changes of "Autumn Leaves", 64 bars: a head, then a solo chorus.
 *
 * The changes are the ones every jazz player knows (ii–V–I in the major key, then ii–V–i in its relative minor),
 * written the way a jazz chart writes them: 9ths and 13ths, ♭9 on the dominants that go to minor, a tritone-substitute
 * walk-down in the last eight (Gm7 G♭7 | Fm7 E7 | E♭maj7), and a V of iv to turn into the bridge.
 * The melody and the solo are new, written for this notebook (the tune's own melody is not reproduced):
 *   - the head: a falling three-note figure on the colours of each chord (the 13 of the dominant, the 9 of the minor),
 *     with the guide tones (3rd and 7th) written under it where each chord starts, so the voicing is on the page;
 *   - the solo: eighth-note lines that aim at the 3rd or the 7th of the next chord, with altered notes on the D7.
 */
export const leavesStudy = (): Song =>
  fromText({ title: 'Autumn Leaves (changes): jazz head and solo', ts: [4, 4], tempo: 132, key: 'Gm' }, [
    // ── head, A ──
    '[Cm9] Bb2+Eb3+G3q. F3e Eb3h',
    '[F13] A2+D3q. Eb3e A3h',
    '[Bbmaj9] A2+D3+F3q. Eb3e D3h',
    '[Ebmaj7] G2+C3q. D3e G3h',
    '[Am7b5] G2+C3+Eb3q. D3e C3h',
    '[D7b9] F#2+Bb2q. C3e F#3h',
    '[Gm6] E2+Bb2+D3h Bb2q G2q',
    '[Gm6] E3h. rq',
    // ── head, A again, higher ──
    '[Cm9] Eb3+Bb3q. G3e Eb3h',
    '[F13] Eb3+A3q. F3e D3q Eb3q',
    '[Bbmaj9] D3e F3e A3q C4h',
    '[Ebmaj7] D3+Bb3q. G3e D3h',
    '[Am7b5] G3+C4q. A3e G3q Eb3q',
    '[D7b9] D3e F#3e A3q C4q Bb3q',
    '[Gm6] E3+Bb3h G3h',
    '[Gm6] Bb2+E3+G3w',
    // ── head, B ──
    '[Am7b5] G2+C3+Eb3h C3q A2q',
    '[D7b9] F#2q A2q C3q Eb3q',
    '[Gm9] F2+Bb2+D3h. Bb2q',
    '[Gm6] G2h [G7b9] B2q Ab2q',
    '[Cm9] Bb2+Eb3+G3q. Eb3e D3h',
    '[F13] Eb3+A3q. G3e Eb3h',
    '[Bbmaj9] A2+D3+F3h D3q C3q',
    '[Ebmaj7] D3+G3h. D3q',
    // ── head, C: the walk-down ──
    '[Am7b5] G3+C4h A3q G3q',
    '[D7b9] C3+F#3q Eb3q D3h',
    '[Gm7] F3+Bb3q G3q [Gb7] Bb2+E3q Bb2q',
    '[Fm7] Eb3+Ab3q F3q [E7] G#2+D3q G#2q',
    '[Ebmaj7] D3+G3h Bb3q D4q',
    '[Am7b5] G3+C4q G3q [D7b9] C3+F#3q Eb3q',
    '[Gm6] E2+Bb2+D3h Bb2q G2q',
    '[Gm6] G2h [D7#9] rh',
    // ── solo, A ──
    '[Cm9] C3e D3e Eb3e G3e Bb3e G3e F3e Eb3e',
    '[F13] D3e Eb3e F3e A3e C4e A3e G3e F3e',
    '[Bbmaj9] D3q F3e A3e G3q F3q',
    '[Ebmaj7] Eb3e G3e Bb3e D4e C4q Bb3q',
    '[Am7b5] A3e G3e Eb3e C3e D3e Eb3e G3e A3e',
    '[D7b9] F#3e A3e C4e Eb4e D4e C4e Bb3e A3e',
    '[Gm6] G3q. D3e E3q G3q',
    '[Gm6] D3h rq D3e E3e',
    '[Cm9] Eb3e G3e Bb3e D4e C4q G3q',
    '[F13] A3e C4e Eb4e D4e C4e A3e G3e F3e',
    '[Bbmaj9] F3q D3q A3h',
    '[Ebmaj7] G3e F3e Eb3e D3e C3q Bb2q',
    '[Am7b5] C3e Eb3e G3e A3e C4q A3q',
    '[D7b9] F#3e Eb3e D3e C3e Bb2e A2e F#2q',
    '[Gm6] G2q Bb2q D3q E3q',
    '[Gm6] G3h. rq',
    // ── solo, B ──
    '[Am7b5] Eb3e D3e C3e A2e C3e Eb3e G3q',
    '[D7b9] F#3q A3e C4e Eb4q D4q',
    '[Gm9] Bb3e A3e G3e F3e D3q Bb2q',
    '[Gm6] G2q D3q [G7b9] B2e D3e F3e Ab3e',
    '[Cm9] G3e Eb3e D3e C3e Eb3q G3q',
    '[F13] A3q. G3e F3e Eb3e D3e C3e',
    '[Bbmaj9] D3e F3e A3e C4e Bb3h',
    '[Ebmaj7] G3q Bb3q D4q C4e Bb3e',
    // ── solo, C, and the end ──
    '[Am7b5] C4e A3e G3e Eb3e D3e C3e A2q',
    '[D7b9] D3e F#3e A3e C4e Eb4h',
    '[Gm7] D4e Bb3e G3e F3e [Gb7] E3e Db3e Bb2e Ab2e',
    '[Fm7] Ab2e C3e Eb3e G3e [E7] G#3e B3e D4e B3e',
    '[Ebmaj7] Bb3h G3q D3q',
    '[Am7b5] C3e Eb3e G3q [D7b9] F#3e Eb3e C3q',
    '[Gm6] D3q Bb2q G2h',
    '[Gm6/9] E2+A2+D3w',
  ])

/**
 * The chord chart of "Autumn Leaves" alone, 32 bars, every bar empty: the page to write the tune's melody on.
 * The arranger voices each chord as it stands, and around the melody once it is written.
 */
export const leavesChart = (): Song =>
  fromText({ title: 'Autumn Leaves', ts: [4, 4], tempo: 132, key: 'Gm' }, [
    '[Cm9]', '[F13]', '[Bbmaj9]', '[Ebmaj7]', '[Am7b5]', '[D7b9]', '[Gm6]', '[Gm6]',
    '[Cm9]', '[F13]', '[Bbmaj9]', '[Ebmaj7]', '[Am7b5]', '[D7b9]', '[Gm6]', '[Gm6]',
    '[Am7b5]', '[D7b9]', '[Gm6]', '[Gm6] rh [G7b9] rh', '[Cm9]', '[F13]', '[Bbmaj9]', '[Ebmaj7]',
    '[Am7b5]', '[D7b9]', '[Gm7] rh [Gb7] rh', '[Fm7] rh [E7] rh', '[Ebmaj7]', '[Am7b5] rh [D7b9] rh', '[Gm6]', '[Gm6]',
  ])

/** The example that is always there to open again. */
export const EXAMPLES: { id: string; name: string; make: () => Song }[] = [{ id: 'leaves', name: 'Autumn Leaves (changes): jazz head and solo, 64 bars', make: leavesStudy }]

// ───────────── the whole piece up or down ─────────────

const PCN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const pcOfName = (n: string) => mod(NAT[LET.indexOf(n[0])] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0), 12)
/** A chord symbol moved by half steps: its root and its slash bass change, the rest stays. */
export const transposeSym = (sym: string, by: number) =>
  sym
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/^([A-G][#b]?)/, (r) => PCN[mod(pcOfName(r) + by, 12)])
    .replace(/\/([A-G][#b]?)$/, (_, r: string) => '/' + PCN[mod(pcOfName(r) + by, 12)])

/** The piece moved by half steps: notes, chords and the key signature. */
export function transposeSong(s: Song, by: number): Song {
  const minor = s.key.endsWith('m')
  const tonic = pcOfName(minor ? s.key.slice(0, -1) : s.key)
  const names = minor ? ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'] : PCN
  const cand = names[mod(tonic + by, 12)]
  const key = KEY_NAMES.includes(cand) ? cand : minor ? 'Am' : 'C'
  const K = keyOf(key)
  return { ...s, key, notes: s.notes.map((n) => ({ ...n, ...spellMidi(midiOfS(n) + by, K, by > 0 ? 'up' : 'down') })), chords: s.chords.map((c) => ({ ...c, sym: transposeSym(c.sym, by) })) }
}


// ───────────── whole bars: in, out, again, empty ─────────────

const timed = <T extends { t: number }>(xs: T[] | undefined, f: (x: T) => T | null) => (xs ?? []).map(f).filter((x): x is T => x != null)

/** `n` empty bars before bar `bar`: everything from there on moves later. */
export function insertBars(s: Song, bar: number, n = 1): Song {
  if (s.bars + n > 64) return s
  const at = bar * barTicks(s)
  const by = n * barTicks(s)
  const f = <T extends { t: number }>(x: T) => (x.t >= at ? { ...x, t: x.t + by } : x)
  const mv = (xs?: number[]) => (xs ?? []).map((x) => (x >= bar ? x + n : x))
  return cleanSong({ ...s, bars: s.bars + n, notes: timed(s.notes, f), chords: timed(s.chords, f), rests: timed(s.rests, f), reps: { open: mv(s.reps?.open), close: mv(s.reps?.close), e1: mv(s.reps?.e1), e2: mv(s.reps?.e2) } })
}

/** Bars a to b (from 0, both included) taken out: what follows moves up. The last bar of a piece is emptied instead. */
export function removeBars(s: Song, a: number, b: number): Song {
  const n = b - a + 1
  if (s.bars - n < 1) return { ...s, notes: [], chords: [], rests: [], reps: { open: [], close: [], e1: [], e2: [] } }
  const from = a * barTicks(s)
  const to = (b + 1) * barTicks(s)
  const f = <T extends { t: number }>(x: T) => (x.t >= from && x.t < to ? null : x.t >= to ? { ...x, t: x.t - (to - from) } : x)
  const mv = (xs?: number[]) => (xs ?? []).filter((x) => x < a || x > b).map((x) => (x > b ? x - n : x))
  return cleanSong({ ...s, bars: s.bars - n, notes: timed(s.notes, f), chords: timed(s.chords, f), rests: timed(s.rests, f), reps: { open: mv(s.reps?.open), close: mv(s.reps?.close), e1: mv(s.reps?.e1), e2: mv(s.reps?.e2) } })
}

/** Bars a to b again, right after themselves. */
export function copyBars(s: Song, a: number, b: number): Song {
  const n = b - a + 1
  if (s.bars + n > 64) return s
  const from = a * barTicks(s)
  const to = (b + 1) * barTicks(s)
  const by = to - from
  const grown = insertBars(s, b + 1, n)
  const again = <T extends { t: number }>(xs: T[] | undefined) => (xs ?? []).filter((x) => x.t >= from && x.t < to).map((x) => ({ ...x, t: x.t + by }))
  return cleanSong({ ...grown, notes: [...grown.notes, ...again(s.notes)], chords: [...grown.chords, ...again(s.chords)], rests: [...(grown.rests ?? []), ...again(s.rests)] })
}

/** A new piece of bars a to b (from 0, both included): same key, time and tempo; what starts in the bars moves to the start. */
export function extractBars(s: Song, a: number, b: number): Song {
  const bt = barTicks(s)
  const from = a * bt
  const to = (b + 1) * bt
  const inside = (x: { t: number }) => x.t >= from && x.t < to
  const mv = <T extends { t: number }>(xs: T[] | undefined) => (xs ?? []).filter(inside).map((x) => ({ ...x, t: x.t - from }))
  const notes = s.notes.filter(inside).map((n) => {
    const tg = n.tie ? tieTarget(s, n) : null
    return { ...n, t: n.t - from, tie: n.tie && tg && inside(tg) ? true : undefined }
  })
  const chords = mv(s.chords)
  const held = chordAt(s, from)
  if (held && !chords.some((c) => c.t === 0)) chords.push({ id: 0, t: 0, sym: held.sym })
  const mb = (xs?: number[]) => (xs ?? []).filter((x) => x >= a && x <= b).map((x) => x - a)
  const title = (a === b ? `${s.title} (bar ${a + 1})` : `${s.title} (bars ${a + 1}–${b + 1})`).slice(0, 80)
  return cleanSong({ ...s, title, bars: b - a + 1, notes, chords, rests: mv(s.rests), reps: { open: mb(s.reps?.open), close: mb(s.reps?.close), e1: mb(s.reps?.e1), e2: mb(s.reps?.e2) } })
}

/** Bars a to b emptied: their notes and written silences, and their chords too when `chords`. The bars stay. */
export function emptyBars(s: Song, a: number, b: number, chords: boolean): Song {
  const from = a * barTicks(s)
  const to = (b + 1) * barTicks(s)
  const out = (x: { t: number }) => x.t < from || x.t >= to
  return { ...s, notes: s.notes.filter(out), rests: (s.rests ?? []).filter(out), chords: chords ? s.chords.filter(out) : s.chords }
}


// ───────────── ties and repeats ─────────────

/** The note a tied note's curve goes to: the one that starts where it ends, the same pitch first (a tie), else the nearest (a slur). */
export function tieTarget(s: Song, n: SNote): SNote | null {
  if (!n.tie) return null
  const next = s.notes.filter((x) => x.t === n.t + n.d)
  if (!next.length) return null
  const m = midiOfS(n)
  return next.reduce((best, x) => (Math.abs(midiOfS(x) - m) < Math.abs(midiOfS(best) - m) ? x : best))
}

/** True when the note is only the held end of a tie: it is not struck again. */
export const tiedInto = (s: Song, n: SNote) => s.notes.some((x) => x.tie && x.t + x.d === n.t && midiOfS(x) === midiOfS(n))

/** How long a note sounds, with every note tied to it. */
export function heldTicks(s: Song, n: SNote): number {
  let d = n.d
  let cur = n
  for (let k = 0; k < 64; k++) {
    const to = tieTarget(s, cur)
    if (!to || midiOfS(to) !== midiOfS(cur)) break
    d += to.d
    cur = to
  }
  return d
}

/**
 * The bars in the order they are played, with every repeat taken once more. On the first time through a repeat the
 * 1st-ending bars are played and the 2nd-ending bars are left out; on the way back it is the other way round.
 */
export function playOrder(s: Song): number[] {
  const open = new Set(s.reps?.open ?? [])
  const close = new Set(s.reps?.close ?? [])
  const e1 = new Set(s.reps?.e1 ?? [])
  const e2 = new Set(s.reps?.e2 ?? [])
  const out: number[] = []
  const done = new Set<number>()
  let from = 0
  let pass = 1
  let back = false
  for (let b = 0; b < s.bars && out.length < 512; ) {
    // a new repeat starts here (not when the music has just jumped back to it)
    if (open.has(b) && !back) (from = b), (pass = 1)
    back = false
    if ((pass === 1 && e2.has(b)) || (pass === 2 && e1.has(b))) {
      b++
      continue
    }
    // past the 2nd ending: the repeat is over, the next one starts fresh
    if (pass === 2 && !e2.has(b) && b > 0 && e2.has(b - 1)) pass = 1
    out.push(b)
    if (close.has(b) && !done.has(b)) {
      done.add(b)
      pass = 2
      back = true
      b = from
    } else b++
  }
  return out
}

/** The 1st or 2nd ending over bars a to b: put it, or take it away when those bars have it already. */
export function toggleEnding(s: Song, n: 1 | 2, a: number, b: number): Song {
  const cur = { open: [], close: [], e1: [], e2: [], ...s.reps }
  const key = n === 1 ? 'e1' : 'e2'
  const other = n === 1 ? 'e2' : 'e1'
  const span = Array.from({ length: b - a + 1 }, (_, i) => a + i)
  const has = span.every((x) => cur[key].includes(x))
  const mine = has ? cur[key].filter((x) => !span.includes(x)) : [...new Set([...cur[key], ...span])].sort((x, y) => x - y)
  return { ...s, reps: { ...cur, [key]: mine, [other]: cur[other].filter((x) => !span.includes(x)) } }
}

/** Put or take a repeat sign: |: at the start of bar a, :| at the end of bar b. */
export function toggleRepeat(s: Song, side: 'open' | 'close', bar: number): Song {
  const cur = { open: [], close: [], ...s.reps }
  const xs = cur[side].includes(bar) ? cur[side].filter((x) => x !== bar) : [...cur[side], bar].sort((a, b) => a - b)
  return { ...s, reps: { ...cur, [side]: xs } }
}


/**
 * A piece from whatever the composer pastes: a whole link, the song= code alone (base64), the text inside the code
 * (fields joined by ~), or JSON (a Song, or the JSON of the composer-link skill's script, with notes as "F#3").
 * Also gives the link's a= part when there is one.
 */
export function songFromAny(raw: string): { song: Song; a: string | null } | { error: string } {
  const txt = raw.trim()
  if (!txt) return { error: 'Paste a link, a code or a piece first.' }
  if (txt.startsWith('{')) {
    try {
      const j = JSON.parse(txt)
      const notes = (Array.isArray(j.notes) ? j.notes : []).map((n: { note?: string; n?: Note; o?: number; t: number; d: number; tie?: boolean }) => {
        if (n.n) return n
        const m = String(n.note ?? '').match(/^([A-G])(bb|b|##|#|)(-?\d)$/)
        if (!m) throw new Error(`not a note: “${n.note}”`)
        return { t: n.t, d: n.d, n: { l: LET.indexOf(m[1]), a: { bb: -2, b: -1, '': 0, '#': 1, '##': 2 }[m[2]] ?? 0 }, o: +m[3], tie: n.tie }
      })
      if (!Number(j.bars)) return { error: 'The JSON has no number of bars.' }
      return { song: cleanSong({ ...j, notes, reps: j.reps ?? j.repeats }), a: null }
    } catch (e) {
      return { error: `That JSON cannot be read: ${(e as Error).message}` }
    }
  }
  let code = txt
  let a: string | null = null
  if (txt.includes('song=')) {
    try {
      const q = new URL(txt.startsWith('http') ? txt : 'http://x/?' + txt.replace(/^.*?\?/, '')).searchParams
      code = q.get('song') ?? ''
      a = q.get('a')
    } catch {
      return { error: 'That link cannot be read.' }
    }
  }
  const song = code.includes('~') ? decodePlain(code) : decodeSong(code.replace(/\s+/g, ''))
  return song ? { song, a } : { error: 'That is not a piece of this composer: paste a whole link, its song= code, or the text inside it.' }
}


/**
 * The places of a bar where a chord symbol can go, in ticks: over every note of the bar, and on every beat.
 */
export function chordSlots(s: Song, bar: number): number[] {
  const BT = barTicks(s)
  const beat = beatTicks(s)
  const from = bar * BT
  const onsets = s.notes.filter((n) => n.t >= from && n.t < from + BT).map((n) => n.t)
  const beats: number[] = []
  for (let t = from; t < from + BT; t += beat) beats.push(t)
  return [...new Set([...onsets, ...beats])].sort((a, b) => a - b)
}
