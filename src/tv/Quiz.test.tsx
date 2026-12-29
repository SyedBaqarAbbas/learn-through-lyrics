import { practiceLines, prepareQuizCues } from '../features/exercises/exerciseGenerator';
import { starter } from './starter';
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { handleRemote } from './remote';
import { Quiz } from './Quiz';
import { beginDrill, finishQuestion, newRound, reviewTargets, restoreRounds, revealAnswer, selectDifficulty, submit, submitDrill, type Answer, type TvProgress } from './round';

beforeAll(() => { HTMLElement.prototype.scrollIntoView = vi.fn(); });
afterAll(() => { Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView'); });

function lesson(lines: string[], duration = 6000, lastDuration = duration) {
  return practiceLines(lines.map((text, index) => ({
    id: String(index), index, text, normalizedText: '',
    startMs: index * duration, endMs: index * duration + (index === lines.length - 1 ? lastDuration : duration),
  })));
}

it.each(['clouds', 'clouds wind snow'])('offers only lesson words with rain and %s', second => {
  const cues = lesson(['rain', second]);
  render(<Quiz cues={cues} index={0} round={newRound('intermediate')}
    mode="multiple-choice" available onReveal={vi.fn()} onAnswer={vi.fn()}/>);
  const choices = screen.getAllByRole('button');
  expect(choices.map(button => button.textContent).sort()).toEqual(['rain', ...second.split(' ')].sort());
  for (const button of choices) expect(button).toBeEnabled();
});

it.each([
  { source: 'local', webLanguage: undefined },
  { source: 'resumed web', webLanguage: 'en' },
])('keeps $source Type blanks and draft when a lower level is queued before submitting', ({ webLanguage }) => {
  const cues = lesson(['red to green in pink on black at', 'north east south west']);
  const round = { ...newRound('advanced'), webLanguage };
  const props = { cues, mode: 'typing' as const, index: 0, available: true, onReveal: vi.fn(), onAnswer: vi.fn() };
  const view = render(<Quiz {...props} round={round}/>);
  const prompt = screen.getByRole('heading').textContent;
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'bl' } });
  view.rerender(<Quiz {...props} round={selectDifficulty(round, 'beginner')}/>);
  expect(screen.getByRole('heading').textContent).toBe(prompt);
  expect(screen.getByRole('textbox')).toHaveValue('bl');
});

it.each(['typing', 'multiple-choice'] as const)('masks copies through a saved %s attempt without adding blanks', mode => {
  const cues = lesson(['Étage, ÉTAGE!', 'étage étage', 'mur'], 2500);
  const rounds = restoreRounds(undefined, cues);
  const answer = vi.fn<(answer: Answer) => void>();
  const props = { cues, mode, index: 0, available: true, onReveal: vi.fn(), onAnswer: answer };
  const view = render(<Quiz {...props} round={rounds[mode]}/>);
  expect(screen.getByRole('heading')).not.toHaveTextContent(/étage/i);
  expect(screen.getByText(/Blank 1\/1/)).toBeVisible();
  function guess(value: string) {
    if (mode === 'typing') {
      fireEvent.change(screen.getByRole('textbox'), { target: { value } });
      fireEvent.click(screen.getByText('Check'));
    } else fireEvent.click(screen.getByRole('button', { name: value }));
    return answer.mock.calls.at(-1)![0];
  }
  const wrong = 'mur';
  if (mode === 'multiple-choice') expect(screen.getAllByRole('button')).toHaveLength(2);
  const miss = guess(wrong);
  expect(miss).toMatchObject({ correct: false, value: wrong });
  rounds[mode] = submit(rounds[mode], cues, 0, miss);
  view.unmount();
  const saved = structuredClone({ rounds }) as TvProgress;
  const restored = restoreRounds(saved, cues)[mode];
  expect(restored.submissionMode).toBe(mode);
  render(<Quiz {...props} round={restored}/>);
  expect(screen.getByRole('heading')).not.toHaveTextContent(/étage/i);
  if (mode === 'multiple-choice') expect(screen.getByText(wrong)).toBeDisabled();
  const hit = guess(miss.target);
  expect(hit).toMatchObject({ correct: true, last: true, wordIndex: miss.wordIndex });
  expect(finishQuestion(submit(restored, cues, 0, hit), cues)).toMatchObject({
    totalAttempts: 2, correctAnswers: 1, completedCueIds: ['0'],
  });
});

