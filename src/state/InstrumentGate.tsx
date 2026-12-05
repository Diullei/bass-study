import { Fragment, type ReactNode } from 'react'
import { INST, setInstrument } from '../theory/instrument'
import { useInstrument } from './prefs'

/**
 * Everything inside is drawn again from nothing when the bass changes (its type or its tuning), so no page keeps
 * a diagram, a fingering or a generated line of the old instrument.
 */
export function InstrumentGate({ children }: { children: ReactNode }) {
  const [cfg] = useInstrument()
  // a change made in another tab arrives here first
  setInstrument(cfg)
  return <Fragment key={INST.key}>{children}</Fragment>
}
