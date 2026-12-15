import { useState } from 'preact/hooks';
import type { AppData } from '../../core/appData';
import { exportJson, importJson } from '../../core/appData';
import { tyrePressurePsi } from '../../core/tyre';
import { CASSETTES, cassetteLabel, withCassette } from '../../core/gears';
import { gearGuide } from '../../core/gearChoice';
import { TYRE_SIZES, tyreSizeFor } from '../../core/tyreSizes';
import { TyreGauge } from '../components/TyreGauge';
import { currentPosition } from '../../platform/gps';

interface Props {
  data: AppData;
  onChange: (d: AppData) => void;
}

const num = (s: string): number | null => {
  const v = Number(s);
  return s.trim() !== '' && Number.isFinite(v) ? v : null;
};

export function TyreCheck({ data, onChange, title = true }: Props & { title?: boolean }) {
  const [wet, setWet] = useState(false);
  const p = data.profile;
  const valid = p.riderKg !== null && p.riderKg > 20 && p.riderKg < 250 && p.tyreMinPsi < p.tyreMaxPsi;
  const psi = valid ? tyrePressurePsi({ riderKg: p.riderKg!, minPsi: p.tyreMinPsi, maxPsi: p.tyreMaxPsi, wet }) : null;
  const setProfile = (patch: Partial<AppData['profile']>) => onChange({ ...data, profile: { ...p, ...patch } });
  return (
    <section class={title ? 'glass card stack' : 'stack'} aria-labelledby={title ? 'tyre-title' : undefined}>
      {title && (
        <h2 id="tyre-title" class="t-heading">
          Tyre check
        </h2>
      )}
      <TyreGauge psi={psi} minPsi={p.tyreMinPsi} maxPsi={p.tyreMaxPsi} />
      <label class="toggle">
        <input type="checkbox" checked={wet} onChange={(e) => setWet(e.currentTarget.checked)} />
        <span>Wet roads (5 PSI less, for grip)</span>
      </label>
      <label class="field">
        <span>Your weight (kg)</span>
        <input
          type="number"
          inputMode="decimal"
          value={p.riderKg ?? ''}
          onChange={(e) => setProfile({ riderKg: num(e.currentTarget.value) })}
        />
        <span class="t-caption">Only used for tyre pressure. It stays on this phone.</span>
      </label>
      <div class="row">
        <label class="field grow">
          <span>Tyre min PSI</span>
          <input
            type="number"
            inputMode="numeric"
            value={p.tyreMinPsi}
            onChange={(e) => setProfile({ tyreMinPsi: num(e.currentTarget.value) ?? p.tyreMinPsi })}
          />
        </label>
        <label class="field grow">
          <span>Tyre max PSI</span>
          <input
            type="number"
            inputMode="numeric"
            value={p.tyreMaxPsi}
            onChange={(e) => setProfile({ tyreMaxPsi: num(e.currentTarget.value) ?? p.tyreMaxPsi })}
          />
        </label>
      </div>
      <p class="t-caption" style={{ margin: 0 }}>
        The range is printed on the side of your tyre, for example "40–65 PSI". 40–65 is the listed range for a Kenda
        700×40c hybrid tyre, like the Crossfire 2's.
      </p>
      {!p.tyreRangeChecked && (
        <>
          <p class="pill-warn">Check your tyre sidewall</p>
          <button class="btn btn-secondary btn-block" onClick={() => setProfile({ tyreRangeChecked: true })}>
            My tyre says this
          </button>
        </>
      )}
    </section>
  );
}

