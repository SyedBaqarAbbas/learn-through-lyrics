import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, Repeat1, RotateCcw, SkipBack, SkipForward, Gauge } from 'lucide-react';
import { useLearningStore, type DifficultyLevel, type LearningMode } from '../stores/useLearningStore';
import { saveProgress } from '../features/persistence/db';
import type { SubtitleCue } from '../types/transcript';
import { mergeShortCues } from '../features/exercises/mergeShortCues';
import { WordHighlighter } from '../features/transcripts/WordHighlighter';
import type { VideoPlayerAdapter } from '../types/player';
import { Media } from './Media';
import { Quiz } from './Quiz';

const modes = { watch: 'Watch', karaoke: 'Karaoke', 'multiple-choice': 'Quiz', typing: 'Type' };
const levels: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced', 'expert'];
const speeds = [1, 1.25, 1.5, 0.5, 0.75];
const clock = (ms: number) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

// Seeking with the remote must select the new line even when it starts at
// the exact end of the previous line, or those lines overlap.
function lineAt(lines: SubtitleCue[], time: number) {
  let low = 0, high = lines.length;
  while (low + 1 < high) {
    const mid = (low + high) >>> 1;
    if (lines[mid].startMs <= time) low = mid;
    else high = mid;
  }
  return low;
}

