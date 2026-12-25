import { expect, it } from 'vitest';
import { useLearningStore } from '../stores/useLearningStore';
import { finishQuestion, newRound, points, submit } from './round';

const cues = ['Aprendo', 'Leo'].map((text, index) => ({
  id: String(index), index, text, normalizedText: text.toLowerCase(),
  startMs: index * 3000, endMs: index * 3000 + 3000,
}));

it.each([
  { guesses: ['Aprendo'], scores: [10] },
  { guesses: ['mochila', 'Aprendo'], scores: [0, 10] },
  { guesses: ['mochila', 'libro', 'Aprendo'], scores: [0, 0, 10] },
  { guesses: ['Aprendo', 'mochila', 'Leo'], scores: [10, 8, 18] },
])('scores $guesses identically on web and TV', ({ guesses, scores }) => {
  useLearningStore.getState().resetProgress();
  let round = newRound();
  for (const [i, value] of guesses.entries()) {
    const index = round.completedCueIds.length;
    const { id, text: target } = cues[index];
    const correct = value === target;
    useLearningStore.getState().recordAnswer(id, correct);
    round = submit(round, cues, index, { value, target, correct, last: true, wordIndex: 0, targets: [0] });
    const web = useLearningStore.getState();
    expect(web.score).toBe(scores[i]);
    expect(points(round)).toBe(scores[i]);
    expect(round.targets).toEqual([0]);
    expect(round.totalAttempts).toBe(i + 1);
    expect(round.correctAnswers).toBe(web.correctAnswers);
    round = finishQuestion(round, cues);
    if (correct) expect(round.targets).toBeUndefined();
    expect(round.completedCueIds).toEqual([...web.completedCueIds]);
  }
});
