import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { cleanTargetWord, quizWords } from '../features/exercises/exerciseGenerator';
import { starter } from './starter';
import { newRound, reviewTargets } from './round';
import { QuizSummary } from './QuizSummary';

beforeAll(() => { HTMLElement.prototype.scrollIntoView = vi.fn(); });
afterAll(() => { Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView'); });

it('keeps the grade for an older quiz without claiming its lost answers were correct', () => {
  const round = { ...newRound(), correctAnswers: 22, totalAttempts: 29 };
  render(<QuizSummary questions={22} round={round} targets={[]} replay={vi.fn()}
    retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  expect(screen.getByText('Great Effort!')).toBeVisible();
  expect(screen.getByText('76%')).toBeVisible();
  expect(screen.getByText('Submission accuracy')).toBeVisible();
  expect(screen.getByText('Questions completed')).toBeVisible();
  expect(screen.getByText('22 of 29 submissions correct')).toBeVisible();
  expect(screen.getByText('7')).toBeVisible();
  expect(screen.getByText('Only the score and totals were saved')).toBeVisible();
  expect(screen.queryByText(/flawless/i)).toBeNull();
});

it.each(['quartz', 'hello world', 'put'])('shows unavailable before selection for imported %s', targetWord => {
  const mistakes = [{ targetWord, cueText: 'I put my bag beside the door.', incorrectOptions: ['guess'] }];
  render(<QuizSummary questions={1} round={{ ...newRound(), mistakes }}
    targets={[{ mistakeIndex: 0, questionIndex: 2, wordIndex: 1 }]}
    replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  expect(screen.getByText('Meaning unavailable')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Meaning/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Replay/ })).toHaveAccessibleDescription('Meaning unavailable');
});

it('provides an offline meaning for every starter position, including repeated articles', () => {
  const cues = starter.tracks[0].cues;
  const mistakes = cues.flatMap(cue => quizWords(cue.text).map((word, wordIndex) => ({
    cueText: cue.text, cueId: cue.id, wordIndex, targetWord: cleanTargetWord(word), incorrectOptions: ['guess'],
  })));
  const targets = reviewTargets(mistakes, cues);
  render(<QuizSummary isStarter questions={6} round={{ ...newRound(), mistakes }} targets={targets}
    replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  const buttons = screen.getAllByRole('button', { name: /^Meaning of/ });
  expect(buttons).toHaveLength(41);
  const meanings = buttons.map(button => {
    fireEvent.click(button);
    const meaning = screen.getByRole('status').querySelector('span')!.textContent;
    expect(meaning).toMatch(/\w+ \w+/);
    expect(meaning).not.toMatch(/unavailable/i);
    return meaning;
  });
  expect(meanings[2]).toMatch(/train/);
  expect(meanings[6]).toMatch(/sea/);
  expect(meanings[16]).toMatch(/bag/);
  expect(meanings[23]).toMatch(/flat/);
  expect(meanings[32]).toMatch(/get off/);
  expect(meanings[33]).toMatch(/distance/);
  expect(meanings[39]).toMatch(/return/);
});

it.each([
  ['«TOUJOURS!»', 'French · always, still'],
  ['DORMEZ‑VOUS', 'French · are you sleeping?'],
])('looks up the whole reviewed term %s and consumes Back once', (targetWord, meaning) => {
  const mistakes = [{ targetWord, cueText: 'Example', incorrectOptions: ['guess'] }];
  const round = { ...newRound(), mistakes, correctAnswers: 1, totalAttempts: 2 };
  const exit = vi.fn();
  render(<QuizSummary questions={1} round={round} targets={[]} replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={exit}/>);
  const trigger = screen.getByRole('button', { name: 'Meaning of ' + targetWord });
  expect(screen.queryByText(meaning)).toBeNull();
  trigger.focus();
  fireEvent.click(trigger);
  expect(screen.getByText(meaning)).toBeVisible();
  act(() => { expect(window.tvBack?.()).toBe(true); });
  expect(screen.queryByText(meaning)).toBeNull();
  expect(trigger).toHaveFocus();
  expect(screen.getByText('1 of 2 submissions correct')).toBeVisible();
  expect(screen.getByText('guess')).toBeVisible();
  expect(exit).not.toHaveBeenCalled();
  expect(window.tvBack).toBeUndefined();
});

it.each([
  { attempts: 6, accuracy: '100%', perfect: true },
  { attempts: 7, accuracy: '86%', perfect: false },
])('describes six completed quiz questions in $attempts submissions', ({ attempts, accuracy, perfect }) => {
  const mistakes = perfect ? [] : [
    { targetWord: 'parcel', cueText: 'The parcel arrived today.', incorrectOptions: ['letter'] },
  ];
  const round = { ...newRound(), correctAnswers: 6, totalAttempts: attempts, mistakes };
  render(<QuizSummary questions={6} round={round} targets={[]} replay={vi.fn()}
    retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);

  expect(screen.getByText(`6 of ${attempts} submissions correct`)).toBeVisible();
  expect(screen.getByText(accuracy)).toBeVisible();
  expect(screen.getByText('Questions completed').nextElementSibling).toHaveTextContent('6 / 6');
  expect(screen.getByText('Wrong submissions').nextElementSibling).toHaveTextContent(String(attempts - 6));
  expect(screen.queryByText(/listening/i)).toBeNull();
  if (perfect) {
    expect(screen.getByText('You filled every blank correctly on your first try.')).toBeVisible();
  } else {
    expect(screen.queryByText(/first try/i)).toBeNull();
    expect(screen.getByText('parcel')).toBeVisible();
  }
});

it('keeps perfect submission accuracy separate from assisted spelling', () => {
  const round = { ...newRound(), assisted: true, correctAnswers: 1, totalAttempts: 1 };
  render(<QuizSummary questions={1} round={round} targets={[]} replay={vi.fn()}
    retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  expect(screen.getByText('100%')).toBeVisible();
  expect(screen.getByText(/Lesson complete · Assisted/)).toBeVisible();
  expect(screen.queryByText(/first try|flawless|perfect/i)).toBeNull();
});

it('focuses Retry for one missed word even if the review overflows, then restores replay focus', () => {
  const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(300);
  try {
    const mistakes = [{ targetWord: 'parcel', cueText: 'The parcel arrived.', incorrectOptions: ['letter'] }];
    const round = { ...newRound(), correctAnswers: 6, totalAttempts: 7, mistakes };
    const props = { questions: 6, round, targets: [{ mistakeIndex: 0, questionIndex: 0, wordIndex: 1 }],
      replay: vi.fn(), retry: vi.fn(), restart: vi.fn(), exit: vi.fn() };
    const { rerender } = render(<QuizSummary {...props}/>);
    expect(screen.getByText('Scroll')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry 1 missed word' })).toHaveFocus();
    rerender(<QuizSummary {...props} focusIndex={0}/>);
    expect(screen.getByRole('button', { name: 'Replay phrase for parcel' })).toHaveFocus();
  } finally {
    height.mockRestore();
  }
});

it('keeps silent review rows reachable with the remote when replay and meaning are unavailable', () => {
  const mistakes = ['quartz', 'toujours'].map(targetWord => ({
    targetWord, cueText: targetWord, incorrectOptions: ['guess'],
  }));
  const round = { ...newRound(), textOnly: true, mistakes, correctAnswers: 2, totalAttempts: 4 };
  const targets = mistakes.map((_, i) => ({ mistakeIndex: i, questionIndex: i, wordIndex: 0 }));
  render(<QuizSummary questions={2} round={round} targets={targets} focusIndex={0}
    replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={vi.fn()}/>);
  expect(screen.queryByText(/replay/i)).toBeNull();
  expect(screen.getByText('Meaning unavailable')).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Meaning of toujours' })).toBeVisible();
  expect(screen.getByText('2 of 4 submissions correct')).toBeVisible();
});

it('counts only pending targets while keeping the entire mistake history', () => {
  const mistakes = ['red', 'blue', 'unknown'].map(targetWord => ({
    targetWord, cueText: targetWord, incorrectOptions: ['guess'],
  }));
  const targets = [0, 1].map(index => ({ mistakeIndex: index, questionIndex: index, wordIndex: 0 }));
  const retry = vi.fn();
  const summary = (index: number) => <QuizSummary questions={3} targets={targets}
    round={{ ...newRound(), mistakes, drill: { index, total: 2, active: false, rejected: [], solved: false, textOnly: false } }}
    replay={vi.fn()} retry={retry} restart={vi.fn()} exit={vi.fn()}/>;
  const view = render(summary(1));
  expect(screen.getByRole('heading', { name: 'Words to revise (1)' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Resume 1 missed word' })).toHaveFocus();
  view.rerender(summary(2));
  expect(screen.getByRole('heading', { name: 'Review complete' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /Retry|Resume/ })).toBeNull();
  expect(screen.getAllByRole('article')).toHaveLength(3);
  expect(screen.getAllByRole('button', { name: /Replay phrase/ })).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Repeat review · 2 words' }));
  expect(retry).toHaveBeenCalledOnce();
});

it.each([
  ['typing', 'Typing practice'],
  ['mixed', 'Mixed practice · Multiple Choice and Typing'],
  ['multiple-choice', 'Word recognition'],
] as const)('labels Quiz results by submitted answers (%s)', (submissionMode, label) => {
  render(<QuizSummary questions={1} round={{ ...newRound(), submissionMode, totalAttempts: 2, correctAnswers: 2 }}
    targets={[]} replay={vi.fn()} retry={vi.fn()} restart={vi.fn()} exit={vi.fn()} />);
  expect(screen.getByText(label)).toBeVisible();
});
