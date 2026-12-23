import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { RecentProjectsList } from './RecentProjectsList';

describe('RecentProjectsList Component', () => {
  const projects = [
    {
      id: 'proj-1',
      youtubeVideoId: 'dQw4w9WgXcQ',
      youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Never Gonna Give You Up',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      tracks: [
        {
          id: 't1',
          languageCode: 'en',
          languageName: 'English',
          filename: 'subs.srt',
          format: 'srt' as const,
          cues: [{ id: 'c1', index: 0, startMs: 0, endMs: 1000, text: 'Hi', normalizedText: 'hi' }],
        },
      ],
    },
  ];

  it('renders project list and selects project on click', () => {
    const handleSelect = vi.fn();
    render(
      <RecentProjectsList
        projects={projects}
        onSelectProject={handleSelect}
        onDeleteProject={vi.fn()}
        onExportProject={vi.fn()}
      />
    );

    expect(screen.getByText('Never Gonna Give You Up')).toBeInTheDocument();
    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.getByText('1 line')).toBeVisible();

    const open = screen.getByRole('button', { name: 'Open Never Gonna Give You Up, subs.srt' });
    expect(screen.getByText('subs.srt')).toBeVisible();
    fireEvent.click(open);
    expect(handleSelect).toHaveBeenCalledWith(projects[0]);
  });
});
