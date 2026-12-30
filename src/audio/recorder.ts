export interface Recording {
  blob: Blob;
  /** Sekunden zwischen Start und Stopp laut Uhr */
  elapsed: number;
}

export class Recorder {
  readonly startedAt = Date.now();
  readonly finished: Promise<Recording>;

  private constructor(
    private stream: MediaStream,
    private media: MediaRecorder,
  ) {
    const chunks: Blob[] = [];
    media.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    this.finished = new Promise((resolve) => {
      media.onstop = () => {
        for (const t of stream.getTracks()) t.stop();
        resolve({
          blob: new Blob(chunks, { type: media.mimeType || 'audio/webm' }),
          elapsed: (Date.now() - this.startedAt) / 1000,
        });
      };
    });
    // Nimmt das System das Mikrofon weg (Anruf), bleibt das bisher Aufgenommene erhalten.
    stream.getAudioTracks()[0]!.onended = () => this.stop();
    media.start(1000);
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

  get active() {
    return this.stream.active;
  }
}

export async function audioDuration(blob: Blob): Promise<number> {
  const ctx = new OfflineAudioContext(1, 1, 44100);
  return (await ctx.decodeAudioData(await blob.arrayBuffer())).duration;
}
