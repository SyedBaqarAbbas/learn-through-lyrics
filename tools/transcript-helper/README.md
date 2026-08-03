# LTL Subtitle Helper (Optional Developer Tool)

This local script allows developers to launch a headed browser session with Playwright to easily test fetching subtitles from `vidscript.co` or `youtube-transcript.io`.

## Rules
- Runs locally in headed mode on your developer machine.
- Uses visible web controls only.
- Stops when manual verification is required.
- Not required for GitHub Pages or production LTL usage.

## Setup & Usage

```bash
# Run with a YouTube video URL
node tools/transcript-helper/helper.js "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
```