export function Lesson({ exit }: { exit: () => void }) {
  const store = useLearningStore();
  const { project, playerState, setPlayerState, mode, difficulty, setCurrentTimeMs, currentTimeMs,
    completedCueIds, totalAttempts, correctAnswers, score, mistakes } = store;
  const track = project!.tracks[0];
  const practice = mode === 'multiple-choice' || mode === 'typing';
  const practiceCues = useMemo(() => project!.youtubeVideoId ? mergeShortCues(track.cues) : track.cues,
    [project, track]);
  const cues = practice ? practiceCues : track.cues;
  const player = useRef<VideoPlayerAdapter | null>(null);
  const pendingPlay = useRef(false);
  const words = useRef<HTMLHeadingElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);
  const [repeat, setRepeat] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [locked, setLocked] = useState(() => lineAt(cues, currentTimeMs));
  const [duration, setDuration] = useState(0);
  const index = practice || repeat ? locked : lineAt(cues, currentTimeMs);
  const cue = cues[index];
  const playing = playerState === 'playing' || playerState === 'buffering';
  const complete = practice && completedCueIds.size === cues.length;

  useEffect(() => {
    const line = words.current;
    if (!line || line.scrollHeight <= line.clientHeight) return;
    const word = line.querySelector('.now');
    if (word) word.scrollIntoView({ block: 'nearest' });
    else line.scrollTop = 0;
  }, [currentTimeMs]);

  const ready = useCallback((adapter: VideoPlayerAdapter) => {
    player.current = adapter;
    const { currentTimeMs } = useLearningStore.getState();
    if (currentTimeMs > 0) adapter.seekTo(currentTimeMs / 1000);
    setDuration(adapter.getDuration() * 1000);
    setPlayerState('paused');
    if (pendingPlay.current) {
      pendingPlay.current = false;
      adapter.play();
    } else {
      adapter.pause();
    }
  }, [setPlayerState]);

  useEffect(() => {
    if (!practice) playButton.current?.focus();
    if (complete) {
      player.current?.pause();
      document.querySelector<HTMLButtonElement>('.summary button')?.focus();
    }
  }, [complete, practice]);

  useEffect(() => {
    if (playerState !== 'playing') return;
    const adapter = player.current!;
    setDuration(adapter.getDuration() * 1000);
    const timer = setInterval(() => {
      const now = Math.round(adapter.getCurrentTime() * 1000);
      if ((practice || repeat) && now >= cue.endMs - 40) {
        if (repeat) {
          adapter.seekTo(cue.startMs / 1000);
          setCurrentTimeMs(cue.startMs);
        } else {
          adapter.pause();
          setCurrentTimeMs(cue.endMs - 40);
        }
      } else {
        setCurrentTimeMs(now);
      }
    }, 90);
    return () => clearInterval(timer);
  }, [playerState, practice, repeat, cue, setCurrentTimeMs]);

  useEffect(() => {
    if (!project?.youtubeVideoId) return;
    const state = useLearningStore.getState();
    void saveProgress({
      projectId: project.id, mode, difficulty, activeCueIndex: index, score,
      currentTimeMs: practice ? cue.startMs : playerState === 'ended' ? 0 : state.currentTimeMs,
      correctAnswers, totalAttempts, mistakes, completedCueIds: Array.from(completedCueIds), updatedAt: '',
    });
  }, [project, mode, difficulty, index, cue, practice, score, totalAttempts, correctAnswers, mistakes, completedCueIds, playerState]);

  function play() {
    if (player.current) player.current.play();
    else pendingPlay.current = true;
  }
  function pause() {
    pendingPlay.current = false;
    player.current?.pause();
  }
  function seek(next: number) {
    const line = cues[next];
    if (!line) return;
    setLocked(next);
    setCurrentTimeMs(line.startMs);
    player.current?.seekTo(line.startMs / 1000);
    play();
  }
  function toggle() {
    if (playing || pendingPlay.current) pause();
    else if (practice && (currentTimeMs >= cue.endMs - 100 || currentTimeMs < cue.startMs)) seek(index);
    else if (playerState === 'ended') seek(0);
    else play();
  }
  function changeMode(next: LearningMode) {
    if (next === mode) return;
    pause();
    setRepeat(false);
    const exercise = next === 'typing' || next === 'multiple-choice';
    const lines = exercise ? practiceCues : track.cues;
    const target = lineAt(lines, currentTimeMs);
    setLocked(target);
    store.setMode(next);
    setCurrentTimeMs(lines[target].startMs);
    player.current?.seekTo(lines[target].startMs / 1000);
    if ((exercise && !lines.every(c => completedCueIds.has(c.id))) || (!exercise && playing)) play();
  }

  useEffect(() => {
    window.tvMedia = action => {
      if (action === 'pause') pause();
      if (complete) return;
      if (action === 'toggle' || (action === 'play' && !playing)) toggle();
      if (action === 'previous') seek(Math.max(0, index - 1));
      if (action === 'next') seek(index + 1);
    };
    return () => { delete window.tvMedia; };
  });

  function advance() {
    const done = useLearningStore.getState().completedCueIds;
    let next = cues.findIndex((c, i) => i > index && !done.has(c.id));
    if (next < 0) next = cues.findIndex(c => !done.has(c.id));
    if (next !== -1) seek(next);
  }

  return <main className="lesson">
    <header data-row>
      <button onClick={exit}><ArrowLeft/> Library</button>
      <h1>{project!.title}</h1>
      {Object.entries(modes).map(([key, text]) => <button key={key} aria-pressed={mode === key}
        onClick={() => changeMode(key as LearningMode)}>{text}</button>)}
    </header>
    <div className={'stage ' + mode}>
      <div className="screen"><Media videoId={project!.youtubeVideoId} ready={ready} state={setPlayerState}/></div>
      {complete ? <section className="summary">
        <span className="eyebrow">Lesson complete</span>
        <h2>{score} points</h2>
        <p>{correctAnswers} lines correct · {Math.round(100 * correctAnswers / Math.max(totalAttempts, 1))}% accuracy</p>
        {!!mistakes.length && <p>Review · {mistakes.map(m => m.targetWord).join(', ')}</p>}
        <div data-row><button onClick={() => { store.resetProgress(); seek(0); }}>Practice again</button>
          <button onClick={exit}>Done</button></div>
      </section> : practice ?
        <Quiz key={mode + cue.id + difficulty} cue={cue} cues={cues}
          pause={pause} advance={advance} />
      : <section className="lyrics">
        <span className="eyebrow">Line {index + 1} of {cues.length}</span>
        <h2 ref={words} dir="auto" className={cue.text.length > 65 ? 'long' : ''}>
          <WordHighlighter cue={cue} currentTimeMs={currentTimeMs} wordClassName="future"
            activeWordClassName="now" spokenWordClassName="spoken"/>
        </h2>
        <p dir="auto">{cues[index + 1]?.text}</p>
      </section>}
    </div>
    {!complete && <footer>
      <div className="timeline">
        <span>{clock(currentTimeMs)}</span>
        <progress value={currentTimeMs} max={duration || cues[cues.length - 1].endMs}/>
        <span>{clock(duration || cues[cues.length - 1].endMs)}</span>
      </div>
      <div className="controls" data-row>
        <button ref={playButton} onClick={toggle}>{playing ? <Pause/> : <Play/>}{playing ? 'Pause' : 'Play'}</button>
        <button aria-label="Previous line" onClick={() => seek(Math.max(0, index - 1))}><SkipBack/></button>
        <button onClick={() => seek(index)}><RotateCcw/> Replay</button>
        <button aria-label="Next line" aria-disabled={index === cues.length - 1} onClick={() => seek(index + 1)}><SkipForward/></button>
        <button onClick={() => {
          const rate = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
          setSpeed(rate);
          player.current?.setPlaybackRate(rate);
        }}><Gauge/>{speed}×</button>
        {practice ? <>
          <button onClick={() => {
            store.setDifficulty(levels[(levels.indexOf(difficulty) + 1) % levels.length]);
            seek(index);
          }}>{difficulty}</button>
          <span>{score} pts</span>
        </> : <button aria-pressed={repeat} onClick={() => {
          setRepeat(!repeat);
          if (!repeat) seek(index);
        }}><Repeat1/> Loop</button>}
      </div>
    </footer>}
  </main>;
}
