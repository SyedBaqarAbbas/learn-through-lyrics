import type { SubtitleCue } from '../../types/transcript.ts';

export const MAX_SUBTITLE_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Normalizes subtitle text for exercise checking:
 * Lowercases, strips punctuation (keeping letters, marks, digits and spaces),
 * normalizes typographic quotes to standard apostrophes, collapses spaces.
 */
export function normalizeText(text: string): string {
  if (!text) return '';

  return text.normalize('NFC')
    // Replace typographic apostrophes/quotes with standard apostrophe
    .replace(/[’'`]/g, "'")
    // Convert to lowercase
    .toLowerCase()
    // Remove HTML tags if any remained
    .replace(/<[^>]*>/g, '')
    // Remove punctuation except apostrophe inside words
    .replace(/[^\p{L}\p{M}\p{N}\s']/gu, ' ')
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
 * Helper to split a CSV or TSV line respecting quoted fields.
 */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((char === ',' || char === '\t') && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Parses raw CSV string (e.g., from vidscript.co with Start, Duration, Text columns) into SubtitleCue[].
 */
export function parseCsv(content: string): SubtitleCue[] {
  const cleanContent = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = cleanContent.split('\n').filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    throw new Error('CSV file is empty.');
  }

  const cues: SubtitleCue[] = [];

  // Parse header row
  const headerFields = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  
  let startCol = headerFields.findIndex((h) => h.includes('start') || h.includes('time'));
  let durationCol = headerFields.findIndex((h) => h.includes('duration') || h.includes('length'));
  let endCol = headerFields.findIndex((h) => h.includes('end'));
  let textCol = headerFields.findIndex((h) => h.includes('text') || h.includes('subtitle') || h.includes('transcript') || h.includes('content') || h.includes('lyric'));

  let startLineIndex = 1;

  // Fallback if header doesn't match standard names
  if (startCol === -1 && textCol === -1) {
    startLineIndex = 0; // No header row
    startCol = 0;
    durationCol = 1;
    textCol = 2;
  } else {
    if (startCol === -1) startCol = 0;
    if (textCol === -1) textCol = headerFields.length - 1;
  }

  for (let i = startLineIndex; i < lines.length; i++) {
    const fields = parseCsvLine(lines[i]);
    if (fields.length === 0) continue;

    const rawStart = fields[startCol] || '';
    const rawText = fields[textCol] || (fields.length > 2 ? fields[2] : '');

    if (!rawStart && !rawText) continue;

    // Parse start time (seconds or HH:MM:SS)
    let startMs = 0;
    if (rawStart.includes(':')) {
      startMs = parseTimestampToMs(rawStart);
    } else {
      const sec = parseFloat(rawStart);
      startMs = !isNaN(sec) ? Math.round(sec * 1000) : 0;
    }

    // Parse end / duration
    let endMs = startMs + 3000; // default 3 seconds duration
    if (durationCol !== -1 && fields[durationCol]) {
      const rawDur = fields[durationCol];
      if (rawDur.includes(':')) {
        const durMs = parseTimestampToMs(rawDur);
        endMs = startMs + durMs;
      } else {
        const durSec = parseFloat(rawDur);
        if (!isNaN(durSec)) {
          endMs = startMs + Math.round(durSec * 1000);
        }
      }
    } else if (endCol !== -1 && fields[endCol]) {
      const rawEnd = fields[endCol];
      if (rawEnd.includes(':')) {
        endMs = parseTimestampToMs(rawEnd);
      } else {
        const endSec = parseFloat(rawEnd);
        if (!isNaN(endSec)) {
          endMs = Math.round(endSec * 1000);
        }
      }
    }

    const text = sanitizeSubtitleText(rawText);
    if (!text) continue;

    cues.push({
      id: `cue-csv-${cues.length + 1}-${startMs}`,
      index: cues.length,
      startMs,
      endMs: Math.max(endMs, startMs + 500),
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
  } else if (lowerName.endsWith('.csv') || content.toLowerCase().includes('start') || content.includes(',')) {
    cues = parseCsv(content);
  } else {
    throw new Error('Unsupported file format. Please upload an SRT, VTT, or CSV file.');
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

export function practiceText(raw: string): string {
  return sanitizeSubtitleText(raw)
    .replace(/\[(?:music|instrumental|applause|laughter)\]|\((?:music|instrumental|applause|laughter)\)/gi, ' ')
    .split(/\s+/)
    .filter(word => /[\p{L}\p{N}]/u.test(word))
    .join(' ');
}
