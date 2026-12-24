import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useLearningStore } from '../../stores/useLearningStore';
import { parseCsv } from '../transcripts/subtitleParser';
import { MultipleChoiceMode } from './MultipleChoiceMode';
import { generateMultipleChoiceQuestion, prepareQuizCues } from './exerciseGenerator';

describe('Multiple Choice Exercises', () => {
  const allCues = [
    { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'Learning languages through music and lyrics', normalizedText: 'learning languages through music and lyrics' },
    { id: 'c2', index: 1, startMs: 4000, endMs: 7000, text: 'Sing along with your favorite song', normalizedText: 'sing along with your favorite song' },
  ];

  beforeEach(() => useLearningStore.getState().resetProgress());

  it.each([
    ['Garden tools need care', ['Care', 'Garden', 'Need', 'Tools']],
    ['Oh! Garden tools need', ['Garden', 'Need', 'Oh', 'Tools']],
    ['garden tools need CARE', ['care', 'garden', 'need', 'tools']],
  ])('gives every opening choice the same capitalization in %s', (text, expected) => {
    const cues = prepareQuizCues(parseCsv('Start,Duration,Text\n0,6,' + text));
    render(<MultipleChoiceMode currentCue={cues[0]} allCues={cues} difficulty="intermediate"
      seed={12345} score={0} totalAttempts={0} correctAnswers={0}
      onAnswerSubmit={vi.fn()} onReplayLine={vi.fn()} />);
    const choices = screen.getAllByRole('button', { name: /^\d/ });
    expect(choices.map(button => button.textContent?.slice(1).trim()).sort()).toEqual(expected);
  });

  it('directs completed questions to the enabled Next Line button', () => {
    const next = vi.fn();
    const cue = { ...allCues[0], text: 'Aprendo', normalizedText: 'aprendo' };
    render(<MultipleChoiceMode currentCue={cue} allCues={[cue, { ...allCues[1], text: 'mochila', normalizedText: 'mochila' }]}
      difficulty="beginner" seed={12345} score={0} totalAttempts={0} correctAnswers={0}
      onAnswerSubmit={correct => useLearningStore.getState().recordAnswer(cue.id, correct)}
      onReplayLine={vi.fn()} onNextLine={next} />);
    expect(screen.getByText('Select an option to proceed')).toBeVisible();
    expect(screen.getByText(/At zero, mistakes cost no points/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Mochila$/ }));
    expect(useLearningStore.getState().score).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: /Aprendo$/ }));
    expect(useLearningStore.getState()).toMatchObject({ score: 10, correctAnswers: 1, totalAttempts: 2 });
    expect(screen.queryByText('Select an option to proceed')).toBeNull();
    expect(screen.getByText('Choose Next Line to continue')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Next Line' }));
    expect(next).toHaveBeenCalledOnce();
  });

  it('accepts only the displayed number keys on a short Spanish track', () => {
    const cues = prepareQuizCues(parseCsv('Start,Duration,Text\n0,6,Hola\n6,6,No\n12,6,Fin'), undefined, 'es');
    expect(cues.map(cue => cue.startMs)).toEqual([0, 6000, 12000]);
    const submit = vi.fn();
    render(<MultipleChoiceMode currentCue={cues[0]} allCues={cues} languageCode="es"
      difficulty="intermediate" seed={12345} score={0} totalAttempts={0} correctAnswers={0}
      onAnswerSubmit={submit} onReplayLine={vi.fn()} />);

    const buttons = screen.getAllByRole('button', { name: /^\d/ });
    expect(buttons.map(button => button.textContent?.slice(1).trim()).sort()).toEqual(['Fin', 'Hola', 'No']);
    fireEvent.keyDown(window, { key: '4' });
    expect(submit).not.toHaveBeenCalled();
    for (const word of ['No', 'Fin', 'Hola']) {
      const button = screen.getByRole('button', { name: new RegExp(word + '$') });
      fireEvent.keyDown(window, { key: String(buttons.indexOf(button) + 1) });
    }
    expect(submit.mock.calls).toEqual([[false, 'multiple-choice'], [false, 'multiple-choice'], [true, 'multiple-choice']]);
  });

  it('retains partial blanks and rejected options when a question remounts', () => {
    const question = <MultipleChoiceMode
      currentCue={allCues[0]} allCues={allCues} difficulty="expert" seed={12345}
      score={0} totalAttempts={0} correctAnswers={0}
      onAnswerSubmit={vi.fn()} onReplayLine={vi.fn()}
    />;
    const view = render(question);
    fireEvent.click(screen.getByRole('button', { name: /Learning$/ }));
    const wrong = screen.getAllByRole('button', { name: /^\d(?!\s*languages$)/ })[0];
    const label = wrong.textContent!;
    fireEvent.click(wrong);
    view.unmount();

    render(question);
    expect(screen.getByText('Blank 2 of 6')).toBeVisible();
    expect(screen.getAllByRole('button').find(b => b.textContent === label)).toBeDisabled();
    expect(screen.getByRole('button', { name: /languages$/ })).toBeEnabled();
    expect(useLearningStore.getState().correctAnswers).toBe(1);
  });

  it('generates multiple choice question deterministically', () => {
    const q1 = generateMultipleChoiceQuestion(allCues[0], allCues, 'intermediate', 12345);
    const q2 = generateMultipleChoiceQuestion(allCues[0], allCues, 'intermediate', 12345);

    expect(q1).not.toBeNull();
    expect(q1).toEqual(q2); // deterministic
    expect(q1?.items[0].options).toHaveLength(4);
    expect(q1?.items[0].options).toContain(q1?.items[0].targetWord);
  });

  it('renders question and option choices in component', () => {
    render(
      <MultipleChoiceMode
        currentCue={allCues[0]}
        allCues={allCues}
        difficulty="intermediate"
        seed={12345}
        score={0}
        totalAttempts={0}
        correctAnswers={0}
        onAnswerSubmit={vi.fn()}
        onReplayLine={vi.fn()}
      />
    );

    expect(screen.getByText(/intermediate/i)).toBeInTheDocument();
    // This lesson has enough vocabulary for four choices.
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
  });

  it('submits answer when option is clicked', () => {
    const handleAnswer = vi.fn();
    render(
      <MultipleChoiceMode
        currentCue={allCues[0]}
        allCues={allCues}
        difficulty="intermediate"
        seed={12345}
        score={0}
        totalAttempts={0}
        correctAnswers={0}
        onAnswerSubmit={handleAnswer}
        onReplayLine={vi.fn()}
      />
    );

    const firstOption = screen.getByText('1').closest('button');
    if (firstOption) {
      fireEvent.click(firstOption);
      expect(handleAnswer).toHaveBeenCalledTimes(1);
    }
  });

  it('disables wrong option on click without ending question or revealing correct answer', () => {
    const handleAnswer = vi.fn();
    const q = generateMultipleChoiceQuestion(allCues[0], allCues, 'intermediate', 12345);
    const firstItem = q?.items[0];
    const wrongIndex = firstItem?.options.findIndex((o) => o !== firstItem.targetWord) ?? 0;

    render(
      <MultipleChoiceMode
        currentCue={allCues[0]}
        allCues={allCues}
        difficulty="intermediate"
        seed={12345}
        score={0}
        totalAttempts={0}
        correctAnswers={0}
        onAnswerSubmit={handleAnswer}
        onReplayLine={vi.fn()}
      />
    );

    const wrongBtn = screen.getByText(`${wrongIndex + 1}`).closest('button') as HTMLButtonElement;
    fireEvent.click(wrongBtn);

    expect(handleAnswer).toHaveBeenCalledWith(false, 'multiple-choice');
    expect(wrongBtn.disabled).toBe(true);
    expect(screen.getByText(/try another choice or listen to the line again/i)).toBeInTheDocument();
  });

  it('provides 4 options across difficulties when enough words are available', () => {
    const qBeginner = generateMultipleChoiceQuestion(allCues[0], allCues, 'beginner', 12345);
    expect(qBeginner?.items[0].options).toHaveLength(4);

    const qIntermediate = generateMultipleChoiceQuestion(allCues[0], allCues, 'intermediate', 12345);
    expect(qIntermediate?.items[0].options).toHaveLength(4);

    const qAdvanced = generateMultipleChoiceQuestion(allCues[0], allCues, 'advanced', 12345);
    expect(qAdvanced?.items[0].options).toHaveLength(4);

    const qExpert = generateMultipleChoiceQuestion(allCues[0], allCues, 'expert', 12345);
    expect(qExpert?.items[0].options).toHaveLength(4);
  });

  it('calculates target blank count and blanks ALL words on expert difficulty', () => {
    const longCue = {
      id: 'c_long',
      index: 0,
      startMs: 1000,
      endMs: 10000,
      text: 'One two three four five six seven eight nine ten', // 10 words
      normalizedText: 'one two three four five six seven eight nine ten',
    };

    const qBeginner = generateMultipleChoiceQuestion(longCue, allCues, 'beginner', 12345);
    expect(qBeginner?.items).toHaveLength(1); // 10 * 0.1 = 1

    const qIntermediate = generateMultipleChoiceQuestion(longCue, allCues, 'intermediate', 12345);
    expect(qIntermediate?.items).toHaveLength(2); // 10 * 0.25 = 2

    const qAdvanced = generateMultipleChoiceQuestion(longCue, allCues, 'advanced', 12345);
    expect(qAdvanced?.items).toHaveLength(5); // 10 * 0.5 = 5

    const qExpert = generateMultipleChoiceQuestion(longCue, allCues, 'expert', 12345);
    expect(qExpert?.items).toHaveLength(10); // 100% -> ALL 10 words blanked!
    expect(qExpert?.targetIndices.size).toBe(10);
  });

  it('preserves apostrophes in target words like "we\'re" and "don\'t"', () => {
    const apostropheCue = {
      id: 'c_ap',
      index: 0,
      startMs: 1000,
      endMs: 3000,
      text: "we're ready don't stop",
      normalizedText: "we're ready don't stop",
    };

    const q = generateMultipleChoiceQuestion(apostropheCue, allCues, 'expert', 12345);
    expect(q).not.toBeNull();
    const words = q?.items.map((item) => item.targetWord);
    expect(words).toContain("we're");
    expect(words).toContain("don't");
  });
});

