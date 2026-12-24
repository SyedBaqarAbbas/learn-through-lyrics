import { describe, it, expect, vi } from 'vitest';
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

  it('keeps saved whitespace targets until restart, then persists script detection', () => {
    const project = structuredClone(dummyProject);
    const track = project.tracks[0];
    track.languageCode = 'und';
    track.cues[0].text = '今天阳光很好 next';
    openLesson(project);
    const partialAnswer = { cueId: 'c1', activeBlankIndex: 1, disabledOptions: [], draft: 'ne' };
    openLesson(project, { ...captureProgress()!, mode: 'typing', difficulty: 'expert', partialAnswer,
      quizVersion: 4, autoSegment: undefined });
    function targets() {
      const { autoSegment, preferUnique } = useLearningStore.getState();
      const cues = prepareQuizCues(track.cues, project.title, track.languageCode, { autoSegment, preferUnique });
      return generateMultipleChoiceQuestion(cues[0], cues, 'expert', 1, track.languageCode)!.words;
    }
    expect(targets()).toEqual(['今天阳光很好', 'next']);
    expect(captureProgress()?.partialAnswer).toMatchObject(partialAnswer);
    useLearningStore.getState().resetProgress();
    openLesson(project, captureProgress());
    expect(targets()[0]).toBe('今天');
  });

  it('keeps old drafts on their original target and uses unique targets after restart', () => {
    const project = structuredClone(dummyProject);
    project.tracks[0].cues[0].text = 'Verde verde mesa';
    openLesson(project);
    const saved = { ...captureProgress()!, exerciseSeed: 12345, preferUnique: undefined,
      partialAnswer: { cueId: 'c1', activeBlankIndex: 0, disabledOptions: [], draft: 'Ver' } };
    function question() {
      const { autoSegment, preferUnique, exerciseSeed } = useLearningStore.getState();
      const cues = prepareQuizCues(project.tracks[0].cues, project.title, 'en', { autoSegment, preferUnique });
      return generateMultipleChoiceQuestion(cues[0], cues, 'intermediate', exerciseSeed);
    }
    openLesson(project, saved);
    expect(question()?.maskedText).toBe('____ ____ mesa');
    openLesson(project, captureProgress());
    expect(question()?.targetWord).toBe('Verde');
    expect(useLearningStore.getState().partialAnswer?.draft).toBe('Ver');
    useLearningStore.getState().resetProgress();
    expect(question()?.targetWord).toBe('mesa');
  });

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
    expect(webExercise(dummyProject, captureProgress()!)?.text).toContain(
      'Mixed practice · Multiple Choice and Typing · Assisted · Complete',
    );
  });

  function projectWithLyrics(...lyrics: string[]): VideoProject {
    const cues = lyrics.map((text, index) => ({
      id: `c${index + 1}`, index, startMs: index * 6000, endMs: (index + 1) * 6000,
      text, normalizedText: text.toLowerCase(),
    }));
    return { ...dummyProject, tracks: [{ ...dummyProject.tracks[0], cues }] };
  }

  it('starts fresh lessons with one gap and restores an explicit Intermediate attempt', () => {
    const line = 'Visitors should leave their coats beside the front desk before entering today';
    const project = projectWithLyrics(line, 'Welcome');
    const cues = prepareQuizCues(project.tracks[0].cues);
    function question() {
      const { difficulty, exerciseSeed } = useLearningStore.getState();
      return generateMultipleChoiceQuestion(cues[0], cues, difficulty, exerciseSeed)!;
    }

    openLesson(project);
    expect(question().items).toHaveLength(1);
    const store = useLearningStore.getState();
    store.setMode('typing');
    store.setDifficulty('intermediate');
    const chosen = question();
    expect(chosen.items).toHaveLength(3);
    store.setPartialAnswer({ cueId: 'c1', activeBlankIndex: 1, disabledOptions: [], draft: 'draft' });
    const saved = captureProgress();
    openLesson({ ...project, id: 'fresh' });
    expect(useLearningStore.getState().difficulty).toBe('beginner');
    openLesson(project, saved);
    expect(question()).toEqual(chosen);
    expect(useLearningStore.getState().partialAnswer).toEqual(saved!.partialAnswer);
  });

  it('limits only the opening Beginner question and preserves older multi-gap drafts', () => {
    const line = 'Please return all borrowed equipment to the front office before leaving campus for the long weekend after your final class';
    const project = projectWithLyrics(line, 'Welcome', line);
    openLesson(project);
    useLearningStore.getState().setMode('typing');
    const saved = captureProgress()!;
    const backup = importProjectFromJson(exportProjectToJson(project, saved));
    openLesson(backup.project, backup.progress);
    const { autoSegment, preferUnique, singleGapStart, exerciseSeed } = useLearningStore.getState();
    const cues = prepareQuizCues(project.tracks[0].cues, project.title, 'en', { autoSegment, preferUnique, singleGapStart });
    expect(cues.map(cue => cue.text)).toEqual([line, 'Welcome', line]);
    expect(cues.map(cue => generateMultipleChoiceQuestion(cue, cues, 'beginner', exerciseSeed)?.items.length))
      .toEqual([1, 1, 2]);

    const partialAnswer = { cueId: 'c1', activeBlankIndex: 1, disabledOptions: [], draft: 'ret' };
    openLesson(project, { ...saved, singleGapStart: undefined, partialAnswer });
    expect(useLearningStore.getState()).toMatchObject({ singleGapStart: false, partialAnswer });
  });

  it('varies fresh offline questions and restores the exact interrupted attempt', () => {
    const project = { ...projectWithLyrics('Garden tools need care', 'Metal forks stay dry'),
      youtubeVideoId: '', youtubeUrl: '', title: 'Notes' };
    const cues = prepareQuizCues(project.tracks[0].cues);
    const question = (index = 0) => generateMultipleChoiceQuestion(cues[index], cues, 'intermediate',
      useLearningStore.getState().exerciseSeed)!;
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.8);
    try {
      openLesson(project);
      const store = useLearningStore.getState();
      store.setMode('multiple-choice');
      const first = question();
      expect(question(1).targetWordIndex).not.toBe(first.targetWordIndex);
      random.mockReturnValue(0.1);
      store.resetProgress();
      const replay = question();
      expect(replay.targetWordIndex).not.toBe(first.targetWordIndex);
      expect(replay.correctOptionIndex).not.toBe(first.correctOptionIndex);
      const distractors = (q: typeof first) => q.options.filter(word => word !== q.targetWord).sort();
      expect(distractors(replay)).not.toEqual(distractors(first));

      const rejected = (replay.correctOptionIndex + 1) % replay.options.length;
      const partial = { cueId: replay.cueId, activeBlankIndex: 0, disabledOptions: [rejected] };
      store.setPartialAnswer(partial);
      const backup = importProjectFromJson(exportProjectToJson(project, captureProgress()));
      random.mockReturnValue(0.6);
      openLesson(backup.project, backup.progress);
      expect(question()).toEqual(replay);
      expect(useLearningStore.getState().partialAnswer).toEqual(partial);
    } finally {
      random.mockRestore();
    }
  });

  it('restores pre-seed layouts independently of the last open lesson', () => {
    const project = projectWithLyrics('Garden tools need care');
    const cues = prepareQuizCues(project.tracks[0].cues);
    const original = generateMultipleChoiceQuestion(cues[0], cues, 'intermediate', 12345)!;
    openLesson(project);
    const saved = captureProgress()!;
    delete saved.exerciseSeed;
    useLearningStore.setState({ exerciseSeed: 67890 });
    openLesson(project, saved);
    expect(generateMultipleChoiceQuestion(cues[0], cues, 'intermediate',
      useLearningStore.getState().exerciseSeed)).toEqual(original);
  });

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
    expect(webExercise(project, original)?.unfinished).toBe(false);
    const status = (completed: number, active: boolean) =>
      webExercise(project, { ...original, review: { completed, active } });
    expect(status(0, true)?.unfinished).toBe(true);
    expect(status(1, false)?.unfinished).toBe(false);
    expect(status(2, true)?.unfinished).toBe(false);
    expect(status(3, true)?.unfinished).toBe(false);
    const stale = { ...original, review: { completed: 3, active: true } };
    expect(webExercise(project, stale)?.text).toContain('2 to review');
    openLesson(project, stale);
    expect(useLearningStore.getState().review).toBeNull();

    store.setReview({ completed: 1, active: true });
    const backup = importProjectFromJson(exportProjectToJson(project, captureProgress()));
    expect(webExercise(project, backup.progress!)).toEqual({
      unfinished: true, text: 'Typed review · Missed word 2 of 2 · 1 to review',
    });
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
    // Unversioned choices included the opening "Oh" at 0 and "gather" at 1.
    { quizVersion: undefined, disabledOptions: [0, 1], rejected: ['Oh', 'gather'] },
    // Version 2 skipped the intro but padded the question to four choices.
    { quizVersion: 2, disabledOptions: [3], rejected: ['gather'] },
  ])('moves rejected choices with their words from quiz version $quizVersion', ({ quizVersion, disabledOptions, rejected }) => {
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
    const active = generateMultipleChoiceQuestion(cues[1], cues, 'expert', exerciseSeed, 'en')!.items[1];
    expect(active.targetWord).toBe('clouds');
    expect(active.options).toHaveLength(4);
    expect(partialAnswer!.disabledOptions.map(index => active.options[index])).toEqual(rejected);
  });

  function shortLines() {
    const project = projectWithLyrics('rain falls', 'clouds gather', 'wind blows', 'sun shines');
    project.tracks[0].cues.forEach((cue, i) => {
      cue.startMs = i * 3000;
      cue.endMs = cue.startMs + 3000;
    });
    return project;
  }

  it.each([undefined, 2, 3])('translates grouped progress without changing its score or guesses (v%s)', quizVersion => {
    const project = shortLines();
    const attempt = {
      projectId: project.id, mode: 'typing', difficulty: 'expert', quizVersion, currentTimeMs: 9200,
      activeCueIndex: 3, updatedAt: '', score: 8, totalAttempts: 8, correctAnswers: 7,
      completedCueIds: ['c1+c2'], exerciseLockedCueId: 'c3+c4',
      partialAnswer: { cueId: 'c3+c4', activeBlankIndex: 3, disabledOptions: [], draft: 'shi', hinted: true },
      mistakes: [{ targetWord: 'rain', cueText: 'rain falls clouds gather', incorrectOptions: ['wind'] }],
    };
    const backup = importProjectFromJson(exportProjectToJson(project, attempt));
    expect(webExercise(project, backup.progress!)?.text).toBe('Typing · Question 4 of 4 · Blank 2 · 1 to review');
    openLesson(project, backup.progress);
    const migrated = captureProgress()!;
    expect(migrated).toMatchObject({
      quizVersion: 4, completedCueIds: ['c1', 'c2', 'c3'], exerciseLockedCueId: 'c4',
      score: 8, totalAttempts: 8, correctAnswers: 7, currentTimeMs: 9200,
      mistakes: [{ ...attempt.mistakes[0], cueText: 'rain falls' }],
      partialAnswer: { cueId: 'c4', activeBlankIndex: 1, draft: 'shi', hinted: true },
    });
    openLesson(project, migrated);
    expect(captureProgress()).toEqual({ ...migrated, updatedAt: expect.any(String) });
    useLearningStore.getState().resetProgress();
    expect(webExercise(project, captureProgress()!)?.text).toContain('Question 1 of 4');
  });

  it('preserves finished grouped attempts and their review even with custom line IDs', () => {
    const project = shortLines();
    project.tracks[0].cues[0].id = 'a+b';
    const saved = {
      projectId: project.id, mode: 'typing', difficulty: 'beginner', quizVersion: 3, currentTimeMs: 11900,
      activeCueIndex: 3, updatedAt: '', score: 18, totalAttempts: 3, correctAnswers: 2,
      completedCueIds: ['a+b+c2', 'c3+c4'], review: { completed: 1, active: false },
      mistakes: [{ targetWord: 'rain', cueText: 'rain falls clouds gather', incorrectOptions: ['wind'] }],
    };
    expect(webExercise(project, saved)?.text).toBe('Typing · Complete · 4 of 4 · 0 to review');
    openLesson(project, saved);
    expect(captureProgress()).toMatchObject({
      completedCueIds: ['a+b', 'c2', 'c3', 'c4'], review: saved.review, score: 18,
    });
  });

  it('recovers a uniquely identified old group even if its source IDs repeat', () => {
    const project = shortLines();
    project.tracks[0].cues[1].id = 'c1';
    openLesson(project, {
      projectId: project.id, mode: 'typing', difficulty: 'beginner', quizVersion: 3, currentTimeMs: 6100,
      activeCueIndex: 2, updatedAt: '', score: 10, totalAttempts: 1, correctAnswers: 1, completedCueIds: ['c1+c1'],
    });
    expect(captureProgress()).toMatchObject({
      completedCueIds: ['c1', 'question-1'], exerciseLockedCueId: 'c3', score: 10,
    });
  });

  it('locates missed words for replay without guessing when two lines share the same word', () => {
    const project = shortLines();
    project.tracks[0].cues[1].text = 'Rain stops.';
    const saved = {
      projectId: project.id, mode: 'typing', difficulty: 'expert', quizVersion: 3, currentTimeMs: 11900,
      activeCueIndex: 3, updatedAt: '', score: 68, totalAttempts: 10, correctAnswers: 8,
      completedCueIds: ['c1+c2', 'c3+c4'], review: { completed: 1, active: true },
      mistakes: [
        { targetWord: 'rain', cueText: 'rain falls Rain stops.', incorrectOptions: ['wind'] },
        { targetWord: 'stops', cueText: 'rain falls Rain stops.', incorrectOptions: ['starts', 'stopped'] },
      ],
    };
    expect(webExercise(project, saved)).toEqual({
      unfinished: true, text: 'Typed review · Missed word 2 of 2 · 1 to review',
    });
    openLesson(project, saved);
    expect(captureProgress()).toMatchObject({
      mistakes: [saved.mistakes[0], { ...saved.mistakes[1], cueText: 'Rain stops.' }],
      score: saved.score, review: saved.review,
    });
  });

  it('only skips a legacy intro for a previous attempt and never for a fresh quiz', () => {
    const project = projectWithLyrics('Oh', 'rain clouds gather', 'sun shines');
    const saved = {
      projectId: project.id, mode: 'typing', difficulty: 'intermediate', quizVersion: 3, currentTimeMs: 11900,
      activeCueIndex: 1, updatedAt: '', score: 10, totalAttempts: 1, correctAnswers: 1, completedCueIds: ['c2'],
    };
    openLesson(project, saved);
    expect(captureProgress()).toMatchObject({ completedCueIds: ['c1', 'c2'], score: 10 });
    const fresh = { ...saved, score: 0, totalAttempts: 0, correctAnswers: 0, completedCueIds: [] };
    openLesson(project, fresh);
    expect(captureProgress()).toMatchObject({ completedCueIds: [], score: 0 });
    openLesson(project, { ...fresh, exerciseLockedCueId: 'c2' });
    expect(captureProgress()).toMatchObject({ completedCueIds: ['c1'], exerciseLockedCueId: 'c2', score: 0 });
    useLearningStore.getState().resetProgress();
    expect(webExercise(project, captureProgress()!)?.text).toContain('Question 1 of 3');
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
