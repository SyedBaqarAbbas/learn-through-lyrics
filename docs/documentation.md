# Learning Through Lyrics · Web user guide

[Try a listening sample](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/) · [Open the app](https://learn-through-lyrics.vercel.app/) · [Explore Android TV](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/tv.html)

If you can sing the chorus but lose the words in the verse, start with the line that trips you up. Replay it slowly, try it without subtitles, then check what you heard.

## Quick start

- **Have a minute?** [Try the English starter](https://learn-through-lyrics.vercel.app/#starter). Choose the missing words in two sentences. You can ask for a clue after a wrong guess. The recap explains your corrections. No audio, account or files required.
- **Have a song in mind?** [Bring a song you love](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/start.html). You can use an interview or a scene, too.
- **Already have a lesson?** Choose **Continue** on Home to resume unfinished practice, or pick a recording under **Recent lessons**.

## Switch layouts

Choose **Legacy** in the [header](images/01_home_view.png) for the previous layout, or **Modern** to return. Switching keeps your place, even halfway through typing an answer. In Focus Mode, press Escape first.

Your choice stays in this browser. If the browser blocks local storage, the app opens in Modern after a reload.

## Add a recording

1. Copy the URL of a public YouTube video that allows embedded playback.
2. On Home, choose **Paste link** if the search box is showing. Paste the URL and select **Upload subtitles**.
3. Choose the **Target language** and upload a matching CSV, SRT or VTT file up to 5 MB. Use subtitles you have permission to use.
4. Play a few lines in **Watch**. If the words arrive early or late, select **Import Subtitles** and add a file timed for that exact recording.

**Search music** is experimental and available on some sites. Search by title or artist. Choose **Songs** for studio recordings or **Videos** for music videos. If synced lyrics match, the lesson opens automatically. Otherwise, try another recording or import subtitles for the selected video.

### CSV format reference

[Download the example CSV](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/example.csv) and replace the sample lines with your own. Use a row for each line. Give the start time and duration in seconds. Put quotes around text that contains a comma.

```csv
Start,Duration,Text
0.0,2.5,"Hello, how are you?"
2.5,3.0,"I’m glad you came."
```

## Practice a line

[Catch a fast line](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/listen.html) with the four modes in your lesson.

| Mode | What to do |
| --- | --- |
| [**Watch**](images/04_workspace_watch_mode.png) | Select a timestamp in the transcript. Try **0.75x** and **Repeat 3x**. Pause and select an underlined word to check its meaning. |
| [**Karaoke**](images/05_workspace_karaoke_mode.png) | Follow the highlighted words aloud. Return to **1x** when you can keep up. Word timing is estimated from each line’s duration. |
| [**Multiple Choice**](images/06_workspace_multiple_choice.png) | Listen for the missing word and select an answer. Replay the line if needed. Choose **Next Line** when prompted. |
| [**Typing**](images/07_workspace_typing_mode.png) | Type the original word and press Enter. If you use **Reveal Answer**, type the revealed word to continue. |

[**Focus Mode**](images/09_focus_mode.png) hides the surrounding controls and transcript. Press Escape to return.

### Change difficulty or restart

Multiple Choice and Typing share your answers and score on the web. Switch modes mid-question to try typing a word you just heard. The difficulty selector shows when a change takes effect. **Next question difficulty** keeps the current blanks in place. **Next round difficulty** applies when you play again.

Beginner starts a fresh quiz with one blank, then hides 10% of words. Intermediate hides 25%, Advanced 50% and Expert 100%. Each question has at least one blank.

Choose **Restart quiz** to start over. Confirming clears this attempt’s answers, mistakes and score. To keep the original attempt, choose **New attempt** under **Recent lessons** instead.

### Understand your score

You earn **10 points for completing a question**, whether it has one blank or several. Each wrong submission costs 2 points, down to zero. Submission accuracy counts each answer, including retries.

In Typing, choose **Preview line · Unscored** before your first guess to see the whole line. This marks every blank in the line as assisted. The preview itself leaves your score unchanged. Choose **Back to Typing** and complete the line to earn the usual 10 points.

## Review missed words

[Remember the tricky words](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/review.html) by practicing just the ones you missed.

1. At the end of a quiz, find **Words to Revise**. Compare your guesses with the original line. Use **Replay phrase** when audio is available.
2. Select **Type missed words** and fill each gap. The review keeps your original results intact and shows where you used help.
3. If you stop partway through, choose **Continue** on Home to resume your latest unfinished practice.

In the English starter, choose **Review missed words** for another try or **Continue English practice** for the next pair of questions.

## Saved projects

[Move a lesson between devices](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/review.html#backup) or [send it to your TV](https://syedbaqarabbas.github.io/learn-through-lyrics/docs/tv.html#transfer).

Lessons and progress stay in the browser you used and are specific to that site. To move lessons previously saved on GitHub Pages, open `https://syedbaqarabbas.github.io/learn-through-lyrics/app/backup.html` in the original browser, download each project and restore it on Vercel. Before clearing site data or switching browsers, devices or sites, back up each lesson you want to keep.

- **Download Project** saves a JSON file with the video link, subtitles and progress. It does not include the recording.
- **Restore Backup** at the bottom of Home imports that file. If the lesson already exists, choose **Keep both** to preserve both attempts. **Replace local** permanently removes the current local progress.
- To continue on [Android TV](https://github.com/SyedBaqarAbbas/learn-through-lyrics/blob/main/docs/android-tv.md#bring-a-lesson-from-a-phone-or-computer), choose **Add lesson** on the TV and send a JSON backup up to 1 MB. The TV offers **Save and resume** for compatible unfinished quizzes. The TV copy and browser copy keep separate progress.

## Keyboard shortcuts

Most playback shortcuts work outside text fields and menus. Use F2 to replay while typing.

| Key | Action |
| --- | --- |
| Space | Play or pause when the player has focus |
| R | Replay the current line |
| Left / Right | Move between lines in Watch or Karaoke |
| C | Toggle subtitles in Watch or Karaoke |
| 1–4 | Select an available numbered answer in Multiple Choice |
| F2 | Replay the line in Typing |
| Enter | Submit a typed answer |
| Escape | Exit Focus Mode or cancel the restart prompt |

## Troubleshooting

| Problem | What to try |
| --- | --- |
| The video won’t play | Choose **Retry**. If embedding is blocked, try a different recording. When offered, **Practice text** lets you keep going without audio. |
| **No video** is disabled | The control is marked **Coming soon**. For practice without playback, try the [English starter](https://learn-through-lyrics.vercel.app/#starter). |
| The CSV is rejected | Check the reported rows. Start times must be zero or later, durations must be positive, and lines must fit the recording. |
| The lyrics drift out of sync | Look for an intro, a live version or a different edit. Use subtitles from the same recording. |
| A word has no definition | The offline glossary covers only some words. Follow the dictionary link when available. |
| A saved lesson is missing | Check the original site and browser profile. If you have a JSON backup, use **Restore Backup**. |

## Legal notice

Learning Through Lyrics is for non-commercial educational use. Open **Legal Notice** in the app for copyright information or [contact the developer](https://github.com/SyedBaqarAbbas) about a takedown.
