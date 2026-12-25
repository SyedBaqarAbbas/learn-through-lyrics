import { expect, test, type Page } from '@playwright/test';
import { delaySeek, enableNoVideo, mockTvPlayer } from './tvPlayer';

async function lesson(page: Page, csv = '0,6,rain falls\n6,6,clouds gather\n12,6,winds blow', autoReady = true) {
  await mockTvPlayer(page, autoReady);
  await page.goto('/');
  await page.getByRole('button', { name: /paste link/i }).click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill('https://www.youtube.com/watch?v=abcdefghijk');
  await page.getByRole('button', { name: /upload subtitles/i }).click();
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv', buffer: Buffer.from('Start,Duration,Text\n' + csv),
  });
  await expect(page.getByRole('button', { name: /multiple choice/i })).toBeVisible();
  await page.waitForFunction(() => !!window.tvPlayer);
}

const state = (page: Page) => page.evaluate(() => window.tvPlayer.getPlayerState());
const at = (page: Page, seconds: number) => page.evaluate(t => { window.tvPlayer.time = t; }, seconds);
const play = (page: Page) => page.evaluate(() => window.tvPlayer.playVideo());
const quiz = (page: Page) => page.getByRole('button', { name: /multiple choice/i }).click();
const option = (page: Page, word: string) => page.getByRole('button', { name: new RegExp('^[1-4] ' + word + '$') });

async function firstWeatherPrompt(page: Page) {
  const prompt = page.getByText(/^(____ falls|rain ____)$/);
  await expect(prompt).toBeVisible();
  const text = await prompt.textContent();
  await expect(option(page, text === '____ falls' ? 'rain' : 'falls')).toBeVisible();
  return text!;
}

test('entering Multiple Choice while Watch is playing holds the first unanswered question', async ({ page }) => {
  await lesson(page);
  await play(page);
  await at(page, 1);
  await expect(page.getByRole('button', { name: /pause/i }).first()).toBeVisible();
  await quiz(page);
  const prompt = await firstWeatherPrompt(page);
  await at(page, 6.1);
  await expect.poll(() => state(page)).toBe(2);
  await expect(page.getByText(prompt, { exact: true })).toBeVisible();
  await expect(page.getByTitle('Next Subtitle', { exact: true })).toBeDisabled();
});

test('a fresh long caption starts with one gap and remembers an explicit higher level', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  const line = 'Visitors should leave their coats beside the front desk before entering today';
  await lesson(page, `0,6,${line}\n6,1,Welcome`);
  await quiz(page);
  const level = page.getByRole('combobox', { name: 'Next question difficulty' });
  await expect(level).toBeVisible();
  await expect(level).toHaveValue('beginner');
  await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
  const prompt = page.locator('[data-focus-mode] p:visible').filter({ hasText: '____' });
  await expect(prompt).toBeVisible();
  const words = (await prompt.textContent())!.trim().split(/\s+/);
  expect(words.filter(word => word === '____')).toHaveLength(1);
  const original = line.split(' ');
  const answer = original[words.indexOf('____')];
  words[words.indexOf('____')] = answer;
  expect(words).toEqual(original);
  await expect(option(page, answer)).toBeEnabled();

  await level.selectOption('intermediate');
  await expect(page.getByText(/beginner \(1 blank\)/i)).toBeVisible();
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await expect(page.getByText('Blank 1 of 3')).toBeVisible();
  const chosen = await prompt.textContent();
  await page.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: /^Open weather\.csv/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /^Open weather\.csv/ }).click();
  await expect(level).toHaveValue('intermediate');
  await expect(page.getByText('Blank 1 of 3')).toBeVisible();
  await expect(prompt).toHaveText(chosen!);
});

