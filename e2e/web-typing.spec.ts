import { expect, test, type Page } from '@playwright/test';
import { enableNoVideo, mockTvPlayer } from './tvPlayer';

async function openTyping(page: Page, csv: string) {
  await mockTvPlayer(page);
  await page.goto('/');
  await importTyping(page, csv);
}

async function importTyping(page: Page, csv: string, filename = 'weather.csv', videoId = 'abcdefghijk') {
  await page.getByRole('button', { name: /paste link/i }).click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill(`https://youtu.be/${videoId}`);
  await page.getByRole('button', { name: /upload subtitles/i }).click();
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: filename, mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n' + csv),
  });
  await page.getByRole('button', { name: /^typing$/i }).click();
}

test('starter review stays available after completing Typing and reloading Home', async ({ page }) => {
  await mockTvPlayer(page);
  await page.route('https://*.ytimg.com/**', route => route.abort());
  await page.route('https://img.youtube.com/**', route => route.abort());
  await page.goto('/');
  const starter = page.getByRole('button', { name: /Try a starter lesson/ });
  await starter.click();
  const dialog = page.getByRole('dialog', { name: 'The Last Train' });
  const choose = (name: string) => dialog.getByRole('button', { name, exact: true }).click();
  await page.getByRole('dialog', { name: 'Starter lesson' }).getByRole('button', { name: 'train' }).click();
  await choose('sea');
  await choose('sky');
  await choose('Choose a song');

  await importTyping(page, '0,6,rain');
  await typeAnswer(page, 'rain');
  await expect(page.getByRole('button', { name: /play again/i })).toBeVisible();
  await page.reload();

  const recent = page.getByRole('button', { name: /^Open weather\.csv/ });
  await expect(recent).toBeVisible();
  await expect(starter).toContainText('Starter complete · 1 corrected · 1 word to review');
  await page.getByRole('button', { name: 'Review missed words (1)' }).click();
  await expect(dialog).toContainText('Question 1 of 1');
  await choose('sky');
  await choose('Choose a song');
  await expect(starter).toContainText('Reviewed');
  await expect(recent).toBeVisible();
});

test('phone keyboard switches focus the restored typing answer and keep the question in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('https://**', route => route.abort());
  await openTyping(page, '0,6,rain falls near town\n6,6,wind rises');
  const input = page.getByRole('textbox', { name: /type missing word/i });
  await input.fill('draft');
  await page.reload();
  await page.getByRole('button', { name: /^Open weather\.csv/ }).click();
  await expect(input).toHaveValue('draft');

  const typing = page.getByRole('button', { name: /^typing$/i });
  const choice = page.getByRole('button', { name: /^multiple choice$/i });
  const question = page.getByText('Question 1 of 2', { exact: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await typing.focus();
  const initialTop = (await typing.boundingBox())!.y;
  for (const [selected, key] of [[choice, 'Enter'], [typing, 'Enter'], [choice, 'Enter'], [typing, 'Space']] as const) {
    if (selected === choice) await typing.focus();
    await page.keyboard.press(selected === choice ? 'Shift+Tab' : 'Tab');
    await expect(selected).toBeFocused();
    await page.keyboard.press(key);
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await expect(selected === typing ? input : choice).toBeFocused();
    await expect(question).toBeInViewport({ ratio: 1 });
    const header = await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom);
    const prompt = (await question.boundingBox())!;
    for (const button of [typing, choice]) {
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = (await button.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(header);
      expect(box.y + box.height).toBeLessThan(prompt.y);
      expect(prompt.y - box.y - box.height).toBeLessThan(120);
    }
    expect((await typing.boundingBox())!.y).toBeCloseTo(initialTop, 0);
    if (selected === typing) {
      await expect(input).toHaveValue('draft');
      await expect(input).toBeInViewport({ ratio: 1 });
      await expect(page.getByText('____', { exact: true }).first()).toBeInViewport({ ratio: 1 });
    }
  }

  const difficulty = page.getByRole('combobox', { name: 'Next question difficulty' });
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  await expect(button('No video')).toBeDisabled();
  await expect(button('No video')).toHaveAccessibleDescription('Coming soon');
  const order = [
    typing, input, button('Submit'), button('Show spelling hint (counts as help)'),
    button(/Play first line|Replay Audio/i), button(/Preview line/i),
    ...await page.getByRole('group', { name: 'Playback speed' }).getByRole('button').all(),
    difficulty, button('Restart quiz'), button('Focus Mode'),
  ];
  await typing.focus();
  for (const key of ['Tab', 'Shift+Tab'] as const) {
    const path = key === 'Tab' ? order : [...order].reverse();
    for (const control of path.slice(1)) {
      await page.keyboard.press(key);
      await expect(control).toBeFocused();
      if (control === difficulty) {
        await expect(difficulty).toHaveCSS('outline-style', 'solid');
        await expect(difficulty).toHaveCSS('outline-width', '2px');
        await expect(difficulty).toBeInViewport({ ratio: 1 });
        const headerBottom = await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom);
        expect((await difficulty.boundingBox())!.y).toBeGreaterThanOrEqual(headerBottom + 4);
      }
    }
  }
});

