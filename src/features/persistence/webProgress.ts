import { useLearningStore, type DifficultyLevel } from '../../stores/useLearningStore';
import type { SubtitleCue, VideoProject } from '../../types/transcript';
import { generateMultipleChoiceQuestion, prepareQuizCues } from '../exercises/exerciseGenerator';
import { mergeShortCues } from '../exercises/mergeShortCues';
import { exerciseStatus } from './home';
import { progressSchema, type SavedProjectProgress } from './db';

function exercisePosition(project: VideoProject, progress: ReturnType<typeof progressSchema.parse>) {
  const { completedCueIds, partialAnswer, difficulty } = progress;
  const cues = prepareQuizCues(project.tracks[0]?.cues ?? [], project.title, project.tracks[0]?.languageCode);
  const ids = new Set(cues.map(cue => cue.id));
  const completed = new Set(completedCueIds.filter(id => ids.has(id)));
  const index = cues.findIndex(cue => !completed.has(cue.id));
  const pending = cues[index];
  const questionDifficulty = pending && (progress.exerciseLockedCueId === pending.id || partialAnswer?.cueId === pending.id)
    ? progress.questionDifficulty ?? null : null;
  // Match the merged question and blank, independent of the playback clock.
  // A stale backup should never leave the learner on a nonexistent blank.
  const partial = restorePartialAnswer(progress, project, cues, pending, questionDifficulty ?? difficulty);

  // Ignore a stale review if the quiz changed or the saved cursor no longer fits.
  const misses = progress.mistakes?.length ?? 0;
  const review = !pending && progress.review && progress.review.completed <= misses ? progress.review : null;
  return { completed, pending, partial, questionDifficulty, index, total: cues.length, review, misses };
}

export function webExercise(project: VideoProject, saved: SavedProjectProgress) {
  if (saved.mode !== 'multiple-choice' && saved.mode !== 'typing') return;
  const progress = progressSchema.safeParse(saved);
  if (!progress.success) return;
  const { index, total, partial, review, misses } = exercisePosition(project, progress.data);
  return exerciseStatus(saved.mode === 'multiple-choice' ? 'Multiple Choice' : 'Typing',
    index, total, partial?.activeBlankIndex ?? 0, misses - (review?.completed ?? 0));
}

// Unversioned saves used every merged cue and sampled all words equally.
// Version 2 still padded short Latin-script lessons to four choices.
export const QUIZ_VERSION = 3;

function restorePartialAnswer(
  progress: ReturnType<typeof progressSchema.parse>,
  project: VideoProject,
  cues: SubtitleCue[],
  pending: SubtitleCue | undefined,
  difficulty: DifficultyLevel,
) {
  const { partialAnswer, quizVersion } = progress;
  if (!pending || partialAnswer?.cueId !== pending.id) return null;

  const { activeBlankIndex, disabledOptions } = partialAnswer;
  const seed = useLearningStore.getState().exerciseSeed;
  const items = generateMultipleChoiceQuestion(pending, cues, difficulty, seed, project.tracks[0]?.languageCode)?.items;
  if (!items?.[activeBlankIndex]) return null;
  if (quizVersion === QUIZ_VERSION) return partialAnswer;
  if (quizVersion !== undefined && quizVersion !== 2) return null;

  // A matching cue ID doesn't imply that the learner solved the same words.
  const legacyCues = quizVersion === 2 ? cues : mergeShortCues(project.tracks[0]?.cues ?? []);
  const legacyCue = legacyCues.find(cue => cue.id === pending.id);
  const previous = legacyCue && generateMultipleChoiceQuestion(
    legacyCue, legacyCues, difficulty, seed, quizVersion === 2 ? project.tracks[0]?.languageCode : undefined, 'legacy',
  )?.items;
  if (!previous?.[activeBlankIndex]) return null;
  for (let i = 0; i <= activeBlankIndex; i++) {
    if (previous[i].wordIndex !== items[i].wordIndex || previous[i].targetWord !== items[i].targetWord) return null;
  }

  // Skipping an intro or removing filler can change the distractors even if the blanks match.
  const active = items[activeBlankIndex];
  const rejected = disabledOptions.map(index => active.options.indexOf(previous[activeBlankIndex].options[index]))
    .filter(index => index >= 0 && index !== active.correctOptionIndex);
  return { ...partialAnswer, disabledOptions: rejected };
}

export function captureProgress(): SavedProjectProgress | undefined {
  const state = useLearningStore.getState();
  if (!state.project) return;
  return {
    projectId: state.project.id,
    mode: state.mode,
    playbackSpeed: state.playbackSpeed,
    difficulty: state.difficulty,
    questionDifficulty: state.questionDifficulty,
    activeCueIndex: state.activeCueIndex,
    currentTimeMs: state.currentTimeMs,
    score: state.score,
    totalAttempts: state.totalAttempts,
    correctAnswers: state.correctAnswers,
    outcomes: state.outcomes,
    completedCueIds: [...state.completedCueIds],
    mistakes: state.mistakes,
    review: state.review,
    quizVersion: QUIZ_VERSION,
    partialAnswer: state.partialAnswer,
    exerciseLockedCueId: state.exerciseLockedCueId,
    updatedAt: new Date().toISOString(),
  };
}

// Hydrate before mounting the workspace. In particular, a fresh game must
// never overwrite the saved record while IndexedDB is still opening it.
export function openLesson(project: VideoProject, saved?: SavedProjectProgress) {
  const store = useLearningStore.getState();
  store.setProject(project);
  const progress = saved?.projectId === project.id && progressSchema.safeParse(saved);
  if (!progress || !progress.success) {
    store.setPlaybackSpeed(1);
    store.setMode('watch');
    store.setDifficulty('intermediate');
    return;
  }

  const { mode, difficulty, currentTimeMs, score, totalAttempts, correctAnswers, mistakes,
    exerciseLockedCueId } = progress.data;
  const { completed, pending, index, partial, questionDifficulty, review } = exercisePosition(project, progress.data);
  // A save during correct feedback can still point at the solved line.
  // Resume Typing at the advertised question without moving the playback clock.
  const resumeTyping = mode === 'typing' && index > 0;

  useLearningStore.setState({
    mode, difficulty, questionDifficulty, score, totalAttempts, correctAnswers,
    playbackSpeed: progress.data.playbackSpeed ?? 1,
    completedCueIds: completed,
    mistakes: mistakes ?? [],
    review,
    outcomes: progress.data.outcomes ?? useLearningStore.getState().outcomes,
    partialAnswer: partial && !progress.data.outcomes ? { ...partial, unknownHistory: true } : partial,
    exerciseLockedCueId: pending && (resumeTyping || partial || exerciseLockedCueId === pending.id) ? pending.id : null,
  });
  // The original subtitle index can differ from the merged quiz index.
  store.setCurrentTimeMs(currentTimeMs);
}
