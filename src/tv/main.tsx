import { practiceLines } from '../features/exercises/exerciseGenerator';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Play, Headphones, Trash2, Film, Plus, Search } from 'lucide-react';
import { PRODUCT_FULL_NAME } from '../config/branding';
import { deleteProject, getAllProjects, getProgress } from '../features/persistence/db';
import { useLearningStore, type LearningMode } from '../stores/useLearningStore';
import type { VideoProject } from '../types/transcript';
import { useRecordingChecks } from '../features/music/useRecordingChecks';
import { SongSearch } from './SongSearch';
import { Receive } from './Receive';
import { Lesson } from './Lesson';
import { pendingReviews, questionIndex, restoreRounds, reviewTargets, type TvProgress } from './round';
import { exerciseStatus, homeLibrary, lessonIdentity, type HomeLibrary } from '../features/persistence/home';
import { starter } from './starter';
import { handleRemote } from './remote';
import mark from './mark.svg';
import './tv.css';

function tvExercise(project: VideoProject, saved: TvProgress) {
  if (saved.mode !== 'multiple-choice' && saved.mode !== 'typing') return;
  const cues = practiceLines(project.tracks[0].cues);
  if (!cues.length) return;
  const round = restoreRounds(saved, cues, project)[saved.mode];
  const label = saved.mode === 'typing' ? 'Type' : 'Quiz';
  if (round.drill?.active) {
    return { unfinished: true, text: `${label} · Missed word ${round.drill.index + 1} of ${round.drill.total}` };
  }
  return exerciseStatus(label, questionIndex(round, cues), cues.length, round.blank,
    pendingReviews(round, reviewTargets(round.mistakes, cues, round.webLanguage, !!round.autoSegment).length));
}

export function TvApp() {
  const checks = useRecordingChecks();
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [library, setLibrary] = useState<HomeLibrary>();
  const resume = library?.resume;
  const featured = resume ?? starter;
  const identity = lessonIdentity(featured);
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
    let cancelled = false;
    if (!remove) getAllProjects().then(async list => {
      const home = await homeLibrary([...list, starter], tvExercise);
      if (!cancelled) {
        setProjects(list);
        setLibrary(home);
      }
    }).catch(() => setError('Could not open the library.'));
    const focus = remove ? '.dialog button' : returnToSearch.current ? '.home header button' : '.feature button';
    document.querySelector<HTMLButtonElement>(focus)?.focus();
    returnToSearch.current = false;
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
    store.setMode((saved?.mode || 'watch') as LearningMode);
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
  if (remove) return <main className="dialog">
    <h1>Remove {lessonIdentity(remove).title}?</h1>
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
    <section className={resume ? "feature resume" : "feature"}>
      <span className="eyebrow"><Headphones/> {resume ? 'Continue learning' : 'Starter lesson'}</span>
      <h1>{identity.title}</h1>
      <p>{resume ? [identity.language, library?.attempts.get(featured.id), identity.detail].filter(Boolean).join(' · ') : 'English · 6 lines · 22 seconds'}</p>
      {library?.statuses.get(featured.id) && <p>{library.statuses.get(featured.id)?.text}</p>}
      <div data-row>
        <button data-resume={resume ? true : undefined} onClick={() => open(featured)}><Play/> {resume ? 'Continue' : 'Open lesson'}</button>
        <button onClick={() => setScreen('receive')}><Plus/> Add lesson</button>
        {resume && resume !== starter && <button onClick={() => open(starter)}>Starter lesson</button>}
      </div>
    </section>
    <section className="library">
      <h2>My lessons</h2>
      {!projects.length && !error && <p><strong>Search music</strong> to save a song, or select <strong>Add lesson</strong> to send a video and subtitles from your phone.</p>}
      {error && <p role="alert">{error}</p>}
      {projects.map(project => {
        const { title, detail, language } = lessonIdentity(project);
        return <div data-row key={project.id}>
          <button className="project" onClick={() => open(project)}><Film/>
            <b>{title}<small>{[language, library?.attempts.get(project.id), detail].filter(Boolean).join(' · ')}</small></b>
            <span>{library?.statuses.get(project.id)?.text ?? `${project.tracks[0].cues.length} lines`}</span>
          </button>
          <button aria-label={'Remove ' + title} onClick={() => setRemove(project)}><Trash2/></button>
        </div>;
      })}
    </section>
  </main>;
}

window.addEventListener('keydown', handleRemote);
createRoot(document.getElementById('root')!).render(<TvApp/>);
