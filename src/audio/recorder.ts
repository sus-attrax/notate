export interface Recording {
  blob: Blob;
  /** Sekunden zwischen Start und Stopp laut Uhr */
  elapsed: number;
  /** Zeiten mit gesperrtem Bildschirm oder anderer App. Dort nimmt Android nicht zuverlässig auf. */
  gaps: Gap[];
}

export interface Gap {
  /** Sekunden seit dem Start */
  at: number;
  dur: number;
}

export class Recorder {
  readonly startedAt = Date.now();
  readonly finished: Promise<Recording>;

  private constructor(
    stream: MediaStream,
    private media: MediaRecorder,
  ) {
    const chunks: Blob[] = [];
    const gaps: Gap[] = [];
    const seconds = () => (Date.now() - this.startedAt) / 1000;

    // Solange aufgenommen wird, schaltet sich der Bildschirm nicht von selbst aus.
    let wakeLock: WakeLockSentinel | undefined;
    const keepAwake = async () => {
      try {
        wakeLock = await navigator.wakeLock.request('screen');
        if (media.state === 'inactive') await wakeLock.release();
      } catch {
        // z. B. im Energiesparmodus nicht erlaubt; die Lücke wird unten trotzdem erkannt
      }
    };
    let hiddenAt: number | null = null;
    const endGap = () => {
      if (hiddenAt !== null) gaps.push({ at: hiddenAt, dur: seconds() - hiddenAt });
      hiddenAt = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt ??= seconds();
      else {
        endGap();
        void keepAwake(); // das System gibt die Sperre beim Verlassen frei
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    media.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    this.finished = new Promise((resolve) => {
      media.onstop = () => {
        for (const t of stream.getTracks()) t.stop();
        document.removeEventListener('visibilitychange', onVisibility);
        void wakeLock?.release();
        endGap();
        resolve({
          blob: new Blob(chunks, { type: media.mimeType || 'audio/webm' }),
          elapsed: seconds(),
          gaps,
        });
      };
    });
    // Nimmt das System das Mikrofon weg (Anruf), bleibt das bisher Aufgenommene erhalten.
    stream.getAudioTracks()[0]!.onended = () => this.stop();
    media.start(1000);
    void keepAwake();
  }

  static async start(): Promise<Recorder> {
    // Die Sprachfilter des Handys würden Musik verfälschen.
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    try {
      return new Recorder(stream, new MediaRecorder(stream));
    } catch (e) {
      for (const t of stream.getTracks()) t.stop();
      throw e;
    }
  }

  stop() {
    if (this.media.state !== 'inactive') this.media.stop();
  }
}

export async function audioDuration(blob: Blob): Promise<number> {
  const ctx = new OfflineAudioContext(1, 1, 44100);
  return (await ctx.decodeAudioData(await blob.arrayBuffer())).duration;
}
