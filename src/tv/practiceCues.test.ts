import { describe, expect, it } from 'vitest';
import { generateMultipleChoiceQuestion, practiceLines } from '../features/exercises/exerciseGenerator';
import type { SubtitleCue } from '../types/transcript';
import { starter } from './starter';

function cue(id: string, startMs: number, text: string, duration = 6000): SubtitleCue {
  return { id, index: 0, startMs, endMs: startMs + duration, text, normalizedText: '' };
}

describe('TV practice questions', () => {
  it('preserves the six independent starter clips and their IDs', () => {
    const original = starter.tracks[0].cues;
    const questions = practiceLines(original);
    expect(questions.map(q => q.id)).toEqual(original.map(c => c.id));
    expect(questions).toHaveLength(6);
  });

  it('keeps IDs stable and unique for duplicate, empty and composite JSON IDs', () => {
    const track = [
      cue('a+b', 0, 'one'), cue('a', 6000, 'two', 2000), cue('b', 8000, 'three', 3000),
      cue('same', 11000, 'four'), cue('same', 17000, 'five'), cue('', 23000, 'six'),
      cue('question-1', 29000, 'seven'),
    ];
    const questions = practiceLines(track);
    const ids = questions.map(q => q.id);
    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('');
    expect(ids[0]).toBe('a+b');
    expect(ids[6]).toBe('question-1');
    expect(ids.slice(1, 3)).toEqual(['a', 'b']);
    expect(practiceLines(track)).toEqual(questions);
    expect(track[4].id).toBe('same');
  });

  it('keeps even one-letter, adjacent and overlapping captions separate', () => {
    const lines = [cue('a', 0, 'I', 20), cue('b', 20, 'go', 1), cue('c', 20, 'Oh', 60)];
    expect(practiceLines(lines)).toMatchObject(lines.map(({ id, text, startMs, endMs }) => ({ id, text, startMs, endMs })));
  });

  it('uses the same first word for generation and display on indented JSON lyrics', () => {
    const [question] = practiceLines([cue('1', 0, '   rain  falls now  ')]);
    const generated = generateMultipleChoiceQuestion(question, [question], 'beginner')!;
    expect(question.text).toBe('rain falls now');
    expect(question.text.split(/\s+/)[generated.targetWordIndex]).toBe(generated.targetWord);
    expect(generated.maskedText).toBe('____ falls now');
  });

  it('skips notation, punctuation and music markers before selecting blanks', () => {
    const notes = [cue('1', 0, '♪ 🎶 ...'), cue('2', 6000, '[Music]'), cue('3', 12000, '(instrumental)')];
    expect(practiceLines(notes)).toEqual([]);
    const [question] = practiceLines([...notes, cue('4', 18000, '♪ rain — falls ♪')]);
    expect(question.text).toBe('rain falls');
    expect(question.startMs).toBe(18000);
    expect(question.id).toBe('4');
  });
});
