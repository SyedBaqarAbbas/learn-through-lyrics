import { describe, expect, it } from 'vitest';
import { normalizeText } from '../transcripts/subtitleParser';
import { cleanTargetWord, generateMultipleChoiceQuestion } from './exerciseGenerator';

function exercise(text: string) {
  const cue = { id: 'test', index: 0, startMs: 0, endMs: 6000, text, normalizedText: normalizeText(text) };
  return generateMultipleChoiceQuestion(cue, [cue], 'expert')!.items;
}

describe('quiz vocabulary', () => {
  it('preserves marks inside and at the end of a word when grading', () => {
    expect(cleanTargetWord('“मैं!”')).toBe('मैं');
    expect(normalizeText('मैं')).not.toBe(normalizeText('म'));
    expect(normalizeText('चाय')).not.toBe(normalizeText('चय'));
    expect(exercise('मैं')[0].targetWord).toBe('मैं');
    expect(cleanTargetWord('cafe\u0301.')).toBe('café');
    expect(normalizeText('cafe\u0301')).toBe(normalizeText('Café'));
  });

  it('provides four different Korean options even for a single-word track', () => {
    const item = exercise('안녕하세요')[0];
    expect(item.options[item.correctOptionIndex]).toBe('안녕하세요');
    expect(new Set(item.options).size).toBe(4);
    expect(item.options.every(word => /^\p{Script=Hangul}+$/u.test(word))).toBe(true);
  });

  it('prefers words in the matching script even in a bilingual lesson', () => {
    const [item] = exercise('나는 너를 사랑해 오늘 I love you today');
    expect(new Set(item.options)).toEqual(new Set(['나는', '너를', '사랑해', '오늘']));
  });

  it('uses distinct lesson vocabulary regardless of case and punctuation', () => {
    const items = exercise('sol LUNA Luna. cielo azul');
    for (const item of items) {
      expect(new Set(item.options.map(normalizeText))).toEqual(new Set(['sol', 'luna', 'cielo', 'azul']));
    }
  });

  it('keeps short lessons in an uncommon script free of English defaults', () => {
    const [item] = exercise('բարեւ');
    expect(new Set(item.options).size).toBe(4);
    expect(item.options.every(word => /^\p{Script=Armenian}+$/u.test(word))).toBe(true);
  });
});
