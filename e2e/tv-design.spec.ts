import { expect, test } from '@playwright/test';
import { track } from './musicFixture';
import { mockTvPlayer, openTvLesson } from './tvPlayer';

test('the TV shelf scrolls to the right lesson and removes only that copy', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.route('https://*.ytimg.com/**', route => route.abort());
  await page.goto('/tv.html');
  await expect(page.getByRole('button', { name: 'Open lesson' })).toBeFocused();
  await page.evaluate(async track => {
    const db = await new Promise<IDBDatabase>(resolve => {
      const open = indexedDB.open('LTL_Database_v1');
      open.onsuccess = () => resolve(open.result);
    });
    const tx = db.transaction('projects', 'readwrite');
    for (let i = 0; i < 9; i++) {
      const videoId = 'abcdefghij' + i;
      const date = new Date(2026, 0, 9 - i).toISOString();
      tx.objectStore('projects').put({
        id: videoId, youtubeVideoId: videoId, youtubeUrl: '', title: 'Song ' + i + ' — Band',
        createdAt: date, updatedAt: date, tracks: [track],
      });
    }
    await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); });
    db.close();
  }, track);
  await page.reload();
  const songs = page.locator('.project');
  await expect(songs).toHaveCount(9);
  await expect(page.locator('.shelf')).toHaveCSS('column-gap', '32px');
  await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await expect(songs.last()).toBeFocused();
  await expect(songs.last()).toBeInViewport({ ratio: .999999 });
  await expect(songs.last().locator('.artwork img')).toBeHidden();
  await expect(songs.last().locator('.artwork svg')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Remove Song 8' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(songs.last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(songs).toHaveCount(8);
  await expect(songs.last()).toContainText('Song 7');
});

test('on-screen search keyboard keeps the query and consumes Back once', async ({ page }) => {
  await page.goto('/tv.html');
  await page.getByRole('button', { name: 'Search music' }).click();
  const keyboard = page.getByRole('button', { name: 'On-screen keyboard' });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(keyboard).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '1', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(keyboard).toBeFocused();
  await expect(page.getByRole('searchbox')).toHaveValue('q');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Search music' })).toBeFocused();
});

test('Karaoke follows the clock, respects reduced motion and wakes on the first arrow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/tv.html');
  await page.getByRole('button', { name: 'Open lesson' }).click();
  await page.getByRole('button', { name: 'Karaoke' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeFocused();
  await page.clock.fastForward(4500);
  await expect(page.locator('.transport')).toHaveCSS('opacity', '0');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.transport')).toHaveCSS('opacity', '1');
  await expect(page.getByRole('button', { name: 'Next line' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.verse h2')).toContainText('The sky was pink');
  await expect(page.locator('.verse')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.now')).toHaveCount(1);
});

test('featured artwork requests a large cover with a fallback for older recordings', async ({ page }) => {
  let available = false;
  const requests: string[] = [];
  await page.route('https://i.ytimg.com/**', route => {
    const size = route.request().url().split('/').pop()!;
    if (size === 'mqdefault.jpg') return route.abort();
    requests.push(size);
    if (!available && size === 'maxresdefault.jpg') return route.abort();
    return route.fulfill({ path: 'src/tv/train.webp' });
  });
  await mockTvPlayer(page);
  await openTvLesson(page);
  await page.getByRole('button', { name: 'Quiz', exact: true }).click();
  await expect(page.locator('.choices button').first()).toBeFocused();
  for (const expected of ['hqdefault.jpg', 'maxresdefault.jpg']) {
    await page.reload();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
    const cover = page.locator('.hero img');
    await expect(cover).toHaveAttribute('src', 'https://i.ytimg.com/vi/abcdefghijk/' + expected);
    await expect.poll(() => cover.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(120);
    available = true;
  }
  expect(requests).toEqual(['maxresdefault.jpg', 'hqdefault.jpg', 'maxresdefault.jpg']);
});
