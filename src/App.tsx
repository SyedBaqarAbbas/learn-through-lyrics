import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { PRODUCT_NAME, PRODUCT_FULL_NAME, PRODUCT_TAGLINE } from './config/branding';
import { useLearningStore } from './stores/useLearningStore';
import type { LearningMode, DifficultyLevel } from './stores/useLearningStore';
import { YouTubeUrlForm } from './features/video/YouTubeUrlForm';
import { YouTubePlayer } from './features/video/YouTubePlayer';
import { SubtitleImportPanel } from './features/transcripts/SubtitleImportPanel';
import { TranscriptView } from './features/transcripts/TranscriptView';
import { WatchMode } from './features/exercises/WatchMode';
import { KaraokeMode } from './features/exercises/KaraokeMode';
import { MultipleChoiceMode } from './features/exercises/MultipleChoiceMode';
import { TypingMode } from './features/exercises/TypingMode';
import { LineRepeatControls, CUE_REPLAY_LEAD_IN_MS } from './features/exercises/LineRepeatControls';
import { mergeShortCues, findMergedCueIndex } from './features/exercises/mergeShortCues';
import { RecentProjectsList } from './features/persistence/RecentProjectsList';
import type { VideoPlayerAdapter } from './types/player';
import type { VideoProject, SubtitleTrack, SubtitleCue } from './types/transcript';
import {
  saveProject,
  getAllProjects,
  deleteProject,
  saveProgress,
  getProgress,
  importProjectFromJson,
  exportProjectToJson,
  clearAllLocalData,
} from './features/persistence/db';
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

type ViewMode = 'home' | 'import' | 'workspace';

