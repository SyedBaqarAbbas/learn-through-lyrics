import { nextSubmissionMode, scoreAfterSubmission, type SubmissionMode } from '../features/exercises/scoring';
import type { SavedProjectProgress } from '../features/persistence/db';
import { cleanTargetWord, practiceLines, quizWords } from '../features/exercises/exerciseGenerator';
import type { DifficultyLevel, LearningMode, MistakeRecord } from '../stores/useLearningStore';
import type { SubtitleCue, VideoProject } from '../types/transcript';
import { legacyQuestions, splitRound } from './legacyQuestions';

export type PracticeMode = Extract<LearningMode, 'multiple-choice' | 'typing'>;
export function isPractice(mode: LearningMode): mode is PracticeMode {
  return mode === 'multiple-choice' || mode === 'typing';
}

interface Miss extends MistakeRecord {
  originalOptionIndex?: number;
  cueId?: string;
  wordIndex?: number;
  question?: number;
  startMs?: number;
  revealed?: boolean;
}

export interface Round {
  submissionMode?: SubmissionMode;
  assisted?: boolean;
  practicedSilently?: boolean;
  difficulty: DifficultyLevel;
  // Pin the generated blanks until this question ends, including across reloads.
  questionDifficulty?: DifficultyLevel;
  seed: number;
  autoSegment?: boolean;
  webLanguage?: string;
  preferUnique?: boolean;
  singleGapStart?: boolean;
  draft?: string;
  hinted?: boolean;
  activeId?: string;
  blank: number;
  targets?: number[];
  previousTarget?: string;
  rejected: string[];
  solved: boolean;
  completedCueIds: string[];
  totalAttempts: number;
  correctAnswers: number;
  mistakes: Miss[];
  textOnly: boolean;
  // The completed round remains the source of truth for points and guesses.
  drill?: {
    index: number; total: number; active: boolean; rejected: string[];
    draft?: string; hinted?: boolean;
    solved: boolean; textOnly: boolean; revealed?: boolean;
  };
  score?: number;
  // Keep pre-upgrade points and their historical scoring rules intact.
  legacy?: { score: number; correct: number; attempts: number };
}
export type Rounds = Record<PracticeMode, Round>;
export type TvProgress = SavedProjectProgress & { rounds?: Rounds };

export function newRound(difficulty: DifficultyLevel = 'beginner', seed = 12345): Round {
  return { autoSegment: true, difficulty, seed, blank: 0, rejected: [], solved: false, completedCueIds: [],
    score: 0, correctAnswers: 0, totalAttempts: 0, mistakes: [], textOnly: false };
}

export function selectDifficulty(round: Round, difficulty: DifficultyLevel): Round {
  const current = round.questionDifficulty ?? round.difficulty;
  return { ...round, difficulty, questionDifficulty: current === difficulty ? undefined : current };
}

export function practiceTextFromWatch(round: Round): Round {
  const { drill } = round;
  return { ...round, textOnly: true, drill: drill?.active ? { ...drill, textOnly: true } : drill };
}

export function points(round: Round) {
  if (round.score !== undefined) return round.score;
  // Older per-mode saves only have totals. Keep their original displayed
  // score as the starting balance for the next submission.
  const { score, correct, attempts } = round.legacy ?? { score: 0, correct: 0, attempts: 0 };
  const hits = round.correctAnswers - correct;
  const misses = round.totalAttempts - attempts - hits;
  return Math.max(0, score + hits * 10 - misses * 2);
}

// Position is independent of the player's clock. A legacy round may have holes
// after skips, so honor its unfinished question before filling in the rest.
export function questionIndex(round: Round, cues: SubtitleCue[]) {
  const completed = new Set(round.completedCueIds);
  const active = cues.findIndex(c => c.id === round.activeId && !completed.has(c.id));
  return active >= 0 ? active : cues.findIndex(c => !completed.has(c.id));
}

export interface ReviewTarget {
  mistakeIndex: number;
  questionIndex: number;
  wordIndex: number;
}

export function reviewTargets(mistakes: Miss[], cues: SubtitleCue[], languageCode?: string, autoSegment = true): ReviewTarget[] {
  if (!mistakes.length) return [];
  const byId = new Map(cues.map((cue, i) => [cue.id, i]));
  // Older saves only identified the line by its text. Don't guess which
  // occurrence to play if the same line or word appeared more than once.
  const byText = new Map<string, number>();
  cues.forEach((cue, i) => byText.set(cue.text, byText.has(cue.text) ? -1 : i));
  const targets: ReviewTarget[] = [];
  mistakes.forEach(({ cueId, cueText, wordIndex, targetWord }, mistakeIndex) => {
    const index = cueId ? byId.get(cueId) : byText.get(cueText);
    if (index === undefined || cues[index]?.text !== cueText) return;
    const words = quizWords(cueText, languageCode, autoSegment).map(cleanTargetWord);
    const word = wordIndex ?? words.indexOf(targetWord);
    if (words[word] !== targetWord || (wordIndex === undefined && words.lastIndexOf(targetWord) !== word)) return;
    targets.push({ mistakeIndex, questionIndex: index, wordIndex: word });
  });
  return targets;
}

export function pendingReviews(round: Round, total: number) {
  return Math.max(0, total - (round.drill?.index ?? 0));
}

export function beginDrill(round: Round, total: number): Round {
  if (!total) return round;
  const drill = round.drill;
  if (drill && drill.index < total) return { ...round, drill: { ...drill, total, active: true } };
  return { ...round, drill: { index: 0, total, active: true, rejected: [], solved: false, textOnly: round.textOnly } };
}

