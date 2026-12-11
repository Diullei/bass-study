import { useCallback, useState } from 'react'
import { KEYS, load, store } from '../../state/storage'
import type { FitOpts, Win } from './fit'

export const FIT_PATH = '/fit'

export interface FitState {
  chord: string
  win: Win
  opts: Omit<FitOpts, 'hand'>
  /** What the dots say: the degree in the chord, or the note's name. */
  labels: 'deg' | 'note'
  /** Show every chord tone on the neck, softly. */
  ghosts: boolean
  recent: string[]
  /** Fit a typed chord to the hand, name the notes put on the neck, or write a piece and see it on the neck. */
  mode: 'fit' | 'name' | 'compose'
  /** The notes put on the neck in naming mode, as a shape: a fret or x per string, lowest string first. */
  placed: string
  /** 2: every string may sound (doublings, string toggles). An older save asked for 4 notes at most by default. */
  version?: number
}

export const DEFAULT_FIT: FitState = {
  chord: 'Cmaj7',
  win: { from: 5, to: 8 },
  opts: { voicing: 'any', root: 'bass', density: 'full', maxNotes: 6, open: false, clarity: true, off: [] },
  labels: 'deg',
  ghosts: true,
  recent: [],
  mode: 'fit',
  placed: '',
}

export const readFit = (): FitState => {
  const v = load<Partial<FitState>>(KEYS.fit, {})
  const opts = { ...DEFAULT_FIT.opts, ...(v.opts ?? {}) }
  if (!v.version) opts.maxNotes = DEFAULT_FIT.opts.maxNotes
  if (!Array.isArray(opts.off)) opts.off = []
  return { ...DEFAULT_FIT, ...v, version: 2, opts, win: v.win && v.win.from >= 1 && v.win.to >= v.win.from ? v.win : DEFAULT_FIT.win }
}

const VOICINGS = ['any', 'closed', 'open', 'drop2', 'drop3']
const ROOTS = ['bass', 'free', 'none']
const DENSITIES = ['full', 'essential', 'shell']

/**
 * The address of the page, to share it. Naming: ?mode=name&s=x-8-x-9-9. Fitting: ?c=Bb13%2311&w=8-11&v=drop2&r=free&n=shell&m=5&o=1&k=0&x=04 (x: silent strings).
 * The chord and the window always; a setting only when it is not the default.
 */
export function toQuery(st: FitState): URLSearchParams {
  const q = new URLSearchParams()
  if (st.mode === 'compose') {
    // the composer writes its piece into the address itself
    q.set('mode', 'compose')
    return q
  }
  if (st.mode === 'name') {
    q.set('mode', 'name')
    if (st.placed.replace(/[x-]/g, '')) q.set('s', st.placed)
    return q
  }
  q.set('c', st.chord)
  q.set('w', `${st.win.from}-${st.win.to}`)
  const d = DEFAULT_FIT.opts
  const o = st.opts
  if (o.voicing !== d.voicing) q.set('v', o.voicing)
  if (o.root !== d.root) q.set('r', o.root)
  if (o.density !== d.density) q.set('n', o.density)
  if (o.maxNotes !== d.maxNotes) q.set('m', String(o.maxNotes))
  if (o.open !== d.open) q.set('o', o.open ? '1' : '0')
  if (o.clarity !== d.clarity) q.set('k', o.clarity ? '1' : '0')
  if (o.off.length) q.set('x', [...o.off].sort().join(''))
  return q
}

/** A shared address over the saved state: what the address says wins, what it leaves out is reset to the default. */
export function fromQuery(q: URLSearchParams, saved: FitState): FitState {
  if (q.get('mode') === 'compose') return { ...saved, mode: 'compose' }
  if (q.get('mode') === 'name') {
    const shape = q.get('s') ?? ''
    return { ...saved, mode: 'name', placed: /^(x|\d{1,2})(-(x|\d{1,2}))*$/.test(shape) ? shape : saved.placed }
  }
  if (!q.get('c')) return saved
  const d = DEFAULT_FIT.opts
  const w = q.get('w')?.match(/^(\d{1,2})-(\d{1,2})$/)
  const from = w ? Math.max(1, +w[1]) : saved.win.from
  const to = w ? Math.max(from, Math.min(24, +w[2])) : saved.win.to
  const pick = <T extends string>(v: string | null, ok: string[], def: T) => (v && ok.includes(v) ? (v as T) : def)
  const m = Number(q.get('m'))
  return {
    ...saved,
    mode: 'fit',
    chord: q.get('c')!,
    win: { from, to },
    opts: {
      voicing: pick(q.get('v'), VOICINGS, d.voicing),
      root: pick(q.get('r'), ROOTS, d.root),
      density: pick(q.get('n'), DENSITIES, d.density),
      maxNotes: m >= 2 && m <= 6 ? m : d.maxNotes,
      open: q.has('o') ? q.get('o') === '1' : d.open,
      clarity: q.has('k') ? q.get('k') === '1' : d.clarity,
      off: [...new Set((q.get('x') ?? '').split('').map(Number).filter((n) => n >= 0 && n <= 5))],
    },
  }
}

/** The fitter's state, kept in this browser between visits. An address with a chord in it (a shared link) wins. */
export function useFitState(query?: URLSearchParams) {
  const [st, setSt] = useState<FitState>(() => (query ? fromQuery(query, readFit()) : readFit()))
  const set = useCallback((patch: Partial<FitState> | ((s: FitState) => Partial<FitState>)) => {
    setSt((prev) => {
      const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }
      store(KEYS.fit, next)
      return next
    })
  }, [])
  return [st, set] as const
}