test('the typing field and Submit fit side by side on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openTyping(page, '0,6,rain falls');
  const input = page.getByRole('textbox', { name: /type missing word/i });
  const submit = page.getByRole('button', { name: 'Submit' });
  await input.fill('rain');
  await expect(submit).toBeEnabled();
  await expect(input).toBeInViewport({ ratio: 1 });
  await expect(submit).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

async function typeAnswer(page: Page, answer: string) {
  const input = page.getByRole('textbox', { name: /type missing word/i });
  await input.fill(answer);
  await input.press('Enter');
}

async function restartAtLevel(page: Page, level: 'intermediate' | 'expert') {
  await page.getByRole('combobox').selectOption(level);
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: /confirm & restart/i }).click();
}

test('text Typing allows direct recall and resumes a previewed draft without grading it', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await openTyping(page, '0,6,rain\n6,6,clouds gather');
  await restartAtLevel(page, 'intermediate');
  await page.waitForFunction(() => !!window.tvPlayer);
  await page.evaluate(() => window.tvPlayer.fail(100));
  await page.getByRole('button', { name: 'Practice text' }).click();

  const preview = page.getByRole('button', { name: /Preview line · Unscored/ });
  const input = page.getByRole('textbox', { name: /type missing word/i });
  await expect(preview).toBeVisible();
  await expect(page.getByText(/Starts with/)).toHaveCount(0);
  await expect(input).toBeEnabled();
  await typeAnswer(page, 'rain');
  await expect(page.getByText('Question 2 of 2', { exact: true })).toBeVisible();
  await input.fill('cl');
  await preview.click();
  const study = page.getByRole('region', { name: 'Line preview' });
  await expect(study).toContainText('clouds gather');
  await expect(input).toHaveCount(0);
  await study.getByRole('button', { name: 'Back to Typing' }).click();
  await expect(study).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('cl');
  await expect(page.getByText('100% (1/1)')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: /^Open weather\.csv/ }).click();
  await expect(input).toHaveValue('cl');
  await expect(page.getByRole('combobox')).toHaveValue('intermediate');
  await expect(page.getByText('100% (1/1)')).toBeVisible();
  await expect(page.getByText(/Score:\s*10/)).toBeVisible();
  const sentence = page.getByText(/^(?:____ gather|clouds ____)$/);
  await typeAnswer(page, (await sentence.innerText()).includes('clouds') ? 'gather' : 'clouds');
  await expect(page.locator('dl div').filter({ hasText: 'First try' }).locator('dd')).toHaveText('1');
  await expect(page.locator('dl div').filter({ hasText: 'With a hint or preview' }).locator('dd')).toHaveText('1');
});

