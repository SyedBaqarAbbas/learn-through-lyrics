import { expect, test, type Page } from '@playwright/test';
import { song, track } from './musicFixture';
import { mockTvPlayer } from './tvPlayer';

async function checkHome(page: Page) {
  await expect(page.getByRole('searchbox')).toBeInViewport();
  await expect(page.getByRole('main')).not.toContainText(/LRCLIB|copyright|\.json/i);
  const footer = page.getByRole('contentinfo');
  await expect(footer).toContainText(/non-commercial/i);
  await expect(footer).toContainText(/copyright/i);
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole('link', { name: 'Docs' }).press('Tab');
  await expect(page.getByRole('button', { name: 'Legal Notice' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Direct Profile Takedown Contact')).toBeVisible();
  await page.getByRole('button', { name: 'I Understand' }).press('Enter');
  await expect(page.getByText('Direct Profile Takedown Contact')).toBeHidden();
}

test('Starter review survives reload and opens only the missed question', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Try a starter lesson/ }).click();
  const lesson = page.getByRole('dialog', { name: 'The Last Train' });
  const choose = (name: string) => lesson.getByRole('button', { name, exact: true }).click();
  await page.getByRole('dialog', { name: 'Starter lesson' }).getByRole('button', { name: 'train' }).click();
  await choose('sea');
  await choose('sky');
  await expect(lesson).toContainText('1 of 2 correct on the first try · 1 corrected');
  await lesson.getByRole('button', { name: /Continue English practice/ }).click();
  await choose('bag');
  await choose('map');
  await choose('Choose a song');
  await page.reload();

  const starter = page.getByRole('button', { name: /Starter complete · 1 corrected/ });
  await expect(starter).toBeVisible();
  const review = page.getByRole('button', { name: 'Review missed words (1)' });
  await review.press('Enter');
  await expect(lesson).toContainText('Question 1 of 1');
  await choose('sky');
  await expect(lesson).toContainText('Review complete!');
  await choose('Choose a song');
  await expect(page.getByRole('button', { name: 'Review again · 1 previously missed word' })).toBeFocused();
  await page.reload();
  await expect(starter).toContainText('Reviewed');
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`Keyboard starter returns to song search at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const start = page.getByRole('button', { name: /Try a starter lesson/ });
    await expect(start).toBeInViewport();
    await expect(start).toContainText('English');
    await expect(start).toContainText('2 questions · No audio or files needed');
    await expect(page.getByRole('searchbox')).toBeInViewport();
    await start.press('Enter');
    const opening = page.getByRole('dialog', { name: 'Starter lesson' });
    const lesson = page.getByRole('dialog', { name: 'The Last Train' });
    await expect(opening).toContainText('Question 1 of 2');
    await opening.getByRole('button', { name: 'train' }).press('Enter');
    await expect(lesson).toContainText('Question 2 of 2');
    const sea = lesson.getByRole('button', { name: 'sea' });
    await sea.press('Enter');
    await lesson.getByRole('button', { name: 'Show clue' }).press('Enter');
    await expect(lesson.getByRole('note')).toBeInViewport();
    await expect(lesson).toContainText('The ____ was pink above the trees.');
    await expect(sea).toBeDisabled();
    await lesson.getByRole('button', { name: 'sky' }).press('Enter');
    await expect(lesson.getByText('Starter complete!')).toBeInViewport();
    await lesson.getByRole('button', { name: 'Choose a song' }).press('Enter');
    await expect(lesson).toBeHidden();
    await expect(start).toBeFocused();
    await expect(page.getByRole('searchbox')).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'Recent lessons' })).toHaveCount(0);
    await start.press('Enter');
    await expect(opening).toContainText('Question 1 of 2');
    await page.keyboard.press('Escape');
    await expect(opening).toBeHidden();
  });

  test(`Home keeps song search ahead of legal and backup details at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockTvPlayer(page);
    await page.route('https://*.ytimg.com/**', route => route.abort());
    await page.route('https://img.youtube.com/**', route => route.abort());
    await page.route('**/api/music/search?*', route => route.fulfill({ json: [song] }));
    await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: track }));
    await page.goto('/');
    await checkHome(page);
    const footer = page.getByRole('contentinfo');
    const restore = footer.getByLabel('Restore Backup (.json)');
    await expect(footer.getByText('Restore Backup', { exact: true })).toBeVisible();
    await expect(footer.getByRole('button', { name: 'Clear saved data' })).toHaveCount(0);

    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Videos' }).press('Tab');
    await expect(restore).toBeFocused();
    await restore.press('Enter');
    const file = await chooser;
    expect(await file.element().getAttribute('accept')).toBe('.json');
    await file.setFiles([]);

    const search = page.getByRole('searchbox');
    await search.fill(song.title);
    await search.press('Enter');
    await page.getByRole('button', { name: /^Test Song/ }).press('Enter');
    await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
    await page.getByRole('button', { name: 'Home' }).press('Enter');
    await expect(page.getByRole('heading', { name: 'Recent lessons' })).toBeInViewport();
    const starter = page.getByRole('button', { name: /Try a starter lesson.*English/ });
    await expect(starter).toBeInViewport();
    await expect(starter).toContainText('2 questions · No audio or files needed');
    await expect(search).toHaveValue(song.title);
    await expect(page.getByText('2 lines', { exact: true })).toBeVisible();
    await expect(page.getByText('Synced lyrics', { exact: true })).toBeVisible();
    await checkHome(page);

    await page.getByRole('button', { name: 'Delete lesson' }).press('Tab');
    await expect(restore).toBeFocused();
    await page.keyboard.press('Tab');
    const clear = footer.getByRole('button', { name: 'Clear saved data' });
    await expect(clear).toBeFocused();
    page.once('dialog', dialog => dialog.dismiss());
    await page.keyboard.press('Enter');

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Recent lessons' })).toBeInViewport();
    await expect(page.getByRole('button', { name: /^Open Test Song/ })).toBeInViewport();
    await expect(starter).toBeInViewport();
  });
}

