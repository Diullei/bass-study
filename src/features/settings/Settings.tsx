import { useState, type ComponentType } from 'react'
import { ChordShape } from '../../notation/ChordShape'
import { FingerKey } from '../../notation/FingerKey'
import { Fretboard } from '../../notation/Fretboard'
import { ShapeRef } from '../../notation/ShapeRef'
import { useHandSize, useInstrument, useLefty, useLowTop, useShapeStyle, useShowFingers } from '../../state/prefs'
import { BASS_TYPES, INST, pitchLabel, TUNE_RANGE, type BassType } from '../../theory/instrument'
import { fingersOf } from '../chords/fingers'
import { info } from '../chords/render'
import { retuneShape } from '../chords/retune'
import { Button, Modal, Segmented, Select } from '../../ui'
import s from './Settings.module.css'

/**
 * One setting of the notebook. To add one: write its control (it reads and saves its own value,
 * like useLefty in state/prefs.ts) and add an entry here. The modal groups entries by `group`.
 */
interface SettingDef {
  id: string
  group: string
  label: string
  help: string
  Control: ComponentType
}

/** The example chord of the settings (Cmaj7, form A), on the current bass. */
const example = () => {
  const shape = retuneShape('x-8-x-9-9')
  const I = info('Cmaj7', shape)
  return { shape, I, labels: I.a.notes.map((n) => n.deg), pens: I.a.notes.map((n) => (n.deg === 'R' ? undefined : 'pen-green')), roots: I.a.notes.map((n) => n.deg === 'R') }
}

const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

/** The bass: its type, then each string's tuning, one half step at a time. */
function InstrumentControl() {
  const [cfg, setCfg] = useInstrument()
  const T = BASS_TYPES[cfg.type]
  const tune = T.open.map((_, i) => cfg.tune[i] ?? 0)
  const set = (i: number, d: number) => setCfg({ ...cfg, tune: tune.map((t, k) => (k === i ? t + d : t)) })
  // a string may not go up to the note of the string above it, nor down to the one below
  const can = (i: number, d: number) => {
    const v = tune[i] + d
    if (Math.abs(v) > TUNE_RANGE) return false
    const m = T.open[i] + v
    if (i > 0 && m <= T.open[i - 1] + tune[i - 1]) return false
    if (i < T.open.length - 1 && m >= T.open[i + 1] + tune[i + 1]) return false
    return true
  }
  const dots = T.open.map((o, str) => ({ str, fret: 0, label: pitchLabel(o + tune[str]).replace(/\d+$/, ''), pen: tune[str] ? 'pen-blue' : undefined }))
  return (
    <div className={s.control}>
      <Select
        aria-label="Type of bass"
        value={cfg.type}
        options={(Object.keys(BASS_TYPES) as BassType[]).map((t) => ({ value: t, label: BASS_TYPES[t].label }))}
        onChange={(v) => setCfg({ type: v as BassType, tune: [] })}
      />
      <div className={s.tuning} role="group" aria-label="Tuning, string by string">
        {[...T.open.keys()].reverse().map((i) => (
          <div key={i} className={s.tuneRow}>
            <span className={s.tuneName}>{T.ids[i]} string</span>
            <Button icon size="sm" variant="pencil" disabled={!can(i, -1)} onClick={() => set(i, -1)} aria-label={`${T.ids[i]} string a half step down`}>
              −
            </Button>
            <b className={s.tuneNote}>{pitchLabel(T.open[i] + tune[i])}</b>
            <Button icon size="sm" variant="pencil" disabled={!can(i, 1)} onClick={() => set(i, 1)} aria-label={`${T.ids[i]} string a half step up`}>
              +
            </Button>
            <span className={s.tuneOff}>{tune[i] ? `${sign(tune[i])} half step${Math.abs(tune[i]) > 1 ? 's' : ''}` : 'standard'}</span>
          </div>
        ))}
        {tune.some(Boolean) && (
          <Button size="sm" variant="pencil" onClick={() => setCfg({ ...cfg, tune: [] })}>
            back to standard tuning
          </Button>
        )}
      </div>
      <div className={s.previewWide} aria-hidden>
        <Fretboard strings={T.open.length} names={INST.names} from={0} to={5} dots={dots} />
      </div>
    </div>
  )
}

function LeftyControl() {
  const [lefty, setLefty] = useLefty()
  return (
    <div className={s.control}>
      <Segmented
        label="Fretboard orientation"
        value={lefty ? 'left' : 'right'}
        options={[
          { value: 'right', label: 'right-handed' },
          { value: 'left', label: 'left-handed' },
        ]}
        onChange={(v) => setLefty(v === 'left')}
      />
      <div className={s.preview} aria-hidden>
        <ChordShape {...(({ shape, labels, pens, roots }) => ({ shape, labels, pens, roots }))(example())} />
      </div>
    </div>
  )
}

function StringOrderControl() {
  const [lowTop, setLowTop] = useLowTop()
  return (
    <div className={s.control}>
      <Segmented
        label="String order"
        value={lowTop ? 'low' : 'high'}
        options={[
          { value: 'high', label: `${INST.names[INST.names.length - 1]} string on top (as in tab)` },
          { value: 'low', label: `${INST.names[0]} string on top (as you look down)` },
        ]}
        onChange={(v) => setLowTop(v === 'low')}
      />
      <div className={s.preview} aria-hidden>
        <ChordShape {...(({ shape, labels, pens, roots }) => ({ shape, labels, pens, roots }))(example())} />
      </div>
    </div>
  )
}

