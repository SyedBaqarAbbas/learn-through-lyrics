import { recordingRows } from '../features/music/searchResults';
import type { Recording, SearchKind } from '../features/music/api';
import { lyricsParams, matchLyrics } from '../features/music/lyrics';
import { musicSearchBody, parseMusicResults } from '../features/music/youtubeMusic';
import { subtitleTrackSchema } from '../types/transcript';

// The APK intercepts its own origin and returns raw provider JSON. The Vite
// preview uses the web app's API, which has already parsed those responses.
const android = location.origin === 'https://dev.learningthroughlyrics.tv';

async function load(path: string, params: URLSearchParams, signal: AbortSignal): Promise<unknown> {
  const base = android ? '/music' : '/api/music';
  const response = await fetch(`${base}/${path}?${params}`, {
    signal, headers: android ? { 'X-LTL': 'tv' } : {},
  });
  if (!response.ok) throw new Error('Music service unavailable');
  return response.json();
}

export async function searchMusic(query: string, kind: SearchKind, signal: AbortSignal) {
  const params: Record<string, string> = android ? { body: musicSearchBody(query, kind) } : { q: query, kind };
  const data = await load('search', new URLSearchParams(params), signal);
  return recordingRows(android ? parseMusicResults(data) : data);
}

export async function findLyrics(song: Recording, signal: AbortSignal) {
  const { title, artist, duration } = song;
  const params = android ? lyricsParams(song) : new URLSearchParams({ title, artist, duration: String(duration) });
  if (!params) return null;
  const data = await load('lyrics', params, signal);
  return android ? matchLyrics(song, data) : subtitleTrackSchema.nullable().parse(data);
}
