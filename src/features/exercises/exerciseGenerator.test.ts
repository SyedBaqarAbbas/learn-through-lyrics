import { describe, expect, it } from 'vitest';
import { normalizeText } from '../transcripts/subtitleParser';
import { cleanTargetWord, generateMultipleChoiceQuestion, prepareQuizCues, retryOptions } from './exerciseGenerator';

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

  it('limits short Latin-script lessons to distinct answers, even without a language tag', () => {
    expect(exercise('Hola')[0].options).toEqual(['Hola']);
    for (const item of exercise('¡Hola! hola NO no.')) {
      expect(item.options.map(normalizeText).sort()).toEqual(['hola', 'no']);
      expect(item.options[item.correctOptionIndex]).toBe(item.targetWord);
    }
  });

  it('keeps four distinct lesson choices for a larger Spanish vocabulary', () => {
    const words = ['mesa', 'silla', 'puerta', 'ventana', 'pared', 'suelo'];
    for (const item of exercise(words.join(' '))) {
      expect(item.options).toHaveLength(4);
      expect(new Set(item.options).size).toBe(4);
      expect(item.options.every(word => words.includes(word))).toBe(true);
      expect(item.options[item.correctOptionIndex]).toBe(item.targetWord);
    }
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

describe('web quiz opening', () => {
  function lesson(lines: string[]) {
    const cues = lines.map((text, index) => ({
      id: String(index), index, text, normalizedText: normalizeText(text),
      startMs: index * 6000, endMs: (index + 1) * 6000,
    }));
    return prepareQuizCues(cues, 'Mi canción — Luna Norte');
  }

  it('prefers unique targets and masks repeated clues without scoring extra words', () => {
    const cues = lesson(['Verde verde mesa', '“Verde,” VERDE!', 'Bosque mesa papel barco']);
    for (const seed of [1, 12345, 98765]) {
      expect(generateMultipleChoiceQuestion(cues[0], cues, 'intermediate', seed)?.targetWord).toBe('mesa');
      const repeated = generateMultipleChoiceQuestion(cues[1], cues, 'intermediate', seed)!;
      expect(repeated.maskedText).toBe('“____,” ____!');
      expect(repeated.originalText).toBe('“Verde,” VERDE!');
      expect(repeated.targetIndices).toEqual(new Set([0]));
      expect(repeated.items).toHaveLength(1);
    }
  });

  it('keeps the intro and still prefers Spanish vocabulary within a mixed-language line', () => {
    const cues = lesson(['¡Ay!', 'Oh-oh, oh, oh', 'Yeah!', 'Go!', 'Luna Norte', 'Oh oh DJ Sol yeah',
      'Ay, Luna Norte, la noche empieza aquí contigo']);
    expect(cues).toHaveLength(7);
    expect(cues[0].startMs).toBe(0);
    for (const seed of [1, 12345, 98765]) {
      const question = generateMultipleChoiceQuestion(cues[6], cues, 'intermediate', seed)!;
      expect(question.items.map(item => item.targetWord)).toEqual(
        [expect.stringMatching(/^(noche|empieza|aquí|contigo)$/), expect.stringMatching(/^(noche|empieza|aquí|contigo)$/)]
      );
      expect(question.maskedText).toContain('la ');
      expect(cues[6].startMs).toBe(36000);
    }
  });

  it('keeps meaningful short opening lines in the saved question sequence', () => {
    expect(lesson(['rain', 'clouds gather']).map(cue => cue.id)).toEqual(['0', '1']);
    expect(lesson(['Oh', 'rain', 'clouds gather']).map(cue => cue.id)).toEqual(['0', '1', '2']);
  });

  it('gives very short, overlapping and repeated lines independent questions at every difficulty', () => {
    const inputs = ['[Music]', 'Oh', 'I', 'Oh', '♪ rain falls ♪'].map((text, index) => ({
      id: String(index), index, text, normalizedText: '', startMs: index * 100, endMs: index * 100 + 150,
    }));
    const cues = prepareQuizCues(inputs);
    expect(cues.map(cue => [cue.id, cue.startMs, cue.endMs, cue.text])).toEqual([
      ['1', 100, 250, 'Oh'], ['2', 200, 350, 'I'], ['3', 300, 450, 'Oh'], ['4', 400, 550, 'rain falls'],
    ]);
    expect(inputs[4].text).toBe('♪ rain falls ♪');
    for (const difficulty of ['beginner', 'intermediate', 'advanced', 'expert'] as const) {
      expect(cues.map(cue => generateMultipleChoiceQuestion(cue, cues, difficulty)?.words)).toEqual([
        ['Oh'], ['I'], ['Oh'], ['rain', 'falls'],
      ]);
    }
  });

  it('includes scarce vocabulary even when the line needs more blanks', () => {
    const cues = lesson(['Oh oh oh oh oh oh mi corazón']);
    const question = generateMultipleChoiceQuestion(cues[0], cues, 'intermediate', 1)!;
    expect(question.items).toHaveLength(2);
    expect(question.targetIndices.has(7)).toBe(true);
  });

  it('keeps short cues playable when there is no richer line', () => {
    const cues = lesson(['Ay', 'Oh', 'Go']);
    expect(cues).toHaveLength(3);
    expect(generateMultipleChoiceQuestion(cues[0], cues, 'intermediate')?.targetWord).toBe('Ay');
  });
});

it('moves a two-choice retry only when it would repeat the original position', () => {
  const item = { options: ['north', 'south'], correctOptionIndex: 1 };
  expect(retryOptions(item, 0)).toEqual(['north', 'south']);
  expect(retryOptions(item, 1)).toEqual(['south', 'north']);
  expect(item.options).toEqual(['north', 'south']);
  expect(retryOptions({ options: ['north'], correctOptionIndex: 0 })).toEqual(['north']);
});

it('matches tagged Japanese boundaries and preserves mixed caption separators and timing', () => {
  const text = 'Check-in  「今日は晴れです」  ！';
  const cue = { id: 'day', index: 0, startMs: 200, endMs: 350, text, normalizedText: '' };
  const quiz = (tag?: string) => {
    const cues = prepareQuizCues([cue], undefined, tag);
    expect(cues).toMatchObject([{ id: cue.id, startMs: 200, endMs: 350, text }]);
    return generateMultipleChoiceQuestion(cues[0], cues, 'expert', 1, tag)!;
  };
  const tagged = quiz('ja');
  expect(tagged.words[0]).toBe('Check-in');
  expect(tagged.words.length).toBeGreaterThan(2);
  expect(tagged.maskedText).toMatch(/^____  「_+」  ！$/);
  expect(quiz('und')).toEqual(tagged);
  expect(quiz()).toEqual(tagged);
  expect(exercise("Don't re-enter today!").map(item => item.targetWord)).toEqual(["Don't", 're-enter', 'today']);
});

it('keeps segmentation independent of unique answer selection', () => {
  const text = '今天，今天！明天';
  const cue = { id: 'days', index: 0, startMs: 0, endMs: 300, text, normalizedText: '' };
  function quiz(autoSegment: boolean, preferUnique: boolean) {
    const cues = prepareQuizCues([cue], undefined, 'und', { autoSegment, preferUnique });
    return generateMultipleChoiceQuestion(cues[0], cues, 'beginner', 12345, 'und')!;
  }
  expect(quiz(true, false).maskedText).toBe('____，____！明天');
  expect(quiz(true, true).maskedText).toBe('今天，今天！____');
  expect(quiz(false, true).words).toEqual([text]);
});

it('keeps script detection and higher levels when starting with one Beginner gap', () => {
  const text = '今天，明天 Please label each delivery with the correct date before placing it on the shelf beside the main entrance';
  const cue = { id: 'dates', index: 0, startMs: 0, endMs: 6000, text, normalizedText: '' };
  const cues = prepareQuizCues([cue], undefined, 'und', { autoSegment: true, singleGapStart: true });
  const beginner = generateMultipleChoiceQuestion(cues[0], cues, 'beginner', 1, 'und')!;
  expect(beginner.words.slice(0, 2)).toEqual(['今天', '明天']);
  expect(beginner.items).toHaveLength(1);
  const expert = generateMultipleChoiceQuestion(cues[0], cues, 'expert', 1, 'und')!;
  expect(expert.words).toEqual(beginner.words);
  expect(expert.items).toHaveLength(20);
});