it('varies the target across short lines and a long repeat, keeping context visible', () => {
  const cues = lesson(['Ding dong jardin', 'DING dong marché', 'Ding dong jardin DING dong marché'], 2500, 6500);
  const rounds = restoreRounds(undefined, cues);
  const answer = vi.fn<(answer: Answer) => void>();
  for (const index of [0, 1, 2]) {
    const view = render(<Quiz cues={cues} index={index} round={rounds.typing}
      mode="typing" available onReveal={vi.fn()} onAnswer={answer}/>);
    const prompt = screen.getByRole('heading');
    expect(prompt).toHaveTextContent(/Ding dong/i);
    const target = index === 1 ? 'marché' : 'jardin';
    expect(prompt.textContent).not.toContain(target);
    expect(target).not.toBe(rounds.typing.previousTarget);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: target } });
    fireEvent.click(screen.getByText('Check'));
    const hit = answer.mock.calls[index][0];
    expect(hit).toMatchObject({ correct: true, last: true });
    rounds.typing = finishQuestion(submit(rounds.typing, cues, index, hit), cues);
    view.unmount();
  }
});

it('hides a previously solved copy until the final Expert blank is answered', () => {
  const cues = lesson(['Plan plan!']);
  const round = { ...restoreRounds(undefined, cues).typing, difficulty: 'expert' as const };
  const answer = vi.fn<(answer: Answer) => void>();
  const props = { cues, index: 0, mode: 'multiple-choice' as const, available: true, onReveal: vi.fn(), onAnswer: answer };
  const view = render(<Quiz {...props} round={round}/>);
  expect(screen.queryByRole('button', { name: /plan/i })).toBeNull();
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'Plan' } });
  fireEvent.click(screen.getByText('Check'));
  const partial = submit(round, cues, 0, answer.mock.calls[0][0]);
  view.rerender(<Quiz {...props} round={partial}/>);
  expect(screen.getByText(/Blank 2\/2/)).toBeVisible();
  expect(screen.getByRole('heading')).not.toHaveTextContent(/plan/i);
  expect(input).toHaveValue('');
  fireEvent.change(input, { target: { value: 'plan' } });
  fireEvent.click(screen.getByText('Check'));
  const solved = submit(partial, cues, 0, answer.mock.calls[1][0]);
  view.rerender(<Quiz {...props} round={solved}/>);
  expect(screen.getByRole('heading')).toHaveTextContent('Plan plan!');
});

