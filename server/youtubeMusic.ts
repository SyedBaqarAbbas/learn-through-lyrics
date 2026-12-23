import { z } from 'zod';
import { resultSchema, type MusicResult, type SearchKind } from '../src/features/music/api.ts';

// Unofficial YouTube Music web client. Keep its request and renderer format isolated here.
const filters = {
  songs: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D',
  videos: 'EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D',
};

const column = z.object({
  musicResponsiveListItemFlexColumnRenderer: z.object({
    text: z.object({ runs: z.array(z.object({ text: z.string() })) }),
  }),
});
const rowSchema = z.object({
  musicResponsiveListItemRenderer: z.object({
    playlistItemData: z.object({ videoId: z.string() }),
    flexColumns: z.array(column),
  }),
});
const section = z.object({
  musicShelfRenderer: z.object({ contents: z.array(z.unknown()) }).optional(),
});
const responseSchema = z.object({
  contents: z.object({
    tabbedSearchResultsRenderer: z.object({
      tabs: z.array(z.object({
        tabRenderer: z.object({
          content: z.object({ sectionListRenderer: z.object({ contents: z.array(section) }) }),
        }),
      })).min(1),
    }),
  }),
});

export async function searchMusic(query: string, kind: SearchKind): Promise<MusicResult[]> {
  const response = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20251201.01.00', hl: 'en' } },
      query,
      params: filters[kind],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Music search unavailable');
  const data = responseSchema.parse(await response.json());
  const sections = data.contents.tabbedSearchResultsRenderer.tabs[0].tabRenderer.content.sectionListRenderer.contents;
  const results = new Map<string, MusicResult>();
  for (const section of sections) {
    for (const entry of section.musicShelfRenderer?.contents ?? []) {
      const parsed = rowSchema.safeParse(entry);
      if (!parsed.success) continue;
      const row = parsed.data.musicResponsiveListItemRenderer;
      const columns = row.flexColumns.map(col => col.musicResponsiveListItemFlexColumnRenderer.text.runs);
      const details = columns[1];
      const time = details?.at(-1)?.text;
      if (!time || !/^\d{1,2}:[0-5]\d$/.test(time)) continue;

      // A collaboration has multiple artist runs before the first bullet. LRCLIB
      // often credits just the lead artist. Keep the complete credit for display.
      const [minutes, seconds] = time.split(':').map(Number);
      const item = resultSchema.safeParse({
        videoId: row.playlistItemData.videoId,
        title: columns[0]?.[0]?.text,
        artist: details[0]?.text,
        byline: details.map(run => run.text).join('').split(' • ')[0],
        duration: minutes * 60 + seconds,
      });
      if (item.success) results.set(item.data.videoId, item.data);
      if (results.size === 8) return [...results.values()];
    }
  }
  return [...results.values()];
}
