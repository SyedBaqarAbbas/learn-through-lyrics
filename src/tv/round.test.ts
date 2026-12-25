import { describe, expect, it } from 'vitest';
import {
  beginDrill, finishQuestion, newRound, points, practiceTextFromWatch, questionIndex, restoreRounds,
  revealAnswer, revealStatus, reviewTargets, selectDifficulty, submit, submitDrill,
} from './round';
import type { Answer, Round, TvProgress } from './round';
import { practiceLines } from '../features/exercises/exerciseGenerator';
import { tvExercise } from './home';
import { starter } from './starter';

const cues = starter.tracks[0].cues;
const answer: Answer = { value: 'train', target: 'train', wordIndex: 4, correct: true, last: true };
const miss = { ...answer, value: 'car', correct: false };
const saved: TvProgress = { projectId: 'test', mode: 'multiple-choice', difficulty: 'expert',
  score: 10, totalAttempts: 2, correctAnswers: 1, activeCueIndex: 1, currentTimeMs: cues[1].startMs,
  completedCueIds: [cues[0].id], updatedAt: '' };

describe('TV quiz rounds', () => {
  it('keeps a partial question through level changes and relaunch until its last blank', () => {
    const lines = ['red blue green', 'north south'].map((text, i) => ({ ...cues[i], text }));
    const hit = { ...answer, value: 'red', target: 'red', wordIndex: 0, targets: [0, 1, 2] };
    const partial = submit(newRound('expert'), lines, 0, { ...hit, last: false });
    const wrong = submit(partial, lines, 0, { ...miss, target: 'blue', wordIndex: 1, targets: hit.targets });
    const selected = selectDifficulty(selectDifficulty(wrong, 'beginner'), 'intermediate');
    expect(selected).toEqual({ ...wrong, difficulty: 'intermediate', questionDifficulty: 'expert' });
    const rounds = { 'multiple-choice': selected, typing: newRound() };
    const restored = restoreRounds(structuredClone({ ...saved, rounds }), lines);
    expect(restored).toEqual(rounds);
    const second = submit(restored['multiple-choice'], lines, 0,
      { ...hit, value: 'blue', target: 'blue', wordIndex: 1, last: false });
    expect(second.questionDifficulty).toBe('expert');
    expect([points(partial), points(wrong), points(second)]).toEqual([0, 0, 0]);
    const solved = submit(second, lines, 0, { ...hit, value: 'green', target: 'green', wordIndex: 2 });
    const next = finishQuestion(solved, lines);
    expect(next.questionDifficulty).toBeUndefined();
    expect(next.targets).toBeUndefined();
    expect(next).toMatchObject({ difficulty: 'intermediate', blank: 0, mistakes: wrong.mistakes });
    expect(questionIndex(next, lines)).toBe(1);
    expect(next).toMatchObject({ correctAnswers: 3, totalAttempts: 4, completedCueIds: [lines[0].id] });
    expect(points(next)).toBe(10);
  });

  it('keeps a revealed Type word and both guesses when continuing in text mode from Watch', () => {
    const first = submit(newRound(), cues, 0, miss);
    const second = submit(first, cues, 0, { ...miss, value: 'bus' });
    const resumed = practiceTextFromWatch(revealAnswer(second));
    expect(resumed.textOnly).toBe(true);
    expect(revealStatus(resumed)).toBe('revealed');
    const retyped = submit(resumed, cues, 0, answer);
    expect(retyped.mistakes).toMatchObject([{ revealed: true, incorrectOptions: ['car', 'bus'] }]);
    expect(reviewTargets(retyped.mistakes, cues)).toEqual([
      { mistakeIndex: 0, questionIndex: 0, wordIndex: answer.wordIndex },
    ]);
  });

  it('continues an active Quiz drill in text mode from Watch without resetting progress', () => {
    const round = { ...newRound(), correctAnswers: 2, totalAttempts: 4,
      drill: { active: true, index: 1, total: 2, solved: false, rejected: ['folder'], textOnly: false } };
    expect(practiceTextFromWatch(round)).toEqual({
      ...round, textOnly: true, drill: { ...round.drill, textOnly: true },
    });
  });

  it('blocks skipped, duplicate and already solved answers', () => {
    const round = newRound();
    expect(submit(round, cues, 1, answer)).toBe(round);
    const wrong = submit(round, cues, 0, miss);
    expect(finishQuestion(wrong, cues)).toBe(wrong);
    expect(submit(wrong, cues, 0, miss)).toBe(wrong);
    const solved = submit(wrong, cues, 0, answer);
    expect(submit(solved, cues, 0, miss)).toBe(solved);
    const next = finishQuestion(solved, cues);
    expect(submit(next, cues, 0, miss)).toBe(next);
    expect(finishQuestion(next, cues)).toBe(next);
    expect(points(next)).toBe(10);
  });

  it('saves partial blanks, rejected choices and independent Type and Quiz results', () => {
    const rounds = restoreRounds(undefined, cues);
    const partial = submit(newRound('expert'), cues, 0, { ...answer, last: false });
    expect(finishQuestion(partial, cues)).toBe(partial);
    rounds['multiple-choice'] = submit(partial, cues, 0, miss);
    const restored = restoreRounds(structuredClone({ ...saved, rounds }), cues);
    expect(restored.typing).toEqual(newRound());
    expect(restored['multiple-choice']).toMatchObject({ blank: 1, rejected: ['car'], difficulty: 'expert' });
  });

  it('keeps a reveal on just the missed blank through resume, more guesses and retyping', () => {
    const first = submit(newRound('expert'), cues, 0, miss);
    expect(revealAnswer(first)).toBe(first);
    const second = submit(first, cues, 0, { ...miss, value: 'bus' });
    expect(revealStatus(second)).toBe('available');
    const revealed = revealAnswer(second);
    expect(revealed).toMatchObject({ solved: false, blank: 0, correctAnswers: 0, totalAttempts: 2 });
    expect(revealAnswer(revealed)).toBe(revealed);
    expect(second.mistakes[0].revealed).toBeUndefined();

    const rounds = { ...restoreRounds(undefined, cues), typing: revealed };
    const restored = restoreRounds(structuredClone({ ...saved, mode: 'typing', rounds }), cues);
    expect(revealStatus(restored.typing)).toBe('revealed');
    expect(restored['multiple-choice']).toEqual(newRound());
    const retry = submit(restored.typing, cues, 0, { ...miss, value: 'bike' });
    expect(revealStatus(retry)).toBe('revealed');
    const next = submit(retry, cues, 0, { ...answer, last: false });
    expect(next).toMatchObject({ blank: 1, correctAnswers: 1, totalAttempts: 4,
      mistakes: [{ targetWord: 'train', incorrectOptions: ['car', 'bus', 'bike'], revealed: true }] });
    expect(points(next)).toBe(0);
    expect(revealStatus(next)).toBeUndefined();
    const wrong = submit(next, cues, 0, { ...miss, wordIndex: 5, target: 'to' });
    expect(wrong.mistakes[1].revealed).toBeUndefined();
    expect(revealStatus(wrong)).toBeUndefined();
  });

  it('counts individual submissions but awards points only for a completed question', () => {
    let r = submit(newRound(), cues, 0, miss);
    for (let i = 0; i < 4; i++) r = submit(r, cues, 0, { ...answer, wordIndex: i, last: i === 3 });
    expect(r).toMatchObject({ correctAnswers: 4, totalAttempts: 5, solved: true });
    expect(points(r)).toBe(10);
    const one = submit(newRound(), cues, 0, { ...answer, last: false });
    expect(points(submit(one, cues, 0, miss))).toBe(0);
  });

  it('groups guesses by occurrence even on identical choruses', () => {
    const repeated = [cues[0], { ...cues[0], id: 'repeat' }];
    const first = submit(submit(newRound(), repeated, 0, miss), repeated, 0, { ...miss, value: 'bus' });
    const next = finishQuestion(submit(first, repeated, 0, answer), repeated);
    const last = submit(next, repeated, 1, miss);
    expect(last.mistakes.map(m => m.incorrectOptions)).toEqual([['car', 'bus'], ['car']]);
    expect(questionIndex(finishQuestion(submit(last, repeated, 1, answer), repeated), repeated)).toBe(-1);
  });

  it('saves retries separately and advances only the missed word, even within a single question', () => {
    const lines = [cues[0]];
    const train = { ...answer, last: false };
    const sea = { ...answer, target: 'sea', value: 'sea', wordIndex: 7 };
    let round = newRound('expert');
    for (const attempt of [miss, { ...miss, value: 'bus' }, train, { ...sea, value: 'sky', correct: false }, sea]) {
      round = submit(round, lines, 0, attempt);
    }
    const result = finishQuestion(round, lines);
    expect(reviewTargets(result.mistakes, lines).map(t => t.wordIndex)).toEqual([4, 7]);
    expect(points(result)).toBe(10);
    const retry = submitDrill(beginDrill(result, 2), miss);
    expect(submitDrill(retry, miss)).toBe(retry);
    expect(finishQuestion(retry, lines)).toBe(retry);
    expect(retry.drill).toMatchObject({ index: 0, rejected: ['car'] });
    const rounds = { 'multiple-choice': submitDrill(retry, train), typing: newRound() };
    const resumed = restoreRounds(structuredClone({ ...saved, rounds }), lines)['multiple-choice'];
    expect(resumed.drill).toMatchObject({ index: 1, rejected: [], solved: false });
    const finished = finishQuestion(submitDrill(resumed, sea), lines);
    expect(finished.drill).toMatchObject({ index: 2, active: false });
    expect(finished).toMatchObject(result);
    expect(points(finished)).toBe(10);
    expect(beginDrill(finished, 2).drill?.index).toBe(0);
  });

  it('keeps reveals during a retry drill separate from the original mistakes', () => {
    const original = submit(newRound(), cues, 0, miss);
    const first = submitDrill(beginDrill(original, 2), miss);
    const second = submitDrill(first, { ...miss, value: 'bus' });
    expect(revealStatus(second)).toBe('available');
    const revealed = revealAnswer(second);
    expect(revealStatus(revealed)).toBe('revealed');
    expect(revealed.mistakes).toBe(original.mistakes);
    expect(revealed.mistakes[0].revealed).toBeUndefined();
    const next = finishQuestion(submitDrill(revealed, answer), cues);
    expect(next.drill?.index).toBe(1);
    expect(revealStatus(next)).toBeUndefined();
    expect(next.drill?.revealed).toBeFalsy();
  });

  it('uses exact occurrences for replay and skips ambiguous or missing legacy phrases', () => {
    const lines = [cues[0], { ...cues[0], id: 'repeat' }, cues[1]];
    const old = { targetWord: 'train', cueText: lines[0].text, incorrectOptions: ['car'] };
    const round = { ...newRound(), mistakes: [
      { ...old, cueId: 'repeat', wordIndex: 4 }, old, { ...old, cueText: 'another line' },
      { ...old, targetWord: 'pink', cueText: lines[2].text },
    ] };
    expect(reviewTargets(round.mistakes, lines)).toEqual([
      { mistakeIndex: 0, questionIndex: 1, wordIndex: 4 },
      { mistakeIndex: 3, questionIndex: 2, wordIndex: 3 },
    ]);
  });

  it('resumes after a solved question when leaving before the clip ends', () => {
    const rounds = restoreRounds(undefined, cues);
    rounds.typing = submit(rounds.typing, cues, 0, answer);
    const restored = restoreRounds({ ...saved, mode: 'typing', rounds }, cues);
    expect(questionIndex(restored.typing, cues)).toBe(1);
    expect(questionIndex(restored['multiple-choice'], cues)).toBe(0);
  });

  it('keeps the original per-mode score and history when continuing an older save', () => {
    const old = { ...newRound(), score: undefined, correctAnswers: 1, totalAttempts: 2,
      completedCueIds: [cues[0].id], mistakes: [
        { cueText: cues[0].text, targetWord: answer.target, incorrectOptions: [miss.value] },
      ] };
    const rounds = { 'multiple-choice': old, typing: newRound() };
    const restored = restoreRounds({ ...saved, rounds }, cues)['multiple-choice'];
    expect(points(restored)).toBe(8);
    const next = submit(restored, cues, 1, answer);
    expect(points(next)).toBe(18);
    expect(next.mistakes).toEqual(old.mistakes);
    expect(next.totalAttempts).toBe(3);
    expect(points(old)).toBe(8);
  });

  it('restores old totals and resolves simultaneous timestamps by index', () => {
    const lines = cues.map(c => ({ ...c, startMs: 0 }));
    const r = restoreRounds({ ...saved, activeCueIndex: 3, currentTimeMs: 0 }, lines)['multiple-choice'];
    expect(questionIndex(r, lines)).toBe(3);
    expect(points(r)).toBe(10);
    expect(questionIndex(finishQuestion(submit(r, lines, 3, answer), lines), lines)).toBe(1);
  });

  it('translates old TV completion, Expert drafts and missed words to individual captions once', () => {
    const lines = ['one', 'two', 'rain', 'snow clouds'].map((text, index) => ({
      ...cues[index], id: String(index), text, startMs: index * 3000, endMs: (index + 1) * 3000,
    }));
    const project = { ...starter, youtubeVideoId: 'abcdefghijk', tracks: [{ ...starter.tracks[0], cues: lines }] };
    const typing = { ...newRound('expert'), activeId: '2+3', blank: 2, targets: [0, 1, 2],
      completedCueIds: ['0+1'], draft: 'cl', rejected: ['night'], score: 8, mistakes: [
        { cueId: '2+3', cueText: 'rain snow clouds', targetWord: 'clouds', wordIndex: 2, incorrectOptions: ['night'] },
      ] };
    const quiz = { ...newRound(), activeId: '0+1', solved: true };
    const rounds = restoreRounds({ ...saved, rounds: { typing, 'multiple-choice': quiz } }, lines, project);
    expect(rounds.typing).toMatchObject({ score: 8, completedCueIds: ['0', '1', '2'], activeId: '3', blank: 1,
      draft: 'cl', rejected: ['night'], targets: undefined });
    expect(reviewTargets(rounds.typing.mistakes, lines)).toEqual([{ mistakeIndex: 0, questionIndex: 3, wordIndex: 1 }]);
    expect(rounds['multiple-choice']).toMatchObject({ completedCueIds: ['0', '1'], activeId: '2', blank: 0 });
    expect(restoreRounds({ ...saved, rounds, quizVersion: 4 }, lines, project)).toEqual(rounds);
  });

  it('counts a legacy correction on Home until it has been practiced', () => {
    const track = [{ ...cues[0], text: '今天 ， 阳光' }];
    const project = { ...starter, tracks: [{ ...starter.tracks[0], cues: track }] };
    const quiz = { ...newRound(), autoSegment: false, completedCueIds: [track[0].id], mistakes: [
      { cueId: track[0].id, cueText: '今天 阳光', wordIndex: 0, targetWord: '今天', incorrectOptions: ['昨天'] },
    ] };
    const status = (round: Round) => tvExercise(project, {
      ...saved, quizVersion: 4, rounds: { 'multiple-choice': round, typing: newRound() },
    });
    expect(status(quiz)?.text).toBe('Quiz · Complete · 1 of 1 · 1 to review');
    const drill = beginDrill(quiz, 1).drill!;
    expect(status({ ...quiz, drill: { ...drill, index: 1, active: false } })?.text).toContain('0 to review');
  });

  it('counts legacy words across standalone punctuation when restoring merged Expert rounds', () => {
    const track = ['今天 ， 阳光', '明天 很好'].map((text, i) => ({
      ...cues[i], id: String(i), text, startMs: i * 3000, endMs: (i + 1) * 3000,
    }));
    const project = { ...starter, youtubeVideoId: 'abcdefghijk', tracks: [{ ...starter.tracks[0], cues: track }] };
    const quiz = { ...newRound('expert'), autoSegment: undefined, activeId: '0+1', blank: 2,
      targets: [0, 1, 2, 3], mistakes: [
        { cueId: '0+1', cueText: '今天 阳光 明天 很好', targetWord: '明天', wordIndex: 2, incorrectOptions: ['今天'] },
      ] };
    const rounds = restoreRounds({ ...saved, rounds: { 'multiple-choice': quiz, typing: { ...quiz, draft: '明' } } },
      practiceLines(track), project);
    for (const round of Object.values(rounds)) {
      expect(round).toMatchObject({ completedCueIds: ['0'], activeId: '1', blank: 0, targets: undefined });
      expect(reviewTargets(round.mistakes, practiceLines(track, false), undefined, false))
        .toEqual([{ mistakeIndex: 0, questionIndex: 1, wordIndex: 0 }]);
    }
    expect(rounds.typing.draft).toBe('明');
  });

  it('retains completed pieces of a legacy merged question', () => {
    const old = { ...saved, mode: 'typing', completedCueIds: [cues.slice(0, 2).map(c => c.id).join('+')] };
    const result = restoreRounds(old, cues);
    expect(questionIndex(result.typing, cues)).toBe(2);
    expect(result['multiple-choice']).toEqual(newRound());
  });
});
