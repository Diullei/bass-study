import { useMemo, useState } from 'react'
import { Field, FieldGrid, Lead, Notebook, PageTitle, Section, SectionTitle, Segmented, Select, Slider, UnitLabel } from '../../ui'
import { NotebookHeader } from '../shell/NotebookHeader'
import { Along } from './Along'
import { CText } from './CText'
import { fingerText, handOf, useFingers } from './fingers'
import { fingerings, reachAt, type HandSize } from '../../theory/fingering'
import { find, LAYERS, TOP_FRET, voiceLead, type DomColour, type Layer } from './finder'
import type { PatternId } from './patterns'
import { keyLabel, KEYS, progById, progIn, PROGS, TESTS } from './progressions'
import { info } from './render'
import { progressionScales } from './scales'
import { PenKey, Progression, ShapeCard } from './Shapes'
import { analyse, bandsOf, DEG, FAM, parseSym, pitchName, STRING_NAMES } from './voicing'
import s from './Chords.module.css'
import { TuningNote } from './TuningNote'
import { retuneShape } from './retune'
import { INST } from '../../theory/instrument'

const Page = ({ label, title, lead, children }: { label: string; title: string; lead: string; children: React.ReactNode }) => (
  <Notebook>
    <NotebookHeader section="Chords" />
    <main>
      <Section>
        <UnitLabel>{label}</UnitLabel>
        <PageTitle>{title}</PageTitle>
        <Lead>
          <CText text={lead} />
        </Lead>
        <TuningNote />
      </Section>
      {children}
    </main>
  </Notebook>
)

const layerOpts = LAYERS.map((l) => ({ value: l.value, label: `${l.label} · Ch ${l.ch}` }))

/** "With the index at fret 9 this hand covers frets 9 to 12…": what the hand reaches at a place on the neck, in words. */
export function reachWords(at: number, hand: HandSize, short = false): string {
  const lo = Math.max(1, at - 1)
  const r = reachAt(lo, hand)
  const upTo = (n: number) => `frets ${lo} to ${lo + n}`
  return `With the index finger at fret ${lo}, ${hand === 'large' ? 'a large' : 'an average'} hand covers **${upTo(r.easy)}** without effort${r.max > r.easy ? ` and ${upTo(r.max)} at full stretch` : ''}.${short ? '' : ' The hand opens the same distance everywhere; the frets get narrower up the neck, so higher positions put more frets, and more shapes, under it ([[Ch10]]).'}`
}

/** Shapes of a progression for one layer, as "Sym:frets" bars for the play-along. */
function voiced(bars: string[][], layer: Layer, dom: DomColour, around: number, hand: HandSize) {
  const flat = bars.flat()
  const V = voiceLead(flat, layer, dom, around, 'near', hand)
  let k = 0
  const out = bars.map((b) => b.map(() => V[k++]))
  return { V, bars: out, text: out.map((b) => b.map((v) => `${v.sym}:${v.shape}`).join(' ')).join(' | ') }
}

export function Voiced({ V, barsText, title, pattern, noKey, tempo = 100 }: { V: { sym: string; shape: string; why?: string }[]; barsText: string; title: string; pattern?: PatternId; /** The pen key is already on the page. */ noKey?: boolean; tempo?: number }) {
  const seq = V.filter((v, i) => i === 0 || v.shape !== V[i - 1].shape || v.sym !== V[i - 1].sym)
  const items = seq.slice(0, 16).map((v) => ({ I: info(v.sym, v.shape) }))
  const F = useFingers()
  const seqF = F.seq(seq.map((v) => info(v.sym, v.shape)), true)
  const scales = progressionScales(seq.map((v) => v.sym)).scales
  const whys = [...new Map(V.filter((v) => v.why).map((v) => [v.sym, `**${v.sym}**: ${v.why}`])).values()]
  return (
    <>
      {!noKey && <PenKey />}
      {items.length > 1 && <Progression items={items} at={null} />}
      {whys.length > 0 && (
        <p className={s.caption}>
          <CText text={`Dominant colours, from where each one goes ([[R5]]): ${whys.join(' · ')}.`} />
        </p>
      )}
      <Along key={barsText} title={title} bars={barsText} pattern={pattern ?? 'split'} tempo={tempo} noProg />
      <div className={s.cards}>
        {seq.map((v, i) => (
          <ShapeCard key={i} I={info(v.sym, v.shape)} compact sf={seqF[i]} scale={scales[i]} />
        ))}
      </div>
    </>
  )
}

