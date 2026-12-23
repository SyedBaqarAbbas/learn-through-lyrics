import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * Captures real screenshots of every major screen in the LTL app
 * for use in the user-facing documentation.
 *
 * Run with:
 *   npx playwright test e2e/captureScreenshots.spec.ts
 *
 * Screenshots are saved into docs/images/.
 */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOT_DIR = path.resolve(__dirname, '..', 'docs', 'images');

test.describe('Documentation Screenshots', () => {
  test.setTimeout(60_000);

  test('capture all screens', async ({ page }) => {
    // Use a nice viewport size that looks good in docs
    await page.setViewportSize({ width: 1280, height: 800 });

    // ─── 1. HOME VIEW (empty state) ───
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Master Any Language/i })).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01_home_view.png'),
      fullPage: false,
    });

    // ─── 2. HOME VIEW with URL filled in ───
    const urlInput = page.getByPlaceholder(/paste a public youtube video url/i);
    await urlInput.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02_home_url_filled.png'),
      fullPage: false,
    });

    // ─── 3. IMPORT VIEW ───
    await page.getByRole('button', { name: /upload subtitles/i }).click();
    await expect(page.getByText(/import subtitles for learning/i)).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03_import_view.png'),
      fullPage: true,
    });

    // ─── 4. WORKSPACE – Watch Mode ───
    // Upload a test SRT to get into the workspace
    const srtContent = `1
00:00:00,000 --> 00:00:05,000
We're no strangers to love

2
00:00:05,000 --> 00:00:09,000
You know the rules and so do I

3
00:00:10,000 --> 00:00:14,000
A full commitment's what I'm thinking of

4
00:00:15,000 --> 00:00:19,000
You wouldn't get this from any other guy

5
00:00:20,000 --> 00:00:24,000
Never gonna give you up

6
00:00:25,000 --> 00:00:29,000
Never gonna let you down`;

    const fileInput = page.locator('input[type="file"][accept*=".srt"]');
    await fileInput.setInputFiles({
      name: 'rick-astley.srt',
      mimeType: 'text/plain',
      buffer: Buffer.from(srtContent),
    });

    // Wait for workspace to load – watch mode is the default
    await expect(page.getByText(/We're no strangers to love/i).first()).toBeVisible();
    // Wait a moment for the YouTube iframe to render
    await page.waitForTimeout(2000);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04_workspace_watch_mode.png'),
      fullPage: true,
    });

    // ─── 5. WORKSPACE – Karaoke Mode ───
    await page.getByRole('button', { name: /karaoke/i }).click();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '05_workspace_karaoke_mode.png'),
      fullPage: true,
    });

    // ─── 6. WORKSPACE – Multiple Choice Mode ───
    await page.getByRole('button', { name: /multiple choice/i }).click();
    await expect(page.getByText(/select an option to proceed/i)).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '06_workspace_multiple_choice.png'),
      fullPage: true,
    });

    // ─── 7. WORKSPACE – Typing Mode ───
    await page.getByRole('button', { name: /typing/i }).click();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '07_workspace_typing_mode.png'),
      fullPage: true,
    });

    // ─── 8. LEGAL NOTICE MODAL ───
    await page.getByRole('button', { name: /legal notice/i }).click();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '08_legal_notice_modal.png'),
      fullPage: false,
    });

    // Close modal by clicking "I Understand" button
    await page.getByRole('button', { name: /i understand/i }).click();
    await page.waitForTimeout(300);

    // ─── 9. FOCUS MODE ───
    // Switch back to multiple-choice for a good focus-mode demo
    await page.getByRole('button', { name: /multiple choice/i }).click();
    await page.waitForTimeout(300);
    const focusBtn = page.getByRole('button', { name: /focus mode/i });
    if (await focusBtn.isVisible()) {
      await focusBtn.click();
      await page.waitForTimeout(500);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, '09_focus_mode.png'),
        fullPage: false,
      });
      // Exit focus mode
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }

    // ─── 10. RECENT PROJECTS on Home View ───
    // Navigate back to home – there should be a saved project now
    // Click the logo/brand to go home
    await page.locator('header').getByText('LTL').first().click();
    await expect(page.getByText(/recent saved projects/i)).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '10_home_recent_projects.png'),
      fullPage: true,
    });
  });
});
