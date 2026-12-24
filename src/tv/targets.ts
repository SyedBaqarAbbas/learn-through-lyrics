import { cleanTargetWord, createPRNG, generateMultipleChoiceQuestion, getBlankCount, quizWords } from '../features/exercises/exerciseGenerator';
import { normalizeText } from '../features/transcripts/subtitleParser';
import type { SubtitleCue } from '../types/transcript';
import type { Round } from './round';

export function wordKey(word: string) {
  return normalizeText(cleanTargetWord(word));
}

const filler = /^(?:ding|dang|dong|bing|bong|boom|la+|na+|oh+|ah+|hey+|ha+|mm+)$/i;

export function preferredTargets(cue: SubtitleCue, round: Round, seed: number) {
  // Keep the original generator for pre-upgrade attempts already in progress.
  if (round.targets || round.blank || round.rejected.length || round.solved) return round.targets;
  const words = quizWords(cue.text, round.webLanguage, !!round.autoSegment).map(wordKey);
  const count = getBlankCount(words.length, round.questionDifficulty ?? round.difficulty);
  if (count === words.length) return;

  const frequencies = new Map<string, number>();
  for (const key of words) frequencies.set(key, (frequencies.get(key) ?? 0) + 1);
  const previous = wordKey(round.previousTarget ?? '');
  const random = createPRNG(seed + cue.index * 1337);
  const available = words.map((key, index) => {
    const meaningful = /\p{L}/u.test(key) && !key.split(' ').every(part => filler.test(part))
      && (key.length >= 3 || !/\p{Script=Latin}/u.test(key));
    return { key, index, meaningful, unique: frequencies.get(key) === 1 };
  });
  const selected = new Set<string>();
  const indices: number[] = [];
  while (indices.length < count) {
    // Break ties with the seeded draw, keeping existing good targets stable.
    const offset = Math.floor(random() * available.length);
    let best = offset;
    let highest = -1;
    for (let i = 0; i < available.length; i++) {
      const pos = (offset + i) % available.length;
      const { key, meaningful, unique } = available[pos];
      const score = (selected.has(key) ? 0 : 8) + (key === previous ? 0 : 4)
        + (meaningful ? 2 : 0) + (unique ? 1 : 0);
      if (score > highest) {
        best = pos;
        highest = score;
      }
    }
    const [chosen] = available.splice(best, 1);
    selected.add(chosen.key);
    indices.push(chosen.index);
  }
  return indices;
}

export function tvQuestion(cue: SubtitleCue, cues: SubtitleCue[], round: Round, retryWord?: number) {
  const { seed } = round;
  const autoSegment = !!round.autoSegment;
  const difficulty = round.questionDifficulty ?? round.difficulty;
  const web = round.webLanguage !== undefined;
  if (web && retryWord === undefined) {
    return generateMultipleChoiceQuestion({ ...cue, autoSegment }, cues, difficulty, seed, round.webLanguage);
  }
  const questionSeed = web ? seed : seed + cue.startMs * 155;
  const preferredIndices = retryWord === undefined ? preferredTargets(cue, round, questionSeed) : [retryWord];
  return generateMultipleChoiceQuestion({ ...cue, autoSegment, preferredIndices, preferUnique: false }, cues,
    retryWord === undefined ? difficulty : 'beginner', questionSeed, round.webLanguage);
}