test('Typing waits for every blank and reviews the word the learner actually missed', async ({ page }) => {
  await openTyping(page, '0,6,rain falls\n6,6,sun');
  await restartAtLevel(page, 'expert');
  await page.evaluate(() => { window.tvPlayer.time = 7; });
  const playback = () => page.evaluate(() => window.tvPlayer.getPlayerState());
  await expect.poll(playback).toBe(2);
  await typeAnswer(page, 'rain');
  await expect(page.getByText('Blank 2 of 2')).toBeVisible();
  await typeAnswer(page, 'rains');
  await expect(page.getByText('Try again.')).toBeVisible();
  await expect(page.getByText('50% (1/2)')).toBeVisible();
  expect(await playback()).toBe(2);

  await typeAnswer(page, 'falls');
  await expect(page.getByRole('paragraph').filter({ hasText: /^rain falls$/ })).toBeVisible();
  await expect.poll(playback).toBe(1);
  await page.evaluate(() => { window.tvPlayer.time = 6.25; });
  await expect(page.getByRole('textbox', { name: /type missing word/i })).toBeEnabled();
  await typeAnswer(page, 'sun');
  await expect(page.getByText('rains', { exact: true })).toBeVisible();
  await expect(page.getByText('falls', { exact: true })).toBeVisible();
  await expect(page.getByText(/75%/)).toBeVisible();
  await page.getByRole('button', { name: /play again/i }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await expect(page.getByText('Blank 1 of 2')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /type missing word/i })).toHaveValue('');
});

test('desktop review shows the first missed sentence and focused answer below the header', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 600 });
  await openTyping(page, '0,6,rain falls');
  await restartAtLevel(page, 'expert');
  for (const answer of ['hail', 'rain', 'fell', 'falls']) await typeAnswer(page, answer);

  const retry = page.getByRole('button', { name: 'Type missed words' });
  await retry.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(retry).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await retry.click();

  const prompt = page.getByText('____ falls', { exact: true });
  const input = page.getByRole('textbox', { name: 'Type missing word' });
  await expect(input).toBeFocused();
  const headerBottom = await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom);
  for (const element of [prompt, input]) {
    await expect(element).toBeInViewport({ ratio: 1 });
    expect((await element.boundingBox())!.y).toBeGreaterThanOrEqual(headerBottom);
  }
});

test('English practice and final-set review preserve an unfinished Typing lesson', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await openTyping(page, '0,6,clouds gather');
  await restartAtLevel(page, 'expert');
  await typeAnswer(page, 'clouds');
  await page.getByRole('button', { name: 'Home' }).click();
  const resume = page.getByRole('button', { name: /^Continue/ });
  await expect(resume).toContainText('Blank 2');
  await page.reload();

  const starter = page.getByRole('button', { name: /Try a starter lesson.*English/ });
  await expect(starter).toContainText('No audio or files needed');
  await starter.click();
  const lesson = page.getByRole('dialog');
  const choose = (name: string) => lesson.getByRole('button', { name, exact: true }).click();
  const more = lesson.getByRole('button', { name: /Continue English practice/ });
  await choose('train');
  await choose('sky');
  await more.click();
  await choose('bag');
  await choose('map');
  await more.click();
  await expect(lesson).toContainText('We missed our ____ by half a mile.');
  const stop = lesson.getByRole('button', { name: 'stop', exact: true });
  await stop.locator('..').getByRole('button').filter({ hasNotText: /^stop$/ }).first().click();
  await choose('Show clue');
  await expect(lesson.getByRole('note')).toContainText('passengers');
  await choose('stop');
  await expect(lesson).toContainText('And ____ back slowly.');
  await choose('walked');
  await expect(lesson).toContainText('1 of 2 correct on the first try · 1 corrected');
  await expect(lesson.getByRole('button', { name: 'Repeat this set' })).toBeVisible();
  await choose('Back to Home');
  await page.reload();
  await expect(starter).toContainText('1 corrected · 1 word to review');
  await page.getByRole('button', { name: 'Review missed words (1)' }).click();
  await expect(lesson).toContainText('Question 1 of 1');
  await choose('stop');
  await expect(lesson).toContainText('Review complete!');
  await choose('Choose a song');
  await expect(starter).toContainText('Reviewed');
  await expect(resume).toContainText('Blank 2');
  await resume.click();
  await typeAnswer(page, 'gather');
  await expect(page.getByRole('button', { name: /play again/i })).toBeVisible();
});

