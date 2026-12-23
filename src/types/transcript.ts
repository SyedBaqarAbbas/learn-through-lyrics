import { z } from 'zod';

export const subtitleTrackSchema = z.object({
  id: z.string(),
  languageCode: z.string(),
  languageName: z.string(),
  filename: z.string(),
  format: z.enum(['srt', 'vtt', 'csv', 'lrc']),
  cues: z.array(z.object({
    id: z.string(),
    index: z.number(),
    startMs: z.number(),
    endMs: z.number(),
    text: z.string(),
    normalizedText: z.string(),
  })),
});

export type SubtitleTrack = z.infer<typeof subtitleTrackSchema>;
export type SubtitleCue = SubtitleTrack['cues'][number];

export interface VideoProject {
  id: string;
  youtubeVideoId: string;
  youtubeUrl: string;
  title?: string;
  createdAt: string;
  updatedAt: string;
  tracks: SubtitleTrack[];
}

export interface ActiveCueState {
  currentCue: SubtitleCue | null;
  previousCue: SubtitleCue | null;
  nextCue: SubtitleCue | null;
  currentCueIndex: number;
}
