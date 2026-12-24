import { z } from 'zod';
import { importProjectFromJson } from '../features/persistence/db';
import { parseSubtitleFile } from '../features/transcripts/subtitleParser';
import { extractYouTubeVideoId, YOUTUBE_ID_REGEX } from '../features/video/youtubeUrl';
import type { SubtitleTrack, VideoProject } from '../types/transcript';

const upload = z.object({
  filename: z.string().max(255), text: z.string().max(1024 * 1024),
  language: z.string().trim().max(64).optional(), title: z.string().max(100), url: z.string().max(4096),
});

export function importLesson(data: string): VideoProject {
  const { filename, text, title, language, url } = upload.parse(JSON.parse(data));
  let name = title.trim() || filename.replace(/\.[^.]+$/, '');
  let videoId: string;
  let tracks: SubtitleTrack[];
  if (/\.json$/i.test(filename)) {
    const { project } = importProjectFromJson(text);
    videoId = project.youtubeVideoId;
    name = project.title || name;
    tracks = project.tracks;
  } else {
    const video = extractYouTubeVideoId(url);
    if (!video) throw new Error('Check the YouTube link or video ID.');
    videoId = video.videoId;
    const format = filename.split('.').pop()?.toLowerCase();
    if (format !== 'csv' && format !== 'srt' && format !== 'vtt') throw new Error('Choose a CSV, SRT, VTT or JSON file.');
    tracks = [{ id: 'track', filename, format, languageName: language ?? '', languageCode: '',
      cues: parseSubtitleFile(text, filename) }];
  }
  if (!YOUTUBE_ID_REGEX.test(videoId)) throw new Error('Invalid YouTube video ID.');
  if (!tracks.length || tracks.some(track => !track.cues.length || track.cues.some((cue, i, all) =>
    cue.startMs < 0 || cue.endMs <= cue.startMs || !cue.text.trim()
    || (i > 0 && cue.startMs < all[i - 1].startMs)))) {
    throw new Error('Check that the subtitles have valid times and text.');
  }
  return createLesson(videoId, name, tracks);
}

export function createLesson(videoId: string, name: string, tracks: SubtitleTrack[]): VideoProject {
  // Use local IDs so an upload cannot overwrite another lesson or target the offline recording.
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), youtubeVideoId: videoId,
    youtubeUrl: 'https://www.youtube.com/watch?v=' + videoId, title: name.slice(0, 100) || videoId,
    createdAt: now, updatedAt: now, tracks };
}
