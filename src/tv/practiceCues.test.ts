import { describe, expect, it } from 'vitest';
import { generateMultipleChoiceQuestion } from '../features/exercises/exerciseGenerator';
import type { SubtitleCue } from '../types/transcript';
import { practiceCues } from './practiceCues';
import { starter } from './starter';

function cue(id: string, startMs: number, text: string, duration = 6000): SubtitleCue {
  return { id, index: 0, startMs, endMs: startMs + duration, text, normalizedText: '' };
}

describe('TV practice questions', () => {
  it('preserves the six independent starter clips and their IDs', () => {
    const original = starter.tracks[0].cues;
    const questions = practiceCues(original, false);
    expect(questions.map(q => q.id)).toEqual(original.map(c => c.id));
    expect(questions.every(q => q.sourceCount === 1)).toBe(true);
  });

  it('keeps IDs stable and unique for duplicate, empty and composite JSON IDs', () => {
    const track = [
      cue('a+b', 0, 'one'), cue('a', 6000, 'two', 2000), cue('b', 8000, 'three', 3000),
      cue('same', 11000, 'four'), cue('same', 17000, 'five'), cue('', 23000, 'six'),
      cue('question-1', 29000, 'seven'),
    ];
    const questions = practiceCues(track, true);
    const ids = questions.map(q => q.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('');
    expect(ids[0]).toBe('a+b');
    expect(ids[5]).toBe('question-1');
    expect(questions[1].sourceCount).toBe(2);
    expect(practiceCues(track, true)).toEqual(questions);
    expect(track[4].id).toBe('same');
  });

  it('uses the same first word for generation and display on indented JSON lyrics', () => {
    const [question] = practiceCues([cue('1', 0, '   rain  falls now  ')], true);
    const generated = generateMultipleChoiceQuestion(question, [question], 'beginner')!;
    expect(question.text).toBe('rain falls now');
    expect(question.text.split(/\s+/)[generated.targetWordIndex]).toBe(generated.targetWord);
    expect(generated.maskedText).toBe('____ falls now');
  });

  it('skips notation, punctuation and music markers before selecting blanks', () => {
    const notes = [cue('1', 0, '♪ 🎶 ...'), cue('2', 6000, '[Music]'), cue('3', 12000, '(instrumental)')];
    expect(practiceCues(notes, true)).toEqual([]);
    const [question] = practiceCues([...notes, cue('4', 18000, '♪ rain — falls ♪')], true);
    expect(question.text).toBe('rain falls');
    expect(question.startMs).toBe(18000);
    expect(question.sourceCount).toBe(1);
  });
});
