import type { SearchKind } from '../src/features/music/api.ts';
import { musicSearchBody, parseMusicResults } from '../src/features/music/youtubeMusic.ts';

export async function searchMusic(query: string, kind: SearchKind, limit: number) {
  const response = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: musicSearchBody(query, kind),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Music search unavailable');
  return parseMusicResults(await response.json(), limit);
}
