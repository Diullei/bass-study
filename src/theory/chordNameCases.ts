/**
 * Cases for the chord-naming engine (chordName.ts), written as a teacher would name the notes, not copied from the engine.
 * Checked by `npm run check:naming` (scripts/check-naming.ts).
 *
 * Names are compared in a plain form: ♭ ♯ = b #, and brackets, commas and spaces do not count (C7(♭9) = C7b9).
 *   first   the likeliest name must be one of these (where two names are equally good, both are listed)
 *   within  these names must all be in the first `top` names
 *   never   these names must not be in the first 3
 */
export interface NameCase {
  id: string
  /** Low to high, e.g. ['G2', 'D3', 'A3', 'C4']. */
  notes: string[]
  first?: string | string[]
  within?: { names: string[]; top: number }
  never?: string[]
  ctx?: { key?: string; prev?: string | null; next?: string | null; expect?: string | null }
  note: string
}

export const CASES: NameCase[] = [
  // ── triads and their inversions ──
  { id: 'triad-C', notes: ['C3', 'E3', 'G3'], first: 'C', note: 'major triad, root position (stays)' },
  { id: 'triad-C-1st', notes: ['E3', 'G3', 'C4'], first: 'C/E', note: 'first inversion' },
  { id: 'triad-C-2nd', notes: ['G2', 'C3', 'E3'], first: 'C/G', note: 'second inversion' },
  { id: 'triad-Am', notes: ['A2', 'C3', 'E3'], first: 'Am', note: 'minor triad (stays)' },
  { id: 'triad-Am-1st', notes: ['C3', 'E3', 'A3'], first: ['Am/C', 'C6'], note: 'minor first inversion (C6 without its 5th is the other reading)' },
  { id: 'triad-Am-2nd', notes: ['E2', 'A2', 'C3'], first: ['Am/E', 'C6/E'], note: 'minor second inversion' },
  { id: 'triad-Bm', notes: ['B2', 'D3', 'F#3'], first: 'Bm', note: 'minor triad on a sharp-key root (stays)' },
  { id: 'triad-Bb', notes: ['Bb2', 'D3', 'F3'], first: 'Bb', note: 'flat-key major triad (stays)' },
  { id: 'triad-dim', notes: ['D3', 'F3', 'Ab3'], first: 'Ddim', note: 'diminished triad' },
  { id: 'triad-dim-1st', notes: ['F3', 'Ab3', 'D4'], first: ['Ddim/F', 'Fm6'], note: 'diminished triad, first inversion' },
  { id: 'triad-aug', notes: ['C3', 'E3', 'G#3'], first: 'Caug', note: 'augmented triad' },
  { id: 'triad-aug-D', notes: ['D3', 'F#3', 'A#3'], first: 'Daug', note: 'augmented triad on D' },
  { id: 'triad-open-C', notes: ['C2', 'G2', 'E3'], first: 'C', note: 'open voicing 1-5-3 (stays)' },
  { id: 'triad-open-G', notes: ['G2', 'D3', 'B3', 'G3'], first: 'G', note: 'open voicing with a doubled root (stays)' },

  // ── seventh chords ──
  { id: '7th-Cmaj7', notes: ['C3', 'E3', 'G3', 'B3'], first: 'Cmaj7', note: 'major 7th (stays)' },
  { id: '7th-C7', notes: ['C3', 'E3', 'G3', 'Bb3'], first: 'C7', note: 'dominant 7th (stays)' },
  { id: '7th-Dm7', notes: ['D3', 'F3', 'A3', 'C4'], first: 'Dm7', note: 'minor 7th (stays)' },
  { id: '7th-Em7', notes: ['E2', 'G2', 'B2', 'D3'], first: 'Em7', note: 'minor 7th on the open strings (stays)' },
  { id: '7th-G7', notes: ['G2', 'B2', 'D3', 'F3'], first: 'G7', note: 'dominant 7th on G (stays)' },
  { id: '7th-Bm7b5', notes: ['B2', 'D3', 'F3', 'A3'], first: 'Bm7b5', note: 'half-diminished (stays)' },
  { id: '7th-mMaj7', notes: ['C3', 'Eb3', 'G3', 'B3'], first: ['Cm(maj7)', 'CmMaj7'], note: 'minor-major 7th' },
  { id: '7th-C7-1st', notes: ['E3', 'G3', 'Bb3', 'C4'], first: 'C7/E', never: ['Edimb13'], note: 'dominant 7th, first inversion' },
  { id: '7th-C7-2nd', notes: ['G2', 'C3', 'E3', 'Bb3'], first: 'C7/G', never: ['Gm611'], note: 'dominant 7th, second inversion' },
  { id: '7th-C7-3rd', notes: ['Bb2', 'C3', 'E3', 'G3'], first: 'C7/Bb', note: 'dominant 7th, third inversion (7th in the bass is fine)' },
  { id: '7th-Cmaj7-1st', notes: ['E2', 'G2', 'B2', 'C3'], first: 'Cmaj7/E', note: 'major 7th, first inversion' },
  { id: '7th-Dm7-1st', notes: ['F2', 'A2', 'C3', 'D3'], first: ['Dm7/F', 'F6'], note: 'F6 and Dm7/F are the same four notes' },
  { id: '7th-Dm7-3rd', notes: ['C3', 'D3', 'F3', 'A3'], first: 'Dm7/C', note: 'minor 7th with its 7th in the bass (Am7/G is the same idea)' },
  { id: '7th-C7-root-7-3', notes: ['C2', 'Bb2', 'E3'], first: 'C7', note: 'bass voicing root-7-3, no 5th' },
  { id: '7th-C7-root-3-7', notes: ['C2', 'E2', 'Bb2'], first: 'C7', note: 'bass voicing root-3-7, no 5th' },
  { id: '7th-Dm7-shell', notes: ['D2', 'C3', 'F3'], first: 'Dm7', note: 'minor shell root-7-3' },
  { id: '7th-Fmaj7-shell', notes: ['F2', 'A2', 'E3'], first: 'Fmaj7', note: 'major 7 shell root-3-7' },
  { id: '7th-G7-shell', notes: ['G2', 'F3', 'B3'], first: 'G7', note: 'dominant shell root-7-3' },
  { id: '7th-rootless-9', notes: ['E3', 'Bb3', 'D4'], within: { names: ['C9/E'], top: 5 }, note: 'rootless 3-7-9 of C9 (named over its 3rd)' },
  { id: '7th-rootless-13', notes: ['Bb2', 'E3', 'A3'], within: { names: ['C13/Bb'], top: 5 }, note: 'rootless 7-3-13 of C13 (named over its 7th)' },
  { id: '7th-rootless-G9', notes: ['B3', 'F4', 'A4'], within: { names: ['G9/B'], top: 5 }, note: 'rootless 3-7-9 of G9' },
  { id: '7th-tritone-shell', notes: ['B2', 'F3'], within: { names: ['G7/B', 'Db7/B'], top: 4 }, note: 'a tritone is the 3rd and 7th of two dominant chords' },
  { id: '7th-tritone-shell-3', notes: ['E3', 'Bb3', 'G4'], first: ['Edim', 'Em(b5)'], note: 'E Bb G: a diminished triad' },

  // ── sixths ──
  { id: '6-C6', notes: ['C3', 'E3', 'G3', 'A3'], first: 'C6', note: 'major 6th (stays)' },
  { id: '6-C69', notes: ['C3', 'E3', 'G3', 'A3', 'D4'], first: 'C6/9', note: 'six-nine' },
  { id: '6-C69-no5', notes: ['C3', 'E3', 'A3', 'D4'], first: 'C6/9', note: 'six-nine without the 5th' },
  { id: '6-Cm6', notes: ['C3', 'Eb3', 'G3', 'A3'], first: 'Cm6', note: 'minor 6th' },
  { id: '6-Cm6-fret', notes: ['A2', 'E3', 'C4', 'F#4'], within: { names: ['Am6'], top: 3 }, note: 'A E C F#: Am6' },
  { id: '6-F6-open', notes: ['F2', 'C3', 'A3', 'D4'], within: { names: ['F6', 'Dm7/F'], top: 3 }, note: 'F6 and Dm7/F are the same notes' },

  // ── extensions and colours ──
  { id: 'ext-C9', notes: ['C3', 'E3', 'Bb3', 'D4'], first: 'C9', note: 'dominant 9th without the 5th' },
  { id: 'ext-C13', notes: ['C3', 'E3', 'Bb3', 'D4', 'A4'], first: 'C13', note: 'dominant 13th, 5th left out' },
  { id: 'ext-Cmaj9', notes: ['C3', 'B3', 'D4', 'E4'], first: ['Cmaj9', 'Em7/C'], note: 'major 9th' },
  { id: 'ext-Dm9', notes: ['D3', 'F3', 'C4', 'E4'], first: 'Dm9', note: 'minor 9th, 5th left out' },
  { id: 'ext-Cm11', notes: ['C3', 'Eb3', 'Bb3', 'F4'], first: 'Cm11', note: 'minor 11th, 5th and 9th left out' },
  { id: 'ext-Cmaj7s11', notes: ['C3', 'E3', 'G3', 'B3', 'F#4'], first: 'Cmaj7#11', note: 'lydian chord' },
  { id: 'ext-C7s11', notes: ['C3', 'E3', 'Bb3', 'F#4'], first: 'C7#11', note: 'dominant with a sharp 11' },
  { id: 'ext-C7s11-5', notes: ['C3', 'G3', 'E4', 'Bb4', 'F#5'], first: 'C7#11', note: 'dominant with a sharp 11 and its 5th' },
  { id: 'ext-C7b9', notes: ['C3', 'E3', 'G3', 'Bb3', 'Db4'], first: 'C7b9', note: 'flat nine' },
  { id: 'ext-C7b9-shell', notes: ['C3', 'Bb3', 'Db4', 'E4'], first: 'C7b9', note: 'flat nine on a shell' },
  { id: 'ext-C7s9', notes: ['C3', 'E3', 'G3', 'Bb3', 'D#4'], first: 'C7#9', note: 'the Hendrix chord' },
  { id: 'ext-C7alt', notes: ['C3', 'E3', 'Bb3', 'Db4', 'Ab4'], first: ['C7b9b13', 'C7b9#5', 'C7alt'], note: 'altered dominant with b9 and b13' },
  { id: 'ext-C7s5', notes: ['C3', 'E3', 'G#3', 'Bb3'], first: ['C7#5', 'C+7', 'Caug7'], note: 'augmented dominant' },
  { id: 'ext-C7b5', notes: ['C3', 'E3', 'Gb3', 'Bb3'], first: ['C7b5', 'C7#11'], note: 'dominant with a flat five' },
  { id: 'ext-G7b13', notes: ['G2', 'B2', 'F3', 'Eb4'], first: ['G7b13', 'G7#5'], note: 'dominant with a flat 13' },
  { id: 'ext-Cadd9', notes: ['C3', 'E3', 'G3', 'D4'], first: 'Cadd9', note: 'add9 (stays)' },
  { id: 'ext-Cmadd9', notes: ['C3', 'Eb3', 'G3', 'D4'], first: 'Cmadd9', note: 'minor add9' },
  { id: 'ext-Cadd9-open', notes: ['C3', 'G3', 'D4', 'E4'], first: 'Cadd9', note: 'add9 open voicing' },
  { id: 'ext-Gadd9', notes: ['G2', 'B2', 'D3', 'A3'], first: 'Gadd9', note: 'add9 (stays)' },
  { id: 'ext-dim7-note-bass', notes: ['Eb3', 'Gb3', 'A3', 'C4'], first: 'Ebdim7', note: 'diminished 7th root position' },

  // ── diminished 7th: every inversion names all four ──
  { id: 'dim7-1', notes: ['C#3', 'E3', 'G3', 'Bb3'], first: ['C#dim7', 'Dbdim7'], within: { names: ['C#dim7'], top: 1 }, note: 'dim7 with C# in the bass' },
  { id: 'dim7-2', notes: ['E3', 'G3', 'Bb3', 'C#4'], first: 'Edim7', note: 'dim7 with E in the bass' },
  { id: 'dim7-3', notes: ['G2', 'Bb2', 'C#3', 'E3'], first: 'Gdim7', note: 'dim7 with G in the bass' },
  { id: 'dim7-4', notes: ['Bb2', 'C#3', 'E3', 'G3'], first: 'Bbdim7', note: 'dim7 with Bb in the bass' },
  { id: 'dim7-B', notes: ['B2', 'D3', 'F3', 'Ab3'], first: 'Bdim7', note: 'dim7 on B' },

  // ── half-diminished ──
  { id: 'm7b5-root', notes: ['E3', 'G3', 'Bb3', 'D4'], first: 'Em7b5', note: 'half-diminished' },
  { id: 'm7b5-bass7', notes: ['C3', 'D3', 'F3', 'Ab3'], first: ['Dm7b5/C', 'Fm6/C'], note: 'half-diminished over its 7th' },
  { id: 'm7b5-3rd', notes: ['D3', 'F3', 'A3', 'B3'], first: ['Bm7b5/D', 'Dm6'], note: 'Bm7b5/D and Dm6 are the same notes' },

  // ── suspensions ──
  { id: 'sus2-C', notes: ['C3', 'D3', 'G3'], first: ['Csus2', 'Gsus4/C'], note: 'sus2' },
  { id: 'sus4-C', notes: ['C3', 'F3', 'G3'], first: 'Csus4', note: 'sus4' },
  { id: 'sus4-G', notes: ['G2', 'C3', 'D3', 'G3'], first: 'Gsus4', note: 'sus4 with a doubled root' },
  { id: 'sus2-A', notes: ['A2', 'E3', 'B3'], first: 'Asus2', note: 'sus2 open' },
  { id: '7sus4-C', notes: ['C3', 'G3', 'Bb3', 'F4'], first: 'C7sus4', note: '7sus4' },
  { id: '7sus4-D', notes: ['D3', 'G3', 'A3', 'C4'], first: 'D7sus4', note: 'D7sus4' },
  { id: '9sus4-C', notes: ['C2', 'G2', 'Bb2', 'D3', 'F3'], first: 'C9sus4', note: '9sus4 with its 5th' },
  { id: '9sus4-no5', notes: ['C3', 'Bb3', 'D4', 'F4'], first: ['C9sus4', 'Bb/C'], note: '9sus4 without the 5th is Bb over C' },
  { id: '7sus4-no5', notes: ['D2', 'G2', 'C3'], within: { names: ['D7sus4', 'Gsus4/D'], top: 3 }, note: 'D G C: a 7sus4 shell or a Gsus4 in second inversion' },
  { id: 'sus-two-bad', notes: ['C3', 'D3', 'F3', 'G3'], never: ['Csus2sus4'], within: { names: ['Dm11/C'], top: 3 }, note: 'C D F G: Dm11 over its 7th explains it; sus2sus4 is a last resort' },

  // ── quartal stacks: the tertian readings are offered too ──
  { id: 'quartal-A', notes: ['A2', 'D3', 'G3', 'C4'], first: 'Am11', within: { names: ['Am11'], top: 1 }, never: ['Am7add11', 'C6/9/A'], note: 'A D G C: Am11' },
  { id: 'quartal-E', notes: ['E2', 'A2', 'D3', 'G3'], first: 'Em11', never: ['Em7add11'], note: 'E A D G (open strings of a bass, up a fourth): Em11' },
  { id: 'quartal-C', notes: ['C3', 'F3', 'Bb3', 'Eb4'], first: 'Cm11', note: 'C F Bb Eb: Cm11' },
  { id: 'quartal-G', notes: ['G2', 'C3', 'F3', 'Bb3'], first: 'Gm11', note: 'G C F Bb: Gm11' },
  { id: 'quartal-3', notes: ['D3', 'G3', 'C4'], within: { names: ['D7sus4', 'Gsus4/D'], top: 3 }, note: 'three notes a fourth apart' },
  { id: 'quartal-Em7-voicing', notes: ['E2', 'A2', 'D3'], within: { names: ['E7sus4', 'Asus4/E'], top: 3 }, note: 'E A D: a 7sus4 shell, or Asus4 in second inversion' },

  // ── slash chords over a bass that is not in the chord ──
  { id: 'slash-D-over-C', notes: ['C2', 'D3', 'F#3', 'A3'], first: ['D7/C', 'D/C'], note: 'D triad over C: the C is its b7' },
  { id: 'slash-Bb-over-C', notes: ['C2', 'Bb2', 'D3', 'F3'], first: ['Bb/C', 'C9sus4'], within: { names: ['Bb/C', 'C9sus4'], top: 3 }, note: 'Bb over C' },
  { id: 'slash-G-over-A', notes: ['A2', 'G3', 'B3', 'D4'], within: { names: ['G/A', 'A9sus4'], top: 3 }, note: 'G over A: both readings are offered' },
  { id: 'slash-C-over-D', notes: ['D2', 'C3', 'E3', 'G3'], within: { names: ['C/D', 'D9sus4'], top: 3 }, note: 'C over D' },
  { id: 'slash-F-over-G', notes: ['G2', 'F3', 'A3', 'C4'], within: { names: ['F/G', 'G9sus4'], top: 3 }, note: 'F over G' },
  { id: 'slash-Fmaj7-over-G', notes: ['G2', 'F3', 'A3', 'C4', 'E4'], within: { names: ['Fmaj7/G'], top: 4 }, note: 'Fmaj7 over G' },
  { id: 'slash-C-over-Bb', notes: ['Bb1', 'C3', 'E3', 'G3'], first: ['C/Bb', 'C7/Bb'], note: 'C over Bb' },
  { id: 'slash-Am-over-D', notes: ['D2', 'A2', 'C3', 'E3'], within: { names: ['Am/D', 'D7sus2'], top: 4 }, note: 'Am over D (D7sus2 is the same notes)' },

  // ── two notes ──
  { id: 'two-power-E', notes: ['E2', 'B2'], first: 'E5', note: 'power chord' },
  { id: 'two-power-A', notes: ['A2', 'E3', 'A3'], first: 'A5', note: 'power chord with the octave' },
  { id: 'two-tenth', notes: ['C2', 'E3'], first: 'C', note: 'a major tenth' },
  { id: 'two-tenth-min', notes: ['C2', 'Eb3'], first: 'Cm', note: 'a minor tenth' },
  { id: 'two-fourth', notes: ['G2', 'C3'], within: { names: ['Gsus4'], top: 3 }, note: 'a fourth' },
  { id: 'two-tritone-C', notes: ['E2', 'Bb2'], within: { names: ['C7/E', 'F#7/E'], top: 4 }, note: 'a tritone is the 3rd and 7th of C7 and of Gb7' },

  // ── the case of the user: G A C D (bar 2 of a tune in G: Am11, then D9sus4) ──
  { id: 'user-nocontext', notes: ['G2', 'D3', 'A3', 'C4'], first: ['Am11/G', 'Am7/G'], within: { names: ['D7sus4/G'], top: 6 }, never: ['Gsus2sus4'], note: 'G A C D: a teacher says Am11/G or Am7/G, and D7sus4/G is a real reading' },
  { id: 'user-Am11-order', notes: ['G2', 'D3', 'A3', 'C4'], within: { names: ['Am11/G', 'D7sus4/G'], top: 6 }, note: 'D7sus4/G comes after the Am readings' },
  { id: 'user-expect', notes: ['G2', 'D3', 'A3', 'C4'], ctx: { key: 'G', expect: 'Am11' }, first: 'Am11/G', note: 'the chart says Am11: written over the G' },
  { id: 'user-next', notes: ['G2', 'D3', 'A3', 'C4'], ctx: { key: 'G', next: 'D9sus4' }, first: ['Am11/G', 'Am7/G'], note: 'Am to D is a ii-V: the Am readings' },
  { id: 'user-expect-D', notes: ['G2', 'D3', 'A3', 'C4'], ctx: { key: 'G', expect: 'D9sus4' }, first: 'D9sus4/G', note: 'the chart says D9sus4: the same notes written over the G' },
  { id: 'user-V-I', notes: ['G2', 'D3', 'A3', 'C4'], ctx: { key: 'G', next: 'Gmaj7' }, within: { names: ['D7sus4/G'], top: 1 }, note: 'D7sus4 to G: V-I, the D reading wins' },
  { id: 'user-expect-wrong', notes: ['G2', 'D3', 'A3', 'C4'], ctx: { key: 'G', expect: 'Cmaj7' }, never: ['Cmaj7/G'], note: 'the chart chord does not hold these notes: it is ignored' },
  { id: 'user-A2-D3-G3-C4', notes: ['A2', 'D3', 'G3', 'C4'], ctx: { key: 'G', next: 'D9sus4' }, first: 'Am11', note: 'the same notes with A in the bass: Am11' },

  // ── context: the same notes read by function ──
  { id: 'ctx-plain-Am7', notes: ['A2', 'C3', 'E3', 'G3'], first: 'Am7', note: 'no context: bass is the root' },
  { id: 'ctx-expect-C6', notes: ['A2', 'C3', 'E3', 'G3'], ctx: { key: 'C', expect: 'C6' }, first: 'C6/A', note: 'the chart says C6, the bass plays A' },
  { id: 'ctx-F6-plain', notes: ['F2', 'C3', 'A3', 'D4'], first: ['F6', 'Dm7/F'], note: 'no context: F6 or Dm7/F' },
  { id: 'ctx-ii-V', notes: ['F2', 'C3', 'A3', 'D4'], ctx: { key: 'C', next: 'G7' }, first: 'Dm7/F', note: 'ii (Dm7) to G7' },
  { id: 'ctx-IV-to-I', notes: ['F2', 'C3', 'A3', 'D4'], ctx: { key: 'F', next: 'Bb' }, first: 'F6', note: 'F6 resolves to Bb (a fifth down)' },
  { id: 'ctx-expect-Dm7', notes: ['F2', 'C3', 'A3', 'D4'], ctx: { key: 'F', expect: 'Dm7' }, first: 'Dm7/F', note: 'the chart says Dm7' },
  { id: 'ctx-diatonic', notes: ['E3', 'G3', 'C4'], ctx: { key: 'C' }, first: 'C/E', note: 'diatonic C/E in the key of C (stays)' },
  { id: 'ctx-tritone-sub', notes: ['E3', 'Bb3', 'D4'], ctx: { key: 'F', next: 'Fmaj7' }, first: 'C9/E', note: 'rootless C9 (over its 3rd) to F: V-I' },
  { id: 'ctx-prev', notes: ['G2', 'D3', 'A3', 'C4'], ctx: { key: 'G', prev: 'Em7', next: null }, first: ['Am11/G', 'Am7/G', 'D7sus4/G'], note: 'only a previous chord: a sensible name still comes first' },
  { id: 'ctx-empty', notes: ['G2', 'D3', 'A3', 'C4'], ctx: {}, first: ['Am11/G', 'Am7/G'], note: 'an empty context changes nothing' },

  // ── plain chords the engine already names right: they must stay as they are ──
  { id: 'stays-C-open', notes: ['C2', 'G2', 'C3', 'E3'], first: 'C', note: 'stays: major triad with a doubled root' },
  { id: 'stays-E-power-third', notes: ['E2', 'B2', 'E3', 'G#3'], first: 'E', note: 'stays: major triad' },
  { id: 'stays-A', notes: ['A2', 'E3', 'A3', 'C#4'], first: 'A', note: 'stays: major triad' },
  { id: 'stays-Dm', notes: ['D2', 'A2', 'D3', 'F3'], first: 'Dm', note: 'stays: minor triad' },
  { id: 'stays-G9', notes: ['G2', 'B2', 'D3', 'F3', 'A3'], first: 'G9', note: 'stays: dominant 9th' },
  { id: 'stays-Cmaj9-full', notes: ['C3', 'E3', 'G3', 'B3', 'D4'], first: 'Cmaj9', note: 'stays: major 9th with its 5th' },
  { id: 'stays-Am7', notes: ['A2', 'E3', 'G3', 'C4'], first: 'Am7', note: 'stays: minor 7th, 5th in the second place' },
  { id: 'stays-D7', notes: ['D2', 'A2', 'C3', 'F#3'], first: 'D7', note: 'stays: dominant 7th, root-5-7-3' },
  { id: 'stays-Bm7', notes: ['B1', 'A2', 'D3', 'F#3'], first: 'Bm7', note: 'stays: minor 7th, root-7-3-5' },
  { id: 'stays-Fsharp7', notes: ['F#2', 'C#3', 'E3', 'A#3'], first: 'F#7', note: 'stays: dominant 7th on a sharp root' },
  { id: 'stays-Eb7', notes: ['Eb2', 'Bb2', 'Db3', 'G3'], first: 'Eb7', note: 'stays: dominant 7th on a flat root' },
  { id: 'stays-Aadd9', notes: ['A2', 'E3', 'B3', 'C#4'], first: 'Aadd9', note: 'stays: add9' },
  { id: 'stays-Fmaj7', notes: ['F2', 'C3', 'E3', 'A3'], first: 'Fmaj7', note: 'stays: major 7th root-5-7-3' },
  { id: 'stays-Ab7s11', notes: ['Ab2', 'D3', 'F#3', 'C4'], first: ['Ab7#11', 'Ab7b5'], note: 'stays: tritone-sub dominant' },
  { id: 'stays-Fmaj7s11', notes: ['F2', 'B2', 'E3', 'A3'], first: 'Fmaj7#11', note: 'stays: lydian' },
  { id: 'stays-Bbadd9', notes: ['Bb2', 'D3', 'F3', 'C4'], first: 'Bbadd9', note: 'stays: add9' },
  { id: 'stays-G13', notes: ['G2', 'B2', 'F3', 'A3', 'E4'], first: 'G13', note: 'stays: 13th' },
  { id: 'stays-Em7-open', notes: ['E2', 'B2', 'D3', 'G3'], first: 'Em7', note: 'stays: minor 7th open' },

  // ── more of the new behaviour ──
  { id: 'new-Am11-5', notes: ['A2', 'E3', 'G3', 'C4', 'D4'], first: 'Am11', note: 'Am7 with the 11: Am11' },
  { id: 'new-Dm11-open', notes: ['D2', 'A2', 'C3', 'G3'], first: ['Dm11', 'D7sus4'], note: 'D A C G: Dm11 without its 3rd is D7sus4; no 3rd, so D7sus4' },
  { id: 'new-quartal-5', notes: ['E2', 'A2', 'D3', 'G3', 'C4'], first: 'Am11/E', note: 'five notes a fourth apart: Am11 over its 5th (Em11 would need a flat 13)' },
  { id: 'new-sus24-last', notes: ['G2', 'A2', 'C3', 'D3'], never: ['Gsus2sus4'], note: 'G A C D: sus2sus4 is not in the first three' },
  { id: 'new-m7-seventh-bass', notes: ['G2', 'C3', 'E3', 'A3'], within: { names: ['Am7/G', 'C6/G'], top: 3 }, note: 'Am7 over its 7th, or C6 over its 5th' },
  { id: 'new-prev-ctx', notes: ['F2', 'C3', 'A3', 'D4'], ctx: { key: 'C', prev: 'Bm7b5' }, first: ['F6', 'Dm7/F'], note: 'a previous chord alone does not break the reading' },
  { id: 'new-key-minor', notes: ['E2', 'G2', 'D3', 'A3'], ctx: { key: 'Em' }, first: ['Em11', 'Em7(11)'], within: { names: ['A7sus4/E'], top: 4 }, note: 'E G D A in E minor: Em11, and the sus reading is still offered' },
  { id: 'new-expect-slash-root', notes: ['C3', 'E3', 'G3', 'Bb3'], ctx: { key: 'F', expect: 'C7' }, first: 'C7', note: 'the chart chord with its root in the bass is not written as a slash chord' },
  { id: 'new-expect-omits-root', notes: ['E3', 'G3', 'Bb3', 'D4'], ctx: { key: 'C', expect: 'C9' }, first: 'C9/E', note: 'a voicing of C9 with no root, no 5th' },
  { id: 'new-expect-bad', notes: ['C3', 'E3', 'G3'], ctx: { expect: 'Dm7' }, first: 'C', note: 'the chart chord does not hold the notes: ignored' },
]
