import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { KaraokeMode } from './KaraokeMode';

describe('KaraokeMode Component', () => {
  const currentCue = { id: 'c2', index: 1, startMs: 4000, endMs: 7000, text: 'Active Karaoke Line', normalizedText: 'active karaoke line' };
  const prevCue = { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'Previous Line', normalizedText: 'previous line' };
  const nextCue = { id: 'c3', index: 2, startMs: 8000, endMs: 10000, text: 'Next Line', normalizedText: 'next line' };

  it('renders active karaoke line and surrounding cue previews', () => {
    render(
      <KaraokeMode
        currentCue={currentCue}
        previousCue={prevCue}
        nextCue={nextCue}
        isPlaying={false}
        onTogglePlay={vi.fn()}
        onReplayLine={vi.fn()}
        onPrevLine={vi.fn()}
        onNextLine={vi.fn()}
      />
    );

    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Karaoke')).toBeInTheDocument();
    expect(screen.getByText('Previous Line')).toBeInTheDocument();
    expect(screen.getByText('Next Line')).toBeInTheDocument();
  });
});