test('Continue resumes the latest review then returns to the older unfinished quiz', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await openTyping(page, '0,6,clouds gather');
  await restartAtLevel(page, 'expert');
  await typeAnswer(page, 'clouds');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  const resume = button(/^Continue/);
  await button('Home').click();
  await expect(resume).toContainText('weather.csv');
  await page.reload();
  await importTyping(page, '0,6,rain falls outside', 'garden.csv', 'lmnopqrstuv');
  await restartAtLevel(page, 'expert');
  for (const answer of ['hail', 'rain', 'fell', 'falls', 'inside', 'outside']) await typeAnswer(page, answer);
  await button('Type missed words').click();
  await typeAnswer(page, 'rain');
  await typeAnswer(page, 'falls');
  await button('Home').click();
  await expect(resume).toContainText('garden.csv');
  await page.reload();

  const status = 'Typed review · Missed word 3 of 3 · 1 to review';
  await expect(resume).toContainText('garden.csv');
  await expect(resume).toContainText(status);
  await expect(page.getByText(status, { exact: true }).filter({ visible: true })).toHaveCount(2);
  await resume.click();
  await expect(page.getByRole('heading', { name: 'Missed word 3 of 3', exact: true })).toBeVisible();
  await typeAnswer(page, 'outside');
  await expect(page.getByRole('heading', { name: 'Review complete!' })).toBeVisible();
  await button('Home').click();
  await expect(resume).toContainText('weather.csv');
  await expect(resume).toContainText('Blank 2');
});

