import type { SubtitleCue } from '../../types/transcript';
import type { DifficultyLevel } from '../../stores/useLearningStore';
import { normalizeText } from '../transcripts/subtitleParser';

export interface MultipleChoiceBlankItem {
  wordIndex: number;
  rawWord: string;
  targetWord: string;
  options: string[];
  correctOptionIndex: number;
}

export interface MultipleChoiceBlank {
  cueId: string;
  originalText: string;
  maskedText: string;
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
  const normalized = rawWord.replace(/[’'`]/g, "'");
  const cleaned = normalized.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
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

/**
 * Generates all candidate vocabulary words from all transcript cues, preserving inner apostrophes.
 */
export function extractTranscriptVocabulary(cues: SubtitleCue[]): string[] {
  const vocabSet = new Set<string>();
  for (const cue of cues) {
    const rawWords = cue.text.trim().split(/\s+/).filter(Boolean);
    for (const rawWord of rawWords) {
      const cleaned = cleanTargetWord(rawWord);
      if (cleaned.length > 0) {
        vocabSet.add(cleaned);
      }
    }
  }
  return Array.from(vocabSet);
}

/**
 * Always returns 3 distractors so every question has exactly 4 options.
 */
export function getDistractorCount(): number {
  return 3;
}

/**
 * Generates a multiple choice question for a specific subtitle cue based on difficulty level formula.
 */
export function generateMultipleChoiceQuestion(
  cue: SubtitleCue,
  allCues: SubtitleCue[],
  difficulty: DifficultyLevel,
  seed: number = 12345
): MultipleChoiceBlank | null {
  if (!cue || !cue.text.trim()) return null;

  // Split simply on whitespace
  const rawWords = cue.text.trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return null;

  // Combine cue index and seed for deterministic per-cue randomization
  const prng = createPRNG(seed + cue.index * 1337);

  // Calculate blank count
  const targetCount = getBlankCount(rawWords.length, difficulty);

  // Determine which word indices to blank out
  let selectedIndices: number[] = [];
  if (difficulty === 'expert' || targetCount >= rawWords.length) {
    selectedIndices = Array.from({ length: rawWords.length }, (_, i) => i);
  } else {
    const available = Array.from({ length: rawWords.length }, (_, i) => i);
    while (selectedIndices.length < targetCount && available.length > 0) {
      const randIdx = Math.floor(prng() * available.length);
      const chosen = available.splice(randIdx, 1)[0];
      selectedIndices.push(chosen);
    }
    selectedIndices.sort((a, b) => a - b);
  }

  const allVocab = extractTranscriptVocabulary(allCues);
  const fallbackDistractors = [
    "don't", "it's", "I'm", "we're", "can't", "you're", "that's", "they're", "there's", "won't",
    "were", "with", "from", "have", "more", "this", "that", "know", "love", "time",
    "make", "good", "just", "look", "think", "come", "where", "people", "sound", "light"
  ];

  const items: MultipleChoiceBlankItem[] = [];
  const targetIndicesSet = new Set<number>(selectedIndices);

  for (const wordIdx of selectedIndices) {
    const rawWord = rawWords[wordIdx];
    const targetWord = cleanTargetWord(rawWord);
    const normTarget = normalizeText(targetWord);

    const eligibleDistractors = allVocab.filter(
      (w) => normalizeText(w) !== normTarget && Math.abs(w.length - normTarget.length) <= 4
    );

    const pool = [...eligibleDistractors, ...fallbackDistractors].filter(
      (w, idx, self) => self.indexOf(w) === idx && normalizeText(w) !== normTarget
    );

    // Pick 3 distractors -> total 4 options
    const distractors: string[] = [];
    while (distractors.length < 3 && pool.length > 0) {
      const randIdx = Math.floor(prng() * pool.length);
      const chosen = pool.splice(randIdx, 1)[0];
      distractors.push(chosen);
    }

    const options = [targetWord, ...distractors];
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
  const maskedWords = [...rawWords];
  for (const idx of selectedIndices) {
    maskedWords[idx] = '____';
  }
  const maskedText = maskedWords.join(' ');

  const firstItem = items[0];

  return {
    cueId: cue.id,
    originalText: cue.text,
    maskedText,
    targetWord: firstItem.targetWord,
    targetWordIndex: firstItem.wordIndex,
    options: firstItem.options,
    correctOptionIndex: firstItem.correctOptionIndex,
    targetIndices: targetIndicesSet,
    items,
  };
}
