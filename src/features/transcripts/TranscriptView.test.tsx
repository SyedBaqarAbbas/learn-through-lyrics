import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TranscriptView } from './TranscriptView';
import type { SubtitleCue } from '../../types/transcript';

describe('TranscriptView Component', () => {
  const cues: SubtitleCue[] = [
    { id: 'c1', index: 0, startMs: 1000, endMs: 3000, text: 'First subtitle', normalizedText: 'first subtitle' },
    { id: 'c2', index: 1, startMs: 4000, endMs: 7000, text: 'Second subtitle', normalizedText: 'second subtitle' },
  ];

  it('renders cue list and highlights active cue', () => {
    render(
      <TranscriptView
        cues={cues}
        activeCueIndex={1}
        completedCueIds={new Set()}
        onSeekToCue={vi.fn()}
      />
    );

    expect(screen.getByText('First subtitle')).toBeInTheDocument();
    expect(screen.getByText('Second')).toBeInTheDocument();
    expect(screen.getByText('subtitle')).toBeInTheDocument();
    expect(screen.getByText('00:04')).toBeInTheDocument();
  });

  it('triggers onSeekToCue when cue is clicked', () => {
    const handleSeek = vi.fn();
    render(
      <TranscriptView
        cues={cues}
        activeCueIndex={1}
        completedCueIds={new Set()}
        onSeekToCue={handleSeek}
      />
    );

    const firstCue = screen.getByText('First subtitle');
    fireEvent.click(firstCue);

    expect(handleSeek).toHaveBeenCalledWith(cues[0]);
  });

  it('hides lyrics for uncompleted cues during multiple-choice mode', () => {
    render(
      <TranscriptView
        cues={cues}
        activeCueIndex={0}
        completedCueIds={new Set(['c1'])}
        onSeekToCue={vi.fn()}
        mode="multiple-choice"
      />
    );

    // Completed active cue 'c1' text is rendered via WordHighlighter
    expect(screen.getByText('First')).toBeInTheDocument();
    expect(screen.getByText('subtitle')).toBeInTheDocument();
    // Uncompleted cue 'c2' text is hidden and replaced with masked indicator
    expect(screen.queryByText('Second subtitle')).not.toBeInTheDocument();
    expect(screen.getByText('••••••••••••')).toBeInTheDocument();
  });
});
