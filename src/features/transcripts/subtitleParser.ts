import type { SubtitleCue } from '../../types/transcript';

export const MAX_SUBTITLE_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Normalizes subtitle text for exercise checking:
 * Lowercases, strips punctuation (keeping alphanumeric, Unicode spaces, and letters),
 * normalizes typographic quotes to standard apostrophes, collapses spaces.
 */
export function normalizeText(text: string): string {
  if (!text) return '';

  return text
    // Replace typographic apostrophes/quotes with standard apostrophe
    .replace(/[’'`]/g, "'")
    // Convert to lowercase
    .toLowerCase()
    // Remove HTML tags if any remained
    .replace(/<[^>]*>/g, '')
    // Remove punctuation except apostrophe inside words
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    // Collapse multiple whitespaces
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips formatting HTML tags and decodes entities in raw subtitle text.
 */
export function sanitizeSubtitleText(raw: string): string {
  if (!raw) return '';

  let clean = raw
    .replace(/<[^>]*>/g, '') // remove HTML tags
    .replace(/\{[^}]*\}/g, '') // remove SSA/ASS styling tokens if present
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');

  // Collapse multiple spaces while preserving newlines if multiline
  clean = clean
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');

  return clean.trim();
}

/**
 * Converts timestamp string (HH:MM:SS,mmm or HH:MM:SS.mmm or MM:SS.mmm) to milliseconds.
 */
export function parseTimestampToMs(timestamp: string): number {
  if (!timestamp) return 0;

  // Clean timestamp: replace comma with dot
  const cleanTs = timestamp.trim().replace(',', '.');
  const parts = cleanTs.split(':');

  if (parts.length === 3) {
    const hours = parseInt(parts[0], 10) || 0;
    const minutes = parseInt(parts[1], 10) || 0;
    const seconds = parseFloat(parts[2]) || 0;
    return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
  } else if (parts.length === 2) {
    const minutes = parseInt(parts[0], 10) || 0;
    const seconds = parseFloat(parts[1]) || 0;
    return Math.round((minutes * 60 + seconds) * 1000);
  }

  return 0;
}

/**
 * Parses raw SRT string into array of SubtitleCues.
 */
export function parseSrt(content: string): SubtitleCue[] {
  // Remove UTF-8 BOM
  const cleanContent = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = cleanContent.split(/\n\s*\n/);

  const cues: SubtitleCue[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    // Find the timestamp line matching `-->`
    const timestampLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timestampLineIdx === -1) continue;

    const timestampLine = lines[timestampLineIdx];
    const [startStr, endStr] = timestampLine.split('-->').map((s) => s.trim());

    if (!startStr || !endStr) continue;

    const startMs = parseTimestampToMs(startStr);
    const endMs = parseTimestampToMs(endStr);

    if (endMs < startMs) continue;

    // Text lines are everything after timestampLineIdx
    const rawTextLines = lines.slice(timestampLineIdx + 1);
    const text = sanitizeSubtitleText(rawTextLines.join(' '));

    if (!text) continue;

    cues.push({
      id: `cue-srt-${cues.length + 1}-${startMs}`,
      index: cues.length,
      startMs,
      endMs,
      text,
      normalizedText: normalizeText(text),
    });
  }

  return cues;
}

/**
 * Parses raw VTT string into array of SubtitleCues.
 */
export function parseVtt(content: string): SubtitleCue[] {
  // Remove UTF-8 BOM
  const cleanContent = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  if (!cleanContent.includes('WEBVTT')) {
    throw new Error('Invalid WebVTT file: Missing WEBVTT header.');
  }

  const blocks = cleanContent.split(/\n\s*\n/);
  const cues: SubtitleCue[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    // Ignore header block or NOTE blocks
    if (lines[0].startsWith('WEBVTT') || lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE')) {
      continue;
    }

    const timestampLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timestampLineIdx === -1) continue;

    const timestampLine = lines[timestampLineIdx];
    // Strip positioning settings after timestamp if present (e.g. `00:01.000 --> 00:04.000 align:middle line:84%`)
    const parts = timestampLine.split('-->').map((s) => s.trim());
    const startStr = parts[0];
    const endStr = parts[1]?.split(/\s+/)[0];

    if (!startStr || !endStr) continue;

    const startMs = parseTimestampToMs(startStr);
    const endMs = parseTimestampToMs(endStr);

    if (endMs < startMs) continue;

    const rawTextLines = lines.slice(timestampLineIdx + 1);
    const text = sanitizeSubtitleText(rawTextLines.join(' '));

    if (!text) continue;

    cues.push({
      id: `cue-vtt-${cues.length + 1}-${startMs}`,
      index: cues.length,
      startMs,
      endMs,
      text,
      normalizedText: normalizeText(text),
    });
  }

  return cues;
}

/**
 * Auto-detects format from filename/content and parses subtitle file.
 */
export function parseSubtitleFile(content: string, filename: string): SubtitleCue[] {
  if (!content || !content.trim()) {
    throw new Error('Subtitle file is empty.');
  }

  const lowerName = filename.toLowerCase();

  let cues: SubtitleCue[] = [];
  if (lowerName.endsWith('.vtt') || content.includes('WEBVTT')) {
    cues = parseVtt(content);
  } else if (lowerName.endsWith('.srt') || content.includes('-->')) {
    cues = parseSrt(content);
  } else {
    throw new Error('Unsupported file format. Please upload an SRT or VTT file.');
  }

  if (cues.length === 0) {
    throw new Error('No valid subtitle cues found in file.');
  }

  // Sort cues chronologically and re-index
  cues.sort((a, b) => a.startMs - b.startMs);
  cues.forEach((cue, index) => {
    cue.index = index;
  });

  return cues;
}
