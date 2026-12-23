import { useLearningStore } from '../../stores/useLearningStore';
import type { SubtitleCue, VideoProject } from '../../types/transcript';
import { generateMultipleChoiceQuestion, prepareQuizCues } from '../exercises/exerciseGenerator';
import { mergeShortCues } from '../exercises/mergeShortCues';
import { progressSchema, type SavedProjectProgress } from './db';

// Unversioned saves used every merged cue and sampled all words equally.
const QUIZ_VERSION = 2;

function restorePartialAnswer(
  progress: ReturnType<typeof progressSchema.parse>,
  source: SubtitleCue[],
  cues: SubtitleCue[],
  pending: SubtitleCue | undefined,
) {
  const { partialAnswer, difficulty, quizVersion } = progress;
  if (!pending || partialAnswer?.cueId !== pending.id) return null;

  const { activeBlankIndex, disabledOptions } = partialAnswer;
  const seed = useLearningStore.getState().exerciseSeed;
  const items = generateMultipleChoiceQuestion(pending, cues, difficulty, seed)?.items;
  if (!items?.[activeBlankIndex]) return null;
  if (quizVersion === QUIZ_VERSION) return partialAnswer;
  if (quizVersion !== undefined) return null;

  // A matching cue ID doesn't imply that the learner solved the same words.
  const legacyCues = mergeShortCues(source);
  const legacyCue = legacyCues.find(cue => cue.id === pending.id);
  const previous = legacyCue && generateMultipleChoiceQuestion(legacyCue, legacyCues, difficulty, seed)?.items;
  if (!previous?.[activeBlankIndex]) return null;
  for (let i = 0; i <= activeBlankIndex; i++) {
    if (previous[i].wordIndex !== items[i].wordIndex || previous[i].targetWord !== items[i].targetWord) return null;
  }

  // Skipping an intro can change the distractors even if the blanks match.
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
    difficulty: state.difficulty,
    activeCueIndex: state.activeCueIndex,
    currentTimeMs: state.currentTimeMs,
    score: state.score,
    totalAttempts: state.totalAttempts,
    correctAnswers: state.correctAnswers,
    completedCueIds: [...state.completedCueIds],
    mistakes: state.mistakes,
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
    store.setMode('watch');
    store.setDifficulty('intermediate');
    return;
  }

  const { mode, difficulty, currentTimeMs, score, totalAttempts, correctAnswers, mistakes,
    completedCueIds, exerciseLockedCueId } = progress.data;
  const source = store.getActiveTrack()?.cues ?? [];
  const cues = prepareQuizCues(source, project.title);
  const ids = new Set(cues.map(cue => cue.id));
  const completed = new Set(completedCueIds.filter(id => ids.has(id)));
  const pending = cues.find(cue => !completed.has(cue.id));
  const partial = restorePartialAnswer(progress.data, source, cues, pending);

  useLearningStore.setState({
    mode, difficulty, score, totalAttempts, correctAnswers,
    completedCueIds: completed,
    mistakes: mistakes ?? [],
    partialAnswer: partial,
    exerciseLockedCueId: pending && (partial || exerciseLockedCueId === pending.id) ? pending.id : null,
  });
  // The original subtitle index can differ from the merged quiz index.
  store.setCurrentTimeMs(currentTimeMs);
}
