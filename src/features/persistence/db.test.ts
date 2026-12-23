import { describe, it, expect } from 'vitest';
import { exportProjectToJson, importProjectFromJson } from './db';
import type { VideoProject } from '../../types/transcript';

describe('Project Persistence & JSON Export/Import', () => {
  const dummyProject: VideoProject = {
    id: 'test-proj-1',
    youtubeVideoId: 'dQw4w9WgXcQ',
    youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: 'Test Song',
    createdAt: '2026-08-03T10:00:00.000Z',
    updatedAt: '2026-08-03T10:00:00.000Z',
    tracks: [
      {
        id: 'track-1',
        languageCode: 'en',
        languageName: 'English',
        filename: 'subs.srt',
        format: 'srt',
        cues: [
          { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'Hello', normalizedText: 'hello' },
        ],
      },
    ],
  };

  it('exports project to valid JSON string', () => {
    const jsonStr = exportProjectToJson(dummyProject);
    expect(jsonStr).toContain('test-proj-1');
    expect(jsonStr).toContain('dQw4w9WgXcQ');
  });

  it('imports valid JSON and restores project data', () => {
    const jsonStr = exportProjectToJson(dummyProject);
    const result = importProjectFromJson(jsonStr);

    expect(result.project.id).toBe('test-proj-1');
    expect(result.project.tracks[0].cues[0].text).toBe('Hello');
  });

  it('throws error on corrupted or invalid JSON import', () => {
    expect(() => importProjectFromJson('not json')).toThrow('Invalid JSON format.');
    expect(() => importProjectFromJson('{"invalid": true}')).toThrow();
  });
});
