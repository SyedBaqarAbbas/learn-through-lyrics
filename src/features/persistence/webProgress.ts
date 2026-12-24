import { practiceLabels } from '../exercises/quizResult';
import { DEFAULT_WEB_DIFFICULTY, useLearningStore } from '../../stores/useLearningStore';
import type { SubtitleCue, VideoProject } from '../../types/transcript';
import {
  cleanTargetWord, generateMultipleChoiceQuestion, legacyWebQuestions, LEGACY_EXERCISE_SEED, prepareQuizCues, quizWords,
} from '../exercises/exerciseGenerator';
import { mergeShortCues, type PracticeCue } from '../exercises/mergeShortCues';
import { practiceText } from '../transcripts/subtitleParser';
import { exerciseStatus } from './home';
import { progressSchema, type SavedProjectProgress } from './db';

// Version 4 stores one original caption per question. The project file format
// itself is unchanged. Older attempts are translated in memory on first use.
export const QUIZ_VERSION = 4;
type Progress = ReturnType<typeof progressSchema.parse>;

// A Watch-only save has no answer layout to retain.
function usesScriptDetection(saved: Progress) {
  return saved.autoSegment ?? !(saved.partialAnswer || saved.exerciseLockedCueId ||
    saved.completedCueIds.length || saved.totalAttempts || saved.mistakes?.length);
}

function questions(project: VideoProject, saved: Progress) {
  const track = project.tracks[0];
  return prepareQuizCues(track?.cues ?? [], project.title, track?.languageCode, {
    autoSegment: usesScriptDetection(saved), preferUnique: saved.preferUnique ?? !saved.partialAnswer,
    singleGapStart: saved.singleGapStart,
  });
}

function translateBlank(
  saved: Progress, previous: PracticeCue[], lines: SubtitleCue[], completed: Set<string>, language?: string,
) {
  const partial = saved.partialAnswer;
  if (!partial) return null;
  const group = previous.find(cue => cue.id === partial.cueId);
  if (!group) return null;
  const seed = saved.exerciseSeed ?? LEGACY_EXERCISE_SEED;
  const difficulty = saved.questionDifficulty ?? saved.difficulty;
  const old = generateMultipleChoiceQuestion(group, previous, difficulty, seed,
    saved.quizVersion ? language : undefined, saved.quizVersion === 3 ? 'version3' : 'legacy');
  if (!old?.items[partial.activeBlankIndex]) return null;

  // Resume a draft only if the old and new targets agree up to that blank.
  // An expert question may already have solved one or more complete lines.
  let blank = 0;
  let offset = 0;
  let index = lines.findIndex(line => !completed.has(line.id));
  for (const id of group.sourceIds) {
    const line = lines[index++];
    if (!line || line.id !== id) return null;
    const current = generateMultipleChoiceQuestion(line, lines, difficulty, seed, language);
    if (!current) return null;
    for (const [i, item] of current.items.entries()) {
      const prior = old.items[blank];
      if (prior.wordIndex !== offset + item.wordIndex || prior.targetWord !== item.targetWord) return null;
      if (blank === partial.activeBlankIndex) {
        // The same word can be in a different slot after changing vocabulary.
        const disabledOptions = partial.disabledOptions.map(slot => item.options.indexOf(prior.options[slot]))
          .filter(slot => slot >= 0 && slot !== item.correctOptionIndex);
        return { ...partial, cueId: id, activeBlankIndex: i, disabledOptions };
      }
      blank++;
    }
    offset += current.words.length;
    // Fewer blanks on the new line mustn't silently skip an old, unanswered one.
    if (old.items[blank].wordIndex < offset) return null;
    completed.add(id);
  }
  return null;
}

function translateMistakes(saved: Progress, groups: PracticeCue[], lines: SubtitleCue[], language?: string) {
  if (!saved.mistakes?.length) return saved.mistakes;
  // Old records identify the question by text and the answer by word. Keep the
  // original prompt if that word occurs in more than one possible source line.
  const byId = new Map(lines.map(line => [line.id, line]));
  const byText = new Map<string, PracticeCue | null>();
  for (const group of groups) byText.set(group.text, byText.has(group.text) ? null : group);
  return saved.mistakes.map(mistake => {
    const group = byText.get(mistake.cueText);
    if (!group) return mistake;
    const answer = cleanTargetWord(mistake.targetWord).toLowerCase();
    const matches = group.sourceIds.map(id => byId.get(id)).filter(line => line &&
      quizWords(line.text, language, false).some(word => cleanTargetWord(word).toLowerCase() === answer));
    return matches.length === 1 ? { ...mistake, cueText: matches[0]!.text } : mistake;
  });
}

