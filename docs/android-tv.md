# Learning Through Lyrics on Android TV

Open **Learning Through Lyrics** in the TV’s Apps list. Use the direction pad to move the highlighted selection, OK to activate it, and Back to return to the library. Back from the library closes the app.

## Try it offline

Choose **Open lesson** under **The Last Train**, then press OK on **Play**. This 22-second English listening exercise starts fresh each time. The APK includes the original text, an AI-generated spoken reading and a landscape illustration.

- **Watch** displays the current line and previews the next one. **Karaoke** enlarges the words. Word timing is estimated from the line duration.
- **Quiz** gives four choices per missing word. **Type** uses the TV keyboard. The player waits at the end of the line until you answer. Replay lets you listen again.
- Use the controls below the video for previous line, replay, next line, playback speed and looping. In the exercise modes, the difficulty control takes the place of looping.

## Review a finished quiz

At the end of Quiz or Type, **Words to revise** shows the correct word, the full subtitle line and your incorrect answers. Use Up and Down to scroll a long review. The total counts wrong answers, so several guesses can appear under one missed word.

Opening a saved lesson restores your review. **Practice again** starts a new round and clears its results. Version 1.0 saved the totals without the individual answers, so those older results only show the totals.

## Bring a lesson from a phone or computer

1. Connect both devices to the same trusted home network. Select **Add lesson** on the TV.
2. Scan the QR code or type the displayed local address into a browser. If the devices cannot reach each other, check whether the Wi-Fi network isolates clients.
3. Select a CSV, SRT or VTT subtitle file and enter its matching YouTube URL. Alternatively, select a JSON file from **Download Project** in the web app. The file limit is 1 MB.
4. Choose **Send to TV**, check the lesson name on the TV, and select **Save and open**.

Transfers use unencrypted local HTTP and a temporary address. The receiver closes after one upload or when you leave the screen. Only use this feature on a trusted network. **New code** replaces the previous address.

The TV uses the first subtitle track and saves its own progress locally. Importing a project creates a separate copy. Videos need an internet connection and must allow embedded playback. The app does not download videos or fetch subtitles automatically.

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

The Android build invokes `npm run build:tv` automatically. For browser testing, run `npm run dev` at the repository root and open `/tv.html`. The QR transfer needs the Android host. Run `npx playwright test e2e/tv.spec.ts --workers=1` for the remote and library tests.