// ───────────── the spiral ─────────────

/** /chords/test-progressions — Appendix B, re-voiced with every layer. */
export function TestsPage() {
  const [layer, setLayer] = useState<'base' | Layer>('base')
  const F = useFingers()
  return (
    <Page
      label="The spiral"
      title="The four test progressions"
      lead="The same four progressions come back at the end of every part ([[Ch10]], [[Ch15]], [[Ch19]]), each time with the new layer. The tune stays the same and the chords get richer, so you hear your own progress. Record yourself at every checkpoint and keep the recordings."
    >
      <Section>
        <FieldGrid>
          <Field label="Layer">
            <Select value={layer} options={[{ value: 'base', label: 'Baseline shells (the method’s shapes)' }, ...layerOpts]} onChange={(v) => setLayer(v as 'base' | Layer)} />
          </Field>
        </FieldGrid>
        {layer !== 'base' && (
          <p className={s.caption}>
            <CText text={`${LAYERS.find((l) => l.value === layer)!.what}. Generated by the laws: each shape as clear as possible ([[Law2]]), each move as small as possible ([[Law4]]).`} />
          </p>
        )}
      </Section>
      {TESTS.map((t) => {
        const bars = t.bars.split('|').map((b) => b.trim().split(/\s+/).map((x) => x.slice(0, x.indexOf(':'))))
        const g = layer === 'base' ? null : voiced(bars, layer, 'auto', 9, F.hand)
        const V = g ? g.V : t.bars.split('|').flatMap((b) => b.trim().split(/\s+/)).map((x) => ({ sym: x.slice(0, x.indexOf(':')), shape: x.slice(x.indexOf(':') + 1) }))
        return (
          <Section key={t.id + layer}>
            <SectionTitle>{t.name}</SectionTitle>
            <p className={s.caption}>{t.note}</p>
            <Voiced V={V} barsText={g ? g.text : t.bars} title={t.name} pattern={t.id === 't4' ? 'four' : 'split'} />
          </Section>
        )
      })}
    </Page>
  )
}

// ───────────── generator ─────────────

/** /chords/generator — any progression, any key, any layer, voiced by the laws. */
export function GeneratorPage() {
  const [pid, setPid] = useState('two-five')
  const [key, setKey] = useState('C')
  const [layer, setLayer] = useState<Layer>('shell')
  const [dom, setDom] = useState<DomColour>('auto')
  const [around, setAround] = useState(9)
  const [custom, setCustom] = useState('Dm7 G7 | Cmaj7 A7 | Dm7 G7 | Cmaj7')
  const F = useFingers()
  const p = progById(pid)
  const bars = useMemo(() => {
    if (pid !== 'custom') return progIn(p!, key)
    return custom
      .split('|')
      .map((b) => b.trim().split(/\s+/).filter(Boolean))
      .filter((b) => b.length)
  }, [pid, key, custom, p])
  const parsed = useMemo(() => {
    try {
      bars.flat().forEach(parseSym)
      return voiced(bars, layer, dom, around, F.hand)
    } catch (e) {
      return (e as Error).message
    }
  }, [bars, layer, dom, around, F.hand])
  return (
    <Page
      label="Tool"
      title="Progression generator"
      lead="Pick a progression, a key and a layer. Every chord gets the clearest shape ([[Law2]]) that keeps the hand and the voices moving as little as possible ([[Law4]]); dominants take their colours from where they go ([[R5]]). Predict the shapes first, then check."
    >
      <Section>
        <FieldGrid>
          <Field label="Progression">
            <Select value={pid} options={[...PROGS.map((x) => ({ value: x.id, label: x.name })), { value: 'custom', label: 'Your own…' }]} onChange={setPid} />
          </Field>
          {pid !== 'custom' && (
            <Field label="Key">
              <Select value={key} options={KEYS.map((k) => ({ value: k, label: p ? keyLabel(p, k) : k }))} onChange={setKey} />
            </Field>
          )}
          <Field label="Layer">
            <Select value={layer} options={layerOpts} onChange={(v) => setLayer(v as Layer)} />
          </Field>
          <Field label="Dominant colours">
            <Segmented label="Dominant colours" value={dom} options={[{ value: 'auto', label: 'by destination' }, { value: 'plain', label: '9 13' }, { value: 'altered', label: '♯9 ♭13' }]} onChange={setDom} />
          </Field>
          <Field label={`Hand around fret ${around}`}>
            <Slider min={3} max={16} value={around} onChange={setAround} />
          </Field>
        </FieldGrid>
        <p className={s.caption}>
          <CText text={reachWords(around, F.hand)} />
        </p>
        {pid === 'custom' && (
          <Field label="Chords (bars split by |, e.g. Dm7 G7 | Cmaj7)">
            <input className={s.input} value={custom} onChange={(e) => setCustom(e.target.value)} />
          </Field>
        )}
      </Section>
      <Section>
        {typeof parsed === 'string' ? (
          <p className={s.errors}>{parsed}</p>
        ) : (
          <Voiced key={parsed.text} V={parsed.V} barsText={parsed.text} title={pid === 'custom' ? 'Your progression' : `${p!.name} in ${keyLabel(p!, key)}`} pattern={pid.includes('blues') ? 'four' : 'split'} />
        )}
      </Section>
    </Page>
  )
}

