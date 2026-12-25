import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { enableNoVideo, mockTvPlayer, openTvLesson } from './tvPlayer';

// Signed, zero-filled PCM exercises the browser's decoder and clock without a recording.
function silentWav(seconds: number) {
  const rate = 8000;
  const bytes = seconds * rate * 2;
  const buffer = Buffer.alloc(44 + bytes);
  buffer.write('RIFF');
  buffer.writeUInt32LE(36 + bytes, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(bytes, 40);
  return { name: 'private.wav', mimeType: 'audio/wav', buffer };
}

const recording = silentWav(18);
const damaged = { ...recording, buffer: Buffer.from('not a WAV') };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const embed = (page: Page) => page.locator('[id^="yt-player-"]');

test.beforeEach(async ({ page }) => {
  await enableNoVideo(page);
  await mockTvPlayer(page);
  await page.route('https://**/*', route => route.abort());
});

async function openWebLesson(page: Page) {
  await page.goto('/');
  await button(page, 'Paste link').click();
  await page.getByRole('textbox').fill('https://youtu.be/abcdefghijk');
  await button(page, 'Upload subtitles').click();
  await page.locator('input[accept*=".csv"]').setInputFiles({
    name: 'weather.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Start,Duration,Text\n0,6,rain\n6,6,clouds'),
  });
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
}

async function openPicker(page: Page, name = 'Open audio file') {
  await expect(button(page, name)).toBeEnabled();
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    button(page, name).press('Enter'),
  ]);
  expect(await picker.element().getAttribute('accept')).toBe('audio/*');
  return picker;
}

async function expectAudioOnly(page: Page) {
  const audio = page.locator('audio');
  await expect(audio).toHaveJSProperty('duration', 18);
  await expect(embed(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.tvPlayer.calls)).toContain('destroy');
  expect(await page.evaluate(() => window.tvPlayer.getPlayerState())).not.toBe(1);
  await expect(button(page, 'Video')).toBeEnabled();
  return audio;
}

async function turnVideoOff(page: Page) {
  await button(page, 'No video').press('Enter');
  await expect(embed(page)).toHaveCount(0);
  await expect(page.locator('audio')).toHaveCount(0);
  await expect(button(page, 'Video')).toBeEnabled();
  await expect(button(page, 'Open audio file')).toHaveAccessibleDescription(/matching.*stays on this device/i);
  await expect(page.getByText('Video off', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.tvPlayer.calls)).toContain('destroy');
  expect(await page.evaluate(() => window.tvPlayer.getPlayerState())).not.toBe(1);
}

test('web turns off video with no picker and keeps the same practice question', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWebLesson(page);
  await page.getByRole('button', { name: /^multiple choice$/i }).click();
  await button(page, 'Play first line').click();
  await page.evaluate(() => { window.tvPlayer.time = 3; });
  let filesRequested = 0;
  page.on('filechooser', () => { filesRequested++; });
  await expect(button(page, 'Open audio file')).toHaveCount(0);
  await turnVideoOff(page);
  await expect(page.getByText('Question 1 of 2', { exact: true })).toBeVisible();
  const wrong = page.getByRole('button', { name: /^[1-4] clouds$/ });
  await wrong.click();
  await expect(wrong).toBeDisabled();
  expect(await page.locator('html').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await button(page, 'Video').press('Enter');
  await expect(embed(page)).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBeCloseTo(3);
  await expect(wrong).toBeDisabled();
  expect(filesRequested).toBe(0);
});

