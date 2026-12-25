import type { SubtitleCue } from '../../types/transcript';

// Only for interpreting saved quizzes created before line-by-line practice.
// Rebuild the original groups from timing rather than splitting IDs on '+'.
// An imported ID may already contain a plus sign.
const MIN_CUE_DURATION_MS = 5000;
const MAX_GAP_MS = 1000;

export type PracticeCue = SubtitleCue & { sourceCount: number; sourceIds: string[] };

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
      sourceIds: ids,
      startMs,
      endMs,
      text: combinedText,
      normalizedText: combinedText.toLowerCase().trim(),
    });

    i++;
  }

  return merged;
}
