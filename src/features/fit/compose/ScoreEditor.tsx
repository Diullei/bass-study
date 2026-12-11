import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { parseChord } from '../../../theory/chordParse'
import { INST } from '../../../theory/instrument'
import type { Arrangement } from './arrange'
import type { Relation } from './harmony'
import { borrowings, RELATION_SAYS } from './harmony'
import { barTicks, beatTicks, keyOf, noteName, stepOf, type SNote, type Song, tieTarget, chordSlots } from './song'
import s from './Compose.module.css'

/** Staff positions of key-signature accidentals on the bass clef, by letter. */
const SHARP_POS: Record<number, number> = { 3: 24, 0: 21, 4: 25, 1: 22, 5: 19, 2: 23, 6: 20 }
const FLAT_POS: Record<number, number> = { 6: 20, 2: 23, 5: 19, 1: 22, 4: 18, 0: 21, 3: 17 }

// one system, top to bottom: chord lane, room above the staff, the staff, room below, the tab
const CH = 34
const ABOVE = 48
const STAFF = 40
const BELOW = 62
const TABGAP = 11
const PADL = 24
const PADR = 8
/** Highest and lowest staff step a note may be written on (G2, the bottom line, is 18). */
export const STEP_HI = 35
export const STEP_LO = 5

export interface ChordEdit {
  t: number
}

interface Props {
  song: Song
  arr: Arrangement
  cursor: number
  sel: number | null
  /** The time grid new notes snap to, in ticks. */
  grid: number
  /** The length of the next note, in ticks (for the ghost under the pointer). */
  dur: number
  lowTop: boolean
  playing: boolean
  /** The marks of the analysis between chords: brackets for ii–V, arrows for dominants resolving. */
  relations: Relation[]
  /** The Roman numeral of each chord (by its id), written under its symbol; null = not shown. */
  romans: Map<number, string> | null
  /** Bars on a line; 0 = as many as fit. */
  perLine: number
  /** What covers the window at its top and bottom (the tools, the neck), in px: the cursor's line is kept between them. */
  insets: { top: number; bottom: number }
  chordEdit: ChordEdit | null
  onChordEdit: (e: ChordEdit | null) => void
  /** Put a note (or select the one already there). `add`: keep the notes sounding with it (a double stop). */
  onPlace: (t: number, step: number, add: boolean) => void
  onSelect: (id: number | null, t: number) => void
  onDragStart: () => void
  onDragPitch: (id: number, step: number) => void
  onCursor: (t: number) => void
  onChord: (t: number, sym: string) => void
  /** The pencil writes silences: a click clears the stretch, even on a note. */
  resting?: boolean
  /** The pencil is in hand: a click on the staff writes a note. Without it a click only moves the cursor (a double click still writes). */
  writing: boolean
  /** The chord symbols chosen for the harmony desk (their ids): Ctrl+click adds or removes one, Shift+click takes the run. */
  chordSel: number[]
  onChordSel: (ids: number[]) => void
  /** The little toolbar of the chosen bars: it sits on the page, just over them. */
  barTools?: ReactNode
  /** The bars chosen (first and last, from 0), or null: a click on a bar's number chooses it, Shift+click takes the run. */
  barSel: { a: number; b: number } | null
  onBarSel: (sel: { a: number; b: number } | null) => void
  /** Take bar `b` out of the piece. */
  onBarDelete: (b: number) => void
  /** Put an empty bar before bar `b`. */
  onBarInsert: (b: number) => void
}

type Hover = { zone: 'staff'; t: number; step: number } | { zone: 'chords'; t: number } | null

