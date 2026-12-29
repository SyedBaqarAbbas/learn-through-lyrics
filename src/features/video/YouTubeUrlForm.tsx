import React, { useState } from 'react';
import { extractYouTubeVideoId } from './youtubeUrl';
import { ArrowRightIcon, LinkIcon, YoutubeIcon, AlertCircleIcon } from '../../components/icons';

interface YouTubeUrlFormProps {
  onSubmit: (videoId: string, normalizedUrl: string) => void | Promise<void>;
  unavailableVideoId?: string;
  isLoading?: boolean;
  draft?: { url: string; setUrl: (url: string) => void };
}

export const YouTubeUrlForm: React.FC<YouTubeUrlFormProps> = ({ onSubmit, unavailableVideoId, isLoading = false, draft }) => {
  const [localUrl, setLocalUrl] = useState('');
  const urlInput = draft?.url ?? localUrl;
  const setUrlInput = draft?.setUrl ?? setLocalUrl;
  const [error, setError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Please paste a YouTube video URL.');
      return;
    }

    const extracted = extractYouTubeVideoId(trimmed);
    if (!extracted) {
      setError('Invalid YouTube URL. Supported formats include youtube.com/watch?v=..., youtu.be/..., shorts/..., or embed/...');
      return;
    }

    if (extracted.videoId === unavailableVideoId) {
      setError('This is the same video. Choose a different recording.');
      return;
    }

    try {
      const pending = onSubmit(extracted.videoId, extracted.normalizedUrl);
      if (pending) {
        setSaving(true);
        await pending;
      }
    } catch {
      setError('Could not save the new lesson. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="video-link w-full max-w-2xl mx-auto space-y-3">
      <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 bg-slate-900/90 rounded-2xl border border-slate-800/80 shadow-xl focus-within:border-indigo-500/50 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
        <div className="flex items-center pl-3 pr-1 text-slate-400 gap-2.5">
          <YoutubeIcon className="w-5 h-5 text-red-500 shrink-0" />
          <LinkIcon className="w-4 h-4 text-slate-500 shrink-0 hidden sm:block" />
        </div>
        <input
          type="text"
          value={urlInput}
          onChange={(e) => {
            setUrlInput(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Paste a public YouTube video URL..."
          className="flex-1 bg-transparent border-none text-slate-100 placeholder-slate-500 focus:outline-none px-2 py-3 text-base"
          disabled={isLoading || saving}
          aria-label="Paste a public YouTube video URL"
        />
        <button
          type="submit"
          disabled={isLoading || saving}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white font-medium rounded-xl transition-all shadow-lg shadow-indigo-600/20 cursor-pointer disabled:cursor-not-allowed text-sm whitespace-nowrap"
        >
          <span>{unavailableVideoId ? 'Use this recording' : 'Upload subtitles'}</span>
          <ArrowRightIcon className="w-4 h-4" />
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm animate-in fade-in slide-in-from-top-1 duration-150">
          <AlertCircleIcon className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </form>
  );
};
