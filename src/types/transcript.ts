export interface SubtitleCue {
  id: string;
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  normalizedText: string;
}

export interface SubtitleTrack {
  id: string;
  languageCode: string;
  languageName: string;
  filename: string;
  format: 'srt' | 'vtt' | 'csv';
  cues: SubtitleCue[];
}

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
