import type { Recording } from '../src/features/music/api.ts';
import { matchLyrics, lyricsParams } from '../src/features/music/lyrics.ts';

let retryAt = 0;

export async function findLyrics(song: Recording) {
  const params = lyricsParams(song);
  if (!params) return null;
  if (Date.now() < retryAt) throw new Error('Lyrics temporarily rate limited');
  const response = await fetch(`https://lrclib.net/api/search?${params}`, {
    headers: { 'User-Agent': 'LTL v0.1 (https://github.com/SyedBaqarAbbas/learn-through-lyrics)' },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429) {
    const delay = Number(response.headers.get('Retry-After')) || 60;
    retryAt = Date.now() + delay * 1000;
  }
  if (!response.ok) throw new Error('Lyrics unavailable');

  return matchLyrics(song, await response.json());
}