function translateLegacy(project: VideoProject, saved: Progress, lines: SubtitleCue[]) {
  const { quizVersion, exerciseLockedCueId: lock } = saved;
  const track = project.tracks[0];
  const raw = track?.cues ?? [];
  const groups = mergeShortCues(raw);
  // Imported IDs can repeat, be blank, or contain literal plus signs. Use
  // position to recover replacement IDs, and ignore only ambiguous old groups.
  const byId = new Map<string, PracticeCue | null>();
  for (const group of groups) byId.set(group.id, byId.has(group.id) ? null : group);
  if (raw.some(c => !c.id) || new Set(raw.map(c => c.id)).size !== raw.length) {
    let source = 0;
    let line = 0;
    for (const group of groups) {
      group.sourceIds = group.sourceIds.flatMap(() => practiceText(raw[source++].text) ? [lines[line++].id] : []);
    }
  }
  const previous = quizVersion ? legacyWebQuestions(groups, project.title, track?.languageCode) : groups;
  const solved = new Set(saved.completedCueIds);
  const completed = new Set<string>();
  const existing = new Set(lines.map(c => c.id));
  // Older quizzes sometimes started after an intro. Keep their original
  // position without awarding new points. Fresh attempts include every line.
  const started = previous.some(group => byId.get(group.id) &&
    (solved.has(group.id) || lock === group.id || saved.partialAnswer?.cueId === group.id));
  for (const [i, group] of groups.entries()) {
    if ((solved.has(group.id) && byId.get(group.id)) || (started && i < groups.length - previous.length)) {
      for (const id of group.sourceIds) if (existing.has(id)) completed.add(id);
    }
  }
  const mistakes = translateMistakes(saved, previous, lines, track?.languageCode);
  const partialAnswer = saved.partialAnswer && byId.get(saved.partialAnswer.cueId)
    ? translateBlank(saved, previous, lines, completed, track?.languageCode) : null;
  const locked = lock && byId.get(lock)?.sourceIds.find(id => existing.has(id) && !completed.has(id));
  const valid = solved.size === saved.completedCueIds.length && saved.completedCueIds.every(id => byId.get(id))
    && (!saved.partialAnswer || !!partialAnswer) && (!lock || solved.has(lock) || !!locked);
  return { valid, progress: { ...saved, quizVersion: QUIZ_VERSION, completedCueIds: [...completed],
    mistakes, partialAnswer, exerciseLockedCueId: locked || null } };
}

// TV only offers to import an attempt when its exact position is recoverable.
export function migrateWebProgress(project: VideoProject, saved: Progress): Progress | null {
  if (saved.quizVersion === QUIZ_VERSION) return saved;
  if (saved.quizVersion !== 2 && saved.quizVersion !== 3) return null;
  const { valid, progress } = translateLegacy(project, saved, questions(project, saved));
  return valid ? progress : null;
}

export function exercisePosition(project: VideoProject, saved: Progress) {
  const cues = questions(project, saved);
  const legacy = saved.quizVersion === undefined || saved.quizVersion === 2 || saved.quizVersion === 3;
  const progress = legacy ? translateLegacy(project, saved, cues).progress : saved;
  const { completedCueIds, partialAnswer, difficulty, exerciseLockedCueId } = progress;
  const ids = new Set(cues.map(cue => cue.id));
  const completed = new Set(completedCueIds.filter(id => ids.has(id)));
  const index = cues.findIndex(cue => !completed.has(cue.id));
  const pending = cues[index];
  const questionDifficulty = pending && (exerciseLockedCueId === pending.id || partialAnswer?.cueId === pending.id)
    ? progress.questionDifficulty ?? null : null;
  const partial = progress.quizVersion === QUIZ_VERSION && pending && partialAnswer?.cueId === pending.id
    && generateMultipleChoiceQuestion(pending, cues, questionDifficulty ?? difficulty,
      progress.exerciseSeed ?? LEGACY_EXERCISE_SEED, project.tracks[0]?.languageCode)?.items[partialAnswer.activeBlankIndex]
    ? partialAnswer : null;

  // Ignore a stale review if the quiz changed or the saved cursor no longer fits.
  const mistakes = progress.mistakes ?? [];
  const misses = mistakes.length;
  const review = !pending && progress.review && progress.review.completed <= misses ? progress.review : null;
  return { completed, pending, partial, questionDifficulty, exerciseLockedCueId, index, total: cues.length, review, misses, mistakes };
}