// ───────────── finder ─────────────

const QUALS = ['maj7', '6', '7', 'm7', 'm6', 'mMaj7', 'm7♭5', '°7', '7sus']
const ROOTS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
const ORDER = ['R', '♭9', '9', '♯9', '♭3', '3', '4', '11', '♯11', '♭5', '5', '♯5', '♭13', '13', '6', '°7', '♭7', '7']

/** /chords/finder — every playable placement of a set of degrees. */
export function FinderPage() {
  const [root, setRoot] = useState('G')
  const [q, setQ] = useState('7')
  const [degs, setDegs] = useState<string[]>(['3', '♭7', '9', '13'])
  const [lo, setLo] = useState(3)
  const sym = root + q
  const c = parseSym(sym)
  const legal = ORDER.filter((d) => {
    const lab = FAM[c.fam][DEG[d]]
    return lab != null && (lab === d || (d === '6' && lab === '13') || (d === '13' && lab === '6') || (d === '11' && lab === '4') || (d === '4' && lab === '11'))
  })
  const F = useFingers()
  const top = Math.min(TOP_FRET, lo + 11)
  const res = useMemo(() => (degs.length >= 2 && degs.length <= 5 ? find(c.root, degs, null, Math.max(1, lo), top, F.hand).filter((f) => f.held).slice(0, 24) : []), [c.root, degs, lo, top, F.hand])
  const toggle = (d: string) => setDegs((xs) => (xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d]))
  return (
    <Page
      label="Tool"
      title="Voicing finder"
      lead="Choose a chord and the degrees you want. The finder tries every string and every order and keeps what your hand can hold (measured in millimetres where the shape sits, so higher frets allow wider shapes; notes rising from string to string), ranked by clarity ([[Law2]]) and ease. This is how the four-string grid of [[Ch14]] was found: the search printed it."
    >
      <Section>
        <FieldGrid>
          <Field label="Root">
            <Select value={root} options={ROOTS.map((r) => ({ value: r, label: r }))} onChange={setRoot} />
          </Field>
          <Field label="Chord">
            <Select value={q} options={QUALS.map((x) => ({ value: x, label: x }))} onChange={(v) => (setQ(v), setDegs([]))} />
          </Field>
          <Field label={`Frets ${lo}–${top}`}>
            <Slider min={1} max={12} value={lo} onChange={setLo} />
          </Field>
        </FieldGrid>
        <p className={s.caption}>
          <CText text={reachWords(lo + 1, F.hand)} />
        </p>
        <Field label="Degrees (2 to 5): the root is optional, the thumb can play it first">
          <span className={s.degPick}>
            {legal.map((d) => (
              <button key={d} type="button" className={degs.includes(d) ? s.degOn : s.deg} onClick={() => toggle(d)}>
                {d}
              </button>
            ))}
          </span>
        </Field>
      </Section>
      <Section>
        <PenKey />
        {res.length === 0 ? (
          <p className={s.caption}>{degs.length < 2 ? 'Pick at least two degrees.' : 'Nothing fits under one hand here. Try fewer notes, drop the root (Law 5) or move the frets.'}</p>
        ) : (
          <div className={s.cards}>
            {res.map((f) => (
              <ShapeCard key={f.shape} I={info(sym, f.shape)} note={f.mud ? `mud ${f.mud}` : 'clear'} />
            ))}
          </div>
        )}
      </Section>
    </Page>
  )
}

