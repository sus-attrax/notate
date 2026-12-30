import { useEffect, useRef, useState } from 'preact/hooks';
import { audioContext } from '../audio/context';
import { audioDuration, Recorder } from '../audio/recorder';
import { readBackup, writeBackup } from '../model/backup';
import { errorText } from '../model/errors';
import type { Entry, Kind, Library } from '../model/types';
import { midiPitch } from '../notation/pitch';
import type { Store } from '../storage/db';
import { download } from './download';

const KIND: Record<Kind, string> = {
  recording: 'Aufnahme',
  theme: 'Thema',
  variation: 'Variation',
  ostinato: 'Ostinato',
  goal: 'Übeziel',
};

/** Vorläufige Seite für Schritt 1. Wird in Schritt 2 durch die richtige Oberfläche ersetzt. */
export function PhoneTest({ store }: { store: Store }) {
  const [message, setMessage] = useState('');
  const guard = (work: () => Promise<void>) => () => {
    setMessage('');
    work().catch((e: unknown) => setMessage(errorText(e)));
  };
  return (
    <>
      <h1>Notate</h1>
      <p class="mut">Testversion, Schritt 1</p>
      {message && (
        <p class="err" role="alert">
          {message}
        </p>
      )}
      <Microphone guard={guard} />
      <Sound guard={guard} />
      <Backup store={store} guard={guard} />
      <p class="mut">Version {__VERSION__}</p>
    </>
  );
}

type Guard = (work: () => Promise<void>) => () => void;

function Microphone({ guard }: { guard: Guard }) {
  const [recorder, setRecorder] = useState<Recorder | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ url: string; text: string } | null>(null);

  useEffect(() => {
    if (!recorder) return;
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - recorder.startedAt) / 1000)), 250);
    return () => clearInterval(timer);
  }, [recorder]);

  const start = guard(async () => {
    const r = await Recorder.start();
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);
    setSeconds(0);
    setRecorder(r);
    const { blob, elapsed, gaps } = await r.finished;
    setRecorder(null);
    const url = URL.createObjectURL(blob);
    setResult({ url, text: 'Aufnahme wird geprüft …' });
    const dur = await audioDuration(blob);
    const ok = Math.abs(dur - elapsed) < 2 && !gaps.length;
    const off = gaps.map((g) => ` Ab ${g.at.toFixed(0)} s war der Bildschirm ${g.dur.toFixed(0)} s aus.`).join('');
    setResult({
      url,
      text: `${ok ? '✓ Vollständig' : '✗ Hier fehlt vermutlich etwas'}: ${dur.toFixed(0)} von ${elapsed.toFixed(0)} Sekunden.${off}`,
    });
  });

  return (
    <section>
      <h2>1. Mikrofon</h2>
      <p>REC antippen und das Handy zwei Minuten liegen lassen. Der Bildschirm muss anbleiben.</p>
      {recorder ? (
        <button class="rec" onClick={() => recorder.stop()}>
          ■ Stopp · {seconds} s
        </button>
      ) : (
        <button class="rec" onClick={start}>
          REC
        </button>
      )}
      {result && (
        <>
          <p role="status">{result.text}</p>
          <audio controls src={result.url} />
        </>
      )}
    </section>
  );
}

function Sound({ guard }: { guard: Guard }) {
  const play = guard(async () => {
    const ctx = await audioContext();
    const t0 = ctx.currentTime + 0.05;
    [28, 29, 30, 31, 32, 33, 34, 35].forEach((d, i) => {
      const osc = new OscillatorNode(ctx, { type: 'triangle', frequency: 440 * 2 ** ((midiPitch(d, 0) - 69) / 12) });
      const gain = new GainNode(ctx, { gain: 0 });
      const t = t0 + i * 0.3;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.3, t + 0.02);
      gain.gain.linearRampToValueAtTime(0, t + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  });
  return (
    <section>
      <h2>2. Ton</h2>
      <p>C-Dur-Tonleiter ohne Knacken, auch mit Kopfhörern. Der Klang ist nur ein Platzhalter.</p>
      <button onClick={play}>▶ Tonleiter</button>
    </section>
  );
}

function Backup({ store, guard }: { store: Store; guard: Guard }) {
  const [library, setLibrary] = useState<Library>({ entries: [], folders: [] });
  const [status, setStatus] = useState('');
  const player = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState('');

  const reload = async () => setLibrary(await store.load());
  useEffect(guard(reload), [store]);

  const restore = (input: HTMLInputElement) =>
    guard(async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      setStatus('Backup wird eingelesen …');
      try {
        const { entries } = await readBackup(file, store);
        setStatus(`✓ ${entries.length} Einträge übernommen`);
      } catch (e) {
        setStatus('');
        throw e;
      }
      await reload();
    })();

  const save = guard(async () => {
    const blob = await writeBackup(library, (id) => store.loadAudio(id));
    download(blob, `Notate-Backup-${new Date().toISOString().slice(0, 10)}.json`);
  });

  const listen = (e: Entry) =>
    guard(async () => {
      const blob = e.audio && (await store.loadAudio(e.audio.id));
      if (!blob) return;
      if (url) URL.revokeObjectURL(url);
      setUrl(URL.createObjectURL(blob));
      requestAnimationFrame(() => void player.current?.play());
    });

  return (
    <section>
      <h2>3. Daten</h2>
      <p>Backup aus dem Prototyp wiederherstellen, dann sichern und nachsehen, ob die Datei unter „Downloads“ liegt.</p>
      <div class="row">
        <label class="button">
          ⤒ Wiederherstellen
          <input type="file" accept=".json,application/json" onChange={(e) => restore(e.currentTarget)} />
        </label>
        <button onClick={save} disabled={!library.entries.length}>
          ⤓ Sichern
        </button>
      </div>
      {status && <p role="status">{status}</p>}
      {url && <audio ref={player} controls src={url} />}
      <ul>
        {library.entries.map((e) => (
          <li key={e.id}>
            <span>
              {e.title}
              <small>
                {KIND[e.kind]}
                {e.score.notes.length > 0 && ` · ${e.score.notes.length} Noten`}
              </small>
            </span>
            {e.audio && (
              <button onClick={listen(e)} aria-label={`${e.title} anhören`}>
                ▶
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
