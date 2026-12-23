import { describe, it, expect } from 'vitest';
import { exportProjectToJson, importProjectFromJson } from './db';
import { captureProgress, openLesson } from './webProgress';
import { useLearningStore } from '../../stores/useLearningStore';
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
          { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'hello world', normalizedText: 'hello world' },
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
    expect(result.project.tracks[0].cues[0].text).toBe('hello world');
  });

  it('round-trips partial blanks, rejected answers, mistakes and the playback clock', () => {
    openLesson(dummyProject);
    const store = useLearningStore.getState();
    store.setMode('multiple-choice');
    store.setDifficulty('expert');
    store.setCurrentTimeMs(2850);
    store.recordCorrectBlank();
    store.recordMistake('world', 'hello world', 'goodbye');
    store.recordAnswer('c1', false);
    store.setPartialAnswer({ cueId: 'c1', activeBlankIndex: 1, disabledOptions: [2] });
    store.setExerciseLockedCueId('c1');
    const progress = captureProgress()!;
    const backup = importProjectFromJson(exportProjectToJson(dummyProject, progress));

    store.resetProgress();
    openLesson(backup.project, backup.progress);
    expect(captureProgress()).toEqual({ ...progress, updatedAt: expect.any(String) });
    expect(useLearningStore.getState().getActiveCueState().currentCue?.id).toBe('c1');
  });

  it('keeps a reveal through a mode switch and reload before and after solving', () => {
    openLesson(dummyProject);
    const store = useLearningStore.getState();
    store.setMode('typing');
    store.recordAnswer('c1', false);
    store.recordAnswer('c1', false);
    store.setPartialAnswer({
      cueId: 'c1', activeBlankIndex: 0, disabledOptions: [], typingAttempts: 2, revealed: true,
    });
    store.setMode('multiple-choice');
    openLesson(dummyProject, captureProgress());
    store.recordAnswer('c1', true);
    openLesson(dummyProject, captureProgress());
    expect(useLearningStore.getState()).toMatchObject({
      outcomes: { firstTry: 0, retry: 0, assisted: 0, revealed: 1 },
      totalAttempts: 3, correctAnswers: 1, score: 10,
    });
  });

  it('restores old saves without carrying obsolete cue IDs or invalid blanks forward', () => {
    openLesson(dummyProject);
    const progress = captureProgress()!;
    openLesson(dummyProject, { ...progress, completedCueIds: ['unknown'],
      partialAnswer: { cueId: 'c1', activeBlankIndex: 40, disabledOptions: [] } });
    expect(useLearningStore.getState()).toMatchObject({ completedCueIds: new Set(), partialAnswer: null });
    openLesson(dummyProject, {
      projectId: dummyProject.id, mode: 'multiple-choice', difficulty: 'beginner',
      currentTimeMs: 1000, activeCueIndex: 0, score: 10, totalAttempts: 2,
      correctAnswers: 1, completedCueIds: ['c1'], updatedAt: '',
    });
    expect(useLearningStore.getState()).toMatchObject({
      outcomes: { firstTry: 0, retry: 0, assisted: 0, revealed: 0 },
      score: 10, completedCueIds: new Set(['c1']), mistakes: [], partialAnswer: null,
    });

    openLesson(dummyProject);
    expect(useLearningStore.getState()).toMatchObject({
      score: 0, completedCueIds: new Set(), mode: 'watch', currentTimeMs: 0,
    });
  });

  it('throws error on corrupted or invalid JSON import', () => {
    expect(() => importProjectFromJson('not json')).toThrow('Invalid JSON format.');
    expect(() => importProjectFromJson('{"invalid": true}')).toThrow();
  });
});
