import { z } from 'zod';
import { YOUTUBE_ID_REGEX } from '../video/youtubeUrl.ts';

export const searchQuery = z.string().trim().min(1).max(120);
export const searchKind = z.enum(['songs', 'videos']);
export type SearchKind = z.infer<typeof searchKind>;

export const recordingSchema = z.object({
  title: z.string().trim().min(1).max(250),
  artist: z.string().trim().min(1).max(250),
  duration: z.int().positive().max(3600),
});
export type Recording = z.infer<typeof recordingSchema>;

export const resultSchema = recordingSchema.extend({
  videoId: z.string().regex(YOUTUBE_ID_REGEX),
  detail: z.string().trim().min(1).max(500).optional().catch(undefined),
  byline: z.string().trim().min(1).max(500),
});
export type MusicResult = z.infer<typeof resultSchema>;
