import { mergeShortCues, type PracticeCue } from '../features/exercises/mergeShortCues';
import { normalizeText, practiceText } from '../features/transcripts/subtitleParser';
import type { SubtitleCue } from '../types/transcript';

// Prepare saved projects here as well as fresh imports. Leave Watch and Karaoke untouched.
export function practiceCues(track: SubtitleCue[], imported: boolean): PracticeCue[] {
  const lyrics: SubtitleCue[] = [];
  for (const cue of track) {
    const text = practiceText(cue.text);
    if (text) lyrics.push({ ...cue, text, normalizedText: normalizeText(text) });
  }
  const questions = imported ? mergeShortCues(lyrics) : lyrics.map(c => ({ ...c, sourceCount: 1 }));

  // JSON IDs can repeat or collide after merging ("a+b" vs. "a" followed by "b").
  // Keep the first occurrence and reserve all existing IDs before assigning new ones.
  const reserved = new Set(questions.map(q => q.id));
  const used = new Set<string>();
  for (const [index, question] of questions.entries()) {
    if (!question.id || used.has(question.id)) {
      let id = 'question-' + index;
      while (reserved.has(id)) id += '-';
      question.id = id;
    }
    used.add(question.id);
  }
  return questions;
}
