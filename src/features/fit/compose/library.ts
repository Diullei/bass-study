/**
 * The composer's shelf: every piece written in this browser, kept in localStorage.
 * The piece on the desk is saved as it changes; the examples can be taken down again at any time (as a new piece).
 */
import { KEYS, load, store } from '../../../state/storage'
import { cleanSong, type Song } from './song'

export interface Piece {
  id: string
  song: Song
  /** When it was last changed (ms). */
  updated: number
}

interface Shelf {
  current: string
  pieces: Piece[]
  version?: number
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/** The shelf was emptied at this version: an older one is not read, and the composer starts again from the example. */
const VERSION = 3
export function loadShelf(): Shelf {
  const raw = load<Partial<Shelf> | null>(KEYS.composeLib, null)
  // a shelf saved with no version came from a page that was open while the code changed: its pieces are kept
  if (raw && (raw.version === VERSION || raw.version == null) && Array.isArray(raw.pieces)) {
    const pieces = raw.pieces.filter((p) => p && typeof p.id === 'string' && p.song).map((p) => ({ id: p.id, song: cleanSong(p.song), updated: Number(p.updated) || 0 }))
    return { current: typeof raw.current === 'string' ? raw.current : '', pieces }
  }
  return { current: '', pieces: [] }
}

export const saveShelf = (s: Shelf) => store(KEYS.composeLib, { current: s.current, pieces: s.pieces, version: VERSION })
