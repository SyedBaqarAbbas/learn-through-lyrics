import { freshExerciseSeed, LEGACY_EXERCISE_SEED } from '../features/exercises/exerciseGenerator';
import { nextSubmissionMode, scoreAfterSubmission, type AnswerMethod, type SubmissionMode } from '../features/exercises/scoring';
import { create } from 'zustand';
import type { VideoProject, SubtitleTrack, ActiveCueState } from '../types/transcript';
import type { PlayerState } from '../types/player';

export type LearningMode = 'watch' | 'karaoke' | 'multiple-choice' | 'typing';
export type { SubmissionMode };

function submissionHistory(state: LearningStore, method: LearningMode = state.mode) {
  return method === 'multiple-choice' || method === 'typing'
    ? nextSubmissionMode(state.submissionMode, method) : state.submissionMode;
}

export const DEFAULT_WEB_DIFFICULTY = 'beginner';
export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export interface RepeatModeState {
  mode: 'off' | 'once' | 'three' | 'loop';
  count: number;
}

export interface MistakeRecord {
  targetWord: string;
  cueText: string;
  incorrectOptions: string[];
}

// Review always follows the original list of distinct misses, in order.
export interface ReviewProgress {
  completed: number;
  active: boolean;
}

// A question is solved from left to right. All blanks before the active one
// are complete, so both exercise modes can restore it from a single cursor.
export interface PartialAnswer {
  cueId: string;
  activeBlankIndex: number;
  disabledOptions: number[];
  draft?: string;
  typingAttempts?: number;
  spellingMiss?: { count: number; index: number; shown: boolean };
  hinted?: boolean;
  clue?: 'automatic' | 'requested';
  previewed?: boolean;
  revealed?: boolean;
  unknownHistory?: boolean;
}

const emptyOutcomes = { firstTry: 0, retry: 0, assisted: 0, revealed: 0 };
export type BlankOutcomes = typeof emptyOutcomes;

export interface SolvedBlank {
  question: number;
  blank: number;
  outcome: keyof BlankOutcomes;
  clue?: PartialAnswer['clue'];
  previewed?: boolean;
}

function countSolvedBlank(state: LearningStore) {
  const { outcomes, partialAnswer: partial, solvedBlanks } = state;
  if (partial?.unknownHistory && !partial.revealed) return {};
  const retried = partial?.typingAttempts || partial?.disabledOptions.length;
  const key = partial?.revealed ? 'revealed' : (partial?.hinted || partial?.previewed) ? 'assisted' : retried ? 'retry' : 'firstTry';
  // Older saves only recorded hinted. Expert was the only mode with a requested hint.
  const difficulty = state.questionDifficulty ?? state.difficulty;
  const result: SolvedBlank = {
    question: state.completedCueIds.size + 1,
    blank: (partial?.activeBlankIndex ?? 0) + 1,
    outcome: key,
    clue: partial?.clue ?? (partial?.hinted ? (difficulty === 'expert' ? 'requested' : 'automatic') : undefined),
    previewed: partial?.previewed,
  };
  return {
    outcomes: { ...outcomes, [key]: outcomes[key] + 1 },
    solvedBlanks: [...solvedBlanks, result],
  };
}

interface LearningStore {
  // Active Project & Track
  project: VideoProject | null;
  activeTrackId: string | null;

  // Mode & Difficulty Settings
  mode: LearningMode;
  difficulty: DifficultyLevel;
  subtitlesVisible: boolean;
  playbackSpeed: number;

  // Playback & Cue State
  currentTimeMs: number;
  playerState: PlayerState;
  activeCueIndex: number;
  repeatMode: RepeatModeState;
  exerciseLockedCueId: string | null;
  questionDifficulty: DifficultyLevel | null;

  // Exercise Score & Progress
  score: number;
  completedCueIds: Set<string>;
  totalAttempts: number;
  correctAnswers: number;
  submissionMode: SubmissionMode | null;
  outcomes: BlankOutcomes;
  solvedBlanks: SolvedBlank[];
  autoSegment: boolean;
  preferUnique: boolean;
  singleGapStart: boolean;
  exerciseSeed: number;
  mistakes: MistakeRecord[];
  review: ReviewProgress | null;
  partialAnswer: PartialAnswer | null;