export function completedPractice({ mode, submissionMode, outcomes }: Progress) {
  // Older saves only recorded the selected mode.
  const method = submissionMode ?? (mode === 'multiple-choice' || mode === 'typing' ? mode : null);
  return method ? practiceLabels(method, outcomes).summary : mode;
}

export function webExercise(project: VideoProject, saved: SavedProjectProgress) {
  if (saved.mode !== 'multiple-choice' && saved.mode !== 'typing') return;
  const progress = progressSchema.safeParse(saved);
  if (!progress.success) return;
  const { index, total, partial, review, misses } = exercisePosition(project, progress.data);
  const mode = index < 0 ? completedPractice(progress.data)
    : saved.mode === 'multiple-choice' ? 'Multiple Choice' : 'Typing';
  const remaining = misses - (review?.completed ?? 0);
  if (review?.active && remaining > 0) {
    return {
      unfinished: true,
      text: `Typed review · Missed word ${review.completed + 1} of ${misses} · ${remaining} to review`,
    };
  }
  return exerciseStatus(mode, index, total, partial?.activeBlankIndex ?? 0, remaining);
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
    submissionMode: state.submissionMode,
    outcomes: state.outcomes,
    solvedBlanks: state.solvedBlanks,
    completedCueIds: [...state.completedCueIds],
    mistakes: state.mistakes,
    review: state.review,
    quizVersion: QUIZ_VERSION,
    autoSegment: state.autoSegment,
    preferUnique: state.preferUnique,
    singleGapStart: state.singleGapStart,
    exerciseSeed: state.exerciseSeed,
    partialAnswer: state.partialAnswer,
    exerciseLockedCueId: state.exerciseLockedCueId,
    updatedAt: new Date().toISOString(),
  };
}

// Hydrate before mounting the workspace. In particular, a fresh game must
// never overwrite the saved record while IndexedDB is still opening it.
export function openLesson(project: VideoProject, saved?: SavedProjectProgress) {
  const store = useLearningStore.getState();
  const progress = saved?.projectId === project.id && progressSchema.safeParse(saved);
  if (!progress || !progress.success) {
    store.setProject(project);
    store.setPlaybackSpeed(1);
    store.setMode('watch');
    store.setDifficulty(DEFAULT_WEB_DIFFICULTY);
    return;
  }

  store.setProject(project, progress.data.exerciseSeed ?? LEGACY_EXERCISE_SEED);
  const { mode, difficulty, currentTimeMs, score, totalAttempts, correctAnswers } = progress.data;
  const { completed, pending, index, partial, questionDifficulty, review, mistakes, exerciseLockedCueId } =
    exercisePosition(project, progress.data);
  // A save during correct feedback can still point at the solved line.
  // Resume Typing at the advertised question without moving the playback clock.
  const resumeTyping = mode === 'typing' && index > 0;

  useLearningStore.setState({
    autoSegment: usesScriptDetection(progress.data),
    mode, difficulty, questionDifficulty, score, totalAttempts, correctAnswers,
    // Keep pre-upgrade drafts and disabled option indices on their original targets.
    preferUnique: progress.data.preferUnique ?? !partial,
    singleGapStart: progress.data.singleGapStart ?? false,
    playbackSpeed: progress.data.playbackSpeed ?? 1,
    completedCueIds: completed,
    mistakes, review,
    submissionMode: progress.data.submissionMode ?? null,
    solvedBlanks: progress.data.solvedBlanks ?? [],
    outcomes: progress.data.outcomes ?? useLearningStore.getState().outcomes,
    partialAnswer: partial && !progress.data.outcomes ? { ...partial, unknownHistory: true } : partial,
    exerciseLockedCueId: pending && (resumeTyping || partial || exerciseLockedCueId === pending.id) ? pending.id : null,
  });
  // Playback still includes non-practice captions.
  store.setCurrentTimeMs(currentTimeMs);
}
