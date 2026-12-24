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
