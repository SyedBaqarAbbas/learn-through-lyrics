import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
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