export function restoreRounds(saved: TvProgress | undefined, cues: SubtitleCue[], project?: VideoProject): Rounds {
  if (saved?.rounds && saved.quizVersion === undefined && project?.youtubeVideoId) {
    const groups = legacyQuestions(project.tracks[0].cues);
    // Count blank and mistake offsets using the same separators as the saved questions.
    const legacyLines = practiceLines(project.tracks[0].cues, false);
    const restore = (round: Round) => splitRound(finishQuestion(round, groups), groups, legacyLines);
    return { 'multiple-choice': restore(saved.rounds['multiple-choice']), typing: restore(saved.rounds.typing) };
  }
  // Leaving during the tail of a solved clip should resume at the next blank.
  if (saved?.rounds) return {
    'multiple-choice': finishQuestion(saved.rounds['multiple-choice'], cues),
    typing: finishQuestion(saved.rounds.typing, cues),
  };
  const rounds = { 'multiple-choice': newRound(), typing: newRound() };
  if (!saved) return rounds;
  // Versions 1.0 and 1.1 kept a single result. If the last screen was
  // Watch or Karaoke the original practice mode was never recorded.
  const mode = saved.mode === 'typing' ? 'typing' : 'multiple-choice';
  const round = newRound(saved.difficulty as DifficultyLevel);
  round.autoSegment = false;
  const done = new Set(saved.completedCueIds);
  const ids = new Set(cues.map(c => c.id));
  const parts = new Set(saved.completedCueIds.flatMap(id => ids.has(id) ? [] : id.split('+')));
  round.completedCueIds = cues.filter(c => done.has(c.id) || parts.has(c.id))
    .map(c => c.id);
  if (isPractice(saved.mode as LearningMode)) {
    const previous = cues[saved.activeCueIndex];
    round.activeId = (previous?.startMs === saved.currentTimeMs
      ? previous : cues.find(c => c.startMs === saved.currentTimeMs))?.id;
  }
  round.correctAnswers = saved.correctAnswers;
  round.totalAttempts = saved.totalAttempts;
  round.submissionMode = saved.submissionMode ?? undefined;
  round.mistakes = saved.mistakes ?? [];
  round.score = saved.score;
  rounds[mode] = round;
  return rounds;
}

// The last mistake belongs to the current blank only while it has rejected
// guesses. Keeping the flag there lets both resume and review use it.
export function revealStatus(round: Round) {
  const drill = round.drill?.active ? round.drill : undefined;
  const { solved, rejected } = drill ?? round;
  if (solved || rejected.length < 2) return;
  const revealed = drill ? drill.revealed : round.mistakes.at(-1)?.revealed;
  return revealed ? 'revealed' : 'available';
}

export function revealAnswer(round: Round): Round {
  if (revealStatus(round) !== 'available') return round;
  if (round.drill?.active) return { ...round, drill: { ...round.drill, draft: undefined, revealed: true } };
  const mistakes = round.mistakes.slice();
  const last = mistakes.length - 1;
  mistakes[last] = { ...mistakes[last], revealed: true };
  return { ...round, draft: undefined, mistakes };
}

export interface Answer {
  originalOptionIndex?: number;
  value: string;
  target: string;
  wordIndex: number;
  correct: boolean;
  last: boolean;
  targets?: number[];
}

export function submitDrill(round: Round, { value, correct }: Answer): Round {
  const { drill } = round;
  if (!drill?.active || drill.solved || !value.trim() || drill.rejected.includes(value)) return round;
  return { ...round, drill: { ...drill, solved: correct,
    draft: correct ? undefined : drill.draft, hinted: correct ? false : drill.hinted,
    rejected: correct ? [] : [...drill.rejected, value] } };
}

export function submit(round: Round, cues: SubtitleCue[], index: number, answer: Answer): Round {
  const { value, correct, target, wordIndex, last } = answer;
  if (round.solved || !value.trim() || round.rejected.includes(value)
    || index < 0 || questionIndex(round, cues) !== index) return round;
  const cue = cues[index];
  const next = { ...round, assisted: round.assisted || round.hinted, targets: answer.targets, activeId: cue.id, totalAttempts: round.totalAttempts + 1,
    // Quiz supplies an option index only for recognition answers, including misses.
    submissionMode: nextSubmissionMode(round.submissionMode, answer.originalOptionIndex === undefined ? 'typing' : 'multiple-choice'),
    score: scoreAfterSubmission(points(round), correct, last) };
  if (correct) {
    return { ...next, previousTarget: target, draft: undefined, hinted: false, correctAnswers: round.correctAnswers + 1, rejected: [],
      blank: last ? round.blank : round.blank + 1, solved: last };
  }
  const rejected = [...round.rejected, value];
  const mistakes = round.mistakes.slice();
  if (round.rejected.length) {
    const last = mistakes.length - 1;
    mistakes[last] = { ...mistakes[last], incorrectOptions: rejected };
  } else {
    mistakes.push({ cueId: cue.id, wordIndex, targetWord: target, cueText: cue.text,
      originalOptionIndex: answer.originalOptionIndex, question: index + 1, startMs: cue.startMs, incorrectOptions: rejected });
  }
  return { ...next, rejected, mistakes };
}

// Only the final correct answer can unlock a transition. A clip may still
// be playing after that answer, so completion is a separate, idempotent step.
export function finishQuestion(round: Round, cues: SubtitleCue[]): Round {
  if (round.drill?.solved) {
    const index = round.drill.index + 1;
    const active = index < round.drill.total;
    return { ...round, drill: { ...round.drill, index, active, solved: false, revealed: false } };
  }
  if (!round.solved || !round.activeId) return round;
  const next: Round = { ...round, completedCueIds: [...round.completedCueIds, round.activeId],
    blank: 0, solved: false, activeId: undefined, targets: undefined, questionDifficulty: undefined };
  next.activeId = cues[questionIndex(next, cues)]?.id;
  return next;
}
