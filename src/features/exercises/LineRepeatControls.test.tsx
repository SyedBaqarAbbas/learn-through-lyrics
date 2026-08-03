import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LineRepeatControls, CUE_REPLAY_LEAD_IN_MS } from './LineRepeatControls';

describe('LineRepeatControls Component', () => {
  const currentCue = { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'Test subtitle line', normalizedText: 'test subtitle line' };

  it('renders repeat mode options and triggers replay with lead-in offset', () => {
    const handleReplay = vi.fn();
    const handleSetRepeat = vi.fn();

    render(
      <LineRepeatControls
        currentCue={currentCue}
        repeatState={{ mode: 'off', count: 0 }}
        playbackSpeed={1}
        onSetRepeatMode={handleSetRepeat}
        onReplayLine={handleReplay}
        onPrevLine={vi.fn()}
        onNextLine={vi.fn()}
        onChangeSpeed={vi.fn()}
      />
    );

    const replayBtn = screen.getByRole('button', { name: /replay \(r\)/i });
    fireEvent.click(replayBtn);
    expect(handleReplay).toHaveBeenCalledWith(CUE_REPLAY_LEAD_IN_MS);

    const repeat3xBtn = screen.getByRole('button', { name: /repeat 3x/i });
    fireEvent.click(repeat3xBtn);
    expect(handleSetRepeat).toHaveBeenCalledWith({ mode: 'three', count: 3 });
  });
});
