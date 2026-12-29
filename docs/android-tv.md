# Learning Through Lyrics on Android TV

Open **Learning Through Lyrics** in the TV’s Apps list. Use the direction pad to move the highlighted selection, OK to activate it, and Back to return to the library. Back from the library closes the app.

## Find a lesson

![The Last Train on the TV library screen](tv/library.jpg)

The bright control or outlined cover shows where OK will act. The shaded tab marks the mode you’re using. Press Up from **Open lesson** or **Continue** for **Search music**, then Right for **Add lesson**.

Press Down to reach **My lessons**. Move Left or Right through the covers to see the language, attempt and saved position. Press OK to open one. To delete a copy, press Down again on its cover, select the trash icon and confirm **Remove**. Cancel or Back returns to that cover. Removing a lesson also deletes that copy’s progress on this TV.

## Try it offline

Choose **Open lesson** under **The Last Train**, then press OK on **Play**. If another lesson is featured, choose **Starter lesson** instead. The APK includes this 22-second English exercise, its AI-generated spoken reading and a landscape illustration.

| Mode | What to try with the remote |
| --- | --- |
| **Watch** | Follow the current line and preview the next one. Move between lines or choose **Loop** to repeat one. |
| **Karaoke** | Follow the enlarged words. The app estimates word timing from each line’s duration. |
| **Quiz** | Pick the missing word. After a wrong choice in the starter, select **Show clue**. If there aren’t enough choices, the app asks you to type the answer. |
| **Type** | Enter the missing word with the TV keyboard or select **Letters** to spell it with the direction pad. Select **Check** to submit. |

![Karaoke with the current word highlighted and surrounding lines in view](tv/karaoke.jpg)

From **Play**, press Right for the next line or Left for the previous line when available. **Replay** starts the current line again. **Loop** repeats that line until you turn it off. Press Up to reach the lesson header. In Watch and Karaoke the controls fade after a few seconds of uninterrupted playback with **Pause** selected. A direction key brings them back and moves focus.

Select the speed, such as **1×**, to see the rates supported by this recording. Move Left or Right, then press OK to apply the rate or Back to cancel. The TV remembers your choice for each lesson.

## Answer a question

Each subtitle with words gets its own question, even if it lasts less than a second. A question can have several blanks. The first question is ready while the player loads. The app skips captions that contain only music cues.

In **Quiz** and **Type**, playback pauses at the end of an unanswered clip. You can replay the clip, pause it or change speed. Previous, Next, Rewind and Fast Forward cannot skip a question. In Quiz, solve every blank and playback continues through the gap to the next line. If you paused manually, press **Play** to continue.

![A Quiz question with four answers, score and difficulty controls](tv/quiz.jpg)

In **Type**, you can get help with spelling.

- **Letters** shows the letters in the answer. Opening it marks the round **Assisted**, but you can still earn points. Select letters with OK and correct mistakes with **Delete**. **Keyboard** or Back keeps your draft.
- The letter bank closes after each question unless you enable **Keep Letters on for later questions**. During missed-word review, using Letters leaves your original score unchanged.
- **Hint** shows the first letter. Enter the whole word, including that letter.
- **Reveal** appears after two different wrong guesses on the same blank. You still need to type the answer. The review marks revealed words and keeps your guesses.

Using these aids during a round marks the result **Assisted**.

## Resume a lesson or change difficulty

**Continue** opens your most recent unfinished practice. You can also pick a saved song under **My lessons**. If you finish Quiz with Type still in progress, **Continue** can take you back to Type, and vice versa.

Highlight **Quiz** or **Type** at the top of a lesson to preview both scores and see where you left off. Press OK to switch. Each mode saves its own level, answers and results.

Select the current difficulty below the answers to move to the next level. In Quiz, the change applies immediately before your first guess. In Type or after a Quiz guess, choose how to apply it.

- **Next question** keeps your current blanks, answers, points and mistakes. On the last question, **Next round** applies the change when you play again.
- **Restart round** clears this mode’s progress and starts at question 1 on the new level.
- **Cancel** or Back keeps your level and progress.

To restart Quiz at the same level, select **Restart quiz** beside the difficulty. Press Right and OK to confirm. This clears your Quiz answers, mistakes and score. Type progress stays intact.

## If a video won’t play

Choose **Retry** to load the video again. When available, **Practice text** in Watch or Karaoke opens Quiz without audio. In Quiz or Type, **Text only** continues the current exercise without audio. The results show **Text only**. Choose **Practice again** to retry playback for a new round.

**No video** is marked **Coming soon**. You can’t select a local audio file in this build.

## Review a finished quiz

