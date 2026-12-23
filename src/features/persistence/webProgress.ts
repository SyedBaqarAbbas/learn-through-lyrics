import { useLearningStore } from '../../stores/useLearningStore';
import type { VideoProject } from '../../types/transcript';
import { generateMultipleChoiceQuestion } from '../exercises/exerciseGenerator';
import { mergeShortCues } from '../exercises/mergeShortCues';
import { progressSchema, type SavedProjectProgress } from './db';

export function captureProgress(): SavedProjectProgress | undefined {
  const state = useLearningStore.getState();
  if (!state.project) return;
  return {
    projectId: state.project.id,
    mode: state.mode,
    difficulty: state.difficulty,
    questionDifficulty: state.questionDifficulty,
    activeCueIndex: state.activeCueIndex,
    currentTimeMs: state.currentTimeMs,
    score: state.score,
    totalAttempts: state.totalAttempts,
    correctAnswers: state.correctAnswers,
    completedCueIds: [...state.completedCueIds],
    mistakes: state.mistakes,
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
    store.setMode('watch');
    store.setDifficulty('intermediate');
    return;
  }

  const { mode, difficulty, currentTimeMs, score, totalAttempts, correctAnswers, mistakes,
    partialAnswer, completedCueIds, exerciseLockedCueId } = progress.data;
  const cues = mergeShortCues(store.getActiveTrack()?.cues ?? []);
  const ids = new Set(cues.map(cue => cue.id));
  const completed = new Set(completedCueIds.filter(id => ids.has(id)));
  const pending = cues.find(cue => !completed.has(cue.id));
  const questionDifficulty = pending && (exerciseLockedCueId === pending.id || partialAnswer?.cueId === pending.id)
    ? progress.data.questionDifficulty ?? null : null;
  // Match the merged question and blank, independent of the playback clock.
  // A stale backup should never leave the learner on a nonexistent blank.
  const partial = pending && partialAnswer?.cueId === pending.id &&
    generateMultipleChoiceQuestion(pending, cues, questionDifficulty ?? difficulty, store.exerciseSeed)?.items[partialAnswer.activeBlankIndex]
    ? partialAnswer : null;

  useLearningStore.setState({
    mode, difficulty, questionDifficulty, score, totalAttempts, correctAnswers,
    completedCueIds: completed,
    mistakes: mistakes ?? [],
    partialAnswer: partial,
    exerciseLockedCueId: pending && (partial || exerciseLockedCueId === pending.id) ? pending.id : null,
  });
  // The original subtitle index can differ from the merged quiz index.
  store.setCurrentTimeMs(currentTimeMs);
}
