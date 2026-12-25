// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { musicApi } from './musicApi.ts';

const request = (path: string) => musicApi(new URL(path, 'http://localhost/api/music/'));
const lyrics = 'lyrics?title=The+Tune&artist=Example&duration=125';
const record = {
  id: 10, trackName: 'The Tune!', artistName: 'EXAMPLE', duration: 125,
  instrumental: false, syncedLyrics: '[00:02]First\n[00:05.5]Next',
};

function row(videoId: string, time: string, credits = ['Example', ' & ', 'Guest', ' • ', 'Album', ' • ']) {
  return {
    musicResponsiveListItemRenderer: {
      playlistItemData: { videoId },
      flexColumns: [['The Tune'], [...credits, time]].map(parts => ({
        musicResponsiveListItemFlexColumnRenderer: { text: { runs: parts.map(text => ({ text })) } },
      })),
    },
  };
}

function mockSearch(contents: unknown[]) {
  const sectionListRenderer = { contents: [{ musicShelfRenderer: { contents } }] };
  const tabs = [{ tabRenderer: { content: { sectionListRenderer } } }];
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ contents: { tabbedSearchResultsRenderer: { tabs } } }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('music API', () => {
  it('validates requests before contacting a provider', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const path of ['search?q=+&kind=songs', 'search?q=x&kind=album', 'lyrics?duration=10', lyrics.replace('125', 'NaN')]) {
      expect((await request(path)).status).toBe(400);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('filters invalid and duplicate rows and preserves song and video search filters', async () => {
    const contents = [{}, row('bad', '1:30'), row('abcdefghijk', 'live'), row('abcdefghijk', '2:05'), row('abcdefghijk', '2:05')];
    const fetch = mockSearch(contents);
    for (const kind of ['songs', 'videos']) {
      const response = await request(`search?q=The+Tune&kind=${kind}`);
      expect(await response.json()).toEqual([{
        videoId: 'abcdefghijk', title: 'The Tune', artist: 'Example', byline: 'Example & Guest', detail: 'Album', duration: 125,
      }]);
    }
    const filters = fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)).params);
    expect(filters[0]).not.toBe(filters[1]);
  });

  it('can include later song credits from the same response without mistaking a duration for an artist', async () => {
    const alternates = Array.from({ length: 25 }, (_, i) => row(String(i).padStart(11, '0'), '2:05'));
    const fetch = mockSearch([
      row('noartist123', '2:05', []),
      ...alternates.slice(0, 8),
      row('abcdefghijk', '2:05', ['Lead Artist', ' • ']),
      ...alternates.slice(8),
    ]);
    const songs = await (await request('search?q=The+Tune&kind=songs&more=1')).json();
    expect(songs).toHaveLength(24);
    expect(songs).toHaveProperty('8.artist', 'Lead Artist');
    expect(fetch).toHaveBeenCalledTimes(1);
    for (const filter of ['songs', 'videos&more=1']) {
      const items = await (await request('search?q=The+Tune&kind=' + filter)).json();
      expect(items).toHaveLength(8);
      expect(items).toHaveProperty('0.artist', 'Example');
    }
  });

  it('selects the closest usable timed recording with a matching title and artist', async () => {
    vi.stubGlobal('fetch', async () => Response.json([
      { ...record, id: 1, duration: 124 },
      { ...record, id: 2, artistName: 'Another Artist' },
      { ...record, id: 3, trackName: 'The Tune (Live)' },
      { ...record, id: 4, syncedLyrics: 'No times' },
      record,
    ]));
    const response = await request(lyrics);
    expect(await response.json()).toMatchObject({
      id: 'lrclib-10', format: 'lrc', languageCode: 'und',
      cues: [{ text: 'First', startMs: 2000, endMs: 5500 }, { text: 'Next', startMs: 5500 }],
    });
  });

  it('returns no track for mismatches, instrumentals or unusable lyrics', async () => {
    vi.stubGlobal('fetch', async () => Response.json([
      { ...record, duration: 128 },
      { ...record, syncedLyrics: null },
      { ...record, instrumental: true },
      { ...record, syncedLyrics: '[00:01]Only line\n[02:06]Past the end' },
    ]));
    expect(await (await request(lyrics)).json()).toBeNull();
  });

  it('distinguishes service failures from empty matches', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
    expect((await request(lyrics)).status).toBe(502);
    expect((await request('search?q=Tune&kind=songs')).status).toBe(502);
  });
});
