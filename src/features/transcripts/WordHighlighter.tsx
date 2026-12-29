import { cueSplitter } from './wordBoundaries';
import { useLearningStore } from '../../stores/useLearningStore';
import { WordMeaning } from './WordMeaning';
import React from 'react';
import type { SubtitleCue } from '../../types/transcript';

interface WordHighlighterProps {
  lookupEnabled?: boolean;
  cue: SubtitleCue;
  currentTimeMs: number;
  className?: string;
  wordClassName?: string;
  spokenWordClassName?: string;
  activeWordClassName?: string;
}

/**
 * Calculates zero-indexed active word according to cue duration divided equally among words.
 * E.g. 4 words across 4 seconds = 1s per word.
 */
export function calculateActiveWordIndex(cue: SubtitleCue, currentTimeMs: number, wordCount: number): number {
  if (wordCount <= 0) return -1;
  if (currentTimeMs < cue.startMs) return -1;
  if (currentTimeMs >= cue.endMs) return wordCount - 1;

  const durationMs = Math.max(1, cue.endMs - cue.startMs);
  const elapsedMs = currentTimeMs - cue.startMs;
  const wordDurationMs = durationMs / wordCount;

  const index = Math.floor(elapsedMs / wordDurationMs);
  return Math.min(wordCount - 1, Math.max(0, index));
}

export const WordHighlighter: React.FC<WordHighlighterProps> = ({
  lookupEnabled = false,
  cue,
  currentTimeMs,
  className = '',
  wordClassName = 'text-slate-400 transition-colors duration-150',
  spokenWordClassName = 'text-slate-100 font-medium transition-colors duration-150',
  activeWordClassName = 'text-amber-300 font-extrabold bg-amber-500/20 px-2 py-0.5 rounded-lg border-b-2 border-amber-400 shadow-md scale-105 inline-block transition-all duration-150',
}) => {
  const language = useLearningStore(state => state.getActiveTrack()?.languageCode);
  const { words, separators, fallback } = React.useMemo(() => cueSplitter(language)(cue.text), [cue.text, language]);
  const activeIndex = calculateActiveWordIndex(cue, currentTimeMs, words.length);

  return (
    <span className={className} style={{ whiteSpace: 'pre-wrap' }}>
      {separators[0]}
      {words.map((word, idx) => {
        const isActive = idx === activeIndex;
        const isSpoken = idx < activeIndex;

        const style = isActive ? 'word-active ' + activeWordClassName
          : isSpoken ? 'word-spoken ' + spokenWordClassName : 'word-upcoming ' + wordClassName;

        return (
          <React.Fragment key={idx}>
            {lookupEnabled && !fallback ? (
              <WordMeaning key={cue.id} word={word} className={style} />
            ) : (
              <span className={style}>{word}</span>
            )}
            {separators[idx + 1]}
          </React.Fragment>
        );
      })}
    </span>
  );
};
