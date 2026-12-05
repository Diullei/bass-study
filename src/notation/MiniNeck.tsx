import { INST, REF } from '../theory/instrument'
import { Fretboard } from './Fretboard'

/**
 * A small neck with a root and one other note, `strings` apart and `frets` along (interval = 5 × strings + frets).
 * `down`: the held note is on top and the root is found below it; `frets` is then the move from the note to the root.
 * Only the frets that matter are drawn.
 *
 * It is a picture of Law 1, so it needs strings tuned in fourths: it is drawn on the current bass when that bass has
 * the strings for it, and on a B E A D G neck otherwise.
 */
export function MiniNeck({ down, strings, frets, label, className }: { down?: boolean; strings: number; frets: number; label: string; className?: string }) {
  const open = INST.open
  const N = open.length
  // the root on the E string (or the lowest one that leaves room above it); the held note on the top string
  const eStr = Math.max(0, INST.ids.indexOf('E'))
  const rootHere = down ? N - 1 - strings : Math.min(eStr, N - 1 - strings)
  const otherHere = down ? N - 1 : rootHere + strings
  const fits = rootHere >= 0 && open[Math.max(rootHere, otherHere)] - open[Math.min(rootHere, otherHere)] === 5 * strings
  const n = fits ? N : REF.open.length
  const names = fits ? INST.names : REF.ids
  const rootStr = fits ? rootHere : down ? 4 - strings : strings === 4 ? 0 : 1
  const otherStr = fits ? otherHere : down ? 4 : rootStr + strings
  const rootFret = down ? 8 + frets : 8
  const otherFret = down ? 8 : 8 + frets
  let lo = Math.min(rootFret, otherFret)
  let hi = Math.max(rootFret, otherFret)
  // at least three frets, so the picture has a shape
  if (hi - lo < 2) {
    if (hi === lo) lo -= 1
    hi += 1
  }
  return (
    <span className={className} style={className ? undefined : { display: 'block', width: 128 }}>
      <Fretboard
        strings={n}
        names={names}
        from={lo}
        to={hi}
        allNumbers
        dots={[
          { str: rootStr, fret: rootFret, label: 'R', root: true },
          { str: otherStr, fret: otherFret, label, pen: 'pen-green' },
        ]}
      />
    </span>
  )
}
