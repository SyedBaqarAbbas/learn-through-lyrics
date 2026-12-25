import { expect, test } from '@playwright/test';
import { delaySeek, enableNoVideo, finishClip, mockTvPlayer, openTvLesson } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });

test('the first short line accepts guesses before the player loads and advances one line at a time', async ({ page }) => {
  await mockTvPlayer(page, false);
  await openTvLesson(page, 'Start,Duration,Text\n1,0.3,rain\n1.3,0.2,clouds\n1.5,0.1,snow');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const prompt = page.locator('.exercise .eyebrow').first();
  await button('Quiz').click();
  await expect(prompt).toHaveText('Question 1/3 · Blank 1/1');
  await expect(page.locator('.choices button').first()).toBeFocused();
  await button('clouds').click();
  await expect(page.getByRole('status')).toHaveText('Try again');
  expect(await page.evaluate(() => window.tvPlayer.calls)).toEqual([]);
  await page.evaluate(() => window.tvPlayer.ready());
  await expect(button('Pause')).toBeVisible();
  await expect(button('clouds')).toBeDisabled();
  await button('rain').click();
  await page.evaluate(() => { window.tvPlayer.time = 1.35; });
  await expect(prompt).toHaveText('Question 2/3 · Blank 1/1');
  await button('clouds').click();
  await page.evaluate(() => { window.tvPlayer.time = 1.55; });
  await expect(prompt).toHaveText('Question 3/3 · Blank 1/1');
  await finishClip(page);
  await button('snow').click();
  await expect(page.locator('.summary')).toBeVisible();
});

