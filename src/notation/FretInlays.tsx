import { isDoubleInlay, isInlay } from '../theory/inlays'

export interface FretInlaysProps {
  /** The fret spaces the drawing shows (the markers are picked from them). */
  frets: number[]
  /** The x of the middle of the space of a fret, already mirrored for a left-handed neck. */
  x: (fret: number) => number
  /** The height halfway between the lowest and the highest string (between the two middle strings when the count is even). */
  cy: number
  /** One string gap: the two dots of fret 12 and 24 sit that far above and below `cy`. */
  gap: number
  r: number
  /** A watermark: default is faint. */
  opacity?: number
}

/**
 * The position dots of a real neck, drawn faintly behind everything else (put it first in the drawing).
 * The one place that decides where they go, so every neck of the notebook agrees.
 */
export function FretInlays({ frets, x, cy, gap, r, opacity = 0.3 }: FretInlaysProps) {
  return (
    <g pointerEvents="none" aria-hidden fill="var(--pencil-light)" opacity={opacity} data-inlays>
      {frets.filter(isInlay).map((f) =>
        isDoubleInlay(f) ? (
          <g key={f}>
            <circle cx={x(f)} cy={cy - gap} r={r} />
            <circle cx={x(f)} cy={cy + gap} r={r} />
          </g>
        ) : (
          <circle key={f} cx={x(f)} cy={cy} r={r} />
        ),
      )}
    </g>
  )
}