// ───────────── checker ─────────────

/** /chords/checker — the method's checks on any shape you type. */
export function CheckerPage() {
  const [sym, setSym] = useState('Cmaj7')
  const [shape, setShape] = useState(() => retuneShape('x-8-x-9-9'))
  const F = useFingers()
  const r = useMemo(() => {
    try {
      return analyse(sym, shape)
    } catch (e) {
      return (e as Error).message
    }
  }, [sym, shape])
  return (
    <Page
      label="Tool"
      title="Shape checker"
      lead={`Type a chord and frets, low string to high (${INST.names.join('‑')}, your bass).`+" The checker works out every note and degree from the frets and tests the shape the way every shape in this method was tested: each note must belong to the chord, the hand must reach it (measured in millimetres at that place on the neck: about four frets in the middle, five and more above the 12th fret), and neighbours below their clear floor are flagged ([[Law2]]). What it cannot test is how the shape feels in your hand and sounds through your rig: those two tests are yours."}
    >
      <Section>
        <FieldGrid>
          <Field label="Chord symbol">
            <input className={s.input} value={sym} onChange={(e) => setSym(e.target.value)} />
          </Field>
          <Field label="Frets (x muted, 0 open, h7 harmonic, a9 artificial harmonic)">
            <input className={s.input} value={shape} onChange={(e) => setShape(e.target.value)} />
          </Field>
        </FieldGrid>
      </Section>
      <Section>
        {typeof r === 'string' ? (
          <p className={s.errors}>{r}</p>
        ) : (
          <div className={s.result}>
            {r.errors.length ? (
              <ul className={s.errors}>
                {r.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : (
              <span className={s.ok}>✓ Every note belongs to {sym}, and the hand can reach it{r.stretch ? ' (a stretch)' : ''}.</span>
            )}
            {r.errors.length === 0 && (
              <div className={s.cards}>
                <ShapeCard I={info(sym, shape)} />
              </div>
            )}
            {r.warnings.length > 0 && (
              <ul className={s.warnings}>
                {r.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            {r.errors.length === 0 && <FingeringList sym={sym} shape={shape} hand={F.hand} />}
            <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>String</th>
                  <th>Fret</th>
                  <th>Pitch</th>
                  <th>Note</th>
                  <th>Degree</th>
                  <th>Register</th>
                </tr>
              </thead>
              <tbody>
                {r.notes.map((n) => (
                  <tr key={n.str}>
                    <td>{STRING_NAMES[n.str]}</td>
                    <td>{n.harmonic ? `harmonic over ${n.fret}` : n.artificial ? `${n.fret}, touched at ${n.fret + 12}` : n.fret}</td>
                    <td>{pitchName(n.midi)}</td>
                    <td>{n.name}</td>
                    <td>{n.deg}</td>
                    <td>{bandsOf(n.midi).join(' / ') || 'above the bands'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        )}
      </Section>
    </Page>
  )
}

/** The fingerings the hand model finds for a shape, best first, with how hard each one is. */
function FingeringList({ sym, shape, hand }: { sym: string; shape: string; hand: 'average' | 'large' }) {
  const I = info(sym, shape)
  const notes = I.a.notes.map((n) => ({ str: n.str, fret: n.fret }))
  const all = fingerings(notes, hand).slice(0, 4)
  const effort = (c: number) => (c < 0.7 ? 'easy' : c < 1.6 ? 'comfortable' : c < 3 ? 'takes practice' : 'a real stretch')
  return (
    <div>
      <p className={s.caption}>
        <CText text={`**Fingering** for ${hand === 'large' ? 'a large' : 'an average'} hand (change it in ⚙ Settings). The hand is measured in millimetres on a 34″ neck, so the same span is easier high up than near the nut ([[Ch10]]).`} />
      </p>
      {all.length === 0 ? (
        <p className={s.errors}>No fingering fits this hand: the reach is too wide. Play the root first and the rest after (Law 5: time is your second hand), or move the shape up the neck.</p>
      ) : (
        <ol className={s.steps}>
          {all.map((f, i) => (
            <li key={i}>
              <CText text={fingerText(I, { f, fingers: f.fingers, barres: f.barres, hand: handOf(notes.map((n) => n.fret), f) })} /> · index at fret {f.pos} · <b>{effort(f.cost)}</b>
              {i === 0 ? ' (shown above)' : ''}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