test('web keyboard switches sources mid-quiz without losing the current question', async ({ page }) => {
  await openWebLesson(page);
  await button(page, '0.75x').click();
  await page.getByRole('button', { name: /^multiple choice$/i }).click();
  await button(page, 'Play first line').click();
  const rain = page.getByRole('button', { name: /^[1-4] rain$/ });
  await rain.click();
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await page.evaluate(() => { window.tvPlayer.time = 9; });
  await expect(page.getByText('Question 2 of 2')).toBeVisible();
  await page.evaluate(() => window.tvPlayer.pauseVideo());
  await rain.click(); // Incorrect for the second question.
  await expect(rain).toBeDisabled();

  await turnVideoOff(page);
  await expect(rain).toBeDisabled();
  const picker = await openPicker(page, 'Open audio file');
  await picker.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(audio).toHaveJSProperty('playbackRate', 0.75);
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(audio).toHaveJSProperty('currentTime', 9);
  await expect(rain).toBeDisabled();

  await page.keyboard.press('r');
  await expect(audio).toHaveJSProperty('paused', false);
  const replayAt = await audio.evaluate((el: HTMLAudioElement) => el.currentTime);
  expect(replayAt).toBeGreaterThanOrEqual(5.75);
  expect(replayAt).toBeLessThan(8);
  // Overrun the clip. The exercise must stop on its unanswered line.
  await audio.evaluate((el: HTMLAudioElement) => { el.currentTime = 13; });
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(audio).toHaveJSProperty('currentTime', 11.95);
  await button(page, 'Video').press('Enter');
  await expect(page.locator('audio')).toHaveCount(0);
  await expect(embed(page)).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBeCloseTo(11.95);
  expect(await page.evaluate(() => window.tvPlayer.rate)).toBe(0.75);
  await expect(rain).toBeDisabled();
  await page.getByRole('button', { name: /^[1-4] clouds$/ }).click();
  await expect(page.getByText(/You completed all/)).toBeVisible();
});

test('web reuses the chosen recording until its duration no longer covers the lesson position', async ({ page }) => {
  await openWebLesson(page);
  await turnVideoOff(page);
  const picker = await openPicker(page, 'Open audio file');
  await picker.setFiles(silentWav(4));
  await expect(page.locator('audio')).toHaveJSProperty('duration', 4);
  let filesRequested = 0;
  page.on('filechooser', () => { filesRequested++; });
  await button(page, 'Video').click();
  await expect(embed(page)).toBeAttached();
  await button(page, 'No video').click();
  await expect(page.locator('audio')).toHaveJSProperty('duration', 4);
  await button(page, 'Video').click();
  await expect(embed(page)).toBeAttached();
  await page.evaluate(() => { window.tvPlayer.time = 8; });
  await turnVideoOff(page);
  expect(filesRequested).toBe(0);
  await expect(page.getByRole('alert')).toContainText('ends before your current position');
  const longer = await openPicker(page, 'Open audio file');
  await longer.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(audio).toHaveJSProperty('currentTime', 8);
});

test('web stays video-free after cancellation or invalid audio, plays a local file and releases it on Home', async ({ page }) => {
  await openWebLesson(page);
  await page.getByTitle('Play (Space)', { exact: true }).click();
  await turnVideoOff(page);
  const cancel = await openPicker(page, 'Open audio file');
  await cancel.element().dispatchEvent('cancel');
  await expect(embed(page)).toHaveCount(0);
  const invalid = await openPicker(page, 'Open audio file');
  await invalid.setFiles(damaged);
  await expect(page.getByRole('alert')).toContainText('playable audio');
  await expect(embed(page)).toHaveCount(0);
  await expect(page.locator('audio')).toHaveCount(0);

  const retry = await openPicker(page, 'Open audio file');
  await retry.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(audio).toHaveJSProperty('paused', false);
  const bars = page.locator('.lesson-playback-bars > span').first();
  await expect(bars).toHaveCSS('animation-name', 'lesson-playback-pulse');
  await button(page, 'Pause audio').click();
  await expect(bars).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button(page, 'Play audio').click();
  await expect(audio).toHaveJSProperty('paused', false);
  await expect(bars).toHaveCSS('animation-name', 'none');
  const original = await page.evaluateHandle(() => document.querySelector('audio')!);
  const replacement = await openPicker(page, 'Change audio');
  await replacement.setFiles(damaged);
  await expect(page.getByRole('alert')).toContainText('playable audio');
  expect(await original.evaluate(el => el.isConnected && !el.paused)).toBe(true);

  const [backup] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download Project').click(),
  ]);
  const json = await readFile(await backup.path(), 'utf8');
  expect(JSON.parse(json).project.youtubeVideoId).toBe('abcdefghijk');
  expect(json).not.toMatch(/private\.wav|blob:|data:audio/);
  expect(json).not.toContain(recording.buffer.subarray(0, 24).toString('base64'));
  await button(page, 'Home').click();
  await expect.poll(() => original.evaluate(el => el.paused && !el.hasAttribute('src'))).toBe(true);
  await page.getByRole('button', { name: /Open weather.csv/ }).click();
  await expect(embed(page)).toBeAttached();
  await expect(button(page, 'Change audio')).toHaveCount(0);
});

