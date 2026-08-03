import { z } from 'zod';

export const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export interface ExtractedYouTubeInfo {
  videoId: string;
  normalizedUrl: string;
}

export const youtubeUrlSchema = z.string().trim().min(1, 'Please enter a YouTube video URL').transform((val, ctx) => {
  const parsed = extractYouTubeVideoId(val);
  if (!parsed) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Invalid YouTube URL. Please provide a valid watch, short, embed, or short link.',
    });
    return z.NEVER;
  }
  return parsed;
});

/**
 * Extracts YouTube Video ID from supported URL patterns or raw ID.
 */
export function extractYouTubeVideoId(input: string): ExtractedYouTubeInfo | null {
  if (!input || typeof input !== 'string') return null;

  const trimmed = input.trim();
  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return {
      videoId: trimmed,
      normalizedUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  let url: URL;
  try {
    // Add protocol if user typed www.youtube.com without https://
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    url = new URL(withProtocol);
  } catch {
    return null;
  }

  const hostname = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const pathname = url.pathname;

  let videoId: string | null = null;

  if (hostname === 'youtube.com' || hostname === 'youtube-nocookie.com') {
    if (pathname === '/watch') {
      videoId = url.searchParams.get('v');
    } else if (pathname.startsWith('/shorts/')) {
      videoId = pathname.split('/shorts/')[1]?.split('/')[0] || null;
    } else if (pathname.startsWith('/embed/')) {
      videoId = pathname.split('/embed/')[1]?.split('/')[0] || null;
    } else if (pathname.startsWith('/v/')) {
      videoId = pathname.split('/v/')[1]?.split('/')[0] || null;
    }
  } else if (hostname === 'youtu.be') {
    videoId = pathname.substring(1).split('/')[0] || null;
  }

  if (videoId) {
    // Strip trailing query params or hash if attached to pathname extraction
    videoId = videoId.split('?')[0].split('&')[0].split('#')[0];
    if (YOUTUBE_ID_REGEX.test(videoId)) {
      return {
        videoId,
        normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    }
  }

  return null;
}
