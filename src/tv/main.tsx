import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Play, Headphones, Trash2, Film, Plus } from 'lucide-react';
import { PRODUCT_FULL_NAME } from '../config/branding';
import { deleteProject, getAllProjects, getProgress } from '../features/persistence/db';
import { useLearningStore, type DifficultyLevel, type LearningMode } from '../stores/useLearningStore';
import type { VideoProject } from '../types/transcript';
import { Receive } from './Receive';
import { Lesson } from './Lesson';
import { starter } from './starter';
import { handleRemote } from './remote';
import mark from './mark.svg';
import './tv.css';

export function TvApp() {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [lesson, setLesson] = useState<VideoProject | null>(null);
  const [remove, setRemove] = useState<VideoProject | null>(null);
  const [receiving, setReceiving] = useState(false);
  const [error, setError] = useState('');

  function back() {
    if (receiving) setReceiving(false);
    else if (remove) setRemove(null);
    else if (lesson) setLesson(null);
    else return false;
    return true;
  }
  useEffect(() => {
    window.tvBack = back;
    return () => { delete window.tvBack; };
  });
  useEffect(() => {
    if (lesson || receiving) return;
    if (!remove) getAllProjects().then(setProjects).catch(() => setError('Could not open the library.'));
    document.querySelector<HTMLButtonElement>('button')?.focus();
  }, [lesson, remove, receiving]);

  async function open(project: VideoProject) {
    const saved = project === starter ? undefined : await getProgress(project.id);
    const store = useLearningStore.getState();
    store.setProject(project);
    store.setMode((saved?.mode || 'watch') as LearningMode);
    store.setDifficulty((saved?.difficulty || 'beginner') as DifficultyLevel);
    store.setPlayerState('loading');
    if (saved) {
      store.setCurrentTimeMs(saved.currentTimeMs);
      useLearningStore.setState({
        completedCueIds: new Set(saved.completedCueIds), totalAttempts: saved.totalAttempts,
        correctAnswers: saved.correctAnswers, score: saved.score, mistakes: saved.mistakes ?? [],
      });
    }
    setReceiving(false);
    setLesson(project);
  }
  if (receiving) return <Receive exit={back} open={open}/>;
  if (lesson) return <Lesson exit={back}/>;
  if (remove) return <main className="dialog">
    <h1>Remove {remove.title}?</h1>
    <p>This deletes the lesson and your progress from this TV.</p>
    <div data-row>
      <button onClick={back}>Cancel</button>
      <button onClick={async () => { await deleteProject(remove.id); back(); }}>Remove</button>
    </div>
  </main>;
  return <main className="home">
    <header><img src={mark} alt=""/>{PRODUCT_FULL_NAME}</header>
    <section className="feature">
      <span className="eyebrow"><Headphones/> Starter lesson</span>
      <h1>{starter.title}</h1>
      <p>English · 6 lines · 22 seconds</p>
      <div data-row>
        <button onClick={() => open(starter)}><Play/> Open lesson</button>
        <button onClick={() => setReceiving(true)}><Plus/> Add lesson</button>
      </div>
    </section>
    <section className="library">
      <h2>My lessons</h2>
      {!projects.length && !error && <p>Select <strong>Add lesson</strong> to send a video and subtitles from your phone.</p>}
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