it('prefers a unique vocabulary word but keeps the original target on a pre-upgrade miss', () => {
  const cues = lesson(['Bureau bureau! ding dossier']);
  const round = restoreRounds(undefined, cues)['multiple-choice'];
  const props = { cues, index: 0, mode: 'multiple-choice' as const, available: true, onReveal: vi.fn(), onAnswer: vi.fn() };
  const view = render(<Quiz {...props} round={round}/>);
  expect(screen.getByRole('heading')).toHaveTextContent('Bureau bureau! ding ____');
  const legacy = submit(round, cues, 0, {
    wordIndex: 0, target: 'Bureau', value: 'dossier', correct: false, last: true,
  });
  view.rerender(<Quiz {...props} round={legacy}/>);
  expect(screen.getByRole('heading')).toHaveTextContent('____ … ding dossier');
  expect(screen.getByRole('button', { name: 'dossier' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Bureau' }));
  expect(props.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true, wordIndex: 0 }));
});

it('masks a repeated word in a drill even after finishing an Expert round', () => {
  const cues = lesson(['Bureau bureau! ding dossier']);
  const round = { ...restoreRounds(undefined, cues).typing, difficulty: 'expert' as const, blank: 2,
    drill: { active: true, total: 1, index: 0, rejected: [], solved: false, textOnly: true } };
  const answer = vi.fn<(answer: Answer) => void>();
  render(<Quiz index={0} cues={cues} round={round} retryWord={1} mode="typing" available onReveal={vi.fn()} onAnswer={answer}/>);
  expect(screen.getByRole('heading')).not.toHaveTextContent(/bureau/i);
  expect(screen.getByRole('heading')).toHaveTextContent('dossier');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'bureau' } });
  fireEvent.click(screen.getByText('Check'));
  expect(answer.mock.calls[0][0]).toMatchObject({ correct: true, last: true, wordIndex: 1 });
});

it('keeps web segmentation and hints on resume and can retry the same missed word', () => {
  const cues = lesson(['東京、京都。']);
  const round = { ...restoreRounds(undefined, cues).typing, webLanguage: 'ja', hinted: true };
  const answer = vi.fn<(answer: Answer) => void>();
  const props = { cues, index: 0, mode: 'typing' as const, available: true, onReveal: vi.fn(), onAnswer: answer };
  const view = render(<Quiz {...props} round={round}/>);
  expect(screen.getByRole('heading')).toHaveTextContent('東____、京都。');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '大阪' } });
  fireEvent.click(screen.getByText('Check'));
  const missed = submit(round, cues, 0, answer.mock.calls[0][0]);
  const targets = reviewTargets(missed.mistakes, cues, round.webLanguage);
  expect(targets).toEqual([{ mistakeIndex: 0, questionIndex: 0, wordIndex: 0 }]);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '東京' } });
  fireEvent.click(screen.getByText('Check'));
  const done = finishQuestion(submit(missed, cues, 0, answer.mock.calls[1][0]), cues);
  expect(done).toMatchObject({ hinted: false, assisted: true, previousTarget: '東京' });
  view.rerender(<Quiz {...props} round={beginDrill(done, 1)} retryWord={targets[0].wordIndex}/>);
  expect(screen.getByRole('heading')).toHaveTextContent('____、京都。');
});

it('keeps whole-word guidance visible through remote edits and awards full points on two hinted questions', () => {
  const words = ['stone', 'brick'];
  const cues = lesson(words);
  let round = restoreRounds(undefined, cues).typing;
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  for (const [index, word] of words.entries()) {
    const view = render(<Quiz cues={cues} index={index} round={round} mode="typing" available
      onReveal={vi.fn()} onAnswer={answer => { round = submit(round, cues, index, answer); }}/>);
    const instruction = `Enter the whole word, including “${word[0]}”.`;
    expect(screen.queryByText(instruction)).toBeNull();
    click('Hint');
    expect(screen.getByText(instruction)).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription(instruction);
    click('Letters');
    expect(screen.getByText(instruction)).toBeVisible();
    click(word[1]);
    expect(screen.getByText(instruction)).toBeVisible();
    click('Delete');
    expect(screen.getByText(instruction)).toBeVisible();
    for (const letter of word) click(letter);
    expect(screen.getByText(instruction)).toBeVisible();
    click('Check');
    expect(round).toMatchObject({ solved: true, mistakes: [], totalAttempts: index + 1, score: 10 * (index + 1) });
    round = finishQuestion(round, cues);
    view.unmount();
  }
});

