import { expect, test } from '@playwright/test';
import { newTheme, saved, spot, tap, touch } from './helpers';

const button = (page: import('@playwright/test').Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(({ page }) => newTheme(page));

test('neutral: Tippen ändert nichts und gibt einen Hinweis', async ({ page }) => {
  await tap(page, 1, 32);
  await expect(page.getByRole('status')).toContainText('Zum Schreiben');
  expect((await saved(page)).short).toEqual([]);
});

test('Schreiben durch Tippen, mehrstufig rückgängig', async ({ page }) => {
  await button(page, 'Viertelnote').click();
  await tap(page, 0, 30);
  await button(page, 'Achtelnote').click();
  await tap(page, 1, 32);
  await tap(page, 1.5, 33);
  await expect.poll(async () => (await saved(page)).short).toEqual(['0/1 30', '1/0.5 32', '1.5/0.5 33']);
  await button(page, '↶ Rückgängig').click();
  await button(page, '↶ Rückgängig').click();
  await expect.poll(async () => (await saved(page)).short).toEqual(['0/1 30']);
});

test('erneutes Antippen des Werts schreibt eine Pause', async ({ page }) => {
  await button(page, 'Halbenote').click();
  await button(page, 'Halbenote').click();
  await tap(page, 2, 40);
  await expect.poll(async () => (await saved(page)).short).toEqual(['2/2 P']);
});

test('aus der Palette ziehen setzt die Note über dem Finger', async ({ page }) => {
  const from = (await button(page, 'Viertelnote').boundingBox())!;
  const to = await spot(page, 2, 35);
  const scroll = await page.evaluate(() => scrollY);
  await touch(page, [{ from: [from.x + 30, from.y + 30], to: [to.x, to.y + 52] }]);
  await expect.poll(async () => (await saved(page)).short).toEqual(['2/1 35']);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await expect(button(page, '✎ Schreiben')).toHaveAttribute('aria-pressed', 'true');
});

test('markierte Note: ziehen, Wert, Vorzeichen, Oktave; daneben tippen beendet', async ({ page }) => {
  await button(page, 'Viertelnote').click();
  await tap(page, 0, 30);
  await button(page, '✎ Schreiben').click();
  await tap(page, 0, 30);
  await expect(page.getByRole('button', { name: 'Oktave höher' })).toBeVisible();

  const a = await spot(page, 0, 30);
  const b = await spot(page, 2, 34);
  await touch(page, [{ from: [a.x, a.y], to: [b.x, b.y] }]);
  await expect.poll(async () => (await saved(page)).short).toEqual(['2/1 34']);

  await button(page, 'Halbenote').click();
  await button(page, 'Kreuz').click();
  await page.getByRole('button', { name: 'Oktave höher' }).click();
  await expect.poll(async () => (await saved(page)).notes).toMatchObject([{ t: 2, l: 2, d: 41, a: 1 }]);

  await tap(page, 0, 26);
  await expect(page.getByRole('button', { name: 'Oktave höher' })).toBeHidden();
  expect((await saved(page)).short).toHaveLength(1);
});

test('unmögliche Länge wird abgelehnt statt über den Taktstrich zu gehen', async ({ page }) => {
  await button(page, 'Viertelnote').click();
  await tap(page, 3, 30);
  await tap(page, 3, 30);
  await button(page, 'Halbenote').click();
  await expect(page.getByRole('status')).toContainText('passt nicht mehr in den Takt');
  expect((await saved(page)).short).toEqual(['3/1 30']);
});

test('Radierer löscht; Schreiben schaltet ihn aus', async ({ page }) => {
  await button(page, 'Viertelnote').click();
  await tap(page, 0, 30);
  await tap(page, 2, 30);
  await button(page, '⌫ Radierer').click();
  await tap(page, 0, 30);
  await expect.poll(async () => (await saved(page)).short).toEqual(['2/1 30']);
  await button(page, 'Viertelnote').click();
  await expect(button(page, '⌫ Radierer')).toHaveAttribute('aria-pressed', 'false');
});

test('Haltebogen nur zu einer gleichen Note danach', async ({ page }) => {
  await button(page, 'Viertelnote').click();
  await tap(page, 0, 30);
  await tap(page, 0, 30);
  await button(page, 'Haltebogen').click();
  await expect(page.getByRole('status')).toContainText('gleicher Höhe');
  await tap(page, 3, 40);
  await tap(page, 1, 30);
  await tap(page, 0, 30);
  await button(page, 'Haltebogen').click();
  await expect.poll(async () => (await saved(page)).notes[0]!.tie).toBe(true);
});

test('Taktstrich antippen öffnet die Auswahl, die erste Zählzeit bleibt frei', async ({ page }) => {
  const box = (await page.getByRole('img', { name: /Notensystem/ }).boundingBox())!;
  const barline = box.x + 26 + 27.5 + 4 * 56;
  const y = (await spot(page, 0, 34)).y;
  await page.touchscreen.tap(barline - 3, y);
  await button(page, 'Wiederholung Ende').click();
  await expect.poll(async () => (await saved(page)).score.barlines).toEqual({ 1: 'e' });

  await button(page, 'Viertelnote').click();
  await tap(page, 0, 34);
  await expect.poll(async () => (await saved(page)).short).toEqual(['0/1 34']);
});

test('Tonart, Taktart und Auftakt', async ({ page }) => {
  await page.getByLabel('Tonart').selectOption('F-Dur · D-Moll');
  await page.getByLabel('Taktart und Auftakt').selectOption('3/4');
  await page.getByLabel('Taktart und Auftakt').selectOption({ label: 'Auftakt: 1 Viertel' });
  await expect.poll(() => saved(page)).toMatchObject({ key: -1, meter: '3/4', score: { pickup: 48 } });
  await button(page, 'Viertelnote').click();
  await tap(page, 0, 30);
  await expect.poll(async () => (await saved(page)).short).toEqual(['2/1 30']);
});

test('senkrecht wischen scrollt die Seite, auch über dem Notensystem', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 500 });
  const p = await spot(page, 1, 34);
  await touch(page, [{ from: [p.x, p.y], to: [p.x + 5, p.y - 150] }]);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(80);
});

