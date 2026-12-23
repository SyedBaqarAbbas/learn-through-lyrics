import { expect, it } from 'vitest';
import { searchResults } from './searchResults';

const original = { videoId: 'abcdefghijk', title: 'Road North', artist: 'Áster', byline: 'Áster & Pearl', duration: 152 };
const cover = { ...original, videoId: 'abcdefghij1', title: 'Road North (Piano Cover)', artist: 'Fern', byline: 'Fern' };
const instrumental = { ...cover, videoId: 'abcdefghij2', title: 'Road North - Instrumental' };
const other = { ...cover, videoId: 'abcdefghij3', title: 'Road North' };
const rows = [instrumental, cover, other, original];

it('recognizes full credits in either order, preserving provider order on ties', () => {
  for (const query of ['road north ASTER', 'Áster — Road North', 'Road North Áster & Pearl']) {
    const songs = searchResults(rows, query, 'songs');
    expect(songs.map(item => item.videoId)).toEqual([original, other, cover, instrumental].map(item => item.videoId));
    expect(songs.filter(item => item.artistMatch).map(item => item.artist)).toEqual(['Áster']);
  }
  const songs = searchResults(rows, 'Road North', 'songs');
  expect(songs.map(item => item.artistMatch)).toEqual([false, false, false, false]);
  expect(songs.map(item => item.videoId)).toEqual([other, original, cover, instrumental].map(item => item.videoId));
});

it('keeps explicitly requested alternate versions and leaves videos in provider order', () => {
  expect(searchResults(rows, 'Road North instrumental', 'songs')[0]).toMatchObject(instrumental);
  expect(searchResults(rows, 'Road North (Piano Cover)', 'songs')[0]).toMatchObject(cover);
  expect(searchResults(rows, 'Road North Aster', 'videos')).toEqual(rows);
});

it('prefers an unmarked recording over the same artist’s instrumental and karaoke versions', () => {
  const edits = ['Instrumental', 'Karaoke'].map((type, i) =>
    ({ ...original, videoId: 'abcdefghij' + i, title: original.title + ' (' + type + ')' }));
  const songs = searchResults([...edits, original], 'Aster Road North', 'songs');
  expect(songs[0]).toMatchObject(original);
  expect(songs.slice(1).map(item => item.version)).toEqual(['instrumental', 'karaoke']);
});

it('skips incomplete records without rejecting usable results or inventing artist matches', () => {
  const invalid = [{ ...original, artist: '' }, { ...original, duration: null }, {}, null];
  const songs = searchResults([...invalid, original], 'Road North Master', 'songs');
  expect(songs).toHaveLength(1);
  expect(songs[0]).toMatchObject({ ...original, artistMatch: false });
  expect(() => searchResults(null, 'Road North', 'songs')).toThrow();
});
