import { assignQuestionIds, cleanTargetWord, quizWords } from '../features/exercises/exerciseGenerator';
import { mergeShortCues, type PracticeCue } from '../features/exercises/mergeShortCues';
import { practiceText } from '../features/transcripts/subtitleParser';
import type { SubtitleCue } from '../types/transcript';
import type { Round } from './round';

// Only old TV saves need the original grouping. Rebuild it before assigning
// question IDs because imported IDs can repeat or contain literal plus signs.
export function legacyQuestions(track: SubtitleCue[]) {
  return assignQuestionIds(mergeShortCues(track.map(cue => ({ ...cue, text: practiceText(cue.text) }))
    .filter(cue => cue.text)));
}

export function splitRound(round: Round, groups: PracticeCue[], lines: SubtitleCue[]): Round {
  let offset = 0;
  const byId = new Map(groups.map(group => {
    const start = offset;
    offset += group.sourceCount;
    return [group.id, { start, group, parts: lines.slice(start, offset) }];
  }));
  const completedCueIds = round.completedCueIds.flatMap(id => byId.get(id)?.parts.map(c => c.id) ?? []);
  const mistakes = round.mistakes.map(miss => {
    const source = miss.cueId && byId.get(miss.cueId);
    if (!source || source.group.text !== miss.cueText || miss.wordIndex === undefined) return miss;
    let wordIndex = miss.wordIndex;
    for (const [index, line] of source.parts.entries()) {
      const words = quizWords(line.text, round.webLanguage, false);
      if (wordIndex < words.length) {
        if (cleanTargetWord(words[wordIndex]) !== miss.targetWord) return miss;
        return { ...miss, wordIndex, cueText: line.text, cueId: line.id,
          question: source.start + index + 1, startMs: line.startMs };
      }
      wordIndex -= words.length;
    }
    return miss;
  });
  const next = { ...round, completedCueIds, mistakes };
  const source = round.activeId && byId.get(round.activeId);
  if (!source) return next;
  const [first] = source.parts;
  if (source.parts.length === 1) return { ...next, activeId: first.id };

  // Every word was a blank on Expert. Preserve fully answered lines, plus
  // the unfinished word, guesses and draft on the next line.
  if ((round.questionDifficulty ?? round.difficulty) === 'expert') {
    let blank = round.blank;
    for (const line of source.parts) {
      const count = quizWords(line.text, round.webLanguage, false).length;
      if (blank < count) return { ...next, activeId: line.id, blank, targets: undefined };
      completedCueIds.push(line.id);
      blank -= count;
    }
  }
  // Lower levels sample different words per line. Do not attach an old
  // guess, hint or revealed answer to an unrelated new target.
  return { ...next, activeId: first.id, targets: undefined, blank: 0, rejected: [], draft: undefined, hinted: false };
}
