import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Play, Headphones, Trash2, Film, Plus, Search } from 'lucide-react';
import { PRODUCT_FULL_NAME } from '../config/branding';
import { deleteProject, getAllProjects, getProgress } from '../features/persistence/db';
import { useLearningStore, type LearningMode } from '../stores/useLearningStore';
import type { VideoProject } from '../types/transcript';
import { SongSearch } from './SongSearch';
import { Receive } from './Receive';
import { Lesson } from './Lesson';
import type { TvProgress } from './round';
import { starter } from './starter';
import { handleRemote } from './remote';
import mark from './mark.svg';
import './tv.css';

export function TvApp() {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [lesson, setLesson] = useState<VideoProject | null>(null);
  const [progress, setProgress] = useState<TvProgress>();
  const [remove, setRemove] = useState<VideoProject | null>(null);
  const [screen, setScreen] = useState<'home' | 'search' | 'receive'>('home');
  const returnToSearch = useRef(false);
  const [error, setError] = useState('');

  function back() {
    if (screen !== 'home') {
      returnToSearch.current = screen === 'search';
      setScreen('home');
    } else if (remove) setRemove(null);
    else if (lesson) setLesson(null);
    else return false;
    return true;
  }
  useEffect(() => {
    window.tvBack = back;
    return () => { delete window.tvBack; };
  });
  useEffect(() => {
    if (lesson || screen !== 'home') return;
    if (!remove) getAllProjects().then(setProjects).catch(() => setError('Could not open the library.'));
    const focus = remove ? '.dialog button' : returnToSearch.current ? '.home header button' : '.feature button';
    document.querySelector<HTMLButtonElement>(focus)?.focus();
    returnToSearch.current = false;
  }, [lesson, remove, screen]);

  async function open(project: VideoProject) {
    const saved = await getProgress(project.id);
    const store = useLearningStore.getState();
    store.setProject(project);
    store.setMode((saved?.mode || 'watch') as LearningMode);
    store.setPlayerState('loading');
    if (saved) store.setCurrentTimeMs(saved.currentTimeMs);
    setProgress(saved);
    setScreen('home');
    setLesson(project);
  }
  if (screen === 'search') return <SongSearch projects={projects} exit={back} open={open}
    saved={project => setProjects(list => [project, ...list])}/>;
  if (screen === 'receive') return <Receive exit={back} open={open}/>;
  if (lesson) return <Lesson exit={back} saved={progress}/>;
  if (remove) return <main className="dialog">
    <h1>Remove {remove.title}?</h1>
    <p>This deletes the lesson and your progress from this TV.</p>
    <div data-row>
      <button onClick={back}>Cancel</button>
      <button onClick={async () => { await deleteProject(remove.id); back(); }}>Remove</button>
    </div>
  </main>;
  return <main className="home">
    <header data-row>
      <img src={mark} alt=""/>{PRODUCT_FULL_NAME}
      <button onClick={() => setScreen('search')}><Search/> Search music</button>
    </header>
    <section className="feature">
      <span className="eyebrow"><Headphones/> Starter lesson</span>
      <h1>{starter.title}</h1>
      <p>English · 6 lines · 22 seconds</p>
      <div data-row>
        <button onClick={() => open(starter)}><Play/> Open lesson</button>
        <button onClick={() => setScreen('receive')}><Plus/> Add lesson</button>
      </div>
    </section>
    <section className="library">
      <h2>My lessons</h2>
      {!projects.length && !error && <p><strong>Search music</strong> to save a song, or select <strong>Add lesson</strong> to send a video and subtitles from your phone.</p>}
      {error && <p role="alert">{error}</p>}
      {projects.map(project => <div data-row key={project.id}>
        <button className="project" onClick={() => open(project)}><Film/>
          <b>{project.title}</b><span>{project.tracks[0].cues.length} lines</span>
        </button>
        <button aria-label={'Remove ' + project.title} onClick={() => setRemove(project)}><Trash2/></button>
      </div>)}
    </section>
  </main>;
}

window.addEventListener('keydown', handleRemote);
createRoot(document.getElementById('root')!).render(<TvApp/>);
