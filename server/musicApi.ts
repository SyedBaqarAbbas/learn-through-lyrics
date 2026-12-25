import type { IncomingMessage, ServerResponse } from 'node:http';
import { recordingSchema, searchKind, searchQuery } from '../src/features/music/api.ts';
import { findLyrics } from './lyrics.ts';
import { searchMusic } from './youtubeMusic.ts';

export async function musicApi(url: URL): Promise<Response> {
  const params = url.searchParams;
  try {
    if (url.pathname === '/api/music/search') {
      const query = searchQuery.safeParse(params.get('q'));
      const kind = searchKind.safeParse(params.get('kind'));
      if (!query.success || !kind.success) return new Response(null, { status: 400 });
      // Web Songs can rank more of the same shelf without another provider request.
      const limit = kind.data === 'songs' && params.get('more') === '1' ? 24 : 8;
      return Response.json(await searchMusic(query.data, kind.data, limit));
    }
    if (url.pathname === '/api/music/lyrics') {
      const song = recordingSchema.safeParse({
        title: params.get('title'),
        artist: params.get('artist'),
        duration: Number(params.get('duration')),
      });
      if (!song.success) return new Response(null, { status: 400 });
      return Response.json(await findLyrics(song.data));
    }
    return new Response(null, { status: 404 });
  } catch {
    return new Response(null, { status: 502 });
  }
}

export async function serveMusicApi(req: IncomingMessage, res: ServerResponse, next?: () => void) {
  if (!req.url?.startsWith('/api/music/')) {
    if (next) return next();
    res.writeHead(404).end();
    return;
  }
  if (req.method !== 'GET') {
    res.writeHead(405).end();
    return;
  }
  const response = await musicApi(new URL(req.url, 'http://localhost'));
  res.writeHead(response.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(await response.text());
}
