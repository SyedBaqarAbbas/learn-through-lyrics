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
 * Generates a multiple choice question for a specific subtitle cue.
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
    // Ignore punctuation, spaces, or single-letter words at beginner level
    if (norm.length > 0 && !(difficulty === 'beginner' && norm.length <= 2)) {
      wordTokenIndices.push(i);
    }
  }

  if (wordTokenIndices.length === 0) return null;

  // Pick target word index deterministically
  const selectedTokenIdxIdx = Math.floor(prng() * wordTokenIndices.length);
  const targetTokenIdx = wordTokenIndices[selectedTokenIdxIdx];
  const targetRaw = rawTokens[targetTokenIdx];
  const targetWord = targetRaw.replace(/[^\p{L}\p{N}']/gu, '');

  if (!targetWord) return null;

  // Build masked text
  const maskedTokens = [...rawTokens];
  maskedTokens[targetTokenIdx] = '____';
  const maskedText = maskedTokens.join('');

  // Collect distractors from transcript
  const allVocab = extractTranscriptVocabulary(allCues);
  const normTarget = normalizeText(targetWord);

  const eligibleDistractors = allVocab.filter(
    (w) => normalizeText(w) !== normTarget && Math.abs(w.length - normTarget.length) <= 4
  );

  // Fallback distractors if transcript vocab is small
  const fallbackDistractors = ['the', 'with', 'from', 'have', 'more', 'this', 'that', 'know', 'love', 'time'];
  const pool = [...eligibleDistractors, ...fallbackDistractors].filter(
    (w, idx, self) => self.indexOf(w) === idx && normalizeText(w) !== normTarget
  );

  // Pick 3 distractors
  const distractors: string[] = [];
  while (distractors.length < 3 && pool.length > 0) {
    const randIdx = Math.floor(prng() * pool.length);
    const chosen = pool.splice(randIdx, 1)[0];
    distractors.push(chosen);
  }

  // Combine target and distractors and shuffle
  const options = [targetWord, ...distractors];
  // Fisher-Yates shuffle with PRNG
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  const correctOptionIndex = options.indexOf(targetWord);

  return {
    cueId: cue.id,
    originalText: cue.text,
    maskedText,
    targetWord,
    targetWordIndex: targetTokenIdx,
    options,
    correctOptionIndex,
  };
}