function FingerPreview({ show }: { show: boolean }) {
  const [hand] = useHandSize()
  const E = example()
  const sf = show ? fingersOf(E.I, hand) : null
  return <ChordShape shape={E.shape} labels={E.labels} pens={E.pens} roots={E.roots} {...(sf ? { fingers: sf.fingers, barres: sf.barres, hand: sf.hand } : {})} />
}

function FingersControl() {
  const [show, setShow] = useShowFingers()
  return (
    <div className={s.control}>
      <Segmented
        label="Fingering on chord diagrams"
        value={show ? 'on' : 'off'}
        options={[
          { value: 'on', label: 'show fingers' },
          { value: 'off', label: 'hide' },
        ]}
        onChange={(v) => setShow(v === 'on')}
      />
      <div className={s.preview} aria-hidden>
        <FingerPreview show={show} />
      </div>
      <FingerKey />
    </div>
  )
}

function HandControl() {
  const [hand, setHand] = useHandSize()
  return (
    <div className={s.control}>
      <Segmented
        label="Hand size"
        value={hand}
        options={[
          { value: 'average', label: 'average' },
          { value: 'large', label: 'large' },
        ]}
        onChange={setHand}
      />
    </div>
  )
}

function ShapeStyleControl() {
  const [style, setStyle] = useShapeStyle()
  return (
    <div className={s.control}>
      <Segmented
        label="Chord shapes in text"
        value={style}
        options={[
          { value: 'a', label: 'five cells' },
          { value: 'b', label: 'one line' },
          { value: 'c', label: 'tiny neck' },
        ]}
        onChange={setStyle}
      />
      <p style={{ margin: 0 }} aria-hidden>
        Cmaj7 <ShapeRef shape={retuneShape('x-8-x-9-9')} /> · G13 <ShapeRef shape={retuneShape('8-x-8-9-9')} />
      </p>
    </div>
  )
}

export const SETTINGS: SettingDef[] = [
  {
    id: 'instrument',
    group: 'Your bass',
    label: 'Strings and tuning',
    help: 'The bass every section is drawn for: necks, tab under the staff, chord shapes, fingerings, scale shapes and generated lines. A 5-string can have a low B or a high C. Each string can be tuned up to three half steps away from standard (drop D, a whole step down, …). The chord method is written for B E A D G: on another bass its shapes are moved to the same notes on your strings, and its text says where the rule of five half steps per string (Law 1) does not hold for your tuning.',
    Control: InstrumentControl,
  },
  {
    id: 'lefty',
    group: 'Fretboards',
    label: 'Neck orientation',
    help: 'Left-handed mirrors every neck in the notebook, nut on the right, as a left-handed player sees it. Tab and shape names (x-8-x-9-9) read the same both ways.',
    Control: LeftyControl,
  },
  {
    id: 'lowTop',
    group: 'Fretboards',
    label: 'String order',
    help: 'Which string is drawn at the top of every neck in the notebook. Tab puts the highest string on top, and so do the diagrams by default. Looking down at the bass while you play, the lowest string is the nearest to you, at the top: choose that to see the neck as you see your own. Tab under the staff and shape names (x-8-x-9-9, lowest string first) do not change.',
    Control: StringOrderControl,
  },
  {
    id: 'shapeStyle',
    group: 'Chord shapes',
    label: 'Shapes written in text',
    help: 'How a shape (frets from the lowest string to the highest) is drawn inside sentences and under diagrams. Five cells: every string over its fret, muted strings in pencil. One line: only the strings that sound, a hatched slot for each muted string. Tiny neck: a small drawing of the dots, then the frets.',
    Control: ShapeStyleControl,
  },
  {
    id: 'fingers',
    group: 'Fingering',
    label: 'Fingers on chord diagrams',
    help: 'A yellow tag on each dot is the fretting finger: 1 index, 2 middle, 3 ring, 4 little finger; a grey bar is one finger laid flat across strings (a barre); the bracket under the neck shows which fingers sit at which fret (dashed when it is a stretch). They are suggestions from a hand model, not rules: the shape checker lists the alternatives, and a fingering that is comfortable for you and keeps the common fingers down is a good one.',
    Control: FingersControl,
  },
  {
    id: 'hand',
    group: 'Fingering',
    label: 'Hand size',
    help: 'Fingerings are worked out from the real size of the neck, in millimetres, and from how far fingers can spread. A large hand is allowed wider reaches, so some shapes get an easier fingering and a few more become possible.',
    Control: HandControl,
  },
]

/** The settings of the whole notebook, in a modal. Every value is saved in this browser. */
export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const groups = [...new Set(SETTINGS.map((x) => x.group))]
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="⚙ Settings"
      footer={
        <>
          <span className={s.saved}>Saved in this browser, for every section.</span>
          <Button variant="ink" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      {groups.map((g) => (
        <section key={g} className={s.group}>
          <h3 className={s.groupTitle}>{g}</h3>
          {SETTINGS.filter((x) => x.group === g).map(({ id, label, help, Control }) => (
            <div key={id} className={s.row}>
              <div className={s.text}>
                <b>{label}</b>
                <p>{help}</p>
              </div>
              <Control />
            </div>
          ))}
        </section>
      ))}
    </Modal>
  )
}

/** A sticky note in the bottom-right corner of every page that opens the settings. */
export function Settings() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={s.fab} onClick={() => setOpen(true)} title="Settings" data-hint="left-handed view · fingering" aria-haspopup="dialog">
        <span aria-hidden>⚙</span>
        <span>Settings</span>
      </button>
      <SettingsModal open={open} onClose={() => setOpen(false)} />
    </>
  )
}
