import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MultipleChoiceMode } from './MultipleChoiceMode';
import { generateMultipleChoiceQuestion } from './exerciseGenerator';

describe('Multiple Choice Exercises', () => {
  const allCues = [
    { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'Learning languages through music and lyrics', normalizedText: 'learning languages through music and lyrics' },
    { id: 'c2', index: 1, startMs: 4000, endMs: 7000, text: 'Sing along with your favorite song', normalizedText: 'sing along with your favorite song' },
  ];

  it('generates multiple choice question deterministically', () => {
    const q1 = generateMultipleChoiceQuestion(allCues[0], allCues, 'intermediate', 12345);
    const q2 = generateMultipleChoiceQuestion(allCues[0], allCues, 'intermediate', 12345);

    expect(q1).not.toBeNull();
    expect(q1).toEqual(q2); // deterministic
    expect(q1?.options).toHaveLength(4);
    expect(q1?.options).toContain(q1?.targetWord);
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

    expect(screen.getByText(/fill in the blank/i)).toBeInTheDocument();
    // 4 option buttons (1, 2, 3, 4)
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
});
