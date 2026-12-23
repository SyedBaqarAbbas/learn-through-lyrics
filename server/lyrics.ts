import { z } from 'zod';
import type { Recording } from '../src/features/music/api.ts';
import { parseSyncedLyrics } from '../src/features/transcripts/lrc.ts';
import type { SubtitleTrack } from '../src/types/transcript.ts';

const lyricsRecord = z.object({
  id: z.int().positive(),
  trackName: z.string(),
  artistName: z.string(),
  duration: z.number().positive(),
  instrumental: z.literal(false),
  syncedLyrics: z.string().trim().min(1).max(100_000),
});

function comparable(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

let retryAt = 0;

export async function findLyrics({ title, artist, duration }: Recording): Promise<SubtitleTrack | null> {
  const targetTitle = comparable(title);
  const targetArtist = comparable(artist);
  if (!targetTitle || !targetArtist) return null;
  if (Date.now() < retryAt) throw new Error('Lyrics temporarily rate limited');
  const params = new URLSearchParams({ track_name: title, artist_name: artist });
  const response = await fetch(`https://lrclib.net/api/search?${params}`, {
    headers: { 'User-Agent': 'LTL v0.1 (https://github.com/SyedBaqarAbbas/learn-through-lyrics)' },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429) {
    const delay = Number(response.headers.get('Retry-After')) || 60;
    retryAt = Date.now() + delay * 1000;
  }
  if (!response.ok) throw new Error('Lyrics unavailable');

  const records: unknown = await response.json();
  if (!Array.isArray(records)) throw new Error('Invalid lyrics response');

  // Music videos, live versions and remixes may have different intros or cuts.
  // Never align plain lyrics by guessing, or accept the first fuzzy search hit.
  const candidates = records.flatMap(record => {
    const item = lyricsRecord.safeParse(record);
    if (!item.success) return [];
    const { trackName, artistName, duration: length } = item.data;
    if (Math.abs(length - duration) > 2) return [];
    if (comparable(trackName) !== targetTitle || comparable(artistName) !== targetArtist) return [];
    return [item.data];
  }).sort((a, b) => Math.abs(a.duration - duration) - Math.abs(b.duration - duration));

  for (const candidate of candidates) {
    const cues = parseSyncedLyrics(candidate.syncedLyrics, duration * 1000);
    if (cues.length < 2) continue;
    return {
      id: `lrclib-${candidate.id}`,
      filename: `lrclib-${candidate.id}.lrc`,
      format: 'lrc',
      languageCode: 'und',
      languageName: 'Synced lyrics · LRCLIB',
      cues,
    };
  }
  return null;
}
