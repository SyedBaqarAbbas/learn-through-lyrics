import type { PracticeCue } from './mergeShortCues';
import type { SubtitleCue } from '../../types/transcript';
import type { DifficultyLevel } from '../../stores/useLearningStore';
import { normalizeText, practiceText } from '../transcripts/subtitleParser';

// Saves made before per-attempt seeds always used this layout.
export const LEGACY_EXERCISE_SEED = 12345;

export function freshExerciseSeed() {
  return 1 + Math.floor(Math.random() * 2147483646);
}

export interface MultipleChoiceBlankItem {
  wordIndex: number;
  rawWord: string;
  targetWord: string;
  options: string[];
  correctOptionIndex: number;
}

// A single-word retry can already have a different layout from a multi-blank quiz.
export function retryOptions(
  { options, correctOptionIndex }: Pick<MultipleChoiceBlankItem, 'options' | 'correctOptionIndex'>,
  originalIndex = correctOptionIndex,
) {
  if (options.length < 2 || correctOptionIndex !== originalIndex) return options;
  return [...options.slice(1), options[0]];
}

export interface MultipleChoiceBlank {
  cueId: string;
  originalText: string;
  maskedText: string;
  words: string[];
  separators: string[];
  isPhrase: boolean;
  targetWord: string;
  targetWordIndex: number;
  options: string[];
  correctOptionIndex: number;
  targetIndices: Set<number>;
  items: MultipleChoiceBlankItem[];
}

/**
 * Deterministic PRNG based on an integer seed.
 */
export function createPRNG(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Cleans leading/trailing punctuation from a word token while preserving inner apostrophes & hyphens.
 * Normalizes typographic/curly apostrophes (’ or `) to standard apostrophe (').
 */
export function cleanTargetWord(rawWord: string): string {
  if (!rawWord) return '';
  const normalized = rawWord.normalize('NFC').replace(/[’'`]/g, "'");
  const cleaned = normalized.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, '');
  return cleaned || normalized;
}

/**
 * Gets target blank percentage based on difficulty level.
 */
export function getBlankPercentage(difficulty: DifficultyLevel): number {
  switch (difficulty) {
    case 'beginner':
      return 0.1;
    case 'intermediate':
      return 0.25;
    case 'advanced':
      return 0.5;
    case 'expert':
      return 1.0;
    default:
      return 0.25;
  }
}

/**
 * Calculates blank count based on word count and difficulty.
 * beginner -> max(len * 0.10, 1)
 * intermediate -> max(len * 0.25, 1)
 * advanced -> max(len * 0.50, 1)
 * expert -> max(len * 1.00, 1) (All words blanked)
 */
export function getBlankCount(wordCount: number, difficulty: DifficultyLevel): number {
  if (wordCount <= 0) return 0;
  if (difficulty === 'expert') return wordCount;
  const pct = getBlankPercentage(difficulty);
  return Math.max(1, Math.floor(wordCount * pct));
}

function wordSegmenter(languageCode?: string) {
  const language = languageCode?.split(/[-_]/)[0].toLowerCase();
  if (!language || !['zh', 'ja', 'th', 'lo', 'km', 'my', 'yue'].includes(language)) return;
  if (typeof Intl.Segmenter === 'function') {
    return new Intl.Segmenter(language, { granularity: 'word' });
  }
  // Without word boundaries, present the entire cue as a phrase.
  return null;
}

// Keep punctuation and whitespace between words outside the selectable indices.
function splitCue(text: string, segmenter: Intl.Segmenter | null | undefined) {
  const words: string[] = [];
  const separators: string[] = [];
  let end = 0;
  function add(word: string, index: number) {
    separators.push(text.slice(end, index));
    words.push(word);
    end = index + word.length;
  }
  if (segmenter) {
    for (const part of segmenter.segment(text)) {
      if (part.isWordLike) add(part.segment, part.index);
    }
  } else if (segmenter === undefined) {
    for (const match of text.matchAll(/\S+/g)) add(match[0], match.index);
  }
  if (!words.length && text.trim()) add(text.trim(), text.search(/\S/));
  separators.push(text.slice(end));
  return { words, separators };
}

