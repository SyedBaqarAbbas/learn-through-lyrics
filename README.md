# LTL — Learning Through Lyrics

> **Learn languages through the videos you love.**

LTL is a lightweight, client-side language-learning application where users paste a YouTube video URL, import subtitles (SRT/VTT), and practice listening through synchronized interactive exercises.

---

## Core MVP Features

1. **YouTube URL Parsing**: Supports `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, and `youtube.com/embed/...`.
2. **Official YouTube IFrame Player API**: Embedded playback with speed control (0.5x–1.5x) and player event adapters.
3. **Guided Subtitle Import**: Directly connects users to `https://www.youtube-transcript.io` with one-click URL copying, language selection, drag-and-drop file upload, and browser-side SRT/VTT parsing.
4. **Synchronized Subtitles**: 100ms playback polling with binary search cue lookups, smooth active cue scrolling, and direct seek-on-click.
5. **5 Interactive Learning Modes**:
   - **Watch Mode**: Display synchronized subtitles with toggleable visibility, line replay, and seeking.
   - **Karaoke Mode**: Large readable typography with cue-level active highlighting and context previews.
   - **Multiple-Choice Mode**: Seeded deterministic word blanks (10%, 25%, 50%, 100%), distractor generation from transcript vocabulary, auto-pause/resume, and keyboard shortcuts `1-4`.
   - **Typing Mode**: Typed gap fill with case/punctuation normalization, first-letter hint after attempt 1, reveal answer button, and submit on `Enter`.
   - **Line-Repeat Mode**: Replay once, repeat 3x, or loop continuously with 250ms lead-in audio offset.
6. **Local Persistence**: Stores imported video projects, tracks, scores, and progress in IndexedDB. Supports project export/import as `.json` files.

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

# 6. Build static production bundle
npm run build
```

---

## Optional Developer Helper Tool

For local manual testing, an optional Playwright helper is provided under `tools/transcript-helper/`:

```bash
node tools/transcript-helper/helper.js "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
```

---

## Architecture Overview

- **Frontend**: React 19, TypeScript (Strict Mode), Vite, Tailwind CSS v4.
- **State Management**: Zustand store (`useLearningStore.ts`).
- **Data Persistence**: IndexedDB (`idb`) for projects and learning progress; `localStorage` for user preferences.
- **Testing**: Vitest + React Testing Library for unit/component tests; Playwright for end-to-end testing.

---

## Deployment to GitHub Pages

1. Push code to the `main` branch.
2. Ensure repository **Settings** > **Pages** is set to **Source: GitHub Actions**.
3. The `.github/workflows/deploy-pages.yml` workflow automatically builds and deploys to `https://USERNAME.github.io/REPOSITORY_NAME/`.

For detailed deployment instructions, see [docs/deployment.md](docs/deployment.md).
