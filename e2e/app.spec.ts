import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('Aufnahme ist vollständig und abspielbar', async ({ page }) => {
  await page.getByText('Mikrofon testen').click();
  await page.getByRole('button', { name: 'REC' }).click();
  await expect(page.getByRole('button', { name: /Stopp · 3 s/ })).toBeVisible();
  await page.getByRole('button', { name: /Stopp/ }).click();
  await expect(page.getByText('✓ Vollständig')).toBeVisible();
});

test('hält den Bildschirm an und meldet eine Unterbrechung', async ({ page }) => {
  await page.evaluate(() => {
    const log: string[] = ((window as any).log = []);
    Object.defineProperty(navigator, 'wakeLock', {
      value: { request: async () => (log.push('an'), { release: async () => void log.push('aus') }) },
    });
  });
  const setVisibility = (state: string) =>
    page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await page.getByText('Mikrofon testen').click();
  await page.getByRole('button', { name: 'REC' }).click();
  await expect(page.getByRole('button', { name: /Stopp · 1 s/ })).toBeVisible();
  await setVisibility('hidden');
  await page.waitForTimeout(1000);
  await setVisibility('visible');
  await page.getByRole('button', { name: /Stopp/ }).click();
  await expect(page.getByText('war der Bildschirm 1 s aus')).toBeVisible();
  expect(await page.evaluate(() => (window as any).log)).toEqual(['an', 'an', 'aus']);
});

test('Backup des Prototyps einlesen, sichern, nach Neustart noch da', async ({ page }) => {
  const backup = {
    app: 'notate',
    v: 1,
    folders: [],
    goals: [{ id: 'g', text: 'Etüde', created: 1, hist: [] }],
    recs: [{ id: 'r', title: 'Riff', created: 1, blob: { d: 'data:audio/webm;base64,AAAA', t: 'audio/webm' }, dur: 1, notes: [] }],
  };
  await page.locator('input[type=file]').setInputFiles({
    name: 'Notate-Backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByRole('status')).toHaveText('2 Einträge übernommen');

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Sichern' }).click();
  const saved = JSON.parse(await readFile(await (await downloading).path(), 'utf8'));
  expect(saved).toMatchObject({ app: 'notate', v: 2, audio: [{ id: 'r', data: 'AAAA' }] });

  await page.reload();
  await expect(page.getByText('Riff')).toBeVisible();
});

test('fremde Datei ergibt eine verständliche Meldung', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('hallo') });
  await expect(page.getByRole('status')).toHaveText('Diese Datei ist kein Notate-Backup.');
});

test('läuft ohne Internet', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Notate' })).toBeVisible();
});