  // Actions
  setProject: (project: VideoProject | null, exerciseSeed?: number) => void;
  setActiveTrackId: (trackId: string) => void;
  setMode: (mode: LearningMode) => void;
  setDifficulty: (difficulty: DifficultyLevel) => void;
  setSubtitlesVisible: (visible: boolean) => void;
  setPlaybackSpeed: (speed: number) => void;
  setPlayerState: (state: PlayerState) => void;

  setCurrentTimeMs: (timeMs: number) => void;
  setRepeatMode: (repeat: RepeatModeState) => void;
  setExerciseLockedCueId: (cueId: string | null) => void;

  setPartialAnswer: (answer: PartialAnswer | null) => void;
  recordCorrectBlank: (method?: AnswerMethod) => void;
  recordAnswer: (cueId: string, isCorrect: boolean, method?: AnswerMethod) => void;
  recordMistake: (targetWord: string, cueText: string, incorrectOption: string) => void;
  setReview: (review: ReviewProgress) => void;
  resetProgress: () => void;
  getActiveTrack: () => SubtitleTrack | null;
  getActiveCueState: () => ActiveCueState;
}

export const useLearningStore = create<LearningStore>((set, get) => ({
  project: null,
  activeTrackId: null,

  mode: 'watch',
  difficulty: DEFAULT_WEB_DIFFICULTY,
  subtitlesVisible: true,
  playbackSpeed: 1,

  currentTimeMs: 0,
  playerState: 'unstarted',
  activeCueIndex: 0,
  repeatMode: { mode: 'off', count: 0 },
  exerciseLockedCueId: null,
  questionDifficulty: null,

  score: 0,
  completedCueIds: new Set<string>(),
  totalAttempts: 0,
  correctAnswers: 0,
  submissionMode: null,
  outcomes: emptyOutcomes,
  solvedBlanks: [],
  autoSegment: true,
  preferUnique: true,
  singleGapStart: true,
  exerciseSeed: LEGACY_EXERCISE_SEED,
  mistakes: [],
  review: null,
  partialAnswer: null,

  setProject: (project, exerciseSeed = freshExerciseSeed()) => {
    const defaultTrackId = project?.tracks[0]?.id || null;
    set({
      project,
      autoSegment: true,
      preferUnique: true,
      singleGapStart: true,
      exerciseSeed,
      activeTrackId: defaultTrackId,
      activeCueIndex: (project?.tracks[0]?.cues[0]?.startMs ?? 0) > 0 ? -1 : 0,
      currentTimeMs: 0,
      playerState: 'unstarted',
      exerciseLockedCueId: null,
      questionDifficulty: null,
      repeatMode: { mode: 'off', count: 0 },
      completedCueIds: new Set<string>(),
      score: 0,
      totalAttempts: 0,
      correctAnswers: 0,
      submissionMode: null,
      outcomes: emptyOutcomes,
      solvedBlanks: [],
      mistakes: [],
      review: null,
      partialAnswer: null,
    });
  },

  setActiveTrackId: (trackId) => set({ activeTrackId: trackId }),
  setMode: (mode) => set(state => ({
    mode,
    exerciseLockedCueId: state.partialAnswer?.cueId ?? (state.questionDifficulty ? state.exerciseLockedCueId : null),
  })),
  setDifficulty: (difficulty) => set(state => {
    // Only the next question should use the new blank count and choices.
    const cueId = state.partialAnswer?.cueId ?? state.exerciseLockedCueId;
    return {
      difficulty,
      questionDifficulty: cueId && !state.completedCueIds.has(cueId)
        ? state.questionDifficulty ?? state.difficulty : null,
    };
  }),
  setSubtitlesVisible: (visible) => set({ subtitlesVisible: visible }),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),
  setPlayerState: (state) => set({ playerState: state }),

  setCurrentTimeMs: (currentTimeMs) => {
    const track = get().getActiveTrack();
    if (!track || track.cues.length === 0) {
      set({ currentTimeMs, activeCueIndex: -1 });
      return;
    }

    const cues = track.cues;
    let foundIndex = -1;

    // Fast binary search to locate current cue
    let low = 0;
    let high = cues.length - 1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const cue = cues[mid];
      if (currentTimeMs >= cue.startMs && currentTimeMs < cue.endMs) {
        foundIndex = mid;
        break;
      } else if (currentTimeMs < cue.startMs) {
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }

    // Fallback: nearest preceding cue if in a gap
    if (foundIndex === -1 && currentTimeMs >= cues[0].startMs) {
      for (let i = 0; i < cues.length; i++) {
        if (currentTimeMs >= cues[i].startMs) {
          foundIndex = i;
        } else {
          break;
        }
      }
    }

    set({ currentTimeMs, activeCueIndex: foundIndex });
  },

  setRepeatMode: (repeatMode) => set({ repeatMode }),
  setExerciseLockedCueId: (exerciseLockedCueId) => set({ exerciseLockedCueId }),

  // Both quiz modes clear per-blank hints when advancing. A preview exposed the entire line.
  setPartialAnswer: (partialAnswer) => set(state => ({
    partialAnswer: partialAnswer && state.partialAnswer?.previewed && state.partialAnswer.cueId === partialAnswer.cueId
      ? { ...partialAnswer, previewed: true } : partialAnswer,
  })),

  // Individual blanks count towards accuracy. Points and completion are
  // awarded only when recordAnswer handles the final blank of a question.
  recordCorrectBlank: (method) => set(state => ({
    submissionMode: submissionHistory(state, method),
    ...countSolvedBlank(state),
    correctAnswers: state.correctAnswers + 1,
    totalAttempts: state.totalAttempts + 1,
  })),

  recordAnswer: (cueId, isCorrect, method) => {
    const { completedCueIds, totalAttempts, correctAnswers, score } = get();
    const newCompleted = new Set(completedCueIds);
    if (isCorrect) {
      newCompleted.add(cueId);
    }

    const newAttempts = totalAttempts + 1;
    const newCorrect = isCorrect ? correctAnswers + 1 : correctAnswers;
    const newScore = scoreAfterSubmission(score, isCorrect, true);

    set({
      completedCueIds: newCompleted,
      questionDifficulty: isCorrect ? null : get().questionDifficulty,
      partialAnswer: isCorrect ? null : get().partialAnswer,
      submissionMode: submissionHistory(get(), method),
      totalAttempts: newAttempts,
      correctAnswers: newCorrect,
      ...(isCorrect ? countSolvedBlank(get()) : {}),
      score: newScore,
    });
  },

  recordMistake: (targetWord, cueText, incorrectOption) => {
    const mistakes = get().mistakes || [];
    const existingIndex = mistakes.findIndex(
      (m) => m.targetWord.toLowerCase() === targetWord.toLowerCase() && m.cueText === cueText
    );

    if (existingIndex >= 0) {
      const updated = [...mistakes];
      const prev = updated[existingIndex];
      updated[existingIndex] = {
        ...prev,
        incorrectOptions: [...prev.incorrectOptions, incorrectOption],
      };
      set({ mistakes: updated });
    } else {
      set({
        mistakes: [
          ...mistakes,
          {
            targetWord,
            cueText,
            incorrectOptions: [incorrectOption],
          },
        ],
      });
    }
  },

  setReview: (review) => set({ review }),

  resetProgress: () => {
    set({
      autoSegment: true,
      preferUnique: true,
      singleGapStart: true,
      exerciseSeed: freshExerciseSeed(),
      completedCueIds: new Set<string>(),
      score: 0,
      totalAttempts: 0,
      correctAnswers: 0,
      submissionMode: null,
      outcomes: emptyOutcomes,
      solvedBlanks: [],
      activeCueIndex: (get().getActiveTrack()?.cues[0]?.startMs ?? 0) > 0 ? -1 : 0,
      exerciseLockedCueId: null,
      questionDifficulty: null,
      currentTimeMs: 0,
      mistakes: [],
      review: null,
      partialAnswer: null,
    });
  },

  getActiveTrack: () => {
    const { project, activeTrackId } = get();
    if (!project) return null;
    return project.tracks.find((t) => t.id === activeTrackId) || project.tracks[0] || null;
  },

  getActiveCueState: () => {
    const track = get().getActiveTrack();
    const { activeCueIndex } = get();
    if (!track || activeCueIndex < 0 || activeCueIndex >= track.cues.length) {
      return {
        currentCue: null,
        previousCue: null,
        nextCue: null,
        currentCueIndex: -1,
      };
    }

    const cues = track.cues;
    return {
      currentCue: cues[activeCueIndex] || null,
      previousCue: cues[activeCueIndex - 1] || null,
      nextCue: cues[activeCueIndex + 1] || null,
      currentCueIndex: activeCueIndex,
    };
  },
}));
