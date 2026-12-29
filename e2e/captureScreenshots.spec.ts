import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starter } from '../src/tv/starter';
import { mockTvPlayer } from './tvPlayer';

const root = fileURLToPath(new URL('../', import.meta.url));

// Run npx playwright test e2e/captureScreenshots.spec.ts to refresh the guide.
// Use the built-in lesson and an illustrated stand-in for the external video
// so the screenshots work offline and contain no third-party lyrics or footage.
test('capture the web guide', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockTvPlayer(page);
  const cover = 'https://img.youtube.com/vi/abcdefghijk/hqdefault.jpg';
  await page.route(cover, route => route.fulfill({
    path: path.join(root, 'src/tv/train.webp'), contentType: 'image/webp',
  }));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const capture = async (file: string, fullPage = false) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(root, 'docs/images', file), fullPage, animations: 'disabled' });
  };
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Find a song' })).toBeVisible();
  await capture('01_home_view.png');

  await button('Paste link').click();
  await page.getByRole('textbox', { name: /YouTube video URL/ }).fill('https://youtu.be/abcdefghijk');
  await capture('02_home_url_filled.png');
  await button('Upload subtitles').click();
  await page.getByLabel(/Lesson name/).fill(starter.title);
  await page.addStyleTag({ content: `.web-recording > div:first-child { background: center / cover url("${cover}") }` });
  await capture('03_import_view.png', true);

  const lines = starter.tracks[0].cues.map(cue =>
    [cue.startMs / 1000, (cue.endMs - cue.startMs) / 1000, cue.text].join(','));
  await page.getByLabel('Choose a CSV, SRT or VTT subtitle file').setInputFiles({
    name: 'The Last Train.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['Start,Duration,Text', ...lines].join('\n')),
  });
  await expect(page.getByText('Synchronized Subtitles')).toBeVisible();
  await page.evaluate(() => {
    window.tvPlayer.time = 5.8;
    window.tvPlayer.playVideo();
  });
  await expect(page.locator('.watch-lyrics p').first()).toHaveText(starter.tracks[0].cues[1].text);
  await capture('04_workspace_watch_mode.png', true);
  await page.getByRole('button', { name: /^karaoke$/i }).click();
  await expect(page.locator('.karaoke-lyrics h2')).toHaveText(starter.tracks[0].cues[1].text);
  await capture('05_workspace_karaoke_mode.png', true);
  await page.evaluate(() => window.tvPlayer.pauseVideo());
  const quiz = page.getByRole('button', { name: /^multiple choice$/i });
  await quiz.click();
  await expect(page.getByText(/select an option to proceed/i)).toBeVisible();
  await capture('06_workspace_multiple_choice.png', true);
  await page.getByRole('button', { name: /^typing$/i }).click();
  await expect(page.getByRole('textbox', { name: 'Type missing word' })).toBeFocused();
  // Full-page capture resizes the visual viewport, which can scroll the focused input.
  await page.getByRole('textbox', { name: 'Type missing word' }).blur();
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture('07_workspace_typing_mode.png', true);

  await button('Legal Notice').click();
  await expect(button('I Understand')).toBeVisible();
  await capture('08_legal_notice_modal.png');
  await button('I Understand').click();
  await quiz.click();
  await button('Focus Mode').click();
  await expect(page.getByRole('button', { name: /exit focus mode/i })).toBeVisible();
  await capture('09_focus_mode.png');
  await page.keyboard.press('Escape');
  await button('Home').click();
  await expect(page.getByText('Recent lessons')).toBeVisible();
  await capture('10_home_recent_projects.png', true);
});