it('spells Train by remote in fewer than the reported 25 entry and 4 submission presses', () => {
  const cues = lesson(['Train']);
  const answer = vi.fn();
  render(<Quiz cues={cues} index={0} round={restoreRounds(undefined, cues).typing}
    mode="typing" available onReveal={vi.fn()} onAnswer={answer}/>);
  let navigation = 0;
  let selections = 0;
  function press(key: string) {
    const event = new KeyboardEvent('keydown', { key, cancelable: true });
    handleRemote(event);
    if (key === 'Enter') {
      selections++;
      if (!event.defaultPrevented) fireEvent.click(document.activeElement!);
    } else navigation++;
  }
  const field = screen.getByRole('textbox');
  expect(field).toHaveFocus();
  const guidance = 'With a remote, move right to Letters (assisted) and press OK.';
  expect(screen.getByText(guidance)).toBeVisible();
  expect(field).toHaveAccessibleDescription(guidance);
  expect(screen.queryByRole('button', { name: 'a' })).toBeNull();
  for (let step = 0; step < 3; step++) press('ArrowRight');
  expect(screen.getByRole('button', { name: 'Letters' })).toHaveFocus();
  press('Enter');
  expect(screen.queryByText(guidance)).toBeNull();
  expect(screen.getByText(/Assisted/)).toBeVisible();
  for (const moves of [['Left'], ['Left'], ['Right', 'Right'], ['Right'], ['Right']]) {
    for (const direction of moves) press('Arrow' + direction);
    press('Enter');
  }
  expect(navigation).toBe(9);
  expect(selections).toBe(6);
  expect(screen.getByText('train')).toBeVisible();
  press('ArrowDown');
  press('ArrowRight'); // jsdom gives every control the same center, so Down lands on Delete.
  expect(screen.getByText('Check')).toHaveFocus();
  press('Enter');
  expect([navigation, selections]).toEqual([11, 7]);
  press('Enter');
  expect(answer).toHaveBeenCalledTimes(1);
  expect(answer).toHaveBeenCalledWith(expect.objectContaining({ correct: true, target: 'Train' }));
});

it('keeps corrections and repeated letters across Back and keyboard switches for a longer word', () => {
  const cues = lesson(['Bookkeeping']);
  const answer = vi.fn();
  const assist = vi.fn();
  render(<Quiz cues={cues} index={0} round={restoreRounds(undefined, cues).typing}
    mode="typing" available onReveal={vi.fn()} onAnswer={answer} onAssist={assist}/>);
  const click = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }));
  click('Letters');
  expect(assist).toHaveBeenCalledOnce();
  expect(document.querySelectorAll('.letters')).toHaveLength(2);
  click('b');
  click('o');
  click('o');
  click('p');
  click('Delete');
  act(() => { window.tvBack?.(); });
  expect(screen.getByRole('textbox')).toHaveFocus();
  expect(screen.getByRole('textbox')).toHaveValue('boo');
  click('Letters');
  click('Keyboard');
  expect(screen.getByRole('textbox')).toHaveValue('boo');
  click('Letters');
  for (const letter of 'kkeeping') click(letter);
  expect(answer).not.toHaveBeenCalled();
  click('Check');
  expect(answer).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ correct: true, value: 'bookkeeping' }));
});

const typingCues = lesson(['We practice']);

function TypeExercise() {
  const [round, setRound] = useState(() => newRound('expert'));
  return <Quiz index={0} cues={typingCues} mode="typing" round={round} available
    onReveal={() => setRound(revealAnswer(round))}
    onAnswer={answer => setRound(submit(round, typingCues, 0, answer))}/>;
}

