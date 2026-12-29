import { lessonIdentity, type HomeLibrary } from '../persistence/home';
import { useEffect, useRef, useState } from 'react';
import { ChevronRight, LoaderCircle, Search } from 'lucide-react';
import { subtitleTrackSchema, type SubtitleTrack, type VideoProject } from '../../types/transcript';
import { extractYouTubeVideoId } from '../video/youtubeUrl';
import { searchQuery, type MusicResult, type SearchKind } from './api';
import { retryLabels, type RecordingChecks } from './useRecordingChecks';
import { searchResults, type SearchResult } from './searchResults';

const initialCount = 8;

interface MusicSearchProps {
  modern?: boolean;
  checks: RecordingChecks;
  library?: HomeLibrary;
  onResume: (project: VideoProject) => Promise<void>;
  apiUrl: string;
  autoFocus: boolean;
  onLinkChange: (url: string) => void;
  onImportLink: (videoId: string, url: string) => void;
  onSelect: (result: MusicResult, track?: SubtitleTrack) => Promise<void>;
}

// Song titles can look like an eleven-character video ID. Only route links
// to the importer here. The dedicated paste form also accepts raw IDs.
function looksLikeLink(value: string) {
  return /^(?:[a-z]+:\/\/|www\.|(?:m\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)(?:[/?#]|$))/i.test(value.trim());
}

export function SearchInstead({ onClick }: { onClick: () => void }) {
  return (
    <p className="mt-3 text-sm text-slate-300">
      No subtitle file?{' '}
      <button type="button" onClick={onClick}
        className="font-semibold text-indigo-300 hover:underline cursor-pointer">
        Search by title instead
      </button>
    </p>
  );
}

export function MusicSearch({ modern, checks, library, onResume, apiUrl, autoFocus, onLinkChange, onImportLink, onSelect }: MusicSearchProps) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind>('songs');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [expanded, setExpanded] = useState(false);
  const remaining = results.length - initialCount;
  const projects = library?.projects ?? [];
  const savedIds = new Set(projects.map(project => project.youtubeVideoId));
  const hiddenReady = results.slice(initialCount).filter(item =>
    savedIds.has(item.videoId) || checks.outcomes.get(item.videoId) === 'matched').length;
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('');
  const [selection, setSelection] = useState<{ id: string; saved?: 'choose' | 'opening'; error?: string } | null>(null);
  const isLink = looksLikeLink(query);
  const searchInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    // Returning to a preserved search must not leave a canceled lookup spinning.
    if (request.current?.signal.aborted) {
      setSearching(false);
      setSelection(previous => previous?.error ? previous : null);
    }
    return () => request.current?.abort();
  }, []);

  function startRequest() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    return controller.signal;
  }

  async function load(path: string, params: URLSearchParams, signal: AbortSignal) {
    const response = await fetch(`${apiUrl}/${path}?${params}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) throw new Error();
    return response.json();
  }

  async function search(filter: SearchKind) {
    const signal = startRequest();
    setSelection(null);
    setResults([]);
    setExpanded(false);
    if (isLink) {
      const video = extractYouTubeVideoId(query);
      if (video) onImportLink(video.videoId, video.normalizedUrl);
      else setMessage('Enter a public YouTube video link, a song title or an artist.');
      return;
    }
    const input = searchQuery.safeParse(query);
    if (!input.success) {
      setMessage(query.trim() ? 'Use up to 120 characters for music search.' : 'Enter a song title or artist.');
      return;
    }
    setSearching(true);
    setMessage('');
    try {
      const params = new URLSearchParams({ q: input.data, kind: filter });
      if (filter === 'songs') params.set('more', '1');
      const items = searchResults(await load('search', params, signal), input.data, filter);
      if (signal.aborted) return;
      setResults(items);
      if (!items.length) setMessage(filter === 'songs'
        ? 'No songs found. Add the artist’s name or switch to Videos to keep your search.'
        : 'No videos found. Try another title or artist.');
    } catch {
      if (!signal.aborted) setMessage('YouTube Music search is unavailable. Try again or paste a YouTube link.');
    } finally {
      if (!signal.aborted) setSearching(false);
    }
  }

  async function resume(project: VideoProject) {
    const signal = startRequest();
    const id = project.youtubeVideoId;
    setSelection({ id, saved: 'opening' });
    try {
      await onResume(project);
    } catch {
      if (!signal.aborted) setSelection({ id, saved: 'choose', error: 'Couldn’t open saved progress. Select the lesson to retry.' });
    }
  }

  async function select(item: MusicResult) {
    const signal = startRequest();
    const { videoId: id, title, artist, duration } = item;
    setSelection({ id });
    const params = new URLSearchParams({ title, artist, duration: String(duration) });
    let track: SubtitleTrack | null;
    try {
      track = subtitleTrackSchema.nullable().parse(await load('lyrics', params, signal));
    } catch {
      if (signal.aborted) return;
      checks.remember(id, 'unavailable');
      setSelection({ id, error: projects.some(project => project.youtubeVideoId === id)
        ? 'Couldn’t reach the lyrics service. Choose Check fresh lyrics to retry.'
        : 'Couldn’t reach the lyrics service. Select the track to retry.' });
      return;
    }
    if (signal.aborted) return;
    const matched = track && track.cues.length >= 2 ? track : null;
    checks.remember(id, matched ? 'matched' : 'missing');
    if (!matched) {
      setSelection({ id, error: 'No synced lyrics matched this recording. Try another version or add your own subtitles.' });
      return;
    }
    try {
      await onSelect(item, matched);
    } catch {
      if (!signal.aborted) setSelection({ id, error: 'Couldn’t open this lesson. Check browser storage and select the track to retry.' });
    }
  }

  return (
    <div className="music-search max-w-2xl mx-auto space-y-4 text-left">
      <form onSubmit={event => { event.preventDefault(); search(kind); }}
        className="flex items-center gap-2 p-2 bg-slate-900/90 rounded-2xl border border-slate-800 shadow-xl focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
        <Search className="w-5 h-5 text-slate-400 shrink-0 ml-2" />
        <input
          type="search"
          ref={searchInput}
          autoFocus={autoFocus}
          aria-label="Song title or artist"
          placeholder={modern ? 'Song, artist or link' : 'Song title, artist or paste a public YouTube video URL'}
          value={query}
          onChange={event => {
            request.current?.abort();
            const value = event.target.value;
            if (looksLikeLink(value)) onLinkChange(value);
            setQuery(value);
            setResults([]);
            setSelection(null);
            setSearching(false);
            setMessage('');
          }}
          className="min-w-0 flex-1 outline-none px-1 py-3 text-base text-slate-100 placeholder-slate-400"
        />
        <button type="submit" disabled={searching}
          className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl py-3 px-4 sm:px-6 text-sm font-medium cursor-pointer disabled:opacity-60">
          {isLink ? 'Upload subtitles' : 'Search'}
        </button>
      </form>

      {!isLink && <div className="search-filter flex items-center gap-2 text-sm">
        {(['songs', 'videos'] as const).map(filter => (
          <button key={filter} type="button" aria-pressed={kind === filter}
            onClick={() => {
              if (filter === kind) return;
              setKind(filter);
              setMessage('');
              if (query.trim()) search(filter);
            }}
            className="rounded-full px-4 py-1.5 capitalize cursor-pointer bg-slate-900 text-slate-400 hover:text-white aria-pressed:bg-indigo-500/20 aria-pressed:text-indigo-200 aria-pressed:ring-1 aria-pressed:ring-indigo-500/50">
            {filter}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-400">YouTube Music</span>
      </div>}

      <p role="status" data-prompt={!searching && !message && !isLink && kind === 'songs' && !results.length} className="text-sm text-slate-400">
        {searching ? 'Searching YouTube Music…' : message || (isLink
          ? 'On the next screen, you’ll need to upload a CSV, SRT or VTT subtitle file.'
          : kind === 'songs'
          ? (results.length ? 'Choose a song to check for synced lyrics.' : 'Search by song title or artist.')
          : 'Videos may have longer intros. Try Songs if the timing is off.')}
      </p>

      {isLink && (
        <SearchInstead onClick={() => {
          setQuery('');
          setMessage('');
          searchInput.current?.focus();
        }} />
      )}

      {kind === 'songs' && results.length > 0 && (
        <p className="text-sm text-slate-400">
          Missing your recording?{' '}
          <button type="button" className="font-semibold text-indigo-300 hover:underline cursor-pointer"
            onClick={() => {
              searchInput.current?.focus();
              searchInput.current?.setSelectionRange(query.length, query.length);
            }}>
            Edit title or artist
          </button> or try Videos.
        </p>
      )}

      {results.length > 0 && (
        <ul className="search-results rounded-2xl border border-slate-800 bg-slate-900/80 divide-y divide-slate-800 overflow-hidden">
          {(expanded ? results : results.slice(0, initialCount)).map((item, index) => {
            const selected = selection?.id === item.videoId;
            const loading = selected && !selection.error && !selection.saved;
            const choosing = selected && selection.saved === 'choose';
            const opening = selected && selection.saved === 'opening';
            const outcome = checks.outcomes.get(item.videoId);
            const matches = projects.filter(project => project.youtubeVideoId === item.videoId);
            const saved = matches.length > 0;
            const time = `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}`;
            return (
              <li key={item.videoId}>
                <button type="button" autoFocus={index === initialCount} aria-disabled={opening || (loading && !saved)}
                  aria-expanded={matches.length > 1 ? choosing : undefined}
                  onClick={() => {
                    if (opening) return;
                    if (matches.length === 1) return resume(matches[0]);
                    if (!saved) return loading ? undefined : select(item);
                    request.current?.abort();
                    setSelection(choosing ? null : { id: item.videoId, saved: 'choose' });
                  }}
                  className="flex items-center gap-3 w-full p-3 text-left cursor-pointer hover:bg-slate-800 focus-visible:outline-offset-[-3px] aria-disabled:bg-indigo-500/10">
                  <img src={`https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`} alt=""
                    className={`h-12 rounded-lg bg-slate-800 object-cover shrink-0 ${kind === 'songs' ? 'w-12' : 'w-20'}`} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-slate-100 line-clamp-2 break-words">{item.title}</span>
                    <span className="block text-sm text-slate-300 mt-1 break-words">{item.byline}{item.description && ` · ${item.description}`}</span>
                    <span className="flex flex-wrap gap-x-2 text-xs font-medium">
                      {item.artistMatch && <span className="text-indigo-300">Artist match</span>}
                      {item.version && <span className="capitalize text-amber-200">{item.version}</span>}
                      {loading ? <span role="status" className="text-indigo-300">Finding synced lyrics…</span>
                        : outcome === 'matched' ? <span className="text-emerald-300">Synced lyrics found</span>
                        : outcome && <span className="text-amber-200">{retryLabels[outcome]}</span>}
                      {saved && <span className="text-emerald-300">In library · {opening ? 'Opening…' : matches.length === 1 ? 'Resume saved lesson' : 'Choose saved lesson'}</span>}
                    </span>
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums">{time}</span>
                  {loading ? <LoaderCircle className="w-4 h-4 animate-spin text-indigo-300" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                </button>
                {saved && (
                  <div className="px-3 pb-3 space-y-2 text-sm">
                    {choosing && matches.length > 1 && matches.map(project => {
                      const { title, language, detail } = lessonIdentity(project);
                      const label = [title, language, detail, library?.attempts.get(project.id), library?.statuses.get(project.id)?.text];
                      return (
                        <button key={project.id} type="button" onClick={() => resume(project)}
                          className="block w-full rounded-lg p-2 bg-slate-800 text-left wrap-anywhere cursor-pointer">
                          Resume saved {label.filter(Boolean).join(' · ')}
                        </button>
                      );
                    })}
                    <button type="button" disabled={loading || opening} onClick={() => select(item)}
                      className="font-semibold text-indigo-300 hover:underline cursor-pointer">
                      Check fresh lyrics
                    </button>
                  </div>
                )}
                {selected && selection.error && (
                  <div className="px-3 pb-4 text-sm space-y-2">
                    <p role="alert" className="text-amber-200">{selection.error}</p>
                    {!selection.saved && <button type="button" onClick={() => onSelect(item)}
                      className="font-semibold text-indigo-300 hover:underline cursor-pointer">
                      Import subtitles for this video
                    </button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!expanded && remaining > 0 && (
        <button type="button" className="w-full py-2 text-sm font-semibold text-indigo-300 hover:underline cursor-pointer"
          onClick={() => setExpanded(true)}>
          Show {remaining} more {remaining === 1 ? 'recording' : 'recordings'}
          {hiddenReady > 0 && ` · ${hiddenReady} saved or matched`}
        </button>
      )}
    </div>
  );
}
