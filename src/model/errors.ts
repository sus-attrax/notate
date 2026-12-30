/** Fehler, dessen Text direkt angezeigt werden darf. */
export class UserError extends Error {}

export function errorText(e: unknown): string {
  if (e instanceof UserError) return e.message;
  const name = e instanceof Error || e instanceof DOMException ? e.name : '';
  switch (name) {
    case 'QuotaExceededError':
      return 'Der Speicher ist voll. Bitte Platz auf dem Handy schaffen und noch einmal versuchen.';
    case 'NotAllowedError':
      return 'Das Mikrofon ist nicht freigegeben. Bitte in den App-Einstellungen erlauben.';
    case 'NotFoundError':
      return 'Es wurde kein Mikrofon gefunden.';
    case 'NotReadableError':
      return 'Das Mikrofon wird gerade von einer anderen App benutzt.';
    default:
      return `Das hat nicht geklappt (${e instanceof Error ? e.message : String(e)}).`;
  }
}
