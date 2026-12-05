/**
 * The bass the whole notebook is drawn for: how many strings, and what each one is tuned to.
 *
 * One instrument is current at a time (Settings). Everything that puts a note on a string reads it from here:
 * chord diagrams, fingerings, the voicing engine, tab under the staff, scale shapes. The arrays below are changed
 * in place when the setting changes, so a module that imported them always sees the current bass.
 *
 * The chord method is written for a five-string bass tuned B E A D G (`REF`). On another bass its shapes are
 * moved to the same notes on the strings that bass has (features/chords/retune).
 */

export type BassType = '4' | '5' | '5c' | '6'

export interface InstrumentCfg {
  type: BassType
  /** Half steps each string is tuned away from the standard note of its type, low string to high. */
  tune: number[]
}

export const BASS_TYPES: Record<BassType, { label: string; ids: string[]; open: number[] }> = {
  '4': { label: '4 strings · E A D G', ids: ['E', 'A', 'D', 'G'], open: [28, 33, 38, 43] },
  '5': { label: '5 strings, low B · B E A D G', ids: ['B', 'E', 'A', 'D', 'G'], open: [23, 28, 33, 38, 43] },
  '5c': { label: '5 strings, high C · E A D G C', ids: ['E', 'A', 'D', 'G', 'C'], open: [28, 33, 38, 43, 48] },
  '6': { label: '6 strings · B E A D G C', ids: ['B', 'E', 'A', 'D', 'G', 'C'], open: [23, 28, 33, 38, 43, 48] },
}

export const DEFAULT_INSTRUMENT: InstrumentCfg = { type: '5', tune: [] }
/** How far a string may be tuned from its standard note, in half steps. */
export const TUNE_RANGE = 3

/** The tuning the chord method's shapes and string names are written in. */
export const REF = { ids: ['B', 'E', 'A', 'D', 'G'], open: [23, 28, 33, 38, 43] }

const PC = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
/** "E♭1": a pitch with its octave. */
export const pitchLabel = (m: number) => PC[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1)

/** The current bass. `open` and `names` and `ids` are changed in place: keep the arrays, not copies of them. */
export const INST = {
  type: '5' as BassType,
  /** The standard name of each string of this type of bass, low to high. Never changes with the tuning: an E string tuned down to D is still "the E string" of the lessons. */
  ids: [...BASS_TYPES['5'].ids],
  /** Open strings, sounding MIDI, low to high. */
  open: [...BASS_TYPES['5'].open],
  /** What each string is called on diagrams: the note it is tuned to. Two strings on the same note: the lower one in lower case. */
  names: [...BASS_TYPES['5'].ids],
  tune: [0, 0, 0, 0, 0],
  /** Changes whenever the instrument changes: a React key, a cache key. */
  key: '5',
  /** Every string a fourth above the one below: Law 1 (5 × strings + frets) holds as written. */
  fourths: true,
  /** B E A D G, standard: the bass the chord method is written for. */
  reference: true,
}

/** A setting from storage (or anywhere) made safe: a known type, whole numbers in range, strings still rising. */
export function cleanInstrument(raw: unknown): InstrumentCfg {
  const r = (raw ?? {}) as Partial<InstrumentCfg>
  const type: BassType = r.type && r.type in BASS_TYPES ? r.type : '5'
  const base = BASS_TYPES[type].open
  let tune = base.map((_, i) => {
    const v = Math.round(Number(Array.isArray(r.tune) ? r.tune[i] : 0))
    return Number.isFinite(v) ? Math.max(-TUNE_RANGE, Math.min(TUNE_RANGE, v)) : 0
  })
  // a string must stay above the one below it
  if (base.some((o, i) => i > 0 && o + tune[i] <= base[i - 1] + tune[i - 1])) tune = base.map(() => 0)
  return { type, tune }
}

const listeners = new Set<() => void>()
/** Run `fn` each time the instrument changes (to clear a cache, to rebuild a table). */
export const onInstrument = (fn: () => void) => void listeners.add(fn)

/** Make `cfg` the current bass. Safe to call again with the same value. Returns whether anything changed. */
export function setInstrument(cfg: unknown): boolean {
  const c = cleanInstrument(cfg)
  const key = c.type + (c.tune.some(Boolean) ? ':' + c.tune.join(',') : '')
  if (key === INST.key) return false
  const T = BASS_TYPES[c.type]
  const open = T.open.map((o, i) => o + c.tune[i])
  const names = open.map((m, i) => (c.tune[i] ? PC[m % 12] : T.ids[i]))
  // the same note on two strings: the lower one is written in lower case, so each string still has its own name
  names.forEach((n, i) => {
    if (names.indexOf(n) !== i) names[names.indexOf(n)] = n.toLowerCase()
  })
  INST.type = c.type
  INST.ids.splice(0, INST.ids.length, ...T.ids)
  INST.open.splice(0, INST.open.length, ...open)
  INST.names.splice(0, INST.names.length, ...names)
  INST.tune = c.tune
  INST.key = key
  INST.fourths = open.every((m, i) => i === 0 || m - open[i - 1] === 5)
  INST.reference = c.type === '5' && !c.tune.some(Boolean)
  listeners.forEach((f) => f())
  return true
}

/** "E A D G C", or with the octaves when a string is tuned away from standard. */
export const tuningText = () => INST.names.join(' ')
