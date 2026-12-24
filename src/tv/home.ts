import { practiceLines } from '../features/exercises/exerciseGenerator';
import type { VideoProject } from '../types/transcript';
import { pendingReviews, questionIndex, restoreRounds, reviewTargets, type TvProgress } from './round';
import { exerciseStatus } from '../features/persistence/home';

export function tvExercise(project: VideoProject, saved: TvProgress) {
  if (saved.mode !== 'multiple-choice' && saved.mode !== 'typing') return;
  const track = project.tracks[0];
  const lines = practiceLines(track.cues);
  if (!lines.length) return;
  const round = restoreRounds(saved, lines, project)[saved.mode];
  const label = saved.mode === 'typing' ? 'Type' : 'Quiz';
  if (round.drill?.active) {
    return { unfinished: true, text: `${label} · Missed word ${round.drill.index + 1} of ${round.drill.total}` };
  }
  const cues = round.autoSegment ? lines : practiceLines(track.cues, false);
  return exerciseStatus(label, questionIndex(round, cues), cues.length, round.blank,
    pendingReviews(round, reviewTargets(round.mistakes, cues, round.webLanguage, !!round.autoSegment).length));
}
