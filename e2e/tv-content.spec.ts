import { expect, test, type Page } from '@playwright/test';
import { activeScore, finishClip, mockTvPlayer, openTvLesson } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });
test.beforeEach(async ({ page }) => { await mockTvPlayer(page); });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function playQuestion(page: Page, number: number, total: number) {
  await expect(page.locator('.exercise')).toContainText('Question ' + number + '/' + total);
  await expect(button(page, 'Pause')).toBeVisible();
  await finishClip(page);
  await expect(button(page, 'Play')).toBeVisible();
}

test('JSON with duplicate IDs and indentation hides the right word and can finish', async ({ page }) => {
  await page.goto('/tv.html');
  await expect(button(page, 'Open lesson')).toBeFocused();
  await page.evaluate(() => {
    const cues = ['   rain falls now', 'clouds'].map((text, index) => ({
      id: 'same', index, startMs: index * 6000, endMs: (index + 1) * 6000,
      text, normalizedText: text.trim(),
    }));
    const project = {
      id: 'lesson', title: 'Weather', youtubeVideoId: 'abcdefghijk', youtubeUrl: '', createdAt: '', updatedAt: '',
      tracks: [{ id: 'track', languageCode: 'en', languageName: 'English', filename: 'weather.csv', format: 'csv', cues }],
    };
    const text = JSON.stringify({ version: 1, exportedAt: '', project });
    const upload = JSON.stringify({ filename: 'weather.json', url: '', title: 'Weather', text });
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => {
      if (data === 'start') port1.postMessage(JSON.stringify({ upload }));
    };
    window.dispatchEvent(new MessageEvent('message', { data: 'ltl', ports: [port2] }));
  });
  await button(page, 'Add lesson').click();
  await button(page, 'Save and open').click();
  await button(page, 'Quiz').click();
  await playQuestion(page, 1, 2);
  await expect(page.locator('.exercise h2')).toHaveText('____ falls now');
  await button(page, 'rain').click();
  await playQuestion(page, 2, 2);
  await button(page, 'clouds').click();
  await expect(page.locator('.summary .result dd')).toHaveText(['20', '100%', '2 / 2', '0']);
});

test('one miss and four solved Expert blanks count as five attempts', async ({ page }) => {
  await openTvLesson(page, 'Start,Duration,Text\n0,6,alpha beta gamma delta');
  await button(page, 'Quiz').click();
  const level = page.locator('.controls button').last();
  for (let i = 0; i < 3; i++) await level.click();
  await expect(level).toHaveText(/expert/i);
  await playQuestion(page, 1, 1);
  await button(page, 'beta').click();
  await expect(page.getByRole('status')).toHaveText('Try again');
  for (const [index, word] of ['alpha', 'beta', 'gamma', 'delta'].entries()) {
    await expect(page.locator('.exercise')).toContainText('Blank ' + (index + 1) + '/4');
    await button(page, word).click();
  }
  await expect(page.locator('.summary .result dd')).toHaveText(['10', '80%', '1 / 1', '1']);
  await expect(page.locator('.review h4')).toHaveText('alpha');
  await expect(page.locator('.review s')).toHaveText('beta');
});

test('the same wrong choice on repeated lyrics appears under both questions', async ({ page }) => {
  // The third lyric supplies the same distractor on both appearances of the chorus.
  await openTvLesson(page, 'Start,Duration,Text\n0,6,echo\n6,6,echo\n12,6,sun');
  await button(page, 'Quiz').click();
  for (const number of [1, 2]) {
    await playQuestion(page, number, 3);
    await button(page, 'sun').click();
    await expect(button(page, 'sun')).toBeDisabled();
    await button(page, 'echo').click();
  }
  await playQuestion(page, 3, 3);
  await button(page, 'sun').click();
  await expect(page.locator('.summary .result dd')).toHaveText(['28', '60%', '3 / 3', '2']);
  await expect(page.locator('.review article small')).toHaveText(['Question 1', 'Question 2']);
  await expect(page.locator('.review s')).toHaveText(['sun', 'sun']);
});

test('skips music notes and requires typing for a single Korean word', async ({ page }) => {
  await openTvLesson(page, 'Start,Duration,Text\n0,6,♪\n6,6,안녕하세요');
  await button(page, 'Quiz').click();
  await playQuestion(page, 1, 1);
  await expect(page.locator('.choices button')).toHaveCount(0);
  const input = page.getByPlaceholder('Missing word');
  await expect(input).toBeFocused();
  await input.fill('안녕하세요');
  await input.press('Enter');
  await expect(page.locator('.summary .result dd')).toHaveText(['10', '100%', '1 / 1', '0']);
});

