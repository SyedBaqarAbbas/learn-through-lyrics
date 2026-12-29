import { expect, it, vi } from 'vitest';
import { getProgress } from '../features/persistence/db';
import { homeLibrary } from '../features/persistence/home';
import { parseCsv } from '../features/transcripts/subtitleParser';
import type { VideoProject } from '../types/transcript';
import { lineCount, tvExercise } from './home';
import { newRound, points, questionIndex, restoreRounds, type TvProgress } from './round';

vi.mock('../features/persistence/db', () => ({ getProgress: vi.fn() }));

const cues = parseCsv('Start,Duration,Text\n0,5,hammer\n5,5,wrench');
const project: VideoProject = {
  id: 'tools', title: 'Workshop', youtubeVideoId: '', youtubeUrl: '', createdAt: '', updatedAt: '',
  tracks: [{ id: 'tools', languageName: 'English', languageCode: 'en', filename: 'tools.csv', format: 'csv', cues }],
};
const complete = {
  ...newRound(), completedCueIds: cues.map(c => c.id), score: 18, totalAttempts: 3, correctAnswers: 2,
  mistakes: [{ cueId: cues[0].id, cueText: 'hammer', wordIndex: 0, targetWord: 'hammer', incorrectOptions: ['wrench'] }],
  drill: { index: 1, total: 1, active: false, rejected: [], solved: false, textOnly: true },
};
const partial = { ...newRound(), completedCueIds: [cues[0].id], activeId: cues[1].id, score: 10, totalAttempts: 1, correctAnswers: 1 };
const saved: TvProgress = {
  projectId: project.id, mode: 'multiple-choice', difficulty: 'beginner', activeCueIndex: 1,
  currentTimeMs: 5000, score: 18, totalAttempts: 3, correctAnswers: 2, completedCueIds: complete.completedCueIds, updatedAt: '',
};

it.each([
  ['multiple-choice', 'typing', 'Type'],
  ['typing', 'multiple-choice', 'Quiz'],
] as const)('continues question two after revisiting completed %s results', async (mode, other, label) => {
  const rounds = structuredClone({ 'multiple-choice': complete, typing: complete, [other]: partial });
  const progress = { ...saved, rounds, mode };
  vi.mocked(getProgress).mockResolvedValueOnce(progress);
  const library = await homeLibrary([project], tvExercise);
  expect(library.resume).toBe(project);
  expect(library.statuses.get(project.id)?.text).toBe(`${label} · Question 2 of 2 · Blank 1 · 0 to review`);
  const selected = tvExercise(project, progress)!.mode;
  expect(selected).toBe(other);
  const restored = restoreRounds(progress, cues, project);
  expect(questionIndex(restored[selected], cues)).toBe(1);
  expect(points(restored[selected])).toBe(10);
  expect(restored[mode]).toEqual(complete);
});

it('keeps completed results when the other mode is untouched or also complete', () => {
  for (const typing of [newRound(), complete]) {
    const rounds = { 'multiple-choice': complete, typing };
    expect(tvExercise(project, { ...saved, rounds })?.text).toBe('Quiz · Complete · 2 of 2 · 0 to review');
  }
});

it('prefers the last viewed attempt while both modes are unfinished', () => {
  const rounds = { 'multiple-choice': partial, typing: { ...newRound(), activeId: cues[0].id, draft: 'ham' } };
  expect(tvExercise(project, { ...saved, rounds })?.mode).toBe('multiple-choice');
  expect(tvExercise(project, { ...saved, rounds, mode: 'typing' })?.mode).toBe('typing');
});

it('labels a single imported line in both the transfer preview and shelf', () => {
  expect(lineCount(1)).toBe('1 line');
  expect(lineCount(2)).toBe('2 lines');
});
