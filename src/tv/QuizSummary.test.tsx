import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useLearningStore } from '../stores/useLearningStore';
import { QuizSummary } from './QuizSummary';

it('keeps the grade for an older quiz without claiming its lost answers were correct', () => {
  useLearningStore.setState({
    score: 206, correctAnswers: 22, totalAttempts: 29, mistakes: [],
  });
  render(<QuizSummary lines={22} restart={vi.fn()} exit={vi.fn()}/>);
  expect(screen.getByText('Great Effort!')).toBeVisible();
  expect(screen.getByText('76%')).toBeVisible();
  expect(screen.getByText('7')).toBeVisible();
  expect(screen.getByText('Only the score and totals were saved')).toBeVisible();
  expect(screen.queryByText(/flawless/i)).toBeNull();
});
