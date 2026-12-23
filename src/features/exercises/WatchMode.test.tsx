import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useLearningStore } from '../../stores/useLearningStore';
import { WatchMode } from './WatchMode';

describe('WatchMode Component', () => {
  const mockCue = {
    id: 'c1',
    index: 0,
    startMs: 1000,
    endMs: 3000,
    text: 'Hello, world!',
    normalizedText: 'hello world',
  };

  it('opens a meaning only while paused and returns to the same highlighted word', () => {
    useLearningStore.setState({ currentTimeMs: 1500 });
    const props = {
      currentCue: { ...mockCue, text: 'Toujours, xyzzy' },
      subtitlesVisible: true, playbackSpeed: 1,
      onTogglePlay: vi.fn(), onToggleSubtitles: vi.fn(), onReplayLine: vi.fn(),
      onPrevLine: vi.fn(), onNextLine: vi.fn(), onChangeSpeed: vi.fn(),
    };
    const { rerender } = render(<WatchMode {...props} isPlaying />);
    expect(screen.queryByRole('button', { name: /meaning/i })).toBeNull();
    rerender(<WatchMode {...props} isPlaying={false} />);
    const word = screen.getByRole('button', { name: /meaning of toujours/i });
    expect(word).toHaveClass('text-amber-300');
    fireEvent.click(word);
    expect(screen.getByText(/always, still/)).toBeVisible();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(word).toHaveFocus();
    expect(screen.queryByText(/always, still/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /meaning of xyzzy/i }));
    expect(screen.getByText(/meaning unavailable/i)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /close meaning/i }));
    expect(useLearningStore.getState().currentTimeMs).toBe(1500);
    expect(props.onTogglePlay).not.toHaveBeenCalled();
    expect(props.onReplayLine).not.toHaveBeenCalled();
  });

  it('renders current subtitle line when visible', () => {
    render(
      <WatchMode
        currentCue={mockCue}
        isPlaying={false}
        subtitlesVisible={true}
        playbackSpeed={1}
        onTogglePlay={vi.fn()}
        onToggleSubtitles={vi.fn()}
        onReplayLine={vi.fn()}
        onPrevLine={vi.fn()}
        onNextLine={vi.fn()}
        onChangeSpeed={vi.fn()}
      />
    );

    expect(screen.getByText('Hello,')).toBeInTheDocument();
    expect(screen.getByText('world!')).toBeInTheDocument();
  });

  it('hides subtitle text when subtitlesVisible is false', () => {
    render(
      <WatchMode
        currentCue={mockCue}
        isPlaying={false}
        subtitlesVisible={false}
        playbackSpeed={1}
        onTogglePlay={vi.fn()}
        onToggleSubtitles={vi.fn()}
        onReplayLine={vi.fn()}
        onPrevLine={vi.fn()}
        onNextLine={vi.fn()}
        onChangeSpeed={vi.fn()}
      />
    );

    expect(screen.queryByText('Hello,')).not.toBeInTheDocument();
    expect(screen.getByText(/subtitles hidden/i)).toBeInTheDocument();
  });

  it('triggers controls when buttons clicked', () => {
    const handleReplay = vi.fn();
    const handleToggleSub = vi.fn();

    render(
      <WatchMode
        currentCue={mockCue}
        isPlaying={false}
        subtitlesVisible={true}
        playbackSpeed={1}
        onTogglePlay={vi.fn()}
        onToggleSubtitles={handleToggleSub}
        onReplayLine={handleReplay}
        onPrevLine={vi.fn()}
        onNextLine={vi.fn()}
        onChangeSpeed={vi.fn()}
      />
    );

    const replayButton = screen.getByTitle(/replay current line/i);
    fireEvent.click(replayButton);
    expect(handleReplay).toHaveBeenCalledTimes(1);

    const subToggle = screen.getByTitle(/toggle subtitles/i);
    fireEvent.click(subToggle);
    expect(handleToggleSub).toHaveBeenCalledTimes(1);
  });
});
