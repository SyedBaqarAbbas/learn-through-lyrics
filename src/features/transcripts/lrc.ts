import type { SubtitleCue } from '../../types/transcript.ts';
import { normalizeText, sanitizeSubtitleText } from './subtitleParser.ts';

// Unlike SRT, LRC supplies only start times. Empty timestamps mark pauses.
export function parseSyncedLyrics(lrc: string, durationMs: number): SubtitleCue[] {
  const offset = Number(lrc.match(/^\[offset:([+-]?\d+)\]/im)?.[1] ?? 0);
  const lines = new Map<number, Set<string>>();

  for (const line of lrc.split(/\r?\n/)) {
    const stamps = line.trim().match(/^(?:\[\d{1,3}:[0-5]\d(?:\.\d{1,3})?\])+/)?.[0];
    if (!stamps) continue;
    const text = sanitizeSubtitleText(line.trim().slice(stamps.length));
    const hasWords = !!normalizeText(text);
    for (const match of stamps.matchAll(/\[(\d+):([\d.]+)\]/g)) {
      const startMs = Math.round((Number(match[1]) * 60 + Number(match[2])) * 1000) - offset;
      if (startMs < 0 || startMs >= durationMs) continue;
      const group = lines.get(startMs) ?? new Set<string>();
      if (hasWords) group.add(text);
      lines.set(startMs, group);
    }
  }

  const times = [...lines.keys()].sort((a, b) => a - b);
  const cues: SubtitleCue[] = [];
  times.forEach((startMs, i) => {
    const text = [...lines.get(startMs)!].join(' ');
    if (!text) return;
    // Don't stretch the final line over a long instrumental outro.
    const endMs = times[i + 1] ?? Math.min(durationMs, startMs + 5000);
    cues.push({
      id: `cue-lrc-${startMs}`,
      index: cues.length,
      startMs,
      endMs,
      text,
      normalizedText: normalizeText(text),
    });
  });
  return cues;
}