export function quizWords(text: string, languageCode?: string) {
  return splitCue(text, wordSegmenter(languageCode)).words;
}

export function extractTranscriptVocabulary(cues: SubtitleCue[], segmenter?: Intl.Segmenter | null): string[] {
  const vocabSet = new Set<string>();
  for (const cue of cues) {
    const { words } = splitCue(cue.text, segmenter);
    for (const rawWord of words) {
      const cleaned = cleanTargetWord(rawWord);
      if (/[\p{L}\p{N}]/u.test(cleaned)) {
        vocabSet.add(cleaned);
      }
    }
  }
  return Array.from(vocabSet);
}

/**
 * Maximum number of distractors per blank.
 */
export function getDistractorCount(): number {
  return 3;
}

// Small lessons may have fewer than four distinct words in the target script.
// Use these only after exhausting the transcript, never as a competing word list.
const latin = /\p{Script=Latin}/u;
const alternatives: [RegExp, string[]][] = [
  // Latin script alone doesn't identify the language. Use only lesson words.
  [latin, []],
  [/\p{Script=Hangul}/u, ['사랑해요', '기다려요', '괜찮아요', '고마워요', '기억해요']],
  [/\p{Script=Arabic}/u, ['سلام', 'دنیا', 'نور', 'سفر', 'صبح']],
  [/\p{Script=Devanagari}/u, ['मैं', 'तुम', 'सपना', 'दिल', 'रात']],
  [/\p{Script=Hiragana}/u, ['こころ', 'うた', 'そら', 'ゆめ']],
  [/\p{Script=Katakana}/u, ['ココロ', 'ウタ', 'ソラ', 'ユメ']],
  [/\p{Script=Han}/u, ['天空', '明天', '世界', '時間']],
  [/\p{Script=Cyrillic}/u, ['свет', 'сердце', 'время', 'слово']],
  [/\p{Script=Hebrew}/u, ['אור', 'לב', 'זמן', 'חלום']],
  [/\p{Script=Greek}/u, ['φως', 'χρόνος', 'καρδιά', 'όνειρο']],
  [/\p{Script=Bengali}/u, ['আলো', 'প্রেম', 'আকাশ', 'স্বপ্ন']],
  [/\p{Script=Tamil}/u, ['ஒளி', 'காதல்', 'வானம்', 'கனவு']],
  [/\p{Script=Thai}/u, ['แสง', 'เวลา', 'รัก', 'ฝัน']],
  [/^\p{N}+$/u, ['1', '2', '3', '4']],
];

// Only replay this bank to decode saved option indices from before quiz version 3.
const legacyLatinBank = ['love', 'time', 'know', 'sound', 'think', 'come', 'light'];

function distractorsFor(target: string, vocabulary: string[], random: () => number, legacy: boolean): string[] {
  const family = alternatives.find(([script]) => script.test(target));
  const seen = new Set([normalizeText(target)]);
  const similar: string[] = [];
  const other: string[] = [];
  const fallback: string[] = [];
  function add(word: string, pool: string[]) {
    const key = normalizeText(word);
    if (!key || seen.has(key)) return;
    seen.add(key);
    pool.push(word);
  }
  for (const word of vocabulary) {
    if (family ? !family[0].test(word) : alternatives.some(([script]) => script.test(word))) continue;
    add(word, Math.abs(word.length - target.length) <= 4 ? similar : other);
  }
  if (similar.length + other.length < getDistractorCount()) {
    if (family) {
      const bank = legacy && family[0] === latin ? legacyLatinBank : family[1];
      for (const word of bank) add(word, fallback);
    } else {
      // For a rare script without a word bank, use spelling variants in that script.
      const [first, second] = target.match(/\P{M}\p{M}*/gu) ?? [];
      if (first && second) {
        add(target.slice(first.length), fallback);
        add(second + first + target.slice(first.length + second.length), fallback);
        add(first + target, fallback);
      }
      for (let n = 2; n <= 4 && fallback.length < getDistractorCount(); n++) {
        add(target.repeat(n), fallback);
      }
    }
  }
  const chosen: string[] = [];
  for (const pool of [similar, other, fallback]) {
    while (pool.length && chosen.length < getDistractorCount()) {
      const index = Math.floor(random() * pool.length);
      chosen.push(pool.splice(index, 1)[0]);
    }
  }
  return chosen;
}

