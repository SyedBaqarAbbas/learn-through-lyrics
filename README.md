# LTL — Learning Through Lyrics

> **Learn languages through the videos you love.**

LTL is a lightweight, client-side language-learning application where users paste a YouTube video URL, import CSV subtitles `(Start, Duration, Text)` from `https://www.vidscript.co`, and practice listening through synchronized interactive exercises.

📖 **[Read the Full User Guide →](docs/documentation.md)**

---

## Android TV

[Install Learning Through Lyrics on Android TV](docs/android-tv.md) to practice using the TV remote. Start with the bundled offline lesson or scan a QR code to send subtitles and a YouTube link from a phone.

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

# 7. Build static production bundle
npm run build
```

---

## Architecture Overview

- **Frontend**: React 19, TypeScript (Strict Mode), Vite, Tailwind CSS v4.
- **State Management**: Zustand store (`useLearningStore.ts`).
- **Data Persistence**: IndexedDB (`idb`) for projects and learning progress; `localStorage` for user preferences.
- **Testing**: Vitest + React Testing Library for unit/component tests; Playwright for end-to-end testing.
