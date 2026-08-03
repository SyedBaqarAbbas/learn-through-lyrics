import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { calculateActiveWordIndex, WordHighlighter } from './WordHighlighter';

describe('WordHighlighter Component', () => {
  const cue = {
    id: 'c1',
    index: 0,
    startMs: 1000,
    endMs: 5000, // 4 seconds total
    text: 'One two three four', // 4 words => 1 second per word
    normalizedText: 'one two three four',
  };

  describe('calculateActiveWordIndex', () => {
    it('returns -1 before cue start', () => {
      expect(calculateActiveWordIndex(cue, 500, 4)).toBe(-1);
    });

    it('returns 0 for first second of playback', () => {
      expect(calculateActiveWordIndex(cue, 1000, 4)).toBe(0);
      expect(calculateActiveWordIndex(cue, 1500, 4)).toBe(0);
    });

    it('returns 1 for second second of playback', () => {
      expect(calculateActiveWordIndex(cue, 2000, 4)).toBe(1);
      expect(calculateActiveWordIndex(cue, 2500, 4)).toBe(1);
    });

    it('returns 2 for third second of playback', () => {
      expect(calculateActiveWordIndex(cue, 3000, 4)).toBe(2);
    });

    it('returns 3 for fourth second of playback', () => {
      expect(calculateActiveWordIndex(cue, 4000, 4)).toBe(3);
      expect(calculateActiveWordIndex(cue, 4800, 4)).toBe(3);
    });

    it('returns last word index after cue end', () => {
      expect(calculateActiveWordIndex(cue, 6000, 4)).toBe(3);
    });
  });

  describe('Rendering', () => {
    it('renders all words and highlights active word', () => {
      render(<WordHighlighter cue={cue} currentTimeMs={2500} />);

      expect(screen.getByText('One')).toBeInTheDocument();
      expect(screen.getByText('two')).toBeInTheDocument();
      expect(screen.getByText('three')).toBeInTheDocument();
      expect(screen.getByText('four')).toBeInTheDocument();

      // Word 'two' is active (index 1)
      const wordTwo = screen.getByText('two');
      expect(wordTwo.className).toContain('text-amber-300');
    });
  });
});