test('skips music notes and offers four Korean choices from the lesson', async ({ page }) => {
  const words = ['오늘은', '하늘이', '아주', '맑아요'];
  await openTvLesson(page, 'Start,Duration,Text\n0,6,♪\n6,6,' + words.join(' '));
  await button(page, 'Quiz').click();
  await playQuestion(page, 1, 1);
  await expect(page.locator('.choices button')).toHaveText(Array(4).fill(/^\p{Script=Hangul}+$/u));
  expect((await page.locator('.choices button').allTextContents()).sort()).toEqual([...words].sort());
  const prompt = await page.locator('.exercise h2').innerText();
  const blank = prompt.split(/\s+/).indexOf('____');
  expect(blank).toBeGreaterThanOrEqual(0);
  await button(page, words[blank]).click();
  await expect(page.locator('.summary .result dd')).toHaveText(['10', '100%', '1 / 1', '0']);
});

test('web progress is opt-in and separate from an existing TV attempt across reloads', async ({ page }) => {
  await page.goto('/tv.html');
  await expect(button(page, 'Open lesson')).toBeFocused();
  await page.evaluate(() => {
    const cues = ['El parque', 'queda cerca', 'La calle', 'tiene árboles', 'El mercado', 'abre temprano']
      .map((text, index) => ({ text, normalizedText: text.toLowerCase(), index, id: String(index),
        startMs: index * 3000, endMs: (index + 1) * 3000 }));
    const project = { id: 'city', title: 'City', youtubeVideoId: 'abcdefghijk', youtubeUrl: '',
      createdAt: '', updatedAt: '', tracks: [{ id: 'es', languageCode: 'es', languageName: 'Spanish',
        filename: 'city.csv', format: 'csv', cues }] };
    const progress = { mode: 'typing', difficulty: 'beginner', quizVersion: 2, activeCueIndex: 4,
      currentTimeMs: 13000, completedCueIds: ['0+1', '2+3'], score: 14, totalAttempts: 5, correctAnswers: 2,
      mistakes: ['parque', 'calle'].map(targetWord => ({ targetWord, cueText: targetWord, incorrectOptions: ['casa'] })) };
    const text = JSON.stringify({ version: 1, exportedAt: '', project, progress });
    const upload = JSON.stringify({ filename: 'city.json', url: '', title: '', text });
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => {
      if (data === 'start') port1.postMessage(JSON.stringify({ upload }));
    };
    window.dispatchEvent(new MessageEvent('message', { data: 'ltl', ports: [port2] }));
  });
  await button(page, 'Add lesson').click();
  await expect(page.locator('.dialog')).toContainText('Type · Question 5 of 6 · Blank 1 · 2 to review · 14 points');
  await button(page, 'Save and resume').click();
  await expect(page.locator('.exercise')).toContainText('Question 5/6');
  await expect(activeScore(page, 14)).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, 'Add lesson').click();
  await button(page, 'Discard').click();
  await expect(page.locator('.project')).toHaveCount(1);
  await button(page, 'Add lesson').click();
  await button(page, 'Start fresh').click();
  await expect(page.locator('.lyrics')).toContainText('Line 1 of 6');
  await button(page, 'Library').click();
  await expect(page.locator('.project').filter({ hasText: 'Watch' })).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.project')).toHaveCount(2);
  await expect(page.locator('.project').filter({ hasText: 'Watch' })).toHaveCount(1);
  await button(page, 'Continue').click();
  await expect(page.locator('.exercise')).toContainText('Question 5/6');
  await expect(activeScore(page, 14)).toBeVisible();
});

test('720p remote opens meanings only in review and Back keeps the selected card', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const words = ['quartz', 'hello', 'world'];
  await openTvLesson(page, 'Start,Duration,Text\n0,6,quartz\n6,6,hello\n12,6,world');
  await button(page, 'Type').click();
  const input = page.getByPlaceholder('Missing word');
  for (const word of words) {
    await input.fill('guess');
    await input.press('Enter');
    await expect(page.getByRole('button', { name: /^Meaning of/ })).toHaveCount(0);
    await expect(page.getByText('English · a greeting')).toHaveCount(0);
    await input.fill(word);
    await input.press('Enter');
    await finishClip(page);
  }

  const review = page.getByRole('region', { name: 'Missed words' });
  const quartz = review.getByRole('button', { name: /^Replay phrase for quartz/ });
  await expect(quartz).toBeFocused();
  await page.context().setOffline(true);
  await expect(quartz).toHaveAccessibleDescription('Meaning unavailable');
  await expect(review.getByText('Meaning unavailable')).toBeInViewport({ ratio: 1 });
  await expect(button(page, 'Meaning of quartz')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(quartz).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Replay phrase for hello, question 2')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const hello = button(page, 'Meaning of hello');
  await expect(hello).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('English · a greeting')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(page.getByText('English · a greeting')).toHaveCount(0);
  await expect(hello).toBeFocused();
  await expect(hello).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.result dd')).toHaveText(['26', '50%', '3 / 3', '3']);
  await expect(review.getByRole('article')).toHaveCount(3);
  await page.keyboard.press('ArrowLeft');
  await expect(review.getByRole('button', { name: /^Replay phrase for hello/ })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(review.getByRole('button', { name: /^Replay phrase for world/ })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Retry 3 missed words')).toBeFocused();
});