test('a perfect starter followed by a bag correction offers review immediately and after reload', async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort();
  });
  await page.goto('/');
  const lesson = page.getByRole('dialog');
  const choose = (name: string) => lesson.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: /Try a starter lesson/ }).click();
  await choose('train');
  await choose('sky');
  await expect(lesson).toContainText('2 of 2 correct on the first try · 0 corrected');
  await lesson.getByRole('button', { name: /Continue English practice/ }).click();
  const bag = lesson.getByRole('button', { name: 'bag', exact: true });
  await bag.locator('..').getByRole('button').filter({ hasNotText: /^bag$/ }).first().click();
  await choose('bag');
  await choose('map');
  await expect(lesson).toContainText('1 of 2 correct on the first try · 1 corrected');
  await choose('Review missed words (1)');
  await expect(lesson).toContainText('Question 1 of 1');
  await expect(lesson).toContainText('I put my ____ beside the door.');
  await choose('Choose a song');
  await page.reload();
  await page.getByRole('button', { name: 'Review missed words (1)' }).click();
  await expect(lesson).toContainText('Question 1 of 1');
  await choose('bag');
  await expect(lesson).toContainText('Review complete!');
  await expect(lesson).toContainText('0 words to review');
  await choose('Back to Home');
  await page.reload();
  await expect(page.getByRole('button', { name: /Try a starter lesson/ })).toContainText('1 corrected · 0 words to review');
  await page.getByRole('button', { name: 'Review again · 1 previously missed word' }).click();
  await expect(bag).toBeVisible();
});

test('offline keyboard answers confirm in context through practice and review', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/');
  const start = page.getByRole('button', { name: /Try a starter lesson/ });
  await expect(start).toBeVisible();
  await page.context().setOffline(true);
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  const lesson = page.getByRole('dialog');
  const button = (name: string) => lesson.getByRole('button', { name, exact: true });
  const feedback = lesson.locator('[aria-live="polite"]');
  const confirm = async (word: string, sentence: string, corrected = false) => {
    await button(word).press('Enter');
    await expect(feedback).toContainText(corrected ? 'Corrected!' : 'Correct!');
    await expect(feedback).toContainText(sentence);
    await expect(button(word)).toBeFocused();
    await page.keyboard.press('Enter');
    await page.clock.fastForward(1000);
  };

  await start.press('Enter');
  await button('train').press('Enter');
  await expect(feedback).toContainText('Correct!');
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();
  await page.keyboard.press('Enter');
  await page.clock.fastForward(1000);
  await expect(feedback).toContainText('We caught the last ____ to the sea.');
  await confirm('train', 'We caught the last train to the sea.');
  await expect(lesson.getByRole('button').first()).toBeFocused();
  await button('sea').press('Enter');
  await confirm('sky', 'The sky was pink above the trees.', true);
  await expect(lesson).toContainText('1 of 2 correct on the first try · 1 corrected');
  await expect(lesson.getByRole('button', { name: /Continue English practice/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await confirm('bag', 'I put my bag beside the door.');
  await confirm('map', 'You spread a map across the floor.');
  await button('Review missed words (1)').press('Enter');
  await button('sea').press('Enter');
  await confirm('sky', 'The sky was pink above the trees.', true);
  await expect(lesson).toContainText('Review complete!');
  await expect(button('Review again · 1 previously missed word')).toBeFocused();
});