test('No video is unavailable and remote navigation skips it', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page);
  const control = page.getByRole('button', { name: 'No video' });
  await expect(control).toBeDisabled();
  await expect(control).toHaveAccessibleDescription('Coming soon');
  await control.hover();
  await expect(page.getByRole('tooltip', { name: 'Coming soon' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Library' }).press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeFocused();
});

test('TV can practice silently and switch back to the same line without opening a picker', async ({ page }) => {
  await enableNoVideo(page);
  await mockTvPlayer(page);
  await openTvLesson(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  let pickers = 0;
  page.on('filechooser', () => { pickers++; });
  await button('Quiz').click();
  await button('No video').press('Enter');
  await expect(button('Video')).toBeFocused();
  await expect(button('Open audio file')).toHaveAccessibleDescription(/matching.*stays on this device/i);
  await expect(page.locator('.screen .embed, .screen audio')).toHaveCount(0);
  await expect(button('Play')).toBeDisabled();
  await button('rain').click();
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await button('Video').press('Enter');
  await expect(button('Pause')).toBeVisible();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(6);
  await button('No video').press('Enter');
  await button('clouds').click();
  await expect(page.locator('.summary .eyebrow')).toContainText(/text only/i);
  expect(pickers).toBe(0);
});

test('retry creates a new player after an embedding error', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.evaluate(() => window.tvPlayer.fail(150));
  await expect(page.getByText(/disabled embedding/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Text only' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Practice text' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/disabled embedding/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(1);
});

test('retry refetches the API after both a timeout and a connection error', async ({ page }) => {
  await page.clock.install();
  let requests = 0;
  await page.route('https://www.youtube.com/iframe_api', route => {
    requests++;
    if (requests === 1) {
      // A script that loads without calling the readiness hook leaves the API pending.
      return route.fulfill({ contentType: 'application/javascript', body: '/* no callback */' });
    }
    return route.abort();
  });
  await openTvLesson(page);
  await expect.poll(() => requests).toBe(1);
  await page.clock.fastForward(16000);
  await expect(page.getByRole('alert')).toContainText('too long');
  const retry = page.getByRole('button', { name: 'Retry' });
  await retry.click();
  await expect(page.getByRole('alert')).toContainText('Could not connect to YouTube.');
  await retry.click();
  await expect.poll(() => requests).toBe(3);
  await expect(retry).toBeEnabled();
});

test('a failed quiz requires explicit text practice and labels the result', async ({ page }) => {
  await page.route('https://www.youtube.com/iframe_api', route => route.abort());
  await openTvLesson(page);
  await page.getByRole('button', { name: 'Quiz', exact: true }).click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Retry')).toBeFocused();
  await expect(button('rain')).toBeDisabled();
  await expect(page.locator('.choices button:enabled')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(button('Text only')).toBeFocused();
  await page.keyboard.press('Enter');
  await button('rain').click();
  await button('clouds').click();
  await expect(page.locator('.summary .eyebrow')).toContainText(/text only/i);
});

test('retry resumes an interrupted quiz at the same unanswered lyric', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Quiz').click();
  await button('rain').click();
  await finishClip(page);
  await expect(button('clouds')).toBeEnabled();
  await page.evaluate(() => window.tvPlayer.fail(5));
  await expect(button('Retry')).toBeFocused();
  await expect(button('clouds')).toBeDisabled();
  await page.keyboard.press('Enter');
  await expect(button('clouds')).toBeEnabled();
  await expect(button('Pause')).toBeVisible();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(6);
  await button('clouds').click();
  await finishClip(page);
  await expect(page.locator('.summary .eyebrow')).toContainText(/lesson complete/i);
  await expect(page.locator('.summary .eyebrow')).not.toContainText(/text only/i);
});

test('late iframe callbacks cannot bypass the timeout or an Android pause during retry', async ({ page }) => {
  await page.clock.install();
  await mockTvPlayer(page, false);
  await openTvLesson(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Quiz').click();
  await page.clock.fastForward(16000);
  await expect(button('Retry')).toBeFocused();
  await page.evaluate(() => {
    window.tvPlayer.ready();
    window.tvPlayer.signal(1);
  });
  await expect(button('rain')).toBeDisabled();
  await button('Retry').click();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.calls)).toEqual([]);
  await page.evaluate(() => {
    window.tvMedia?.('pause');
    window.tvPlayer.ready();
  });
  await expect.poll(() => page.evaluate(() => window.tvPlayer.calls)).toEqual(['pause']);
  await expect(button('rain')).toBeDisabled();
  await button('Play').click();
  await expect(button('rain')).toBeEnabled();
});

test('a media pause during correct feedback holds the next clip until Play', async ({ page }) => {
  await page.clock.install();
  await mockTvPlayer(page);
  await openTvLesson(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Quiz').click();
  await finishClip(page);
  await expect(button('Play')).toBeVisible();
  // Solve and send the same pause used by Android onPause before the 450ms delay expires.
  await button('rain').click();
  await expect(page.getByRole('status')).toHaveText('Correct!');
  await page.evaluate(() => window.tvMedia?.('pause'));
  await page.clock.fastForward(1200);
  await expect(page.locator('.exercise')).toContainText('Question 1/2', { timeout: 1000 });
  expect(await page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(2);
  expect(await page.evaluate(() => window.tvPlayer.calls.filter(call => call === 'play'))).toHaveLength(1);
  await page.evaluate(() => window.tvMedia?.('play'));
  await page.clock.fastForward(600);
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await expect(button('clouds')).toBeEnabled();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(6);
  expect(await page.evaluate(() => window.tvPlayer.calls.filter(call => call === 'play'))).toHaveLength(2);

  // The on-screen Play control should also release a held final question.
  await finishClip(page);
  await expect(button('Play')).toBeVisible();
  await button('clouds').click();
  await page.evaluate(() => window.tvMedia?.('pause'));
  await page.clock.fastForward(1200);
  await expect(button('Play')).toBeFocused();
  await expect(page.locator('.summary')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await page.clock.fastForward(600);
  await expect(page.locator('.result dd')).toHaveText(['20', '100%', '2 / 2', '0']);
  expect(await page.evaluate(() => window.tvPlayer.calls.filter(call => call === 'play'))).toHaveLength(2);
});

test('Watch offers direct remote access to text practice after failure', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.evaluate(() => window.tvPlayer.fail(150));
  await expect(button('Retry')).toBeFocused();
  await expect(button('Loop')).toBeDisabled();
  await expect(button('Next line')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(button('Practice text')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Text only' })).toBeVisible();
  await expect(button('Replay')).toHaveCount(0);
  await button('rain').click();
  await expect(button('clouds')).toBeEnabled();
});

test('Watch text recovery resumes an active Quiz drill with its rejected choices', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const wrong = (word: string) => page.locator('.choices button:enabled').filter({ hasNotText: word }).first();
  await button('Quiz').click();
  for (const [index, word] of ['rain', 'clouds'].entries()) {
    await expect(page.locator('.exercise')).toContainText('Question ' + (index + 1) + '/2');
    await expect(button(word)).toBeEnabled();
    await wrong(word).click();
    await button(word).click();
    await finishClip(page);
  }
  await button('Retry 2 missed words').click();
  await button('rain').click();
  await finishClip(page);
  await expect(page.locator('.exercise')).toContainText('Missed word 2 of 2');
  await expect(button('clouds')).toBeEnabled();
  const rejected = await wrong('clouds').innerText();
  await wrong('clouds').click();
  await button('Watch').click();
  await page.evaluate(() => window.tvPlayer.fail(150));
  await button('Practice text').click();

  await expect(page.getByRole('heading', { name: 'Text only' })).toBeVisible();
  await expect(page.locator('.exercise')).toContainText('Missed word 2 of 2');
  await expect(button('Replay')).toHaveCount(0);
  await expect(button(rejected)).toBeDisabled();
  await button('clouds').click();
  await expect(page.getByText('Practiced 2 of 2')).toBeVisible();
});

test('Watch keeps retry available when there are no words to practice', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,[applause]');
  await page.evaluate(() => window.tvPlayer.fail(150));
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Practice text' })).toHaveCount(0);
});

test('TV Replay waits for the new clock on a short line', async ({ page }) => {
  await page.clock.install();
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,0.2,rain\n0.2,2,clouds');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const end = () => page.evaluate(() => { window.tvPlayer.time = 0.2; });
  const calls = () => page.evaluate(() => window.tvPlayer.calls);
  await button('Quiz').click();
  await expect(button('Pause')).toBeVisible();
  await end();
  await expect(button('Play')).toBeVisible();
  await delaySeek(page);
  await button('Replay').click();
  await button('Replay').click();
  expect(await calls()).toEqual([0, 'play']);
  await page.clock.runFor(360);
  expect(await calls()).toEqual([0, 'play']);
  await end();
  await page.clock.runFor(45);
  expect(await calls()).toEqual([0, 'play', 'pause']);
  await expect(page.locator('.exercise')).toContainText('Question 1/2');
});

test('Watch Loop sends only one seek per short line with a delayed clock', async ({ page }) => {
  await page.clock.install();
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,0.2,rain\n0.2,2,clouds');
  await page.getByRole('button', { name: 'Loop', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await delaySeek(page);
  const end = () => page.evaluate(() => { window.tvPlayer.time = 0.2; });
  const calls = () => page.evaluate(() => window.tvPlayer.calls);
  await end();
  await page.clock.runFor(405);
  expect(await calls()).toEqual([0]);
  await end();
  await page.clock.runFor(45);
  expect(await calls()).toEqual([0, 0]);
});
