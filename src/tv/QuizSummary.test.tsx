import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { newRound } from './round';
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

it.each([
  ['«TOUJOURS!»', 'French · always, still'],
  ['DORMEZ‑VOUS', 'French · are you sleeping?'],
  ['quartz', 'Meaning unavailable in the offline glossary.'],
  ['hello world', 'Meaning unavailable in the offline glossary.'],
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
