import { resultSchema, type MusicResult, type SearchKind } from './api';

export type SearchResult = MusicResult & { artistMatch?: boolean; version?: string };

function words(value: string) {
  return value.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

function rank(song: MusicResult, query: string) {
  // A version label is a hint, never proof of identity or lyrics availability.
  const marker = /(?:\(|\[|\s[-–—]\s)[^()[\]]*?\b(instrumental|karaoke|cover)\b/i.exec(song.title);
  const version = marker?.[1].toLowerCase();
  const title = words(song.title);
  const base = marker ? words(song.title.slice(0, marker.index)) : title;
  const artistMatch = [song.artist, song.byline].some(credit => {
    const artist = words(credit);
    return artist !== '' && (query === artist || [title, base].some(name =>
      query === `${name} ${artist}` || query === `${artist} ${name}`));
  });
  const alternate = version && !query.split(' ').includes(version);
  const versionOrder = alternate ? (version === 'cover' ? 1 : 2) : 0;
  return { result: { ...song, artistMatch, version }, exact: title === query, versionOrder };
}

export function searchResults(raw: unknown, query: string, kind: SearchKind): SearchResult[] {
  // An incomplete row must not hide the other recordings.
  const items = resultSchema.nullable().catch(null).array().parse(raw).filter(item => item !== null);
  if (kind === 'videos') return items;
  const normalized = words(query);
  return items.map(item => rank(item, normalized))
    .sort((a, b) => Number(b.result.artistMatch) - Number(a.result.artistMatch)
      || a.versionOrder - b.versionOrder
      || Number(b.exact) - Number(a.exact))
    .map(item => item.result);
}