type QuizCue = SubtitleCue & { preferredIndices?: number[]; preferUnique?: boolean; singleGapStart?: boolean };

const adLib = /^(?:a+h*|a+y+|o+h*|u+h+|wo+a+h*|ye+a+h*|hey+|yo+|go|la+|na+|ha+|mm+|eh+|let's)$/i;

// Keep every practice line, including one-word and overlapping captions.
// Normalize a copy so the transcript retains the original text and timing.
export function practiceLines(cues: SubtitleCue[]): SubtitleCue[] {
  const lines: SubtitleCue[] = [];
  for (const cue of cues) {
    const text = practiceText(cue.text);
    if (text) lines.push({ ...cue, text, normalizedText: normalizeText(text) });
  }

  return assignQuestionIds(lines);
}

// JSON imports can contain empty or repeated IDs. Assign replacements on a
// copy of the practice cues, reserving IDs already used by later lines.
export function assignQuestionIds<T extends SubtitleCue>(lines: T[]): T[] {
  const reserved = new Set(lines.map(line => line.id));
  const used = new Set<string>();
  for (const [index, line] of lines.entries()) {
    if (!line.id || used.has(line.id)) {
      let id = 'question-' + index;
      while (reserved.has(id)) id += '-';
      line.id = id;
    }
    used.add(line.id);
  }
  return lines;
}

function wordPreferences(title?: string, languageCode?: string) {
  const segmenter = wordSegmenter(languageCode);
  // Music search saves the project title as “song — artist”.
  const credit = title?.split(' — ')[1] ?? '';
  const artist = new Set(normalizeText(credit).split(' '));
  return (cue: SubtitleCue) => {
    const { words } = splitCue(cue.text, segmenter);
    const vocabulary = new Set<string>();
    const preferredIndices: number[] = [];
    words.forEach((raw, i) => {
      const word = cleanTargetWord(raw).toLowerCase();
      if (!/\p{L}/u.test(word) || artist.has(word) || word.split(/[-,]+/).every(part => adLib.test(part))) return;
      if (!vocabulary.has(word) && (word.length >= 3 || !/\p{Script=Latin}/u.test(word))) {
        preferredIndices.push(i);
      }
      vocabulary.add(word);
    });
    return { preferredIndices, wordCount: words.length, unique: vocabulary.size };
  };
}

// Web Typing and Multiple Choice share progress and use the same cue IDs.
export function prepareQuizCues(
  cues: SubtitleCue[], title?: string, languageCode?: string, preferUnique = true, singleGapStart = false,
): QuizCue[] {
  const preferences = wordPreferences(title, languageCode);
  return practiceLines(cues).map((cue, index) => ({
    ...cue, preferUnique, preferredIndices: preferences(cue).preferredIndices,
    singleGapStart: singleGapStart && index === 0,
  }));
}

// Versions 2 and 3 skipped some opening groups before generating answer choices.
// Reconstruct their vocabulary only when translating a previous attempt.
export function legacyWebQuestions(groups: PracticeCue[], title?: string, languageCode?: string) {
  const preferences = wordPreferences(title, languageCode);
  let first = -1;
  const questions = groups.map((cue, index) => {
    const { preferredIndices, wordCount, unique } = preferences(cue);
    const meaningful = wordCount === 1 || (unique >= 2 && unique * 2 >= wordCount);
    if (first < 0 && meaningful && preferredIndices.length) first = index;
    return { ...cue, preferredIndices };
  });
  return first > 0 ? questions.slice(first) : questions;
}

function answerKey(word: string) {
  return normalizeText(cleanTargetWord(word));
}

// Only items count towards scoring. Hide matching context and solved words
// until the last occurrence of that answer has been solved.
export function promptWords(words: string[], pending: MultipleChoiceBlankItem[]) {
  if (!pending.length) return words;
  const keys = new Set(pending.map(item => answerKey(item.rawWord)));
  const targets = new Set(pending.map(item => item.wordIndex));
  return words.map((word, index) => {
    const key = answerKey(word);
    if (!targets.has(index) && (!key || !keys.has(key))) return word;
    return /[\p{L}\p{N}]/u.test(word)
      ? word.replace(/[\p{L}\p{N}](?:[\s\S]*[\p{L}\p{N}\p{M}])?/u, '____')
      : '____';
  });
}

/**
 * Generates a multiple choice question for a specific subtitle cue based on difficulty level formula.
 */
export function generateMultipleChoiceQuestion(
  cue: QuizCue,
  allCues: SubtitleCue[],
  difficulty: DifficultyLevel,
  seed: number = LEGACY_EXERCISE_SEED,
  languageCode?: string,
  layout: 'current' | 'legacy' = 'current',
): MultipleChoiceBlank | null {
  if (!cue || !cue.text.trim()) return null;

  const segmenter = wordSegmenter(languageCode);
  const { words: rawWords, separators } = splitCue(cue.text, segmenter);
  if (rawWords.length === 0) return null;

  // Combine cue index and seed for deterministic per-cue randomization
  const prng = createPRNG(seed + cue.index * 1337);

  // Even 10% can yield multiple targets on a long opening caption.
  const targetCount = cue.singleGapStart && difficulty === 'beginner' ? 1 : getBlankCount(rawWords.length, difficulty);

  // Determine which word indices to blank out
  let selectedIndices: number[] = [];
  if (difficulty === 'expert' || targetCount >= rawWords.length) {
    selectedIndices = Array.from({ length: rawWords.length }, (_, i) => i);
  } else {
    const preferred = cue.preferredIndices ?? [];
    let available = [...preferred];
    if (available.length < targetCount) {
      selectedIndices = available;
      available = rawWords.map((_, i) => i).filter(i => !preferred.includes(i));
    }
    // Adjacent cue indices shift the first PRNG draw by only ~0.01.
    // Use the next draw when there is a choice, preserving old saved layouts.
    if (seed !== LEGACY_EXERCISE_SEED && available.length > targetCount - selectedIndices.length) prng();
    while (selectedIndices.length < targetCount && available.length > 0) {
      const randIdx = Math.floor(prng() * available.length);
      const chosen = available.splice(randIdx, 1)[0];
      selectedIndices.push(chosen);
    }
    // Keep the seeded layout wherever possible, including explicit retry targets.
    if (cue.preferUnique) {
      const keys = rawWords.map(answerKey);
      const counts = new Map<string, number>();
      for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
      const selected = new Set(selectedIndices);
      const candidates = new Set([...preferred, ...keys.keys()]);
      const unique = [...candidates].filter(i => !selected.has(i) && keys[i] && counts.get(keys[i]) === 1);
      selectedIndices = selectedIndices.map(i => counts.get(keys[i]) === 1 ? i : unique.shift() ?? i);
    }
    selectedIndices.sort((a, b) => a - b);
  }

  const allVocab = extractTranscriptVocabulary(allCues, segmenter);
  const items: MultipleChoiceBlankItem[] = [];
  const targetIndicesSet = new Set<number>(selectedIndices);

  for (const wordIdx of selectedIndices) {
    const rawWord = rawWords[wordIdx];
    const targetWord = cleanTargetWord(rawWord);
    const options = [targetWord, ...distractorsFor(targetWord, allVocab, prng, layout === 'legacy')];
    // Fisher-Yates shuffle
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(prng() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }

    items.push({
      wordIndex: wordIdx,
      rawWord,
      targetWord,
      options,
      correctOptionIndex: options.indexOf(targetWord),
    });
  }

  if (items.length === 0) return null;

  // Build masked text
  const maskedWords = promptWords(rawWords, items);
  const maskedText = maskedWords.map((word, i) => separators[i] + word).join('') + separators[rawWords.length];

  const firstItem = items[0];

  return {
    cueId: cue.id,
    originalText: cue.text,
    maskedText,
    words: rawWords,
    separators,
    isPhrase: segmenter !== undefined && rawWords.length === 1,
    targetWord: firstItem.targetWord,
    targetWordIndex: firstItem.wordIndex,
    options: firstItem.options,
    correctOptionIndex: firstItem.correctOptionIndex,
    targetIndices: targetIndicesSet,
    items,
  };
}
