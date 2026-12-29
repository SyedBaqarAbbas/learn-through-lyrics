# LTL — Learning Through Lyrics

> **Learn languages through the videos you love.**

Replay the line you keep missing, fill in the gaps and come back to just the words that gave you trouble.

[Try a four-second listening exercise](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/) from *The Last Train*. Prefer to practice in silence? [Try two English questions](https://learn-through-lyrics.vercel.app/#starter).

1. [Pick a song](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/start.html) with synced lyrics or bring your own subtitles.
2. [Catch a fast line](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/listen.html) at 0.75× speed, then hide the words.
3. [Check your recall](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/review.html) and practice just the words you missed.

[Open the web app](https://learn-through-lyrics.vercel.app/) or see the [full user guide](docs/documentation.md) for controls, file formats and troubleshooting.

---

## Android TV

[Explore the TV screens](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/tv.html) or [install Learning Through Lyrics on Android TV](docs/android-tv.md#build-and-install-a-personal-apk) and try **The Last Train** offline with your remote. To add a song, choose **Search music** and select **Add to library** to save it with synced lyrics under **My lessons**.

Highlight **Quiz** or **Type** to [preview your progress](docs/android-tv.md#resume-a-lesson-or-change-difficulty). On TV, each mode keeps its own answers, level and score. Use **Letters** to spell with the remote or **Meaning** to look up a missed word during review.

Choose **Add lesson** to [send a lesson from your phone or computer](docs/android-tv.md#bring-a-lesson-from-a-phone-or-computer). You can send a YouTube link with subtitles or a JSON backup from **Download Project**. The TV can resume compatible unfinished web attempts. It saves a separate copy with no ongoing sync.

## Try experimental music search

Choose **Search music** in the [web app](https://learn-through-lyrics.vercel.app/), enter a title or artist and select a recording. To try it locally, run `npm ci` and `npm run dev`. Vite serves both the app and the search API. No API key is needed.

**Songs** usually match studio timings best. **Videos** searches music videos. The service uses an unofficial YouTube Music search endpoint and looks up timed lyrics on [LRCLIB](https://lrclib.net/docs) for the selected recording. It checks the title, lead artist and duration before opening the workspace. If it cannot find a match, you can import subtitles for the selected video without copying the link.

[Deploy to Vercel](docs/deployment.md#vercel) to host the app and music API together. A standalone static build needs a [separate API](docs/deployment.md#experimental-music-search) for search. [GitHub Pages](docs/deployment.md#github-pages) hosts the listening sample and guides and directs learners to Vercel.

---

## Practice on the web

Prefer the previous layout? Choose **Legacy** in the header. Choose **Modern** to switch back. The browser remembers your choice, and you can switch mid-lesson without losing your place.

To [add a recording](docs/documentation.md#add-a-recording), paste a YouTube link and upload matching CSV, SRT or VTT subtitles up to 5 MB. The app accepts regular watch links, `youtu.be` links, Shorts and embed URLs. The import screen lets you copy the link, open vidscript.co and choose the subtitle language. For CSV, use `Start`, `Duration` and `Text` columns with times in seconds.

| Goal | What to try |
| --- | --- |
| Hear a tricky line | In **Watch**, select a timestamp, adjust the speed (0.5× to 1.5×), repeat the line or loop it. Pause to look up underlined words. |
| Sing along | **Karaoke** highlights the words as you listen. Word timing is estimated from the line’s duration. |
| Test yourself | In **Multiple Choice**, pick a numbered answer with keys 1–4. In **Typing**, enter the original word and press Enter. Use **Focus Mode** to hide the transcript. |
| Review mistakes | In **Words to Revise**, replay a phrase when audio is available, then choose **Type missed words**. The original results stay intact. |

On the web, Multiple Choice and Typing share progress. Switch modes mid-question or change the difficulty for the next question or round. **Restart quiz** asks for confirmation before clearing answers, mistakes and points.

Choose **Continue** on Home to resume, or **New attempt** under **Recent lessons** to practice again alongside the saved attempt. Lessons stay in the browser and site where you created them. [Back up your projects](docs/documentation.md#saved-projects) before changing browsers, devices or sites.

---

## Educational Purpose & Copyright Disclaimer

LTL is created **solely for non-commercial, educational purposes**. Any unauthorized commercial reproduction or copyright infringement is strictly prohibited and results in legal action. If anyone feels their copyrights are violated, please **contact the developer directly through their profile** so the app or content can be taken down immediately.

---

## Local Development & Setup

### Requirements

We recommend **Node.js 24** with npm. The locked versions of Vite and jsdom support `^20.19.0 || ^22.13.0 || >=24.0.0`. Use Node.js 24 or newer for the [standalone music API](docs/deployment.md#experimental-music-search).

### Commands

```bash
# 1. Install the locked dependencies
npm ci

# 2. Run local development server
npm run dev

# 3. Run type checking
npm run typecheck

# 4. Run linting
npm run lint

# 5. Run Vitest unit & component tests
npm run test

# 6. Install Chromium for Playwright, then run the browser tests
npx playwright install chromium
npm run test:e2e

# 7. Build the app at the site root (also used by Vercel)
npm run build

# 8. Build and preview the GitHub Pages layout instead
npm run build:pages
npm run preview

# 9. Build and test the Pages site in Chromium
npm run test:pages
```

---

## Architecture Overview

- React 19, TypeScript, Vite and Tailwind CSS v4 power the interface. The YouTube IFrame Player API handles embedded playback.
- Zustand manages lesson state in [useLearningStore.ts](src/stores/useLearningStore.ts).
- IndexedDB stores projects and learning progress. The English starter saves results in `localStorage`.
- Vitest and React Testing Library cover units and components. Playwright runs the browser tests.
