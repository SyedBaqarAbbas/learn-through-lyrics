import type { SubtitleCue } from '../../types/transcript';
import type { DifficultyLevel } from '../../stores/useLearningStore';
import { normalizeText } from '../transcripts/subtitleParser';

export interface MultipleChoiceBlank {
  cueId: string;
  originalText: string;
  maskedText: string;
  targetWord: string;
  targetWordIndex: number;
  options: string[];
  correctOptionIndex: number;
}

/**
 * Deterministic PRNG based on a integer seed.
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
 * Generates all candidate vocabulary words from all transcript cues.
 */
export function extractTranscriptVocabulary(cues: SubtitleCue[]): string[] {
  const vocabSet = new Set<string>();
  for (const cue of cues) {
    const normalized = normalizeText(cue.text);
    const words = normalized.split(/\s+/).filter((w) => w.length > 1);
    for (const word of words) {
      vocabSet.add(word);
    }
  }
  return Array.from(vocabSet);
}

/**
 * Gets distractor count based on difficulty level.
 */
export function getDistractorCount(difficulty: DifficultyLevel): number {
  switch (difficulty) {
    case 'beginner':
      return 1; // 2 options total (1 correct + 1 distractor)
    case 'intermediate':
      return 3; // 4 options total (1 correct + 3 distractors)
    case 'advanced':
    case 'expert':
      return 5; // 6 options total (1 correct + 5 distractors)
    default:
      return 3;
  }
}

export function getBlankCount(wordCount: number, difficulty: DifficultyLevel): number {
  if (wordCount <= 0) return 0;
  const pct = getBlankPercentage(difficulty);
  return Math.max(1, Math.floor(wordCount * pct));
}

export interface MultipleChoiceBlankItem {
  wordIndex: number;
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
 * Generates a multiple choice question for a specific subtitle cue based on difficulty level formula.
 */
export function generateMultipleChoiceQuestion(
  cue: SubtitleCue,
  allCues: SubtitleCue[],
  difficulty: DifficultyLevel,
  seed: number = 12345
): MultipleChoiceBlank | null {
  if (!cue || !cue.text.trim()) return null;

  // Combine cue index and seed for deterministic per-cue randomization
  const prng = createPRNG(seed + cue.index * 1337);

  const rawTokens = cue.text.split(/(\s+|[^\p{L}\p{N}]+)/gu).filter(Boolean);
  
  // Find eligible word tokens
  const wordTokenIndices: number[] = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i];
    const norm = normalizeText(token);
    if (norm.length > 0) {
      wordTokenIndices.push(i);
    }
  }

  if (wordTokenIndices.length === 0) return null;

  // Calculate target blank count using formula: max(floor(len(words) * percentage), 1)
  const targetCount = getBlankCount(wordTokenIndices.length, difficulty);

  // Pick target word indices deterministically
  const candidateIndices = [...wordTokenIndices];
  const selectedTokenIndices: number[] = [];

  while (selectedTokenIndices.length < targetCount && candidateIndices.length > 0) {
    const randIdx = Math.floor(prng() * candidateIndices.length);
    const chosenTokenIdx = candidateIndices.splice(randIdx, 1)[0];
    selectedTokenIndices.push(chosenTokenIdx);
  }

  // Sort selected token indices in sentence order
  selectedTokenIndices.sort((a, b) => a - b);

  const allVocab = extractTranscriptVocabulary(allCues);
  const targetDistractorCount = getDistractorCount(difficulty);
  const fallbackDistractors = [
    'the', 'with', 'from', 'have', 'more', 'this', 'that', 'know', 'love', 'time',
    'make', 'good', 'just', 'look', 'think', 'come', 'where', 'people', 'sound', 'light'
  ];

  const items: MultipleChoiceBlankItem[] = [];
  const targetIndicesSet = new Set<number>();

  for (const tokenIdx of selectedTokenIndices) {
    targetIndicesSet.add(tokenIdx);
    const targetRaw = rawTokens[tokenIdx];
    const targetWord = targetRaw.replace(/[^\p{L}\p{N}']/gu, '');
    if (!targetWord) continue;

    const normTarget = normalizeText(targetWord);
    const eligibleDistractors = allVocab.filter(
      (w) => normalizeText(w) !== normTarget && Math.abs(w.length - normTarget.length) <= (difficulty === 'expert' ? 2 : 4)
    );

    const pool = [...eligibleDistractors, ...fallbackDistractors].filter(
      (w, idx, self) => self.indexOf(w) === idx && normalizeText(w) !== normTarget
    );

    const distractors: string[] = [];
    while (distractors.length < targetDistractorCount && pool.length > 0) {
      const randIdx = Math.floor(prng() * pool.length);
      const chosen = pool.splice(randIdx, 1)[0];
      distractors.push(chosen);
    }

    const options = [targetWord, ...distractors];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(prng() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }

    items.push({
      wordIndex: tokenIdx,
      targetWord,
      options,
      correctOptionIndex: options.indexOf(targetWord),
    });
  }

  if (items.length === 0) return null;

  // Build masked text representation
  const maskedTokens = [...rawTokens];
  for (const idx of selectedTokenIndices) {
    maskedTokens[idx] = '____';
  }
  const maskedText = maskedTokens.join('');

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
