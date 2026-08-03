import { describe, it, expect } from 'vitest';
import { extractYouTubeVideoId, youtubeUrlSchema } from './youtubeUrl';

describe('YouTube URL Parser', () => {
  const validId = 'dQw4w9WgXcQ';

  it('extracts ID from standard watch URL', () => {
    const result = extractYouTubeVideoId(`https://www.youtube.com/watch?v=${validId}`);
    expect(result).toEqual({
      videoId: validId,
      normalizedUrl: `https://www.youtube.com/watch?v=${validId}`,
    });
  });

  it('extracts ID from watch URL with extra parameters', () => {
    const result = extractYouTubeVideoId(`https://www.youtube.com/watch?v=${validId}&t=120s&feature=shared`);
    expect(result?.videoId).toBe(validId);
  });

  it('extracts ID from short URL (youtu.be)', () => {
    const result = extractYouTubeVideoId(`https://youtu.be/${validId}?si=abcdef123`);
    expect(result?.videoId).toBe(validId);
  });

  it('extracts ID from shorts URL', () => {
    const result = extractYouTubeVideoId(`https://www.youtube.com/shorts/${validId}`);
    expect(result?.videoId).toBe(validId);
  });

  it('extracts ID from embed URL', () => {
    const result = extractYouTubeVideoId(`https://www.youtube.com/embed/${validId}`);
    expect(result?.videoId).toBe(validId);
  });

  it('handles raw 11-char video ID', () => {
    const result = extractYouTubeVideoId(validId);
    expect(result?.videoId).toBe(validId);
  });

  it('returns null for invalid or malformed URLs', () => {
    expect(extractYouTubeVideoId('https://vimeo.com/123456789')).toBeNull();
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=tooShort')).toBeNull();
    expect(extractYouTubeVideoId('not a url')).toBeNull();
    expect(extractYouTubeVideoId('')).toBeNull();
  });

  it('validates via Zod schema', () => {
    const validRes = youtubeUrlSchema.safeParse(`https://youtu.be/${validId}`);
    expect(validRes.success).toBe(true);
    if (validRes.success) {
      expect(validRes.data.videoId).toBe(validId);
    }

    const invalidRes = youtubeUrlSchema.safeParse('not-a-valid-youtube-url');
    expect(invalidRes.success).toBe(false);
  });
});
