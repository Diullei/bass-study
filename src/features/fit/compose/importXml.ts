/**
 * Reading a lead sheet you already have: a MusicXML file (the format every notation program and most sheet-music
 * shops export). The melody of the first part and the chord symbols over it become a piece of the composer.
 *
 * What is kept: pitches with their spelling, lengths, rests, notes sounding together, chord symbols, key, time and tempo.
 * What is not: a second voice, grace notes, repeats (the bars are read once, in order), and the second half of a tie.
 * A melody written for a treble instrument is moved down by octaves until it sits in the bass's range.
 */
import { LET } from '../../../theory/notes'
import { cleanSong, KEY_NAMES, midiOfS, TPQ, type SChord, type SNote, type Song } from './song'

const MAJOR_BY_FIFTHS: Record<number, string> = { '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#' }
const MINOR_BY_FIFTHS: Record<number, string> = { '-6': 'Ebm', '-5': 'Bbm', '-4': 'Fm', '-3': 'Cm', '-2': 'Gm', '-1': 'Dm', 0: 'Am', 1: 'Em', 2: 'Bm', 3: 'F#m', 4: 'C#m' }
const KIND: Record<string, string> = {
  major: '', minor: 'm', augmented: 'aug', diminished: 'dim', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7', 'diminished-seventh': 'dim7',
  'augmented-seventh': '7#5', 'half-diminished': 'm7b5', 'major-minor': 'm(maj7)', 'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9',
  'minor-ninth': 'm9', 'dominant-11th': '11', 'major-11th': 'maj11', 'minor-11th': 'm11', 'dominant-13th': '13', 'major-13th': 'maj13', 'minor-13th': 'm13',
  'suspended-second': 'sus2', 'suspended-fourth': 'sus4', power: '5',
}
const WRITABLE = [48, 36, 24, 18, 12, 9, 8, 6, 4, 3]
const acc = (a: number) => (a === 1 ? '#' : a === -1 ? 'b' : a === 2 ? '##' : a === -2 ? 'bb' : '')
const num = (el: Element | null | undefined, tag: string) => Number(el?.getElementsByTagName(tag)[0]?.textContent ?? NaN)
const txt = (el: Element | null | undefined, tag: string) => el?.getElementsByTagName(tag)[0]?.textContent?.trim() ?? ''

export type ImportResult = { ok: true; song: Song; notes: string[] } | { ok: false; error: string }