function BikeSetupPanel({ data, onChange }: Props) {
  const b = data.bike;
  const [answer, setAnswer] = useState<string | null>(null);
  const setBike = (patch: Partial<AppData['bike']>) => onChange({ ...data, bike: { ...b, ...patch } });
  const setTeeth = (which: 'front' | 'rear', i: number, v: string) => {
    const n = num(v);
    if (n === null || n < 5 || n > 80) return;
    const arr = [...b[which]];
    arr[i] = Math.round(n);
    setBike({ [which]: arr, verified: false });
  };
  /** Right 1 should be the biggest (easiest) cog if right 1 felt easier, and the smallest if right 8 did. */
  const easyEnd = (easier: 'first' | 'last') => {
    const sorted = [...b.rear].sort((x, y) => y - x);
    setBike({ rear: easier === 'first' ? sorted : sorted.reverse(), verified: false });
    setAnswer(
      easier === 'first'
        ? 'Got it: right 1 is your easiest gear.'
        : 'Got it: right 8 is your easiest gear. The app now numbers gears that way.',
    );
  };
  return (
    <section class="glass card stack" aria-labelledby="bike-title">
      <h2 id="bike-title" class="t-heading">
        Bike setup
      </h2>
      {!b.verified && <p class="pill-warn">Crossfire 2 shop spec — please check</p>}
      <CrossfireCheck {...{ data, onChange }} />
      <p class="t-caption" style={{ margin: 0 }}>
        Tooth counts are stamped on each chainring (by the pedals) and on the cassette cogs (back wheel), e.g. "28T".
        Clean the chain area with a rag to read them.
      </p>
      <fieldset class="teeth">
        <legend>Front chainrings (left 1 → 3)</legend>
        {b.front.map((t, i) => (
          <label key={`f${i}`}>
            <span class="sr-only">Left {i + 1} teeth</span>
            <input type="number" inputMode="numeric" value={t} onChange={(e) => setTeeth('front', i, e.currentTarget.value)} />
          </label>
        ))}
      </fieldset>
      <fieldset class="teeth teeth-rear">
        <legend>Rear cogs (right 1 → 8)</legend>
        {b.rear.map((t, i) => (
          <label key={`r${i}`}>
            <span class="sr-only">Right {i + 1} teeth</span>
            <input type="number" inputMode="numeric" value={t} onChange={(e) => setTeeth('rear', i, e.currentTarget.value)} />
          </label>
        ))}
      </fieldset>
      <label class="field">
        <span>Wheel circumference (metres)</span>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          value={b.wheelCircumferenceM}
          onChange={(e) => {
            const v = num(e.currentTarget.value);
            if (v !== null && v > 1 && v < 3) setBike({ wheelCircumferenceM: v, verified: false });
          }}
        />
        <span class="t-caption">Set from the tyre size above. Only change it if you've measured your wheel.</span>
      </label>
      <div class="stack walk">
        <h3 class="walk-title">Which end is easy?</h3>
        <p style={{ margin: 0 }}>
          Lift the back wheel or ride slowly on flat ground. Shift to right 1, then right 8. Which felt easier to pedal?
        </p>
        <div class="row">
          <button class="btn btn-secondary grow" onClick={() => easyEnd('first')}>
            Right 1
          </button>
          <button class="btn btn-secondary grow" onClick={() => easyEnd('last')}>
            Right 8
          </button>
        </div>
        {answer && (
          <p class="t-secondary" role="status" style={{ margin: 0 }}>
            {answer}
          </p>
        )}
      </div>
      {b.verified ? (
        <p class="t-secondary" style={{ margin: 0 }}>
          ✓ Checked against your bike
        </p>
      ) : (
        <button class="btn btn-primary btn-block" onClick={() => setBike({ verified: true })}>
          I've checked these numbers
        </button>
      )}
    </section>
  );
}

/** Two quick checks that cover the parts of a Crossfire 2 that vary between years. */
function CrossfireCheck({ data, onChange }: Props) {
  const b = data.bike;
  const setBike = (bike: AppData['bike']) => onChange({ ...data, bike: { ...bike, verified: false } });
  const current = cassetteLabel(b);
  const tyre = tyreSizeFor(b.wheelCircumferenceM);
  return (
    <div class="stack walk">
      <h3 class="walk-title">Check your Crossfire 2</h3>
      <p style={{ margin: 0 }}>
        1. Look at the biggest cog on your back wheel. Its tooth count is stamped on it, like "34T".
      </p>
      <div class="row">
        {CASSETTES.map((c) => {
          const big = c.teeth[0]!;
          return (
            <button
              key={c.label}
              class="btn btn-secondary grow"
              aria-pressed={current === c.label}
              onClick={() => setBike(withCassette(b, c.teeth))}
            >
              It says {big}
            </button>
          );
        })}
      </div>
      <p class="t-caption" style={{ margin: 0 }}>
        {current ? `Using the ${current} cassette.` : 'Custom cassette — edit the cogs below.'} Something else? Type
        your numbers into the boxes below.
      </p>
      <div class="field">
        <label for="tyre-size">2. Tyre size</label>
        <select
          id="tyre-size"
          aria-label="Tyre size"
          value={tyre?.label ?? ''}
          onChange={(e) => {
            const t = TYRE_SIZES.find((x) => x.label === e.currentTarget.value);
            if (t) setBike({ ...b, wheelCircumferenceM: t.circumferenceM });
          }}
        >
          {!tyre && <option value="">Custom ({b.wheelCircumferenceM} m)</option>}
          {TYRE_SIZES.map((t) => (
            <option key={t.label} value={t.label}>
              {t.label} ({t.etrto})
            </option>
          ))}
        </select>
        <span class="t-caption">Printed on the side of the tyre, like "700x40c" or "40-622".</span>
      </div>
    </div>
  );
}

const fmtKmh = (k: number) => `${k.toFixed(1)} km/h`;

