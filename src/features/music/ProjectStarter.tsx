import type { HomeLibrary } from '../persistence/home';
import { useState } from 'react';
import { Link2, Search } from 'lucide-react';
import type { SubtitleTrack, VideoProject } from '../../types/transcript';
import { YouTubeUrlForm } from '../video/YouTubeUrlForm';
import { useRecordingChecks } from './useRecordingChecks';
import { MusicSearch, SearchInstead } from './MusicSearch';

const apiUrl = import.meta.env.VITE_MUSIC_API_URL?.replace(/\/+$/, '') || (import.meta.env.DEV ? '/api/music' : '');

export type ProjectVideo = Pick<VideoProject, 'youtubeVideoId' | 'youtubeUrl' | 'title'> & { durationMs?: number };

interface ProjectStarterProps {
  modern?: boolean;
  library?: HomeLibrary;
  onResume: (project: VideoProject) => Promise<void>;
  onImport: (video: ProjectVideo) => void;
  onCreate: (video: ProjectVideo, track: SubtitleTrack) => Promise<void>;
}

export function ProjectStarter({ modern, library, onResume, onImport, onCreate }: ProjectStarterProps) {
  const checks = useRecordingChecks();
  const [searching, setSearching] = useState(Boolean(apiUrl));
  // Keep the original link, including any timestamps, across mode changes.
  const [url, setUrl] = useState('');
  const importLink = (youtubeVideoId: string, youtubeUrl: string) => onImport({ youtubeVideoId, youtubeUrl });

  return (
    <>
      {modern && <h2 className="search-title">{searching ? 'Find a song' : 'Add a video'}</h2>}
      <p className={`search-description ${searching && library?.projects.length ? "max-sm:sr-only" : ""} text-base sm:text-lg text-slate-300 max-w-2xl mx-auto`}>
        {searching
          ? 'Find a song and fill in the missing words. Songs with synced lyrics need no file.'
          : 'Paste a YouTube link. On the next screen, you’ll need to upload a CSV, SRT or VTT subtitle file.'}
      </p>
      {apiUrl && (
        <div className="source-tabs inline-flex gap-1 rounded-xl bg-slate-900 border border-slate-800 p-1 text-sm font-medium text-slate-400">
          <button type="button" aria-pressed={searching} onClick={() => setSearching(true)}
            className="flex items-center gap-2 p-2 sm:px-4 rounded-lg aria-pressed:bg-slate-700 aria-pressed:text-white hover:text-white cursor-pointer">
            <Search className="w-4 h-4" /> Search music
          </button>
          <button type="button" aria-pressed={!searching} onClick={() => setSearching(false)}
            className="flex items-center gap-2 p-2 sm:px-4 rounded-lg aria-pressed:bg-slate-700 aria-pressed:text-white hover:text-white cursor-pointer">
            <Link2 className="w-4 h-4" /> Paste link
          </button>
        </div>
      )}
      <div className="source-input pt-2">
        {searching ? (
          <MusicSearch
            modern={modern}
            checks={checks}
            library={library}
            onResume={onResume}
            apiUrl={apiUrl}
            autoFocus={!!url}
            onLinkChange={setUrl}
            onImportLink={importLink}
            onSelect={async (item, track) => {
              const video = {
                youtubeVideoId: item.videoId,
                durationMs: item.duration * 1000,
                youtubeUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
                title: `${item.title} — ${item.byline}`,
              };
              if (track) await onCreate(video, track);
              else onImport(video);
            }}
          />
        ) : (
          <>
            <YouTubeUrlForm draft={{ url, setUrl }} onSubmit={importLink} />
            {apiUrl && <SearchInstead onClick={() => setSearching(true)} />}
          </>
        )}
      </div>
    </>
  );
}
