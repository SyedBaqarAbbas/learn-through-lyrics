import { expect, test } from '@playwright/test';
import { mockTvPlayer } from './tvPlayer';

test('the header switches designs by keyboard and remembers the choice on this browser', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const legacy = page.getByRole('button', { name: 'Legacy', exact: true });
  const modern = page.getByRole('button', { name: 'Modern', exact: true });
  const search = page.getByRole('searchbox');
  await expect(legacy).toBeInViewport();
  await search.fill('On the coast');
  await legacy.press('Enter');
  await expect(modern).toBeFocused();
  await expect(page.getByRole('heading', { name: /Master Any Language/ })).toBeVisible();
  await expect(search).toHaveValue('On the coast');
  await page.reload();
  await expect(modern).toBeInViewport();
  await modern.press('Enter');
  await expect(legacy).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'A trip to the sea' })).toBeVisible();
  await expect(legacy).toBeInViewport();
});

test('a design change preserves import, the playing recording and a partial answer', async ({ page }) => {
  await mockTvPlayer(page);
  await page.route('https://img.youtube.com/**', route => route.abort());
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Paste link').click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill('https://youtu.be/abcdefghijk');
  await button('Upload subtitles').click();
  const title = page.getByLabel(/Lesson name/);
  await title.fill('Coastal Ride');
  await button('Legacy').click();
  await expect(title).toHaveValue('Coastal Ride');
  await page.locator('input[accept*=".csv"]').setInputFiles({
    name: 'coast.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Start,Duration,Text\n0,6,rain falls softly\n6,6,clouds gather slowly'),
  });
  await page.waitForFunction(() => !!window.tvPlayer);
  await page.getByTitle('Click to Play/Pause').click();
  const player = await page.evaluateHandle(() => window.tvPlayer);
  await button('Modern').click();
  expect(await page.evaluate(before => window.tvPlayer === before, player)).toBe(true);
  expect(await player.evaluate(p => p.getPlayerState())).toBe(1);

  await page.getByRole('button', { name: /^typing$/i }).click();
  const answer = page.getByRole('textbox', { name: 'Type missing word' });
  await answer.fill('draft');
  await button('Legacy').click();
  await expect(answer).toHaveValue('draft');
  await button('Modern').click();
  await expect(answer).toHaveValue('draft');
  await button('Home').click();
  await expect(page.getByRole('button', { name: /^Open Coastal Ride/ })).toBeVisible();
});

test('the switch remains usable without browser storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage is blocked', 'SecurityError'); },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Legacy', exact: true }).click();
  await page.getByRole('button', { name: 'Modern', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
});
