import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useHandSize, useLefty, useLowTop, useShowFingers } from '../../../state/prefs'
import { KEYS, load, store } from '../../../state/storage'
import { parseChord } from '../../../theory/chordParse'
import { fingeringWords, fingerMoves, reachAt } from '../../../theory/fingering'
import { INST } from '../../../theory/instrument'
import { LET, mod, nm } from '../../../theory/notes'
import { Button, Checkbox, Segmented } from '../../../ui'
import { penOf } from '../../chords/render'
import { useClip, type Bar } from '../../chords/sound'
import { improvOver, relations, romans, localKeys, modes, unsureChords, type Relation } from './harmony'
import { BarCard, ChordCard, HarmonyMenu } from './HarmonyPanel'
import { fitChord, NECK_FRETS } from '../fit'
import { HandNeck, type NeckArrow, type NeckDot } from '../HandNeck'
import { arrange, stepAt, type ArrOpts } from './arrange'
import { ScoreEditor, STEP_HI, STEP_LO, type ChordEdit } from './ScoreEditor'
import { importMusicXml } from './importXml'
import { loadShelf, newId, saveShelf, type Piece } from './library'
import { barTicks, beatTicks, cleanSong, decodeSong, chordSlots, songFromAny, copyBars, extractBars, heldTicks, playOrder, tiedInto, toggleEnding, toggleRepeat, DEFAULT_SONG, DURS, emptyBars, encodeSong, insertBars, removeBars, EXAMPLES, fromText, KEY_NAMES, keyOf, leavesChart, leavesStudy, midiOfS, nextId, noteAtStep, noteName, songTicks, spellMidi, stepOf, transposeSong, type SNote, type Song } from './song'
import s from './Compose.module.css'

const METERS: [number, number][] = [[4, 4], [3, 4], [2, 4], [5, 4], [6, 8], [7, 8], [9, 8], [12, 8]]
/** Lengths that can be written as one note. */
const WRITABLE = [48, 36, 24, 18, 12, 9, 8, 6, 4, 3]

type ArrPrefs = Pick<ArrOpts, 'fill' | 'every' | 'style' | 'maxNotes' | 'open' | 'melodyTop'>
const DEFAULT_PREFS: ArrPrefs = { fill: true, every: false, style: 'full', maxNotes: 4, open: false, melodyTop: true }
type Band = 'none' | 'swing' | 'bossa'
/** Where the band's chord falls in the bar, in beats: the Charleston for swing; the two-bar bossa figure. */
const COMP: Record<Exclude<Band, 'none'>, number[][]> = { swing: [[0, 1.5]], bossa: [[0, 1.5, 3], [1, 2.5]] }

/** A small drawn note, for the length buttons. */
type AnalysisLevel = 'off' | 'numerals' | 'full'
const LEVELS: { value: AnalysisLevel; label: string }[] = [
  { value: 'off', label: 'off' },
  { value: 'numerals', label: 'numerals' },
  { value: 'full', label: 'full' },
]

/** The legend under the score: only the kinds of mark that this piece has, each as its small drawing and two or three words. */
function legendOf(rels: Relation[], unsure: boolean): { id: string; say: string; draw: ReactNode; text: string }[] {
  const has = (...k: Relation['kind'][]) => rels.some((r) => k.includes(r.kind))
  const one = (r: Relation) => r.ids?.length === 1
  const svg = (cls: string, d: string, fill?: string) => (
    <svg className={`${s.legendMark} ${cls}`} viewBox="0 0 30 12" aria-hidden>
      <path d={d} />
      {fill && <path d={fill} className={s.legendFill} />}
    </svg>
  )
  const curve = 'M2 3 Q15 14 27 4'
  const line = 'M3 3 H27 M3 3 v6 M15 3 v6 M27 3 v6'
  const out: { id: string; say: string; draw: ReactNode; text: string }[] = []
  const add = (id: string, say: string, draw: ReactNode, text: string) => out.push({ id, say, draw, text })
  if (has('iiV', 'iiSub')) add('iiV', 'ii – V', svg('', 'M2 2 v6 H28 v-6'), 'ii–V')
  if (has('resolve')) add('res', 'the dominant resolves down a fifth', svg('', curve, 'M27 4 l-6 0.5 l3.5 4 z'), 'V resolves')
  if (has('sub')) add('sub', 'a tritone substitute resolves down a half step', svg(s.legendDash, curve), 'tritone sub')
  if (has('backdoor', 'deceptive', 'dim', 'plagal')) add('soft', 'backdoor, deceptive, passing diminished, minor plagal', svg(s.legendDot, curve), 'soft moves')
  if (has('cycle', 'thirds', 'subchain', 'sideslip', 'turnaround', 'cadence')) add('chain', 'a chain of falling fifths, key centres a third apart, a chain of substitutes, a side-slip, a named turnaround or cadence', svg('', line, 'M23 8 l4 4 l4 -4 z'), 'chains, turnarounds')
  if (has('approach', 'mediant')) add('app', 'an approach chord, a chromatic mediant', svg('', 'M3 3 H27 M3 3 v6 M27 3 v6', 'M23 8 l4 4 l4 -4 z'), 'approach, mediant')
  if (rels.some((r) => (r.kind === 'modal' || r.kind === 'vamp') && !one(r))) add('mode', 'a mode, a vamp (a loop of chords)', svg(s.legendDash, line), 'mode, vamp')
  if (has('pedal', 'cliche', 'bassline', 'planing', 'parallel')) add('lines', 'a pedal point, a line cliché, a walking bass line, constant structure, parallel dominants', svg('', line), 'pedal, line, planing')
  if (rels.some((r) => r.kind === 'hybrid' || (r.kind === 'modal' && one(r)))) add('tag', 'a tag on one chord: what it is read as, or its mode', <span className={s.legendTag}>= C9</span>, 'one-chord tag')
  if (unsure) add('unsure', 'a chord the analysis has no explanation for: check it yourself', <span className={s.legendQ}>?</span>, 'unexplained')
  return out
}

