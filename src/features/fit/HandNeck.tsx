import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fretX, handReach, tipGap, type HandSize } from '../../theory/fingering'
import { INST } from '../../theory/instrument'
import { NECK_FRETS, type Win } from './fit'
import s from './Fit.module.css'

export interface NeckDot {
  str: number
  fret: number
  label: string
  pen?: string
  root?: boolean
  finger?: number
  /** What the note is in the chord (R, 3, ♭7, 9…): a small tag over the dot. */
  degree?: string
  title?: string
  /** A finger that was already here the step before: it stays down. */
  held?: boolean
}

/** A finger going from one place to another between two steps. */
export interface NeckArrow {
  from: { str: number; fret: number }
  to: { str: number; fret: number }
  finger: number
  /** Along its own string (a guide finger): a solid arrow; else dashed. */
  slide: boolean
}

interface Props {
  win: Win
  onWin: (w: Win) => void
  /** The notes of the shape. */
  dots: NeckDot[]
  /** Every place of every chord tone: small and soft. */
  ghosts: NeckDot[]
  /** The frets of the shape when it lies outside the window. */
  target?: { from: number; to: number; shift: number } | null
  lefty: boolean
  /** The lowest string on top. */
  lowTop: boolean
  /** Strings kept silent: drawn faint, their name struck through. */
  off: number[]
  /** Click on a string's name: silence it, or let it sound again. */
  onToggleString: (str: number) => void
  /** The other way round: no window; a click puts a note on the neck (or takes it off). Fret 0 is the open string, left of the nut. */
  place?: (str: number, fret: number) => void
  /** The window only shows where the hand is: it cannot be dragged, and a click on the neck does nothing. */
  lockWin?: boolean
  /** Where the notes were a moment ago: drawn dashed, so the move is seen. */
  trail?: NeckDot[]
  /** The fingers' ways from the step before. */
  arrows?: NeckArrow[]
  hand: HandSize
}

const W = 1000
const NAME_X = 16
const OPEN_X = 44
const NUT_X = 64
const END_X = W - 10
const TOP = 46
const GAP = 30
const INLAY = [3, 5, 7, 9, 15, 17, 19, 21]
const N = NECK_FRETS

/**
 * Where the wire of fret f sits. The real neck gets narrower up to the body; drawn exactly, the top frets would be too
 * small to hold a dot. So the spacing is part real and part even: it still narrows, as the hand feels it.
 */
const wire = (f: number) => NUT_X + (END_X - NUT_X) * (0.6 * (fretX(f) / fretX(N)) + 0.4 * (f / N))
const mid = (f: number) => (f === 0 ? OPEN_X : (wire(f - 1) + wire(f)) / 2)

/** The fret space under x (1 … N). */
const fretAt = (x: number) => {
  for (let f = 1; f <= N; f++) if (x < wire(f)) return f
  return N
}

type Drag = { mode: 'move' | 'left' | 'right'; grab: number; w: Win }