export function App() {
  const [view, setView] = useState<ViewMode>('home');
  const [activeUrl, setActiveUrl] = useState<string>('');
  const [activeVideoId, setActiveVideoId] = useState<string>('');
  const [recentProjects, setRecentProjects] = useState<VideoProject[]>([]);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [pendingDifficulty, setPendingDifficulty] = useState<DifficultyLevel | null>(null);
  const [showDifficultyConfirmModal, setShowDifficultyConfirmModal] = useState<boolean>(false);
  const [isCopyrightModalOpen, setIsCopyrightModalOpen] = useState<boolean>(false);

  const playerAdapterRef = useRef<VideoPlayerAdapter | null>(null);

  const {
    project,
    mode,
    difficulty,
    subtitlesVisible,
    playbackSpeed,
    playerState,
    activeCueIndex,
    repeatMode,
    score,
    completedCueIds,
    totalAttempts,
    correctAnswers,
    exerciseSeed,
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

  // Load saved projects on initial render
  const refreshProjects = useCallback(async () => {
    try {
      const list = await getAllProjects();
      setRecentProjects(list);
    } catch {
      // IndexedDB fallback
    }
  }, []);

  useEffect(() => {
    refreshProjects();
  }, [refreshProjects]);

  // Handle URL submission on Home View
  const handleUrlSubmit = (videoId: string, normalizedUrl: string) => {
    setActiveVideoId(videoId);
    setActiveUrl(normalizedUrl);
    setView('import');
  };

  // Handle Track Imported
  const handleTrackImported = async (track: SubtitleTrack) => {
    const newProject: VideoProject = {
      id: `proj-${activeVideoId}-${Date.now()}`,
      youtubeVideoId: activeVideoId,
      youtubeUrl: activeUrl,
      title: `YouTube Video (${activeVideoId})`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      tracks: [track],
    };

    await saveProject(newProject);
    setProject(newProject);
    setView('workspace');
    refreshProjects();
  };

  // Handle selecting recent project
  const handleSelectRecentProject = async (selected: VideoProject) => {
    setProject(selected);
    setActiveVideoId(selected.youtubeVideoId);
    setActiveUrl(selected.youtubeUrl);

    // Restore saved progress if available
    try {
      const saved = await getProgress(selected.id);
      if (saved) {
        if (saved.mode) setMode(saved.mode as LearningMode);
        if (saved.difficulty) setDifficulty(saved.difficulty as DifficultyLevel);
      }
    } catch {
      // ignore
    }

    setView('workspace');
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

  // Handle JSON file import
  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const { project: importedProj } = importProjectFromJson(text);
        await saveProject(importedProj);
        setProject(importedProj);
        setActiveVideoId(importedProj.youtubeVideoId);
        setActiveUrl(importedProj.youtubeUrl);
        setView('workspace');
        refreshProjects();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to import JSON project.');
      }
    };
    reader.readAsText(file);
  };

  // Playback polling loop (100ms interval when video is playing)
  useEffect(() => {
    if (view !== 'workspace' || !playerAdapterRef.current) return;

    const interval = setInterval(() => {
      if (playerAdapterRef.current && playerState === 'playing') {
        const seconds = playerAdapterRef.current.getCurrentTime();
        const timeMs = Math.round(seconds * 1000);
        setCurrentTimeMs(timeMs);

        // Handle Line Repeat Mode looping or exercise mode auto-pause
        const isExerciseMode = mode === 'multiple-choice' || mode === 'typing';

        if (isExerciseMode) {
          // Use the exercise-locked cue for auto-pause so we don't race ahead
          const store = useLearningStore.getState();
          const lockedId = store.exerciseLockedCueId;
          const track = store.getActiveTrack();

          if (lockedId && track) {
            // Find the locked cue in the merged cues list for accurate endMs
            const merged = mergeShortCues(track.cues);
            const lockedCue = merged.find((c) => c.id === lockedId);

            if (lockedCue && !store.completedCueIds.has(lockedCue.id)) {
              if (timeMs >= lockedCue.endMs - 50) {
                playerAdapterRef.current.pause();
                // Clamp playback to the end of the locked cue
                if (timeMs > lockedCue.endMs + 50) {
                  playerAdapterRef.current.seekTo(Math.max(0, (lockedCue.endMs - 50) / 1000));
                }
              }
            }
          } else if (!lockedId) {
            // No cue locked yet — find and lock the current merged cue
            const track2 = store.getActiveTrack();
            if (track2) {
              const merged = mergeShortCues(track2.cues);
              const idx = findMergedCueIndex(merged, timeMs);
              if (idx >= 0 && !store.completedCueIds.has(merged[idx].id)) {
                setExerciseLockedCueId(merged[idx].id);
              }
            }
          }
        } else {
          // Non-exercise modes: handle repeat mode
          const currentCue = getActiveCueState().currentCue;
          if (currentCue && repeatMode.mode !== 'off') {
            if (timeMs >= currentCue.endMs) {
              if (repeatMode.mode === 'once') {
                playerAdapterRef.current.seekTo((currentCue.startMs - CUE_REPLAY_LEAD_IN_MS) / 1000);
                setRepeatMode({ mode: 'off', count: 0 });
              } else if (repeatMode.mode === 'three') {
                if (repeatMode.count > 1) {
                  playerAdapterRef.current.seekTo((currentCue.startMs - CUE_REPLAY_LEAD_IN_MS) / 1000);
                  setRepeatMode({ mode: 'three', count: repeatMode.count - 1 });
                } else {
                  setRepeatMode({ mode: 'off', count: 0 });
                }
              } else if (repeatMode.mode === 'loop') {
                playerAdapterRef.current.seekTo((currentCue.startMs - CUE_REPLAY_LEAD_IN_MS) / 1000);
              }
            }
          }
        }
      }
    }, 100);

    return () => clearInterval(interval);
  }, [view, playerState, repeatMode, getActiveCueState, setCurrentTimeMs, setRepeatMode]);

  // Auto-save project progress to IndexedDB
  useEffect(() => {
    if (project && view === 'workspace') {
      saveProgress({
        projectId: project.id,
        mode,
        difficulty,
        activeCueIndex,
        currentTimeMs: useLearningStore.getState().currentTimeMs,
        score,
        totalAttempts,
        correctAnswers,
        completedCueIds: Array.from(completedCueIds),
        updatedAt: new Date().toISOString(),
      });
    }
  }, [project, view, mode, difficulty, activeCueIndex, score, totalAttempts, correctAnswers, completedCueIds]);

  // Navigation handlers
  const handleSeekToCue = (cue: SubtitleCue) => {
    if (playerAdapterRef.current) {
      playerAdapterRef.current.seekTo(cue.startMs / 1000);
      playerAdapterRef.current.play();
    }
  };

  const handleReplayLine = (leadInMs: number = 0) => {
    const isExerciseMode = mode === 'multiple-choice' || mode === 'typing';
    const store = useLearningStore.getState();

    if (isExerciseMode && store.exerciseLockedCueId) {
      // Replay the locked merged cue
      const track = store.getActiveTrack();
      if (track && playerAdapterRef.current) {
        const merged = mergeShortCues(track.cues);
        const lockedCue = merged.find((c) => c.id === store.exerciseLockedCueId);
        if (lockedCue) {
          const seekTime = Math.max(0, lockedCue.startMs - leadInMs) / 1000;
          playerAdapterRef.current.seekTo(seekTime);
          playerAdapterRef.current.play();
          return;
        }
      }
    }

    const cue = getActiveCueState().currentCue;
    if (cue && playerAdapterRef.current) {
      const seekTime = Math.max(0, cue.startMs - leadInMs) / 1000;
      playerAdapterRef.current.seekTo(seekTime);
      playerAdapterRef.current.play();
    }
  };

  const handlePrevLine = () => {
    const prev = getActiveCueState().previousCue;
    if (prev && playerAdapterRef.current) {
      playerAdapterRef.current.seekTo(prev.startMs / 1000);
      playerAdapterRef.current.play();
    }
  };

  const handleNextLine = () => {
    const isExerciseMode = mode === 'multiple-choice' || mode === 'typing';
    const store = useLearningStore.getState();

    if (isExerciseMode) {
      // Navigate using merged cues
      const track = store.getActiveTrack();
      if (track && playerAdapterRef.current) {
        const merged = mergeShortCues(track.cues);
        const lockedId = store.exerciseLockedCueId;
        let currentIdx = -1;
        if (lockedId) {
          currentIdx = merged.findIndex((c) => c.id === lockedId);
        } else {
          const timeMs = Math.round(playerAdapterRef.current.getCurrentTime() * 1000);
          currentIdx = findMergedCueIndex(merged, timeMs);
        }

        const nextIdx = currentIdx + 1;
        if (nextIdx < merged.length) {
          setExerciseLockedCueId(null); // Clear lock so the new cue gets locked
          playerAdapterRef.current.seekTo(merged[nextIdx].startMs / 1000);
          playerAdapterRef.current.play();
          return;
        }
      }
    } else {
      const next = getActiveCueState().nextCue;
      if (next && playerAdapterRef.current) {
        playerAdapterRef.current.seekTo(next.startMs / 1000);
        playerAdapterRef.current.play();
      }
    }
  };

  const handleTogglePlay = () => {
    if (!playerAdapterRef.current) return;
    if (playerState === 'playing') {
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
  const handleExportProject = (proj: VideoProject) => {
    const jsonStr = exportProjectToJson(proj);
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

  const handleRestartGame = () => {
    resetProgress();
    setExerciseLockedCueId(null);
    if (playerAdapterRef.current) {
      playerAdapterRef.current.seekTo(0);
      playerAdapterRef.current.play();
    }
  };

  // Answer Submit Callback (Auto-resume playback on correct answer)
  const handleAnswerSubmit = (isCorrect: boolean) => {
    const store = useLearningStore.getState();
    const lockedId = store.exerciseLockedCueId;
    // Use the locked cue id if available, otherwise fall back to active cue
    const cueId = lockedId || getActiveCueState().currentCue?.id;
    if (cueId) {
      recordAnswer(cueId, isCorrect);
      if (isCorrect && playerAdapterRef.current) {
        // Clear the exercise lock so the next cue can be locked
        setExerciseLockedCueId(null);
        setTimeout(() => {
          playerAdapterRef.current?.play();
        }, 1200);
      }
    }
  };

  // Mid-game difficulty change confirmation handlers
  const handleRequestDifficultyChange = (newDifficulty: DifficultyLevel) => {
    if (newDifficulty === difficulty) return;
    if (playerState === 'playing') {
      playerAdapterRef.current?.pause();
    }
    setPendingDifficulty(newDifficulty);
    setShowDifficultyConfirmModal(true);
  };

  const handleConfirmDifficultyChange = () => {
    if (pendingDifficulty) {
      setDifficulty(pendingDifficulty);
      resetProgress();
      playerAdapterRef.current?.seekTo(0);
      playerAdapterRef.current?.play();
    }
    setShowDifficultyConfirmModal(false);
    setPendingDifficulty(null);
  };

  const handleCancelDifficultyChange = () => {
    setShowDifficultyConfirmModal(false);
    setPendingDifficulty(null);
  };

  // Keyboard Shortcuts Listener
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape') {
        if (showDifficultyConfirmModal) {
          handleCancelDifficultyChange();
        } else if (isFocusMode) {
          setIsFocusMode(false);
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReplayLine(CUE_REPLAY_LEAD_IN_MS);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevLine();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const isExerciseMode = mode === 'multiple-choice' || mode === 'typing';
        if (isExerciseMode) {
          const store = useLearningStore.getState();
          const lockedId = store.exerciseLockedCueId;
          // Block ArrowRight from skipping forward in exercise mode if current cue is not completed!
          if (lockedId && !store.completedCueIds.has(lockedId)) {
            return;
          }
        }
        handleNextLine();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
      } else if (e.key === 'c' || e.key === 'C') {
        if (mode === 'watch' || mode === 'karaoke') {
          setSubtitlesVisible(!subtitlesVisible);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [playerState, subtitlesVisible, mode, getActiveCueState, isFocusMode, showDifficultyConfirmModal, pendingDifficulty, difficulty]);

  const activeTrack = getActiveTrack();
  const { currentCue, previousCue, nextCue } = getActiveCueState();

  // Compute merged cues for exercise modes (cues <5s get concatenated with next)
  const mergedCues = useMemo(() => {
    if (!activeTrack) return [];
    return mergeShortCues(activeTrack.cues);
  }, [activeTrack]);

  // Find the current merged cue based on exercise lock or current time
  const currentMergedCue = useMemo(() => {
    if (exerciseLockedCueId) {
      return mergedCues.find((c) => c.id === exerciseLockedCueId) || null;
    }
    const timeMs = useLearningStore.getState().currentTimeMs;
    const idx = findMergedCueIndex(mergedCues, timeMs);
    return idx >= 0 ? mergedCues[idx] : null;
  }, [mergedCues, activeCueIndex, exerciseLockedCueId]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      {/* App Header */}
      <header className="sticky top-0 z-30 bg-slate-900/90 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 py-3.5 flex items-center justify-between shadow-xl">
        <div
          onClick={() => setView('home')}
          className="flex items-center gap-3 cursor-pointer group"
        >
          <div className="p-2 bg-gradient-to-tr from-indigo-600 to-purple-600 rounded-xl text-white shadow-lg shadow-indigo-600/30 group-hover:scale-105 transition">
            <YoutubeIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold tracking-tight text-white">{PRODUCT_NAME}</span>
              <span className="text-xs text-indigo-400 font-medium px-2 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 hidden sm:inline-block">
                MVP
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">{PRODUCT_FULL_NAME}</p>
          </div>
        </div>

        {/* Action Controls & Navigation */}
        <div className="flex items-center gap-3">
          <a
            href="https://syedbaqarabbas.github.io/learn-through-lyrics/docs/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-indigo-400/90 hover:text-indigo-300 px-2.5 py-1 rounded-xl bg-indigo-500/10 border border-indigo-500/20 transition font-medium inline-flex items-center gap-1.5"
          >
            <ExternalLinkIcon className="w-3 h-3" />
            Docs
          </a>
          <button
            onClick={() => setIsCopyrightModalOpen(true)}
            className="text-xs text-amber-400/90 hover:text-amber-300 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/20 transition cursor-pointer font-medium"
          >
            Legal Notice
          </button>

          {view === 'workspace' && project && (
            <>
              <button
                onClick={() => setView('import')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                <SubtitlesIcon className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Import Subtitles</span>
              </button>

              <button
                onClick={() => handleExportProject(project)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md transition cursor-pointer"
                title="Export & download project (.json)"
              >
                <DownloadIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Download Project</span>
              </button>
            </>
          )}

          {/* Restore Project Backup (.json) */}
          <label
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
            title="Restore a previously exported LTL project backup file (.json)"
          >
            <UploadIcon className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">Restore Backup (.json)</span>
            <input type="file" accept=".json" onChange={handleJsonImport} className="hidden" />
          </label>

          {/* Clear All Data */}
          <button
            onClick={async () => {
              if (confirm('Clear all local saved projects and progress?')) {
                await clearAllLocalData();
                setProject(null);
                setView('home');
                refreshProjects();
              }
            }}
            className="p-2 text-slate-500 hover:text-red-400 hover:bg-slate-900 rounded-xl transition cursor-pointer"
            title="Clear all local data"
          >
            <TrashIcon className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {/* VIEW 1: HOME */}
        {view === 'home' && (
          <div className="space-y-12 py-8">
            <div className="text-center space-y-4 max-w-3xl mx-auto">
              <h1 className="text-3xl sm:text-5xl font-black text-slate-100 tracking-tight leading-tight">
                Master Any Language Through <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400">Song Lyrics & Videos</span>
              </h1>
              <p className="text-base sm:text-lg text-slate-400 font-normal max-w-2xl mx-auto">
                {PRODUCT_TAGLINE} Paste a YouTube URL, import CSV subtitles from <strong className="text-indigo-300 font-semibold">vidscript.co</strong> <span className="text-amber-300 font-mono text-xs">(Start, Duration, Text)</span>, and practice listening through interactive synchronized exercises.
              </p>

              <div className="pt-4">
                <YouTubeUrlForm onSubmit={handleUrlSubmit} />
              </div>

              <div className="max-w-2xl mx-auto pt-2">
                <LegalDisclaimerBanner onOpenNoticeModal={() => setIsCopyrightModalOpen(true)} />
              </div>
            </div>

            {/* Recent Projects Section */}
            <RecentProjectsList
              projects={recentProjects}
              onSelectProject={handleSelectRecentProject}
              onDeleteProject={handleDeleteProject}
            />
          </div>
        )}

        {/* VIEW 2: IMPORT SUBTITLES */}
        {view === 'import' && (
          <div className="py-6 space-y-6 max-w-3xl mx-auto">
            <SubtitleImportPanel
              youtubeUrl={activeUrl || `https://www.youtube.com/watch?v=${activeVideoId}`}
              onTrackImported={handleTrackImported}
              onCancel={project ? () => setView('workspace') : undefined}
            />

            <LegalDisclaimerBanner onOpenNoticeModal={() => setIsCopyrightModalOpen(true)} compact />
          </div>
        )}

        {/* VIEW 3: LEARNING WORKSPACE */}
        {view === 'workspace' && project && (
          <div className="space-y-6">
            {/* Top Workspace Header Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-slate-900/80 border border-slate-800 rounded-2xl shadow-lg">
              <div className="flex items-center justify-between gap-4 flex-1">
                <div>
                  <h2 className="text-base font-bold text-slate-100 truncate max-w-xl">
                    {project.title || `YouTube Video (${project.youtubeVideoId})`}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Track: <strong className="text-indigo-400">{activeTrack?.languageName}</strong> ({activeTrack?.cues.length} cues)
                  </p>
                </div>

                <button
                  onClick={() => handleExportProject(project)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-xl text-xs font-semibold border border-slate-700/80 transition cursor-pointer shrink-0"
                  title="Download project as a .json backup file"
                >
                  <DownloadIcon className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Download Project</span>
                </button>
              </div>

              {/* Learning Mode Tabs */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                {(['watch', 'karaoke', 'multiple-choice', 'typing'] as LearningMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                      mode === m
                        ? 'bg-indigo-600 text-white shadow-md'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    {m.replace('-', ' ')}
                  </button>
                ))}
              </div>

              {/* Difficulty selector & Focus Mode button for workspace */}
              <div className="flex items-center gap-3 text-xs">
                {(mode === 'multiple-choice' || mode === 'typing') && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400 font-medium">Difficulty:</span>
                    <select
                      value={difficulty}
                      onChange={(e) => handleRequestDifficultyChange(e.target.value as DifficultyLevel)}
                      className="bg-slate-950 border border-slate-800 text-indigo-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none cursor-pointer"
                    >
                      <option value="beginner">Beginner (10%)</option>
                      <option value="intermediate">Intermediate (25%)</option>
                      <option value="advanced">Advanced (50%)</option>
                      <option value="expert">Expert (100%)</option>
                    </select>
                  </div>
                )}

                <button
                  onClick={() => {
                    if (playerAdapterRef.current && playerState === 'playing') {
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
            </div>

            {/* Desktop & Mobile Responsive 2-Column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Player & Active Mode Area */}
              <div className="lg:col-span-7 space-y-6">
                {/* Embedded YouTube Player (only when NOT in focus mode) */}
                {!isFocusMode && (
                  <YouTubePlayer
                    videoId={project.youtubeVideoId}
                    onStateChange={(st) => setPlayerState(st)}
                    onReady={(adapter) => {
                      playerAdapterRef.current = adapter;
                    }}
                    onError={(err) => console.error('YouTube player error:', err)}
                  />
                )}

                {/* Mode Specific Learning Experience */}
                {mode === 'watch' && (
                  <WatchMode
                    currentCue={currentCue}
                    isPlaying={playerState === 'playing'}
                    subtitlesVisible={subtitlesVisible}
                    playbackSpeed={playbackSpeed}
                    onTogglePlay={handleTogglePlay}
                    onToggleSubtitles={() => setSubtitlesVisible(!subtitlesVisible)}
                    onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                    onPrevLine={handlePrevLine}
                    onNextLine={handleNextLine}
                    onChangeSpeed={handleChangeSpeed}
                  />
                )}

                {mode === 'karaoke' && (
                  <KaraokeMode
                    currentCue={currentCue}
                    previousCue={previousCue}
                    nextCue={nextCue}
                    isPlaying={playerState === 'playing'}
                    onTogglePlay={handleTogglePlay}
                    onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                    onPrevLine={handlePrevLine}
                    onNextLine={handleNextLine}
                  />
                )}

                {mode === 'multiple-choice' && (
                  <MultipleChoiceMode
                    currentCue={currentMergedCue}
                    allCues={mergedCues}
                    difficulty={difficulty}
                    seed={exerciseSeed}
                    score={score}
                    totalAttempts={totalAttempts}
                    correctAnswers={correctAnswers}
                    onAnswerSubmit={handleAnswerSubmit}
                    onNextLine={handleNextLine}
                    onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                    onRestartGame={handleRestartGame}
                    onSwitchMode={(m) => setMode(m)}
                  />
                )}

                {mode === 'typing' && (
                  <TypingMode
                    currentCue={currentMergedCue}
                    allCues={mergedCues}
                    difficulty={difficulty}
                    seed={exerciseSeed}
                    score={score}
                    totalAttempts={totalAttempts}
                    correctAnswers={correctAnswers}
                    onAnswerSubmit={handleAnswerSubmit}
                    onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                  />
                )}

                {/* Line Repeat Controls */}
                <LineRepeatControls
                  currentCue={currentCue}
                  repeatState={repeatMode}
                  playbackSpeed={playbackSpeed}
                  onSetRepeatMode={setRepeatMode}
                  onReplayLine={handleReplayLine}
                  onPrevLine={handlePrevLine}
                  onNextLine={handleNextLine}
                  onChangeSpeed={handleChangeSpeed}
                />
              </div>

              {/* Right Column: Synchronized Transcript */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                      <SubtitlesIcon className="w-4 h-4 text-indigo-400" />
                      <span>Synchronized Subtitles</span>
                    </h3>
                    <span className="text-xs text-slate-400 font-mono">
                      {activeCueIndex >= 0 ? `${activeCueIndex + 1} / ${activeTrack?.cues.length}` : '0 / 0'}
                    </span>
                  </div>

                  <TranscriptView
                    cues={activeTrack?.cues || []}
                    activeCueIndex={activeCueIndex}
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

      {/* Difficulty Change Mid-Game Confirmation Modal */}
      {showDifficultyConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <div className="p-3 bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20">
                <AlertTriangleIcon className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-100">
                Change Difficulty Mid-Game?
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Changing difficulty to <strong className="text-amber-300 capitalize">{pendingDifficulty}</strong> will reset your score and replay this song from the beginning.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleCancelDifficultyChange}
                className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDifficultyChange}
                className="flex-1 px-4 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-semibold transition shadow-lg cursor-pointer"
              >
                Confirm & Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Focus Mode Fullscreen Overlay (Video & MCQ Screen Only) */}
      {isFocusMode && project && (
        <div className="fixed inset-0 z-50 bg-slate-950 p-4 sm:p-8 flex flex-col overflow-y-auto animate-in fade-in duration-200">
          {/* Focus Header */}
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-3">
              <span className="font-extrabold text-base sm:text-lg text-white bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
                {PRODUCT_NAME} — Focus Mode
              </span>
              <span className="text-xs text-indigo-400 bg-indigo-950/80 border border-indigo-500/30 px-2.5 py-0.5 rounded-full capitalize font-mono">
                {difficulty} ({mode})
              </span>
            </div>

            <button
              onClick={() => {
                if (playerAdapterRef.current && playerState === 'playing') {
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

          {/* Focus Content: ONLY Player and Exercise Screen */}
          <div className="flex-1 max-w-4xl mx-auto w-full py-2 space-y-6 flex flex-col justify-center">
            <YouTubePlayer
              videoId={project.youtubeVideoId}
              onStateChange={(st) => setPlayerState(st)}
              onReady={(adapter) => {
                playerAdapterRef.current = adapter;
              }}
              onError={(err) => console.error('YouTube player error:', err)}
            />

            {mode === 'watch' && (
              <WatchMode
                currentCue={currentCue}
                isPlaying={playerState === 'playing'}
                subtitlesVisible={subtitlesVisible}
                playbackSpeed={playbackSpeed}
                onTogglePlay={handleTogglePlay}
                onToggleSubtitles={() => setSubtitlesVisible(!subtitlesVisible)}
                onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                onPrevLine={handlePrevLine}
                onNextLine={handleNextLine}
                onChangeSpeed={handleChangeSpeed}
              />
            )}

            {mode === 'karaoke' && (
              <KaraokeMode
                currentCue={currentCue}
                previousCue={previousCue}
                nextCue={nextCue}
                isPlaying={playerState === 'playing'}
                onTogglePlay={handleTogglePlay}
                onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                onPrevLine={handlePrevLine}
                onNextLine={handleNextLine}
              />
            )}

            {mode === 'multiple-choice' && (
              <MultipleChoiceMode
                currentCue={currentMergedCue}
                allCues={mergedCues}
                difficulty={difficulty}
                seed={exerciseSeed}
                score={score}
                totalAttempts={totalAttempts}
                correctAnswers={correctAnswers}
                onAnswerSubmit={handleAnswerSubmit}
                onNextLine={handleNextLine}
                onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
                onRestartGame={handleRestartGame}
                onSwitchMode={(m) => setMode(m)}
              />
            )}

            {mode === 'typing' && (
              <TypingMode
                currentCue={currentMergedCue}
                allCues={mergedCues}
                difficulty={difficulty}
                seed={exerciseSeed}
                score={score}
                totalAttempts={totalAttempts}
                correctAnswers={correctAnswers}
                onAnswerSubmit={handleAnswerSubmit}
                onReplayLine={() => handleReplayLine(CUE_REPLAY_LEAD_IN_MS)}
              />
            )}
          </div>
        </div>
      )}

      {/* Global Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-8 px-4 text-center text-xs text-slate-400 space-y-3 mt-auto">
        <div className="max-w-4xl mx-auto space-y-2">
          <p className="font-bold text-slate-300">
            Educational Purpose & Copyright Disclaimer
          </p>
          <p className="text-slate-400 leading-relaxed max-w-3xl mx-auto">
            Notice: LTL (Learning Through Lyrics) is created <strong>solely for non-commercial, educational purposes</strong>. Any unauthorized commercial reproduction or copyright infringement is strictly prohibited and results in legal action. If anyone feels their copyrights are violated, please <strong>contact me directly through my profile</strong> so I can take the app down immediately.
          </p>
          <div className="pt-1 flex items-center justify-center gap-4 text-xs">
            <button
              onClick={() => setIsCopyrightModalOpen(true)}
              className="text-indigo-400 hover:text-indigo-300 underline font-semibold cursor-pointer"
            >
              Copyright Takedown Policy & Legal Statement
            </button>
          </div>
        </div>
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
