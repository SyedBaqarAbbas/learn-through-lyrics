import { describe, expect, it } from 'vitest';
import { beginDrill, finishQuestion, newRound, points, questionIndex, restoreRounds, reviewTargets, selectDifficulty, submit, submitDrill } from './round';
import type { Answer, TvProgress } from './round';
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
    const hit = { ...answer, value: 'red', target: 'red', wordIndex: 0 };
    const partial = submit(newRound('expert'), lines, 0, { ...hit, last: false });
    const wrong = submit(partial, lines, 0, { ...miss, target: 'blue', wordIndex: 1 });
    const selected = selectDifficulty(selectDifficulty(wrong, 'beginner'), 'intermediate');
    expect(selected).toEqual({ ...wrong, difficulty: 'intermediate', questionDifficulty: 'expert' });
    const rounds = { 'multiple-choice': selected, typing: newRound() };
    const restored = restoreRounds(structuredClone({ ...saved, rounds }), lines);
    expect(restored).toEqual(rounds);
    const second = submit(restored['multiple-choice'], lines, 0,
      { ...hit, value: 'blue', target: 'blue', wordIndex: 1, last: false });
    expect(second.questionDifficulty).toBe('expert');
    const solved = submit(second, lines, 0, { ...hit, value: 'green', target: 'green', wordIndex: 2 });
    const next = finishQuestion(solved, lines);
    expect(next.questionDifficulty).toBeUndefined();
    expect(next).toMatchObject({ difficulty: 'intermediate', blank: 0, mistakes: wrong.mistakes });
    expect(questionIndex(next, lines)).toBe(1);
    expect(points(next)).toBe(28);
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
    expect(points(next)).toBe(8);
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

  it('counts individual blanks and charges each mistake regardless of order', () => {
    let r = submit(newRound(), cues, 0, miss);
    for (let i = 0; i < 4; i++) r = submit(r, cues, 0, { ...answer, wordIndex: i, last: i === 3 });
    expect(r).toMatchObject({ correctAnswers: 4, totalAttempts: 5, solved: true });
    expect(points(r)).toBe(38);
    const one = submit(newRound(), cues, 0, { ...answer, last: false });
    expect(points(submit(one, cues, 0, miss))).toBe(8);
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
    expect(points(result)).toBe(14);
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
    expect(points(finished)).toBe(14);
    expect(beginDrill(finished, 2).drill?.index).toBe(0);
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

  it('restores old totals and resolves simultaneous timestamps by index', () => {
    const lines = cues.map(c => ({ ...c, startMs: 0 }));
    const r = restoreRounds({ ...saved, activeCueIndex: 3, currentTimeMs: 0 }, lines)['multiple-choice'];
    expect(questionIndex(r, lines)).toBe(3);
    expect(points(r)).toBe(10);
    expect(questionIndex(finishQuestion(submit(r, lines, 3, answer), lines), lines)).toBe(1);
  });

  it('retains completed pieces of a legacy merged question', () => {
    const old = { ...saved, mode: 'typing', completedCueIds: [cues.slice(0, 2).map(c => c.id).join('+')] };
    const result = restoreRounds(old, cues);
    expect(questionIndex(result.typing, cues)).toBe(2);
    expect(result['multiple-choice']).toEqual(newRound());
  });
});
