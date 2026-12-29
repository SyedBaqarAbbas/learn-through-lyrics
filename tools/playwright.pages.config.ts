import { defineConfig } from '@playwright/test';

// Serve only the packaged site, under the same path as the public project.
const baseURL = 'http://127.0.0.1:4317/learn-through-lyrics/';

export default defineConfig({
  testMatch: 'pages.spec.ts',
  outputDir: '../test-results/pages-browser',
  use: { baseURL, contextOptions: { reducedMotion: 'reduce' } },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4317 --strictPort --bypass-lock --base /learn-through-lyrics/',
    url: baseURL,
  },
});
