let ctx: AudioContext | undefined;

/** Ein dauerhafter Audiokanal für die ganze App. Nur nach einer Berührung aufrufen. */
export async function audioContext(): Promise<AudioContext> {
  ctx ??= new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state !== 'running') await ctx.resume();
  return ctx;
}
