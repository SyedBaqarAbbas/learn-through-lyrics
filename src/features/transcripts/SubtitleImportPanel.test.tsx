import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SubtitleImportPanel } from './SubtitleImportPanel';

describe('SubtitleImportPanel Component', () => {
  const testUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

  it('renders guided steps, copy button, and upload zone', () => {
    render(<SubtitleImportPanel youtubeUrl={testUrl} onTrackImported={vi.fn()} />);
    expect(screen.getByText(/import subtitles for learning/i)).toBeInTheDocument();
    expect(screen.getByText(testUrl)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open downloader \(vidscript\.co\)/i })).toBeInTheDocument();
    expect(screen.getByText(/drag & drop your/i)).toBeInTheDocument();
  });

  it('copies YouTube URL when copy button clicked', async () => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    });

    render(<SubtitleImportPanel youtubeUrl={testUrl} onTrackImported={vi.fn()} />);
    const copyButton = screen.getByRole('button', { name: /copy/i });
    fireEvent.click(copyButton);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(testUrl);
    await waitFor(() => {
      expect(screen.getByText(/copied!/i)).toBeInTheDocument();
    });
  });

  it('parses valid uploaded SRT file and triggers onTrackImported', async () => {
    const handleImport = vi.fn();
    const { container } = render(<SubtitleImportPanel youtubeUrl={testUrl} onTrackImported={handleImport} />);

    const srtContent = `1
00:00:01,000 --> 00:00:03,000
Test subtitle cue line`;

    const file = new File([srtContent], 'test.srt', { type: 'text/plain' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(handleImport).toHaveBeenCalledTimes(1);
      const track = handleImport.mock.calls[0][0];
      expect(track.filename).toBe('test.srt');
      expect(track.cues).toHaveLength(1);
      expect(track.cues[0].text).toBe('Test subtitle cue line');
    });
  });

  it('parses valid uploaded CSV file and triggers onTrackImported', async () => {
    const handleImport = vi.fn();
    const { container } = render(<SubtitleImportPanel youtubeUrl={testUrl} onTrackImported={handleImport} />);

    const csvContent = `Start,Duration,Text
1.5,3.0,"CSV subtitle line"`;

    const file = new File([csvContent], 'test.csv', { type: 'text/csv' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(handleImport).toHaveBeenCalledTimes(1);
      const track = handleImport.mock.calls[0][0];
      expect(track.filename).toBe('test.csv');
      expect(track.format).toBe('csv');
      expect(track.cues).toHaveLength(1);
      expect(track.cues[0].text).toBe('CSV subtitle line');
    });
  });
});
