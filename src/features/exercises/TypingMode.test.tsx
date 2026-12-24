import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { useLearningStore, type DifficultyLevel } from '../../stores/useLearningStore';
import { TypingMode } from './TypingMode';

function renderExercise(text = 'Rain, rain falls!', difficulty: DifficultyLevel = 'expert') {
  const cue = { id: 'c1', index: 0, startMs: 1000, endMs: 7000, text, normalizedText: text.toLowerCase() };
  const submit = vi.fn((correct: boolean) => useLearningStore.getState().recordAnswer(cue.id, correct));
  render(
    <TypingMode
      currentCue={cue}
      allCues={[cue]}
      difficulty={difficulty}
      seed={12345}
      score={0}
      totalAttempts={0}
      correctAnswers={0}
      onAnswerSubmit={submit}
      onReplayLine={vi.fn()}
    />
  );
  return submit;
}

const input = () => screen.getByRole('textbox', { name: /type missing word/i });
const submit = () => screen.getByRole('button', { name: /submit/i });
function answer(value: string) {
  fireEvent.change(input(), { target: { value } });
  fireEvent.click(submit());
}

describe('TypingMode', () => {
  beforeEach(() => useLearningStore.getState().resetProgress());

  it('counts a revealed retype as a correct submission without awarding first-try recall', () => {
    renderExercise('sueño', 'intermediate');
    answer('uno');
    answer('dos');
    answer('tres');
    fireEvent.click(screen.getByRole('button', { name: /reveal answer/i }));
    answer('SUEÑO');
    expect(screen.getByText('25%')).toBeVisible();
    expect(screen.getByText('After reveal').nextElementSibling).toHaveTextContent('1');
    expect(useLearningStore.getState()).toMatchObject({
      outcomes: { firstTry: 0, retry: 0, assisted: 0, revealed: 1 },
    });
  });

  it('separates a hinted correction from an unassisted retry', () => {
    renderExercise('sueño', 'intermediate');
    answer('sol');
    answer('sueño');
    expect(useLearningStore.getState().outcomes).toEqual({ firstTry: 0, retry: 0, assisted: 1, revealed: 0 });
  });

  it('remembers a beginner hint even before the first submission', () => {
    renderExercise('sueño', 'beginner');
    expect(useLearningStore.getState().partialAnswer?.hinted).toBe(true);
    answer('sueño');
    expect(useLearningStore.getState().outcomes.assisted).toBe(1);
  });

  it('prevents empty submissions and accepts case and punctuation variants', () => {
    const onSubmit = renderExercise('Listening through lyrics app', 'intermediate');
    expect(screen.getByPlaceholderText(/type your answer here/i)).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    answer('   ');
    expect(onSubmit).not.toHaveBeenCalled();
    answer('LISTENING!');
    expect(onSubmit).toHaveBeenCalledWith(true);
  });

  it.each([
    ['qu’il', 'quil', "qu'il", 'q (5 characters)'],
    ["lorsqu'on", 'lorsquon', 'lorsqu’on', 'l (9 characters)'],
    ['été', 'ete', 'e\u0301te\u0301', 'é (3 characters)'],
    ['niño', 'nino', 'niño', 'n (4 characters)'],
    ['rain!', 'ran', 'rain', 'r (4 characters)'],
    ['กี่', 'ก', 'กี่', 'กี่ (1 character)'],
  ])('gives a character hint for %s and checks the retry', (word, mistake, retry, hint) => {
    const onSubmit = renderExercise(word, 'intermediate');
    answer(mistake);
    expect(screen.getByText(/Starts with/)).toHaveTextContent(`Starts with ${hint}`);
    answer(retry);
    expect(onSubmit.mock.calls).toEqual([[false], [true]]);
  });

  it('solves repeated words in order, preserves original punctuation and awards the line only once', () => {
    const onSubmit = renderExercise();
    answer('rain');
    expect(screen.getByText('Rain,')).toBeVisible();
    expect(screen.getAllByText('____')).toHaveLength(2);
    expect(input()).toHaveValue('');
    expect(screen.getByText('Blank 2 of 3')).toBeVisible();
    answer('rain');
    expect(screen.getByText('rain')).toBeVisible();
    expect(screen.getAllByText('____')).toHaveLength(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(useLearningStore.getState()).toMatchObject({ correctAnswers: 2, totalAttempts: 2, score: 0 });
    answer('rain');
    expect(onSubmit).toHaveBeenCalledWith(false);
    expect(screen.getByText('Blank 3 of 3')).toBeVisible();
    expect(screen.queryByText(/Reveal Answer/i)).toBeNull();
    answer('falls');
    expect(onSubmit.mock.calls).toEqual([[false], [true]]);
    expect(useLearningStore.getState()).toMatchObject({
      outcomes: { firstTry: 2, retry: 1, assisted: 0, revealed: 0 },
      totalAttempts: 4, correctAnswers: 3, score: 10, partialAnswer: null,
      mistakes: [{ targetWord: 'falls', incorrectOptions: ['rain'] }],
    });
    expect(screen.getByRole('button', { name: /play again/i })).toBeVisible();
  });

  it('reveals only the active word without finishing a blank or charging another mistake', () => {
    const onSubmit = renderExercise('rain clouds birds wind', 'advanced');
    answer('no');
    answer('no');
    fireEvent.click(screen.getByRole('button', { name: /reveal answer/i }));
    expect(input()).toBeEnabled();
    expect(input()).toHaveValue('');
    expect(screen.getByText('rain')).toBeVisible();
    expect(onSubmit.mock.calls).toEqual([[false], [false]]);
    answer('rain');
    expect(screen.getByText('Blank 2 of 2')).toBeVisible();
    expect(screen.queryByText(/Reveal Answer/i)).toBeNull();
    expect(screen.queryByText(/hint/i)).toBeNull();
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('resumes at the shared current blank without clearing rejected choices on a wrong answer', () => {
    const partial = { cueId: 'c1', activeBlankIndex: 1, disabledOptions: [2] };
    useLearningStore.getState().setPartialAnswer(partial);
    renderExercise('one two three');
    expect(screen.getByText('one')).toBeVisible();
    answer('one');
    expect(useLearningStore.getState().partialAnswer).toEqual({ ...partial, typingAttempts: 1 });
    answer('two');
    expect(useLearningStore.getState().partialAnswer).toEqual({ ...partial, activeBlankIndex: 2, disabledOptions: [] });
  });

  it('keeps the draft and brings the answer row above a shrinking visual viewport', () => {
    const viewport = Object.assign(new EventTarget(), { height: 568, offsetTop: 20 });
    const scroll = vi.fn();
    vi.stubGlobal('visualViewport', viewport);
    vi.stubGlobal('scrollBy', scroll);
    try {
      renderExercise();
      fireEvent.change(input(), { target: { value: 'rai' } });
      const form = input().closest('form')!;
      vi.spyOn(form, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 290, 288, 120));
      viewport.height = 300;
      viewport.dispatchEvent(new Event('resize'));
      expect(scroll).toHaveBeenCalled();
      expect(scroll.mock.calls.at(-1)![1]).toBeGreaterThanOrEqual(90);
      expect(input()).toHaveValue('rai');
      expect(input()).toHaveFocus();

      scroll.mockClear();
      answer('rain');
      expect(screen.getByText('Blank 2 of 3')).toBeVisible();
      expect(scroll).toHaveBeenCalled();
      expect(input()).toHaveFocus();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
