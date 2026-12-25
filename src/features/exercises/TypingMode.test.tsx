import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { useLearningStore, type DifficultyLevel } from '../../stores/useLearningStore';
import { captureProgress, openLesson } from '../persistence/webProgress';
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

  it('keeps narrow-screen mode focus on entry but focuses Next after answering', () => {
    vi.stubGlobal('innerWidth', 390);
    try {
      const cue = { id: 'c1', index: 0, startMs: 0, endMs: 6000, text: 'Rain', normalizedText: 'rain' };
      const cues = [cue, { ...cue, id: 'c2', index: 1, startMs: 6000, endMs: 12000, text: 'Wind', normalizedText: 'wind' }];
      const mode = <button data-mode="typing" aria-pressed="true">Typing</button>;
      const exercise = (
        <TypingMode currentCue={cue} allCues={cues} difficulty="expert" seed={12345}
          score={0} totalAttempts={0} correctAnswers={0}
          onAnswerSubmit={correct => useLearningStore.getState().recordAnswer(cue.id, correct)}
          onNextQuestion={vi.fn()} onReplayLine={vi.fn()} />
      );
      const { rerender } = render(<>{mode}</>);
      const typing = screen.getByRole('button', { name: 'Typing' });
      typing.focus();
      rerender(<>{mode}{exercise}</>);
      expect(typing).toHaveFocus();

      input().focus();
      answer('Rain');
      expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();

      rerender(<>{mode}</>);
      typing.focus();
      rerender(<>{mode}{exercise}</>);
      expect(typing).toHaveFocus();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ['Pen', true, false],
    ['Pencil', true, false],
    ['Pencil', false, false],
    ['Pe', false, true],
  ] as const)(
    'restores draft %s (rejected %s, previewed %s)', (draft, rejected, previewed) => {
      const text = 'Pencil';
      const project = {
        id: 'desk', title: 'Desk', youtubeVideoId: '', youtubeUrl: '', createdAt: '', updatedAt: '',
        tracks: [{ id: 'desk', languageName: 'English', languageCode: 'en', filename: 'desk.csv', format: 'csv' as const,
          cues: [{ id: 'c1', index: 0, startMs: 1000, endMs: 7000, text, normalizedText: 'pencil' }] }],
      };
      openLesson(project);
      useLearningStore.getState().setMode('typing');
      renderExercise(text, 'intermediate');
      if (rejected) answer('marker');
      fireEvent.change(input(), { target: { value: draft } });
      if (previewed) fireEvent.click(screen.getByRole('button', { name: /preview line/i }));
      const saved = structuredClone(captureProgress());
      cleanup();
      openLesson(project, saved);
      renderExercise(text, 'intermediate');
      expect(input()).toHaveValue(draft);
      expect(screen.queryByRole('region', { name: 'Line preview' })).toBeNull();
      if (rejected) {
        expect(screen.queryByRole('button', { name: /preview line/i })).toBeNull();
        expect(screen.getByText(/Previous submission/)).toBeVisible();
        expect(screen.getByText(/Starts with/)).toHaveTextContent('Starts with P');
      } else {
        expect(screen.queryByText(/Previous submission/)).toBeNull();
      }
      expect(useLearningStore.getState()).toMatchObject({ totalAttempts: rejected ? 1 : 0, score: 0 });
      answer(text);
      expect(captureProgress()?.partialAnswer).toBeNull();
      expect(useLearningStore.getState().outcomes.assisted).toBe(rejected || previewed ? 1 : 0);
      cleanup();
      openLesson(project, saved);
      useLearningStore.getState().resetProgress();
      renderExercise(text, 'intermediate');
      expect(input()).toHaveValue('');
    });

  it.each([320, 390, 1280])('explains preview credit before revealing one or more blanks at %ipx', width => {
    vi.stubGlobal('innerWidth', width);
    try {
      for (const words of [['Parcel'], ['Parcel', 'arrived']]) {
        useLearningStore.getState().resetProgress();
        renderExercise(words.join(' '), words.length === 1 ? 'intermediate' : 'expert');
        const preview = screen.getByRole('button', { name: /preview line/i });
        const explanation = 'Preview marks every blank as assisted without changing your score. Each submission still counts toward accuracy. Completing the line still earns 10 points.';
        expect(screen.getByText(explanation)).toBeVisible();
        expect(preview).toHaveAccessibleDescription(explanation);
        // Keep optional preview content out of the space between the prompt and answer.
        const submit = screen.getByRole('button', { name: 'Submit' });
        expect(submit).toAppearBefore(preview);
        expect(submit).toAppearBefore(screen.getByText(explanation));
        fireEvent.click(preview);
        expect(useLearningStore.getState()).toMatchObject({ score: 0, correctAnswers: 0, totalAttempts: 0 });
        fireEvent.click(screen.getByRole('button', { name: /back to typing/i }));
        words.forEach(answer);
        expect(useLearningStore.getState()).toMatchObject({
          score: 10, correctAnswers: words.length, totalAttempts: words.length,
          outcomes: { firstTry: 0, assisted: words.length },
        });
        cleanup();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('previews a line without grading and counts every exposed blank as assisted', () => {
    const onSubmit = renderExercise('Rain falls');
    fireEvent.change(input(), { target: { value: 'Ra' } });
    fireEvent.click(screen.getByRole('button', { name: /preview line/i }));
    expect(screen.getByText('Rain falls')).toBeVisible();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /back to typing/i }));
    expect(screen.queryByText('Rain falls')).toBeNull();
    expect(input()).toHaveFocus();
    expect(input()).toHaveValue('Ra');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(useLearningStore.getState()).toMatchObject({
      score: 0, totalAttempts: 0, completedCueIds: new Set(), mistakes: [],
    });
    answer('Rain');
    expect(screen.queryByRole('button', { name: /preview line/i })).toBeNull();
    answer('falls');
    expect(useLearningStore.getState()).toMatchObject({
      score: 10, totalAttempts: 2, outcomes: { firstTry: 0, assisted: 2 },
      solvedBlanks: [
        { question: 1, blank: 1, outcome: 'assisted', previewed: true },
        { question: 1, blank: 2, outcome: 'assisted', previewed: true },
      ],
    });
  });

  it('masks every copy of the answer again after dismissing the preview', () => {
    renderExercise('Wait, wait!', 'intermediate');
    const prompt = () => screen.getByText(/____/, { selector: 'span' }).closest('p');
    fireEvent.click(screen.getByRole('button', { name: /preview line/i }));
    expect(screen.getByText('Wait, wait!')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /back to typing/i }));
    expect(prompt()).toHaveTextContent('____, ____!');
  });

  it('explains why a plausible alternative misses and accepts the original word', () => {
    const onSubmit = renderExercise('Visitors should bring a notebook.', 'intermediate');
    expect(screen.getByText('____').closest('p')).toHaveTextContent('____ should bring a notebook.');

    expect(screen.getByText('Type the missing word from the original line')).toBeVisible();
    answer('You');
    expect(screen.getByText('That doesn’t match the original line. Try again.')).toBeVisible();
    expect(screen.getByText(/Starts with/)).toHaveTextContent('Starts with V (8 characters)');

    answer('Visitors');
    expect(onSubmit.mock.calls).toEqual([[false, 'typing'], [true, 'typing']]);
    expect(useLearningStore.getState().outcomes.assisted).toBe(1);
    expect(screen.getByText('50%')).toBeVisible();
  });

  it('counts a revealed retype as a correct submission without awarding first-try recall', () => {
    renderExercise('sueño', 'intermediate');
    answer('uno');
    answer('dos');
    answer('tres');
    fireEvent.click(screen.getByRole('button', { name: /reveal answer/i }));
    answer('SUEÑO');
    expect(screen.getByText('25%')).toBeVisible();
    expect(screen.getByText(/Assisted by automatic spelling clue, answer reveal/)).toBeVisible();
    expect(screen.getByText('After reveal').nextElementSibling).toHaveTextContent('1');
    expect(useLearningStore.getState()).toMatchObject({
      outcomes: { firstTry: 0, retry: 0, assisted: 0, revealed: 1 },
    });
  });

  it.each([
    ['español', 'espanol', '5', 'ñ', '¡ESPAÑOL!'],
    ['été', 'ete', '1', 'é', 'e\u0301te\u0301'],
  ])('offers optional Expert spelling help for %s and still requires a correct retype', (word, guess, position, letter, retry) => {
    const onSubmit = renderExercise(word);
    answer(guess);
    answer(guess);
    expect(screen.queryByRole('button', { name: /spelling hint/i })).toBeNull();
    answer(guess);
    const hint = screen.getByRole('button', { name: /spelling hint/i });
    expect(screen.queryByText(/Character #/)).toBeNull();
    hint.focus();
    fireEvent.click(hint);
    expect(input()).toHaveFocus();
    expect(screen.getByText(/Character #/)).toHaveTextContent(`Character #${position} is ${letter}`);
    expect(onSubmit).toHaveBeenCalledTimes(3);
    answer(guess);
    answer(retry);
    expect(screen.getByText(/Assisted by requested spelling hint/)).toBeVisible();
    expect(onSubmit.mock.calls).toEqual([[false, 'typing'], [false, 'typing'], [false, 'typing'], [false, 'typing'], [true, 'typing']]);
    expect(useLearningStore.getState().outcomes).toEqual({ firstTry: 0, retry: 0, assisted: 1, revealed: 0 });
  });

  it('limits a single-letter hint to the current Expert blank', () => {
    renderExercise('desk lamp');
    input().blur();
    for (let attempt = 0; attempt < 3; attempt++) answer('disk');
    expect(input()).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: /spelling hint/i }));
    expect(screen.getByText(/Character #/)).toHaveTextContent('Character #2 is e');
    answer('desk');
    expect(input()).toHaveFocus();
    expect(screen.queryByText(/Character #/)).toBeNull();
    answer('limp');
    expect(screen.queryByRole('button', { name: /spelling hint/i })).toBeNull();
    answer('lamp');
    expect(useLearningStore.getState().outcomes).toMatchObject({ assisted: 1, retry: 1 });
  });

  it('counts only consecutive close misses and keeps unused Expert help unaided', () => {
    renderExercise('español');
    for (const guess of ['sol', 'luna', 'mar', 'espanol', 'espanol', 'mar', 'espanol', 'espanol']) {
      answer(guess);
      expect(screen.queryByRole('button', { name: /spelling hint/i })).toBeNull();
    }
    answer('espanol');
    expect(screen.getByRole('button', { name: /spelling hint/i })).toBeVisible();
    answer('español');
    expect(useLearningStore.getState().outcomes.retry).toBe(1);
  });

  it('separates a hinted correction from an unassisted retry', () => {
    renderExercise('sueño', 'intermediate');
    answer('sol');
    answer('sueño');
    expect(useLearningStore.getState().outcomes).toEqual({ firstTry: 0, retry: 0, assisted: 1, revealed: 0 });
  });

  it('remembers a beginner hint even before the first submission', () => {
    renderExercise('sueño', 'beginner');
    expect(screen.queryByText(/Starts with/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show spelling hint/i }));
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
    expect(onSubmit).toHaveBeenCalledWith(true, 'typing');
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
    expect(screen.getByText(/Assisted by automatic spelling clue/)).toBeVisible();
    expect(onSubmit.mock.calls).toEqual([[false, 'typing'], [true, 'typing']]);
  });

  it('solves repeated words in order, preserves original punctuation and awards the line only once', () => {
    const onSubmit = renderExercise();
    answer('rain');
    expect(screen.getByText('____,').closest('p')).toHaveTextContent('____, ____ ____!');
    expect(input()).toHaveValue('');
    expect(screen.getByText('Blank 2 of 3')).toBeVisible();
    answer('rain');
    expect(screen.getByText('Rain,').closest('p')).toHaveTextContent('Rain, rain ____!');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(useLearningStore.getState()).toMatchObject({ correctAnswers: 2, totalAttempts: 2, score: 0 });
    answer('rain');
    expect(onSubmit).toHaveBeenCalledWith(false, 'typing');
    expect(screen.getByText('Blank 3 of 3')).toBeVisible();
    expect(screen.queryByText(/Reveal Answer/i)).toBeNull();
    answer('falls');
    expect(screen.getAllByText(/Unaided on first try/)).toHaveLength(2);
    expect(onSubmit.mock.calls).toEqual([[false, 'typing'], [true, 'typing']]);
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
    expect(onSubmit.mock.calls).toEqual([[false, 'typing'], [false, 'typing']]);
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
    expect(useLearningStore.getState().partialAnswer).toEqual({ ...partial, draft: 'one', typingAttempts: 1 });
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
