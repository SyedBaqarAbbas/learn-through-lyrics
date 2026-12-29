import './design/web.css';
import './design/home.css';
import './design/workspace.css';
import { PanelsTopLeft, Play } from 'lucide-react';
import fontLicense from '../android/app/src/main/assets/Inter-LICENSE.txt?url';
import mark from '../docs/site/art/mark.svg';
import { useWebDesign } from './design/useWebDesign';
import { LineSeek } from './features/video/lineSeek';
import { Activity, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import { PRODUCT_NAME, PRODUCT_FULL_NAME } from './config/branding';
import { useLearningStore } from './stores/useLearningStore';
import type { AnswerMethod } from './features/exercises/scoring';
import type { LearningMode, DifficultyLevel, RepeatModeState } from './stores/useLearningStore';
import { ProjectStarter, type ProjectVideo } from './features/music/ProjectStarter';
import { YouTubeUrlForm } from './features/video/YouTubeUrlForm';
import { YouTubePlayer } from './features/video/YouTubePlayer';
import { useLessonAudio } from './features/video/lessonAudio';
import { AudioPlayer } from './features/video/AudioPlayer';
import { AudioSourceControl, AudioPanel } from './features/video/AudioSourceControl';
import { SubtitleImportPanel } from './features/transcripts/SubtitleImportPanel';
import { practiceText } from './features/transcripts/subtitleParser';
import { TranscriptView } from './features/transcripts/TranscriptView';
import { WatchMode } from './features/exercises/WatchMode';
import { KaraokeMode } from './features/exercises/KaraokeMode';
import { MultipleChoiceMode } from './features/exercises/MultipleChoiceMode';
import { StarterLesson } from './features/exercises/StarterLesson';
import { focusedMobileMode } from './features/exercises/modeFocus';
import { TypingMode } from './features/exercises/TypingMode';
import { LineRepeatControls, CUE_REPLAY_LEAD_IN_MS } from './features/exercises/LineRepeatControls';
import { generateMultipleChoiceQuestion, prepareQuizCues } from './features/exercises/exerciseGenerator';
import { RestoreDialog, type Snapshot } from './features/persistence/RestoreDialog';
import { RecentProjectsList } from './features/persistence/RecentProjectsList';
import type { PlayerState, VideoPlayerAdapter } from './types/player';
import type { VideoProject, SubtitleTrack, SubtitleCue } from './types/transcript';
import {
  saveProject,
  getAllProjects,
  getProjectById,
  deleteProject,
  saveProgress,
  getProgress,
  importProjectFromJson,
  exportProjectToJson,
  clearAllLocalData,
} from './features/persistence/db';
import { homeLibrary, lessonIdentity, type HomeLibrary } from './features/persistence/home';
import { captureProgress, openLesson, webExercise } from './features/persistence/webProgress';
import { CopyrightNoticeModal } from './components/CopyrightNoticeModal';
import { LegalDisclaimerBanner } from './components/LegalDisclaimerBanner';
import {
  YoutubeIcon,
  SubtitlesIcon,
  UploadIcon,
  TrashIcon,
  DownloadIcon,
  MaximizeIcon,
  MinimizeIcon,
  AlertTriangleIcon,
  ExternalLinkIcon,
} from './components/icons';
import { useLessonNavigation } from './useLessonNavigation';

function playerDurationMs(player: VideoPlayerAdapter | null) {
  const seconds = player?.isReady() ? player.getDuration() : 0;
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : undefined;
}

export function App() {
  const { design, changeDesign } = useWebDesign();
  const modern = design === 'modern';
  const [practiceWithoutAudio, setPracticeWithoutAudio] = useState(false);
  const [noVideo, setNoVideo] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [pendingVideo, setPendingVideo] = useState<ProjectVideo | null>(null);
  const [library, setLibrary] = useState<HomeLibrary>();
  const hasLessons = !!library?.projects.length;
  const resume = library?.resume;
  const identity = resume && lessonIdentity(resume);
  const backupInput = useRef<HTMLInputElement>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const [conflict, setConflict] = useState<{ local: Snapshot; backup: Snapshot } | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [showRestartModal, setShowRestartModal] = useState<boolean>(false);
  const [isCopyrightModalOpen, setIsCopyrightModalOpen] = useState<boolean>(false);

  const playerAdapterRef = useRef<VideoPlayerAdapter | null>(null);
  const resumeAfterPicker = useRef(false);
  const sourceSwitch = useRef<{ playing: boolean; timeMs: number } | null>(null);
  const previewPlayerRef = useRef<VideoPlayerAdapter | null>(null);
  const [hasPlayed, setHasPlayed] = useState(false);
  const resumeOnCancel = useRef(false);
  const [roundNumber, setRoundNumber] = useState(0);

  const {
    project,
    mode,
    difficulty,
    questionDifficulty,
    subtitlesVisible,
    playbackSpeed,
    playerState,
    activeCueIndex,
    currentTimeMs,
    repeatMode,
    score,
    completedCueIds,
    mistakes,
    review,
    partialAnswer,
    totalAttempts,
    correctAnswers,
    autoSegment,
    exerciseSeed,
    preferUnique,
    singleGapStart,
    exerciseLockedCueId,
    setProject,
    setMode,
    setDifficulty,
    setSubtitlesVisible,
    setPlaybackSpeed,
    setPlayerState,
    setCurrentTimeMs,
    setRepeatMode,
    recordAnswer,
    resetProgress,
    getActiveTrack,
    getActiveCueState,
    setExerciseLockedCueId,
  } = useLearningStore();
  const [view, setView] = useLessonNavigation(Boolean(project));

  const [lineSeek] = useState(() => new LineSeek());

  function positionMs() {
    const player = playerAdapterRef.current;
    const time = player?.isReady() ? player.getCurrentTime() : undefined;
    return time !== undefined && Number.isFinite(time) ? Math.round(time * 1000) : currentTimeMs;
  }

  function beginSourceSwitch() {
    lineSeek.cancel();
    const timeMs = positionMs();
    const playing = sourceSwitch.current?.playing || resumeAfterPicker.current || playerState === 'playing' || playerState === 'buffering';
    resumeAfterPicker.current = false;
    sourceSwitch.current = { playing, timeMs };
    playerAdapterRef.current?.pause();
    playerAdapterRef.current = null;
    setCurrentTimeMs(timeMs);
    setPlayerState('loading');
    setPlayerError(null);
    setPracticeWithoutAudio(false);
  }

  const audio = useLessonAudio(view === 'workspace' ? project?.id : undefined, beginSourceSwitch, positionMs, () => {
    if (resumeAfterPicker.current) playerAdapterRef.current?.play();
    resumeAfterPicker.current = false;
  }, () => {
    resumeAfterPicker.current = playerState === 'playing' || playerState === 'buffering';
    if (resumeAfterPicker.current) playerAdapterRef.current?.pause();
  });

  const silent = noVideo && !audio.file;
  const textOnly = practiceWithoutAudio || silent;

  function toggleVideo() {
    // The first press always stops the embed. Only the separate file button opens a picker.
    const reuseFile = audio.file || (!noVideo && audio.hasFile);
    if (!reuseFile || !audio.toggle()) beginSourceSwitch();
    setNoVideo(!noVideo);
  }

  useEffect(() => {
    if (silent) setPlayerState('paused');
  }, [silent, setPlayerState]);

  function playerReady(adapter: VideoPlayerAdapter) {
    lineSeek.cancel();
    const previous = sourceSwitch.current;
    sourceSwitch.current = null;
    playerAdapterRef.current = adapter;
    if (!previous) setHasPlayed(false);
    setPlayerState('paused');
    if (playbackSpeed !== 1) adapter.setPlaybackRate(playbackSpeed);
    const timeMs = previous?.timeMs ?? currentTimeMs;
    if (timeMs > 0) adapter.seekTo(timeMs / 1000);
    if (previous?.playing) adapter.play();
    else if (timeMs > 0) adapter.pause();
  }

  function playerChanged(state: PlayerState) {
    if (!playerAdapterRef.current?.isReady()) return;
    if (state !== 'playing' && state !== 'buffering') lineSeek.cancel();
    if (state === 'playing') setHasPlayed(true);
    setPlayerState(state === 'unstarted' ? 'paused' : state);
  }

  // Refresh saved attempts whenever the learner returns Home
  const refreshProjects = useCallback(async () => {
    try {
      const list = await getAllProjects();
      setLibrary(await homeLibrary(list, webExercise));
    } catch {
      // IndexedDB fallback
    }
  }, []);

  useEffect(() => {
    if (view === 'home') refreshProjects();
  }, [refreshProjects, view]);

  // Browser navigation can leave a lesson with an overlay open.
  useEffect(() => {
    if (view !== 'workspace') {
      setIsFocusMode(false);
      setShowRestartModal(false);
    }
    setIsCopyrightModalOpen(false);
    setBackupError(null);
    setNoVideo(false);
    // Import and Cancel stay in the same lesson until we return Home.
    if (view === 'home') setPracticeWithoutAudio(false);
    setPlayerError(null);
  }, [view]);

  const startImport = (video: ProjectVideo) => {
    setPendingVideo(video);
    setView('import');
  };

  const createProject = async (video: ProjectVideo, track: SubtitleTrack) => {
    const now = new Date().toISOString();
    const newProject: VideoProject = {
      id: `proj-${video.youtubeVideoId}-${Date.now()}`,
      youtubeVideoId: video.youtubeVideoId,
      youtubeUrl: video.youtubeUrl,
      title: video.title || `YouTube Video (${video.youtubeVideoId})`,
      createdAt: now,
      updatedAt: now,
      tracks: [track],
    };

    await saveProject(newProject);
    setPlayerError(null);
    openLesson(newProject);
    if (practiceWithoutAudio) setMode('multiple-choice');
    setView('workspace');
  };

  const resumeProject = async (selected: VideoProject) => {
    const saved = await getProgress(selected.id);
    openLesson(selected, saved);
    setView('workspace');
  };

  const handleSelectRecentProject = async (selected: VideoProject) => {
    try {
      await resumeProject(selected);
    } catch {
      alert('Could not load saved progress. Please try opening the lesson again.');
    }
  };

  const openSearchResult = async (video: ProjectVideo, track: SubtitleTrack) => {
    // Projects are newest first, including deliberate repeat attempts.
    const saved = (await getAllProjects()).find(candidate => {
      const existing = candidate.tracks[0];
      return candidate.youtubeVideoId === video.youtubeVideoId &&
        existing?.id === track.id && existing.languageCode === track.languageCode;
    });
    if (saved) await resumeProject(saved);
    else await createProject(video, track);
  };

  // Handle deleting project
  const handleDeleteProject = async (projectId: string) => {
    await deleteProject(projectId);
    if (project?.id === projectId) {
      setProject(null);
      setView('home');
    }
    refreshProjects();
  };

  const restoreBackup = async ({ project, progress }: Snapshot, choice: 'both' | 'replace') => {
    setConflict(null);
    if (choice === 'both') {
      const id = `proj-${project.youtubeVideoId}-restored-${Date.now()}`;
      project = { ...project, id, title: `${project.title || project.youtubeVideoId} (restored)` };
      if (progress) progress = { ...progress, projectId: id };
    }
    try {
      await saveProject(project);
      setPlayerError(null);
      openLesson(project, progress);
      setView('workspace');
      refreshProjects();
    } catch {
      setBackupError('Could not save this backup. Please try again.');
    }
  };

  const handleJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setBackupError(null);
    try {
      const text = await file.text();
      let backup: Snapshot;
      try {
        backup = importProjectFromJson(text);
      } catch (err) {
        setBackupError(err instanceof Error ? err.message : 'Could not recognize this backup.');
        return;
      }
      const existing = await getProjectById(backup.project.id);
      if (existing) {
        const saved = await getProgress(existing.id);
        resumeOnCancel.current = useLearningStore.getState().playerState === 'playing';
        if (resumeOnCancel.current) playerAdapterRef.current?.pause();
        const current = captureProgress();
        const progress = current?.projectId === existing.id && view === 'workspace' ? current : saved;
        setConflict({ local: { project: existing, progress }, backup });
        return;
      }
      await restoreBackup(backup, 'replace');
    } catch {
      setBackupError('Could not read this backup or compare it with your saved lesson. Please try again.');
    }
  };

  const activeTrack = getActiveTrack();
  const cueState = getActiveCueState();
  // A silent lesson can be read before the first timestamp.
  const currentCue = cueState.currentCue ?? (silent ? activeTrack?.cues[0] ?? null : null);
  const nextCue = silent && !cueState.currentCue ? activeTrack?.cues[1] ?? null : cueState.nextCue;
  const previousCue = cueState.previousCue;
  const exercise = mode === 'multiple-choice' || mode === 'typing';
  const quizCues = useMemo(() => prepareQuizCues(activeTrack?.cues ?? [], project?.title, activeTrack?.languageCode, {
    autoSegment, preferUnique, singleGapStart,
  }), [activeTrack, project?.title, autoSegment, preferUnique, singleGapStart]);

  // Only a completed answer can move the stop point. Clock jumps, replay
  // lead-in and switching out of Watch must never replace an open question.
  const pendingIndex = useMemo(() => quizCues.findIndex(cue => !completedCueIds.has(cue.id)),
    [quizCues, completedCueIds]);
  const pendingCue = quizCues[pendingIndex];
  // Next Line moves the lock explicitly, even if playback crosses a cue boundary.
  const waitingForNext = mode === 'multiple-choice' && !textOnly && pendingIndex > 0
    && exerciseLockedCueId === quizCues[pendingIndex - 1].id;
  // Question one is available as soon as the subtitles are, even during an intro or network wait.
  const showPending = pendingCue && !waitingForNext && (pendingIndex === 0 || textOnly ||
    currentTimeMs >= pendingCue.startMs || exerciseLockedCueId === pendingCue.id);
  // Typing follows the clock while Multiple Choice waits for navigation.
  const currentQuestion = showPending ? pendingCue
    : quizCues[pendingIndex < 0 ? quizCues.length - 1 : pendingIndex - 1] ?? null;
  const activeMiss = exercise && review?.active ? mistakes[review.completed] : undefined;
  // Match the first prepared phrase, just as review replay does for repeated lines.
  const reviewCue = activeMiss && quizCues.find(cue => cue.text === activeMiss.cueText);
  const transcriptIndex = reviewCue ? reviewCue.index
    : exercise && currentQuestion && (textOnly || activeCueIndex < 0) ? currentQuestion.index
    : silent && currentCue ? currentCue.index : activeCueIndex;
  const firstPlay = !textOnly && exercise && pendingIndex === 0 &&
    (currentTimeMs < pendingCue.startMs || (!hasPlayed && currentTimeMs === 0));
  const currentDifficulty = questionDifficulty ?? difficulty;
  // Prepare the same blanks for both tabs while the player is starting.
  const firstQuestion = useMemo(() => {
    if (view !== 'workspace' || pendingIndex !== 0) return undefined;
    return generateMultipleChoiceQuestion(quizCues[0], quizCues, currentDifficulty, exerciseSeed,
      activeTrack?.languageCode) ?? undefined;
  }, [view, pendingIndex, quizCues, currentDifficulty, exerciseSeed, activeTrack?.languageCode]);
  const canAdvance = !!(pendingCue && currentQuestion && completedCueIds.has(currentQuestion.id));

  // Keep playback and the question lock on the same line during feedback.
  const exerciseCue = mode === 'multiple-choice' && canAdvance ? currentQuestion : pendingCue;
  useEffect(() => {
    if (exercise && exerciseCue && exerciseCue === currentQuestion && exerciseLockedCueId !== exerciseCue.id) {
      setExerciseLockedCueId(exerciseCue.id);
    }
  }, [exercise, exerciseCue, currentQuestion, exerciseLockedCueId, setExerciseLockedCueId]);

  const typingInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    typingInput.current?.focus();
  }, [isFocusMode]);

  const [narrow, setNarrow] = useState(() => window.innerWidth < 1024);
  useEffect(() => {
    const updateLayout = () => setNarrow(window.innerWidth < 1024);
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, []);
  const exerciseFirst = exercise && pendingIndex >= 0;
  const stackedExercise = narrow && exerciseFirst;
  const exercisePanel = useRef<HTMLDivElement>(null);
  const quizComplete = pendingIndex < 0;
  // The results and the first question have different heights. Bring the
  // new prompt back into view, including after a replay or focus change.
  useLayoutEffect(() => {
    const panel = exercisePanel.current;
    // Results and missed-word review position their own focus targets.
    if (!panel || quizComplete || view !== 'workspace') return;
    const selected = focusedMobileMode();
    if (selected && !isFocusMode) {
      selected.scrollIntoView({ block: 'nearest' });
      return;
    }
    const rect = panel.getBoundingClientRect();
    const top = isFocusMode ? 0 : 100;
    if (rect.top < top || rect.bottom > window.innerHeight) {
      panel.scrollIntoView({ block: rect.height > window.innerHeight - top ? 'start' : 'nearest' });
    }
  }, [currentQuestion?.id, quizComplete, isFocusMode, mode, view, roundNumber]);

  // Position the mode row first, then let TypingMode keep the gap and answer in view.
  const focusTypingOnEntry = useRef(false);
  useLayoutEffect(() => {
    if (mode === 'typing' && focusTypingOnEntry.current) {
      typingInput.current?.focus({ preventScroll: true });
    }
    focusTypingOnEntry.current = false;
  }, [mode]);

  // Capture the selected line before a clock tick can move the transcript on.
  const repeatTarget = useRef<SubtitleCue | null>(null);
  const reviewTarget = useRef<SubtitleCue | null>(null);
  useEffect(() => {
    reviewTarget.current = null;
  }, [mode, view, project, roundNumber]);

  useLayoutEffect(() => {
    lineSeek.cancel();
  }, [lineSeek, mode, view, project, exerciseCue?.id, roundNumber]);
  const changeRepeat = useCallback((state: RepeatModeState) => {
    repeatTarget.current = state.mode === 'off' ? null : getActiveCueState().currentCue;
    lineSeek.cancel();
    setRepeatMode(state);
  }, [getActiveCueState, setRepeatMode, lineSeek]);

  useEffect(() => {
    if (exercise || view !== 'workspace') changeRepeat({ mode: 'off', count: 0 });
  }, [exercise, view, changeRepeat]);

  useEffect(() => {
    if (view !== 'workspace' || playerState !== 'playing') return;
    const interval = setInterval(() => {
      const player = playerAdapterRef.current;
      if (!player) return;
      const timeMs = Math.round(player.getCurrentTime() * 1000);
      const seek = lineSeek.check(player, timeMs);
      if (seek === 'waiting') return;
      if (seek === 'failed') {
        clearInterval(interval);
        player.pause();
        return;
      }
      const stopCue = exerciseCue ?? reviewTarget.current;
      if (exercise && stopCue) {
        const stopMs = Math.max(stopCue.startMs, stopCue.endMs - 50);
        if (timeMs >= stopMs) {
          // Clamp before publishing the clock so the transcript cannot flash
          // the next lyric while YouTube acknowledges the pause.
          setCurrentTimeMs(stopMs);
          reviewTarget.current = null;
          player.pause();
          if (timeMs > stopCue.endMs + 50) player.seekTo(stopMs / 1000);
          return;
        }
      }

      const target = repeatTarget.current;
      if (!exercise && target && repeatMode.mode !== 'off') {
        if (timeMs >= target.endMs) {
          const start = Math.max(0, target.startMs - CUE_REPLAY_LEAD_IN_MS);
          lineSeek.seek(player, target.id, start);
          setCurrentTimeMs(start);
          if (repeatMode.mode !== 'loop') {
            if (repeatMode.count <= 1) changeRepeat({ mode: 'off', count: 0 });
            else setRepeatMode({ ...repeatMode, count: repeatMode.count - 1 });
          }
          return;
        }
      }
      setCurrentTimeMs(timeMs);
    }, 100);

    return () => clearInterval(interval);
  }, [lineSeek, view, playerState, exercise, exerciseCue, repeatMode, changeRepeat, setCurrentTimeMs, setRepeatMode]);

  // Save every answer or pause, plus a periodic checkpoint during playback.
  // Reading the clock directly as an effect dependency would write at 10 Hz.
  const playbackSecond = Math.floor(currentTimeMs / 1000);
  const saveCurrentProgress = useCallback(() => {
    const progress = captureProgress();
    if (!progress) return;
    void saveProgress(progress).then(() => setSaveFailed(false), () => setSaveFailed(true));
  }, []);

  useEffect(() => {
    if (view === 'workspace' && project) saveCurrentProgress();
  }, [project, view, mode, difficulty, playbackSpeed, playbackSecond, activeCueIndex, playerState, score, totalAttempts,
      correctAnswers, completedCueIds, partialAnswer, mistakes, review, exerciseLockedCueId, saveCurrentProgress]);

  useEffect(() => {
    if (view !== 'workspace' || !project) {
      resumeAfterPicker.current = false;
      sourceSwitch.current = null;
      playerAdapterRef.current = null;
      setPlayerState('unstarted');
      return;
    }
    window.addEventListener('pagehide', saveCurrentProgress);
    return () => {
      window.removeEventListener('pagehide', saveCurrentProgress);
      if (useLearningStore.getState().project === project) saveCurrentProgress();
    };
  }, [view, project, setPlayerState, saveCurrentProgress]);

  function retryRecording() {
    setPracticeWithoutAudio(false);
    setPlayerState('loading');
    setPlayerError(null);
  }

  function changeMode(next: LearningMode) {
    lineSeek.cancel();
    if (practiceWithoutAudio && (next === 'watch' || next === 'karaoke')) retryRecording();
    setMode(next);
  }

  // Navigation handlers
  const handleSeekToCue = (cue: SubtitleCue) => {
    if (exercise) return;
    changeRepeat({ mode: 'off', count: 0 });
    if (silent) {
      setCurrentTimeMs(cue.startMs);
      return;
    }
    if (!playerAdapterRef.current) return;
    playerAdapterRef.current.seekTo(cue.startMs / 1000);
    playerAdapterRef.current.play();
  };

  const handleReplayPhrase = (cue: SubtitleCue) => {
    const player = playerAdapterRef.current;
    if (!player) return;
    reviewTarget.current = cue;
    if (lineSeek.seek(player, cue.id, Math.max(0, cue.startMs - CUE_REPLAY_LEAD_IN_MS))) player.play();
  };

  const handleReplayLine = (leadInMs: number = 0) => {
    typingInput.current?.focus();
    const cue = exercise ? currentQuestion ?? pendingCue : repeatTarget.current ?? getActiveCueState().currentCue;
    if (!cue || !playerAdapterRef.current) return;
    if (exercise && (!playerAdapterRef.current.isReady() || playerState === 'error')) return;
    const startMs = firstPlay ? cue.startMs : Math.max(0, cue.startMs - leadInMs);
    if (lineSeek.seek(playerAdapterRef.current, cue.id, startMs, playerState === 'buffering')) {
      playerAdapterRef.current.play();
    }
  };

  const handlePrevLine = () => {
    if (exercise) return;
    const prev = getActiveCueState().previousCue;
    if (prev) handleSeekToCue(prev);
  };

  const handleNextLine = () => {
    if (exercise) {
      if (!canAdvance) return;
      lineSeek.cancel();
      setExerciseLockedCueId(pendingCue.id);
      if (!playerAdapterRef.current) return;
      playerAdapterRef.current.seekTo(pendingCue.startMs / 1000);
      playerAdapterRef.current.play();
    } else {
      const next = nextCue;
      if (next) handleSeekToCue(next);
    }
  };

  const handleTogglePlay = () => {
    if (!playerAdapterRef.current) return;
    if (playerState === 'playing' || (audio.file && playerState === 'buffering')) {
      lineSeek.cancel();
      playerAdapterRef.current.pause();
    } else {
      playerAdapterRef.current.play();
    }
  };

  const handleChangeSpeed = (speed: number) => {
    setPlaybackSpeed(speed);
    if (playerAdapterRef.current) {
      playerAdapterRef.current.setPlaybackRate(speed);
    }
  };

  // Handle JSON file export
  const handleExportProject = async (proj: VideoProject) => {
    let progress;
    try {
      progress = proj.id === project?.id ? captureProgress() : await getProgress(proj.id);
    } catch {
      alert('Could not read saved progress for this backup. Please try again.');
      return;
    }
    const jsonStr = exportProjectToJson(proj, progress);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `LTL-project-${proj.youtubeVideoId}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const confirmRestart = () => {
    setShowRestartModal(false);
    // Clear input drafts even when restarting on the same question.
    setRoundNumber(previous => previous + 1);
    resetProgress();
    setHasPlayed(false);
    if (playerAdapterRef.current) {
      playerAdapterRef.current.seekTo((quizCues[0]?.startMs ?? 0) / 1000);
      playerAdapterRef.current.play();
    }
  };

  const resumeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resumeTimer.current),
    [mode, view, project, playerState, isFocusMode, showRestartModal]);

  const handleAnswerSubmit = (isCorrect: boolean, method: AnswerMethod) => {
    if (!currentQuestion || currentQuestion !== pendingCue || showRestartModal) return;
    recordAnswer(currentQuestion.id, isCorrect, method);
    const next = quizCues[pendingIndex + 1];
    if (!isCorrect || !next) return;
    if (silent) setCurrentTimeMs(next.startMs);
    if (textOnly || mode !== 'typing' || playerState === 'playing') return;
    // Typing can continue before playback starts without starting the recording.
    if (!hasPlayed) {
      setExerciseLockedCueId(next.id);
    } else {
      window.clearTimeout(resumeTimer.current);
      resumeTimer.current = window.setTimeout(() => {
        playerAdapterRef.current?.play();
      }, 1200);
    }
  };

  const requestRestart = () => {
    resumeOnCancel.current = playerState === 'playing';
    if (resumeOnCancel.current) {
      lineSeek.cancel();
      playerAdapterRef.current?.pause();
    }
    setShowRestartModal(true);
  };

  const cancelRestart = () => {
    if (resumeOnCancel.current) playerAdapterRef.current?.play();
    setShowRestartModal(false);
  };

  // Keyboard Shortcuts Listener
  const handleGlobalKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (view !== 'workspace' || playerError) return;
    if (isCopyrightModalOpen || (showRestartModal && e.key !== 'Escape')) return;
    const target = e.target;
    if (textOnly && e.key !== 'Escape' && !(silent && !exercise && ['ArrowLeft', 'ArrowRight', 'c', 'C'].includes(e.key))) return;
    if (typingInput.current && firstPlay && target === typingInput.current && e.code === 'Space' &&
        !typingInput.current?.value && !e.isComposing && playerState === 'paused') {
      e.preventDefault();
      if (!e.repeat) handleReplayLine();
      return;
    }
    if ((mode === 'typing' || typingInput.current) && e.key === 'F2' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      if (!e.repeat) handleReplayLine(CUE_REPLAY_LEAD_IN_MS);
      return;
    }
    if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable) && e.key !== 'Escape') return;

    if (e.key === 'Escape') {
      if (showRestartModal) {
        cancelRestart();
      } else if (isFocusMode) {
        setIsFocusMode(false);
      }
    } else if (e.code === 'Space') {
      const beforeFirstLine = firstPlay && playerState !== 'playing';
      if (target instanceof HTMLButtonElement && !(beforeFirstLine && target.dataset.mode === mode)) return;
      e.preventDefault();
      if (beforeFirstLine) handleReplayLine();
      else handleTogglePlay();
    } else if ((e.key === 'r' || e.key === 'R') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      // Replay refocuses the answer before the browser inserts the shortcut key.
      e.preventDefault();
      handleReplayLine(CUE_REPLAY_LEAD_IN_MS);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrevLine();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNextLine();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
    } else if (e.key === 'c' || e.key === 'C') {
      if (mode === 'watch' || mode === 'karaoke') {
        setSubtitlesVisible(!subtitlesVisible);
      }
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleGlobalKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  // Keep native Tab order aligned with the stacked layout without moving the player.
  const settings = (
    <div inert={isFocusMode} className="practice-settings flex flex-wrap items-center gap-3 text-xs max-lg:order-1">
      {(mode === 'multiple-choice' || mode === 'typing') && (
        <div className="flex flex-wrap items-center gap-1.5 xl:max-w-80">
          <label htmlFor="quiz-difficulty" className="text-slate-400 font-medium">
            {quizComplete || (showPending && pendingIndex === quizCues.length - 1)
              ? 'Next round difficulty' : 'Next question difficulty'}
          </label>
          <select
            id="quiz-difficulty"
            onFocus={event => event.currentTarget.scrollIntoView({ block: 'nearest' })}
            aria-describedby="blank-percentage"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
            className="bg-slate-950 border border-slate-800 text-indigo-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold scroll-mt-28 scroll-mb-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 cursor-pointer"
          >
            <option value="beginner">Beginner (10%)</option>
            <option value="intermediate">Intermediate (25%)</option>
            <option value="advanced">Advanced (50%)</option>
            <option value="expert">Expert (100%)</option>
          </select>
          <span id="blank-percentage" className="text-slate-400">
            {singleGapStart && difficulty === 'beginner'
              ? 'One blank to start, then 10% of words (minimum one).'
              : 'Percent of words hidden per question (rounded down, minimum one).'}
          </span>
        </div>
      )}
      {exercise && pendingCue && (
        <button
          type="button"
          onClick={requestRestart}
          className="px-3 py-2 bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-xl font-semibold cursor-pointer"
        >
          Restart quiz
        </button>
      )}

      <button
        onClick={() => {
          if (playerAdapterRef.current && playerState === 'playing') {
            lineSeek.cancel();
            playerAdapterRef.current.pause();
          }
          setIsFocusMode(true);
        }}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600/90 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md transition cursor-pointer shrink-0"
        title="Focus Mode (Only Video & MCQ Screen)"
      >
        <MaximizeIcon className="w-3.5 h-3.5" />
        <span>Focus Mode</span>
      </button>
    </div>
  );

  const questionPanel = exercise && (
    <div key="question-panel" ref={exercisePanel} className={`question-area lg:col-start-2 lg:row-start-1 lg:row-span-2 min-w-0 space-y-2 ${isFocusMode ? 'scroll-mt-2' : 'scroll-mt-28'}`}>
      {!quizComplete && (
        <p className="text-xs font-semibold text-indigo-300">
          Question {Math.max(1, pendingIndex + (showPending ? 1 : 0))} of {quizCues.length}
        </p>
      )}
      {mode === 'multiple-choice' && (
        <MultipleChoiceMode
          inputRef={typingInput}
          key={roundNumber}
          shortcutsDisabled={showRestartModal || isCopyrightModalOpen}
          firstPlay={firstPlay}
          preparedQuestion={firstQuestion}
          textOnly={textOnly}
          currentCue={currentQuestion}
          languageCode={activeTrack?.languageCode}
          allCues={quizCues}
          difficulty={currentDifficulty}
          seed={exerciseSeed}
          score={score}
          totalAttempts={totalAttempts}
          correctAnswers={correctAnswers}
          onAnswerSubmit={handleAnswerSubmit}
          onNextLine={handleNextLine}
          onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
          onReplayPhrase={textOnly ? undefined : handleReplayPhrase}
          onRestartGame={requestRestart}
          onSwitchMode={changeMode}
        />
      )}

      {mode === 'typing' && (
        <TypingMode
          inputRef={typingInput}
          key={roundNumber}
          firstPlay={firstPlay}
          preparedQuestion={firstQuestion}
          textOnly={textOnly}
          currentCue={currentQuestion}
          languageCode={activeTrack?.languageCode}
          allCues={quizCues}
          difficulty={currentDifficulty}
          seed={exerciseSeed}
          score={score}
          totalAttempts={totalAttempts}
          correctAnswers={correctAnswers}
          onAnswerSubmit={handleAnswerSubmit}
          onNextQuestion={canAdvance ? handleNextLine : undefined}
          onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
          onReplayPhrase={textOnly ? undefined : handleReplayPhrase}
          onRestartGame={requestRestart}
          onSwitchMode={changeMode}
        />
      )}
    </div>
  );

  return (
    <div data-design={design} data-view={view} className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      <link rel="license" href={fontLicense} />
      {/* App Header */}
      <header inert={isFocusMode || showRestartModal} className="web-bar sticky top-0 z-30 bg-slate-900/90 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 py-3.5 flex items-center justify-between shadow-xl">
        <button
          type="button"
          aria-label={modern && view === 'home' ? `${PRODUCT_FULL_NAME} Home` : 'Home'}
          onClick={() => setView('home')}
          className="web-brand flex items-center gap-2 sm:gap-3 cursor-pointer group shrink-0 rounded-xl text-left focus-visible:outline-indigo-400"
        >
          {modern ? (
            <>
              <img src={mark} width={30} height={30} alt="" />
              <span>{view === 'home' ? PRODUCT_FULL_NAME : 'Home'}</span>
            </>
          ) : (
            <>
              <span className="p-2 bg-gradient-to-tr from-indigo-600 to-purple-600 rounded-xl text-white shadow-lg shadow-indigo-600/30 group-hover:scale-105 transition">
                <YoutubeIcon className="w-5 h-5" />
              </span>
              <span>
                <span className="flex items-center gap-2">
                  <span className={`text-xl font-extrabold tracking-tight text-white ${view === 'home' ? '' : 'hidden sm:block'}`}>{PRODUCT_NAME}</span>
                  {view !== 'home' && (
                    <span className="text-sm font-semibold text-indigo-200 group-hover:underline">Home</span>
                  )}
                </span>
                <span className="text-[11px] text-slate-400 hidden sm:block">{PRODUCT_FULL_NAME}</span>
              </span>
            </>
          )}
        </button>

        {/* Action Controls & Navigation */}
        <div className="web-actions flex flex-wrap justify-end items-center gap-1.5 lg:gap-3">
          <a
            href={import.meta.env.MODE === 'pages' ? '../docs/' : 'https://syedbaqarabbas.github.io/learn-through-lyrics/docs/'}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-indigo-400/90 hover:text-indigo-300 px-2.5 py-1 rounded-xl bg-indigo-500/10 border border-indigo-500/20 transition font-medium inline-flex items-center gap-1.5"
          >
            <ExternalLinkIcon className="w-3 h-3" />
            Docs
          </a>
          <button
            onClick={() => setIsCopyrightModalOpen(true)}
            className="text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded-xl border border-slate-700 transition cursor-pointer font-medium"
          >
            Legal Notice
          </button>
          <button type="button" className="design-switch text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded-xl border border-slate-700 cursor-pointer font-medium"
            title={modern ? 'Switch to the legacy design' : 'Switch to the modern design'}
            onClick={() => changeDesign(modern ? 'legacy' : 'modern')}>
            {modern && <PanelsTopLeft aria-hidden="true" size={16} />}
            {modern ? 'Legacy' : 'Modern'}
          </button>

          {view === 'workspace' && project && (
            <>
              <button
                disabled={!!playerError}
                onClick={() => startImport({ ...project, durationMs: playerDurationMs(playerAdapterRef.current) })}
                aria-label="Import Subtitles"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                <SubtitlesIcon className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Import Subtitles</span>
              </button>

              <button
                onClick={() => handleExportProject(project)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md transition cursor-pointer"
                title="Export & download project (.json)"
                aria-label="Download Project"
              >
                <DownloadIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Download Project</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main inert={showRestartModal} className="web-main flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {/* Keep the search form and results ready for Cancel and browser Back. */}
        <Activity mode={view === 'home' ? 'visible' : 'hidden'}>
          <div className="home-screen space-y-6 sm:space-y-8 py-1 sm:py-6" data-saved={hasLessons} data-resume={!!resume}>
            {resume && identity && (
              <button type="button" onClick={() => handleSelectRecentProject(resume)}
                className="resume-entry block w-full max-w-3xl mx-auto rounded-2xl border border-indigo-500/60 bg-indigo-950/70 p-4 text-left hover:bg-indigo-900 focus-visible:ring-2 focus-visible:ring-indigo-300">
                {modern && (
                  <>
                    <img className="resume-glow" alt="" src={`https://img.youtube.com/vi/${resume.youtubeVideoId}/hqdefault.jpg`} />
                    <img className="resume-art" alt="" src={`https://img.youtube.com/vi/${resume.youtubeVideoId}/hqdefault.jpg`}
                      onError={event => { event.currentTarget.hidden = true; }} key={resume.youtubeVideoId} />
                  </>
                )}
                <span className="resume-label block text-sm font-bold text-indigo-300">{modern && <Play size={15} fill="currentColor" aria-hidden="true" />}Continue</span>
                <span className="resume-title block text-xl font-bold wrap-anywhere">{identity.title}</span>
                <span className="block text-sm text-slate-300 wrap-anywhere">{[identity.language, library.attempts.get(resume.id), identity.detail].filter(Boolean).join(' · ')}</span>
                <span className="block mt-2 font-semibold">{library.statuses.get(resume.id)?.text}</span>
              </button>
            )}
            <div className={`home-tools text-center ${hasLessons ? "space-y-2" : "space-y-3"} sm:space-y-4 max-w-3xl mx-auto`}>
              <div className={modern ? 'starter-block' : `contents ${hasLessons ? 'space-y-2' : 'space-y-3'} sm:space-y-4`}>
                {modern ? (
                  <h1>{resume ? 'Your lessons' : 'A trip to the sea'}</h1>
                ) : (
                  <h1 className={resume ? "sr-only" : `${hasLessons ? "max-sm:sr-only" : ""} text-[22px] sm:text-4xl text-balance font-black text-slate-100 tracking-tight leading-tight`}>
                    Master Any Language Through <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400">Song Lyrics & Videos</span>
                  </h1>
                )}
                {library && <StarterLesson hasLessons={hasLessons} modern={modern} />}
              </div>
              <ProjectStarter modern={modern} library={library} onResume={resumeProject} onImport={startImport} onCreate={openSearchResult} />

            </div>

            {/* Recent Projects Section */}
            <RecentProjectsList
              projects={view === 'home' ? library?.projects ?? [] : []}
              attempts={library?.attempts}
              statuses={library?.statuses}
              onSelectProject={handleSelectRecentProject}
              onNewAttempt={async selected => {
                try {
                  await createProject(selected, selected.tracks[0]);
                } catch {
                  alert('Could not save a new attempt. Please try again.');
                }
              }}
              onDeleteProject={handleDeleteProject}
              onExportProject={handleExportProject}
            />
          </div>
        </Activity>

        {view === 'workspace' && audio.picker}
        {playerError && view !== 'home' && (
          <section className="media-error max-w-2xl mx-auto space-y-4 text-center">
            <h2 role="alert" className="text-lg font-semibold text-amber-300">{playerError}</h2>
            <div className="flex justify-center gap-3">
              <button className="rounded-xl bg-indigo-600 px-4 py-2" onClick={retryRecording}>Retry</button>
              {view === 'workspace' && quizCues.some(cue => practiceText(cue.text)) && (
                <button className="rounded-xl bg-slate-700 px-4 py-2" onClick={() => {
                  if (!exercise) setMode('multiple-choice');
                  setPracticeWithoutAudio(true);
                  setPlayerError(null);
                }}>Practice text</button>
              )}
            </div>
            {view === 'workspace' && <AudioSourceControl audio={audio} noVideo={noVideo} onToggleVideo={toggleVideo}/>}
            <p>Paste a link to a different recording.</p>
            {view === 'workspace' && activeTrack && (
              <p className="text-slate-300">
                Start a new lesson with {activeTrack.filename} ({activeTrack.cues.length} cues).
                Your original lesson stays saved. Check that the timing matches the new recording.
              </p>
            )}
            <YouTubeUrlForm
              unavailableVideoId={view === 'workspace' ? project?.youtubeVideoId : pendingVideo?.youtubeVideoId}
              onSubmit={(youtubeVideoId, youtubeUrl) => {
                const video = { youtubeVideoId, youtubeUrl };
                if (view === 'workspace' && activeTrack) return createProject(video, activeTrack);
                setPlayerError(null);
                startImport(video);
              }}
            />
          </section>
        )}

        {/* VIEW 2: IMPORT SUBTITLES */}
        {view === 'import' && pendingVideo && !playerError && (
          <div className="import-page py-6 space-y-6 max-w-3xl mx-auto">
            {!practiceWithoutAudio && (
              <div className="max-w-md mx-auto space-y-2 text-center">
                <p>Play the video to check it works before importing subtitles.</p>
                <YouTubePlayer ref={previewPlayerRef} videoId={pendingVideo.youtubeVideoId} onError={setPlayerError} />
              </div>
            )}
            <SubtitleImportPanel
              onFileSelected={() => setBackupError(null)}
              youtubeUrl={pendingVideo.youtubeUrl}
              getRecordingDurationMs={() => playerDurationMs(previewPlayerRef.current) ?? pendingVideo.durationMs}
              onTrackImported={(track, title) => createProject({ ...pendingVideo, title: title || pendingVideo.title }, track)}
              onCancel={() => window.history.back()}
            />

            <LegalDisclaimerBanner onOpenNoticeModal={() => setIsCopyrightModalOpen(true)} />
          </div>
        )}

        {/* VIEW 3: LEARNING WORKSPACE */}
        {view === 'workspace' && project && !playerError && (
          <div data-session={mode} className={exerciseFirst ? 'grid grid-cols-1 gap-6 [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-indigo-300 [&_:focus-visible]:scroll-mt-28' : 'space-y-6'}>
            {saveFailed && (
              <p role="alert" className="text-sm text-amber-300">
                Progress could not be saved in this browser. Download the project to keep a backup.
              </p>
            )}
            {modern && !noVideo && !practiceWithoutAudio && (
              <img className="session-light" src={`https://img.youtube.com/vi/${project.youtubeVideoId}/hqdefault.jpg`}
                alt="" key={project.youtubeVideoId} onError={event => { event.currentTarget.hidden = true; }} />
            )}
            {/* Top Workspace Header Bar */}
            <div inert={isFocusMode} className={`session-header flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 bg-slate-900/80 border border-slate-800 rounded-2xl shadow-lg ${exerciseFirst ? 'max-lg:contents' : ''}`}>
              <div className={`min-w-0 flex-1 ${exerciseFirst ? 'max-lg:order-1' : ''}`}>
                <h2 className="text-base font-bold text-slate-100 line-clamp-2 wrap-anywhere">
                  {project.title || `YouTube Video (${project.youtubeVideoId})`}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Track: <strong className="text-indigo-400">{activeTrack?.languageName}</strong> ({activeTrack?.cues.length} cues)
                </p>
              </div>

              {/* Learning Mode Tabs */}
              <div className="practice-modes flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 sm:max-w-sm">
                {(['watch', 'karaoke', 'multiple-choice', 'typing'] as LearningMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={event => {
                      // Keyboard and assistive activations have no pointer click count.
                      if (m === 'typing' && event.detail === 0 && window.innerWidth < 1024) {
                        if (mode === m) typingInput.current?.focus();
                        else focusTypingOnEntry.current = true;
                      }
                      changeMode(m);
                    }}
                    data-mode={m}
                    title={modern && (m === 'typing' || m === 'multiple-choice') ? 'Multiple Choice and Typing share progress and score' : undefined}
                    aria-pressed={mode === m}
                    className={`scroll-mt-24 max-sm:px-1 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 ${
                      mode === m
                        ? 'bg-indigo-600 text-white shadow-md'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    {m.replace('-', ' ')}
                  </button>
                ))}
                <p className="basis-full px-2 pb-1 text-xs text-slate-400">
                  Multiple Choice and Typing share progress and score. Switching keeps your answers, points and penalties.
                </p>
              </div>

              {!stackedExercise && settings}
            </div>

            <div className={`grid grid-cols-1 gap-6 ${exerciseFirst ? 'max-lg:contents' : ''}`}>
              {/* Keep one player and one set of answer handlers mounted across focus changes. */}
              <div data-focus-mode={isFocusMode} className={isFocusMode
                ? 'fixed inset-0 z-50 bg-slate-950 p-4 sm:p-8 flex flex-col overflow-y-auto'
                : 'min-w-0'}>
                {isFocusMode && (
                  <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800 shrink-0">
                    <div className="flex items-center gap-3">
                      <span className="font-extrabold text-base sm:text-lg text-white bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
                        {PRODUCT_NAME} — Focus Mode
                      </span>
                      <span className="text-xs text-indigo-400 bg-indigo-950/80 border border-indigo-500/30 px-2.5 py-0.5 rounded-full capitalize font-mono">
                        {currentDifficulty} ({mode})
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        if (playerAdapterRef.current && playerState === 'playing') {
                          lineSeek.cancel();
                          playerAdapterRef.current.pause();
                        }
                        setIsFocusMode(false);
                      }}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer shadow-md"
                    >
                      <MinimizeIcon className="w-4 h-4" />
                      <span>Exit Focus Mode (Esc)</span>
                    </button>
                  </div>
                )}
                <div className={`player-layout grid items-start lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4 lg:gap-6 ${isFocusMode ? 'w-full max-w-7xl mx-auto my-auto' : ''}`}>
                  {stackedExercise && questionPanel}
                  <div className="media-column min-w-0 space-y-3">
                    {silent ? <AudioPanel/> : practiceWithoutAudio ? (
                      <div className="rounded-xl bg-slate-900 p-4">
                        <p className="font-semibold">Text only · Practice without audio</p>
                        <button className="mt-2 underline" onClick={retryRecording}>Retry recording</button>
                      </div>
                    ) : audio.file ? (
                      <>
                        <AudioPlayer file={audio.file} onReady={playerReady} onStateChange={playerChanged}
                          onError={audio.fail}/>
                        <AudioPanel filename={audio.file.name} timeMs={currentTimeMs}
                          durationMs={playerDurationMs(playerAdapterRef.current)} state={playerState}
                          toggle={handleTogglePlay}/>
                      </>
                    ) : (
                      <YouTubePlayer
                        key={project.updatedAt}
                        videoId={project.youtubeVideoId}
                        onPlaybackRateChange={setPlaybackSpeed}
                        onStateChange={playerChanged}
                        onReady={playerReady}
                        onError={message => {
                          sourceSwitch.current = null;
                          lineSeek.cancel();
                          playerAdapterRef.current = null;
                          setPlayerState('error');
                          setIsFocusMode(false);
                          setShowRestartModal(false);
                          setPlayerError(message);
                        }}
                      />
                    )}
                    <AudioSourceControl audio={audio} noVideo={noVideo} onToggleVideo={toggleVideo}/>
                  </div>

                  {/* Place the active lyric beside the player, leaving speed and replay directly below it. */}
                  {!exercise && (
                    <div className="lyric-column lg:col-start-2 lg:row-start-1 lg:row-span-2 min-w-0">
                      {mode === 'watch' && (
                        <WatchMode
                          currentCue={currentCue}
                          silent={silent}
                          isPlaying={playerState === 'playing'}
                          subtitlesVisible={subtitlesVisible}
                          onTogglePlay={handleTogglePlay}
                          onToggleSubtitles={() => setSubtitlesVisible(!subtitlesVisible)}
                          onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                          onPrevLine={handlePrevLine}
                          onNextLine={handleNextLine}
                        />
                      )}

                      {mode === 'karaoke' && (
                        <KaraokeMode
                          currentCue={currentCue}
                          previousCue={previousCue}
                          nextCue={nextCue}
                          silent={silent}
                          isPlaying={playerState === 'playing'}
                          onTogglePlay={handleTogglePlay}
                          onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                          onPrevLine={handlePrevLine}
                          onNextLine={handleNextLine}
                        />
                      )}
                    </div>
                  )}

                  {!stackedExercise && questionPanel}

                  {!textOnly && <LineRepeatControls
                    currentCue={currentCue}
                    disablePrevious={exercise}
                    disableNext={exercise && !canAdvance}
                    repeatState={repeatMode}
                    playbackSpeed={playbackSpeed}
                    onSetRepeatMode={changeRepeat}
                    allowRepeat={!exercise}
                    onReplayLine={handleReplayLine}
                    onPrevLine={handlePrevLine}
                    onNextLine={handleNextLine}
                    onChangeSpeed={handleChangeSpeed}
                  />}
                </div>
              </div>

              {stackedExercise && settings}

              {/* Synchronized Transcript */}
              <div inert={isFocusMode} className={exerciseFirst ? 'min-w-0 max-lg:order-2' : 'min-w-0'}>
                <div className="track-lines bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                      <SubtitlesIcon className="w-4 h-4 text-indigo-400" />
                      <span>{textOnly ? 'Subtitles' : 'Synchronized Subtitles'}</span>
                    </h3>
                    <span className="text-xs text-slate-400 font-mono">
                      {reviewCue || textOnly || activeCueIndex < 0 ? 'Subtitle' : 'Playback line'}{' '}
                      <span>{transcriptIndex + 1} / {activeTrack?.cues.length ?? 0}</span>
                    </span>
                  </div>

                  <TranscriptView
                    cues={activeTrack?.cues || []}
                    activeCueIndex={transcriptIndex}
                    completedCueIds={completedCueIds}
                    onSeekToCue={handleSeekToCue}
                    mode={mode}
                    subtitlesVisible={subtitlesVisible}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {conflict && (
        <RestoreDialog
          {...conflict}
          onCancel={() => {
            setConflict(null);
            if (resumeOnCancel.current) playerAdapterRef.current?.play();
          }}
          onRestore={choice => restoreBackup(conflict.backup, choice)}
        />
      )}

      {/* Restart confirmation */}
      {showRestartModal && (
        <div role="dialog" aria-modal="true" aria-labelledby="restart-title" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <div className="p-3 bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20">
                <AlertTriangleIcon className="w-8 h-8" />
              </div>
              <h3 id="restart-title" className="text-lg font-bold text-slate-100">
                Restart this quiz?
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Restarting will clear your answers, mistakes and score and play the song from the beginning.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                autoFocus
                onClick={cancelRestart}
                className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmRestart}
                className="flex-1 px-4 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-semibold transition shadow-lg cursor-pointer"
              >
                Confirm & Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Footer */}
      <footer inert={isFocusMode || showRestartModal} className="web-footer border-t border-slate-800 px-4 py-5 text-xs text-slate-400">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-center sm:justify-between gap-3">
          <p className="text-center">For non-commercial learning only. Please respect copyright.</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <label
              className="focus-within:ring-2 focus-within:ring-indigo-400 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-indigo-300 hover:bg-slate-800 font-semibold cursor-pointer"
              title="Restore a lesson from an LTL backup file (.json)"
            >
              <UploadIcon className="w-3.5 h-3.5" />
              <span>Restore Backup</span>
              <input ref={backupInput} type="file" aria-describedby={backupError ? 'backup-error' : undefined} aria-label="Restore Backup (.json)" accept=".json" onChange={handleJsonImport} className="sr-only" />
            </label>
            {!!library?.projects.length && (
              <button
                onClick={async () => {
                  if (confirm('Clear all lessons, progress and settings saved in this browser?')) {
                    await clearAllLocalData();
                    changeDesign('modern');
                    setProject(null);
                    setView('home');
                    refreshProjects();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:text-red-400 hover:bg-slate-900 cursor-pointer"
              >
                <TrashIcon className="w-3.5 h-3.5" />
                Clear saved data
              </button>
            )}
          </div>
        </div>
        {backupError && (
          <div className="max-w-4xl mx-auto mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-900 bg-red-950/40 p-3 text-sm">
            <p id="backup-error" role="alert" className="flex-1 min-w-[12rem] text-red-200">
              {backupError} Your saved progress is unchanged.
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => backupInput.current?.click()}
              className="rounded-lg bg-slate-800 px-3 py-2 font-semibold text-indigo-200 hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
            >
              Choose another backup file
            </button>
          </div>
        )}
      </footer>

      {/* Copyright Notice & Legal Disclaimer Modal */}
      <CopyrightNoticeModal
        isOpen={isCopyrightModalOpen}
        onClose={() => setIsCopyrightModalOpen(false)}
      />
    </div>
  );
}

export default App;
