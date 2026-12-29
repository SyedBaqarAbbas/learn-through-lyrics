import { credits } from './home';
import { starter } from './starter';
import { noVideoEnabled } from '../config/features';
import { practiceLines, prepareQuizCues } from '../features/exercises/exerciseGenerator';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, AudioLines, Pause, Play, Repeat1, ListRestart, RotateCcw, SkipBack, SkipForward, Signal, VideoOff, Film } from 'lucide-react';
import { useLearningStore, type DifficultyLevel, type LearningMode } from '../stores/useLearningStore';
import { QUIZ_VERSION } from '../features/persistence/webProgress';
import { saveProgress } from '../features/persistence/db';
import type { SubtitleCue } from '../types/transcript';
import { Atmosphere } from './Artwork';
import { Lyrics } from './Lyrics';
import { PlaybackBars } from '../features/video/PlaybackBars';
import { VideoSourceButton } from '../features/video/VideoSourceButton';
import { AudioPlayer } from '../features/video/AudioPlayer';
import { useLessonAudio } from '../features/video/lessonAudio';
import { usePlayback } from './usePlayback';
import {
  beginDrill, finishQuestion, isPractice, newRound, points, practiceTextFromWatch, questionIndex,
  restoreRounds, revealAnswer, reviewTargets, selectDifficulty, submit, submitDrill,
} from './round';
import type { ReviewTarget, Round, TvProgress } from './round';
import { SpeedPicker } from './SpeedPicker';
import { RestartDialog } from './RestartDialog';
import { Media } from './Media';
import { Quiz, type LetterBankMode } from './Quiz';
import { tvQuestion } from './targets';
import { QuizSummary } from './QuizSummary';

const modes = { watch: 'Watch', karaoke: 'Karaoke', 'multiple-choice': 'Quiz', typing: 'Type' };

function attemptPreview(label: string, round: Round, cues: SubtitleCue[]) {
  const score = points(round);
  if (round.drill?.active) {
    return `${label} · Review ${round.drill.index + 1}/${round.drill.total} · ${score} pts`;
  }
  const index = questionIndex(round, cues);
  if (index < 0) return `${label} complete · ${score} pts`;
  const started = index || round.totalAttempts || round.completedCueIds.length || round.activeId || round.blank || score;
  return `${label} ${started ? 'saved' : 'new'} · Q${index + 1}/${cues.length} · ${score} pts`;
}

const levels: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced', 'expert'];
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