test('eine Note senkrecht ziehen scrollt die Seite nicht', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 500 });
  await button(page, 'Viertelnote').click();
  await page.evaluate(() => scrollTo(0, 0));
  await tap(page, 1, 30);
  await tap(page, 1, 30);
  const a = await spot(page, 1, 30);
  const before = await page.evaluate(() => scrollY);
  await touch(page, [{ from: [a.x, a.y], to: [a.x, a.y - 66] }]);
  await expect.poll(async () => (await saved(page)).short).toEqual(['1/1 36']);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test('mit zwei Fingern zoomen, höchstens vier Takte sichtbar', async ({ page }) => {
  const numbers = async () => {
    const box = (await page.getByRole('img', { name: /Notensystem/ }).boundingBox())!;
    const xs = await page.locator('.staff-view .number').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
    return xs.filter((x) => x >= box.x && x < box.x + box.width).length;
  };
  const p = await spot(page, 1.5, 34);
  await touch(page, [
    { from: [p.x - 90, p.y], to: [p.x - 10, p.y] },
    { from: [p.x + 90, p.y], to: [p.x + 10, p.y] },
  ]);
  await expect.poll(numbers).toBe(4);
  await touch(page, [
    { from: [p.x - 10, p.y], to: [p.x - 90, p.y] },
    { from: [p.x + 10, p.y], to: [p.x + 90, p.y] },
  ]);
  await expect.poll(numbers).toBeLessThanOrEqual(2);
  expect((await saved(page)).short).toEqual([]);
});

test('Zurück-Geste führt zur Liste, der Titel bleibt', async ({ page }) => {
  await page.getByLabel('Titel').fill('Mein Thema');
  await page.keyboard.press('Enter');
  await page.goBack();
  await expect(page.getByRole('button', { name: /Mein Thema/ })).toBeVisible();
});