function DurIcon({ base, rest }: { base: number; rest?: boolean }) {
  if (rest)
    return (
      <svg className={s.durIcon} viewBox="0 0 20 26" aria-hidden>
        {base >= 24 && <line x1={2} x2={18} y1={13} y2={13} stroke="currentColor" strokeWidth={1} opacity={0.5} />}
        {base === 48 && <rect x={5} y={13} width={10} height={5} fill="currentColor" />}
        {base === 24 && <rect x={5} y={8} width={10} height={5} fill="currentColor" />}
        {base === 12 && <path d="M7,3 L13,9 L7,14 L13,19 C6,17 5,22 10,24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
        {base <= 6 && (
          <>
            <circle cx={7} cy={8} r={2.4} fill="currentColor" />
            <path d="M7,9 Q11,10 14,6 L9,23" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" />
            {base < 6 && <circle cx={5.6} cy={14} r={2.4} fill="currentColor" />}
          </>
        )}
      </svg>
    )
  return (
    <svg className={s.durIcon} viewBox="0 0 20 26" aria-hidden>
      <ellipse cx={8} cy={20} rx={5.2} ry={3.7} transform="rotate(-22 8 20)" fill={base < 24 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.5} />
      {base < 48 && <line x1={12.6} x2={12.6} y1={19} y2={3} stroke="currentColor" strokeWidth={1.4} />}
      {base < 12 && <path d="M12.6,3 C13,8 19,9 17.5,15" fill="none" stroke="currentColor" strokeWidth={1.5} />}
      {base < 6 && <path d="M12.6,8 C13,13 19,14 17.5,20" fill="none" stroke="currentColor" strokeWidth={1.5} />}
    </svg>
  )
}

interface Hist {
  past: Song[]
  song: Song
  future: Song[]
}

/** The composer: write a bass part and its chords; the arranger shows where it lies on the neck, step by step. */
/** The arrangement settings a link carries in a=fill.every.style.notes.open.top.band. */
function readArrangement(raw: string | null) {
  const a = raw?.split('.')
  if (!a || a.length < 7) return null
  const style = (['full', 'shell', 'rootless'] as const).find((x) => x[0] === a[2])
  const band = (['none', 'swing', 'bossa'] as const).find((x) => x === a[6])
  if (!style) return null
  return { prefs: { fill: a[0] === '1', every: a[1] === '1', style, maxNotes: Math.max(2, Math.min(6, +a[3] || 4)), open: a[4] === '1', melodyTop: a[5] === '1' }, band }
}

export function Composer() {
  const [params, setParams] = useSearchParams()
  const [hand] = useHandSize()
  const [lefty] = useLefty()
  const [lowTop] = useLowTop()
  const [showFingers] = useShowFingers()
  // the shelf: the pieces saved in this browser. It changes only when the composer saves (or deletes).
  // The desk: the piece being written. `deskId` is the shelf piece it belongs to, or null (a new piece, or one from a link,
  // not saved yet). A link opens its piece on the desk; with p=<id> of a piece on this shelf it is that piece, maybe changed.
  const [boot] = useState(() => {
    const sh = loadShelf()
    const shared = params.get('song') ? decodeSong(params.get('song')!) : null
    if (shared) {
      const code = encodeSong(shared)
      const mine = sh.pieces.find((p) => p.id === params.get('p')) ?? sh.pieces.find((p) => encodeSong(p.song) === code)
      return { shelf: sh, deskId: mine?.id ?? null, song: shared }
    }
    const cur = sh.pieces.find((p) => p.id === sh.current) ?? sh.pieces[0]
    if (cur) return { shelf: { ...sh, current: cur.id }, deskId: cur.id as string | null, song: cur.song }
    return { shelf: sh, deskId: null, song: leavesStudy() }
  })
  const [shelf, setShelf] = useState<{ current: string; pieces: Piece[] }>(boot.shelf)
  const [deskId, setDeskId] = useState<string | null>(boot.deskId)
  const [hist, setHist] = useState<Hist>(() => ({ past: [], song: boot.song, future: [] }))
  const song = hist.song
  const [shelfOpen, setShelfOpen] = useState(false)
  const [find, setFind] = useState('')
  const [importMsg, setImportMsg] = useState('')
  const [textOpen, setTextOpen] = useState(false)
  const [loadOpen, setLoadOpen] = useState(false)
  const [loadSrc, setLoadSrc] = useState('')
  const [loadErr, setLoadErr] = useState('')
  const [textSrc, setTextSrc] = useState('[Cm7] Eb3q G3q Bb3h\n[F7] A3q. G3e F3h')
  const [textErr, setTextErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const [perLine, setPerLine] = useState<number>(() => load<number>(KEYS.composeOpts + '.perLine', 0))
  const [dockOpen, setDockOpen] = useState<boolean>(() => load<boolean>(KEYS.composeOpts + '.dock', true))
  const [click, setClick] = useState(false)
  // the link carries the settings of the arrangement too (a=fill.every.style.notes.open.top.band): they win over what this browser remembers
  const linked = readArrangement(params.get('a'))
  const [band, setBand] = useState<Band>(() => (linked?.band as Band | undefined) ?? load<Band>(KEYS.composeOpts + '.band', 'none'))
  const [ideasOpen, setIdeasOpen] = useState(false)
  // the pencil: with it a click on the staff writes; without it a click only moves the cursor
  const [writing, setWriting] = useState(false)
  // the rest tool: with the pencil, a click writes a silence instead of a note
  const [restMode, setRestMode] = useState(false)
  // how much of the analysis the page shows: nothing, the numerals only, or numerals with the marks. Older versions stored a boolean.
  const [level, setLevel] = useState<AnalysisLevel>(() => {
    const v = load<boolean | string>(KEYS.composeOpts + '.analysis', 'full')
    return v === true || v === 'full' ? 'full' : v === 'numerals' ? 'numerals' : 'off'
  })
  const analysis = level !== 'off'
  const [setupOpen, setSetupOpen] = useState(false)
  const [keysOpen, setKeysOpen] = useState(false)
  const dockRef = useRef<HTMLElement>(null)
  const toolsRef = useRef<HTMLDivElement>(null)
  const [insets, setInsets] = useState({ top: 180, bottom: 380 })
  const [prefs, setPrefs] = useState<ArrPrefs>(() => ({ ...DEFAULT_PREFS, ...load<Partial<ArrPrefs>>(KEYS.composeOpts, {}), ...(linked?.prefs as Partial<ArrPrefs> | undefined) }))
  const [cursor, setCursor] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [base, setBase] = useState(12)
  const [dot, setDot] = useState(false)
  const [trip, setTrip] = useState(false)
  const [chordEdit, setChordEdit] = useState<ChordEdit | null>(null)
  const [chordSel, setChordSelRaw] = useState<number[]>([])
  // bars chosen on the page (first and last, from 0): their card opens in the neck panel
  const [barSel, setBarSelRaw] = useState<{ a: number; b: number } | null>(null)
  const setChordSel = (ids: number[]) => {
    setChordSelRaw(ids)
    if (ids.length) setBarSelRaw(null)
  }
  const setBarSel = (v: { a: number; b: number } | null) => {
    setBarSelRaw(v)
    if (v) setChordSelRaw([])
  }
  // a suggestion pointed at on the chord card: its chords are drawn on the neck, one after the other
  const [preview, setPreview] = useState<string[] | null>(null)
  const [previewAt, setPreviewAt] = useState(0)
  useEffect(() => {
    setPreviewAt(0)
    if (!preview || preview.length < 2) return
    const t = window.setInterval(() => setPreviewAt((i) => (i + 1) % preview.length), 1100)
    return () => window.clearInterval(t)
  }, [preview])
  const [loop, setLoop] = useState(false)
  const [playChords, setPlayChords] = useState(true)
  const [tones, setTones] = useState<'tones' | 'scale' | 'off'>(() => load<'tones' | 'scale' | 'off'>(KEYS.composeOpts + '.neck', 'tones'))
  const root = useRef<HTMLDivElement>(null)
  const clip = useClip<number>()
  const K = keyOf(song.key)
  const BT = barTicks(song)
  const END = songTicks(song)
  const dur = trip ? (base * 2) / 3 : dot ? base * 1.5 : base
  const grid = trip ? dur : Math.min(base, 12)

  // saved or not: the desk against its piece on the shelf
  const savedPiece = deskId ? shelf.pieces.find((p) => p.id === deskId) : undefined
  const songCode = useMemo(() => encodeSong(song), [song])
  const savedCode = useMemo(() => (savedPiece ? encodeSong(savedPiece.song) : null), [savedPiece])
  const dirty = savedCode !== songCode
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const saveRef = useRef<() => void>(() => {})
  const keyRef = useRef<(e: globalThis.KeyboardEvent) => void>(() => {})
  useEffect(() => saveShelf(shelf), [shelf])
  // closing the tab with changes not saved: the browser asks first. Ctrl+S saves, wherever the focus is.
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault()
    }
    const keys = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        return saveRef.current()
      }
      // nothing has the focus (a button that was clicked is gone, a card closed): the keys still belong to the composer
      if (e.target === document.body) keyRef.current(e)
    }
    window.addEventListener('beforeunload', leave)
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('beforeunload', leave)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  useEffect(() => store(KEYS.composeOpts, prefs), [prefs])
  useEffect(() => store(KEYS.composeOpts + '.perLine', perLine), [perLine])
  useEffect(() => store(KEYS.composeOpts + '.dock', dockOpen), [dockOpen])
  useEffect(() => store(KEYS.composeOpts + '.band', band), [band])
  useEffect(() => store(KEYS.composeOpts + '.analysis', level), [level])
  useEffect(() => store(KEYS.composeOpts + '.neck', tones), [tones])
  // how much of the window the tools (top) and the neck (bottom) cover: the page leaves that room, the cursor's line stays between
  useEffect(() => {
    const measure = () => {
      const d = dockRef.current?.getBoundingClientRect().height ?? 0
      const t = toolsRef.current?.getBoundingClientRect()
      setInsets((p) => {
        const n = { top: Math.round(t ? t.bottom : 0), bottom: Math.round(d + 10) }
        return Math.abs(n.top - p.top) < 2 && n.bottom === p.bottom ? p : n
      })
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (dockRef.current) ro.observe(dockRef.current)
    if (toolsRef.current) ro.observe(toolsRef.current)
    window.addEventListener('scroll', measure, { passive: true })
    return () => {
      ro.disconnect()
      window.removeEventListener('scroll', measure)
    }
  }, [])
  // the address holds the piece, so the page can be shared as it is
  useEffect(() => {
    const t = window.setTimeout(() => {
      const a = [prefs.fill ? 1 : 0, prefs.every ? 1 : 0, prefs.style[0], prefs.maxNotes, prefs.open ? 1 : 0, prefs.melodyTop ? 1 : 0, band].join('.')
      const q = new URLSearchParams({ mode: 'compose', song: songCode, a })
      if (deskId) q.set('p', deskId)
      if (q.toString() !== params.toString()) setParams(q, { replace: true })
    }, 500)
    return () => window.clearTimeout(t)
  }, [songCode, prefs, band, deskId]) // eslint-disable-line react-hooks/exhaustive-deps

  /** A change that can be undone. */
  const commit = useCallback((next: Song | ((s: Song) => Song)) => {
    setHist((h) => {
      const n = typeof next === 'function' ? next(h.song) : next
      return n === h.song ? h : { past: [...h.past.slice(-99), h.song], song: n, future: [] }
    })
  }, [])
  /** A change that goes with the last one (dragging a note). */
  const amend = useCallback((next: (s: Song) => Song) => setHist((h) => ({ ...h, song: next(h.song) })), [])
  const undo = () => setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), song: h.past[h.past.length - 1], future: [h.song, ...h.future] } : h))
  const redo = () => setHist((h) => (h.future.length ? { past: [...h.past, h.song], song: h.future[0], future: h.future.slice(1) } : h))

  // ── the shelf ──
  /** Changes not saved go only when the composer says so. */
  const letGo = (what: string) => !dirty || window.confirm(`“${song.title || 'Untitled'}” has changes that are not saved. ${what} anyway, without saving them?`)
  const toDesk = (sg: Song, id: string | null) => {
    clip.stop()
    setDeskId(id)
    if (id) setShelf((sh) => ({ ...sh, current: id }))
    setHist({ past: [], song: sg, future: [] })
    setCursor(0)
    setSel(null)
    setShelfOpen(false)
  }
  const openPiece = (id: string) => {
    const p = shelf.pieces.find((x) => x.id === id)
    if (!p || (id === deskId && !dirty)) return setShelfOpen(false)
    if (letGo('Open another piece')) toDesk(p.song, id)
  }
  /** A new piece on the desk: it is on the shelf only once it is saved. */
  const addPiece = (sg: Song) => {
    if (!letGo('Start another piece')) return false
    toDesk(sg, null)
    return true
  }
  const save = () => {
    if (!dirty && deskId) return
    const now = Date.now()
    if (deskId && savedPiece) setShelf((sh) => ({ current: deskId, pieces: sh.pieces.map((p) => (p.id === deskId ? { ...p, song, updated: now } : p)) }))
    else {
      const p = { id: newId(), song, updated: now }
      setShelf((sh) => ({ current: p.id, pieces: [p, ...sh.pieces] }))
      setDeskId(p.id)
    }
  }
  saveRef.current = save
  const [saveSlot, setSaveSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSaveSlot(document.getElementById('compose-save-slot')), [])
  /** A piece pasted as a link, its code, the text in the code or JSON. What is not saved on the desk goes only when the composer says so. */
  const loadPasted = () => {
    const r = songFromAny(loadSrc)
    if ('error' in r) return setLoadErr(r.error)
    if (!letGo('Load the pasted piece')) return
    const code = encodeSong(r.song)
    const mine = shelf.pieces.find((p) => encodeSong(p.song) === code)
    toDesk(r.song, mine?.id ?? null)
    const A = readArrangement(r.a)
    if (A) {
      setPrefs((p) => ({ ...p, ...A.prefs }))
      if (A.band) setBand(A.band)
    }
    setLoadErr('')
    setLoadSrc('')
    setLoadOpen(false)
  }
  /**
   * Throw the changes away: a saved piece goes back to how it was saved (Ctrl+Z brings the changes back);
   * a piece that was never saved leaves the desk, and the last saved piece comes back.
   */
  const discard = () => {
    if (!dirty) return
    if (savedPiece) return setHist((h) => ({ past: [...h.past, h.song], song: savedPiece.song, future: [] }))
    if (!window.confirm(`Throw “${song.title || 'Untitled'}” away? It was never saved.`)) return
    const back = shelf.pieces.find((p) => p.id === shelf.current) ?? shelf.pieces[0]
    if (back) toDesk(back.song, back.id)
    else toDesk({ ...DEFAULT_SONG }, null)
  }
  const removePiece = (id: string) => {
    const rest = shelf.pieces.filter((p) => p.id !== id)
    setShelf((sh) => ({ current: sh.current === id ? (rest[0]?.id ?? '') : sh.current, pieces: rest }))
    if (id !== deskId) return
    // the piece on the desk is gone from the shelf: the next one comes to the desk, or an empty page
    if (rest.length) toDesk(rest[0].song, rest[0].id)
    else toDesk({ ...DEFAULT_SONG }, null)
  }
  /** The piece on the desk when it is not saved yet: it just goes. */
  const dropDesk = () => (shelf.pieces.length ? toDesk(shelf.pieces[0].song, shelf.pieces[0].id) : toDesk({ ...DEFAULT_SONG }, null))

  // A chord written or changed while "complete the chord" is off would get no notes: it is switched on then (where the
  // chord starts), and said. Voicings written by hand (3 notes or more together) stay as they are either way.
  const [notice, setNotice] = useState('')
  const chordsKey = song.chords.map((c) => `${c.t}.${c.sym}`).join('_')
  const lastChords = useRef({ key: chordsKey, desk: deskId, fresh: hist.past.length === 0 })
  useEffect(() => {
    const was = lastChords.current
    const fresh = hist.past.length === 0 && hist.future.length === 0
    lastChords.current = { key: chordsKey, desk: deskId, fresh }
    // another piece came to the desk: not a change of the composer
    if (fresh || was.key === chordsKey) return
    if (!prefs.fill && song.chords.length) {
      setPrefs((p) => ({ ...p, fill: true, every: false }))
      setNotice('“Complete the chord” was off: it is on now, so the chords you add get their notes under the line. Voicings written by hand stay as written. (⚙ Settings to change it.)')
    }
  }, [chordsKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(''), 12000)
    return () => window.clearTimeout(t)
  }, [notice])

  // ── the arranger ──
  const opts: ArrOpts = { ...prefs, maxNotes: Math.min(prefs.maxNotes, INST.open.length), hand, topFret: NECK_FRETS }
  const arr = useMemo(() => arrange(song, opts), [song, hand, prefs.fill, prefs.every, prefs.style, prefs.maxNotes, prefs.open, prefs.melodyTop]) // eslint-disable-line react-hooks/exhaustive-deps
  const k = stepAt(arr, cursor)
  const step = k >= 0 ? arr.steps[k] : null
  // the step before that had notes: a silence between does not hide where the hand was
  const prev = k > 0 ? (arr.steps.slice(0, k).reverse().find((x) => x.notes.length) ?? null) : null
  const selNote = song.notes.find((n) => n.id === sel) ?? null

  // ── sound ──
  const audition = (ms: number[]) => {
    if (clip.playing) return
    clip.once([{ notes: ms.map((m) => ({ t: 0, midi: m, dur: 0.9, vel: 0.8 })), cues: [], beats: 1 }], 100)
  }
  const clickRef = useRef(click)
  clickRef.current = click
  const bandRef = useRef(band)
  bandRef.current = band
  const tempoRef = useRef(song.tempo)
  tempoRef.current = song.tempo
  const songRef = useRef({ song, arr, loop, playChords })
  songRef.current = { song, arr, loop, playChords }
  const barOf = (b: number): Bar<number> => {
    const { song: S, arr: A, playChords: withChords } = songRef.current
    const bt = barTicks(S)
    const from = b * bt
    // with a band, in 4/4: swing pushes the off-beat eighths late; the chords are comped in the band's rhythm
    const feel = bandRef.current !== 'none' && S.ts[0] === 4 && S.ts[1] === 4 ? bandRef.current : null
    const sw = (q: number) => (feel === 'swing' && Math.abs((q % 1) - 0.5) < 0.01 ? q + 1 / 6 : q)
    const notes = S.notes.filter((n) => n.t >= from && n.t < from + bt && !tiedInto(S, n)).map((n) => ({ t: sw((n.t - from) / 12), midi: midiOfS(n), dur: Math.max(0.2, (heldTicks(S, n) / 12) * 0.96), vel: 0.85 }))
    if (withChords && feel) {
      const hits = COMP[feel][b % COMP[feel].length]
      for (const h of hits) {
        // the voicing in force at this hit: the last one the arranger made
        const st = [...A.steps].reverse().find((x) => x.chord && x.t <= from + h * 12 && x.notes.some((n) => n.noteId == null))
        if (!st) continue
        st.notes.filter((n) => n.noteId == null).forEach((n) => notes.push({ t: sw(h), midi: n.midi, dur: feel === 'bossa' ? 0.9 : 0.55, vel: 0.42 }))
      }
    } else if (withChords)
      for (const st of A.steps) {
        if (st.t < from || st.t >= from + bt || !st.chord) continue
        // the added notes ring until the chord is struck again
        const next = A.steps.find((x) => x.t > st.t && x.chord)
        const len = Math.min((next ? next.t : songTicks(S)) - st.t, bt * 2)
        st.notes.filter((n) => n.noteId == null).forEach((n, i) => notes.push({ t: (st.t - from) / 12 + i * 0.02, midi: n.midi, dur: Math.max(0.3, (len / 12) * 0.95), vel: 0.5 }))
      }
    if (clickRef.current) {
      const bq = beatTicks(S) / 12
      for (let k = 0; k * bq < bt / 12; k++) notes.push({ t: k * bq, midi: k === 0 ? 100 : 93, dur: 0.06, vel: k === 0 ? 0.5 : 0.3 })
    }
    const cues = A.steps.filter((st) => st.t >= from && st.t < from + bt).map((st) => ({ t: (st.t - from) / 12, v: st.t }))
    if (!cues.some((c) => c.t === 0)) cues.unshift({ t: 0, v: from })
    return { notes, cues: cues.map((c) => ({ ...c, t: sw(c.t) })), beats: bt / 12, drums: feel }
  }
  const play = () => {
    if (clip.playing) return clip.stop()
    const start = cursor >= END - 1 ? 0 : Math.floor(cursor / BT)
    clip.live(
      (i) => {
        const { song: S, loop: again } = songRef.current
        // the bars in the order the repeat signs give
        const order = playOrder(S)
        const k = Math.max(0, order.indexOf(start)) + i
        if (k < order.length) return barOf(order[k])
        return again ? barOf(order[(k - order.length) % order.length]) : null
      },
      () => tempoRef.current,
    )
  }
  useEffect(() => {
    if (clip.cue != null) {
      setCursor(clip.cue)
      setSel(null)
    }
  }, [clip.cue])

  // ── writing ──
  const fitLen = (t: number, want: number) => {
    const room = (Math.floor(t / BT) + 1) * BT - t
    return want <= room ? want : (WRITABLE.find((x) => x <= room) ?? room)
  }
  /** Write a note. On a beat that has notes already it joins them (harmony); `replace` puts it in their place. */
  /** Write a silence of the chosen length at t: what sounded there goes, a note running into it is cut short. */
  const dropRest = (t: number) => {
    if (t < 0 || t >= END) return
    const d0 = fitLen(t, dur)
    const id = nextId(song)
    commit((S) => ({
      ...S,
      notes: S.notes.filter((x) => !(x.t >= t && x.t < t + d0)).map((x) => (x.t < t && x.t + x.d > t ? { ...x, d: WRITABLE.find((w) => w <= t - x.t) ?? t - x.t } : x)),
      rests: [...(S.rests ?? []).filter((x) => !(x.t < t + d0 && x.t + x.d > t)), { id, t, d: d0 }].sort((a, b) => a.t - b.t),
    }))
    setSel(id)
    setCursor(t)
  }
  /** The curved line from a note to the next one. With nothing after it, the note is carried on: a tied copy is written (over the barline too). */
  const tie = (id: number) => {
    const n = song.notes.find((x) => x.id === id)
    if (!n) return
    const at = n.t + n.d
    const hasNext = song.notes.some((x) => x.t === at)
    if (n.tie || hasNext || at >= END) return commit((S) => ({ ...S, notes: S.notes.map((x) => (x.id === id ? { ...x, tie: !x.tie && hasNext } : x)) }))
    const d2 = fitLen(at, n.d)
    const nid = nextId(song)
    commit((S) => ({
      ...S,
      notes: [...S.notes.filter((x) => !(x.t > at && x.t < at + d2)).map((x) => (x.id === id ? { ...x, tie: true } : x)), { id: nid, t: at, d: d2, n: n.n, o: n.o }].sort((a, b) => a.t - b.t || midiOfS(a) - midiOfS(b)),
      rests: (S.rests ?? []).filter((x) => !(x.t < at + d2 && x.t + x.d > at)),
    }))
    setSel(nid)
    setCursor(at)
  }
  const place = (t: number, st: number, replace: boolean) => {
    if (t < 0 || t >= END) return
    if (restMode) {
      // a silence: whatever sounds in that stretch goes, and a note running into it is cut short
      return dropRest(t)
    }
    const same = song.notes.find((n) => n.t === t && stepOf(n) === st)
    if (same) {
      setSel(same.id)
      setCursor(t)
      return
    }
    const { n, o } = noteAtStep(st, K)
    const d = fitLen(t, dur)
    const id = nextId(song)
    commit((S) => {
      let notes = S.notes
      const here = notes.filter((x) => x.t === t)
      if (here.length && !replace && here.length < INST.open.length) {
        // harmony: the notes already on this beat keep sounding, the new one takes their length
        return { ...S, notes: [...notes, { id, t, d: here[0].d, n, o }].sort((a, b) => a.t - b.t || midiOfS(a) - midiOfS(b)) }
      }
      notes = notes.filter((x) => !(x.t >= t && x.t < t + d)).map((x) => (x.t < t && x.t + x.d > t ? { ...x, d: WRITABLE.find((w) => w <= t - x.t) ?? t - x.t } : x))
      return { ...S, notes: [...notes, { id, t, d, n, o }].sort((a, b) => a.t - b.t || midiOfS(a) - midiOfS(b)), rests: (S.rests ?? []).filter((x) => !(x.t < t + d && x.t + x.d > t)) }
    })
    setSel(id)
    setCursor(t)
    audition([...song.notes.filter((x) => x.t === t && !replace).map(midiOfS), midiOfS({ n, o })])
  }
  const setPitch = (id: number, to: { n: SNote['n']; o: number }, record: boolean) => {
    const st = stepOf(to)
    if (st < STEP_LO - 2 || st > STEP_HI + 2) return
    const f = (S: Song) => ({ ...S, notes: S.notes.map((x) => (x.id === id ? { ...x, ...to } : x)) })
    if (record) commit(f)
    else amend(f)
    audition([midiOfS(to)])
  }
  const setLen = (id: number, want: number) =>
    commit((S) => {
      const n = S.notes.find((x) => x.id === id)
      if (!n) return S
      const d = fitLen(n.t, want)
      return { ...S, notes: S.notes.filter((x) => x.id === id || x.t === n.t || !(x.t > n.t && x.t < n.t + d)).map((x) => (x.t === n.t ? { ...x, d } : x)) }
    })
  const remove = (id: number) => commit((S) => ({ ...S, notes: S.notes.filter((x) => x.id !== id), rests: (S.rests ?? []).filter((x) => x.id !== id) }))
  const setChord = (t: number, sym: string) =>
    commit((S) => {
      const rest = S.chords.filter((c) => c.t !== t)
      if (!sym) return rest.length === S.chords.length ? S : { ...S, chords: rest }
      // a chord written over another keeps its place in the selection: the card stays on it
      return { ...S, chords: [...rest, { id: S.chords.find((c) => c.t === t)?.id ?? nextId(S), t, sym }].sort((a, b) => a.t - b.t) }
    })
  /** Where a chord written at the cursor goes: on the note there, else the last free place of the bar at or before the cursor. */
  const chordSlot = (t: number) => {
    const slots = chordSlots(song, Math.min(song.bars - 1, Math.floor(t / BT)))
    return [...slots].reverse().find((x) => x <= t) ?? slots[0] ?? t
  }
  /** The one chosen chord a place to the left or right: the next note (or clear half beat) that has no chord yet. */
  const nudgeChord = (dir: 1 | -1) => {
    const c = song.chords.find((x) => x.id === chordSel[0])
    if (!c) return
    const slots = Array.from({ length: song.bars }, (_, b) => chordSlots(song, b)).flat().filter((t) => !song.chords.some((x) => x.t === t && x.id !== c.id))
    const to = dir > 0 ? slots.find((t) => t > c.t) : [...slots].reverse().find((t) => t < c.t)
    if (to == null) return
    commit((S) => ({ ...S, chords: S.chords.map((x) => (x.id === c.id ? { ...x, t: to } : x)).sort((a, b) => a.t - b.t) }))
    setCursor(to)
  }
  /** The chosen chords go (one undo step). */
  const deleteChords = () => {
    if (!chordSel.length) return
    commit((S) => ({ ...S, chords: S.chords.filter((c) => !chordSel.includes(c.id)) }))
    setChordSel([])
  }
  const pickLen = (b: number, d = dot, tr = trip) => {
    setBase(b)
    setDot(d)
    setTrip(tr)
    if (sel != null) setLen(sel, tr ? (b * 2) / 3 : d ? b * 1.5 : b)
  }
  const patchSong = (patch: Partial<Song>) => commit((S) => cleanSong({ ...S, ...patch }))

  // ── whole bars: the one the cursor is in ──
  const curBar = Math.min(song.bars - 1, Math.floor(cursor / BT))
  const barOp = (op: 'clear' | 'delete' | 'insert' | 'copy') => {
    const from = curBar * BT
    const to = from + BT
    setSel(null)
    commit((S) => (op === 'clear' ? emptyBars(S, curBar, curBar, true) : op === 'delete' ? removeBars(S, curBar, curBar) : op === 'insert' ? insertBars(S, curBar) : copyBars(S, curBar, curBar)))
    if (op === 'delete') setCursor(Math.max(0, Math.min(curBar, song.bars - 2)) * BT)
    else if (op === 'copy') setCursor(to)
    else setCursor(from)
  }
  const hearChord = (sym: string) => {
    const r = parseChord(sym)
    if (!r.ok || clip.playing) return
    const c = r.chord
    const low = 36 + mod((c.bass?.pc ?? c.rootPc) - 0, 12)
    const up = c.tones.filter((t) => t.role !== 'root' && !(t.role === 'fifth' && t.alt === 0 && c.tones.length > 4)).map((t) => 50 + mod(t.pc - 2, 12))
    clip.once([{ notes: [low, ...up.sort((a, b) => a - b)].map((m, i) => ({ t: i * 0.05, midi: m, dur: 1.8, vel: 0.7 })), cues: [], beats: 2 }], 100)
  }
  /** What the little toolbar over the chosen bars does. */
  const rangeOp = (op: 'before' | 'after' | 'copy' | 'empty' | 'delete') => {
    if (!barSel) return
    const a0 = barSel.a
    const b0 = Math.min(barSel.b, song.bars - 1)
    const f0 = a0 * BT
    const t0 = (b0 + 1) * BT
    const n0 = b0 - a0 + 1
    setSel(null)
    if (op === 'empty') return commit((S) => emptyBars(S, a0, b0, true))
    if (op === 'delete') {
      commit((S) => removeBars(S, a0, b0))
      setBarSel(null)
      return setCursor(Math.max(0, Math.min(a0, song.bars - n0 - 1)) * BT)
    }
    if (op === 'copy') {
      if (song.bars + n0 > 64) return
      commit((S) => copyBars(S, a0, b0))
      return setBarSel({ a: a0 + n0, b: b0 + n0 })
    }
    if (song.bars >= 64) return
    const at = op === 'before' ? f0 : t0
    commit((S) => insertBars(S, at / BT))
    // the new, empty bar is the one chosen now: ready to be written in
    const nb = op === 'before' ? a0 : b0 + 1
    setBarSel({ a: nb, b: nb })
    setCursor(nb * BT)
  }

  const wipe = (what: 'notes' | 'chords' | 'all') => {
    setSel(null)
    commit((S) => ({ ...S, notes: what === 'chords' ? S.notes : [], rests: what === 'chords' ? S.rests : [], chords: what === 'notes' ? S.chords : [] }))
  }

  // ── moving ──
  const times = arr.steps.map((x) => x.t)
  const go = (t: number) => {
    const tt = Math.max(0, Math.min(END - 1, t))
    setCursor(tt)
    const here = song.notes.filter((n) => n.t === tt)
    setSel(here.length ? here[here.length - 1].id : null)
  }
  const stepBy = (dir: 1 | -1) => {
    const next = dir > 0 ? times.find((t) => t > cursor) : [...times].reverse().find((t) => t < cursor)
    if (next != null) go(next)
    else if (dir < 0) go(0)
  }

  const onKey = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
    const mod2 = e.ctrlKey || e.metaKey
    const key = e.key
    const done = () => e.preventDefault()
    if (mod2 && key.toLowerCase() === 'z') return done(), e.shiftKey ? redo() : undo()
    if (mod2 && key.toLowerCase() === 'y') return done(), redo()
    if (key === ' ') return done(), play()
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      done()
      // a chord in hand moves with the arrows: onto the next note or half beat
      if (chordSel.length === 1 && !mod2) return nudgeChord(key === 'ArrowRight' ? 1 : -1)
      if (mod2) go((Math.floor(cursor / BT) + (key === 'ArrowRight' ? 1 : cursor % BT ? 0 : -1)) * BT)
      else stepBy(key === 'ArrowRight' ? 1 : -1)
      return
    }
    if (key === 'Home') return done(), go(0)
    if (key === 'End') return done(), go(times.length ? times[times.length - 1] : 0)
    if ((key === 'ArrowUp' || key === 'ArrowDown') && selNote) {
      done()
      const up = key === 'ArrowUp' ? 1 : -1
      if (mod2) return setPitch(selNote.id, { n: selNote.n, o: selNote.o + up }, true)
      if (e.shiftKey) return setPitch(selNote.id, noteAtStep(stepOf(selNote) + up, K), true)
      return setPitch(selNote.id, spellMidi(midiOfS(selNote) + up, K, up > 0 ? 'up' : 'down'), true)
    }
    // chords chosen on the page: Delete takes them out
    if (chordSel.length && (key === 'Delete' || key === 'Backspace')) return done(), deleteChords()
    // bars chosen on the page: Delete empties them, Ctrl+Delete takes them out of the piece
    if (barSel && sel == null && (key === 'Delete' || key === 'Backspace')) {
      done()
      const a0 = barSel.a
      const b0 = Math.min(barSel.b, song.bars - 1)
      const n0 = b0 - a0 + 1
      if (mod2 || e.shiftKey) {
        commit((S) => removeBars(S, a0, b0))
        setBarSel(null)
        setCursor(Math.max(0, Math.min(a0, song.bars - n0 - 1)) * BT)
      } else commit((S) => emptyBars(S, a0, b0, false))
      return
    }
    if (mod2 && key === 'Backspace') return done(), barOp('clear')
    if (mod2 && key === 'Delete') return done(), barOp('delete')
    if ((key === 'Delete' || key === 'Backspace') && sel != null) return done(), remove(sel), setSel(null)
    if (key.toLowerCase() === 'n' && !mod2) return done(), setWriting((v) => !v)
    if (key === '-' && sel != null && !mod2) return done(), tie(sel)
    // Esc lets go of the chosen note first; the pencil stays in hand
    if (key === 'Escape' && sel != null) return setSel(null)
    if (key === 'Escape') return setRestMode(false), setLoadOpen(false), setWriting(false), setBarSel(null), setChordSel([]), setSel(null), setIdeasOpen(false), setShelfOpen(false)
    if (mod2 || e.altKey) return
    const d = DURS.find((x) => x.key === key)
    if (d) return done(), pickLen(d.d, false, false)
    if (key === '.') return done(), pickLen(base, !dot, false)
    if (key.toLowerCase() === 't') return done(), pickLen(base === 6 || base === 12 ? base : 6, false, !trip)
    if (key.toLowerCase() === 'i') return done(), setIdeasOpen((v) => !v)
    if (key.toLowerCase() === 'k') return done(), setChordEdit({ t: chordSlot(cursor) })
    // where the next typed note goes: after the selected note, or at the cursor
    const ip = selNote ? Math.min(END, selNote.t + selNote.d) : cursor
    if (key === '0' || key.toLowerCase() === 'r') {
      done()
      if (ip >= END) return
      const d2 = fitLen(ip, dur)
      dropRest(ip)
      setSel(null)
      setCursor(Math.min(END - 1, ip + d2))
      return
    }
    const l = LET.indexOf(key.toUpperCase())
    if (l >= 0 && key.length === 1) {
      done()
      if (ip >= END && !(e.shiftKey && selNote)) return
      // the octave nearest to the note before
      const ref = selNote ?? [...song.notes].reverse().find((n) => n.t < ip) ?? null
      const refStep = ref ? stepOf(ref) : 16
      const o = Math.floor(refStep / 7)
      const cand = [o - 1, o, o + 1].map((oo) => l + 7 * oo).filter((x) => x >= STEP_LO && x <= STEP_HI)
      const st = cand.sort((a, b) => Math.abs(a - refStep) - Math.abs(b - refStep))[0]
      // Shift: on the selected note's beat (harmony); else the next place in the line
      if (st != null) place(e.shiftKey && selNote ? selNote.t : ip, st, false)
    }
  }

  keyRef.current = onKey

  // ── the neck ──
  const under = step?.under ? parseChord(step.under) : null
  const underChord = under?.ok ? under.chord : null
  /** What a pitch is to the root of the chord sounding now: the chord's own name for it (3, ♭7, ♯11…), else the plain interval. */
  const degreeOf = (midi: number): string | undefined => {
    if (!underChord) return undefined
    const pc = mod(midi, 12)
    const tone = underChord.tones.find((x) => x.pc === pc)
    if (tone) return tone.label
    return ['R', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'][mod(pc - underChord.rootPc, 12)]
  }
  const dotOf = (n: NonNullable<typeof step>['notes'][number], i: number, st: NonNullable<typeof step>): NeckDot => {
    const written = n.noteId != null
    const w = written ? song.notes.find((x) => x.id === n.noteId) : null
    return {
      str: n.str,
      fret: n.fret,
      label: w ? nm(w.n) : n.tone.label,
      degree: w ? degreeOf(INST.open[n.str] + n.fret) : undefined,
      pen: written ? undefined : penOf(n.tone.label),
      root: written,
      finger: showFingers && st.fingering ? st.fingering.fingers[i] || undefined : undefined,
      title: `${INST.names[n.str]} string, ${n.fret ? `fret ${n.fret}` : 'open'}${w ? `: ${noteName(w)} (written)${degreeOf(INST.open[n.str] + n.fret) ? `, the ${degreeOf(INST.open[n.str] + n.fret)} of ${step?.under}` : ''}` : `: ${n.tone.label} of ${st.chord?.symbol ?? ''}`}`,
    }
  }
  const dots: NeckDot[] = step ? step.notes.map((n, i) => dotOf(n, i, step)) : []
  const trail: NeckDot[] = prev && step ? prev.notes.filter((n) => !step.notes.some((x) => x.str === n.str && x.fret === n.fret)).map((n) => ({ str: n.str, fret: n.fret, label: '' })) : []
  // what to improvise over the chord sounding here: its scale in context, its guide tones, its pentatonics
  const nextSym = useMemo(() => {
    const cur = [...song.chords].reverse().find((c) => c.t <= cursor)
    return cur ? (song.chords.find((c) => c.t > cur.t)?.sym ?? null) : null
  }, [song.chords, cursor])
  // the scale to play is the one of the key the chord is heard in there, not always the key of the signature
  const areas = useMemo(() => localKeys(song), [song.chords, song.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const chordNow = useMemo(() => [...song.chords].reverse().find((c) => c.t <= cursor) ?? null, [song.chords, cursor])
  const areaNow = chordNow ? (areas.get(chordNow.id) ?? null) : null
  const improv = useMemo(() => (step?.under ? improvOver(song, step.under, nextSym, areaNow, chordNow?.id) : null), [song.key, song.chords, step?.under, nextSym, areaNow?.tonic, areaNow?.minor, chordNow?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const ghosts: NeckDot[] = useMemo(() => {
    if (tones === 'off' || !underChord) return []
    const out: NeckDot[] = []
    const scale = tones === 'scale' ? improv?.scale : null
    INST.open.forEach((o, str) => {
      for (let f = 1; f <= NECK_FRETS; f++) {
        if (dots.some((d) => d.str === str && d.fret === f)) continue
        if (scale) {
          const n = scale.at[mod(o + f, 12)]
          if (n) out.push({ str, fret: f, label: n.deg, pen: n.role === 'guide' ? 'pen-green' : n.role === 'colour' ? 'pen-blue' : n.role === 'pass' ? 'pen-pencil' : undefined, root: n.role === 'root' })
          continue
        }
        const t = underChord.tones.find((x) => x.pc === mod(o + f, 12))
        if (t) out.push({ str, fret: f, label: t.label, pen: penOf(t.label), root: t.role === 'root' })
      }
    })
    return out
  }, [tones, underChord?.symbol, k, arr, improv]) // eslint-disable-line react-hooks/exhaustive-deps
  const rom = useMemo(() => (analysis ? romans(song) : null), [analysis, song.chords, song.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const rels = useMemo(() => (level === 'full' ? relations(song) : []), [level, song.chords]) // eslint-disable-line react-hooks/exhaustive-deps
  const modeOf = useMemo(() => (analysis ? modes(song) : undefined), [analysis, song.chords]) // eslint-disable-line react-hooks/exhaustive-deps
  const unsure = useMemo(() => (analysis ? unsureChords(song) : undefined), [analysis, song.chords, song.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const legend = useMemo(() => legendOf(rels, !!unsure?.size), [rels, unsure])
  // the hand: the last place it was, so it does not jump on an open string or a rest
  let pos: number | null = null
  for (let i = k; i >= 0 && pos == null; i--) pos = arr.steps[i].pos
  // one finger per fret from the index finger, opened further when the notes of the step need it
  const fretsNow = step ? step.notes.map((n) => n.fret).filter((f) => f > 0) : []
  const from = Math.max(1, Math.min(pos ?? 1, ...(fretsNow.length ? fretsNow : [pos ?? 1])))
  const win = { from, to: Math.min(NECK_FRETS, Math.max(from + Math.min(3, reachAt(from, hand).max), ...fretsNow)) }
  // what each finger does to get here from the step before: stays, slides along its string, goes to another, lifts
  const fm = useMemo(() => {
    if (!step?.fingering || !prev?.fingering || !step.notes.length || !prev.notes.length) return { text: '', arrows: [] as NeckArrow[], held: new Set<string>() }
    const A = prev.notes.map((n) => ({ str: n.str, fret: n.fret }))
    const B = step.notes.map((n) => ({ str: n.str, fret: n.fret }))
    const parts: string[] = []
    const arrows: NeckArrow[] = []
    const held = new Set<string>()
    const N = INST.names
    for (const m of fingerMoves({ notes: A, f: prev.fingering }, { notes: B, f: step.fingering })) {
      const was = A.filter((_, i) => prev.fingering!.fingers[i] === m.finger)
      const now = B.filter((_, i) => step.fingering!.fingers[i] === m.finger)
      if (m.kind === 'stays') {
        parts.push(`${m.finger} stays on ${N[m.str!]}‑${m.to}`)
        held.add(`${m.str}:${m.to}`)
      } else if (m.kind === 'slides') {
        parts.push(`${m.finger} slides ${N[m.str!]}‑${m.from} → ${m.to}`)
        arrows.push({ from: { str: m.str!, fret: m.from! }, to: { str: m.str!, fret: m.to! }, finger: m.finger, slide: true })
      } else if (m.kind === 'lifts') parts.push(`${m.finger} lifts`)
      else if (was.length && now.length) {
        parts.push(`${m.finger} goes ${N[was[0].str]}‑${was[0].fret} → ${N[now[0].str]}‑${now[0].fret}`)
        arrows.push({ from: was[0], to: now[0], finger: m.finger, slide: false })
      } else if (now.length) parts.push(`${m.finger} lands on ${N[now[0].str]}‑${now[0].fret}`)
    }
    return { text: parts.join(' · '), arrows, held }
  }, [step, prev])
  // every note that was let go points to where the hand goes now: the fingers' own ways first, then the nearest new note
  const neckArrows = useMemo(() => {
    const out: NeckArrow[] = [...fm.arrows]
    if (!step || !prev) return out
    const key = (n: { str: number; fret: number }) => `${n.str}:${n.fret}`
    const gone = prev.notes.filter((n) => !step.notes.some((x) => key(x) === key(n)))
    const fresh = step.notes.filter((n) => !prev.notes.some((x) => key(x) === key(n)))
    if (!gone.length || !fresh.length) return out
    const far = (a: { str: number; fret: number }, b: { str: number; fret: number }) => Math.abs(a.fret - b.fret) + Math.abs(a.str - b.str) * 1.5
    const has = (a: { str: number; fret: number }, b: { str: number; fret: number }) => out.some((x) => key(x.from) === key(a) && key(x.to) === key(b))
    const add = (a: { str: number; fret: number }, b: { str: number; fret: number }) => !has(a, b) && out.push({ from: { str: a.str, fret: a.fret }, to: { str: b.str, fret: b.fret }, finger: 0, slide: a.str === b.str })
    for (const g of gone) if (!out.some((x) => key(x.from) === key(g))) add(g, fresh.reduce((best, n) => (far(g, n) < far(g, best) ? n : best)))
    for (const n of fresh) if (!out.some((x) => key(x.to) === key(n))) add(gone.reduce((best, g) => (far(g, n) < far(best, n) ? g : best)), n)
    return out
  }, [fm, step, prev])
  // the next time the hand has to move: said early, so the shift is prepared
  const ahead = arr.steps.slice(k + 1).find((x) => x.move !== 0 && x.notes.length)
  const aheadWords = ahead ? `next shift: ${Math.abs(ahead.move)} fret${Math.abs(ahead.move) > 1 ? 's' : ''} ${ahead.move > 0 ? 'up' : 'down'} at bar ${Math.floor(ahead.t / BT) + 1}, beat ${Math.floor((ahead.t % BT) / beatTicks(song)) + 1}` : ''
  const added = step ? step.notes.filter((n) => n.noteId == null).map((n) => n.tone.label) : []
  // the chord of a suggestion, voiced where the hand is: what the change would put under the fingers
  const previewSym = preview ? preview[previewAt % preview.length] : null
  const previewFit = useMemo(() => {
    if (!previewSym) return null
    const r = parseChord(previewSym)
    if (!r.ok) return null
    const f = fitChord(r.chord, win, { voicing: 'any', root: prefs.style === 'rootless' ? 'none' : 'bass', density: prefs.style === 'shell' ? 'shell' : 'full', maxNotes: Math.min(prefs.maxNotes, INST.open.length), open: prefs.open, clarity: true, hand, off: [] })
    return f.best ? { sym: r.chord.symbol, fit: f.best } : null
  }, [previewSym, win.from, win.to, prefs.style, prefs.maxNotes, prefs.open, hand]) // eslint-disable-line react-hooks/exhaustive-deps
  const previewDots: NeckDot[] = previewFit ? previewFit.fit.notes.map((n, i) => ({ str: n.str, fret: n.fret, label: n.tone.label, pen: penOf(n.tone.label), root: n.tone.role === 'root', finger: showFingers ? previewFit.fit.fingering.fingers[i] || undefined : undefined })) : []
  const lost = arr.steps.flatMap((x) => x.lost).length
  const bar = Math.floor(cursor / BT) + 1
  const beatNo = Math.floor((cursor % BT) / beatTicks(song)) + 1
  const words = step?.fingering ? fingeringWords(step.notes.map((n) => ({ str: n.str, fret: n.fret })), step.fingering, INST.names) : ''
  const moveWords = !step || !step.notes.length ? '' : step.move === 0 ? 'the hand stays' : `the hand moves ${Math.abs(step.move)} fret${Math.abs(step.move) > 1 ? 's' : ''} ${step.move > 0 ? 'up' : 'down'}`

  return (
    <div ref={root} className={s.composer} style={{ paddingBottom: insets.bottom }} tabIndex={0} onKeyDown={onKey} onPointerDown={(e) => (e.target as HTMLElement).closest('input,select,textarea') || window.setTimeout(() => document.activeElement?.tagName === 'INPUT' || root.current?.focus({ preventScroll: true }), 0)}>
      {saveSlot &&
        createPortal(
          <div className={`${s.saveCard} ${dirty ? s.saveCardDirty : ''}`} role="status">
            <span className={s.saveDot} aria-hidden />
            <span className={s.saveWords}>
              <b>{dirty ? (deskId ? 'Changed, not saved' : 'Not saved') : 'Saved'}</b>
              <i>{dirty ? (deskId ? 'your shelf still has the version before' : 'this piece is only in this page and its link') : 'on your shelf, in this browser'}</i>
            </span>
            {dirty && (
              <Button size="sm" variant="pencil" onClick={discard} title={deskId ? 'Back to the piece as it was saved (Ctrl+Z brings the changes back)' : 'Throw this piece away and go back to your last saved piece'}>
                Discard
              </Button>
            )}
            <Button size="sm" variant={dirty ? 'ink' : 'pencil'} disabled={!dirty} onClick={save} title="Save on your shelf (Ctrl+S)">
              Save
            </Button>
          </div>,
          saveSlot,
        )}
      {/* ── the tools: they stay at the top of the window while the piece scrolls ── */}
      <div ref={toolsRef} className={s.tools}>
        <div className={s.bar}>
          <div className={s.shelfWrap}>
            <Button size="sm" variant={shelfOpen ? 'ink' : 'default'} onClick={() => setShelfOpen((v) => !v)} aria-expanded={shelfOpen} title="Your pieces, saved in this browser, and the examples">
              ♫ Pieces · {shelf.pieces.length}
            </Button>
            {shelfOpen && (
              <div className={s.shelf} role="dialog" aria-label="Pieces">
                {importMsg && <p className={s.importMsg}>{importMsg}</p>}
                {textOpen && (
                  <div className={s.textBox}>
                    <p>
                      One line a bar, in the key and time of the piece that is open. A note is its name, octave and length: <code>Eb3q</code> (w whole, h half, q quarter, e eighth, s sixteenth; a dot after it: <code>A3q.</code>). <code>rq</code> is a rest, <code>C3+E3h</code> two notes together, <code>[Cm7]</code> a chord symbol at that place.
                    </p>
                    <textarea value={textSrc} onChange={(e) => setTextSrc(e.target.value)} rows={8} spellCheck={false} onKeyDown={(e) => e.stopPropagation()} />
                    {textErr && <p className={s.textErr}>{textErr}</p>}
                    <Button
                      size="sm"
                      variant="ink"
                      onClick={() => {
                        try {
                          const lines = textSrc.split('\n').map((x) => x.trim()).filter(Boolean)
                          if (!lines.length) return setTextErr('Write at least one bar.')
                          if (lines.length > 64) return setTextErr('A piece has 64 bars at most.')
                          const sg = fromText({ title: 'Typed piece', ts: song.ts, tempo: song.tempo, key: song.key }, lines)
                          setTextErr('')
                          setTextOpen(false)
                          addPiece(sg)
                        } catch (err) {
                          setTextErr((err as Error).message)
                        }
                      }}
                    >
                      Make it a piece
                    </Button>
                  </div>
                )}
                <div className={s.shelfHead}>
                  <b>Your pieces · {shelf.pieces.length}</b>
                  <span>saved in this browser when you click Save (Ctrl+S)</span>
                </div>
                {shelf.pieces.length > 6 && <input className={s.shelfFind} value={find} onChange={(e) => setFind(e.target.value)} placeholder="find a piece…" aria-label="Find a piece" spellCheck={false} />}
                <ul className={`${s.shelfList} ${s.shelfRows}`}>
                  {[...shelf.pieces]
                    .filter((p) => !find.trim() || (p.song.title || 'Untitled').toLowerCase().includes(find.trim().toLowerCase()))
                    .sort((a, b) => b.updated - a.updated)
                    .map((p) => (
                      <li key={p.id} className={p.id === deskId ? s.shelfNow : ''}>
                        <button type="button" className={s.shelfRow} onClick={() => openPiece(p.id)} title={`${p.song.title || 'Untitled'} · ${p.song.bars} bars in ${p.song.ts.join('/')} · ${p.song.notes.length} notes`}>
                          <b>{p.song.title || 'Untitled'}{p.id === deskId && dirty ? ' ●' : ''}</b>
                          <i>{p.song.bars} bars</i>
                        </button>
                        <button type="button" className={s.shelfDel} title="Delete this piece for good" onClick={() => window.confirm(`Delete “${p.song.title || 'Untitled'}” for good?`) && removePiece(p.id)}>
                          ✕
                        </button>
                      </li>
                    ))}
                </ul>
                <div className={s.shelfBtns}>
                  <Button size="sm" variant="ink" onClick={() => addPiece({ ...DEFAULT_SONG, ts: song.ts, key: song.key, tempo: song.tempo })}>
                    + New
                  </Button>
                  <Button size="sm" onClick={() => addPiece({ ...song, title: `${song.title} (copy)` })}>
                    Copy this one
                  </Button>
                  <Button size="sm" variant="pencil" onClick={() => addPiece(EXAMPLES[0].make())} title={EXAMPLES[0].name}>
                    Open the example
                  </Button>
                  <Button size="sm" variant="pencil" onClick={() => addPiece(leavesChart())} title="The Autumn Leaves chords alone, 32 empty bars: write the melody in, the voicings follow it">
                    Open the chords only
                  </Button>
                  <Button size="sm" variant={textOpen ? 'default' : 'pencil'} onClick={() => setTextOpen((v) => !v)} title="Type a piece as text, one line a bar: the fastest way to copy a tune from a lead sheet">
                    Type as text…
                  </Button>
                  <Button size="sm" variant="pencil" onClick={() => fileRef.current?.click()} title="Open a lead sheet you have as a MusicXML file (.musicxml or .xml): its melody and chord symbols become a piece here">
                    Import MusicXML…
                  </Button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".musicxml,.xml,application/vnd.recordare.musicxml+xml,text/xml,application/xml"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (!f) return
                      const r = importMusicXml(await f.text(), f.name)
                      if (!r.ok) return setImportMsg(r.error)
                      setImportMsg(r.notes.length ? `Imported “${r.song.title}”: ${r.notes.join('; ')}.` : '')
                      addPiece(r.song)
                      if (r.notes.length) setShelfOpen(true)
                    }}
                  />
                  <span className={s.spacer} />
                  <Button
                    size="sm"
                    variant="pencil"
                    title="Delete every piece for good, and start again from an empty page"
                    onClick={() => {
                      if (!window.confirm(`Delete all ${shelf.pieces.length} saved pieces for good?`)) return
                      setShelf({ current: '', pieces: [] })
                      toDesk({ ...DEFAULT_SONG }, null)
                    }}
                  >
                    Delete all
                  </Button>
                </div>
              </div>
            )}
          </div>
          <Button size="sm" variant="pencil" onClick={() => addPiece({ ...DEFAULT_SONG })} title="Start a new, empty piece (save it to keep it)">
            ＋ New
          </Button>
          <Button
            size="sm"
            variant="pencil"
            className={s.delPiece}
            title={deskId ? 'Delete this piece from the shelf for good' : 'Throw this piece away (it is not saved)'}
            onClick={() => (deskId ? window.confirm(`Delete “${song.title || 'Untitled'}” for good?`) && removePiece(deskId) : window.confirm(`Throw “${song.title || 'Untitled'}” away? It is not saved.`) && dropDesk())}
          >
            🗑
          </Button>
          <div className={s.shelfWrap}>
            <Button size="sm" variant={loadOpen ? 'ink' : 'pencil'} onClick={() => (setLoadOpen((v) => !v), setLoadErr(''))} aria-expanded={loadOpen} title="Load a piece you paste: a link of the composer, its code, or the piece as text">
              Load…
            </Button>
            {loadOpen && (
              <div className={`${s.shelf} ${s.loadBox}`} role="dialog" aria-label="Load a piece">
                <p>
                  Paste a link of the composer, its <code>song=</code> code (base64), the text inside the code, or the piece as JSON.
                  {dirty && <b> The piece on the desk has changes that are not saved: you will be asked before it is replaced.</b>}
                </p>
                <textarea value={loadSrc} onChange={(e) => (setLoadSrc(e.target.value), setLoadErr(''))} rows={6} spellCheck={false} autoFocus placeholder="http://…/fit?mode=compose&song=…" onKeyDown={(e) => (e.stopPropagation(), (e.ctrlKey || e.metaKey) && e.key === 'Enter' && loadPasted())} />
                {loadErr && <p className={s.textErr}>{loadErr}</p>}
                <div className={s.shelfBtns}>
                  <Button size="sm" variant="ink" disabled={!loadSrc.trim()} onClick={loadPasted}>
                    Load
                  </Button>
                  <Button size="sm" variant="pencil" onClick={() => setLoadOpen(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
          <input className={s.title} value={song.title} onChange={(e) => patchSong({ title: e.target.value })} aria-label="Title" spellCheck={false} />
          <label className={s.field}>
            key
            <select value={song.key} onChange={(e) => patchSong({ key: e.target.value })}>
              {KEY_NAMES.map((x) => (
                <option key={x} value={x}>
                  {x.replace('b', '♭').replace('#', '♯').replace(/m$/, ' minor')}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            time
            <select value={song.ts.join('/')} onChange={(e) => patchSong({ ts: e.target.value.split('/').map(Number) as [number, number] })}>
              {METERS.map((m) => (
                <option key={m.join('/')} value={m.join('/')}>
                  {m.join('/')}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            tempo
            <input type="number" min={30} max={300} value={song.tempo} onChange={(e) => patchSong({ tempo: +e.target.value })} />
          </label>
          <span className={s.field}>
            bars
            <Button size="sm" variant="pencil" icon onClick={() => patchSong({ bars: song.bars - 1 })} disabled={song.bars <= 1} title="One bar less (its notes are lost)">
              −
            </Button>
            <b>{song.bars}</b>
            <Button size="sm" variant="pencil" icon onClick={() => patchSong({ bars: song.bars + 1 })} disabled={song.bars >= 64} title="One more bar">
              +
            </Button>
          </span>
          <span className={s.field} title="The whole piece a half step down or up: notes, chords and key">
            ±½
            <Button size="sm" variant="pencil" icon onClick={() => (setSel(null), commit((S) => transposeSong(S, -1)))} title="The whole piece a half step down: notes, chords and key">
              ▼
            </Button>
            <Button size="sm" variant="pencil" icon onClick={() => (setSel(null), commit((S) => transposeSong(S, 1)))} title="The whole piece a half step up: notes, chords and key">
              ▲
            </Button>
          </span>
          <label className={s.field} title="How many bars on a line of the page">
            <select value={perLine} onChange={(e) => setPerLine(+e.target.value)} aria-label="Bars on a line">
              <option value={0}>▤ auto</option>
              {[1, 2, 3, 4, 6, 8].map((n) => (
                <option key={n} value={n}>
                  ▤ {n} a line
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className={s.palette}>
          <div className={s.group} role="radiogroup" aria-label="Tool">
            <button type="button" role="radio" aria-checked={!writing} className={`${s.tool} ${!writing ? s.toolOn : ''}`} title="Arrow: a click moves the cursor or selects; a double click writes a note (Esc)" onClick={() => (setWriting(false), setRestMode(false))}>
              <span className={s.toolTxt}>↖ select</span>
            </button>
            <button type="button" role="radio" aria-checked={writing} className={`${s.tool} ${writing ? s.toolOn : ''}`} title="Pencil: a click on the staff writes a note of the chosen length (key N)" onClick={() => setWriting(true)}>
              <span className={s.toolTxt}>✎ write</span>
              <kbd>N</kbd>
            </button>
          </div>
          <div className={s.group} role="radiogroup" aria-label="Note length">
            {DURS.map((d) => (
              <button key={d.d} type="button" role="radio" aria-checked={base === d.d} className={`${s.tool} ${base === d.d ? s.toolOn : ''}`} title={`${d.name} ${restMode ? 'rest' : 'note'} (key ${d.key})`} onClick={() => pickLen(d.d, dot && d.d > 3, trip && (d.d === 6 || d.d === 12))}>
                <DurIcon base={d.d} rest={restMode} />
                <kbd>{d.key}</kbd>
              </button>
            ))}
            <button type="button" className={`${s.tool} ${dot ? s.toolOn : ''}`} aria-pressed={dot} title="Dotted: half as long again (key .)" onClick={() => pickLen(base, !dot, false)}>
              <span className={s.toolTxt}>•</span>
              <kbd>.</kbd>
            </button>
            <button type="button" className={`${s.tool} ${trip ? s.toolOn : ''}`} aria-pressed={trip} title="Triplet: three in the time of two, for eighths and quarters (key T)" onClick={() => pickLen(base === 6 || base === 12 ? base : 6, false, !trip)}>
              <span className={s.toolTxt}>3</span>
              <kbd>T</kbd>
            </button>
            <button type="button" className={`${s.tool} ${s.restTool} ${restMode ? s.toolOn : ''}`} aria-pressed={restMode} title="Rests (pauses): turn this on, choose a length on the left (the lengths become rests), and click on the staff to drop the silence there. Key 0 drops one at the cursor." onClick={() => (setRestMode((v) => !v), setWriting(true))}>
              <svg className={s.durIcon} viewBox="0 0 20 26" aria-hidden>
                <path d="M7,3 L13,9 L7,14 L13,19 C6,17 5,22 10,24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className={s.toolTxt}>{restMode ? 'rests: on' : 'rest'}</span>
              <kbd>0</kbd>
            </button>
          </div>
          <div className={s.group}>
            <button type="button" className={`${s.tool} ${selNote?.n.a === -1 ? s.toolOn : ''}`} disabled={!selNote} title="Flat: the chosen note gets a ♭ (it stays on its line). Click again for the plain note." onClick={() => selNote && setPitch(selNote.id, { n: { l: selNote.n.l, a: selNote.n.a === -1 ? 0 : -1 }, o: selNote.o }, true)}>
              <span className={s.toolTxt}>♭</span>
            </button>
            <button type="button" className={`${s.tool} ${selNote?.n.a === 1 ? s.toolOn : ''}`} disabled={!selNote} title="Sharp: the chosen note gets a ♯ (it stays on its line). Click again for the plain note." onClick={() => selNote && setPitch(selNote.id, { n: { l: selNote.n.l, a: selNote.n.a === 1 ? 0 : 1 }, o: selNote.o }, true)}>
              <span className={s.toolTxt}>♯</span>
            </button>
            <button type="button" className={s.tool} disabled={!selNote} title="An octave down (Ctrl+↓)" onClick={() => selNote && setPitch(selNote.id, { n: selNote.n, o: selNote.o - 1 }, true)}>
              <span className={s.toolTxt}>8↓</span>
            </button>
            <button type="button" className={s.tool} disabled={!selNote} title="An octave up (Ctrl+↑)" onClick={() => selNote && setPitch(selNote.id, { n: selNote.n, o: selNote.o + 1 }, true)}>
              <span className={s.toolTxt}>8↑</span>
            </button>
            <button type="button" className={`${s.tool} ${selNote?.tie ? s.toolOn : ''}`} disabled={!selNote} title="Tie or slur (key -): a curved line from the chosen note to the next one. Same pitch: one long note, also over a barline. With nothing after the note, a tied copy is written. Click again to take the line away." onClick={() => selNote && tie(selNote.id)}>
              <svg className={s.durIcon} viewBox="0 0 20 26" aria-hidden>
                <ellipse cx={4.5} cy={10} rx={3.6} ry={2.7} fill="currentColor" />
                <ellipse cx={15.5} cy={10} rx={3.6} ry={2.7} fill="currentColor" />
                <path d="M4,16 Q10,23 16,16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
              </svg>
              <span className={s.toolTxt}>tie</span>
            </button>
            <button type="button" className={s.tool} disabled={sel == null} title="Delete the selected note (Delete)" onClick={() => sel != null && (remove(sel), setSel(null))}>
              <span className={s.toolTxt}>✕</span>
            </button>
          </div>
          <div className={s.group}>
            <button type="button" className={s.tool} title="Write a chord symbol at the cursor (key K), or click above the staff" onClick={() => setChordEdit({ t: chordSlot(cursor) })}>
              <span className={s.toolTxt}>C△ chord</span>
              <kbd>K</kbd>
            </button>
            <div className={s.shelfWrap}>
              <button type="button" className={`${s.tool} ${ideasOpen ? s.toolOn : ''}`} aria-expanded={ideasOpen} title="Harmony tools for bars: stock progressions, reharmonization, a bass line from the chords (key I). For one chord, click its symbol on the page." onClick={() => setIdeasOpen((v) => !v)}>
                <span className={s.toolTxt}>✦ harmony ▾</span>
                <kbd>I</kbd>
              </button>
              {ideasOpen && <HarmonyMenu song={song} cursor={cursor} commit={commit} analysis={analysis} setAnalysis={(v) => setLevel(v ? (level === 'off' ? 'full' : level) : 'off')} onClose={() => setIdeasOpen(false)} />}
            </div>
          </div>
          <select
            className={s.eraseSel}
            value=""
            title="Erase the notes, the chords, or everything (Undo brings it back)"
            onChange={(e) => {
              const v = e.target.value as '' | 'notes' | 'chords' | 'all'
              if (v) wipe(v)
            }}
          >
            <option value="">erase…</option>
            <option value="notes">all the notes</option>
            <option value="chords">all the chords</option>
            <option value="all">everything</option>
          </select>
          <button type="button" className={`${s.tool} ${keysOpen ? s.toolOn : ''}`} aria-expanded={keysOpen} title="How to write: the mouse and the keys" onClick={() => setKeysOpen((v) => !v)}>
            <span className={s.toolTxt}>? keys</span>
          </button>
          <span className={s.spacer} />
          <Button size="sm" variant="pencil" onClick={undo} disabled={!hist.past.length} title="Undo (Ctrl+Z)">
            ↶
          </Button>
          <Button size="sm" variant="pencil" onClick={redo} disabled={!hist.future.length} title="Redo (Ctrl+Shift+Z)">
            ↷
          </Button>
          {keysOpen && (
          <span className={s.hint}>
            With ✎ write, click the staff to write a note (or double-click with the arrow); click above the staff for a chord, click a chord for its card. Or type: <kbd>A</kbd>–<kbd>G</kbd> notes, <kbd>0</kbd> rest, <kbd>-</kbd> tie the chosen note to the next, <kbd>↑</kbd> <kbd>↓</kbd> pitch, <kbd>←</kbd> <kbd>→</kbd> step, click over or under a note for harmony (<kbd>Shift</kbd>+letter too; <kbd>Shift</kbd>+click replaces), <kbd>Space</kbd> play.
          </span>
          )}
        </div>

      </div>

      {/* ── the piece ── */}
      <section className={s.sheet}>
        <ScoreEditor
          romans={rom}
          relations={rels}
          modes={modeOf}
          areas={areas}
          unsure={unsure}
          writing={writing}
          resting={restMode}
          chordSel={chordSel}
          onChordSel={(ids) => {
            // a chord in hand: the note that was chosen is let go, so Delete means the chord
            setChordSel(ids)
            if (ids.length) setSel(null)
          }}
          barSel={barSel && barSel.a < song.bars ? { a: barSel.a, b: Math.min(barSel.b, song.bars - 1) } : null}
          barTools={
            barSel ? (
              <>
                <span>{barSel.a === barSel.b ? `bar ${barSel.a + 1}` : `bars ${barSel.a + 1}–${Math.min(barSel.b, song.bars - 1) + 1}`}</span>
                <button type="button" onClick={() => rangeOp('before')} disabled={song.bars >= 64} title="An empty bar before">
                  ＋ before
                </button>
                <button type="button" onClick={() => rangeOp('after')} disabled={song.bars >= 64} title="An empty bar after">
                  ＋ after
                </button>
                <button type="button" className={song.reps?.open.includes(barSel.a) ? s.barToolOn : ''} onClick={() => commit((S) => toggleRepeat(S, 'open', barSel.a))} title="Repeat sign at the start of the first chosen bar: the repeat begins here. Click again to take it away.">
                  |: repeat from
                </button>
                <button type="button" className={song.reps?.close.includes(Math.min(barSel.b, song.bars - 1)) ? s.barToolOn : ''} onClick={() => commit((S) => toggleRepeat(S, 'close', Math.min(barSel.b, S.bars - 1)))} title="Repeat sign at the end of the last chosen bar: go back to |: (or to the start) and play once more. Click again to take it away.">
                  repeat to :|
                </button>
                {([1, 2] as const).map((n) => {
                  const list = (n === 1 ? song.reps?.e1 : song.reps?.e2) ?? []
                  const b1 = Math.min(barSel.b, song.bars - 1)
                  const on = Array.from({ length: b1 - barSel.a + 1 }, (_, i) => barSel.a + i).every((x) => list.includes(x))
                  return (
                    <button key={n} type="button" className={on ? s.barToolOn : ''} onClick={() => commit((S) => toggleEnding(S, n, barSel.a, Math.min(barSel.b, S.bars - 1)))} title={n === 1 ? '1st ending over the chosen bars: played the first time, then back to |:. End it with repeat to :|. Click again to take it away.' : '2nd ending over the chosen bars: played the second time, instead of the 1st. Click again to take it away.'}>
                      ⌐{n}.
                    </button>
                  )
                })}
                <button type="button" onClick={() => rangeOp('copy')} title="The same bars again, right after">
                  copy
                </button>
                <button type="button" onClick={() => { if (addPiece(extractBars(song, barSel.a, Math.min(barSel.b, song.bars - 1)))) setBarSel(null) }} title="Start a new piece with only these bars: same key, time and tempo. This piece stays as it is.">
                  new piece
                </button>
                <button type="button" onClick={() => rangeOp('empty')} title="Erase the notes and chords; the bars stay">
                  empty
                </button>
                <button type="button" className={s.barToolDel} onClick={() => rangeOp('delete')} title="Take the bars out of the piece (Ctrl+Delete)">
                  ✕ delete
                </button>
                <button type="button" onClick={() => setBarSel(null)} title="Close (Esc)">
                  done
                </button>
              </>
            ) : undefined
          }
          onBarSel={setBarSel}
          perLine={perLine}
          insets={insets}
          song={song}
          arr={arr}
          cursor={cursor}
          sel={sel}
          grid={grid}
          dur={dur}
          lowTop={lowTop}
          playing={clip.playing}
          chordEdit={chordEdit}
          onChordEdit={setChordEdit}
          onPlace={place}
          onSelect={(id, t) => {
            setSel(id)
            setChordSel([])
            setCursor(t)
            const n = song.notes.find((x) => x.id === id)
            if (n) audition([midiOfS(n)])
          }}
          onDragStart={() => commit((S) => ({ ...S }))}
          onDragPitch={(id, st) => setPitch(id, noteAtStep(st, K), false)}
          onCursor={go}
          onChord={setChord}
          onBarDelete={(b) => {
            setCursor(b * BT)
            setSel(null)
            commit((S) => removeBars(S, b, b))
            setCursor(Math.max(0, Math.min(b, song.bars - 2)) * BT)
          }}
          onBarInsert={(b) => {
            setSel(null)
            commit((S) => insertBars(S, b))
            setCursor(b * BT)
          }}
        />
        <div className={s.addBars}>
          <span>the piece goes on:</span>
          {[1, 2, 4, 8].map((n) => (
            <button key={n} type="button" className={s.addBar} disabled={song.bars + n > 64} onClick={() => (patchSong({ bars: song.bars + n }), setCursor(song.bars * BT))} title={`Add ${n} empty bar${n > 1 ? 's' : ''} at the end`}>
              + {n} bar{n > 1 ? 's' : ''}
            </button>
          ))}
          <span className={s.addHint}>
            Click a bar's number: its tools open right over it (＋ before, ＋ after, copy, empty, delete).
          </span>
          {legend.length > 0 && (
            <span className={s.legendRow} aria-label="What the marks of the analysis mean">
              {legend.map((l) => (
                <span key={l.id} title={l.say}>
                  {l.draw}
                  {l.text}
                </span>
              ))}
            </span>
          )}
        </div>
      </section>


      {/* ── the neck, following the piece ── */}
      <section ref={dockRef} className={`${s.dock} ${dockOpen ? '' : s.dockShut}`} aria-label="The neck">
        <div className={s.transport}>
          <div className={s.keys}>
            <Button size="sm" icon variant="pencil" title="To the start (Home)" onClick={() => go(0)}>
              ⏮
            </Button>
            <Button size="sm" icon title="One step back (←)" onClick={() => stepBy(-1)}>
              ◀◀
            </Button>
            <Button variant="ink" onClick={play} title="Play from the cursor's bar (Space)">
              {clip.playing ? '■ Stop' : '▶ Play'}
            </Button>
            <Button size="sm" icon title="One step on (→)" onClick={() => stepBy(1)}>
              ▶▶
            </Button>
            <Button size="sm" icon variant="pencil" title="To the last step (End)" onClick={() => go(times.length ? times[times.length - 1] : 0)}>
              ⏭
            </Button>
          </div>
          <div className={s.now}>
            <span className={s.nowPos}>
              bar {bar} · beat {beatNo}
              {times.length > 0 && k >= 0 ? ` · step ${k + 1} of ${times.length}` : ''}
            </span>
            {underChord && <span className={s.nowChord}>{underChord.symbol}</span>}
            {step && step.notes.length > 0 && (
              <span className={s.nowWords}>
                <b className={step.move ? s.moveYes : s.moveNo}>{moveWords}</b>
              </span>
            )}
            {step && step.lost.length > 0 && <span className={s.warn}>a note here is out of reach of this bass</span>}
            {aheadWords && <span className={s.ahead}>{aheadWords}</span>}
            {notice && (
              <span className={s.notice} role="status" onClick={() => setNotice('')} title="Click to close">
                {notice}
              </span>
            )}
            {!times.length && <span className={s.nowWords}>Write a note or a chord: the neck shows where it lies.</span>}
          </div>
          {dockOpen && (
            <Button size="sm" variant={setupOpen ? 'default' : 'pencil'} onClick={() => setSetupOpen((v) => !v)} aria-expanded={setupOpen} title="How the chords are completed, what is heard, how many notes at once">
              ⚙ Settings
            </Button>
          )}
          <Button size="sm" variant="pencil" onClick={() => setDockOpen((v) => !v)} aria-expanded={dockOpen} title={dockOpen ? 'Fold the neck away: more room for the piece' : 'Show the neck'}>
            {dockOpen ? '▾ Hide the neck' : '▴ Show the neck'}
          </Button>
        </div>
        {dockOpen && setupOpen && (
        <div className={`${s.transport} ${s.setup}`}>
          <div className={s.dockOpts}>
            <span className={s.optLabel}>Complete the chord</span>
            <Segmented
              label="Complete the chord around the written notes"
              value={!prefs.fill ? 'off' : prefs.every ? 'every' : 'chord'}
              options={[
                { value: 'off', label: 'off' },
                { value: 'chord', label: 'where it starts' },
                { value: 'every', label: 'under every note' },
              ]}
              onChange={(v) => setPrefs((p) => ({ ...p, fill: v !== 'off', every: v === 'every' }))}
            />
            <label className={s.field}>
              voicing
              <select value={prefs.style} onChange={(e) => setPrefs((p) => ({ ...p, style: e.target.value as ArrPrefs['style'] }))} title="Which chord notes are added: all that fit · the shell (root, 3rd, 7th) · rootless (3rd, 7th and colours)">
                <option value="full">full</option>
                <option value="shell">shell (R 3 7)</option>
                <option value="rootless">rootless</option>
              </select>
            </label>
            <label className={s.field}>
              band
              <select value={band} onChange={(e) => setBand(e.target.value as Band)} title="Play with drums, and the chords in the band's rhythm (4/4): swing pushes the eighths, bossa plays its two-bar figure">
                <option value="none">none</option>
                <option value="swing">swing</option>
                <option value="bossa">bossa</option>
              </select>
            </label>
            <Checkbox label="Line on top" checked={prefs.melodyTop} onChange={(v) => setPrefs((p) => ({ ...p, melodyTop: v }))} />
            <Checkbox label="Open strings" checked={prefs.open} onChange={(v) => setPrefs((p) => ({ ...p, open: v }))} />
            <label className={s.field}>
              on the neck
              <select value={tones} onChange={(e) => setTones(e.target.value as typeof tones)} title="The soft squares around the shape: the chord's notes everywhere, or the scale to improvise with">
                <option value="tones">chord tones</option>
                <option value="scale">scale</option>
                <option value="off">nothing</option>
              </select>
            </label>
            <span className={s.field} title="off: nothing · numerals: the Roman numerals and the modes, no marks · full: with the brackets, arrows and lines">
              analysis
              <Segmented label="Analysis" value={level} options={LEVELS} onChange={setLevel} />
            </span>
            <Checkbox label="Hear chords" checked={playChords} onChange={setPlayChords} />
            <Checkbox label="Loop" checked={loop} onChange={setLoop} />
            <Checkbox label="Click" checked={click} onChange={setClick} />
            <Segmented label="Notes at once" value={Math.min(prefs.maxNotes, INST.open.length)} options={Array.from({ length: INST.open.length - 1 }, (_, i) => ({ value: i + 2, label: String(i + 2) }))} onChange={(v) => setPrefs((p) => ({ ...p, maxNotes: v }))} />
          </div>
        </div>
        )}
        {/* the hint: what to press, and what each finger does to get here */}
        {dockOpen && !chordSel.length && !barSel && step && step.notes.length > 0 && (
          <div className={s.hints}>
            <span>
              <i>press</i> {words || 'open strings'}
            </span>
            {fm.text && (
              <span>
                <i>from the step before</i> {fm.text}
              </span>
            )}
            {improv?.scale && (
              <span>
                <i>scale</i> {improv.scale.title}
                {improv.guides.length ? ` · aim at ${improv.guides.join(', ')}` : ''}
              </span>
            )}
            {added.length > 0 ? (
              <span>
                <i>added from {step.chord?.symbol}</i> {added.join(' ')}
              </span>
            ) : !song.chords.length ? (
              <span className={s.hintTip}>Write a chord symbol above the staff (key K): the chord is then completed around your notes.</span>
            ) : step.chord && prefs.fill ? (
              <span className={s.hintTip}>No chord note fits around this one here.</span>
            ) : underChord && prefs.fill && !prefs.every ? (
              <span className={s.hintTip}>The chord is completed where its symbol starts. Choose “under every note” to complete it here too.</span>
            ) : null}
          </div>
        )}
        <div className={chordSel.length || barSel ? s.dockSplit : undefined}>
        {barSel && barSel.a < song.bars && (
          <div className={s.cardDock}>
            <BarCard
              song={song}
              a={barSel.a}
              b={Math.min(barSel.b, song.bars - 1)}
              commit={commit}
              onUndo={undo}
              onClose={() => setBarSel(null)}
              onSel={setBarSel}
              playing={clip.playing}
              onLoop={() => {
                if (clip.playing) return clip.stop()
                const a0 = barSel.a
                const n0 = Math.min(barSel.b, song.bars - 1) - a0 + 1
                clip.live((i) => barOf(a0 + (i % n0)), () => tempoRef.current)
              }}
            />
          </div>
        )}
        {/* the chord chosen on the page: its card sits beside the neck that shows it */}
        {chordSel.some((i) => song.chords.some((c) => c.id === i)) && (
          <div className={s.cardDock}>
            <ChordCard
                song={song}
                ids={chordSel}
                romans={rom ?? romans(song)}
                voicing={(() => {
                  const c = song.chords.find((x) => x.id === chordSel[0])
                  const st = c && chordSel.length === 1 ? arr.steps[stepAt(arr, c.t)] : null
                  return st && st.fingering && st.notes.length ? `${st.notes.map((n) => (n.noteId != null ? 'line' : n.tone.label)).join(' ')}: ${fingeringWords(st.notes.map((n) => ({ str: n.str, fret: n.fret })), st.fingering, INST.names)}` : ''
                })()}
                commit={commit}
                setChord={setChord}
                hearChord={hearChord}
                onPreview={setPreview}
                onUndo={undo}
                onEdit={(t) => (setChordSel([]), setChordEdit({ t }))}
                onDelete={deleteChords}
                onNudge={nudgeChord}
                onClose={() => setChordSel([])}
              />
          </div>
        )}
        {dockOpen && (
        <div className={s.neckWrap}>
          <HandNeck win={previewFit ? { from: Math.max(1, previewFit.fit.lo || win.from), to: Math.max(previewFit.fit.hi, Math.max(1, previewFit.fit.lo || win.from) + 3) } : win} onWin={() => {}} dots={previewFit ? previewDots : dots.map((d) => (fm.held.has(`${d.str}:${d.fret}`) ? { ...d, held: true } : d))} ghosts={previewFit ? [] : ghosts} trail={previewFit ? dots.map((d) => ({ ...d, label: '' })) : trail} arrows={previewFit ? [] : neckArrows} lefty={lefty} lowTop={lowTop} off={[]} onToggleString={() => {}} lockWin hand={hand} />
          {(chordSel.length > 0 || barSel) && <p className={s.previewTag}>{previewFit ? `on the neck: ${previewFit.sym}${preview && preview.length > 1 ? ` (${(previewAt % preview.length) + 1} of ${preview.length})` : ''}` : ''}</p>}
        </div>
        )}
        </div>
        {lost > 0 && <p className={s.warn}>{lost} written note{lost > 1 ? 's are' : ' is'} lower or higher than this bass can play (marked ? in the tab).</p>}
      </section>
    </div>
  )
}
