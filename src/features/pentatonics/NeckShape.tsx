import { Fretboard, type FretDot } from '../../notation/Fretboard'
import { mod, pc } from '../../theory/notes'
import type { PentSet } from './model'
import { INST } from '../../theory/instrument'


/** Every note of a pentatonic on the neck, labelled by `label` (interval over a chord, or scale degree). */
export function NeckShape({ set, from = 0, to = 15, label }: { set: PentSet; /** Ignored: the current bass. */ strings?: number; from?: number; to?: number; label: (midi: number) => string }) {
  const dots: FretDot[] = []
  INST.open.forEach((o, str) => {
    for (let f = from; f <= to; f++) {
      const m = o + f
      if (set.pcs.includes(mod(m, 12))) dots.push({ str, fret: f, label: label(m), pen: set.pen, root: mod(m, 12) === pc(set.root) })
    }
  })
  return <Fretboard strings={INST.open.length} from={from} to={to} dots={dots} />
}
