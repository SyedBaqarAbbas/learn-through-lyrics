import type { SubtitleCue } from '../../types/transcript';

// Keep short, adjacent lyrics together, but never span a long instrumental break.
export const MIN_CUE_DURATION_MS = 5000;
const MAX_GAP_MS = 1000;

export type PracticeCue = SubtitleCue & { sourceCount: number };

export function mergeShortCues(cues: SubtitleCue[]): PracticeCue[] {
  const merged: PracticeCue[] = [];
  let i = 0;

  while (i < cues.length) {
    // Start a new accumulator with the current cue
    const startMs = cues[i].startMs;
    let endMs = cues[i].endMs;
    const texts: string[] = [cues[i].text];
    const ids: string[] = [cues[i].id];
    const firstIndex = cues[i].index;

    // Keep merging forward while accumulated duration is under threshold
    while (endMs - startMs < MIN_CUE_DURATION_MS && i + 1 < cues.length) {
      if (cues[i + 1].startMs - endMs > MAX_GAP_MS) break;
      i++;
      // An overlapping cue may finish earlier than the one already included.
      endMs = Math.max(endMs, cues[i].endMs);
      texts.push(cues[i].text);
      ids.push(cues[i].id);
    }

    const combinedText = texts.join(' ');
    merged.push({
      id: ids.join('+'),
      index: firstIndex,
      sourceCount: texts.length,
      startMs,
      endMs,
      text: combinedText,
      normalizedText: combinedText.toLowerCase().trim(),
    });

    i++;
  }

  return merged;
}

/**
 * Given a current time in ms and an array of (possibly merged) cues,
 * find the index of the cue that contains the given time.
 * Returns -1 if no cue contains the time.
 */
export function findMergedCueIndex(cues: SubtitleCue[], timeMs: number): number {
  for (let i = 0; i < cues.length; i++) {
    if (timeMs >= cues[i].startMs && timeMs <= cues[i].endMs) {
      return i;
    }
  }
  // Fallback: nearest preceding cue
  if (cues.length > 0 && timeMs >= cues[0].startMs) {
    for (let i = cues.length - 1; i >= 0; i--) {
      if (timeMs >= cues[i].startMs) {
        return i;
      }
    }
  }
  return -1;
}
