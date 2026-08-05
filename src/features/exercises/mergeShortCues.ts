import type { SubtitleCue } from '../../types/transcript';

/**
 * Minimum cue duration (in ms) for exercise modes.
 * Cues shorter than this are merged with the next cue(s) until the combined
 * duration reaches the threshold, or there are no more cues to merge.
 */
export const MIN_CUE_DURATION_MS = 5000;

/**
 * Merges consecutive cues whose individual duration is less than MIN_CUE_DURATION_MS
 * into a single combined cue. The merged cue spans from the first cue's startMs to
 * the last merged cue's endMs, with texts concatenated by a space.
 *
 * The resulting merged cue gets a composite id (joined by '+') and uses the index
 * of the first constituent cue.
 *
 * Algorithm:
 *  - Walk through cues sequentially.
 *  - Start an accumulator with the current cue.
 *  - While the accumulated duration < MIN_CUE_DURATION_MS and there are more cues,
 *    append the next cue to the accumulator.
 *  - Emit the accumulated (possibly merged) cue and continue.
 */
export function mergeShortCues(cues: SubtitleCue[]): SubtitleCue[] {
  if (cues.length === 0) return [];

  const merged: SubtitleCue[] = [];
  let i = 0;

  while (i < cues.length) {
    // Start a new accumulator with the current cue
    let startMs = cues[i].startMs;
    let endMs = cues[i].endMs;
    const texts: string[] = [cues[i].text];
    const ids: string[] = [cues[i].id];
    const firstIndex = cues[i].index;

    // Keep merging forward while accumulated duration is under threshold
    while (endMs - startMs < MIN_CUE_DURATION_MS && i + 1 < cues.length) {
      i++;
      endMs = cues[i].endMs;
      texts.push(cues[i].text);
      ids.push(cues[i].id);
    }

    const combinedText = texts.join(' ');
    merged.push({
      id: ids.join('+'),
      index: firstIndex,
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
