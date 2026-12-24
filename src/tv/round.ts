import type { SavedProjectProgress } from '../features/persistence/db';
import type { DifficultyLevel, LearningMode, MistakeRecord } from '../stores/useLearningStore';
import type { SubtitleCue } from '../types/transcript';

export type PracticeMode = Extract<LearningMode, 'multiple-choice' | 'typing'>;
export function isPractice(mode: LearningMode): mode is PracticeMode {
  return mode === 'multiple-choice' || mode === 'typing';
}

interface Miss extends MistakeRecord {
  cueId?: string;
  wordIndex?: number;
  question?: number;
  startMs?: number;
  revealed?: boolean;
}

export interface Round {
  difficulty: DifficultyLevel;
  seed: number;
  activeId?: string;
  blank: number;
  rejected: string[];
  solved: boolean;
  completedCueIds: string[];
  totalAttempts: number;
  correctAnswers: number;
  mistakes: Miss[];
  textOnly: boolean;
  // Keep pre-upgrade points and their historical scoring rules intact.
  legacy?: { score: number; correct: number; attempts: number };
}
export type Rounds = Record<PracticeMode, Round>;
export type TvProgress = SavedProjectProgress & { rounds?: Rounds };

export function newRound(difficulty: DifficultyLevel = 'beginner', seed = 12345): Round {
  return { difficulty, seed, blank: 0, rejected: [], solved: false, completedCueIds: [],
    correctAnswers: 0, totalAttempts: 0, mistakes: [], textOnly: false };
}

export function points(round: Round) {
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

export function restoreRounds(saved: TvProgress | undefined, cues: SubtitleCue[]): Rounds {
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
  const done = new Set(saved.completedCueIds);
  const parts = new Set(saved.completedCueIds.flatMap(id => id.split('+')));
  round.completedCueIds = cues.filter(c => done.has(c.id) || c.id.split('+').every(id => parts.has(id)))
    .map(c => c.id);
  if (isPractice(saved.mode as LearningMode)) {
    const previous = cues[saved.activeCueIndex];
    round.activeId = (previous?.startMs === saved.currentTimeMs
      ? previous : cues.find(c => c.startMs === saved.currentTimeMs))?.id;
  }
  round.correctAnswers = saved.correctAnswers;
  round.totalAttempts = saved.totalAttempts;
  round.mistakes = saved.mistakes ?? [];
  if (saved.totalAttempts) {
    round.legacy = { score: saved.score, correct: saved.correctAnswers, attempts: saved.totalAttempts };
  }
  rounds[mode] = round;
  return rounds;
}

// The last mistake belongs to the current blank only while it has rejected
// guesses. Keeping the flag there lets both resume and review use it.
export function revealStatus(round: Round) {
  if (round.solved || round.rejected.length < 2) return;
  return round.mistakes.at(-1)?.revealed ? 'revealed' : 'available';
}

export function revealAnswer(round: Round): Round {
  if (revealStatus(round) !== 'available') return round;
  const mistakes = round.mistakes.slice();
  const last = mistakes.length - 1;
  mistakes[last] = { ...mistakes[last], revealed: true };
  return { ...round, mistakes };
}

export interface Answer {
  value: string;
  target: string;
  wordIndex: number;
  correct: boolean;
  last: boolean;
}

export function submit(round: Round, cues: SubtitleCue[], index: number, answer: Answer): Round {
  const { value, correct, target, wordIndex, last } = answer;
  if (round.solved || !value.trim() || round.rejected.includes(value)
    || index < 0 || questionIndex(round, cues) !== index) return round;
  const cue = cues[index];
  const next = { ...round, activeId: cue.id, totalAttempts: round.totalAttempts + 1 };
  if (correct) {
    return { ...next, correctAnswers: round.correctAnswers + 1, rejected: [],
      blank: last ? round.blank : round.blank + 1, solved: last };
  }
  const rejected = [...round.rejected, value];
  const mistakes = round.mistakes.slice();
  if (round.rejected.length) {
    const last = mistakes.length - 1;
    mistakes[last] = { ...mistakes[last], incorrectOptions: rejected };
  } else {
    mistakes.push({ cueId: cue.id, wordIndex, targetWord: target, cueText: cue.text,
      question: index + 1, startMs: cue.startMs, incorrectOptions: rejected });
  }
  return { ...next, rejected, mistakes };
}

// Only the final correct answer can unlock a transition. A clip may still
// be playing after that answer, so completion is a separate, idempotent step.
export function finishQuestion(round: Round, cues: SubtitleCue[]): Round {
  if (!round.solved || !round.activeId) return round;
  const next: Round = { ...round, completedCueIds: [...round.completedCueIds, round.activeId],
    blank: 0, solved: false, activeId: undefined };
  next.activeId = cues[questionIndex(next, cues)]?.id;
  return next;
}
