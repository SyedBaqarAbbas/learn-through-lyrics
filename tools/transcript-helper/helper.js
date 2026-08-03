import { chromium } from '@playwright/test';

async function main() {
  const targetUrl = process.argv[2] || 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
  console.log(`[LTL Helper] Launching headed browser for URL: ${targetUrl}`);

  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  await page.goto('https://www.youtube-transcript.io');
  console.log('[LTL Helper] Opened youtube-transcript.io. Paste URL into visible input.');

  // Fill visible input if present
  try {
    const input = page.locator('input[type="text"], input[type="url"]').first();
    if (await input.isVisible()) {
      await input.fill(targetUrl);
      console.log('[LTL Helper] Filled YouTube URL into visible input.');
    }
  } catch (err) {
    console.log('[LTL Helper] Could not auto-fill input. Please paste manually.');
  }

  console.log('[LTL Helper] Operator manual selection active. Close browser when done.');
}

if (process.argv[1]?.endsWith('helper.js')) {
  main().catch(console.error);
}