test('phone subtitles follow typed review through a reload', async ({ page }) => {
  await enableNoVideo(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.route('https://**', route => route.abort());
  await openTyping(page, '0,6,bench!\n6,6,hammer?\n12,6,tools\n18,6,near');
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
  await button('No video').click();
  for (const answer of ['wrong', 'bench', 'wrong', 'hammer', 'tools', 'near']) await typeAnswer(page, answer);
  await button('Type missed words').click();

  const expectReview = async (position: number, prompt: string, timestamp: string) => {
    await expect(page.getByRole('heading', { name: `Missed word ${position} of 2` })).toBeVisible();
    await expect(page.getByText(prompt, { exact: true })).toBeVisible();
    await expect(page.getByText(`Subtitle ${position} / 4`, { exact: true })).toBeVisible();
    await expect(page.getByText(timestamp, { exact: true })).toHaveClass(/bg-indigo-600/);
    await expect(page.getByTitle('Lyrics hidden during exercise mode')).toHaveCount(4);
  };
  await expectReview(1, '____!', '00:00');
  await typeAnswer(page, 'bench');
  await expectReview(2, '____?', '00:06');
  await button('Home').click();
  await expect(button(/^Continue/)).toContainText('Missed word 2 of 2');
  await page.reload();
  await button(/^Open weather\.csv/).click();
  await expectReview(2, '____?', '00:06');
});

test('missed words resume after reload and stay separate across attempts', async ({ page }) => {
  await openTyping(page, '0,6,rain falls');
  await restartAtLevel(page, 'expert');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  const completed = page.getByRole('heading', { name: 'Review complete!' });
  const finished = page.getByText('Typing · Complete · 1 of 1 · 0 to review');

  for (const answer of ['hail', 'snow', 'rain', 'fell', 'falls']) await typeAnswer(page, answer);
  await button('Type missed words').click();
  await typeAnswer(page, 'rain');
  await typeAnswer(page, 'wrong');
  await expect(page.getByText('Try again.')).toBeVisible();
  await button('Home').click();
  await expect(page.getByText('Typed review · Missed word 2 of 2 · 1 to review').filter({ visible: true })).toHaveCount(2);
  await page.reload();
  await button(/^Open weather.csv/).click();
  await expect(page.getByRole('heading', { name: 'Missed word 2 of 2', exact: true })).toBeVisible();
  await typeAnswer(page, 'falls');
  await expect(completed).toBeInViewport();
  await expect(page.getByText('2 incorrect attempts')).toBeVisible();
  await expect(page.getByText(/2 of 5 answers correct/)).toBeVisible();

  await button('Home').click();
  await expect(finished).toBeVisible();
  await page.reload();
  await expect(finished).toBeVisible();
  await button('New attempt').click();
  await button(/^typing$/i).click();
  await restartAtLevel(page, 'expert');
  for (const answer of ['rain', 'fell', 'falls']) await typeAnswer(page, answer);
  await button('Type missed words').click();
  await expect(page.getByRole('heading', { name: 'Missed word 1 of 1', exact: true })).toBeVisible();
  await typeAnswer(page, 'fell');
  await page.reload();
  await expect(finished).toBeVisible();
  await expect(page.getByText('Typed review · Missed word 1 of 1 · 1 to review').filter({ visible: true })).toHaveCount(2);
  await expect(button(/^Continue/)).toContainText('Attempt 2');
  await button(/^Open weather.csv.*Attempt 2/).click();
  await typeAnswer(page, 'falls');
  await expect(completed).toBeInViewport();
  await button('Home').click();
  await expect(finished).toHaveCount(2);
  await expect(button(/^Continue/)).toHaveCount(0);
});

test('switching between Typing and Multiple Choice preserves each unfinished blank', async ({ page }) => {
  await openTyping(page, '0,6,rain falls outside');
  await restartAtLevel(page, 'expert');
  await typeAnswer(page, 'rain');
  await page.getByRole('button', { name: /multiple choice/i }).click();
  await expect(page.getByText('Blank 2 of 3')).toBeVisible();
  const wrong = page.getByRole('button', { name: /^[1-4] (?!falls$)/ }).first();
  await wrong.click();
  await page.getByRole('button', { name: /^typing$/i }).click();
  await expect(page.getByText('Blank 2 of 3')).toBeVisible();
  await page.getByRole('button', { name: /multiple choice/i }).click();
  await expect(wrong).toBeDisabled();
  await page.getByRole('button', { name: /^[1-4] falls$/ }).click();
  await page.getByRole('button', { name: /^typing$/i }).click();
  await expect(page.getByText('Blank 3 of 3')).toBeVisible();
  await expect(page.getByText('67% (2/3)')).toBeVisible();
  await typeAnswer(page, 'outside');
  await expect(page.getByRole('button', { name: /play again/i })).toBeVisible();
});

test('replay keeps a selected typo and returns typing to the answer', async ({ page }) => {
  await openTyping(page, '0,6,cantaremos\n6,6,sun');
  const input = page.getByRole('textbox', { name: /type missing word/i });
  const replay = page.getByRole('button', { name: /Replay Audio/ });
  const calls = () => page.evaluate(() => window.tvPlayer.calls);
  await typeAnswer(page, 'typo');
  await expect(page.getByText('Try again.')).toBeVisible();
  const before = await calls();
  await page.keyboard.press('F2');
  await expect(input).toHaveValue('typo');
  expect(await input.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 4]);
  expect(await calls()).toEqual([...before, 0, 'play']);
  await expect(replay).toContainText('F2');

  await replay.focus();
  await page.keyboard.press('r');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('typo');
  expect(await calls()).toEqual([...before, 0, 'play', 0, 'play']);

  await replay.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('typo');
  await page.keyboard.type('cantaremos');
  await expect(input).toHaveValue('cantaremos');
  expect(await calls()).toEqual([...before, 0, 'play', 0, 'play', 0, 'play']);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Correct answer!')).toBeVisible();
});

