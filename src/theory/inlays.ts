/** The position markers of a standard bass neck: one dot at these frets … */
export const INLAY_SINGLE = [3, 5, 7, 9, 15, 17, 19, 21] as const
/** … and two dots at the octaves. (Fret 1 has no marker.) */
export const INLAY_DOUBLE = [12, 24] as const

export const isInlay = (fret: number) => (INLAY_SINGLE as readonly number[]).includes(fret) || (INLAY_DOUBLE as readonly number[]).includes(fret)
export const isDoubleInlay = (fret: number) => (INLAY_DOUBLE as readonly number[]).includes(fret)