export function Lesson({ exit, saved }: { exit: () => void; saved?: TvProgress }) {
  const { project, playerState, mode: selected, setMode, currentTimeMs } = useLearningStore();
  const track = project!.tracks[0];
  const lines = useMemo(() => practiceLines(track.cues), [track]);
  const mode = !lines.length && isPractice(selected) ? 'watch' : selected;
  const practice = isPractice(mode);
  const [rounds, setRounds] = useState(() => restoreRounds(saved, lines, project!));
  const round = rounds[practice ? mode : 'multiple-choice'];
  const needsLegacy = !rounds.typing.autoSegment || !rounds['multiple-choice'].autoSegment;
  const legacyLines = useMemo(() => needsLegacy ? practiceLines(track.cues, false) : lines,
    [needsLegacy, lines, track]);
  const preview = useMemo(() => (['multiple-choice', 'typing'] as const).map(key => {
    const attempt = rounds[key];
    return <p key={key}>{attemptPreview(modes[key], attempt, attempt.autoSegment ? lines : legacyLines)}</p>;
  }), [rounds, lines, legacyLines]);
  const questions = round.autoSegment ? lines : legacyLines;
  // A resumed web round keeps the original word selection and segmentation.
  const prompts = useMemo(() => round.webLanguage === undefined ? questions
    : prepareQuizCues(track.cues, project!.title, round.webLanguage, {
      autoSegment: !!round.autoSegment, preferUnique: round.preferUnique ?? false, singleGapStart: round.singleGapStart,
    }),
    [round.autoSegment, round.webLanguage, round.preferUnique, round.singleGapStart, questions, track, project]);
  const currentLevel = round.questionDifficulty ?? round.difficulty;
  const lastQuestion = round.completedCueIds.length + 1 === questions.length;
  const number = useMemo(() => questionIndex(round, questions), [round, questions]);
  // Warm up the vocabulary and first choices in Watch. A fresh Quiz and
  // Type round share these until the learner makes their first attempt.
  const fresh = number === 0 && !round.targets && !round.blank && !round.rejected.length
    && !round.previousTarget && round.webLanguage === undefined;
  const firstQuestion = useMemo(() => fresh
    ? tvQuestion(questions[0], questions, { ...newRound(currentLevel, round.seed), autoSegment: round.autoSegment }) ?? undefined
    : undefined, [fresh, questions, currentLevel, round.seed, round.autoSegment]);
  const complete = practice && number < 0;
  const targets = useMemo(() => complete ? reviewTargets(round.mistakes, questions, round.webLanguage, !!round.autoSegment) : [],
    [complete, round.mistakes, questions, round.webLanguage, round.autoSegment]);
  const [replay, setReplay] = useState<ReviewTarget>();
  const replayFocus = useRef<number | undefined>(undefined);
  const drill = complete && round.drill?.active ? round.drill : undefined;
  const review = drill ? targets[drill.index] : replay;
  const summary = complete && !review;
  const textOnly = practice && !replay && (drill ?? round).textOnly;
  const solved = (drill ?? round).solved;
  const [repeat, setRepeat] = useState(false);
  const [loopIndex, setLoopIndex] = useState(0);
  const [advancePaused, setAdvancePaused] = useState(false);
  const [typingBank, setTypingBank] = useState<LetterBankMode>('closed');
  const [restartCount, setRestartCount] = useState(0);
  const [pending, setPending] = useState<DifficultyLevel | 'restart'>();
  const stage = useRef<HTMLElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);
  const resumeOnClose = useRef(false);
  const dialogTrigger = useRef<HTMLButtonElement | null>(null);
  const index = practice ? review?.questionIndex ?? (complete ? questions.length - 1 : number)
    : repeat ? loopIndex : lineAt(track.cues, currentTimeMs);
  const cue = practice ? questions[index] : track.cues[index];
  const nextRound = useMemo(() => practice && solved ? finishQuestion(round, questions) : null,
    [practice, solved, round, questions]);
  const nextCue = useMemo(() => {
    if (!nextRound) return;
    const target = nextRound.drill && targets[nextRound.drill.index];
    return questions[target?.questionIndex ?? questionIndex(nextRound, questions)];
  }, [nextRound, questions, targets]);
  // A drill can repeat a phrase or skip many questions. Play each clip separately.
  const playback = usePlayback(cue, practice, repeat, summary || textOnly, saved?.playbackSpeed,
    mode === 'multiple-choice' && !textOnly && !drill ? nextCue : undefined);
  const { start: playFrom, playing, finished, started, duration, speed, continuous, resumeAfterClip } = playback;
  // Android pauses the activity for the system picker. Remember the user's intent first.
  const [noVideo, setNoVideo] = useState(false);
  const resumeAfterSilence = useRef(false);
  const [resumeAfterPicker, setResumeAfterPicker] = useState<boolean>();
  const pickingAudio = resumeAfterPicker !== undefined;
  const audio = useLessonAudio(project!.id, () => {
    resumeAfterSilence.current = playback.switchSource(resumeAfterPicker);
    setResumeAfterPicker(undefined);
  }, playback.getCurrentTimeMs, () => {
    if (resumeAfterPicker && audio.file) playback.play();
    setResumeAfterPicker(undefined);
  });
  const silent = noVideo && !audio.file;
  const quiet = textOnly || silent;

  function toggleVideo() {
    if (audio.pending) return;
    if (noVideo) {
      if (audio.file) audio.toggle();
      else playback.switchSource(resumeAfterSilence.current);
    } else if (!audio.hasFile || !audio.toggle()) {
      // No picker and no background iframe. A remembered recording can
      // also be too short for the current position, so allow silent practice.
      resumeAfterSilence.current = playback.switchSource(false, true);
    }
    setNoVideo(!noVideo);
  }

  function chooseAudio() {
    if (audio.pending) return;
    setResumeAfterPicker(silent ? resumeAfterSilence.current : playback.pause());
    audio.choose();
  }

  const start = useCallback((line: SubtitleCue, autoplay = true) => {
    setAdvancePaused(false);
    playFrom(line, autoplay && !silent);
  }, [playFrom, silent]);

  const updateRound = useCallback((next: Round) => {
    if (isPractice(mode)) setRounds(previous => ({ ...previous, [mode]: next }));
  }, [mode]);

  // Let the lyrics take over only when the play button owns focus.
  useEffect(() => {
    const root = stage.current;
    if (!root || practice || playerState !== 'playing') return;
    let timer: number;
    function wake() {
      window.clearTimeout(timer);
      root?.classList.remove('listening');
      timer = window.setTimeout(() => {
        if (document.activeElement === playButton.current) root?.classList.add('listening');
      }, 4200);
    }
    wake();
    const events = ['keydown', 'pointermove', 'pointerdown', 'focusin'];
    events.forEach(name => window.addEventListener(name, wake));
    return () => {
      window.clearTimeout(timer);
      root.classList.remove('listening');
      events.forEach(name => window.removeEventListener(name, wake));
    };
  }, [practice, playerState]);

  useEffect(() => {
    if (!practice) playButton.current?.focus();
  }, [practice]);
  useEffect(() => {
    if (!replay) return;
    const previous = window.tvBack;
    window.tvBack = () => { setReplay(undefined); return true; };
    return () => { window.tvBack = previous; };
  }, [replay]);
  useEffect(() => {
    if (!quiet && !pending && playerState === 'paused' &&
      (document.activeElement === document.body || (solved && !finished))) {
      playButton.current?.focus();
    }
  }, [playerState, quiet, pending, solved, finished]);

  useEffect(() => {
    // The player clock is not a quiz cursor. Persist both rounds even in Watch.
    const progress: TvProgress = {
      projectId: project!.id, mode, rounds, quizVersion: QUIZ_VERSION, playbackSpeed: speed, difficulty: round.difficulty, activeCueIndex: index,
      currentTimeMs: practice ? cue.startMs : playerState === 'ended' ? 0 : useLearningStore.getState().currentTimeMs,
      score: points(round), correctAnswers: round.correctAnswers, totalAttempts: round.totalAttempts,
      mistakes: round.mistakes, completedCueIds: round.completedCueIds, updatedAt: '',
    };
    void saveProgress(progress);
  }, [project, mode, rounds, round, index, cue, practice, playerState, speed]);

  // Back to results can advance a solved review before the feedback timer fires.
  const advanceRound = useCallback((next: Round) => {
    if (mode === 'typing') setTypingBank(bank => bank === 'current' ? 'closed' : bank);
    updateRound(next);
  }, [mode, updateRound]);

  useEffect(() => {
    if (!nextRound || pending || pickingAudio || (!quiet && (advancePaused || playerState === 'loading'))) return;
    if (!quiet && !finished) {
      // Let the recording carry the solved line through any instrumental gap.
      // Change only the question when the player reaches the next lyric.
      if (!continuous || !nextCue || playerState !== 'playing' || currentTimeMs < nextCue.startMs) return;
      advanceRound(nextRound);
      // A discontinuous player clock must never skip an entire unanswered line.
      if (currentTimeMs >= nextCue.endMs) start(nextCue);
      return;
    }

    // An answer after the automatic stop can resume in place. Preserve the
    // feedback window and let an explicit pause hold it until Play.
    const timer = setTimeout(() => {
      if (!quiet && continuous && nextCue && playerState !== 'ended' && currentTimeMs < nextCue.endMs) {
        resumeAfterClip();
        return;
      }
      advanceRound(nextRound);
      if (nextCue) start(nextCue, !quiet);
    }, 450);
    return () => clearTimeout(timer);
  }, [nextRound, nextCue, pending, pickingAudio, quiet, finished, advancePaused, continuous, currentTimeMs,
    playerState, resumeAfterClip, advanceRound, start]);

  function move(delta: number) {
    if (practice) return;
    const next = index + delta;
    if (!track.cues[next]) return;
    setLoopIndex(next);
    start(track.cues[next]);
  }

  function changeMode(next: LearningMode) {
    if (next === mode) return;
    playback.pause();
    setReplay(undefined);
    replayFocus.current = undefined;
    setRepeat(false);
    setMode(next);
    if (isPractice(next)) {
      const saved = rounds[next];
      const retry = saved.drill?.active ? saved.drill : undefined;
      const cues = saved.autoSegment ? lines : legacyLines;
      const target = retry ? reviewTargets(saved.mistakes, cues, saved.webLanguage, !!saved.autoSegment)[retry.index]?.questionIndex
        : questionIndex(saved, cues);
      if (target >= 0) start(cues[target], !(retry ?? saved).textOnly);
    } else {
      start(track.cues[lineAt(track.cues, currentTimeMs)], playing && !practice);
    }
  }

  function practiceWithoutAudio() {
    const target = 'multiple-choice';
    setRepeat(false);
    setRounds(previous => ({
      ...previous,
      [target]: practiceTextFromWatch(previous[target]),
    }));
    setMode(target);
  }

  function togglePlayback() {
    setAdvancePaused(false);
    // Play resumes a held transition. Replay still repeats the current clip.
    if (practice && solved && finished) return;
    playback.toggle(track.cues[0]);
  }

  useEffect(() => {
    window.tvMedia = action => {
      if (pickingAudio) return;
      if (silent && action !== 'previous' && action !== 'next') return;
      if (action === 'pause') {
        resumeOnClose.current = false;
        if (practice && !summary && !replay && !textOnly && (solved || finished)) {
          setAdvancePaused(true);
          if (solved && !pending) playButton.current?.focus();
        }
        playback.pause();
        return;
      }
      if (summary || textOnly || pending || playerState === 'error') return;
      if (action === 'toggle' || (action === 'play' && !playing)) togglePlayback();
      if (action === 'previous') move(-1);
      if (action === 'next') move(1);
    };
    return () => { delete window.tvMedia; };
  });

  function restart(level: DifficultyLevel, shuffle = false) {
    const next = newRound(level, shuffle ? round.seed + 7919 : round.seed);
    // Starting this quiz over preserves the chosen playback mode. Practice
    // again from the summary still gives the recording a fresh attempt.
    if (pending === 'restart') next.textOnly = round.textOnly;
    // Reset local typing and hint state even when restarting on the same blank.
    if (mode === 'typing') setTypingBank('closed');
    setRestartCount(count => count + 1);
    updateRound(next);
    setPending(undefined);
    start(questions[0], !next.textOnly);
  }

  function openDialog(action: DifficultyLevel | 'restart', trigger: HTMLButtonElement) {
    dialogTrigger.current = trigger;
    resumeOnClose.current = playing;
    playback.pause();
    setPending(action);
  }

  function closeDialog() {
    setPending(undefined);
    dialogTrigger.current?.focus();
    if (resumeOnClose.current && !playing && !finished) playback.toggle(track.cues[0]);
  }

  function changeDifficulty(trigger: HTMLButtonElement) {
    const next = levels[(levels.indexOf(round.difficulty) + 1) % levels.length];
    // Type can have an unsubmitted answer even before the first attempt.
    if (round.totalAttempts || round.completedCueIds.length || mode === 'typing') {
      openDialog(next, trigger);
    } else {
      updateRound({ ...round, difficulty: next });
      start(cue, !textOnly);
    }
  }

  const canSwitch = !!project!.youtubeVideoId && !summary && !textOnly;
  const comingSoon = !noVideo && !noVideoEnabled;
  const sourceNote = comingSoon ? 'No video · Coming soon'
    : !noVideo ? (audio.hasFile ? 'Use your recording from this session.' : 'Practice silently or use a local recording.')
    : audio.error || (audio.pending ? 'Checking recording…' : silent ? 'Choose a matching recording. It stays on this device.' : '');
  const { title, artist, language } = credits(project!);
  const starterLesson = project!.id === starter.id;
  const header = <>
    <Atmosphere videoId={project!.youtubeVideoId}/>
    <header data-row>
      <button className="back" onClick={exit}><ChevronLeft/> Library</button>
      <nav aria-label="Lesson mode">
        {Object.entries(modes).map(([key, text]) => <button key={key} aria-pressed={mode === key}
          aria-describedby={isPractice(key as LearningMode) ? 'attempt-preview' : undefined}
          disabled={!lines.length && isPractice(key as LearningMode)}
          onClick={() => changeMode(key as LearningMode)}>{text}</button>)}
        <div id="attempt-preview" className="mode-note" data-practice={practice && !summary}>
          <div className="attempts">{preview}</div>
          <p>Quiz and Type save progress and levels separately.</p>
        </div>
      </nav>
      {canSwitch && <VideoSourceButton comingSoon={comingSoon} aria-describedby={noVideo ? undefined : 'source-note'}
        disabled={audio.pending} onClick={toggleVideo}>
        {noVideo ? <><Film/> Video</> : <><VideoOff/> No video</>}
      </VideoSourceButton>}
    </header>
  </>;

  if (summary) return <main className="lesson">
    {header}
    <QuizSummary project={project!} typing={mode === 'typing'} canReplay={!quiet}
      isStarter={project!.id === starter.id} questions={questions.length} round={round} exit={exit}
      targets={targets} focusIndex={replayFocus.current}
      replay={target => {
        replayFocus.current = target.mistakeIndex;
        setReplay(target);
        start(questions[target.questionIndex]);
      }}
      retry={() => {
        replayFocus.current = undefined;
        const next = beginDrill(round, targets.length);
        if (!next.drill) return;
        const resuming = round.drill && round.drill.index < targets.length;
        if (mode === 'typing' && !resuming) setTypingBank('closed');
        updateRound(next);
        start(questions[targets[next.drill.index].questionIndex], !next.drill.textOnly);
      }}
      restart={() => { replayFocus.current = undefined; restart(round.difficulty, true); }}/>
  </main>;

  const unavailable = quiet || playerState === 'error';
  // The first prompt needs only the saved subtitles. Keep player errors
  // and explicit pauses actionable while the recording catches up.
  const preloaded = index === 0 && !review && (playerState === 'loading' || playerState === 'buffering');
  const end = duration || track.cues[track.cues.length - 1].endMs;
  return <main className="lesson" ref={stage}>
    {header}
    {canSwitch && audio.picker}
    <div className={'stage ' + mode}>
      <div className="track">
        <div className={starterLesson ? 'screen square' : 'screen'}>{textOnly
          ? <div className="failure"><h2>Text only</h2><p>This round continues without audio.</p></div>
          : noVideo ? <div className="local-audio">
            {audio.file && <AudioPlayer file={audio.file} onReady={playback.ready} onStateChange={playback.state}
              onError={() => { audio.fail(); playback.state('paused'); }}/>}
            <span className="eyebrow"><PlaybackBars playing={!silent && playerState === 'playing'}/>
              {silent ? 'Video off' : 'Audio only'}</span>
            <p dir="auto">{audio.file?.name ?? 'Playback stopped. Practice in silence.'}</p>
            <div data-row><button onClick={chooseAudio} aria-describedby={sourceNote ? 'source-note' : undefined}>
              {silent ? 'Open audio file' : 'Change audio'}
            </button></div>
          </div>
          : <Media onPracticeText={!practice && questions.length ? practiceWithoutAudio : undefined}
            videoId={project!.youtubeVideoId} ready={playback.ready} state={playback.state}
            onTextOnly={practice && !replay ? () => updateRound(drill
              ? { ...round, drill: { ...drill, textOnly: true } }
              : { ...round, textOnly: true }) : undefined}/>}</div>
        <h1><AudioLines/><bdi>{title}</bdi></h1>
        <p>{starterLesson ? 'Starter lesson' : artist || language}</p>
        {canSwitch && !comingSoon && sourceNote &&
          <p id="source-note" role={noVideo && audio.error ? 'alert' : undefined}>{sourceNote}</p>}
        {!textOnly && <div className="timeline">
          <span>{clock(currentTimeMs)}</span>
          <progress aria-label="Playback position" value={currentTimeMs} max={end}/>
          <span>{clock(end)}</span>
        </div>}
      </div>
      {practice && !replay ?
        <Quiz key={mode + ':' + cue.id + ':' + currentLevel + ':' + drill?.index + ':' + restartCount} mode={mode}
          isStarter={project!.id === starter.id} index={index} cues={prompts} round={round} available={quiet || started || preloaded}
          preparedQuestion={firstQuestion} retryWord={review?.wordIndex} retryMistakeIndex={review?.mistakeIndex}
          dialogOpen={!!pending}
          actions={review ? undefined : <div className="settings" data-row>
            {mode === 'multiple-choice' && <button onClick={event => openDialog('restart', event.currentTarget)}>
              <ListRestart/> Restart quiz
            </button>}
            <button className="level" onClick={event => changeDifficulty(event.currentTarget)}><Signal/>{currentLevel}</button>
            {round.questionDifficulty && <p className="mode-note">
              {modes[mode]} · {round.difficulty} starts next {lastQuestion ? 'round' : 'question'}
            </p>}
          </div>}
          onEdit={(draft, hinted) => updateRound(drill
            ? { ...round, drill: { ...drill, draft, hinted } }
            : { ...round, activeId: cue.id, draft, hinted })}
          bankMode={mode === 'typing' ? typingBank : undefined}
          onBankChange={mode === 'typing' ? setTypingBank : undefined}
          onAssist={() => updateRound({ ...round, assisted: true })}
          onReveal={() => updateRound(revealAnswer(round))}
          onAnswer={answer => {
            updateRound(drill ? submitDrill(round, answer)
              : submit(silent ? { ...round, practicedSilently: true } : round, questions, index, answer));
          }}/>
      : <Lyrics cue={cue} cues={track.cues} index={index} language={track.languageCode}
          time={currentTimeMs} replay={!!replay}/>}
      <div className="transport" data-row>
        {!quiet && <button aria-label="Replay" disabled={unavailable} onClick={() => start(cue)}><RotateCcw/></button>}
        {!practice && <button aria-label="Previous line" disabled={(!silent && unavailable) || index === 0}
          onClick={() => move(-1)}><SkipBack/></button>}
        <button className="play" ref={playButton} aria-label={playing ? 'Pause' : 'Play'}
          disabled={unavailable} onClick={togglePlayback}>{playing ? <Pause/> : <Play/>}</button>
        {!practice && <button aria-label="Next line" disabled={(!silent && unavailable) || index === track.cues.length - 1}
          onClick={() => move(1)}><SkipForward/></button>}
        {!practice && <button aria-label="Loop" disabled={unavailable} aria-pressed={repeat} onClick={() => {
          setRepeat(!repeat);
          if (!repeat) { setLoopIndex(index); start(cue); }
          else playback.cancelSeek();
        }}><Repeat1/></button>}
        <SpeedPicker speed={speed} speeds={playback.speeds} select={playback.selectSpeed} disabled={unavailable}/>
        {review && <button autoFocus={!!replay} onClick={() => {
          const next = nextRound ?? round;
          if (drill && next.drill) {
            const paused = { ...next, drill: { ...next.drill, active: false } };
            if (nextRound) advanceRound(paused);
            else updateRound(paused);
          }
          setReplay(undefined);
        }}>Back to results</button>}
      </div>
    </div>
    {pending && <RestartDialog level={pending === 'restart' ? round.difficulty : pending}
      mode={modes[mode]} last={lastQuestion}
      apply={pending === 'restart' ? undefined : () => {
        updateRound(selectDifficulty(round, pending));
        closeDialog();
      }}
      confirm={() => restart(pending === 'restart' ? round.difficulty : pending)}
      cancel={closeDialog}/>}
  </main>;
}
