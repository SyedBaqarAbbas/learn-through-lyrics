import { credits } from './home';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Check, Keyboard, Plus, Search } from 'lucide-react';
import type { SearchResult } from '../features/music/searchResults';
import { retryLabels, type RecordingChecks } from '../features/music/useRecordingChecks';
import { searchQuery, type SearchKind } from '../features/music/api';
import { saveProject } from '../features/persistence/db';
import type { VideoProject } from '../types/transcript';
import { Artwork } from './Artwork';
import { createLesson } from './importLesson';
import { findLyrics, searchMusic } from './music';

interface Props {
  checks: RecordingChecks;
  projects: VideoProject[];
  saved: (project: VideoProject) => void;
  open: (project: VideoProject) => void;
  exit: () => void;
}

export function SongSearch({ checks, projects, saved, open, exit }: Props) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind>('songs');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const request = useRef<AbortController | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { first.current?.focus(); }, [results]);

  useEffect(() => {
    if (!keyboard) return;
    const previous = window.tvBack;
    window.tvBack = () => {
      setKeyboard(false);
      toggle.current?.focus();
      return true;
    };
    return () => { window.tvBack = previous; };
  }, [keyboard]);

  function reset() {
    request.current?.abort();
    setBusy('');
    setResults([]);
    setMessage('');
  }

  async function search(filter: SearchKind, value = query) {
    if (keyboard) {
      setKeyboard(false);
      toggle.current?.focus();
    }
    reset();
    setKind(filter);
    const input = searchQuery.safeParse(value);
    if (!input.success) {
      setMessage('Enter a song title or artist.');
      return;
    }
    request.current = new AbortController();
    const { signal } = request.current;
    setBusy('search');
    setMessage('Searching YouTube Music…');
    try {
      const items = await searchMusic(input.data, filter, signal);
      if (signal.aborted) return;
      setResults(items);
      setMessage(items.length ? '' : `No ${filter} found. Try another title or artist.`);
    } catch {
      if (!signal.aborted) setMessage('Couldn’t reach YouTube Music. Check your connection and try again.');
    } finally {
      if (!signal.aborted) setBusy('');
    }
  }

  async function select(item: SearchResult, existing?: VideoProject) {
    if (busy === item.videoId) return;
    request.current?.abort();
    if (existing) {
      setBusy('');
      setMessage('');
      open(existing);
      return;
    }
    request.current = new AbortController();
    const { signal } = request.current;
    setBusy(item.videoId);
    setMessage('Finding synced lyrics on LRCLIB…');
    try {
      const track = await findLyrics(item, signal);
      if (signal.aborted) return;
      if (!track || track.cues.length < 2) {
        checks.remember(item.videoId, 'missing');
        setMessage('No synced lyrics for this recording. Try another version or use Add lesson to send subtitles.');
        return;
      }
      const project = createLesson(item.videoId, `${item.title} — ${item.byline}`, [track]);
      try {
        await saveProject(project);
        checks.remember(item.videoId, 'matched');
        saved(project);
        if (!signal.aborted) setMessage(`Added to My lessons · ${track.cues.length} lines. Select Open lesson to start.`);
      } catch {
        if (signal.aborted) return;
        checks.remember(item.videoId, 'saveFailed');
        setMessage('Couldn’t save this lesson. Check the TV’s storage and try again.');
      }
    } catch {
      if (signal.aborted) return;
      checks.remember(item.videoId, 'unavailable');
      setMessage('Couldn’t reach LRCLIB. Select Retry to try again.');
    } finally {
      if (!signal.aborted) setBusy('');
    }
  }

  const artists = new Map<string, string>();
  for (const project of projects) {
    const { artist } = credits(project);
    if (artist && !artists.has(artist)) artists.set(artist, project.youtubeVideoId);
    if (artists.size === 5) break;
  }

  return <main className="song-search">
    <header data-row>
      <button className="back" onClick={exit}><ChevronLeft/> Library</button>
      <span className="eyebrow">YouTube Music</span>
    </header>
    <h1>Search music</h1>
    <form data-row onSubmit={event => { event.preventDefault(); if (busy !== 'search') search(kind); }}>
      <input type="search" autoFocus enterKeyHint="search" aria-label="Song title or artist"
        placeholder="Song title or artist" maxLength={searchQuery.maxLength ?? undefined} value={query}
        onChange={event => { reset(); setQuery(event.target.value); }}/>
      <button type="submit"><Search/> Search</button>
      <button type="button" ref={toggle} aria-label="On-screen keyboard" aria-expanded={keyboard}
        onClick={() => { reset(); setKeyboard(!keyboard); }}><Keyboard/></button>
    </form>
    <div data-row>
      {(['songs', 'videos'] as const).map(filter =>
        <button key={filter} aria-pressed={filter === kind}
          onClick={() => { if (filter !== kind) search(filter); }}>
          {filter === 'songs' ? 'Songs' : 'Videos'}
        </button>)}
      <p role="status">{message || (kind === 'songs'
        ? 'Choose a recording to save it with synced lyrics from LRCLIB.'
        : 'Videos can have different intros. Try Songs for a closer match.')}</p>
    </div>
    {keyboard && <div className="keys">
      {['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row, i) => <div data-row key={row}>
        {[...row].map((letter, j) => <button key={letter} autoFocus={!i && !j} onClick={() => {
          if (query.length < searchQuery.maxLength!) setQuery(query + letter);
        }}>{letter}</button>)}
      </div>)}
      <div data-row>
        <button onClick={() => setQuery([...query].slice(0, -1).join(''))}>Delete</button>
        <button onClick={() => setQuery((query + ' ').slice(0, searchQuery.maxLength!))}>Space</button>
        <button onClick={() => search(kind)}>Find music</button>
      </div>
    </div>}
    {!keyboard && !query && !message && artists.size > 0 && <section className="artists">
      <h2>Try an artist</h2>
      <div data-row>
        {[...artists].map(([artist, videoId]) => <button key={artist}
          onClick={() => { setQuery(artist); search(kind, artist); }}>
          <Artwork videoId={videoId}/><b dir="auto">{artist}</b>
        </button>)}
      </div>
    </section>}
    <section className="matches" aria-label="Search results">
      {results.map((item, index) => {
        const project = projects.find(p => p.youtubeVideoId === item.videoId);
        const outcome = checks.outcomes.get(item.videoId);
        const loading = busy === item.videoId;
        const time = `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}`;
        return <div data-row key={item.videoId}>
          <button ref={index === 0 ? first : undefined}
            aria-busy={loading} onClick={() => select(item, project)}>
            <Artwork videoId={item.videoId}/>
            <span className="credit"><b>{item.title}</b><span>{item.byline}</span>
              {item.description && <span>{item.description}</span>}
            </span>
            <span className="duration">{time}</span>
            {project ? <><Check/> Open lesson</> : loading ? 'Finding lyrics…'
              : outcome && outcome !== 'matched' ? retryLabels[outcome] : <><Plus/> Add to library</>}
          </button>
        </div>;
      })}
    </section>
  </main>;
}