test('two short subtitles stay separate and the first question is ready during player startup', async ({ page }) => {
  await lesson(page, '12,0.2,Oh\n12.2,0.3,rain\n12.5,2,clouds', false);
  await quiz(page);
  await expect(page.getByText('Question 1 of 3', { exact: true })).toBeVisible();
  await expect(page.getByText(/beginner \(1 blank\)/i)).toBeVisible();
  await expect(option(page, 'Oh')).toBeEnabled();
  await expect(page.getByText('Loading video…')).toBeVisible();
  await page.getByRole('button', { name: /^typing$/i }).click();
  const input = page.getByRole('textbox', { name: /type missing word/i });
  await input.fill('O');
  await page.evaluate(() => window.tvPlayer.ready());
  await expect(input).toHaveValue('O');
  await page.getByRole('button', { name: 'Play first line' }).click();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBe(12);
  await at(page, 13);
  await expect.poll(() => state(page)).toBe(2);
  await expect(input).toHaveValue('O');
  await input.fill('Oh');
  await input.press('Enter');
  await expect.poll(() => state(page)).toBe(1);
  await at(page, 12.25);
  await expect(page.getByText('Question 2 of 3', { exact: true })).toBeVisible();
});

test('an individual short subtitle survives a wrong answer, replay, and a jump past several lines', async ({ page }) => {
  await lesson(page, '0,2,alpha beta\n2,4,gamma delta\n6,6,clouds\n12,6,sun');
  await quiz(page);
  await page.getByRole('combobox').selectOption('expert');
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await expect(page.getByText('Blank 1 of 2', { exact: true })).toBeVisible();
  await expect(page.getByText('Question 1 of 4', { exact: true })).toBeVisible();
  await at(page, 2.5);
  await option(page, 'alpha').click();
  const wrong = page.getByRole('button', { name: /^[1-4] (?!beta$)/ }).first();
  await wrong.click();
  await expect(page.getByText('Blank 2 of 2', { exact: true })).toBeVisible();
  await at(page, 16);
  await expect.poll(() => state(page)).toBe(2);
  await expect(page.getByText('Blank 2 of 2', { exact: true })).toBeVisible();
  await expect(wrong).toBeDisabled();
  await expect(page.getByTitle('Previous Subtitle')).toBeDisabled();
  await expect(page.getByTitle('Next Subtitle', { exact: true })).toBeDisabled();
  await expect(page.getByTitle('Jump to this subtitle').last()).toBeDisabled();
  const calls = await page.evaluate(() => window.tvPlayer.calls);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.getByText('00:12').click();
  expect(await page.evaluate(() => window.tvPlayer.calls)).toEqual(calls);
  await page.keyboard.press('r');
  await expect.poll(() => state(page)).toBe(1);
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(0);
  await at(page, 2);
  await expect.poll(() => state(page)).toBe(2);
  await expect(wrong).toBeDisabled();
  await option(page, 'beta').click();
  await expect(page.getByText('Question 1 of 4', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await expect.poll(() => state(page)).toBe(1);
  await at(page, 2.05);
  await expect(page.getByText('Question 2 of 4', { exact: true })).toBeVisible();
  await option(page, 'gamma').click();
  await expect(page.getByText('Blank 2 of 2', { exact: true })).toBeVisible();
  await at(page, 6);
  await expect.poll(() => state(page)).toBe(2);
  await option(page, 'delta').click();
  expect(await state(page)).toBe(2);
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await expect.poll(() => state(page)).toBe(1);
  await at(page, 6.05);
  await expect(option(page, 'clouds')).toBeEnabled();
  await at(page, 12.5);
  await expect.poll(() => state(page)).toBe(2);
  await expect(option(page, 'clouds')).toBeEnabled();
});

test('early answers stop at the solved line until Next Line', async ({ page }) => {
  await lesson(page, '0,6,rain\n10,6,clouds\n16,6,sun');
  await quiz(page);
  await play(page);
  await at(page, 1);
  await option(page, 'rain').click();
  await at(page, 9);
  await expect(page.getByRole('button', { name: 'Next Line', exact: true })).toBeVisible();
  await expect.poll(() => state(page)).toBe(2);
  expect(await page.evaluate(() => window.tvPlayer.calls)).toEqual(['play', 'pause', 5.95]);
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await expect.poll(() => state(page)).toBe(1);
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(10);
  await expect(option(page, 'clouds')).toBeEnabled();
  await at(page, 16);
  await expect.poll(() => state(page)).toBe(2);
  await expect(option(page, 'clouds')).toBeEnabled();
  await page.keyboard.press('r');
  await expect.poll(() => state(page)).toBe(1);
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(9.75);
  await expect(option(page, 'clouds')).toBeEnabled();
  await at(page, 16);
  await expect.poll(() => state(page)).toBe(2);
  await option(page, 'clouds').click();
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await expect(option(page, 'sun')).toBeEnabled();
  await at(page, 22);
  await expect.poll(() => state(page)).toBe(2);
  // Let the previous answer's feedback timer expire.
  await page.waitForTimeout(1300);
  expect(await state(page)).toBe(2);
  await option(page, 'sun').click();
  await expect(page.getByText(/You completed all/)).toBeVisible();
});

test('Watch and Karaoke retain normal playback and navigation after leaving a question', async ({ page }) => {
  await lesson(page);
  await quiz(page);
  const prompt = await firstWeatherPrompt(page);
  await play(page);
  await page.getByRole('button', { name: 'karaoke', exact: true }).click();
  await at(page, 8);
  await expect(page.getByTitle('Next Subtitle', { exact: true })).toBeEnabled();
  await expect(page.getByText('2 / 3', { exact: true }).locator('..').filter({ hasText: 'Playback line' })).toBeVisible();
  await expect(page.getByText('2 / 3')).toBeVisible();
  expect(await state(page)).toBe(1);
  await page.getByRole('button', { name: 'watch', exact: true }).click();
  await page.getByTitle('Next Subtitle', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBe(12);
  await quiz(page);
  await expect.poll(() => state(page)).toBe(2);
  await expect(page.getByText(prompt, { exact: true })).toBeVisible();
});

test('entering focus mode preserves the unanswered blank and only handles each keyboard answer once', async ({ page }) => {
  await lesson(page, '0,6,alpha beta gamma delta\n6,6,clouds');
  await quiz(page);
  await page.getByRole('combobox').selectOption('expert');
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await option(page, 'alpha').click();
  await page.getByRole('button', { name: 'Focus Mode', exact: true }).click();
  await expect(page.getByText('Blank 2 of 4', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^1 / })).toHaveCount(1);
  await play(page);
  await at(page, 7);
  await expect.poll(() => state(page)).toBe(2);
  const key = (await option(page, 'beta').innerText()).trim().charAt(0);
  await page.keyboard.press(key);
  await expect(page.getByText('Blank 3 of 4', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Blank 3 of 4', { exact: true })).toBeVisible();
  expect(await state(page)).toBe(2);
});

test('number keys answer outside the dialog and Next Line releases the pause', async ({ page }) => {
  await lesson(page, '0,6,rain\n6,6,clouds');
  await play(page);
  await quiz(page);
  const key = (await option(page, 'rain').innerText()).trim().charAt(0);
  await at(page, 6);
  await expect.poll(() => state(page)).toBe(2);
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).focus();
  await page.keyboard.press(key);
  await page.keyboard.press('r');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(option(page, 'rain')).toBeEnabled();
  expect(await state(page)).toBe(2);
  await page.keyboard.press(key);
  expect(await state(page)).toBe(2);
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await expect.poll(() => state(page)).toBe(1);
  await at(page, 6.25);
  await expect(option(page, 'clouds')).toBeEnabled();
});

test('a single-question replay starts unsolved', async ({ page }) => {
  await lesson(page, '0,6,sun');
  await quiz(page);
  const input = page.getByRole('textbox', { name: /type missing word/i });
  await expect(option(page, 'sun')).toHaveCount(0);
  await input.fill('sun');
  await input.press('Enter');
  await expect(page.getByText('Typing practice')).toBeVisible();
  await expect(page.getByText(/1 of 1 answers correct/)).toBeVisible();
  await expect(page.getByText(/listening|master listener/i)).toHaveCount(0);
  await page.getByRole('button', { name: /play again/i }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await expect(input).toBeEnabled();
  await expect(input).toHaveValue('');
});

test('repeat stays on the selected line across clock jumps and clears on navigation or quiz entry', async ({ page }) => {
  await lesson(page);
  await page.getByRole('button', { name: 'Looping' }).click();
  await play(page);
  await at(page, 6.14);
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBe(0);
  await at(page, 13);
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBe(0);
  await page.getByTitle('Next Subtitle', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
  await at(page, 7);
  await expect(page.getByText('2 / 3')).toBeVisible();
  await page.getByRole('button', { name: 'Repeat 3x' }).click();
  for (let i = 0; i < 3; i++) {
    await at(page, 12.1);
    await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBe(5.75);
    await at(page, 7);
    await expect(page.getByText('2 / 3')).toBeVisible();
  }
  await at(page, 12.1);
  await expect(page.getByText('3 / 3')).toBeVisible();
  await page.getByRole('button', { name: 'Looping' }).click();
  await quiz(page);
  await expect(page.getByRole('button', { name: 'Looping' })).toHaveCount(0);
  await expect.poll(() => state(page)).toBe(2);
  await page.getByRole('button', { name: /karaoke/i }).click();
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0);
});

test('answers fit next to the player at laptop height in normal and Focus Mode', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await lesson(page, '0,6,the morning train is late again today\n6,6,dawn');
  await quiz(page);
  await expect(page.getByRole('heading', { name: /abcdefghijk/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /abcdefghijk/ })).toBeInViewport({ ratio: 1 });
  const firstLine = page.getByRole('button', { name: 'Play first line' });
  await expect(firstLine).toBeInViewport({ ratio: 1 });
  await firstLine.click();
  await expect(page.getByRole('button', { name: /Replay Line/ })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '0.75x', exact: true })).toBeInViewport({ ratio: 1 });
  for (const focus of [false, true]) {
    if (focus) await page.getByRole('button', { name: 'Focus Mode', exact: true }).click();
    await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
    await expect(page.getByTitle('Click to Play/Pause')).toBeInViewport({ ratio: 1 });
    for (const key of [1, 2, 3, 4]) {
      await expect(page.getByRole('button', { name: new RegExp('^' + key + ' ') })).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
});

test('phone replay returns from the review to the prompt and the score counts individual guesses', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await lesson(page, '0,6,rain falls');
  await quiz(page);
  await page.getByRole('combobox').selectOption('expert');
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await page.getByRole('button', { name: /^[1-4] (?!rain$)/ }).first().click();
  await option(page, 'rain').click();
  await option(page, 'falls').click();
  await expect(page.getByText(/2 of 3 answers correct/)).toBeVisible();
  await expect(page.getByText('67%', { exact: true })).toBeVisible();
  await page.mouse.move(15, 410);
  await page.mouse.wheel(0, 1200);
  await page.getByRole('button', { name: /Play Again/ }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await expect(page.getByText('Blank 1 of 2')).toBeInViewport({ ratio: 1 });
  await expect(option(page, 'rain')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('No video stays disabled during playback and after a player error', async ({ page }) => {
  await lesson(page);
  await play(page);
  const control = page.getByRole('button', { name: 'No video', exact: true });
  const tooltip = page.getByRole('tooltip', { name: 'Coming soon' });
  await expect(control).toBeDisabled();
  await expect(tooltip).toBeHidden();
  await control.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toBeInViewport({ ratio: 1 });
  await control.click({ force: true });
  expect(await state(page)).toBe(1);
  await expect(page.getByRole('button', { name: 'Open audio file' })).toHaveCount(0);
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();

  await page.evaluate(() => window.tvPlayer.fail(100));
  await expect(page.getByRole('button', { name: 'Practice text' })).toBeEnabled();
  await expect(control).toBeDisabled();
  await expect(control).toHaveAccessibleDescription('Coming soon');
  await control.hover();
  await expect(tooltip).toBeVisible();
});

test('one short text-only question reports typing without listening claims', async ({ page }) => {
  await lesson(page, '0,6,sun');
  await page.evaluate(() => window.tvPlayer.fail(100));
  await page.getByRole('button', { name: 'Practice text' }).click();
  await expect(page.getByRole('button', { name: /replay/i })).toHaveCount(0);
  const input = page.getByRole('textbox', { name: 'Type missing word' });
  await input.fill('sun');
  await input.press('Enter');
  await expect(page.getByText('All submissions correct')).toBeVisible();
  await expect(page.getByText('Typing practice').locator('..')).toContainText('Text only');
  await expect(page.getByText(/1 of 1 answers correct/)).toBeVisible();
  await expect(page.getByText('100%', { exact: true })).toBeVisible();
  await expect(page.getByText(/listening|master listener/i)).toHaveCount(0);
});

test('narrow text-only questions give reading clues after each mistake', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await lesson(page, '0,6,It rains\n6,6,It snows\n12,6,It freezes');
  await page.evaluate(() => window.tvPlayer.fail(100));
  await page.getByRole('button', { name: 'Practice text' }).click();

  const prompt = page.locator('p').filter({ hasText: /read the sentence.*context/i });
  const retry = page.locator('p').filter({ hasText: /reread the words around the blank/i });
  for (const [index, answer] of ['rains', 'snows'].entries()) {
    await expect(page.getByText(`Question ${index + 1} of 3`, { exact: true })).toBeVisible();
    await expect(page.getByText(`${index + 1} / 3`, { exact: true })).toBeVisible();
    const correct = option(page, answer);
    await correct.evaluate(button => button.scrollIntoView({ block: 'center' }));
    await expect(prompt).toBeInViewport();
    await expect(prompt).not.toContainText(/listen|replay/i);
    await expect(retry).toHaveCount(0);
    await option(page, 'freezes').click();
    await expect(retry).toBeInViewport();
    await expect(retry).not.toContainText(/listen|replay/i);
    await correct.click();
  }
  await expect(page.getByText('Question 3 of 3', { exact: true })).toBeVisible();
  await option(page, 'freezes').click();
  await expect(page.getByText(/3 of 5 answers correct/)).toBeVisible();
  await expect(page.getByText('Multiple Choice · Word recognition').locator('..')).toContainText('Text only');
  await expect(page.getByText(/listening|master listener/i)).toHaveCount(0);
  await expect(page.getByText('60%', { exact: true })).toBeVisible();
  await expect(page.getByText('Retry without a hint').locator('..').locator('dd')).toHaveText('2');
  await expect(page.getByRole('button', { name: /replay/i })).toHaveCount(0);
});

test.describe('phone quiz navigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('two delayed Next Line taps leave both new questions unanswered', async ({ page }) => {
    await lesson(page, '0,6,rain\n6,6,clouds\n12,6,sun');
    await quiz(page);
    await play(page);
    const next = page.getByRole('button', { name: 'Next Line', exact: true });
    for (const [index, answer] of ['rain', 'clouds'].entries()) {
      const count = index + 1;
      await at(page, count * 6);
      await expect.poll(() => state(page)).toBe(2);
      await option(page, answer).tap();
      await expect(page.getByText('Choose Next Line to continue')).toBeVisible();
      await next.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1500); // Outlast the former 1200 ms playback timer.
      expect(await state(page)).toBe(2);
      await expect(page.getByText(`Question ${count} of 3`)).toBeVisible();
      await expect(next).toBeInViewport();
      await next.tap();
      await expect(page.getByText(`Question ${count + 1} of 3`)).toBeVisible();
      await expect(page.getByText('Select an option to proceed')).toBeVisible();
      await expect(page.getByText(`Score: ${count * 10}`, { exact: true })).toBeVisible();
      await expect(page.getByText(`100% (${count}/${count})`, { exact: true })).toBeVisible();
      await expect.poll(() => state(page)).toBe(1);
    }
    await option(page, 'sun').tap();
    await expect(page.getByText('Words to Revise (0)')).toBeVisible();
  });
});

for (const lines of [['Hola'], ['Hola', 'Hola'], ['¡Hola!', 'HOLA.']]) {
  test('offline recall ignores number shortcuts for ' + lines.join(' / '), async ({ page }) => {
    await enableNoVideo(page);
    await page.route('https://**/*', route => route.abort());
    await lesson(page, lines.map((word, i) => i + ',1,' + word).join('\n'));
    await page.getByRole('button', { name: 'No video' }).click();
    await quiz(page);
    const input = page.getByRole('textbox', { name: /type missing word/i });
    for (const i of lines.keys()) {
      await expect(input).toHaveValue('');
      await expect(page.getByRole('button', { name: /^[1-4] / })).toHaveCount(0);
      await input.blur();
      await page.keyboard.press('1');
      await expect(page.getByText('Question ' + (i + 1) + ' of ' + lines.length, { exact: true })).toBeVisible();
      await expect(page.getByText('Score: ' + i * 10, { exact: true })).toBeVisible();
      await expect(page.getByText(i ? 'Submission Accuracy: 100% (1/1)' : 'Submission Accuracy: —', { exact: true })).toBeVisible();
      await input.fill('hola');
      await page.getByRole('button', { name: 'Submit', exact: true }).click();
    }
    await expect(page.getByText('Final Score').locator('..')).toHaveText('Final Score' + lines.length * 10);
    await expect(page.getByText('Typing practice', { exact: true })).toBeVisible();
  });
}

test('preloads word blanks in a short mixed-script lesson without a matching tag', async ({ page }) => {
  await lesson(page, '0,0.3,今天，明天！\n0.3,1,Next 今天', false);
  await quiz(page);
  await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
  const sentence = page.locator('p').filter({ hasText: /^(____，明天！|今天，____！)$/ });
  await expect(sentence).toBeVisible();
  const answer = (await sentence.textContent())!.startsWith('____') ? '今天' : '明天';
  await expect(option(page, answer)).toBeEnabled();
  await page.getByRole('button', { name: /^typing$/i }).click();
  await expect(page.getByRole('textbox', { name: 'Type missing word' })).toBeEnabled();
  await expect(sentence).toBeVisible();
});

for (const mode of ['Multiple Choice', 'Typing']) {
  test(`${mode} hides repeated clues through retries and solved Expert blanks`, async ({ page }) => {
    await lesson(page, '0,6,Verde azul verde azul\n6,6,Bosque mesa papel barco');
    if (mode === 'Typing') await page.getByRole('button', { name: /^typing$/i }).click();
    else await quiz(page);
    await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
    const prompt = page.locator('[data-focus-mode] p:visible').filter({ hasText: '____' });
    await expect(prompt).toHaveText(/^(____ azul ____ azul|Verde ____ verde ____)$/);

    async function answer(word: string) {
      if (mode === 'Typing') {
        const input = page.getByRole('textbox', { name: /type missing word/i });
        await input.fill(word);
        await input.press('Enter');
      } else {
        await option(page, word).click();
      }
    }

    await page.getByRole('combobox').selectOption('expert');
    await page.getByRole('button', { name: 'Restart quiz' }).click();
    await page.getByRole('button', { name: 'Confirm & Restart' }).click();
    await expect(page.getByText('Blank 1 of 4', { exact: true })).toBeVisible();
    await answer('Verde');
    await answer('azul');
    await expect(page.getByText('Blank 3 of 4', { exact: true })).toBeVisible();
    await expect(prompt).toHaveText('____ ____ ____ ____');
    if (mode === 'Typing') await answer('mesa');
    else await page.getByRole('button', { name: /^[1-4] (?!verde$)/i }).first().click();
    await expect(prompt).toHaveText('____ ____ ____ ____');
    await answer('verde');
    await expect(prompt).toHaveText('Verde ____ verde ____');
  });
}

test('buffering replay seeks once immediately and stops at the new short line end', async ({ page }) => {
  await page.clock.install();
  await lesson(page, '1,0.2,rain\n1.2,2,clouds');
  await quiz(page);
  await page.getByRole('button', { name: 'Play first line' }).click();
  await at(page, 1.2);
  await expect.poll(() => state(page)).toBe(2);
  await delaySeek(page);
  await page.evaluate(() => window.tvPlayer.signal(3));
  const replay = page.getByRole('button', { name: /Replay Line/ });
  await replay.click();
  await replay.click();
  const calls = () => page.evaluate(() => window.tvPlayer.calls);
  expect(await calls()).toEqual([0.75, 'play']);
  await page.clock.runFor(400);
  expect(await calls()).toEqual([0.75, 'play']);
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(0.75);
  await at(page, 1.2);
  await page.clock.runFor(100);
  expect(await calls()).toEqual([0.75, 'play', 'pause']);
  await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
});
