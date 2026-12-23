# LTL – Learning Through Lyrics

> **Learn languages through the videos you love.**

LTL is a free, open-source web application that turns any YouTube video into an interactive language-learning exercise. Start with a YouTube link and a subtitle file, or use experimental music search where available. The four learning modes and your saved projects run in your browser.

> ⚠️ **LTL is created solely for non-commercial, educational purposes.** Any unauthorized commercial reproduction or copyright infringement is strictly prohibited. If you believe your copyrights are violated, please contact the developer directly through the [GitHub profile](https://github.com/SyedBaqarAbbas) so the content can be taken down immediately.

---

## Table of Contents

- [Quick Start](#quick-start)
- [Step 1 — Home View](#step-1--home-view)
- [Step 2 — Import Subtitles](#step-2--import-subtitles)
- [Step 3 — Learning Workspace](#step-3--learning-workspace)
  - [Watch Mode](#watch-mode)
  - [Karaoke Mode](#karaoke-mode)
  - [Multiple Choice Mode](#multiple-choice-mode)
  - [Typing Mode](#typing-mode)
- [Focus Mode](#focus-mode)
- [Saved Projects](#saved-projects)
- [Download & Restore Projects](#download--restore-projects)
- [Legal Notice](#legal-notice)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [CSV Format Reference](#csv-format-reference)
- [Troubleshooting](#troubleshooting)

---

## Quick Start

1. Open the app at the deployed URL or run it locally with `npm run dev`
2. If **Search music** is available, search for a song and select a recording. A match opens the workspace automatically.
3. For manual import, paste a public YouTube link and upload a CSV, SRT or VTT file.
4. Choose a learning mode and press Play.

---

## Step 1 — Home View

### Search music (experimental)

If you see **Search music**, you can skip the link and file upload.

1. Choose **Search music** and enter a song title or artist.
2. Search **Songs** for a studio recording or **Videos** for a music video.
3. Select a result. LTL looks for synced lyrics on LRCLIB. A match opens the learning workspace and saves the project on this device.

If no match is available, choose another recording or **Import subtitles for this video**. LTL keeps the selected link ready for Step 2. If the words drift out of sync, try the studio recording. Music videos sometimes add an intro or cut part of the song.

### Paste a link

When you first open the app, you'll see the **Home View**. This is where your learning journey begins.

![Home View — the landing page of LTL](images/01_home_view.png)

**What you see:**
- The **LTL** branding and tagline: *"Master Any Language Through Song Lyrics & Videos"*
- A text input asking you to **paste a public YouTube video URL**
- A **legal disclaimer banner** reminding you that the app is for educational purposes only
- Navigation buttons in the header: **Legal Notice**, **Restore Backup**, and **Clear Data**

**What to do:**
1. Find a YouTube video in the language you want to practice
2. Copy its URL (e.g. `https://www.youtube.com/watch?v=...`)
3. Paste it into the input field
4. Choose **Upload subtitles**. You’ll need a CSV, SRT or VTT subtitle file on the next screen.

If you don’t have a file and music search is available, choose **Search by title instead**. If you’ve already opened the importer, choose **Cancel** first. **Paste link** keeps your URL while you search.

![Home View with a URL filled in](images/02_home_url_filled.png)

---

## Step 2 — Import Subtitles

After submitting a YouTube URL, the app takes you to the **Import Subtitles** panel. You need to provide a subtitle/lyrics file so LTL can generate exercises from it.

![Import View — upload subtitles for your video](images/03_import_view.png)

**What you see:**
- **Step 1: Get Subtitles** — The video URL is displayed with a **Copy** button and a link to open **[vidscript.co](https://www.vidscript.co)** where you can download subtitles
- **Step 2: Select Language** — Choose the target language of the subtitles (English, Spanish, French, Korean, etc.)
- **Upload Zone** — Drag & drop or click to browse for your `.CSV` file
- A format reminder: **CSV files must use columns `(Start, Duration, Text)`**

**How to get subtitles:**
1. Click **Open Downloader (vidscript.co)** — this opens a new tab
2. Paste your YouTube URL on vidscript.co
3. Export the transcript as a **CSV** file
4. Come back to LTL and upload the CSV file

> 📌 **Important:** Only CSV files with the exact columns **Start, Duration, Text** are supported. Other formats (SRT, VTT) are also accepted but CSV from vidscript.co is recommended.

---

## Step 3 — Learning Workspace

Once subtitles are imported, you enter the **Learning Workspace** — the core of the app. The workspace has four learning modes that you can switch between at any time using the mode tabs.

### Watch Mode

The default mode. Simply watch the video with synchronized subtitles displayed alongside it.

![Workspace in Watch Mode](images/04_workspace_watch_mode.png)

**Features:**
- **YouTube video player** with play/pause controls
- **Synchronized subtitle panel** on the right — the active line is highlighted as the video plays
- **Playback controls**: play/pause, replay line, previous/next line, and speed adjustment
- **Subtitles toggle**: show or hide the subtitle overlay

This mode is ideal for your **first pass** through a song — just listen and read along.

---

### Karaoke Mode

Like Watch Mode but with a karaoke-style display — the current, previous, and next lines are shown in a focused layout.

![Workspace in Karaoke Mode](images/05_workspace_karaoke_mode.png)

**Features:**
- Large, centered display of the **current subtitle line**
- Previous and next lines shown in smaller text for context
- Same playback controls as Watch Mode

Great for **sing-along practice** or when you want to focus on one line at a time.

---

### Multiple Choice Mode

This is the core exercise mode. Words in each subtitle line are replaced with blanks, and you must select the correct word from multiple-choice options.

![Workspace in Multiple Choice Mode](images/06_workspace_multiple_choice.png)

**How it works:**
1. The video plays and pauses at each subtitle line
2. One or more words are hidden (replaced with `_____`)
3. You see 4 multiple-choice options — pick the correct word
4. ✅ Correct answers turn **green** and the video auto-resumes after 1.2 seconds
5. ❌ Wrong answers turn **red** — try again!
6. Your **score** (correct/total attempts) is tracked

**Difficulty levels** (shown in the header):
| Level | % of words blanked |
|-------|-------------------|
| Beginner | 10% |
| Intermediate | 25% |
| Advanced | 50% |
| Expert | 100% |

> ⚠️ Changing difficulty mid-exercise will reset your score and restart from the beginning.

---

### Typing Mode

Like Multiple Choice, but instead of selecting from options, you must **type the missing word** yourself.

![Workspace in Typing Mode](images/07_workspace_typing_mode.png)

**How it works:**
1. The video pauses at each subtitle line
2. Missing words are shown as blank input fields
3. Type the correct word and press Enter
4. Correct/incorrect feedback is shown the same way as Multiple Choice

This is the most challenging mode — perfect for advanced learners who want to test their spelling and recall.

---

## Focus Mode

Want fewer distractions? Click the **Focus Mode** button in the workspace header to enter a fullscreen-like overlay that shows only the video player and the active exercise.

![Focus Mode — distraction-free learning](images/09_focus_mode.png)

**Features:**
- Full-width video player
- Only the active exercise panel is visible (no transcript sidebar, no header clutter)
- Shows current difficulty and mode
- Press **Escape** or click **Exit Focus Mode** to return

---

## Saved Projects

LTL automatically saves your projects and progress to your browser's local storage (IndexedDB). When you return to the Home View, you'll see your **Recent Saved Projects**.

![Home View with recent saved projects](images/10_home_recent_projects.png)

**What you can do:**
- **Click a project** to resume where you left off
- **Delete** a project you no longer need
- Your learning mode, difficulty, score, and completed lines are all preserved

---

## Download & Restore Projects

### Download
While in the workspace, click the **Download Project** button (in the header or the workspace bar) to export your project as a `.json` backup file. This includes:
- The YouTube video reference
- All imported subtitle tracks
- Your learning progress

### Restore
On any screen, click **Restore Backup (.json)** in the header to import a previously exported project file. This is useful for transferring projects between devices or browsers.

---

## Legal Notice

LTL takes copyright seriously. A **Legal Notice** button is always visible in the header. Clicking it opens a detailed modal:

![Legal Notice modal](images/08_legal_notice_modal.png)

The notice covers three key points:
1. **Educational Purpose Only** — LTL is non-commercial and intended for language learning
2. **Copyright Infringement** — Unauthorized commercial use is prohibited and results in legal action
3. **Takedown Contact** — If your copyrights are violated, contact the developer directly through their GitHub profile for immediate removal

---

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Space` | Play / Pause video |
| `R` | Replay current line |
| `←` Arrow Left | Go to previous line |
| `→` Arrow Right | Go to next line |
| `C` | Toggle subtitle visibility |
| `Escape` | Exit Focus Mode |

---

## CSV Format Reference

The CSV file **must** have exactly these three columns, in this order:

```csv
Start,Duration,Text
0.0,2.5,"Hello world"
2.5,3.0,"Welcome to the song"
5.5,4.0,"This is the third line"
```

| Column | Description |
|--------|-------------|
| `Start` | Start time in **seconds** (decimal) |
| `Duration` | How long the subtitle is shown, in **seconds** |
| `Text` | The full subtitle/lyric line |

**Where to get this CSV:**
- Go to [vidscript.co](https://www.vidscript.co)
- Paste your YouTube URL
- Export as CSV

> ⚠️ Files with different column names, extra columns, or different ordering will be rejected.

---

## Troubleshooting

| Problem | Likely Cause | Solution |
|---------|-------------|----------|
| Video doesn't load | Invalid URL or region-blocked video | Verify the URL works on YouTube directly. Try a VPN if blocked. |
| CSV file rejected | Wrong column names or order | Ensure columns are exactly `Start,Duration,Text`. Re-export from vidscript.co. |
| Subtitles out of sync | CSV timestamps don't match the video | Re-download the subtitles from vidscript.co for that specific video. |
| Project not saved | Browser storage full or private browsing | Check that you're not in incognito mode. Clear old projects if storage is full. |
| Blank page after update | Cached old build | Hard-refresh with `Cmd+Shift+R` (Mac) or `Ctrl+Shift+R` (Windows). |

---

## Links

- **GitHub Repository**: [github.com/SyedBaqarAbbas/learn-through-lyrics](https://github.com/SyedBaqarAbbas/learn-through-lyrics)
- **Subtitle Downloads**: [vidscript.co](https://www.vidscript.co)
- **Developer Contact**: [GitHub Profile](https://github.com/SyedBaqarAbbas)

---

*Built with ❤️ for language learners everywhere. Happy listening!*
