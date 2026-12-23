import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { YouTubeUrlForm } from './YouTubeUrlForm';

describe('YouTubeUrlForm Component', () => {
  it('renders input field and button', () => {
    render(<YouTubeUrlForm onSubmit={vi.fn()} />);
    expect(screen.getByPlaceholderText(/paste a public youtube video url/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /upload subtitles/i })).toBeInTheDocument();
  });

  it('shows error message on empty submission', () => {
    render(<YouTubeUrlForm onSubmit={vi.fn()} />);
    const button = screen.getByRole('button', { name: /upload subtitles/i });
    fireEvent.click(button);
    expect(screen.getByText(/please paste a youtube video url/i)).toBeInTheDocument();
  });

  it('shows error message on invalid URL submission', () => {
    render(<YouTubeUrlForm onSubmit={vi.fn()} />);
    const input = screen.getByPlaceholderText(/paste a public youtube video url/i);
    fireEvent.change(input, { target: { value: 'invalid-url-string' } });
    const button = screen.getByRole('button', { name: /upload subtitles/i });
    fireEvent.click(button);
    expect(screen.getByText(/invalid youtube url/i)).toBeInTheDocument();
  });

  it('calls onSubmit with extracted video ID on valid URL', () => {
    const handleSubmit = vi.fn();
    render(<YouTubeUrlForm onSubmit={handleSubmit} />);
    const input = screen.getByPlaceholderText(/paste a public youtube video url/i);
    fireEvent.change(input, { target: { value: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } });
    const button = screen.getByRole('button', { name: /upload subtitles/i });
    fireEvent.click(button);

    expect(handleSubmit).toHaveBeenCalledWith('dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });
});