function GearGuide({ data }: { data: AppData }) {
  const rows = gearGuide(data.bike);
  return (
    <section class="glass card stack" aria-labelledby="guide-title">
      <h2 id="guide-title" class="t-heading">
        Gear guide
      </h2>
      <p class="t-caption" style={{ margin: 0 }}>
        Your speed in each gear when pedalling at a comfortable 70 turns a minute. Easiest top left, hardest bottom
        right. Gears that
        cross the chain are left out.
      </p>
      <ol class="guide">
        {rows.map(({ gear, kmh }) => (
          <li key={`${gear.left}-${gear.right}`} aria-label={`Left ${gear.left}, right ${gear.right}: ${fmtKmh(kmh)}`}>
            <span class="guide-gear">
              L{gear.left} · R{gear.right}
            </span>
            <span class="guide-speed">{fmtKmh(kmh)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function HomePanel({ data, onChange }: Props) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setHere = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const home = await currentPosition();
      onChange({ ...data, home });
      setMsg('Home saved on this phone.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not get your location.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section class="glass card stack" aria-labelledby="home-title">
      <h2 id="home-title" class="t-heading">
        Home
      </h2>
      <p class="t-secondary" style={{ margin: 0 }}>
        {data.home ? 'Your home is set. It never leaves this phone.' : 'Set home while standing at your front door. Used later for the Rides ladder.'}
      </p>
      <div class="row">
        <button class="btn btn-secondary grow" disabled={busy} onClick={() => void setHere()}>
          {busy ? 'Finding you…' : data.home ? 'Set home to here again' : 'Set home to where I am'}
        </button>
        {data.home && (
          <button class="btn btn-secondary" onClick={() => onChange({ ...data, home: null })}>
            Clear
          </button>
        )}
      </div>
      {msg && (
        <p class="t-caption" role="status" style={{ margin: 0 }}>
          {msg}
        </p>
      )}
    </section>
  );
}

function DataPanel({ data, onChange }: Props) {
  const [msg, setMsg] = useState<string | null>(null);
  const doExport = async () => {
    const name = `lincoln-ride-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([exportJson(data)], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch {
        /* cancelled — fall through to download */
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      onChange(importJson(await f.text()));
      setMsg('Imported. Your data has been replaced with the file.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Import failed.');
    }
  };
  return (
    <section class="glass card stack" aria-labelledby="data-title">
      <h2 id="data-title" class="t-heading">
        Your data
      </h2>
      <p class="t-secondary" style={{ margin: 0 }}>
        Everything is stored only on this phone. Export a copy to keep it safe, or to move it to another app.
      </p>
      <div class="row">
        <button class="btn btn-secondary grow" onClick={() => void doExport()}>
          Export
        </button>
        <label class="btn btn-secondary grow">
          Import
          <input
            class="sr-only"
            type="file"
            accept="application/json,.json"
            onChange={(e) => void doImport(e.currentTarget.files?.[0])}
          />
        </label>
      </div>
      {msg && (
        <p class="t-caption" role="status" style={{ margin: 0 }}>
          {msg}
        </p>
      )}
    </section>
  );
}

function RideSettings({ data, onChange }: Props) {
  const on = data.settings.batterySaver;
  return (
    <section class="glass card stack" aria-labelledby="settings-title">
      <h2 id="settings-title" class="t-heading">
        Ride map
      </h2>
      <div class="row setting-row">
        <div class="grow">
          <p id="saver-label" style={{ margin: 0 }}>
            Battery saver
          </p>
          <p id="saver-help" class="t-caption" style={{ margin: 0 }}>
            Flat map instead of 3D, and fewer redraws. Gear tips work the same.
          </p>
        </div>
        <button
          class="switch"
          role="switch"
          aria-checked={on}
          aria-labelledby="saver-label"
          aria-describedby="saver-help"
          onClick={() => onChange({ ...data, settings: { ...data.settings, batterySaver: !on } })}
        >
          <span class="switch-knob" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

function About() {
  return (
    <section class="glass card stack" aria-labelledby="about-title">
      <h2 id="about-title" class="t-heading">
        About
      </h2>
      <p style={{ margin: 0 }}>
        Lincoln Ride is a private cycling coach. No accounts, no tracking, no adverts. Your rides stay on this phone.
      </p>
      <p class="t-caption" style={{ margin: 0 }}>
        Contains OS data © Crown copyright and database right. Height data: OS Terrain 50, Open Government Licence v3.0.
      </p>
      <p class="t-caption" style={{ margin: 0 }}>© OpenStreetMap contributors</p>
      <p class="t-caption" style={{ margin: 0 }}>
        Version {__APP_VERSION__}
      </p>
    </section>
  );
}

export function Me(props: Props) {
  return (
    <main class="screen stack">
      <h1 class="t-title">Me</h1>
      <TyreCheck {...props} />
      <BikeSetupPanel {...props} />
      <GearGuide data={props.data} />
      <HomePanel {...props} />
      <RideSettings {...props} />
      <DataPanel {...props} />
      <About />
    </main>
  );
}
