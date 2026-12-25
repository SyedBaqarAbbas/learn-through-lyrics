# LTL — Learning Through Lyrics

> **Learn languages through the videos you love.**

Replay the line you keep missing, fill in the gaps and come back to just the words that gave you trouble.

[Try two English questions](https://syedbaqarabbas.github.io/learn-through-lyrics/app/#starter) without audio or files, [open the app](https://syedbaqarabbas.github.io/learn-through-lyrics/app/) or [listen to a sample](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/).

1. [Bring a song you love](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/start.html) with a YouTube link and timed subtitles.
2. [Catch a fast line](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/listen.html) by slowing it down and trying it again at full speed.
3. [Remember the tricky words](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/review.html) with a short review of your missed answers.

See the [full user guide](docs/documentation.md) for controls, file formats and troubleshooting.

---

## Android TV

[Install Learning Through Lyrics on Android TV](docs/android-tv.md) to practice using the TV remote. Start with the bundled offline lesson, or choose **Search music** on the TV and select **Add to library** to save a song with synced lyrics in **My lessons**.

You can also choose **Add lesson** on the TV and scan the QR code to send subtitles with a YouTube link, or a JSON file from **Download Project** in the web app.

## Try experimental music search

Run `npm ci` and `npm run dev`, then choose **Search music**. Search for a song such as *Pasoori* by Ali Sethi and Shae Gill and select a result. Vite serves both the app and the search API locally. No API key is needed.

**Songs** usually match studio timings best. **Videos** searches music videos. The service uses an unofficial YouTube Music search endpoint and looks up timed lyrics on [LRCLIB](https://lrclib.net/docs) for the selected recording. It checks the title, lead artist and duration before opening the workspace. If it cannot find a match, you can import subtitles for the selected video without copying the link.

[Deploy to Vercel](docs/deployment.md#vercel) to host the app and music API together. Static hosts such as GitHub Pages keep search off unless you [configure a separate API](docs/deployment.md#experimental-music-search). Project data and progress stay in the browser.

---

## Core MVP Features

1. **YouTube URL Parsing**: Supports `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, and `youtube.com/embed/...`.
2. **Official YouTube IFrame Player API**: Embedded playback with restricted controls (Play/Pause only), custom speed control (0.5x–1.5x), and player event adapters.
3. **Guided Subtitle Import**: Directly connects users to `https://www.vidscript.co` with one-click URL copying, language selection, drag-and-drop file upload, and browser-side parsing for CSV files formatted as `(Start, Duration, Text)` (as well as SRT/VTT).
4. **Synchronized Subtitles & Progressive Karaoke**: Duration-based word-by-word timing highlighting (`wordDuration = D / N`) across Watch, Karaoke, Transcript, and Multiple Choice modes.
5. **Interactive Learning Modes**:
   - **Watch Mode**: Display synchronized subtitles with toggleable visibility, line replay, and seeking.
   - **Karaoke Mode**: Large readable typography with cue-level active highlighting and context previews.
   - **Multiple-Choice Mode**: Seeded deterministic word blanks ($10\%, 25\%, 50\%, 100\%$), 4 options per question, distractor generation from transcript vocabulary, auto-pause line locking until all blanks are cleared, trial-and-retry on wrong options, and keyboard shortcuts `1-4`.
   - **Typing Mode**: Typed gap fill with case/punctuation normalization, first-letter hint, reveal answer button, and submit on `Enter`.
   - **Line-Repeat Mode**: Replay once, repeat 3x, or loop continuously with lead-in audio offset.
6. **Focus Mode & Mid-Game Difficulty Restart**: Distraction-free fullscreen view showing only video & exercise screen; confirmation modal before resetting progress on difficulty changes.
7. **Local Persistence**: Stores imported video projects, tracks, scores, and progress in IndexedDB. Supports project export/import as `.json` files.

---

## Educational Purpose & Copyright Disclaimer

LTL is created **solely for non-commercial, educational purposes**. Any unauthorized commercial reproduction or copyright infringement is strictly prohibited and results in legal action. If anyone feels their copyrights are violated, please **contact the developer directly through their profile** so the app or content can be taken down immediately.

---

## Local Development & Setup

### Requirements
- Node.js 18+
- npm 9+

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Run local development server
npm run dev

# 3. Run type checking
npm run typecheck

# 4. Run linting
npm run lint

# 5. Run Vitest unit & component tests
npm run test

# 6. Run Playwright end-to-end integration tests
npm run test:e2e

# 7. Build the app at the site root (also used by Vercel)
npm run build

# 8. Build and preview the GitHub Pages layout instead
npm run build:pages
npm run preview
```

---

## Architecture Overview

- **Frontend**: React 19, TypeScript (Strict Mode), Vite, Tailwind CSS v4.
- **State Management**: Zustand store (`useLearningStore.ts`).
- **Data Persistence**: IndexedDB (`idb`) for projects and learning progress; `localStorage` for user preferences.
- **Testing**: Vitest + React Testing Library for unit/component tests; Playwright for end-to-end testing.
