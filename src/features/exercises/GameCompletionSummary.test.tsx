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
    expect(screen.getByText('love')).toBeInTheDocument();
    expect(screen.getByText('"All you need is love"')).toBeInTheDocument();
    expect(screen.getByText('like')).toBeInTheDocument();
    expect(screen.getByText('need')).toBeInTheDocument();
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