test('TV remote switches sources and controls playback in Watch', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await openTvLesson(page);
  await expect(button(page, 'Play')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Pause')).toBeFocused();
  await page.evaluate(() => { window.tvPlayer.time = 3; });
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await expect(button(page, 'No video')).toBeFocused();
  let requests = 0;
  page.on('filechooser', () => { requests++; });
  await page.keyboard.press('Enter');
  await expect(embed(page)).toHaveCount(0);
  await expect(button(page, 'Video')).toBeFocused();
  expect(requests).toBe(0);
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Open audio file')).toBeFocused();
  // Android pauses the activity while the file chooser is in front.
  const cancelled = await openPicker(page);
  await page.evaluate(() => window.tvMedia?.('pause'));
  await cancelled.element().dispatchEvent('cancel');
  await expect(embed(page)).toHaveCount(0);
  await expect(button(page, 'Open audio file')).toBeFocused();
  const picker = await openPicker(page);
  await page.evaluate(() => window.tvMedia?.('pause'));
  await picker.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(button(page, 'Change audio')).toBeFocused();
  await expect(audio).toHaveJSProperty('paused', false);
  expect(await audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThanOrEqual(3);
  await page.evaluate(() => window.tvMedia?.('next'));
  await expect(page.locator('.lyrics h2')).toHaveText('clouds');
  await page.evaluate(() => window.tvMedia?.('pause'));
  await expect(audio).toHaveJSProperty('paused', true);
  const position = await audio.evaluate((el: HTMLAudioElement) => el.currentTime);
  expect(position).toBeGreaterThanOrEqual(6);
  await button(page, 'Video').press('Enter');
  await expect(embed(page)).toBeAttached();
  await expect(audio).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBeCloseTo(position, 1);
  await expect(button(page, 'Play')).toBeVisible();

  const previousRequests = requests;
  await button(page, 'No video').press('Enter');
  const restored = await expectAudioOnly(page);
  await expect(restored).toHaveJSProperty('paused', true);
  await expect.poll(() => restored.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeCloseTo(position, 1);
  expect(requests).toBe(previousRequests);
});

test('TV quiz retains speed, position and rejected answers after a failed selection and retry', async ({ page }) => {
  await openTvLesson(page);
  await button(page, 'Slower').click();
  await button(page, 'Quiz').click();
  await button(page, 'rain').click();
  await page.evaluate(() => { window.tvPlayer.time = 9; });
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await button(page, 'rain').click();
  await expect(button(page, 'rain')).toBeDisabled();
  await page.evaluate(() => window.tvMedia?.('pause'));

  await button(page, 'No video').press('Enter');
  await expect(embed(page)).toHaveCount(0);
  await expect(button(page, 'rain')).toBeDisabled();
  const invalid = await openPicker(page);
  await invalid.setFiles(damaged);
  await expect(page.getByRole('alert')).toContainText('playable audio');
  await expect(embed(page)).toHaveCount(0);
  const retry = await openPicker(page);
  await retry.setFiles(recording);
  const audio = await expectAudioOnly(page);
  await expect(audio).toHaveJSProperty('playbackRate', 0.75);
  await expect(audio).toHaveJSProperty('currentTime', 9);
  await expect(button(page, 'rain')).toBeDisabled();
  await expect(button(page, 'clouds')).toBeEnabled();
  await button(page, 'Replay').press('Enter');
  await expect(audio).toHaveJSProperty('paused', false);
  const replayAt = await audio.evaluate((el: HTMLAudioElement) => el.currentTime);
  expect(replayAt).toBeGreaterThanOrEqual(5.75);
  expect(replayAt).toBeLessThan(8);
  await button(page, 'Video').press('Enter');
  await expect(embed(page)).toBeAttached();
  await expect(button(page, 'Pause')).toBeVisible();
  expect(await page.evaluate(() => window.tvPlayer.rate)).toBe(0.75);
  await expect(button(page, 'rain')).toBeDisabled();
  await expect(button(page, 'clouds')).toBeEnabled();
});
