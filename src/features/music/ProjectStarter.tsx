import { useState } from 'react';
import { Link2, Search } from 'lucide-react';
import { PRODUCT_TAGLINE } from '../../config/branding';
import type { SubtitleTrack, VideoProject } from '../../types/transcript';
import { YouTubeUrlForm } from '../video/YouTubeUrlForm';
import { MusicSearch } from './MusicSearch';

const apiUrl = import.meta.env.VITE_MUSIC_API_URL?.replace(/\/+$/, '') || (import.meta.env.DEV ? '/api/music' : '');

export type ProjectVideo = Pick<VideoProject, 'youtubeVideoId' | 'youtubeUrl' | 'title'>;

interface ProjectStarterProps {
  onImport: (video: ProjectVideo) => void;
  onCreate: (video: ProjectVideo, track: SubtitleTrack) => Promise<void>;
}

export function ProjectStarter({ onImport, onCreate }: ProjectStarterProps) {
  const [searching, setSearching] = useState(false);
  return (
    <>
      <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto">
        {PRODUCT_TAGLINE} {apiUrl
          ? 'Search for a song or paste a YouTube link and add your own subtitles.'
          : <>Paste a YouTube URL, import CSV subtitles from <strong className="text-indigo-300 font-semibold">vidscript.co</strong> <span className="text-amber-300 font-mono text-xs">(Start, Duration, Text)</span>, and practice listening through interactive synchronized exercises.</>}
      </p>
      {apiUrl && (
        <div className="inline-flex gap-1 rounded-xl bg-slate-900 border border-slate-800 p-1 text-sm font-medium text-slate-400">
          <button type="button" aria-pressed={!searching} onClick={() => setSearching(false)}
            className="flex items-center gap-2 p-2 sm:px-4 rounded-lg aria-pressed:bg-slate-700 aria-pressed:text-white hover:text-white cursor-pointer">
            <Link2 className="hidden sm:block w-4 h-4" /> Paste link
          </button>
          <button type="button" aria-pressed={searching} onClick={() => setSearching(true)}
            className="flex items-center gap-2 p-2 sm:px-4 rounded-lg aria-pressed:bg-slate-700 aria-pressed:text-white hover:text-white cursor-pointer">
            <Search className="hidden sm:block w-4 h-4" /> Search music
            <span className="text-[10px] text-indigo-200 bg-indigo-500/20 rounded-md px-1.5 py-0.5">Experimental</span>
          </button>
        </div>
      )}
      <div className="pt-2">
        {searching ? (
          <MusicSearch apiUrl={apiUrl} onSelect={async (item, track) => {
            const video = {
              youtubeVideoId: item.videoId,
              youtubeUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
              title: `${item.title} — ${item.byline}`,
            };
            if (track) await onCreate(video, track);
            else onImport(video);
          }} />
        ) : (
          <YouTubeUrlForm onSubmit={(youtubeVideoId, youtubeUrl) => onImport({ youtubeVideoId, youtubeUrl })} />
        )}
      </div>
    </>
  );
}
