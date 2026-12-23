import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameCompletionSummary } from './GameCompletionSummary';
import { useLearningStore } from '../../stores/useLearningStore';

describe('GameCompletionSummary Component', () => {
  beforeEach(() => {
    useLearningStore.setState({
      score: 100,
      totalAttempts: 10,
      correctAnswers: 10,
      completedCueIds: new Set(['c1', 'c2']),
      mistakes: [],
    });
  });

  it('renders flawless victory banner when accuracy is 100% and no mistakes', () => {
    render(
      <GameCompletionSummary
        totalCues={10}
        onRestartGame={vi.fn()}
      />
    );

    expect(screen.getByText('Flawless Victory!')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('Flawless Listening!')).toBeInTheDocument();
  });

  it('renders words to revise when mistakes exist', () => {
    useLearningStore.setState({
      score: 80,
      totalAttempts: 12,
      correctAnswers: 10,
      mistakes: [
        {
          targetWord: 'love',
          cueText: 'All you need is love',
          incorrectOptions: ['like', 'need'],
        },
      ],
    });

    render(
      <GameCompletionSummary
        totalCues={10}
        onRestartGame={vi.fn()}
      />
    );

    expect(screen.getByText('Great Effort!')).toBeInTheDocument();
    const before = useLearningStore.getState();
    fireEvent.click(screen.getByRole('button', { name: /meaning of love/i }));
    expect(screen.getByText(/deep affection/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /close meaning/i }));
    expect(useLearningStore.getState()).toBe(before);
    expect(screen.getByText('"All you need is love"')).toBeInTheDocument();
    expect(screen.getByText('like')).toBeInTheDocument();
    expect(screen.getByText('need')).toBeInTheDocument();
  });

  it('counts each blank and retry separately from questions and unique words', () => {
    useLearningStore.setState({
      correctAnswers: 7, totalAttempts: 9,
      mistakes: [{ targetWord: 'wish', cueText: 'I wish', incorrectOptions: ['think', 'hope'] }],
    });
    render(<GameCompletionSummary totalCues={3} onRestartGame={vi.fn()} />);
    expect(screen.getByText(/7 of 9 answers correct/)).toBeVisible();
    expect(screen.getByText('78%')).toBeVisible();
    expect(screen.getByText('3 / 3')).toBeVisible();
    expect(screen.getByText('Wrong answers').parentElement).toHaveTextContent('2');
    expect(screen.getByText('Words to Revise (1)')).toBeVisible();
  });

  it('triggers onRestartGame callback when Play Again button is clicked', () => {
    const handleRestart = vi.fn();
    render(
      <GameCompletionSummary
        totalCues={10}
        onRestartGame={handleRestart}
      />
    );

    const restartBtn = screen.getByText('Play Again / Replay Game');
    fireEvent.click(restartBtn);

    expect(handleRestart).toHaveBeenCalledTimes(1);
  });
});
