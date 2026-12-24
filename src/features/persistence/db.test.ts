import { describe, it, expect } from 'vitest';
import { exportProjectToJson, importProjectFromJson } from './db';
import { captureProgress, openLesson, webExercise } from './webProgress';
import { useLearningStore } from '../../stores/useLearningStore';
import { generateMultipleChoiceQuestion, prepareQuizCues } from '../exercises/exerciseGenerator';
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
    store.setDifficulty('beginner');
    expect(useLearningStore.getState().partialAnswer).toMatchObject({ activeBlankIndex: 1, disabledOptions: [2] });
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

  function projectWithLyrics(...lyrics: string[]): VideoProject {
    const cues = lyrics.map((text, index) => ({
      id: `c${index + 1}`, index, startMs: index * 6000, endMs: (index + 1) * 6000,
      text, normalizedText: text.toLowerCase(),
    }));
    return { ...dummyProject, tracks: [{ ...dummyProject.tracks[0], cues }] };
  }

  it('saves review progress for this quiz without changing the original misses', () => {
    const project = projectWithLyrics('rain falls');
    openLesson(project);
    const store = useLearningStore.getState();
    store.setMode('typing');
    store.recordMistake('rain', 'rain falls', 'snow');
    store.recordMistake('falls', 'rain falls', 'fell');
    store.recordAnswer('c1', true);
    const original = captureProgress()!;
    expect(webExercise(project, original)?.text).toContain('2 to review');
    const stale = { ...original, review: { completed: 3, active: true } };
    expect(webExercise(project, stale)?.text).toContain('2 to review');
    openLesson(project, stale);
    expect(useLearningStore.getState().review).toBeNull();

    store.setReview({ completed: 1, active: true });
    const backup = importProjectFromJson(exportProjectToJson(project, captureProgress()));
    expect(webExercise(project, backup.progress!)?.text).toContain('1 to review');
    openLesson(project, backup.progress);
    expect(useLearningStore.getState().review).toEqual({ completed: 1, active: true });
    store.setReview({ completed: 2, active: false });
    expect(webExercise(project, captureProgress()!)?.text).toContain('0 to review');
    expect(useLearningStore.getState().mistakes).toEqual(original.mistakes);

    store.resetProgress();
    expect(useLearningStore.getState().review).toBeNull();
    openLesson(project, backup.progress);
    openLesson({ ...project, id: 'another-attempt' });
    expect(useLearningStore.getState().review).toBeNull();
  });

  it('restarts a changed question without losing history and resumes new saves of that question', () => {
    const text = 'Oh oh the night begins here with you';
    const project = projectWithLyrics(text);
    // The original generator blanked “Oh” and “with”. The new blanks are “the” and “you”.
    const saved = {
      projectId: project.id, mode: 'multiple-choice', difficulty: 'intermediate',
      currentTimeMs: 5000, activeCueIndex: 0, score: 8, totalAttempts: 3, correctAnswers: 2,
      completedCueIds: [], exerciseLockedCueId: 'c1', updatedAt: '',
      mistakes: [{ targetWord: 'with', cueText: text, incorrectOptions: ['you'] }],
      partialAnswer: { cueId: 'c1', activeBlankIndex: 1, disabledOptions: [1] },
    };
    openLesson(project, saved);
    expect(captureProgress()).toMatchObject({ ...saved, partialAnswer: null, updatedAt: expect.any(String) });

    useLearningStore.getState().setPartialAnswer(saved.partialAnswer);
    const backup = importProjectFromJson(exportProjectToJson(project, captureProgress()));
    openLesson(backup.project, backup.progress);
    expect(useLearningStore.getState().partialAnswer).toEqual(saved.partialAnswer);
  });

  it('checks the solved blanks even when the current answer is unchanged', () => {
    const project = projectWithLyrics('rain', 'Oh oh the night begins here with us');
    // “here” is still active, but the solved “Oh” was replaced by “the”.
    openLesson(project, {
      projectId: project.id, mode: 'typing', difficulty: 'intermediate',
      currentTimeMs: 9000, activeCueIndex: 1, score: 10, totalAttempts: 2, correctAnswers: 2,
      completedCueIds: ['c1'], updatedAt: '',
      partialAnswer: { cueId: 'c2', activeBlankIndex: 1, disabledOptions: [] },
    });
    expect(useLearningStore.getState()).toMatchObject({
      partialAnswer: null, completedCueIds: new Set(['c1']), score: 10,
    });
  });

  it.each([
    // Unversioned choices included the skipped intro "Oh" at 0 and "gather" at 1.
    { quizVersion: undefined, disabledOptions: [0, 1] },
    // Version 2 skipped the intro but padded the question to four choices.
    { quizVersion: 2, disabledOptions: [3] },
  ])('moves rejected choices with their words from quiz version $quizVersion', ({ quizVersion, disabledOptions }) => {
    const project = projectWithLyrics('Oh oh oh', 'rain clouds gather');

    openLesson(project, {
      projectId: project.id, mode: 'multiple-choice', difficulty: 'expert',
      currentTimeMs: 9000, activeCueIndex: 1, score: 6, totalAttempts: 6, correctAnswers: 4,
      completedCueIds: ['c1'], updatedAt: '',
      quizVersion, partialAnswer: { cueId: 'c2', activeBlankIndex: 1, disabledOptions },
    });
    const { partialAnswer, exerciseSeed } = useLearningStore.getState();
    expect(partialAnswer).toMatchObject({ cueId: 'c2', activeBlankIndex: 1 });
    const cues = prepareQuizCues(project.tracks[0].cues, project.title, 'en');
    const active = generateMultipleChoiceQuestion(cues[0], cues, 'expert', exerciseSeed, 'en')!.items[1];
    expect(active.targetWord).toBe('clouds');
    expect(active.options).toHaveLength(3);
    expect(partialAnswer!.disabledOptions.map(index => active.options[index])).toEqual(['gather']);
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

  const backup = JSON.parse(exportProjectToJson(dummyProject));
  it.each([
    ['{', 'This file contains incomplete or invalid JSON.'],
    ['{}', 'LTL could not recognize this backup.'],
    [JSON.stringify({ ...backup, progress: {} }), 'LTL could not recognize this backup.'],
    [JSON.stringify({ ...backup, version: 2 }), 'LTL cannot restore this backup version.'],
  ])('explains how to retry an invalid backup (case %#)', (input, reason) => {
    expect(() => importProjectFromJson(input)).toThrow(new Error(
      reason + ' Use Download Project in an LTL lesson, then select the .json file in Restore Backup.',
    ));
  });
});