it('allows an optional reveal without a hint and requires a correct retype for just this blank', () => {
  render(<TypeExercise/>);
  const input = screen.getByRole('textbox');
  const guess = (value: string) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.submit(input.closest('form')!);
  };
  const reveal = { name: 'Reveal' };
  guess('I');
  guess('I');
  expect(screen.queryByRole('button', reveal)).toBeNull();
  guess('You');
  expect(screen.getByRole('heading').querySelector('strong')).toHaveTextContent('____');
  const button = screen.getByRole('button', reveal);
  button.focus();
  fireEvent.click(button);
  expect(input).toHaveFocus();
  expect(input).toHaveValue('');
  expect(screen.getByRole('heading').querySelector('strong')).toHaveTextContent('We');
  expect(screen.getByRole('status')).toHaveTextContent('Retype the word');
  guess('They');
  expect(screen.getByText(/Blank 1\/2/)).toBeVisible();
  guess('we');
  expect(screen.getByText(/Blank 2\/2/)).toBeVisible();
  expect(screen.getByRole('heading').querySelector('strong')).toHaveTextContent('____');
  expect(screen.queryByRole('button', reveal)).toBeNull();
  expect(screen.getByRole('button', { name: 'Hint' })).toBeEnabled();
  expect(input).toHaveFocus();
});

it('opens the everyday bag clue by remote and preserves the score and rejected choice for retry', () => {
  const cues = practiceLines(starter.tracks[0].cues);
  const onAnswer = vi.fn<(answer: Answer) => void>();
  const props = { cues, index: 2, mode: 'multiple-choice' as const, available: true,
    isStarter: true, onReveal: vi.fn(), onAnswer };
  const round = { ...newRound(), score: 20, correctAnswers: 2, totalAttempts: 2, completedCueIds: cues.slice(0, 2).map(cue => cue.id) };
  const view = render(<Quiz {...props} round={round}/>);
  const was = screen.getByRole('button', { name: 'was' });
  fireEvent.click(was);
  const miss = onAnswer.mock.calls[0][0];
  expect(miss).toMatchObject({ correct: false, target: 'put' });
  const missed = submit(round, cues, 2, miss);
  view.rerender(<Quiz {...props} round={missed}/>);
  const clue = screen.getByRole('button', { name: 'Show clue' });
  for (let i = 0; i < 2; i++) handleRemote(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
  expect(clue).toHaveFocus();
  fireEvent.click(clue);
  const hint = screen.getByRole('note');
  expect(hint).toBeVisible();
  expect(hint).toHaveTextContent('Picture yourself setting your bag down beside the door.');
  expect(hint).not.toHaveTextContent(/\bput\b/i);
  expect(screen.getByRole('heading')).toHaveTextContent('I ____ my bag beside the door.');
  expect(missed).toMatchObject({ score: 18, totalAttempts: 3, rejected: ['was'] });
  expect(was).toBeDisabled();
  expect(was).toHaveClass('wrong');
  expect(onAnswer).toHaveBeenCalledTimes(1);
  handleRemote(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
  expect(document.activeElement?.matches('.choices button')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'put' }));
  const retry = onAnswer.mock.calls[1][0];
  expect(retry.correct).toBe(true);
  expect(submit(missed, cues, 2, retry)).toMatchObject({ score: 28, totalAttempts: 4 });
});

it('moves the missed starter answer once and keeps the quiz result after retry', () => {
  const cues = practiceLines(starter.tracks[0].cues);
  const onAnswer = vi.fn<(answer: Answer) => void>();
  const props = { cues, index: 2, mode: 'multiple-choice' as const, available: true,
    isStarter: true, onReveal: vi.fn(), onAnswer };
  const round = { ...newRound(), completedCueIds: cues.filter((_, i) => i !== 2).map(cue => cue.id) };
  const view = render(<Quiz {...props} round={round}/>);
  const choices = () => Array.from(view.container.querySelectorAll('.choices button'), button => button.textContent);
  function guess(name: string) {
    fireEvent.click(screen.getByRole('button', { name }));
    return onAnswer.mock.calls.at(-1)![0];
  }
  const original = choices();
  const missed = submit(round, cues, 2, guess('was'));
  expect(missed.mistakes[0].originalOptionIndex).toBe(original.indexOf('put'));
  view.rerender(<Quiz {...props} round={missed}/>);
  const result = finishQuestion(submit(missed, cues, 2, guess('put')), cues);
  const saved = structuredClone(result);
  const [target] = reviewTargets(result.mistakes, cues);
  const retryProps = { ...props, retryWord: target.wordIndex, retryMistakeIndex: target.mistakeIndex };
  const drill = beginDrill(result, 1);
  view.rerender(<Quiz {...retryProps} round={drill}/>);
  const retry = choices();
  expect(retry.indexOf('put')).not.toBe(original.indexOf('put'));
  expect([...retry].sort()).toEqual([...original].sort());
  const rejected = submitDrill(drill, guess('was'));
  view.rerender(<Quiz {...retryProps} round={rejected}/>);
  expect(choices()).toEqual(retry);
  fireEvent.click(screen.getByRole('button', { name: 'Show clue' }));
  expect(choices()).toEqual(retry);
  const done = finishQuestion(submitDrill(rejected, guess('put')), cues);
  expect(done).toMatchObject({ ...saved, drill: { active: false, index: 1 } });
});