/** The whole neck of the current bass, and the hand on it: a window to drag along the neck, and to widen or narrow at its edges. */
export function HandNeck({ win, onWin, dots, ghosts, target, lefty, lowTop, off, onToggleString, place, lockWin, trail = [], arrows = [], hand }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)
  const [dragging, setDragging] = useState(false)
  const [hover, setHover] = useState<{ str: number; fret: number } | null>(null)
  const S = INST.open.length
  const H = TOP + (S - 1) * GAP + 50
  const yOf = (str: number) => TOP + (lowTop ? str : S - 1 - str) * GAP
  const bottom = TOP + (S - 1) * GAP
  const X = (x: number) => (lefty ? W - x : x)
  const width = win.to - win.from

  const svgX = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    return lefty ? W - x : x
  }
  const clampMove = (from: number) => {
    const f = Math.max(1, Math.min(N - width, from))
    return { from: f, to: f + width }
  }

  const start = (mode: Drag['mode']) => (e: PointerEvent) => {
    if (lockWin) return
    e.stopPropagation()
    e.preventDefault()
    svg.current!.setPointerCapture(e.pointerId)
    drag.current = { mode, grab: fretAt(svgX(e)) - win.from, w: win }
    setDragging(true)
  }
  /** The string and the fret under the pointer (the open string left of the nut), or null off the neck. */
  const spotAt = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const y = ((e.clientY - r.top) / r.height) * H
    const x = svgX(e)
    let str = -1
    let best = GAP / 2
    for (let k = 0; k < S; k++) if (Math.abs(yOf(k) - y) <= best) (best = Math.abs(yOf(k) - y)), (str = k)
    if (str < 0 || x < OPEN_X - 14 || x > END_X) return null
    return { str, fret: x < NUT_X - 2 ? 0 : fretAt(x) }
  }
  const onDown = (e: PointerEvent) => {
    if (lockWin) return
    if (place) {
      const at = e.button === 0 ? spotAt(e) : null
      if (at && !off.includes(at.str)) place(at.str, at.fret)
      return
    }
    // a press on the neck outside the window brings the hand there (centred), and keeps dragging it
    if (e.button !== 0) return
    const f = fretAt(svgX(e))
    const next = clampMove(f - Math.floor(width / 2))
    onWin(next)
    svg.current!.setPointerCapture(e.pointerId)
    drag.current = { mode: 'move', grab: f - next.from, w: next }
    setDragging(true)
  }
  const onMove = (e: PointerEvent) => {
    if (place) {
      const at = spotAt(e)
      if (at?.str !== hover?.str || at?.fret !== hover?.fret) setHover(at && !off.includes(at.str) ? at : null)
      return
    }
    const d = drag.current
    if (!d) return
    const f = fretAt(svgX(e))
    let next: Win
    if (d.mode === 'move') next = clampMove(f - d.grab)
    else if (d.mode === 'left') next = { from: Math.max(1, Math.min(d.w.to, f)), to: d.w.to }
    else next = { from: d.w.from, to: Math.min(N, Math.max(d.w.from, f)) }
    if (next.from !== win.from || next.to !== win.to) onWin(next)
  }
  const onUp = () => {
    drag.current = null
    setDragging(false)
  }
  const onKey = (e: KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const d = lefty ? -dir : dir
    if (d) {
      e.preventDefault()
      if (e.shiftKey) onWin({ from: win.from, to: Math.min(N, Math.max(win.from, win.to + d)) })
      else onWin(clampMove(win.from + d))
    } else if (e.key === 'Home') {
      e.preventDefault()
      onWin(clampMove(1))
    } else if (e.key === 'End') {
      e.preventDefault()
      onWin(clampMove(N))
    }
  }

  // how the window compares with the hand
  const mm = tipGap(win.from, win.to)
  const r = mm / handReach(hand)
  const fit = win.from === win.to || r <= 0.85 ? 'easy' : r <= 1 ? 'stretch' : 'wide'

  const x0 = wire(win.from - 1)
  const x1 = wire(win.to)
  const wy0 = TOP - 18
  const wy1 = bottom + 18
  const left = Math.min(X(x0), X(x1))
  const right = Math.max(X(x0), X(x1))
  const label = win.from === win.to ? `fret ${win.from}` : `frets ${win.from}–${win.to}`

  return (
    <svg
      ref={svg}
      className={`score ${s.neck} ${dragging ? s.dragging : ''} ${lockWin ? s.neckLocked : ''}`}
      viewBox={`0 0 ${W} ${H}`}
      role="group"
      aria-label="The neck and the hand window"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={() => setHover(null)}
    >
      {/* the wood */}
      <rect className={s.board} x={Math.min(X(NUT_X), X(END_X))} y={TOP - 14} width={END_X - NUT_X} height={(S - 1) * GAP + 28} rx={4} />
      {INLAY.map((f) => (
        <circle key={f} className={s.inlay} cx={X(mid(f))} cy={TOP + ((S - 1) * GAP) / 2} r={5} />
      ))}
      {[12, 24].map((f) => (
        <g key={f}>
          <circle className={s.inlay} cx={X(mid(f))} cy={TOP + ((S - 1) * GAP) / 2 - GAP} r={5} />
          <circle className={s.inlay} cx={X(mid(f))} cy={TOP + ((S - 1) * GAP) / 2 + GAP} r={5} />
        </g>
      ))}
      {place && <text className={s.openTag} x={X(OPEN_X)} y={TOP - 22} textAnchor="middle">open</text>}
      <line className={s.nut} x1={X(NUT_X)} x2={X(NUT_X)} y1={TOP - 14} y2={bottom + 14} />
      {Array.from({ length: N }, (_, i) => i + 1).map((f) => (
        <line key={f} className={s.wire} x1={X(wire(f))} x2={X(wire(f))} y1={TOP - 14} y2={bottom + 14} />
      ))}
      {Array.from({ length: S }, (_, str) => (
        <g key={str} className={off.includes(str) ? s.strOff : ''}>
          <line className={s.str} style={{ strokeWidth: 0.9 + (S - 1 - str) * 0.35 }} x1={X(NUT_X - 6)} x2={X(END_X)} y1={yOf(str)} y2={yOf(str)} />
          <g
            className={s.sToggle}
            role="switch"
            tabIndex={0}
            aria-checked={!off.includes(str)}
            aria-label={`${INST.names[str]} string: ${off.includes(str) ? 'silent, click to let it sound' : 'may sound, click to keep it silent'}`}
            onPointerDown={(e) => {
              e.stopPropagation()
              onToggleString(str)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onToggleString(str)
              }
            }}
          >
            <title>{off.includes(str) ? 'Silent: click to let this string sound' : 'Click to keep this string silent'}</title>
            <rect x={X(NAME_X) - 13} y={yOf(str) - 11} width={26} height={22} rx={6} />
            <text className={s.sname} x={X(NAME_X)} y={yOf(str) + 4} textAnchor="middle">
              {INST.names[str]}
            </text>
            {off.includes(str) && <line className={s.sStrike} x1={X(NAME_X) - 9} x2={X(NAME_X) + 9} y1={yOf(str) + 6} y2={yOf(str) - 6} />}
          </g>
        </g>
      ))}
      {Array.from({ length: N }, (_, i) => i + 1).map((f) => (
        <text key={f} className={`${s.fnum} ${!place && f >= win.from && f <= win.to ? s.fnumOn : ''}`} x={X(mid(f))} y={H - 8} textAnchor="middle">
          {f}
        </text>
      ))}

      {/* where the shape is, when the hand must move to it */}
      {target && !place && (
        <g className={s.target} pointerEvents="none">
          <rect x={Math.min(X(wire(Math.max(1, target.from) - 1)), X(wire(target.to))) + 2} y={wy0 + 4} width={wire(target.to) - wire(Math.max(1, target.from) - 1) - 4} height={wy1 - wy0 - 8} rx={9} />
          {(() => {
            const a = X((x0 + x1) / 2)
            const b = X((wire(Math.max(1, target.from) - 1) + wire(target.to)) / 2)
            const y = H - 26
            const dir = b > a ? 1 : -1
            return (
              <>
                <path d={`M${a} ${y} L${b - dir * 6} ${y}`} />
                <path className={s.arrowHead} d={`M${b} ${y} l${-dir * 8} -5 l0 10 Z`} />
              </>
            )
          })()}
        </g>
      )}

      {/* the hand window */}
      {!place && (
      <g
        className={`${s.win} ${s['win_' + fit]} ${lockWin ? s.winLocked : ''}`}
        tabIndex={lockWin ? -1 : 0}
        role="slider"
        aria-label="Hand window: arrows move it, shift and arrows change its width"
        aria-valuemin={1}
        aria-valuemax={N}
        aria-valuenow={win.from}
        aria-valuetext={label}
        onKeyDown={onKey}
      >
        <rect className={s.winBody} x={left} y={wy0} width={right - left} height={wy1 - wy0} rx={12} onPointerDown={start('move')} />
        <g className={s.winTag} pointerEvents="none">
          <rect x={(left + right) / 2 - 44} y={wy0 - 22} width={88} height={20} rx={10} />
          <text x={(left + right) / 2} y={wy0 - 8} textAnchor="middle">
            {label}
          </text>
        </g>
        {!lockWin && (['left', 'right'] as const).map((side) => {
          // the handle at the nut side is "left" in the model whatever the drawing's direction
          const hx = side === 'left' ? X(x0 - 7) : X(x1 + 7)
          return (
            <g key={side} className={s.handle} onPointerDown={start(side)}>
              <rect x={hx - 7} y={(wy0 + wy1) / 2 - 22} width={14} height={44} rx={7} />
              <line x1={hx - 2} x2={hx - 2} y1={(wy0 + wy1) / 2 - 9} y2={(wy0 + wy1) / 2 + 9} />
              <line x1={hx + 2} x2={hx + 2} y1={(wy0 + wy1) / 2 - 9} y2={(wy0 + wy1) / 2 + 9} />
            </g>
          )
        })}
      </g>
      )}

      {/* where a click would put a note */}
      {place && hover && !dots.some((d) => d.str === hover.str && d.fret === hover.fret) && (
        <circle className={s.hoverDot} cx={X(mid(hover.fret))} cy={yOf(hover.str)} r={11.5} pointerEvents="none" />
      )}

      {/* every chord tone, soft */}
      <g pointerEvents="none">
        {ghosts.map((d, i) => {
          const inWin = d.fret >= win.from && d.fret <= win.to
          return (
            <g key={i} className={`${s.ghost} ${d.pen ?? ''} ${inWin ? s.ghostIn : ''} ${d.root ? s.ghostRoot : ''}`}>
              <rect x={X(mid(d.fret)) - 8} y={yOf(d.str) - 8} width={16} height={16} rx={4} />
              <text x={X(mid(d.fret))} y={yOf(d.str) + 3.2} textAnchor="middle">
                {d.label}
              </text>
            </g>
          )
        })}
      </g>

      {/* where the notes were */}
      <g pointerEvents="none">
        {trail.map((d, i) => (
          <circle key={i} className={s.trail} cx={X(mid(d.fret))} cy={yOf(d.str)} r={10} />
        ))}
      </g>

      {/* each finger's way here */}
      <g pointerEvents="none">
        <defs>
          <marker id="neck-arrow" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L8 4 L0 8 z" className={s.arrowTip} />
          </marker>
        </defs>
        {arrows.map((a, i) => {
          const x1 = X(mid(a.from.fret))
          const y1 = yOf(a.from.str)
          const x2 = X(mid(a.to.fret))
          const y2 = yOf(a.to.str)
          const d = Math.hypot(x2 - x1, y2 - y1)
          if (d < 18) return null
          const ux = (x2 - x1) / d
          const uy = (y2 - y1) / d
          return <line key={i} className={`${s.arrow} ${a.slide ? s.arrowSlide : ''}`} x1={x1 + ux * Math.min(11, d * 0.3)} y1={y1 + uy * Math.min(11, d * 0.3)} x2={x2 - ux * Math.min(15, d * 0.42)} y2={y2 - uy * Math.min(15, d * 0.42)} markerEnd="url(#neck-arrow)" />
        })}
      </g>

      {/* the shape */}
      <g pointerEvents="none">
        {dots.map((d, i) => {
          const x = X(mid(d.fret))
          const y = yOf(d.str)
          return (
            <g key={i} className={`${s.dot} ${d.pen ?? ''} ${d.root ? s.dotRoot : ''} ${d.held ? s.dotHeld : ''}`} style={{ animationDelay: `${i * 40}ms` }}>
              {d.title && <title>{d.title}</title>}
              <circle cx={x} cy={y} r={11.5} />
              <text x={x} y={y + 4} textAnchor="middle">
                {d.label}
              </text>
              {d.degree ? (
                <g className={s.degree}>
                  <rect x={x + (lefty ? 13 : -13) - (d.degree.length > 1 ? 9.5 : 7)} y={y - 17} width={d.degree.length > 1 ? 19 : 14} height={12} rx={6} />
                  <text x={x + (lefty ? 13 : -13)} y={y - 7.6} textAnchor="middle">
                    {d.degree}
                  </text>
                </g>
              ) : null}
              {d.finger ? (
                <g className={s.finger}>
                  <circle cx={x + (lefty ? -12 : 12)} cy={y + 10} r={6.5} />
                  <text x={x + (lefty ? -12 : 12)} y={y + 13.5} textAnchor="middle">
                    {d.finger}
                  </text>
                </g>
              ) : null}
            </g>
          )
        })}
      </g>
    </svg>
  )
}

/** "4 frets, 105 mm: the hand covers it without effort": the window against the hand, in words. */
export function windowWords(win: Win, hand: HandSize): { text: string; tone: 'easy' | 'stretch' | 'wide' } {
  const mm = Math.round(tipGap(win.from, win.to))
  const reach = handReach(hand)
  const r = mm / reach
  const n = win.to - win.from + 1
  const frets = `${n} fret${n > 1 ? 's' : ''}`
  if (n === 1 || r <= 0.85) return { text: `${frets}, ${mm} mm from first to last finger: ${hand === 'large' ? 'a large' : 'your'} hand covers it without effort.`, tone: 'easy' }
  if (r <= 1) return { text: `${frets}, ${mm} mm: a full stretch for ${hand === 'large' ? 'a large' : 'an average'} hand.`, tone: 'stretch' }
  return { text: `${frets}, ${mm} mm: wider than one hand (${Math.round(reach)} mm). Any shape inside it still fits the hand on its own.`, tone: 'wide' }
}
