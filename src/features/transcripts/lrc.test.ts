import { describe, expect, it } from 'vitest';
import { parseSyncedLyrics } from './lrc';
import { exportProjectToJson, importProjectFromJson } from '../persistence/db';

describe('synced lyrics', () => {
  it('orders repeated timestamps, respects breaks, and coalesces simultaneous lines', () => {
    const cues = parseSyncedLyrics([
      '[ar:Example]',
      '[00:04.125][00:01.5]<i>One!</i>',
      '[00:01.50]One!',
      '[00:01.50]Two',
      '[00:03.00]',
      '[00:06]Three',
      '[00:10.00]Outside the recording',
    ].join('\r\n'), 8000);
    expect(cues).toEqual([
      { id: 'cue-lrc-1500', index: 0, startMs: 1500, endMs: 3000, text: 'One! Two', normalizedText: 'one two' },
      { id: 'cue-lrc-4125', index: 1, startMs: 4125, endMs: 6000, text: 'One!', normalizedText: 'one' },
      { id: 'cue-lrc-6000', index: 2, startMs: 6000, endMs: 8000, text: 'Three', normalizedText: 'three' },
    ]);
  });

  it('applies offsets, keeps Unicode and caps the last line during an outro', () => {
    expect(parseSyncedLyrics('[offset:+125]\n[01:02.125]世界', 90000)).toMatchObject([
      { startMs: 62000, endMs: 67000, normalizedText: '世界' },
    ]);
  });

  it('ignores plain lyrics, invalid times and musical symbols', () => {
    expect(parseSyncedLyrics('text\n[00:65]Oops\n[00:04]♫\n[00:05]', 120000)).toEqual([]);
  });

  it('round-trips an imported lyrics track through a project backup', () => {
    const project = {
      id: 'proj', youtubeVideoId: 'abcdefghijk', youtubeUrl: 'https://youtu.be/abcdefghijk',
      createdAt: 'now', updatedAt: 'now',
      tracks: [{
        id: 'track', languageCode: 'und', languageName: 'Original lyrics',
        filename: 'test.lrc', format: 'lrc' as const,
        cues: parseSyncedLyrics('[00:01]First\n[00:05]Next', 10000),
      }],
    };
    expect(importProjectFromJson(exportProjectToJson(project)).project).toEqual(project);
  });
});
