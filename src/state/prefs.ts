import { useCallback, useEffect, useState } from 'react'
import type { HandSize } from '../theory/fingering'
import { cleanInstrument, setInstrument, type InstrumentCfg } from '../theory/instrument'
import { KEYS, load, store } from './storage'

/**
 * App-wide preferences, saved in this browser. Every component that reads one re-renders when it changes,
 * on this page (listeners) and in other tabs (the storage event).
 */

const listeners = new Map<string, Set<(v: never) => void>>()

function usePref<T>(key: string, read: () => T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(read)
  useEffect(() => {
    let set = listeners.get(key)
    if (!set) listeners.set(key, (set = new Set()))
    set.add(setV as (v: never) => void)
    const on = (e: StorageEvent) => {
      if (e.key === key) setV(read())
    }
    window.addEventListener('storage', on)
    return () => {
      set.delete(setV as (v: never) => void)
      window.removeEventListener('storage', on)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const set = useCallback(
    (x: T) => {
      store(key, x)
      listeners.get(key)?.forEach((f) => (f as (v: T) => void)(x))
    },
    [key],
  )
  return [v, set]
}

/** The left-handed view: every neck mirrored, nut on the right, as a left-handed player sees it. */
export const useLefty = () => usePref<boolean>(KEYS.lefty, () => load<boolean>(KEYS.lefty, load<boolean>('bs.chords.lefty', false)))

/** The lowest string drawn on top of every neck, as the player sees the bass looking down at it. Off: the highest string on top, as in tab. */
export const useLowTop = () => usePref<boolean>(KEYS.lowTop, () => load<boolean>(KEYS.lowTop, false))

/** Show fretting-hand fingers (and barres) on chord diagrams. */
export const useShowFingers = () => usePref<boolean>(KEYS.fingers, () => load<boolean>(KEYS.fingers, true))

/** The size of the fretting hand: it sets how far the fingering engine lets the fingers reach. */
export const useHandSize = () => usePref<HandSize>(KEYS.hand, () => (load<string>(KEYS.hand, 'average') === 'large' ? 'large' : 'average'))

export type ShapeStyle = 'a' | 'b' | 'c'

/** How a chord shape is written inside text (see notation/ShapeRef): five cells by default. */
export const useShapeStyle = () =>
  usePref<ShapeStyle>(KEYS.shapeStyle, () => {
    const v = load<string>(KEYS.shapeStyle, 'a')
    return v === 'b' || v === 'c' ? v : 'a'
  })

/** The saved bass. A notebook saved before this setting existed had only "4 or 5 strings" in the method's settings. */
const readInstrument = (): InstrumentCfg => {
  const saved = load<unknown>(KEYS.instrument, null)
  if (saved) return cleanInstrument(saved)
  return cleanInstrument({ type: String(load<{ strings?: unknown }>(KEYS.settings, {}).strings) === '4' ? '4' : '5' })
}

// the bass is set before anything is drawn
setInstrument(readInstrument())

/**
 * The bass the notebook is drawn for: its type and tuning. Setting it changes the current instrument at once
 * (theory/instrument), and <InstrumentGate> redraws every page for it.
 */
export function useInstrument(): [InstrumentCfg, (c: InstrumentCfg) => void] {
  const [v, set] = usePref<InstrumentCfg>(KEYS.instrument, readInstrument)
  const change = useCallback(
    (c: InstrumentCfg) => {
      const clean = cleanInstrument(c)
      setInstrument(clean)
      set(clean)
    },
    [set],
  )
  return [v, change]
}
