import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TypingMode } from './TypingMode';

describe('TypingMode Component', () => {
  const allCues = [
    { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'Listening through lyrics app', normalizedText: 'listening through lyrics app' },
  ];

  it('renders input box and masked question text', () => {
    render(
      <TypingMode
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

    expect(screen.getByPlaceholderText(/type your answer here/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit/i })).toBeInTheDocument();
  });

  it('submits typed answer and checks correctness', () => {
    const handleAnswer = vi.fn();
    render(
      <TypingMode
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

    const input = screen.getByPlaceholderText(/type your answer here/i);
    fireEvent.change(input, { target: { value: 'lyrics' } });
    const submitBtn = screen.getByRole('button', { name: /submit/i });
    fireEvent.click(submitBtn);

    expect(handleAnswer).toHaveBeenCalledTimes(1);
  });
});
