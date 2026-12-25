# Learning Through Lyrics on Android TV

Open **Learning Through Lyrics** in the TV’s Apps list. Use the direction pad to move the highlighted selection, OK to activate it, and Back to return to the library. Back from the library closes the app.

## Try it offline

Choose **Open lesson** under **The Last Train**, then press OK on **Play**. This 22-second English listening exercise now saves your place when you leave. The APK includes the original text, an AI-generated spoken reading and a landscape illustration.

- **Watch** displays the current line and previews the next one. **Karaoke** enlarges the words. Word timing is estimated from the line duration.
- **Quiz** gives four choices per missing word. **Type** uses the TV keyboard. Each mode saves its own difficulty, position, answers and results.
- In **Type**, choose **Hint** for the first letter. After two different wrong guesses, you can keep trying or press Right to reach **Reveal**. Press OK to see the word, then type it to continue. The review marks revealed words and keeps your guesses.
- In Watch and Karaoke, the controls let you move between lines or loop one. In Quiz and Type, an unanswered question pauses at the end of its clip. Previous, Next, Rewind and Fast Forward cannot change questions. You can replay the clip, pause it or change playback speed.
- In Quiz, solve every blank and the song keeps playing through the gap. The next question appears when you hear its line. If the song already stopped to wait for an answer, it resumes from that spot. A pause you requested stays in effect until you press **Play**.
- Each subtitle with words gets its own question, even if it lasts less than a second. A question can have several blanks. The first question is ready while the player loads. Captions that contain only music cues are skipped.
- To start over mid-quiz, select **Restart quiz** between playback speed and difficulty. Press Right and OK to confirm. You return to question 1 with the same difficulty and blanks. This clears the current quiz’s answers, mistakes and score. Your Type progress stays intact. Choose **Cancel** or press Back to keep your place.
- To change difficulty, select the current level in the controls. After your first attempt, the app asks before starting over. Cancel or Back keeps your round.
- If a video fails, select **Retry** or explicitly choose **Text only** to continue without audio. Text-only results are labeled. Choosing **Practice again** on the results screen retries playback.

## Practice without video (coming soon)

**No video** is temporarily disabled. Once available, it will let you stop YouTube and practice silently while keeping your place, speed and exercise progress. Choose **Video** to switch back.

For sound, press Down from **Video** and choose **Open audio file**. Select a recording with the same timing as the lesson. The bars move while your recording plays. Choose **Change audio** to replace it. If you turn video off again during this lesson, the app reuses your recording.

The file stays on the device and is available until you leave the lesson. It is excluded from backups. If a file won't open, choose another recording or continue with video.

## Review a finished quiz

Each correct blank earns 10 points and each wrong guess costs 2. The score never displays below zero. Accuracy is the percentage of correct guesses across all attempts. For example, solving four blanks with one wrong guess gives 38 points and 80% accuracy.

At the end of Quiz or Type, **Words to revise** shows each missed word, its question number, the original line and your guesses. Use Up and Down to choose a phrase, then press OK on **Replay phrase**. Back returns to the same entry. Repeated choruses have separate entries.

Choose **Retry** to practice just the missed words. Multiple guesses at one blank count as one word. A correct answer advances to the next missed word, leaving the original score and guesses intact. Press Back to leave and choose **Continue** from the library to resume the drill. You can also choose **Back to results** during the drill and **Resume** from the review.

**Practice again** starts a full round with newly selected blanks and shuffled choices. The lyrics stay in song order. The other mode keeps its own progress.

Version 1.2 retains earlier saved scores. Older versions counted completed questions and did not save partially solved blanks. Version 1.0 also lacked individual mistakes. If the old shared score was last saved in Watch or Karaoke, it appears under Quiz.

## Search for a song on the TV

1. Press Up from **Open lesson** to reach **Search music** at the top right. Press OK, enter a song title or artist with the TV keyboard, then choose **Search**.
2. Choose **Songs** for studio recordings or **Videos** for music videos. Move through the results with Up and Down.
3. Select **Add to library**. The TV checks for synced lyrics matching the title, artist and duration. Once saved, the button changes to **Open lesson**. You can start now or press Back to find the song under **My lessons**.

Search requires internet access. The APK sends your search to YouTube Music and the selected recording’s title and lead artist to LRCLIB. No laptop or phone is required. Some versions have different timings or no synced lyrics. If a match is unavailable, try another recording or use **Add lesson** to send your own subtitles. Selecting an existing recording opens the saved lesson with its progress.

## Bring a lesson from a phone or computer

1. Connect both devices to the same trusted home network. Select **Add lesson** on the TV.
2. Scan the QR code or type the displayed local address into a browser. If the devices cannot reach each other, check whether the Wi-Fi network isolates clients.
3. Select a CSV, SRT or VTT subtitle file and enter its matching YouTube URL. Alternatively, select a JSON file from **Download Project** in the web app. The file limit is 1 MB.
4. Choose **Send to TV**, check the lesson name on the TV, and select **Save and open**.

Transfers use unencrypted local HTTP and a temporary address. The receiver closes after one upload or when you leave the screen. Only use this feature on a trusted network. **New code** replaces the previous address.

The TV uses the first subtitle track and saves its own progress locally. Importing a project creates a separate copy. Videos need an internet connection and must allow embedded playback. The app streams the video and stores the lesson and its synced text on the TV.

## Build and install a personal APK

Use a recent Node.js with npm, JDK 17, and the Android SDK with platform 35, build tools 34 and platform tools. Set `JAVA_HOME` and `ANDROID_HOME` and put `adb` on your path. The TV needs Android 8 or newer and an up-to-date Android System WebView.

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