export function importMusicXml(xml: string, fileName = ''): ImportResult {
  if (xml.startsWith('PK')) return { ok: false, error: 'This is a compressed file (.mxl). Export it as plain MusicXML (.musicxml or .xml) and open that.' }
  let doc: Document
  try {
    doc = new DOMParser().parseFromString(xml, 'application/xml')
  } catch {
    return { ok: false, error: 'The file could not be read.' }
  }
  if (doc.getElementsByTagName('parsererror').length || !doc.getElementsByTagName('part').length) return { ok: false, error: 'This is not a MusicXML file: export the lead sheet as MusicXML (.musicxml or .xml).' }
  const part = doc.getElementsByTagName('part')[0]
  const measures = [...part.getElementsByTagName('measure')]
  const said: string[] = []
  let div = 1
  let ts: [number, number] = [4, 4]
  let key = 'C'
  let tempo = 0
  let id = 1
  const notes: SNote[] = []
  const chords: SChord[] = []
  let barStart = 0
  let bars = 0
  for (const m of measures) {
    if (bars >= 64) {
      said.push('the piece is longer than 64 bars: the rest is left out')
      break
    }
    let t = barStart
    let lastOnset = barStart
    for (const el of [...m.children]) {
      if (el.tagName === 'attributes') {
        if (el.getElementsByTagName('divisions').length) div = num(el, 'divisions') || div
        const time = el.getElementsByTagName('time')[0]
        if (time && bars === 0) {
          const b = num(time, 'beats')
          const u = num(time, 'beat-type')
          if ([2, 3, 4, 5, 6, 7, 9, 12].includes(b) && [4, 8].includes(u)) ts = [b, u]
          else said.push(`the time signature ${b}/${u} is not one of the composer's: read as 4/4`)
        }
        const k = el.getElementsByTagName('key')[0]
        if (k && bars === 0) {
          const f = num(k, 'fifths')
          const name = (txt(k, 'mode') === 'minor' ? MINOR_BY_FIFTHS : MAJOR_BY_FIFTHS)[f]
          if (name && KEY_NAMES.includes(name)) key = name
        }
      } else if (el.tagName === 'direction') {
        const s = el.getElementsByTagName('sound')[0]?.getAttribute('tempo')
        if (s && !tempo) tempo = Math.round(Number(s))
      } else if (el.tagName === 'backup') t -= Math.round((num(el, 'duration') * TPQ) / div)
      else if (el.tagName === 'forward') t += Math.round((num(el, 'duration') * TPQ) / div)
      else if (el.tagName === 'harmony') {
        const root = el.getElementsByTagName('root')[0]
        const step = txt(root, 'root-step')
        if (!step) continue
        const kindEl = el.getElementsByTagName('kind')[0]
        const kind = kindEl?.textContent?.trim() ?? 'major'
        let q = KIND[kind] ?? kindEl?.getAttribute('text') ?? ''
        // alterations written as degrees: ♭9, ♯11 …
        for (const d of [...el.getElementsByTagName('degree')]) {
          const v = num(d, 'degree-value')
          const a = num(d, 'degree-alter') || 0
          const ty = txt(d, 'degree-type')
          if (ty === 'subtract' || !v) continue
          q += (ty === 'add' && !a ? 'add' : '') + acc(a) + v
        }
        const bass = el.getElementsByTagName('bass')[0]
        const sym = step + acc(num(root, 'root-alter') || 0) + q + (bass ? '/' + txt(bass, 'bass-step') + acc(num(bass, 'bass-alter') || 0) : '')
        if (!chords.some((c) => c.t === t)) chords.push({ id: id++, t, sym })
      } else if (el.tagName === 'note') {
        if (el.getElementsByTagName('grace').length) continue
        const voice = txt(el, 'voice')
        const dur = Math.round(((num(el, 'duration') || 0) * TPQ) / div)
        const isChord = el.getElementsByTagName('chord').length > 0
        const at = isChord ? lastOnset : t
        if (!isChord) {
          lastOnset = t
          t += dur
        }
        if (voice && voice !== '1') continue
        const pitch = el.getElementsByTagName('pitch')[0]
        if (!pitch || el.getElementsByTagName('rest').length) continue
        // the second half of a tie is the same note going on: it is not struck again
        if ([...el.getElementsByTagName('tie')].some((x) => x.getAttribute('type') === 'stop')) continue
        const l = LET.indexOf(txt(pitch, 'step'))
        if (l < 0 || dur <= 0) continue
        notes.push({ id: id++, t: at, d: dur, n: { l, a: num(pitch, 'alter') || 0 }, o: num(pitch, 'octave') })
      }
    }
    barStart += (ts[0] * TPQ * 4) / ts[1]
    bars++
  }
  if (!notes.length && !chords.length) return { ok: false, error: 'No notes and no chord symbols were found in the first part of this file.' }
  // into the bass's range: down by octaves until the middle of the melody is under middle C
  if (notes.length) {
    const sorted = notes.map(midiOfS).sort((a, b) => a - b)
    const mid = sorted[Math.floor(sorted.length / 2)]
    const down = Math.max(0, Math.ceil((mid - 55) / 12))
    if (down) {
      notes.forEach((n) => (n.o -= down))
      said.push(`the melody was written ${down} octave${down > 1 ? 's' : ''} higher: moved down for the bass`)
    }
  }
  const BT = (ts[0] * TPQ * 4) / ts[1]
  // a note is one written value, inside its bar
  let trimmed = 0
  for (const n of notes) {
    const room = (Math.floor(n.t / BT) + 1) * BT - n.t
    const want = Math.min(n.d, room)
    const d = WRITABLE.find((w) => w <= want) ?? 3
    if (d !== n.d) trimmed++
    n.d = d
  }
  if (trimmed) said.push(`${trimmed} note${trimmed > 1 ? 's were' : ' was'} longer than one bar or one written value: shortened (the composer has no ties yet)`)
  const title = txt(doc.documentElement, 'work-title') || txt(doc.documentElement, 'movement-title') || fileName.replace(/\.[^.]+$/, '') || 'Imported piece'
  return { ok: true, song: cleanSong({ title, ts, tempo: tempo || 120, bars: Math.max(1, bars), key, notes, chords }), notes: said }
}
