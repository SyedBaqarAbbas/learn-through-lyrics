import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { newRound } from './round';
import { QuizSummary } from './QuizSummary';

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
