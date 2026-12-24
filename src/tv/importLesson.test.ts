import { describe, expect, it } from 'vitest';
import { exportProjectToJson } from '../features/persistence/db';
import { importLesson } from './importLesson';
import { lessonIdentity } from '../features/persistence/home';
import { starter } from './starter';

const video = 'abcdefghijk';
const upload = { filename: 'Demo.csv', text: 'Start,Duration,Text\n0,4,Hello world', url: video, title: '' };

describe('TV lesson transfer', () => {
  it('normalizes links and builds a timed track', () => {
    const lesson = importLesson(JSON.stringify({ ...upload, url: 'https://youtu.be/' + video }));
    expect(lesson.title).toBe('Demo');
    expect(lesson.youtubeVideoId).toBe(video);
    expect(lesson.tracks[0].cues[0]).toMatchObject({ text: 'Hello world', endMs: 4000 });
  });

  it('keeps a named VTT and its language through a project transfer', () => {
    const text = `WEBVTT

00:00:00.000 --> 00:00:02.000
El puerto está abierto.

00:00:02.000 --> 00:00:04.000
Hay dos barcos.

00:00:04.000 --> 00:00:06.000
La oficina está aquí.`;
    const lesson = importLesson(JSON.stringify({ ...upload, filename: 'clip.vtt', text,
      title: 'Puerto', language: ' Spanish ' }));
    expect(lesson.tracks[0].cues).toHaveLength(3);
    expect(lessonIdentity(lesson)).toMatchObject({ title: 'Puerto', language: 'Spanish' });
    const restored = importLesson(JSON.stringify({ ...upload, filename: 'backup.json',
      title: 'Ignored', language: 'French', text: exportProjectToJson(lesson) }));
    expect(restored.title).toBe('Puerto');
    expect(restored.tracks).toEqual(lesson.tracks);
  });

  it('falls back to filename and unknown language for older unnamed tracks', () => {
    const lesson = importLesson(JSON.stringify(upload));
    lesson.title = `YouTube Video (${video})`;
    expect(lessonIdentity(lesson)).toEqual({ title: 'Demo.csv', language: 'Language unknown' });
  });

  it('uses a fresh local ID even when the JSON claims the starter ID', () => {
    const text = exportProjectToJson({ ...starter, youtubeVideoId: video });
    const lesson = importLesson(JSON.stringify({ ...upload, filename: 'LTL.json', text }));
    expect(lesson.id).not.toBe(starter.id);
    expect(lesson.tracks).toEqual(starter.tracks);
  });

  it.each([
    { url: 'https://example.org/' }, { text: '' }, { filename: 'fake.html' },
    { filename: 'bad.json', text: exportProjectToJson({ ...starter, youtubeVideoId: video, tracks: [] }) },
    { filename: 'bad.json', text: exportProjectToJson({ ...starter, youtubeVideoId: '<script>' }) },
    { filename: 'bad.srt', text: '00:00:03,000 --> 00:00:03,000\nEmpty line' },
  ])('rejects an unusable lesson', invalid => {
    expect(() => importLesson(JSON.stringify({ ...upload, ...invalid }))).toThrow();
  });
});
