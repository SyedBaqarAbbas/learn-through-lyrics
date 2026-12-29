# TV interface

[Remote controls and installation](../android-tv.md)

The TV entry point is `tv.html`. The Android host serves the built HTML, scripts, styles, WebP cover and WOFF2 font from the APK. The spoken starter runs offline. The regular web application uses its own entry point.

## Layout at 1920 × 1080

| Element | Specification |
| --- | --- |
| Scale | 1 rem equals 20 px at 1080p. Scale by viewport width so opening the TV keyboard keeps text readable. |
| Safe area | 104 px on the sides and 68 px above and below the content. The shelf can reveal part of the next cover at the edge. |
| Type | [Inter variable](../../android/app/src/main/assets/Inter-LICENSE.txt) with system sans-serif fallback. Body 29 px at weight 480. Secondary text 23–26 px. Actions 28 px at 580. |
| Titles | Featured lesson 112 px, reduced to 76 px for long titles. Player title 37 px. Current line 61 px in Watch and 73 px in Karaoke, with smaller type for long lines. |
| Artwork | Shelf covers 257 px square with an 18 px radius and 32 px gaps. The starter cover is 508 px square. Embedded video stays at 16∶9. Both use a 26 px radius. |
| Controls | Default height 68 px. Play 82 px. Answer buttons at least 85 px high with a 19 px radius. Mode tabs sit in a single 68 px track. |
| Color | Near-black library `#0b0b0d`, white focus `#fcfcfe`, dark ink `#111215`, secondary text at 73% white. Correct and incorrect feedback use `#b6f1d1` and `#ffb6ad` alongside text or a strike-through. |

## Focus and movement

- Use a white fill and dark text for focus. Keep selection separate with a translucent fill. Covers retain their colors and gain a white outline.
- Scale focused controls to 105.5% over 180 ms and answers to about 103% to protect neighboring labels. Pressed controls contract to 96%. The active line settles in over 420 ms.
- In Watch and Karaoke, the header and transport recede after 4.2 seconds of playback only when the pause button has focus. Reduced motion removes transitions and keyframe animations.
- Use `data-row` for each horizontal group. The remote skips disabled actions and finds the nearest enabled control in the next row. Dialogs keep focus inside. An oversized answer or review entry scrolls before focus moves on.
- Use the TV stylesheets under [src/tv](../../src/tv). Shared tokens live in `tv.css`, with separate styles for the library, search and transfer, lessons, and results. The atmosphere samples a small copy of the cover once per track. Word timing comes from subtitle duration.

## Local checks

Run these commands at the repository root after installing dependencies and Playwright Chromium.

```sh
npm run typecheck
npm run lint
npm test -- --maxWorkers=2
npx playwright test 'e2e/tv.*spec.ts' --workers=1
npm run build:tv
```

Use a clean browser profile with `npm run dev` and open `/tv.html`. Check the following with just the arrow keys, Enter and Escape.

1. Open the starter, start playback and wait for the controls to fade. Move to the next line. Open speed, cancel once, then choose a different rate.
2. Switch to Karaoke and check the word fill. Enter Quiz, miss a word, open a clue and finish the round. Review a meaning, replay a phrase and return to the same word.
3. Open Type. Check that the current blank, input and Check stay visible with the keyboard open. Switch to Letters, spell a partial answer, press Back and verify the draft.
4. Search for a recording and check the shelf with thumbnail requests blocked. Cancel removing a lesson near the end of the shelf. Confirm focus returns to the same cover.
5. On Android TV, check the real QR screen, media keys, Back and an in-place update with an existing library. Browser fixtures simulate the native messaging channel, music services and video clock.