/** How a length is written: the note value, a dot, a triplet. */
function shapeOf(d: number): { base: number; dot: boolean; trip: boolean } {
  if (d === 4) return { base: 6, dot: false, trip: true }
  if (d === 8) return { base: 12, dot: false, trip: true }
  for (const b of [48, 24, 12, 6, 3]) {
    if (d === b) return { base: b, dot: false, trip: false }
    if (d === b * 1.5) return { base: b, dot: true, trip: false }
  }
  const b = [48, 24, 12, 6, 3].find((x) => x <= d) ?? 3
  return { base: b, dot: false, trip: false }
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** The piece on a bass-clef staff, to write on: chord symbols above, the notes, and the tab the arranger chose. */
export function ScoreEditor(p: Props) {
  const { song, arr, cursor, sel, grid, lowTop } = p
  const [wrap, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<Hover>(null)
  const drag = useRef<{ id: number; step: number } | null>(null)
  const K = keyOf(song.key)
  const BT = barTicks(song)
  const beat = beatTicks(song)
  const S = INST.open.length
  const sharp = Object.values(K.sig).some((a) => a > 0)
  const sigOrd = (sharp ? [3, 0, 4, 1, 5, 2, 6] : [6, 2, 5, 1, 4, 0, 3]).filter((l) => K.sig[l])
  const W = Math.max(520, width)
  const leftW = 46 + sigOrd.length * 9 + 30
  // How many bars on a line: as many as the page (or the composer) wants, but fewer when the chord symbols (and their
  // numerals) would run into each other: the bars widen, the piece takes more lines, nothing overlaps.
  const wantBpl = Math.max(1, Math.min(song.bars, p.perLine || Math.floor((W - leftW - 4) / Math.max(190, BT * 4.4))))
  const romanKey = p.romans ? song.chords.map((c) => p.romans!.get(c.id) ?? '').join('|') : ''
  const bpl = useMemo(() => {
    const cs = [...song.chords]
      .sort((a, b) => a.t - b.t)
      .map((c) => {
        const r = parseChord(c.sym)
        const text = r.ok ? r.chord.symbol : c.sym
        return { t: c.t, w: Math.max(text.length * 10.4 + 2, (p.romans?.get(c.id)?.length ?? 0) * 5.7) }
      })
    const fits = (n: number) => {
      const bw = (W - leftW - 4) / n
      const x = (t: number) => {
        const bar = Math.min(song.bars - 1, Math.floor(t / BT))
        return leftW + (bar % n) * bw + PADL + ((t - bar * BT) / BT) * (bw - PADL - PADR)
      }
      const line = (t: number) => Math.floor(Math.min(song.bars - 1, Math.floor(t / BT)) / n)
      return cs.every((c, i) => {
        const nx = cs[i + 1]
        const end = nx && line(nx.t) === line(c.t) ? x(nx.t) - 6 : W - 2
        return c.w <= end - (x(c.t) - 6) - 7
      })
    }
    let n = wantBpl
    while (n > 1 && !fits(n)) n--
    return n
  }, [song.chords, romanKey, wantBpl, W, leftW, BT, song.bars]) // eslint-disable-line react-hooks/exhaustive-deps
  const barW = (W - leftW - 4) / bpl
  const lines = Math.ceil(song.bars / bpl)
  // a piece with 1st/2nd endings gets a little more room over the staff for their brackets
  const VOLTA = song.reps?.e1?.length || song.reps?.e2?.length ? 14 : 0
  const tabTop = CH + ABOVE + VOLTA + STAFF + BELOW
  const sysH = tabTop + (S - 1) * TABGAP + 30
  const H = lines * sysH + 6
  const staffTop = CH + ABOVE + VOLTA
  const yB = staffTop + STAFF
  const ys = (step: number) => yB - (step - 18) * 5
  const sysY = (bar: number) => Math.floor(bar / bpl) * sysH
  const barX = (bar: number) => leftW + (bar % bpl) * barW
  const xOf = (t: number) => {
    const bar = Math.min(song.bars - 1, Math.floor(t / BT))
    return barX(bar) + PADL + ((t - bar * BT) / BT) * (barW - PADL - PADR)
  }
  const yOfT = (t: number) => sysY(Math.min(song.bars - 1, Math.floor(t / BT)))
  const tabY = (str: number) => tabTop + (lowTop ? str : S - 1 - str) * TABGAP

  // a long piece: the line the cursor is on stays in view, between the tools and the neck
  const curLine = Math.floor(Math.min(song.bars - 1, Math.floor(cursor / BT)) / bpl)
  const firstLook = useRef(true)
  useEffect(() => {
    const el = wrap.current
    // not when the page opens: only when the cursor goes to another line
    if (firstLook.current) return void (firstLook.current = false)
    if (!el) return
    const top = el.getBoundingClientRect().top + curLine * sysH
    const lo = p.insets.top + 8
    const hi = window.innerHeight - p.insets.bottom - 8
    if (top < lo) window.scrollBy({ top: top - lo, behavior: 'smooth' })
    else if (top + sysH > hi) window.scrollBy({ top: Math.min(top - lo, top + sysH - hi), behavior: 'smooth' })
  }, [curLine, sysH, p.insets.bottom]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── what is where ──
  const groups = useMemo(() => {
    const m = new Map<number, SNote[]>()
    for (const n of song.notes) m.set(n.t, [...(m.get(n.t) ?? []), n])
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, notes]) => ({ t, notes: notes.sort((a, b) => stepOf(a) - stepOf(b)), d: Math.min(...notes.map((n) => n.d)) }))
  }, [song.notes])

  // accidentals: shown when a note differs from the key signature, or from an earlier note of the bar on that line
  const accOf = useMemo(() => {
    const out = new Map<number, number>()
    const mem = new Map<string, number>()
    let bar = -1
    for (const g of groups) {
      const b = Math.floor(g.t / BT)
      if (b !== bar) {
        mem.clear()
        bar = b
      }
      for (const n of g.notes) {
        const k = n.n.l + '_' + n.o
        const cur = mem.get(k) ?? K.sig[n.n.l] ?? 0
        if (n.n.a !== cur) {
          out.set(n.id, n.n.a)
          mem.set(k, n.n.a)
        }
      }
    }
    return out
  }, [groups, BT, K])

  // beams: neighbours shorter than a quarter, inside one beat, one right after the other
  const beams = useMemo(() => {
    const out: number[][] = []
    let run: number[] = []
    const flush = () => {
      if (run.length > 1) out.push(run)
      run = []
    }
    groups.forEach((g, i) => {
      const prev = run.length ? groups[run[run.length - 1]] : null
      const short = g.d < 12
      const sameBeat = prev && Math.floor(prev.t / beat) === Math.floor(g.t / beat) && Math.floor(prev.t / BT) === Math.floor(g.t / BT) && prev.t + prev.d === g.t
      if (!short) return flush()
      if (!sameBeat) flush()
      run.push(i)
    })
    flush()
    return out
  }, [groups, beat, BT])
  const beamOf = new Map<number, number[]>()
  beams.forEach((b) => b.forEach((i) => beamOf.set(i, b)))

  // silences. The ones the composer wrote are drawn in ink; the gaps nobody filled are drawn in pencil.
  const written = song.rests ?? []
  const rests = useMemo(() => {
    const out: { t: number; d: number; whole?: boolean }[] = []
    // everything that takes time: the notes and the written silences
    const spans = [...groups.map((g) => ({ t: g.t, end: g.t + Math.max(...g.notes.map((n) => n.d)) })), ...written.map((r) => ({ t: r.t, end: r.t + r.d }))].sort((x, y) => x.t - y.t)
    for (let b = 0; b < song.bars; b++) {
      const from = b * BT
      const inBar = spans.filter((g) => g.t >= from && g.t < from + BT)
      // a note held over from before
      let at = from
      for (const g of spans) if (g.t < from) at = Math.max(at, Math.min(from + BT, g.end))
      if (!inBar.length && at === from) {
        out.push({ t: from, d: BT, whole: true })
        continue
      }
      const fill = (a: number, z: number) => {
        let pos = a
        while (pos < z) {
          const rel = pos - from
          const r = [24, 12, 6, 3].find((x) => x <= z - pos && rel % x === 0) ?? Math.min(3, z - pos)
          out.push({ t: pos, d: r })
          pos += r
        }
      }
      for (const g of inBar) {
        if (g.t > at) fill(at, g.t)
        at = Math.max(at, g.end)
      }
      if (at < from + BT) fill(at, from + BT)
    }
    return out
  }, [groups, written, song.bars, BT])
  /** The sign of a silence of length d at tick t. */
  const restSign = (r: { t: number; d: number; whole?: boolean }, key: string | number, fillCls: string, strokeCls: string) => {
    const oy = yOfT(r.t)
    const my = oy + staffTop + 20
    if (r.whole) {
      const cx = barX(Math.floor(r.t / BT)) + barW / 2
      return <rect key={key} className={fillCls} x={cx - 7} y={oy + staffTop + 10} width={14} height={5} />
    }
    const x = xOf(r.t) + 2
    const dotted = [36, 18, 9].includes(r.d)
    const dot = dotted ? <circle className={fillCls} cx={x + 11} cy={my - 3} r={1.9} /> : null
    if (r.d >= 48) return <g key={key}><rect className={fillCls} x={x - 6} y={oy + staffTop + 10} width={12} height={5} />{dot}</g>
    if (r.d >= 24) return <g key={key}><rect className={fillCls} x={x - 6} y={my - 5} width={12} height={5} />{dot}</g>
    if (r.d >= 12) return <g key={key}><path className={strokeCls} d={`M${x - 3},${my - 12} L${x + 3},${my - 5} L${x - 3},${my + 1} L${x + 3},${my + 7} C${x - 4},${my + 4} ${x - 5},${my + 10} ${x},${my + 13}`} />{dot}</g>
    return (
      <g key={key}>
        <circle className={fillCls} cx={x - 2} cy={my - 5} r={2.3} />
        <path className={strokeCls} d={`M${x - 2},${my - 4} Q${x + 2},${my - 3} ${x + 5},${my - 7} L${x},${my + 9}`} />
        {r.d < 6 && <circle className={fillCls} cx={x - 3.4} cy={my + 1} r={2.3} />}
        {dot}
      </g>
    )
  }

  const lent = useMemo(() => (p.romans ? borrowings(song) : new Map<number, string>()), [song.chords, song.key, !!p.romans]) // eslint-disable-line react-hooks/exhaustive-deps
  // the chord row: a symbol never runs into the next one. Each has the room up to the next symbol of its line (or the
  // line's end); one that is wider than its room is drawn narrower, at its own beat.
  const lane = useMemo(() => {
    const out = new Map<number, { text: string; w: number; squeeze: boolean; room: number }>()
    const cs = [...song.chords].sort((a, b) => a.t - b.t)
    cs.forEach((c, i) => {
      const r = parseChord(c.sym)
      const text = r.ok ? r.chord.symbol : c.sym
      const nat = text.length * 10.4 + 2
      const line = Math.floor(Math.floor(c.t / BT) / bpl)
      const nx = cs[i + 1]
      const end = nx && Math.floor(Math.floor(nx.t / BT) / bpl) === line ? xOf(nx.t) - 6 : W - 2
      const room = Math.max(18, end - (xOf(c.t) - 6) - 7)
      out.set(c.id, { text, w: Math.min(nat, room), squeeze: nat > room, room })
    })
    return out
  }, [song.chords, BT, bpl, W, barW]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── the pointer ──
  const locate = (e: PointerEvent): Hover => {
    const r = wrap.current!.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    const li = Math.max(0, Math.min(lines - 1, Math.floor(y / sysH)))
    const yy = y - li * sysH
    const col = Math.max(0, Math.min(bpl - 1, Math.floor((x - leftW) / barW)))
    const bar = Math.min(song.bars - 1, li * bpl + col)
    const frac = (x - barX(bar) - PADL) / (barW - PADL - PADR)
    const snap = (g: number) => bar * BT + Math.max(0, Math.min(BT - g, Math.round((frac * BT) / g) * g))
    if (x < leftW - 6) return null
    if (yy < CH) {
      // a chord goes over the nearest note, or on a half beat that is clear of the notes: never in the gap between two notes
      const slots = chordSlots(song, bar)
      return { zone: 'chords', t: slots.reduce((best, t) => (Math.abs(xOf(t) - x) < Math.abs(xOf(best) - x) ? t : best), slots[0] ?? bar * BT) }
    }
    if (yy < tabTop - 8) return { zone: 'staff', t: snap(grid), step: Math.max(STEP_LO, Math.min(STEP_HI, Math.round(18 + (yB - yy) / 5))) }
    return null
  }
  const noteAt = (h: Hover) => (h && h.zone === 'staff' ? song.notes.find((n) => Math.abs(n.t - h.t) < grid && stepOf(n) === h.step) : undefined)
  // the last click on a chord symbol: a second press right after it, at the same place, is a double click on that
  // chord, whatever the page did in between (the card that opened, the line that scrolled into view)
  const lastChordClick = useRef<{ t: number; at: number; x: number; y: number } | null>(null)
  const onDown = (e: PointerEvent) => {
    const lc = lastChordClick.current
    if (lc && !p.writing && performance.now() - lc.at < 500 && Math.hypot(e.clientX - lc.x, e.clientY - lc.y) < 14 && song.chords.some((c) => c.t === lc.t)) {
      lastChordClick.current = null
      e.preventDefault()
      p.onChordSel([])
      return p.onChordEdit({ t: lc.t })
    }
    if (e.button !== 0 || (e.target as HTMLElement).tagName === 'INPUT') return
    // the row of the bar numbers: a click chooses the bar, Shift+click takes every bar up to it.
    // Not with the pencil: then the page is only for writing notes, and a click up there writes a high note.
    if (!p.writing) {
      const r = wrap.current!.getBoundingClientRect()
      const li = Math.floor((e.clientY - r.top) / sysH)
      const yy = e.clientY - r.top - li * sysH
      const col = Math.floor((e.clientX - r.left - leftW) / barW)
      const bar = li * bpl + col
      const onNumbers = yy >= staffTop - 24 && yy <= staffTop - 1
      // with Ctrl or Shift held, a click anywhere on the bar (not on its chord symbols) chooses it too
      const held = (e.ctrlKey || e.metaKey || e.shiftKey) && !p.writing && yy >= CH
      if ((onNumbers || held) && li >= 0 && li < lines && col >= 0 && col < bpl && bar < song.bars) {
        if ((e.shiftKey || e.ctrlKey || e.metaKey) && p.barSel) return p.onBarSel({ a: Math.min(p.barSel.a, bar), b: Math.max(p.barSel.b, bar) })
        if (p.barSel && p.barSel.a === bar && p.barSel.b === bar) return p.onBarSel(null)
        p.onCursor(bar * BT)
        return p.onBarSel({ a: bar, b: bar })
      }
    }
    const h = locate(e)
    if (!h) {
      const r = wrap.current!.getBoundingClientRect()
      const x = e.clientX - r.left
      const li = Math.max(0, Math.min(lines - 1, Math.floor((e.clientY - r.top) / sysH)))
      const bar = Math.min(song.bars - 1, li * bpl + Math.max(0, Math.min(bpl - 1, Math.floor((x - leftW) / barW))))
      const frac = (x - barX(bar) - PADL) / (barW - PADL - PADR)
      p.onCursor(bar * BT + Math.max(0, Math.min(BT - 3, Math.round((frac * BT) / 3) * 3)))
      return
    }
    if (h.zone === 'chords') {
      // with the pencil in hand the chord row does nothing: no card, no new chord (K still writes one at the cursor)
      if (p.writing) return
      // the chord symbol under the pointer: the last one of the bar that starts at or before it, when the click is on its text
      const bar = Math.floor(h.t / BT)
      const x = e.clientX - wrap.current!.getBoundingClientRect().left
      const hit = song.chords.filter((c) => Math.floor(c.t / BT) === bar && xOf(c.t) - 10 <= x).sort((a, b) => b.t - a.t)[0]
      const onText = hit && x <= xOf(hit.t) + (lane.get(hit.id)?.w ?? hit.sym.length * 11) + 4
      if ((e.ctrlKey || e.metaKey || e.shiftKey) && hit) {
        if (e.shiftKey && p.chordSel.length) {
          const last = song.chords.find((c) => c.id === p.chordSel[p.chordSel.length - 1])
          const lo = Math.min(last?.t ?? hit.t, hit.t)
          const hi2 = Math.max(last?.t ?? hit.t, hit.t)
          return p.onChordSel(song.chords.filter((c) => c.t >= lo && c.t <= hi2).map((c) => c.id))
        }
        return p.onChordSel(p.chordSel.includes(hit.id) ? p.chordSel.filter((i) => i !== hit.id) : [...p.chordSel, hit.id])
      }
      // on a chord symbol: one click chooses it (its card opens), a double click types over it
      if (onText) {
        if (e.detail >= 2) {
          e.preventDefault()
          p.onChordSel([])
          return p.onChordEdit({ t: hit.t })
        }
        lastChordClick.current = { t: hit.t, at: performance.now(), x: e.clientX, y: e.clientY }
        p.onCursor(hit.t)
        return p.onChordSel([hit.id])
      }
      // on the empty lane: close the card if one is open, else write a new chord there
      if (p.chordSel.length) return p.onChordSel([])
      // the press must not take the focus back from the box that opens to type the chord in
      e.preventDefault()
      return p.onChordEdit({ t: h.t })
    }
    if (!(p.resting && p.writing)) {
      const x0 = e.clientX - wrap.current!.getBoundingClientRect().left
      const rs = written.find((r) => Math.floor(r.t / BT) === Math.floor(h.t / BT) && Math.abs(xOf(r.t) + 2 - x0) < 11 && h.step >= 17 && h.step <= 27)
      if (rs && !noteAt(h)) return p.onSelect(rs.id, rs.t)
    }
    const hit = p.resting && p.writing ? undefined : noteAt(h)
    if (hit) {
      p.onSelect(hit.id, hit.t)
      p.onDragStart()
      drag.current = { id: hit.id, step: stepOf(hit) }
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      return
    }
    // the pencil writes; the arrow only moves the cursor (a double click writes with either)
    if (p.writing || e.detail >= 2) p.onPlace(h.t, h.step, e.shiftKey)
    else p.onCursor(h.t)
  }
  const onMove = (e: PointerEvent) => {
    const h = locate(e)

    const d = drag.current
    if (d) {
      if (h && h.zone === 'staff' && h.step !== d.step) {
        d.step = h.step
        p.onDragPitch(d.id, h.step)
      }
      return
    }
    if (JSON.stringify(h) !== JSON.stringify(hover)) setHover(h)
  }
  const onUp = () => (drag.current = null)

  // ── drawing ──
  const stemUp = (steps: number[]) => steps.reduce((a, b) => a + b, 0) / steps.length < 22
  const ledger = (x: number, oy: number, step: number, key: string) => {
    const out = []
    for (let d = 16; d >= step; d -= 2) out.push(<line key={key + d} className={s.ledger} x1={x - 9} x2={x + 9} y1={oy + ys(d)} y2={oy + ys(d)} />)
    for (let d = 28; d <= step; d += 2) out.push(<line key={key + d} className={s.ledger} x1={x - 9} x2={x + 9} y1={oy + ys(d)} y2={oy + ys(d)} />)
    return out
  }
  const accidental = (a: number, x: number, y: number) => (
    <text className={s.acc} x={x} y={y + 5} textAnchor="middle">
      {a === 1 ? '♯' : a === -1 ? '♭' : a === 0 ? '♮' : a === 2 ? '𝄪' : '𝄫'}
    </text>
  )
  const cursorBar = Math.min(song.bars - 1, Math.floor(cursor / BT))
  const curStep = arr.steps.filter((st) => st.t <= cursor).pop()
  const nowIds = new Set(p.playing && curStep ? curStep.notes.map((n) => n.noteId) : [])

  const edit = p.chordEdit
  const editing = edit ? song.chords.find((c) => c.t === edit.t) : undefined

  return (
    <div ref={wrap} className={`${s.scoreWrap} ${p.writing ? s.writing : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => !drag.current && setHover(null)}>
      <svg className={`score ${s.score}`} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${song.title}: ${song.bars} bars in ${song.ts[0]}/${song.ts[1]}`}>
        {/* the systems */}
        {Array.from({ length: lines }, (_, li) => {
          const oy = li * sysH
          const xEnd = leftW + Math.min(bpl, song.bars - li * bpl) * barW
          const fy = oy + staffTop + 10
          return (
            <g key={li}>
              <rect className={s.lane} x={leftW} y={oy + 4} width={xEnd - leftW} height={CH - 8} rx={6} />
              {[0, 1, 2, 3, 4].map((i) => (
                <line key={i} className={s.line} x1={4} x2={xEnd} y1={oy + staffTop + i * 10} y2={oy + staffTop + i * 10} />
              ))}
              <line className={s.line} x1={4} x2={4} y1={oy + staffTop} y2={oy + yB} />
              <path className={s.clef} d={`M9,${fy} C8,${fy - 12} 26,${fy - 15} 27,${fy + 2} C28,${fy + 14} 18,${fy + 22} 6,${fy + 29}`} />
              <circle className={s.fill} cx={10} cy={fy} r={3.4} />
              <circle className={s.fill} cx={33} cy={fy - 5} r={1.9} />
              <circle className={s.fill} cx={33} cy={fy + 5} r={1.9} />
              {sigOrd.map((l, i) => (
                <g key={l}>{accidental(sharp ? 1 : -1, 49 + i * 9, oy + ys((sharp ? SHARP_POS : FLAT_POS)[l]))}</g>
              ))}
              {li === 0 && (
                <>
                  <text className={s.tsig} x={leftW - 22} y={oy + staffTop + 19} textAnchor="middle">
                    {song.ts[0]}
                  </text>
                  <text className={s.tsig} x={leftW - 22} y={oy + staffTop + 39} textAnchor="middle">
                    {song.ts[1]}
                  </text>
                </>
              )}
              {/* the tab the arranger chose */}
              {Array.from({ length: S }, (_, k) => (
                <line key={k} className={s.tabLine} x1={4} x2={xEnd} y1={oy + tabTop + k * TABGAP} y2={oy + tabTop + k * TABGAP} />
              ))}
              {Array.from({ length: S }, (_, str) => (
                <text key={str} className={s.tabName} x={12} y={oy + tabY(str) + 3.5} textAnchor="middle">
                  {INST.names[str]}
                </text>
              ))}
            </g>
          )
        })}

        {/* the chosen bars: a wash over them */}
        {p.barSel &&
          Array.from({ length: p.barSel.b - p.barSel.a + 1 }, (_, k) => p.barSel!.a + k)
            .filter((b) => b < song.bars)
            .map((b) => <rect key={'bs' + b} className={s.barSel} x={barX(b) + 1} y={sysY(b) + staffTop - 24} width={barW - 2} height={tabTop - staffTop + 24 + (S - 1) * TABGAP + 8} rx={6} />)}

        {/* bars: lines, numbers, the beats */}
        {Array.from({ length: song.bars }, (_, b) => {
          const x = barX(b)
          const oy = sysY(b)
          const last = b === song.bars - 1
          return (
            <g key={b}>
              {b % bpl === 0 && <line className={s.barline} x1={x} x2={x} y1={oy + staffTop} y2={oy + yB} />}
              <line className={s.barline} x1={x + barW} x2={x + barW} y1={oy + staffTop} y2={oy + yB} />
              <line className={s.tabLine} x1={x + barW} x2={x + barW} y1={oy + tabTop} y2={oy + tabTop + (S - 1) * TABGAP} />
              {song.reps?.open.includes(b) && (
                <g className={s.repeat}>
                  <title>Repeat from here</title>
                  <rect x={x - 0.5} y={oy + staffTop} width={3.4} height={STAFF} />
                  <line x1={x + 6.5} x2={x + 6.5} y1={oy + staffTop} y2={oy + yB} />
                  <circle cx={x + 11} cy={oy + staffTop + 15} r={2.1} />
                  <circle cx={x + 11} cy={oy + staffTop + 25} r={2.1} />
                </g>
              )}
              {song.reps?.close.includes(b) && (
                <g className={s.repeat}>
                  <title>Go back to the repeat sign (or to the start) and play it once more</title>
                  <rect x={x + barW - 2.9} y={oy + staffTop} width={3.4} height={STAFF} />
                  <line x1={x + barW - 6.5} x2={x + barW - 6.5} y1={oy + staffTop} y2={oy + yB} />
                  <circle cx={x + barW - 11} cy={oy + staffTop + 15} r={2.1} />
                  <circle cx={x + barW - 11} cy={oy + staffTop + 25} r={2.1} />
                </g>
              )}
              {[1, 2].map((n) => {
                const list = (n === 1 ? song.reps?.e1 : song.reps?.e2) ?? []
                if (!list.includes(b)) return null
                // one bracket over the bars of the ending: it starts (with its number) at its first bar or at a new line
                const start = !list.includes(b - 1) || b % bpl === 0
                const end = !list.includes(b + 1)
                // under the analysis marks, just over the bar numbers
                const y = oy + staffTop - 33
                return (
                  <g key={'e' + n} className={s.volta}>
                    <title>{n === 1 ? '1st ending: played the first time, then back to the repeat sign' : '2nd ending: played the second time instead of the 1st'}</title>
                    <line x1={x + (start ? 2 : 0)} x2={x + barW - (end ? 4 : 0)} y1={y} y2={y} />
                    {start && <line x1={x + 2} x2={x + 2} y1={y} y2={y + 13} />}
                    {end && n === 1 && <line x1={x + barW - 4} x2={x + barW - 4} y1={y} y2={y + 16} />}
                    {start && (
                      <text x={x + 6} y={y + 11}>
                        {n}.
                      </text>
                    )}
                  </g>
                )
              })}
              {last && !song.reps?.close.includes(b) && <line className={s.barEnd} x1={x + barW - 4} x2={x + barW - 4} y1={oy + staffTop} y2={oy + yB} />}
              <g className={`${s.barPill} ${p.barSel && b >= p.barSel.a && b <= p.barSel.b ? s.barPillOn : ''}`}>
                <title>Bar {b + 1}: click to choose it. Ctrl+click or Shift+click another bar to take every bar between.</title>
                <rect x={x + 2} y={oy + staffTop - 19} width={String(b + 1).length * 6 + 9} height={15} rx={5} />
                <text className={s.barNum} x={x + 6.5} y={oy + staffTop - 8}>
                  {b + 1}
                </text>
              </g>
              {Array.from({ length: Math.round(BT / beat) }, (_, k) => (
                <line key={k} className={s.beatTick} x1={xOf(b * BT + k * beat)} x2={xOf(b * BT + k * beat)} y1={oy + yB + 3} y2={oy + yB + 8} />
              ))}
            </g>
          )
        })}

        {/* one more bar: a plus after the last bar line, always there when the line has room */}
        {song.bars < 64 && song.bars % bpl !== 0 && (
          <g
            className={s.endPlus}
            role="button"
            aria-label="Add a bar at the end"
            onPointerDown={(e) => {
              e.stopPropagation()
              p.onBarInsert(song.bars)
            }}
          >
            <title>Add a bar at the end</title>
            <rect x={barX(song.bars - 1) + barW + 10} y={sysY(song.bars - 1) + staffTop + 4} width={66} height={32} rx={9} />
            <text x={barX(song.bars - 1) + barW + 43} y={sysY(song.bars - 1) + staffTop + 25} textAnchor="middle">
              ＋ bar
            </text>
          </g>
        )}

        {/* the cursor: where the neck below is looking */}
        <rect className={`${s.cursor} ${p.playing ? s.cursorPlay : ''}`} x={xOf(cursor) - 11} y={sysY(cursorBar) + 6} width={22} height={sysH - 14} rx={8} />

        {/* chord symbols */}
        {song.chords
          .filter((c) => p.chordSel.includes(c.id))
          .map((c) => (
            <rect key={'s' + c.id} className={s.csymSel} x={xOf(c.t) - 10} y={yOfT(c.t) + 6} width={(lane.get(c.id)?.w ?? c.sym.length * 11) + 8} height={24} rx={7} />
          ))}
        {song.chords.map((c) => {
          const ok = parseChord(c.sym).ok
          if (edit && edit.t === c.t) return null
          const L = lane.get(c.id)
          return (
            <text key={c.id} className={`${s.csym} ${ok ? '' : s.csymBad} ${curStep?.under === c.sym && c.t <= cursor && !song.chords.some((x) => x.t > c.t && x.t <= cursor) ? s.csymNow : ''}`} x={xOf(c.t) - 6} y={yOfT(c.t) + 25} {...(L?.squeeze ? { textLength: L.w, lengthAdjust: 'spacingAndGlyphs' as const } : {})}>
              <title>{L?.text}</title>
              {L?.text ?? c.sym}
            </text>
          )
        })}
        {p.romans &&
          song.chords.map((c) =>
            p.romans!.get(c.id) && !(edit && edit.t === c.t) ? (
              <text key={'r' + c.id} className={s.roman} x={xOf(c.t) - 6} y={yOfT(c.t) + CH + 9} {...(p.romans!.get(c.id)!.length * 5.6 > (lane.get(c.id)?.room ?? 999) ? { textLength: lane.get(c.id)!.room, lengthAdjust: 'spacingAndGlyphs' as const } : {})}>
                {lent.has(c.id) && <title>{lent.get(c.id)}</title>}
                {p.romans!.get(c.id)}
              </text>
            ) : null,
          )}
        {/* the analysis: a bracket under a ii and its V, an arrow from a dominant to where it resolves (dashed for a tritone substitute) */}
        {p.romans && (
          <g className={s.rel} pointerEvents="none">
            <defs>
              <marker id="rel-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M0 0.5 L8 4 L0 7.5 z" />
              </marker>
            </defs>
            {p.relations.map((rel, i) => {
              if (rel.ids) {
                // a line over the chord row, from the first chord of the chain to the last, with a tick at every chord
                const ms = (rel.ids ?? []).map((id) => song.chords.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c)
                if (ms.length < 3) return null
                const lineEnd = leftW + bpl * barW - 4
                const segs: string[] = []
                ms.forEach((m, j) => {
                  const y = yOfT(m.t) + (rel.kind === 'cycle' ? 3 : 1)
                  const x = xOf(m.t) - 4
                  segs.push(`M${x} ${y + 5} v-5`)
                  const nx = ms[j + 1]
                  if (!nx) return
                  if (yOfT(nx.t) === yOfT(m.t)) segs.push(`M${x} ${y} H${xOf(nx.t) - 4}`)
                  else segs.push(`M${x} ${y} H${lineEnd}`, `M${leftW + 2} ${yOfT(nx.t) + 3} H${xOf(nx.t) - 4}`)
                })
                const end = ms[ms.length - 1]
                return (
                  <g key={i} className={s.relCycle}>
                    <title>{`${rel.say ?? RELATION_SAYS[rel.kind]} (${ms.length} chords)`}</title>
                    <path d={segs.join(' ')} />
                    <text x={xOf(ms[0].t) + 2} y={yOfT(ms[0].t) + 6}>
                      {rel.label ?? '5ths'}
                    </text>
                    <path className={s.relCycleHead} d={`M${xOf(end.t) - 8} ${yOfT(end.t) + 5.5} l4 5 l4 -5 z`} />
                  </g>
                )
              }
              const a = song.chords.find((c) => c.id === rel.from)
              const b = song.chords.find((c) => c.id === rel.to)
              if (!a || !b) return null
              const dashed = rel.kind === 'sub' || rel.kind === 'iiSub'
              const dotted = rel.kind === 'backdoor' || rel.kind === 'deceptive' || rel.kind === 'dim' || rel.kind === 'plagal'
              const bracket = rel.kind === 'iiV' || rel.kind === 'iiSub'
              const ya = yOfT(a.t) + CH + 14
              const yb = yOfT(b.t) + CH + 14
              const xa = xOf(a.t) + (bracket ? 2 : 14)
              const xb = xOf(b.t) + (bracket ? 8 : -2)
              const same = ya === yb
              const lineEnd = leftW + bpl * barW - 4
              const cls = `${bracket ? s.relBracket : s.relArrow} ${dashed ? s.relDashed : ''} ${dotted ? s.relDotted : ''}`
              const title = RELATION_SAYS[rel.kind]
              if (bracket)
                return same ? (
                  <path key={i} className={cls} d={`M${xa} ${ya} v5 H${xb} v-5`}>
                    <title>{title}</title>
                  </path>
                ) : (
                  <g key={i}>
                    <path className={cls} d={`M${xa} ${ya} v5 H${lineEnd}`} />
                    <path className={cls} d={`M${leftW + 2} ${yb + 5} H${xb} v-5`} />
                  </g>
                )
              return same ? (
                <path key={i} className={cls} markerEnd="url(#rel-head)" d={`M${xa} ${ya + 1} Q${(xa + xb) / 2} ${ya + 13} ${xb} ${yb + 2}`}>
                  <title>{title}</title>
                </path>
              ) : (
                <g key={i}>
                  <path className={cls} d={`M${xa} ${ya + 1} Q${(xa + lineEnd) / 2} ${ya + 11} ${lineEnd} ${ya + 8}`} />
                  <path className={cls} markerEnd="url(#rel-head)" d={`M${leftW + 2} ${yb + 8} Q${(leftW + xb) / 2} ${yb + 9} ${xb} ${yb + 2}`} />
                </g>
              )
            })}
          </g>
        )}
        {/* where a click in the chord row would write: a pointer on the row, and what it points at (a note, or a beat) lit up */}
        {!p.writing &&
          hover?.zone === 'chords' &&
          !edit &&
          !p.chordSel.length &&
          !song.chords.some((c) => c.t === hover.t) &&
          (() => {
            const x = xOf(hover.t)
            const oy = yOfT(hover.t)
            const heads = song.notes.filter((n) => n.t === hover.t)
            const top = heads.length ? Math.min(...heads.map((n) => oy + ys(stepOf(n)))) : oy + yB
            const k = Math.round((hover.t % BT) / beat) + 1
            const onBeat = (hover.t % BT) % beat === 0
            const say = heads.length ? `a chord over ${heads.length > 1 ? 'these notes' : noteName(heads[heads.length - 1])}` : `a chord on beat ${k}`
            return (
              <g className={s.chordPoint} pointerEvents="none">
                <title>Click to write {say}</title>
                <path className={s.chordPointHead} d={`M${x - 7} ${oy + 6} h14 l-7 10 z`} />
                <line x1={x} x2={x} y1={oy + 17} y2={heads.length ? top - 11 : oy + yB + 2} />
                {heads.length ? heads.map((n) => <circle key={n.id} className={s.chordPointRing} cx={x} cy={oy + ys(stepOf(n))} r={9.5} />) : <line className={s.chordPointBeat} x1={x} x2={x} y1={oy + yB + 2} y2={oy + yB + 11} />}
                <text x={x + 11} y={oy + 17}>
                  ＋ {heads.length ? 'chord here' : onBeat ? `chord on beat ${k}` : 'chord here'}
                </text>
              </g>
            )
          })()}

        {/* silences: the gaps in pencil, the written ones in ink */}
        {rests.map((r, i) => restSign(r, 'a' + i, s.rest, s.restStroke))}
        {written.map((r) => (
          <g key={'w' + r.id} className={r.id === sel ? s.restSel : ''}>
            <title>A written silence: click to choose it, Delete to take it out</title>
            {r.id === sel && <rect className={s.halo} x={xOf(r.t) - 9} y={yOfT(r.t) + staffTop - 4} width={22} height={STAFF + 8} rx={7} />}
            {restSign(r, 'r' + r.id, s.restInk, s.restInkStroke)}
          </g>
        ))}

        {/* ties and slurs: a curve from a note to the one right after it */}
        {song.notes.map((n) => {
          const to = tieTarget(song, n)
          if (!to) return null
          const under = stemUp([stepOf(n)])
          const dy = under ? 8 : -8
          const x1 = xOf(n.t) + 6
          const y1 = yOfT(n.t) + ys(stepOf(n)) + dy
          const x2 = xOf(to.t) - 6
          const y2 = yOfT(to.t) + ys(stepOf(to)) + dy
          const arc = (ax: number, ay: number, bx: number, by: number) => `M${ax},${ay} Q${(ax + bx) / 2},${(ay + by) / 2 + dy * 1.5} ${bx},${by}`
          // over a line break the curve is drawn in two halves
          const d = yOfT(n.t) === yOfT(to.t) ? arc(x1, y1, x2, y2) : `${arc(x1, y1, W - 3, y1)} ${arc(leftW - 2, y2, x2, y2)}`
          return <path key={'tie' + n.id} className={s.tie} d={d} />
        })}

        {/* notes */}
        {groups.map((g, gi) => {
          const oy = yOfT(g.t)
          const x = xOf(g.t)
          const sh = shapeOf(g.d)
          const beam = beamOf.get(gi)
          const steps = g.notes.map(stepOf)
          const up = beam ? stemUp(beam.flatMap((i) => groups[i].notes.map(stepOf))) : stemUp(steps)
          const headYs = steps.map((st) => oy + ys(st))
          let end = up ? Math.min(...headYs) - 31 : Math.max(...headYs) + 31
          if (beam) {
            const all = beam.flatMap((i) => groups[i].notes.map((n) => yOfT(groups[i].t) + ys(stepOf(n))))
            end = up ? Math.min(...all) - 31 : Math.max(...all) + 31
          }
          const sx = up ? x + 5.4 : x - 5.4
          const filled = sh.base < 24
          const first = beam && beam[0] === gi
          return (
            <g key={g.t}>
              {g.notes.map((n) => {
                const st = stepOf(n)
                const y = oy + ys(st)
                const acc = accOf.get(n.id)
                const where = arr.where.get(n.id)
                return (
                  <g key={n.id} className={`${s.note} ${n.id === sel ? s.noteSel : ''} ${nowIds.has(n.id) ? s.noteNow : ''}`}>
                    <title>{noteName(n)}</title>
                    {ledger(x, oy, st, 'l' + n.id)}
                    {acc != null && accidental(acc, x - 14, y)}
                    {n.id === sel && <circle className={s.halo} cx={x} cy={y} r={12} />}
                    <ellipse className={filled ? s.headFull : s.headOpen} cx={x} cy={y} rx={sh.base >= 48 ? 6.9 : 5.8} ry={4.3} transform={`rotate(-22 ${x} ${y})`} />
                    {sh.dot && <circle className={s.fill} cx={x + 10} cy={st % 2 === 0 ? y - 4 : y} r={1.9} />}
                    {where ? (
                      <text className={s.tabNum} x={x} y={oy + tabY(where.str) + 4} textAnchor="middle">
                        {where.fret}
                      </text>
                    ) : (
                      <text className={s.tabLost} x={x} y={oy + tabTop + ((S - 1) * TABGAP) / 2 + 4} textAnchor="middle">
                        ?
                      </text>
                    )}
                  </g>
                )
              })}
              {sh.base < 48 && <line className={s.stem} x1={sx} x2={sx} y1={(up ? Math.max(...headYs) : Math.min(...headYs)) + (up ? -1 : 1)} y2={end} />}
              {sh.trip && (
                <text className={s.trip} x={x} y={up ? end - 4 : end + 12} textAnchor="middle">
                  3
                </text>
              )}
              {!beam && sh.base < 12 && (
                <>
                  <path className={s.flag} d={`M${sx},${end} C${sx + 1},${end + (up ? 7 : -7)} ${sx + 9},${end + (up ? 9 : -9)} ${sx + 7},${end + (up ? 20 : -20)}`} />
                  {sh.base <= 3 && <path className={s.flag} d={`M${sx},${end + (up ? 7 : -7)} C${sx + 1},${end + (up ? 14 : -14)} ${sx + 9},${end + (up ? 16 : -16)} ${sx + 7},${end + (up ? 27 : -27)}`} />}
                </>
              )}
              {beam && first && (() => {
                const xs = beam.map((i) => xOf(groups[i].t) + (up ? 5.4 : -5.4))
                const out = [<line key="b" className={s.beam} x1={xs[0]} x2={xs[xs.length - 1]} y1={end} y2={end} />]
                beam.forEach((i, k) => {
                  if (shapeOf(groups[i].d).base > 3) return
                  const y2 = end + (up ? 6 : -6)
                  const nextShort = k < beam.length - 1 && shapeOf(groups[beam[k + 1]].d).base <= 3
                  const prevShort = k > 0 && shapeOf(groups[beam[k - 1]].d).base <= 3
                  if (nextShort) out.push(<line key={'s' + i} className={s.beam} x1={xs[k]} x2={xs[k + 1]} y1={y2} y2={y2} />)
                  else if (!prevShort) out.push(<line key={'s' + i} className={s.beam} x1={xs[k]} x2={xs[k] + (k < beam.length - 1 ? 8 : -8)} y1={y2} y2={y2} />)
                })
                return out
              })()}
            </g>
          )
        })}

        {/* what the arranger adds under a chord symbol: in the tab, in pencil */}
        {arr.steps.map((st) =>
          st.notes
            .filter((n) => n.noteId == null)
            .map((n) => (
              <text key={st.t + '_' + n.str} className={s.tabFill} x={xOf(st.t)} y={yOfT(st.t) + tabY(n.str) + 4} textAnchor="middle">
                {n.fret}
              </text>
            )),
        )}

        {/* the note a click would write */}
        {p.writing && p.resting && hover?.zone === 'staff' && !drag.current && (
          <g className={s.ghost} pointerEvents="none">
            <rect className={s.restGhost} x={xOf(hover.t) - 4} y={yOfT(hover.t) + staffTop - 6} width={Math.max(10, (p.dur / BT) * (barW - PADL - PADR))} height={STAFF + 12} rx={5} />
            <text x={xOf(hover.t) + 4} y={yOfT(hover.t) + staffTop - 10}>
              rest
            </text>
          </g>
        )}
        {p.writing && !p.resting && hover?.zone === 'staff' && !drag.current && !noteAt(hover) && (
          <g className={s.ghost} pointerEvents="none">
            {/* where exactly: the line or space across its bar, and the place in time down the staff */}
            {(() => {
              const bar = Math.min(song.bars - 1, Math.floor(hover.t / BT))
              const oy = yOfT(hover.t)
              return (
                <>
                  <line className={s.guide} x1={barX(bar) + 2} x2={barX(bar) + barW - 2} y1={oy + ys(hover.step)} y2={oy + ys(hover.step)} />
                  <line className={s.guide} x1={xOf(hover.t)} x2={xOf(hover.t)} y1={oy + staffTop - 26} y2={oy + yB + 26} />
                </>
              )
            })()}
            {ledger(xOf(hover.t), yOfT(hover.t), hover.step, 'g')}
            <ellipse cx={xOf(hover.t)} cy={yOfT(hover.t) + ys(hover.step)} rx={5.8} ry={4.3} transform={`rotate(-22 ${xOf(hover.t)} ${yOfT(hover.t) + ys(hover.step)})`} />
            <text x={xOf(hover.t) + 12} y={yOfT(hover.t) + ys(hover.step) - 8}>
              {'CDEFGAB'[((hover.step % 7) + 7) % 7]}
              {Math.floor(hover.step / 7)}
            </text>
          </g>
        )}
      </svg>

      {/* the tools of the chosen bars, on the page, just over them */}
      {p.barTools && p.barSel && p.barSel.a < song.bars && (
        <div className={s.barTools} style={{ left: Math.max(0, Math.min(W - 790, barX(p.barSel.a) - 4)), top: sysY(p.barSel.a) - 27 }} onPointerDown={(e) => e.stopPropagation()}>
          {p.barTools}
        </div>
      )}

      {/* typing a chord symbol, right where it goes */}
      {edit && (
        <ChordInput
          key={edit.t}
          x={xOf(edit.t) - 8}
          y={yOfT(edit.t) + 3}
          initial={editing?.sym ?? ''}
          onDone={(sym) => {
            if (sym != null) p.onChord(edit.t, sym)
            p.onChordEdit(null)
          }}
        />
      )}
    </div>
  )
}

function ChordInput({ x, y, initial, onDone }: { x: number; y: number; initial: string; onDone: (sym: string | null) => void }) {
  const [v, setV] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const bad = v.trim() !== '' && !parseChord(v).ok
  const finish = (sym: string | null) => {
    if (done.current) return
    done.current = true
    onDone(sym)
  }
  return (
    <input
      ref={ref}
      className={`${s.chordInput} ${bad ? s.chordInputBad : ''}`}
      style={{ left: x, top: y }}
      value={v}
      size={Math.max(5, v.length + 1)}
      placeholder="chord"
      spellCheck={false}
      autoComplete="off"
      onChange={(e) => setV(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') finish(v.trim())
        else if (e.key === 'Escape') finish(null)
      }}
      onBlur={() => finish(v.trim())}
    />
  )
}
