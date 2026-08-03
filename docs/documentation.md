# Lingo‑Clip – Interactive Listening Practice

**What is Lingo‑Clip?**

Lingo‑Clip lets you practice listening comprehension in any foreign language using YouTube music videos and synced lyrics. It’s built for **non‑commercial, educational purposes** – you upload a video, import a CSV of subtitles, and the app turns the lyrics into interactive fill‑in‑the‑blank and multiple‑choice exercises.

---

## 1️⃣ Overview of the UI

The application has three main screens:

1. **Home View** – enter a YouTube URL.
2. **Import View** – upload a CSV file with subtitles.
3. **Exercise View** – practice listening with video playback and quizzes.

Below are screenshots of each view (dark‑mode, glassmorphism design).

### Home View

![Home View](file:///Users/ekai/.gemini/antigravity-cli/brain/f24e2604-2bd2-4b11-a0c3-d729d14d7502/home_view_1785769520685.jpg)

* The header contains the logo and navigation icons.
* The central form expects a **YouTube video URL**.
* A concise legal disclaimer banner appears just below the form, reminding users that the app is for educational use only.

### Import View

![Import View](file:///Users/ekai/.gemini/antigravity-cli/brain/f24e2604-2bd2-4b11-a0c3-d729d14d7502/import_view_1785769535150.jpg)

* Drag‑and‑drop or click to select a CSV file.
* The app only supports CSV files with **exact columns**: `Start`, `Duration`, `Text` (case‑sensitive, in that order).
* The same legal disclaimer banner is displayed at the bottom of the page.

### Exercise View

![Exercise View](file:///Users/ekai/.gemini/antigravity-cli/brain/f24e2604-2bd2-4b11-a0c3-d729d14d7502/exercise_view_1785769548554.jpg)

* The video player is limited to **play** and **pause** controls (no seeking, volume, etc.).
* Subtitles appear with blanks (`_____`) where a word is hidden.
* Below each sentence, a set of **multiple‑choice options** is shown – the correct word is mixed with plausible distractors.
* The exercise pauses automatically until you fill **all** blanks in the current sentence.

---

## 2️⃣ Getting Started

1. Open the app in your browser (e.g., `http://localhost:3000`).
2. **Home View** – paste a YouTube video link (any language) and click **Submit**.
3. The app fetches the video and redirects you to the **Import View**.

---

## 3️⃣ Preparing the CSV File

The CSV must follow **exactly** this structure:

| Start | Duration | Text |
|-------|----------|------|
| 0.0   | 2.5      | "Hello world" |
| 2.5   | 3.0      | "Welcome to the song" |

* `Start` – time (in seconds) where the subtitle begins.
* `Duration` – length (in seconds) the subtitle stays on screen.
* `Text` – the full subtitle line.

You can generate the CSV using the **VidScript** service:

```text
https://www.vidscript.co
```

Only the CSV format described above is accepted – other formats will be rejected.

---

## 4️⃣ Using the Exercise

1. After uploading a valid CSV, you’ll land on the **Exercise View**.
2. Press **Play** to start the video. The player shows only play/pause controls.
3. When a subtitle appears, one word is replaced by a blank.
4. Choose the correct word from the multiple‑choice options below.
5. The sentence won’t advance until **all blanks are filled** – this ensures you practice each word.
6. If you make a mistake, the option turns red; you can try again.

---

## 5️⃣ Legal Disclaimer & Copyright Notice

A persistent banner appears on every screen:

> **LTL (Learning Through Lyrics) is created solely for non‑commercial, educational purposes.**
> Any unauthorized commercial reproduction or copyright infringement is strictly prohibited and will result in legal action. If you believe your copyright has been violated, please contact the developer directly through the profile link on the repository so it can be taken down promptly.

You can also open the detailed **“Copyright Notice”** modal via the small “⚖️” icon in the header.

---

## 6️⃣ Exporting / Downloading Your Project

At any time, click the **Download** button (top‑right) to export the current project as a zip file containing:

* The original CSV.
* A JSON export of your progress.
* A small `README.md` summarizing the exercise.

---

## 7️⃣ Troubleshooting

| Issue | Likely Cause | Fix |
|-------|--------------|-----|
| No video loads | Invalid YouTube URL or video blocked in your region | Verify the link works directly on YouTube. Use a VPN if needed. |
| CSV rejected | Columns are mislabeled, order wrong, or extra columns present | Re‑export from **VidScript** ensuring columns are exactly `Start,Duration,Text`. |
| Multiple‑choice options missing apostrophes | Older version of the app | Ensure you have the latest commit (`fix: preserve inner apostrophes`). |
| Player shows extra controls | Cached older build | Refresh the page or clear browser cache. |

---

## 8️⃣ Further Resources

* **GitHub Repository** – contains the source code and setup instructions.
* **Issue Tracker** – report bugs or request features.
* **Developer Profile** – contact for takedown requests (link in the footer).

---

### Happy Listening!

Feel free to explore the app, create your own subtitle CSVs, and practice listening to any language you love. Enjoy the music, learn new words, and have fun!
