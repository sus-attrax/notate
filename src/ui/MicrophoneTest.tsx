import { useEffect, useState } from 'preact/hooks';
import { audioDuration, Recorder } from '../audio/recorder';
import { toastError } from './toast';

/** Handytest aus Schritt 1, bis die richtige Aufnahme kommt (Schritt 5). */
export function MicrophoneTest() {
  const [recorder, setRecorder] = useState<Recorder | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ url: string; text: string } | null>(null);

  useEffect(() => {
    if (!recorder) return;
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - recorder.startedAt) / 1000)), 250);
    return () => clearInterval(timer);
  }, [recorder]);

  const start = async () => {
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
  };

  return (
    <details class="test">
      <summary>Mikrofon testen</summary>
      <p>REC antippen und das Handy zwei Minuten liegen lassen. Der Bildschirm muss anbleiben.</p>
      {recorder ? (
        <button class="rec" onClick={() => recorder.stop()}>
          ■ Stopp · {seconds} s
        </button>
      ) : (
        <button class="rec" onClick={() => start().catch(toastError)}>
          REC
        </button>
      )}
      {result && (
        <>
          <p>{result.text}</p>
          <audio controls src={result.url} />
        </>
      )}
    </details>
  );
}
