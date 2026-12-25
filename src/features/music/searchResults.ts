import { resultSchema, type MusicResult, type SearchKind } from './api';

export type SearchResult = MusicResult & { artistMatch?: boolean; version?: string; description?: string };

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

export function recordingRows(raw: unknown): SearchResult[] {
  // An incomplete row must not hide the other recordings.
  const items = resultSchema.nullable().catch(null).array().parse(raw).filter(item => item !== null);
  const unique = new Map<string, MusicResult>();
  for (const item of items) {
    if (!unique.has(item.videoId)) unique.set(item.videoId, item);
  }
  const rows = [...unique.values()];
  return rows.map(item => {
    const peers = rows.filter(other => other !== item && other.title === item.title
      && other.byline === item.byline && other.duration === item.duration);
    if (!peers.length) return item;
    const labels = [];
    if (peers.some(other => other.artist !== item.artist)) labels.push(item.artist);
    if (item.detail) labels.push(item.detail);
    const twins = peers.filter(other => other.artist === item.artist && other.detail === item.detail);
    if (twins.length) {
      // A stable ID suffix distinguishes even identical credits across searches.
      let length = 4;
      while (twins.some(other => other.videoId.endsWith(item.videoId.slice(-length)))) length++;
      labels.unshift('Recording ' + item.videoId.slice(-length));
    }
    return { ...item, description: labels.join(' · ') };
  });
}

export function searchResults(raw: unknown, query: string, kind: SearchKind): SearchResult[] {
  const items = recordingRows(raw);
  if (kind === 'videos') return items;
  const normalized = words(query);
  return items.map(item => rank(item, normalized))
    .sort((a, b) => Number(b.result.artistMatch) - Number(a.result.artistMatch)
      || a.versionOrder - b.versionOrder
      || Number(b.exact) - Number(a.exact))
    .map(item => item.result);
}
