import { useLearningStore } from '../../stores/useLearningStore';
import type { VideoProject } from '../../types/transcript';
import { generateMultipleChoiceQuestion } from '../exercises/exerciseGenerator';
import { mergeShortCues } from '../exercises/mergeShortCues';
import { exerciseStatus } from './home';
import { progressSchema, type SavedProjectProgress } from './db';

function exercisePosition(project: VideoProject, progress: ReturnType<typeof progressSchema.parse>) {
  const { completedCueIds, partialAnswer, difficulty } = progress;
  const cues = mergeShortCues(project.tracks[0]?.cues ?? []);
  const ids = new Set(cues.map(cue => cue.id));
  const completed = new Set(completedCueIds.filter(id => ids.has(id)));
  const index = cues.findIndex(cue => !completed.has(cue.id));
  const pending = cues[index];
  // Match the merged question and blank, independent of the playback clock.
  // A stale backup should never leave the learner on a nonexistent blank.
  const partial = pending && partialAnswer?.cueId === pending.id &&
    generateMultipleChoiceQuestion(pending, cues, difficulty, useLearningStore.getState().exerciseSeed, project.tracks[0]?.languageCode)?.items[partialAnswer.activeBlankIndex]
    ? partialAnswer : null;

  return { completed, pending, partial, index, total: cues.length };
}

export function webExercise(project: VideoProject, saved: SavedProjectProgress) {
  if (saved.mode !== 'multiple-choice' && saved.mode !== 'typing') return;
  const progress = progressSchema.safeParse(saved);
  if (!progress.success) return;
  const { index, total, partial } = exercisePosition(project, progress.data);
  return exerciseStatus(saved.mode === 'multiple-choice' ? 'Multiple Choice' : 'Typing',
    index, total, partial?.activeBlankIndex ?? 0, saved.mistakes?.length ?? 0);
}

export function captureProgress(): SavedProjectProgress | undefined {
  const state = useLearningStore.getState();
  if (!state.project) return;
  return {
    projectId: state.project.id,
    mode: state.mode,
    playbackSpeed: state.playbackSpeed,
    difficulty: state.difficulty,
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
    store.setPlaybackSpeed(1);
    store.setMode('watch');
    store.setDifficulty('intermediate');
    return;
  }

  const { mode, difficulty, currentTimeMs, score, totalAttempts, correctAnswers, mistakes,
    exerciseLockedCueId } = progress.data;
  const { completed, pending, partial } = exercisePosition(project, progress.data);

  useLearningStore.setState({
    mode, difficulty, score, totalAttempts, correctAnswers,
    playbackSpeed: progress.data.playbackSpeed ?? 1,
    completedCueIds: completed,
    mistakes: mistakes ?? [],
    partialAnswer: partial,
    exerciseLockedCueId: pending && (partial || exerciseLockedCueId === pending.id) ? pending.id : null,
  });
  // The original subtitle index can differ from the merged quiz index.
  store.setCurrentTimeMs(currentTimeMs);
}