test('Focus Mode restores the typing draft on entry and exit', async ({ page }) => {
  await openTyping(page, '0,6,cantaremos');
  const input = page.getByRole('textbox', { name: /type missing word/i });
  const enter = page.getByRole('button', { name: 'Focus Mode', exact: true });
  await input.fill('canta');
  await enter.click();
  await expect(input).toBeFocused();
  await page.keyboard.type('re');
  await page.getByRole('button', { name: /Exit Focus Mode/ }).click();
  await expect(input).toBeFocused();
  await page.keyboard.type('mos');
  await enter.click();
  await page.getByRole('button', { name: /Exit Focus Mode/ }).press('Escape');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('cantaremos');
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1366, height: 768 }]) {
  test(`Typing keeps the active blank and answer together at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockTvPlayer(page);
    const title = 'Weather observations from the northern observation station during the early morning shift';
    const text = 'rain falls near town';
    const nextText = 'wind increases after noon';
    await page.route('https://*.ytimg.com/**', route => route.abort());
    await page.route('https://img.youtube.com/**', route => route.abort());
    await page.route('**/api/music/search?*', route => route.fulfill({ json: [
      { videoId: 'abcdefghijk', title, byline: 'Station', artist: 'Station', duration: 60 },
    ] }));
    await page.route('**/api/music/lyrics?*', route => route.fulfill({ json: {
      id: 'weather', filename: 'weather.lrc', format: 'lrc', languageName: 'English', languageCode: 'en',
      cues: [
        { id: 'a', index: 0, text, normalizedText: text, startMs: 0, endMs: 6000 },
        { id: 'b', index: 1, text: nextText, normalizedText: nextText, startMs: 6000, endMs: 12000 },
      ],
    } }));
    await page.goto('/');
    await page.getByRole('searchbox').fill('Weather observations');
    await page.getByRole('searchbox').press('Enter');
    await page.getByRole('button', { name: /Weather observations/ }).click();
    await expect(page.getByRole('heading', { name: /Weather observations/ })).toBeVisible();
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.getByRole('button', { name: /^typing$/i }).click();
    await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
    const input = page.getByRole('textbox', { name: /type missing word/i });
    const gap = page.getByText('____', { exact: true }).first();
    async function checkQuestion() {
      for (const control of [gap, input, button('Submit')]) {
        await expect(control).toBeInViewport({ ratio: 1 });
      }
      expect((await gap.boundingBox())!.y).toBeGreaterThanOrEqual(
        await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    }
    await checkQuestion();
    await page.getByRole('combobox').selectOption('advanced');
    await button('Restart quiz').click();
    await button('Confirm & Restart').click();
    await expect(page.getByText('Blank 1 of 2')).toBeVisible();
    await checkQuestion();
    for (const blank of [1, 2]) {
      await typeAnswer(page, 'mistake');
      await typeAnswer(page, 'retry');
      await expect(button('Reveal Answer')).toBeInViewport({ ratio: 1 });
      await button('Reveal Answer').click();
      const feedback = page.locator('#typing-feedback');
      await expect(feedback).toBeInViewport({ ratio: 1 });
      await checkQuestion();
      if (blank === 1) {
        await typeAnswer(page, await feedback.locator('strong').innerText());
        await expect(page.getByText('Blank 2 of 2')).toBeVisible();
        await checkQuestion();
        await page.evaluate(() => window.scrollTo(0, 0));
        await checkQuestion();
      }
    }
    await expect(button('Replay Audio (F2)')).toBeEnabled();
    await expect(page.getByRole('group', { name: 'Playback speed' })).toBeVisible();
    await input.fill('draft');
    if (viewport.width < 600) {
      // Simulate reduced space, without claiming to open a device keyboard.
      await page.setViewportSize({ width: viewport.width, height: 360 });
      await checkQuestion();
      await page.setViewportSize(viewport);
    }
    await button('Focus Mode').click();
    await expect(input).toBeFocused();
    await expect(gap).toBeInViewport({ ratio: 1 });
    await expect(button('Submit')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('draft');
    await checkQuestion();
  });
}

for (const silent of [false, true]) {
  test(`beginner typing reports hinted spelling with ${silent ? 'text only' : 'playback'}`, async ({ page }) => {
    await openTyping(page, '0,6,parcel');
    await expect(page.getByRole('combobox')).toHaveValue('beginner');
    if (silent) {
      await page.waitForFunction(() => !!window.tvPlayer);
      await page.evaluate(() => window.tvPlayer.fail(100));
      await page.getByRole('button', { name: 'Practice text' }).click();
      await expect(page.getByRole('button', { name: /replay/i })).toHaveCount(0);
    }
    await expect(page.getByText(/Starts with/)).toHaveCount(0);
    await page.getByRole('button', { name: /Show spelling hint/i }).click();
    await expect(page.getByText(/Starts with/)).toBeVisible();
    await typeAnswer(page, 'parcel');
    const practice = page.getByText('Assisted typing', { exact: true });
    await expect(practice).toBeVisible();
    await expect(practice.locator('..')).toHaveText(silent ? 'Assisted typing · Text only' : 'Assisted typing');
    await expect(page.getByText(/1 of 1 answers correct/)).toBeVisible();
    await expect(page.getByText('100%', { exact: true })).toBeVisible();
    await expect(page.getByText('First try').locator('..').locator('dd')).toHaveText('0');
    await expect(page.getByText('With a hint or preview', { exact: true }).locator('..').locator('dd')).toHaveText('1');
    await expect(page.getByText(/flawless|first attempt|master listener|listening/i)).toHaveCount(0);
  });
}

test('mixed-script review hides both copies of a missed word beside unspaced text', async ({ page }) => {
  await openTyping(page, '0,6,今天desk，明天desk！');
  await restartAtLevel(page, 'expert');
  await expect(page.getByText('Blank 1 of 4')).toBeVisible();
  for (const answer of ['今天', 'table', 'desk', '明天', 'desk']) await typeAnswer(page, answer);
  await page.getByRole('button', { name: 'Type missed words' }).click();
  await expect(page.getByText('今天____，明天____！', { exact: true })).toBeVisible();
  await typeAnswer(page, 'desk');
  await expect(page.getByRole('heading', { name: 'Review complete!' })).toBeVisible();
});

for (const attempt of ['resumed mixed', 'typing only']) {
  test(`phone shows results and missed-word review immediately after ${attempt} practice`, async ({ page }) => {
    await enableNoVideo(page);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.route('https://**', route => route.abort());
    await openTyping(page, '0,6,bench\n6,6,hammer\n12,6,tools\n18,6,near');
    const offline = page.getByRole('button', { name: 'No video', exact: true });
    await offline.click();
    await typeAnswer(page, 'bench');
    await typeAnswer(page, 'wrong');
    await typeAnswer(page, 'hammer');
    const third = page.getByText('Question 3 of 4', { exact: true });
    await expect(third).toBeVisible();
    if (attempt === 'resumed mixed') {
      await page.getByRole('button', { name: 'Home', exact: true }).click();
      const saved = page.getByRole('button', { name: /^Open weather\.csv/ });
      await expect(saved).toBeVisible();
      await page.reload();
      await saved.click();
      await offline.click();
      await expect(third).toBeVisible();
    }
    await typeAnswer(page, 'tools');
    await expect(page.getByText('Question 4 of 4', { exact: true })).toBeVisible();
    if (attempt === 'resumed mixed') {
      const choice = page.getByRole('button', { name: /^multiple choice$/i });
      await choice.click();
      await expect(choice).toBeFocused();
      const near = page.getByRole('button', { name: /^[1-4] near$/i });
      await page.keyboard.press((await near.innerText()).trim()[0]);
    } else {
      await typeAnswer(page, 'near');
    }

    const heading = page.getByRole('heading', { name: 'Great Effort!' });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 1 });
    const headerBottom = await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom);
    expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(headerBottom);
    const score = page.getByText('Final Score').locator('..');
    await expect(score).toHaveText('Final Score38');
    await expect(score).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('80%', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Type missed words' })).toBeInViewport({ ratio: 1 });
  });
}