it.each([['Hola'], ['Hola', 'Hola'], ['¡Hola!', 'HOLA.'], ['안녕', 'Hola'], ['אור'.repeat(27)]])(
  'focuses recall without a distinct choice for %s', (...lines) => {
    const onAnswer = vi.fn();
    render(<Quiz cues={lesson(lines)} index={0} round={newRound()} mode="multiple-choice"
      available onReveal={vi.fn()} onAnswer={onAnswer}/>);
    const input = screen.getByRole('textbox');
    expect(input).toHaveFocus();
    fireEvent.click(screen.getByText('Check'));
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: lines[0] } });
    fireEvent.click(screen.getByText('Check'));
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true, last: true }));
  },
);

it('grades the same untagged TV word after a miss and finds it again for review', () => {
  const cues = lesson(['今天阳光很好！', '好'], 300);
  const round = newRound('expert');
  const onAnswer = vi.fn<(answer: Answer) => void>();
  const props = { cues, index: 0, mode: 'multiple-choice' as const, available: true, onAnswer, onReveal: vi.fn() };
  const view = render(<Quiz {...props} round={round} />);
  fireEvent.click(screen.getByRole('button', { name: '阳光' }));
  const missed = submit(round, cues, 0, onAnswer.mock.calls[0][0]);
  view.rerender(<Quiz {...props} round={missed} />);
  expect(reviewTargets(missed.mistakes, cues)).toEqual([{ mistakeIndex: 0, questionIndex: 0, wordIndex: 0 }]);
  fireEvent.click(screen.getByRole('button', { name: '今天' }));
  expect(onAnswer.mock.calls[1][0]).toMatchObject({ target: '今天', correct: true, last: false });
});

it('labels an untagged TV phrase when segmentation is unavailable', () => {
  vi.stubGlobal('Intl', Object.create(Intl, { Segmenter: { value: undefined } }));
  try {
    const cues = lesson(['「今天阳光很好！」']);
    render(<Quiz cues={cues} index={0} round={newRound()} mode="typing"
      available onAnswer={vi.fn()} onReveal={vi.fn()} />);
    expect(screen.getByRole('heading').textContent).toBe('「____！」');
    expect(screen.getByPlaceholderText('Whole phrase')).toBeVisible();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('resumes the second whitespace blank of an older untagged TV attempt', () => {
  const cues = lesson(['今天阳光很好 next']);
  const saved = { ...newRound('expert'), autoSegment: undefined, blank: 1, draft: 'ne', targets: [0, 1] };
  const onAnswer = vi.fn();
  render(<Quiz cues={cues} index={0} round={saved} mode="typing"
    available onAnswer={onAnswer} onReveal={vi.fn()} />);
  expect(screen.getByRole('heading').textContent).toBe('今天阳光很好 ____');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'next' } });
  fireEvent.click(screen.getByText('Check'));
  expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true, last: true }));
});