You earn **10 points per completed question**, even when it has several blanks. Each wrong submission costs 2 points, down to zero. **Submission accuracy** counts every submitted answer, including retries.

For example, take two questions with one blank each. Get the first right, then miss the second once before solving it. You finish with 18 points and 67% accuracy (2 correct submissions out of 3).

At the end of Quiz or Type, **Words to revise** shows each missed word, its question number, the original line and your guesses. Repeated choruses have separate entries. Use Up and Down to choose a word. Select **Replay phrase** to hear the line or **Meaning** to see a definition when available. Back returns to the same entry.

![The final score beside two missed words and their original lines](tv/review.jpg)

Choose **Retry** to practice just the missed words. Multiple guesses at one blank count as one word. A correct answer advances to the next missed word, leaving the original score and guesses intact. Press Back to leave and choose **Continue** from the library to resume the drill. You can also choose **Back to results** during the drill and **Resume** from the review. After you finish, **Repeat review** lets you try those words again.

**Practice again** starts a full round with newly selected blanks and shuffled choices. The lyrics stay in song order. The other mode keeps its own progress.

Older saves may show only the score and totals. If a shared score from version 1.0 or 1.1 was last saved in Watch or Karaoke, look for it under Quiz.

## Search for a song on the TV

1. Press Up from **Open lesson** or **Continue** to reach **Search music**. Press OK, enter a song title or artist with the TV keyboard, then choose **Search**. You can also select the keyboard icon for a remote-operated letter grid. Choose **Find music** to submit or press Back to keep the text and hide the grid.
2. Choose **Songs** for studio recordings or **Videos** for music videos. Move through the results with Up and Down.
3. Select **Add to library**. The TV checks for synced lyrics matching the title, artist and duration. Once saved, the button changes to **Open lesson**. You can start now or press Back to find the song under **My lessons**.

Saved songs can also appear as artist shortcuts below the search field. Selecting one searches for that artist. Covers and lesson backgrounds use YouTube thumbnails requested from `i.ytimg.com` with the video ID. A missing thumbnail leaves the lesson usable.

Search requires internet access. The APK sends your search to YouTube Music and the selected recording’s title and lead artist to LRCLIB. No laptop or phone is required. Some versions have different timings or no synced lyrics. If a match is unavailable, try another recording or use **Add lesson** to send your own subtitles. Selecting an existing recording opens the saved lesson with its progress.

## Bring a lesson from a phone or computer

1. Connect both devices to the same trusted home network. Select **Add lesson** on the TV.
2. Scan the QR code or type the displayed local address into a browser. If the devices cannot reach each other, check whether the Wi-Fi network isolates clients.
3. Select a CSV, SRT or VTT subtitle file and enter its matching YouTube URL. Alternatively, select a JSON file from **Download Project** in the web app. The file limit is 1 MB.
4. Choose **Send to TV**. On the TV, check the lesson title and the progress shown before saving.

For a compatible unfinished web **Multiple Choice** or **Typing** attempt, choose **Save and resume** to continue in Quiz or Type. Choose **Start fresh** to open Watch at line 1 with zero points. For subtitle files or projects without a resumable attempt, choose **Save and open**. Each transfer creates a separate copy. Progress stays on the TV and does not sync back to the browser.

Transfers use unencrypted local HTTP and a temporary address. The receiver closes after one upload or when you leave the screen. Only use this feature on a trusted network. **New code** replaces the previous address.

The TV uses the first subtitle track. Videos stream over the internet and must allow embedded playback.

## TV design and verification

See the [TV design notes](tv/README.md) for layout, focus, motion and a remote walkthrough.

## Build and install a personal APK

We recommend Node.js 24 with npm. Install JDK 17 and the Android SDK with platform 35, build tools 34 and platform tools. Set `JAVA_HOME` and `ANDROID_HOME` and put `adb` on your path. The TV needs Android 8 or newer and an up-to-date Android System WebView.

From the repository root, run

```sh
npm ci
cd android
./gradlew :app:assembleSideload :app:testSideloadUnitTest
adb devices -l
adb -s TV_SERIAL install -r app/build/outputs/apk/sideload/app-sideload.apk
```

Replace `TV_SERIAL` with the authorized device shown by ADB. The sideload build disables debugging and uses the local Android debug signing key. Keep that key for updates to the existing install. This build is for personal use.

The Android build invokes `npm run build:tv` automatically. For browser testing, run `npm run dev` at the repository root and open `/tv.html`. The QR transfer needs the Android host. Run `npx playwright test 'e2e/tv.*spec.ts' --workers=1` for the remote and library tests.
