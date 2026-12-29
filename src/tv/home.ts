import { practiceLines } from '../features/exercises/exerciseGenerator';
import type { VideoProject } from '../types/transcript';
import { pendingReviews, questionIndex, restoreRounds, reviewTargets, type PracticeMode, type TvProgress } from './round';
import { exerciseStatus, lessonIdentity } from '../features/persistence/home';

export function tvExercise(project: VideoProject, saved: TvProgress) {
  if (saved.mode !== 'multiple-choice' && saved.mode !== 'typing') return;
  const track = project.tracks[0];
  const lines = practiceLines(track.cues);
  if (!lines.length) return;
  const rounds = restoreRounds(saved, lines, project);
  const status = (mode: PracticeMode) => {
    const round = rounds[mode];
    const label = mode === 'typing' ? 'Type' : 'Quiz';
    if (round.drill?.active) {
      return { mode, unfinished: true, text: `${label} · Missed word ${round.drill.index + 1} of ${round.drill.total}` };
    }
    const cues = round.autoSegment ? lines : practiceLines(track.cues, false);
    const targets = reviewTargets(round.mistakes, cues, round.webLanguage, !!round.autoSegment);
    return { mode, ...exerciseStatus(label, questionIndex(round, cues), cues.length, round.blank,
      pendingReviews(round, targets.length)) };
  };

  const current = status(saved.mode);
  if (current.unfinished) return current;

  // Both modes have a round even when only one has been attempted.
  const other = saved.mode === 'typing' ? 'multiple-choice' : 'typing';
  const round = rounds[other];
  if (round.drill?.active || round.completedCueIds.length || round.totalAttempts || round.activeId || round.blank) {
    const alternate = status(other);
    if (alternate.unfinished) return alternate;
  }
  return current;
}

export function lineCount(count: number) {
  return count === 1 ? '1 line' : count + ' lines';
}

// Only music imports use the title — byline convention.
export function credits(project: VideoProject) {
  const identity = lessonIdentity(project);
  const split = project.tracks[0].format === 'lrc' ? identity.title.lastIndexOf(' — ') : -1;
  return split <= 0 ? { ...identity, artist: '' }
    : { ...identity, title: identity.title.slice(0, split), artist: identity.title.slice(split + 3) };
}
