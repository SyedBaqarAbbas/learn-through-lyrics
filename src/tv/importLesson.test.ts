import { practiceLines } from '../features/exercises/exerciseGenerator';
import { points, questionIndex, restoreRounds, submit } from './round';
import { describe, expect, it } from 'vitest';
import { exportProjectToJson } from '../features/persistence/db';
import { importLesson } from './importLesson';
import { lessonIdentity } from '../features/persistence/home';
import { starter } from './starter';

const video = 'abcdefghijk';
const upload = { filename: 'Demo.csv', text: 'Start,Duration,Text\n0,4,Hello world', url: video, title: '' };

describe('TV lesson transfer', () => {
  it('normalizes links and builds a timed track', () => {
    const { project: lesson } = importLesson(JSON.stringify({ ...upload, url: 'https://youtu.be/' + video }));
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
    const { project: lesson } = importLesson(JSON.stringify({ ...upload, filename: 'clip.vtt', text,
      title: 'Puerto', language: ' Spanish ' }));
    expect(lesson.tracks[0].cues).toHaveLength(3);
    expect(lessonIdentity(lesson)).toMatchObject({ title: 'Puerto', language: 'Spanish' });
    const { project: restored } = importLesson(JSON.stringify({ ...upload, filename: 'backup.json',
      title: 'Ignored', language: 'French', text: exportProjectToJson(lesson) }));
    expect(restored.title).toBe('Puerto');
    expect(restored.tracks).toEqual(lesson.tracks);
  });

  it('falls back to filename and unknown language for older unnamed tracks', () => {
    const { project: lesson } = importLesson(JSON.stringify(upload));
    lesson.title = `YouTube Video (${video})`;
    expect(lessonIdentity(lesson)).toEqual({ title: 'Demo.csv', language: 'Language unknown' });
  });

  it('uses a fresh local ID even when the JSON claims the starter ID', () => {
    const text = exportProjectToJson({ ...starter, youtubeVideoId: video });
    const { project: lesson } = importLesson(JSON.stringify({ ...upload, filename: 'LTL.json', text }));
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

const { project: spanish } = importLesson(JSON.stringify({ ...upload, text: 'Start,Duration,Text\n' +
  ['El parque', 'queda cerca', 'La calle', 'tiene árboles', 'El mercado', 'abre temprano']
    .map((line, i) => [i * 3, 3, line].join(',')).join('\n') }));
spanish.tracks[0].languageCode = 'es';
const ids = spanish.tracks[0].cues.map(c => c.id);
const attempt = {
  mode: 'typing', difficulty: 'beginner', activeCueIndex: 4, currentTimeMs: 13000, quizVersion: 2,
  partialAnswer: { cueId: ids.slice(4).join('+'), activeBlankIndex: 0, disabledOptions: [], hinted: true, draft: 'mer' },
  completedCueIds: [ids.slice(0, 2).join('+'), ids.slice(2, 4).join('+')],
  score: 14, correctAnswers: 2, totalAttempts: 5,
  mistakes: ['parque', 'calle'].map(targetWord => ({ targetWord, cueText: 'La calle', incorrectOptions: ['casa'] })),
};
function transfer(progress: unknown) {
  const text = JSON.stringify({ ...JSON.parse(exportProjectToJson(spanish)), progress });
  return importLesson(JSON.stringify({ ...upload, filename: 'city.json', text }));
}

it.each([2, 3])('translates the third grouped Type question into its first individual line for version %i', quizVersion => {
  const preview = transfer({ ...attempt, quizVersion });
  expect(preview.message).toContain('Type · Question 5 of 6 · Blank 1 · 2 to review · 14 points');
});

it('reopens the imported round under a new ID without changing the other mode', () => {
  const { project, progress } = transfer(attempt);
  expect(project.id).not.toBe(spanish.id);
  expect(progress).toMatchObject({ projectId: project.id, mode: 'typing', currentTimeMs: 12000 });
  const cues = practiceLines(project.tracks[0].cues);
  const rounds = restoreRounds(JSON.parse(JSON.stringify(progress)), cues);
  expect(questionIndex(rounds.typing, cues)).toBe(4);
  expect(points(rounds.typing)).toBe(14);
  expect(rounds.typing.draft).toBe('mer');
  expect(rounds['multiple-choice'].draft).toBeUndefined();
  expect(rounds.typing.hinted).toBe(true);
  expect(rounds.typing.assisted).toBe(true);
  const solved = submit(rounds.typing, cues, 4, {
    value: 'mercado', target: 'mercado', wordIndex: 1, correct: true, last: true,
  });
  expect(solved.hinted).toBe(false);
  expect(points(solved)).toBe(24);
  expect(rounds.typing.mistakes).toEqual(attempt.mistakes);
  expect(points(rounds['multiple-choice'])).toBe(0);
  expect(questionIndex(rounds['multiple-choice'], cues)).toBe(0);
});

it('keeps a partial Quiz blank with web word selection', () => {
  const cueId = ids.slice(4).join('+');
  const { progress } = transfer({ ...attempt, mode: 'multiple-choice', submissionMode: 'typing', difficulty: 'expert',
    partialAnswer: { cueId, activeBlankIndex: 2, disabledOptions: [] } });
  expect(progress?.rounds?.['multiple-choice']).toMatchObject({ activeId: ids[5], blank: 0, webLanguage: 'es' });
  const cues = practiceLines(spanish.tracks[0].cues);
  const round = restoreRounds(progress, cues)['multiple-choice'];
  const next = submit(round, cues, 5, {
    originalOptionIndex: 0, value: 'abre', target: 'abre', wordIndex: 0, correct: true, last: false,
  });
  expect(next).toMatchObject({ blank: 1, score: 14, submissionMode: 'mixed' });
});

it('opens a current single-line web attempt at its one-word blank', () => {
  const { progress } = transfer({ ...attempt, quizVersion: 4, singleGapStart: true, exerciseSeed: 67890, completedCueIds: ids.slice(0, 4),
    partialAnswer: { cueId: ids[4], activeBlankIndex: 0, disabledOptions: [], hinted: true, draft: 'mer' } });
  expect(progress).toMatchObject({ quizVersion: 4, activeCueIndex: 4, currentTimeMs: 12000, score: 14,
    rounds: { typing: { seed: 67890, singleGapStart: true, activeId: ids[4], draft: 'mer', hinted: true } } });
});

it('describes plain subtitles and projects without progress as fresh copies', () => {
  for (const preview of [importLesson(JSON.stringify(upload)), transfer(undefined)]) {
    expect(preview.message).toContain('Lesson only. TV will start fresh');
    expect(preview.progress).toBeUndefined();
  }
});

it.each([
  { quizVersion: 99 }, { mode: 'watch' }, { completedCueIds: ['missing'] },
  { totalAttempts: -1 }, { correctAnswers: 6 }, { review: { active: true, completed: 0 } },
  { partialAnswer: { cueId: ids.slice(4).join('+'), activeBlankIndex: 12, disabledOptions: [] } },
])('keeps content but explains a fresh start for incompatible progress %j', change => {
  const preview = transfer({ ...attempt, ...change });
  expect(preview.message).toContain('TV will start fresh');
  expect(preview.message).not.toContain('Lesson only');
  expect(preview.progress).toBeUndefined();
  expect(preview.project.tracks).toEqual(spanish.tracks);
});

it.each([2, 3, 4])('keeps independent quiz settings on version %i transfers', quizVersion => {
  for (const autoSegment of [true, false]) {
    const settings = { autoSegment, preferUnique: !autoSegment };
    const { progress } = transfer({ ...attempt, ...settings, quizVersion,
      ...(quizVersion === 4 ? { completedCueIds: ids.slice(0, 4),
        partialAnswer: { ...attempt.partialAnswer, cueId: ids[4] } } : {}) });
    expect(progress?.rounds?.typing).toMatchObject({ ...settings, hinted: true, draft: 'mer' });
  }
});
