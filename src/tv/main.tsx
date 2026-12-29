import { credits, lineCount, tvExercise } from './home';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Play, Clock, Trash2, BookOpen, Plus, Search, AudioLines } from 'lucide-react';
import { PRODUCT_FULL_NAME } from '../config/branding';
import { deleteProject, getAllProjects, getProgress } from '../features/persistence/db';
import { useLearningStore, type LearningMode } from '../stores/useLearningStore';
import type { VideoProject } from '../types/transcript';
import { useRecordingChecks } from '../features/music/useRecordingChecks';
import { SongSearch } from './SongSearch';
import { Receive } from './Receive';
import { Lesson } from './Lesson';
import type { TvProgress } from './round';
import { homeLibrary, lessonIdentity, type HomeLibrary } from '../features/persistence/home';
import { starter } from './starter';
import { handleRemote } from './remote';
import { Artwork } from './Artwork';
import './tv.css';

export function TvApp() {
  const checks = useRecordingChecks();
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [library, setLibrary] = useState<HomeLibrary>();
  const resume = library?.resume;
  const featured = resume ?? starter;
  const isStarter = featured === starter;
  const identity = credits(featured);
  const description = isStarter ? 'English · 6 lines · 22 seconds'
    : [identity.artist, identity.language, library?.attempts.get(featured.id), identity.detail].filter(Boolean).join(' · ');
  const status = library?.statuses.get(featured.id);
  const [lesson, setLesson] = useState<VideoProject | null>(null);
  const [progress, setProgress] = useState<TvProgress>();
  const [remove, setRemove] = useState<VideoProject | null>(null);
  const [screen, setScreen] = useState<'home' | 'search' | 'receive'>('home');
  const returnFocus = useRef<string | null>(null);
  const [error, setError] = useState('');

  function back() {
    if (screen !== 'home') {
      returnFocus.current = screen === 'search' ? '.home header button' : '[data-add-lesson]';
      setScreen('home');
    } else if (remove) {
      returnFocus.current = `.tile:nth-child(${projects.indexOf(remove) + 1}) .project`;
      setRemove(null);
    } else if (lesson) setLesson(null);
    else return false;
    return true;
  }
  // The new screen can receive Back as soon as its first frame is visible.
  useLayoutEffect(() => {
    window.tvBack = back;
    return () => { delete window.tvBack; };
  });
  useEffect(() => {
    if (lesson || screen !== 'home') return;
    let cancelled = false;
    if (!remove) getAllProjects().then(async list => {
      const home = await homeLibrary([...list, starter], tvExercise);
      if (!cancelled) {
        setProjects(list);
        setLibrary(home);
      }
    }).catch(() => setError('Could not open the library.'));
    const focus = remove ? '.dialog button' : returnFocus.current ?? '.feature button';
    document.querySelector<HTMLButtonElement>(focus)?.focus();
    returnFocus.current = null;
    return () => { cancelled = true; };
  }, [lesson, remove, screen]);

  async function open(project: VideoProject) {
    let saved: TvProgress | undefined;
    try {
      saved = await getProgress(project.id);
    } catch {
      setError('Could not load saved progress. Select the lesson to try again.');
      setScreen('home');
      return;
    }
    setError('');
    const store = useLearningStore.getState();
    store.setProject(project);
    const exercise = saved && tvExercise(project, saved);
    store.setMode((exercise?.mode || saved?.mode || 'watch') as LearningMode);
    store.setPlayerState('loading');
    if (saved) store.setCurrentTimeMs(saved.currentTimeMs);
    setProgress(saved);
    setScreen('home');
    setLesson(project);
  }
  if (screen === 'search') return <SongSearch checks={checks} projects={projects} exit={back} open={open}
    saved={project => setProjects(list => [project, ...list])}/>;
  if (screen === 'receive') return <Receive exit={back} open={open}/>;
  if (lesson) return <Lesson exit={back} saved={progress}/>;
  if (remove) return <main className="dialog"><div className="confirmation">
    <h1>Remove {lessonIdentity(remove).title}?</h1>
    <p>This deletes the lesson and your progress from this TV.</p>
    <div data-row>
      <button onClick={back}>Cancel</button>
      <button onClick={async () => { await deleteProject(remove.id); setRemove(null); }}>Remove</button>
    </div>
  </div></main>;
  return <main className="home">
    <div className="hero"><Artwork videoId={featured.youtubeVideoId} large/></div>
    <header data-row>
      <span className="brand"><AudioLines/>{PRODUCT_FULL_NAME}</span>
      <button onClick={() => setScreen('search')}><Search/> Search music</button>
      <button data-add-lesson onClick={() => setScreen('receive')}><Plus/> Add lesson</button>
    </header>
    <section className={isStarter ? 'feature starter' : 'feature resume'}>
      <span className="eyebrow">{resume ? <><Clock/> Continue learning</> : <><BookOpen/> Starter lesson</>}</span>
      <h1 dir="auto" className={identity.title.length > 18 ? 'compact' : ''}>{identity.title}</h1>
      <p>{description}</p>
      {status && <p className="progress">{status.text}</p>}
      <div data-row>
        <button data-resume onClick={() => open(featured)}><Play/> {resume ? 'Continue' : 'Open lesson'}</button>
        {!isStarter && <button onClick={() => open(starter)}><BookOpen/> Starter lesson</button>}
      </div>
    </section>
    <section className="library">
      <h2>My lessons</h2>
      {!projects.length && !error && <p>Search for a song or use Add lesson to send a video from your phone.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="shelf" data-row>
        {projects.map(project => {
          const { title, artist, detail, language } = credits(project);
          const attempt = library?.attempts.get(project.id);
          const status = library?.statuses.get(project.id)?.text ?? lineCount(project.tracks[0].cues.length);
          return <div key={project.id} className="tile">
            <button className="project" onClick={() => open(project)}>
              <Artwork videoId={project.youtubeVideoId}/>
              <b dir="auto">{title}</b>
              <small>{artist && <span className="sr-only"> — </span>}{artist || detail || language}</small>
              <span className="shelf-info">{[attempt, language, status].filter(Boolean).join(' · ')}</span>
            </button>
            <div className="tile-actions">
              <button aria-label={'Remove ' + title} onClick={() => setRemove(project)}><Trash2/></button>
            </div>
          </div>;
        })}
      </div>
    </section>
  </main>;
}

window.addEventListener('keydown', handleRemote);
createRoot(document.getElementById('root')!).render(<TvApp/>);