it.each([['Hola'], ['Hola', 'Hola'], ['¡Hola!', 'HOLA.'], ['안녕', 'Hola']])(
  'requires recall without a distinct choice for %s', (...lines) => {
    useLearningStore.getState().resetProgress();
    const cues = prepareQuizCues(parseCsv('Start,Duration,Text\n' + lines.map((text, i) => i + ',1,' + text).join('\n')));
    const submit = vi.fn();
    render(<MultipleChoiceMode currentCue={cues[0]} allCues={cues} difficulty="beginner"
      seed={12345} score={0} totalAttempts={0} correctAnswers={0}
      onAnswerSubmit={submit} onReplayLine={vi.fn()} />);
    fireEvent.keyDown(window, { key: '1' });
    expect(submit).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^\d/ })).toBeNull();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: lines[0] } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(submit).toHaveBeenCalledWith(true, 'typing');
  },
);

it.each(['Hola', 'A'])('keeps the full recall answer hidden after misses for %s', word => {
  useLearningStore.getState().resetProgress();
  const cues = prepareQuizCues(parseCsv('Start,Duration,Text\n0,1,' + word));
  render(<MultipleChoiceMode currentCue={cues[0]} allCues={cues} difficulty="beginner"
    seed={12345} score={0} totalAttempts={0} correctAnswers={0}
    onAnswerSubmit={vi.fn()} onReplayLine={vi.fn()} />);
  for (const guess of ['uno', 'dos']) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: guess } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  }
  expect(screen.queryByText(word)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reveal Answer' })).toBeNull();
});
