import { expect, type Page } from '@playwright/test';
import type { Entry } from '../src/model/types';

/** Gespeicherter Stand des einzigen Eintrags, Zeiten in Vierteln. */
export async function saved(page: Page) {
  const [entry] = await page.evaluate(
    () =>
      new Promise<Entry[]>((resolve) => {
        const open = indexedDB.open('notate');
        open.onsuccess = () => {
          const all = open.result.transaction('entries').objectStore('entries').getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result);
          };
        };
      }),
  );
  const notes = entry!.score.notes
    .map((n) => ({ ...n, t: n.t / 48, l: n.l / 48 }))
    .sort((a, b) => a.t - b.t || a.d - b.d);
  return { ...entry!, notes, short: notes.map((n) => `${n.t}/${n.l} ${n.r ? 'P' : n.d}`) };
}

export async function newTheme(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: '+ Neues Thema' }).click();
  await expect(page.getByLabel('Titel')).toBeFocused();
  await page.keyboard.press('Enter');
}

const STEP = 11;
const QUARTER = 56;
/** Bildschirmposition eines Notenkopfs im ersten Takt bei Anfangszoom. */
export async function spot(page: Page, quarter: number, d: number) {
  const box = (await page.getByRole('img', { name: /Notensystem/ }).boundingBox())!;
  return { x: box.x + 26 + 27.5 + 13 + quarter * QUARTER, y: box.y + 62 + (45 - d) * STEP };
}

export async function tap(page: Page, quarter: number, d: number) {
  const { x, y } = await spot(page, quarter, d);
  await page.touchscreen.tap(x, y);
}

/** Echte Berührungen über das Browserprotokoll, damit auch Scrollen und Zoomen echt sind. */
export async function touch(page: Page, fingers: { from: [number, number]; to: [number, number] }[], steps = 12) {
  const cdp = await page.context().newCDPSession(page);
  const at = (k: number) =>
    fingers.map(({ from, to }, id) => ({ id, x: from[0] + ((to[0] - from[0]) * k) / steps, y: from[1] + ((to[1] - from[1]) * k) / steps }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let k = 1; k <= steps; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