it('keeps an assisted retry on the repeated untagged word even when a unique word exists', () => {
  const cues = prepareQuizCues(lesson(['今天，今天！明天']), undefined, 'und');
  const round = beginDrill({ ...newRound(), webLanguage: 'und', preferUnique: true, assisted: true }, 1);
  const onAnswer = vi.fn();
  render(<Quiz cues={cues} index={0} round={round} retryWord={1} mode="typing"
    available onAnswer={onAnswer} onReveal={vi.fn()} />);
  expect(screen.getByRole('heading').textContent).toBe('…，____！明天');
  for (const name of ['Letters', '今', '天', 'Check']) fireEvent.click(screen.getByRole('button', { name }));
  expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ wordIndex: 1, correct: true, last: true }));
});

it.each(['Hola', 'A'])('keeps the full TV recall answer hidden after misses for %s', word => {
  const round = { ...newRound(), rejected: ['uno', 'dos'] };
  render(<Quiz cues={lesson([word])} index={0} round={round} mode="multiple-choice"
    available onAnswer={vi.fn()} onReveal={vi.fn()} />);
  fireEvent.click(screen.getByText('Hint'));
  expect(screen.getByRole('heading')).not.toHaveTextContent(word);
  expect(screen.queryByRole('button', { name: 'Reveal' })).toBeNull();
});

it('keeps long Hebrew labels selectable when the lesson supplies another Hebrew word', () => {
  const word = 'אור'.repeat(135);
  render(<Quiz cues={lesson([word, 'צל'])} index={0} round={newRound()} mode="multiple-choice"
    available onAnswer={vi.fn()} onReveal={vi.fn()} />);
  expect(screen.getByRole('button', { name: word })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'צל' })).toBeEnabled();
});

it('does not offer the whole single-character recall answer as a Letters button', () => {
  const onAnswer = vi.fn();
  render(<Quiz cues={lesson(['A'])} index={0} round={newRound()} mode="multiple-choice"
    available onAnswer={onAnswer} onReveal={vi.fn()} />);
  expect(screen.getByText('Letters')).toBeDisabled();
  expect(screen.queryByText(/move right to Letters/)).toBeNull();
  const input = screen.getByRole('textbox');
  expect(input).toHaveFocus();
  fireEvent.keyDown(input, { key: '1' });
  expect(onAnswer).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'a' } });
  fireEvent.click(screen.getByText('Check'));
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ correct: true }));
});

it('keeps typed recall in Quiz history across reload and choice blanks', () => {
  const cues = lesson(['안녕 Hola Mesa']);
  const onAnswer = vi.fn<(answer: Answer) => void>();
  const props = { cues, index: 0, mode: 'multiple-choice' as const, available: true, onAnswer, onReveal: vi.fn() };
  const round = newRound('expert');
  const view = render(<Quiz {...props} round={round} />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '안녕' } });
  fireEvent.click(screen.getByText('Check'));
  const partial = submit(round, cues, 0, onAnswer.mock.calls[0][0]);
  expect(partial).toMatchObject({ submissionMode: 'typing', blank: 1, score: 0 });
  const rounds = { 'multiple-choice': partial, typing: newRound() };
  const resumed = restoreRounds(JSON.parse(JSON.stringify({ rounds })), cues);
  let current = resumed['multiple-choice'];
  for (const name of ['Hola', 'Mesa']) {
    view.rerender(<Quiz {...props} round={current} />);
    expect(screen.getAllByRole('button')[0]).toHaveFocus();
    const choice = screen.getByRole('button', { name });
    fireEvent.click(choice);
    current = submit(current, cues, 0, onAnswer.mock.calls.at(-1)![0]);
  }
  expect(current).toMatchObject({ submissionMode: 'mixed', score: 10, totalAttempts: 3, solved: true });
  expect(resumed.typing).toEqual(newRound());
});
