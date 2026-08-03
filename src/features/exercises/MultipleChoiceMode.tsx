import React, { useState, useEffect, useMemo } from 'react';
import type { SubtitleCue } from '../../types/transcript';
import type { DifficultyLevel } from '../../stores/useLearningStore';
import { generateMultipleChoiceQuestion } from './exerciseGenerator';
import { normalizeText } from '../transcripts/subtitleParser';
import { calculateActiveWordIndex } from '../transcripts/WordHighlighter';
import { useLearningStore } from '../../stores/useLearningStore';
import { RotateCcwIcon, CheckIcon, AlertCircleIcon, ArrowRightIcon } from '../../components/icons';

interface MultipleChoiceModeProps {
  currentCue: SubtitleCue | null;
  allCues: SubtitleCue[];
  difficulty: DifficultyLevel;
  seed: number;
  score: number;
  totalAttempts: number;
  correctAnswers: number;
  onAnswerSubmit: (isCorrect: boolean) => void;
  onReplayLine: () => void;
  onNextLine?: () => void;
}

export const MultipleChoiceMode: React.FC<MultipleChoiceModeProps> = ({
  currentCue,
  allCues,
  difficulty,
  seed,
  score,
  totalAttempts,
  correctAnswers,
  onAnswerSubmit,
  onNextLine,
  onReplayLine,
}) => {
  const [disabledOptions, setDisabledOptions] = useState<Set<number>>(new Set());
  const [isAnswered, setIsAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const currentTimeMs = useLearningStore((state) => state.currentTimeMs);

  const question = useMemo(() => {
    if (!currentCue) return null;
    return generateMultipleChoiceQuestion(currentCue, allCues, difficulty, seed);
  }, [currentCue, allCues, difficulty, seed]);

  // Reset local state when current cue changes
  useEffect(() => {
    setDisabledOptions(new Set());
    setIsAnswered(false);
    setIsCorrect(false);
    setAnnouncement('');
  }, [currentCue?.id]);

  const handleSelectOption = (index: number) => {
    if (isAnswered || disabledOptions.has(index) || !question) return;

    const chosen = question.options[index];
    const correct = normalizeText(chosen) === normalizeText(question.targetWord);

    if (correct) {
      setIsAnswered(true);
      setIsCorrect(true);
      setAnnouncement('Correct! You got it right.');
      onAnswerSubmit(true);
    } else {
      setDisabledOptions((prev) => {
        const next = new Set(prev);
        next.add(index);
        return next;
      });
      setAnnouncement('Incorrect. Try another option!');
      onAnswerSubmit(false);
    }
  };

  // Keyboard shortcut listener 1-4
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (!isAnswered && question) {
        if (e.key === '1') handleSelectOption(0);
        if (e.key === '2') handleSelectOption(1);
        if (e.key === '3') handleSelectOption(2);
        if (e.key === '4') handleSelectOption(3);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAnswered, disabledOptions, question]);

  if (!currentCue || !question) {
    return (
      <div className="p-8 text-center bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl space-y-4">
        <p className="text-slate-400">Waiting for a subtitle line to practice...</p>
        <button
          onClick={onReplayLine}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
        >
          <RotateCcwIcon className="w-4 h-4" />
          <span>Replay Line</span>
        </button>
      </div>
    );
  }

  const accuracy = totalAttempts > 0 ? Math.round((correctAnswers / totalAttempts) * 100) : 0;

  // Split cue text into words for progressive karaoke highlighting
  const words = currentCue.text.split(/\s+/).filter(Boolean);
  const activeWordIndex = calculateActiveWordIndex(currentCue, currentTimeMs, words.length);
  const targetNorm = normalizeText(question.targetWord);

  return (
    <div className="w-full space-y-6">
      {/* Screen Reader Live Announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {/* Question Masked Sentence Display Card with Word-by-Word Timing */}
      <div className="p-8 bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center gap-4 min-h-[160px]">
        <div className="flex flex-wrap items-center justify-between w-full text-xs text-slate-400 pb-2 border-b border-slate-800/80 gap-2">
          <span className="flex items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-lg font-bold text-xs capitalize border ${
              difficulty === 'beginner'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : difficulty === 'intermediate'
                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                : difficulty === 'advanced'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            }`}>
              {difficulty} ({question.options.length} choices)
            </span>
            <span className="text-slate-400">Select an option to proceed</span>
          </span>
          <div className="flex items-center gap-3">
            <span className="font-mono">Score: <strong className="text-indigo-400">{score}</strong></span>
            <span className="font-mono">Accuracy: <strong className="text-emerald-400">{accuracy}%</strong></span>
          </div>
        </div>

        <p className="text-xl sm:text-3xl font-extrabold text-slate-100 leading-relaxed tracking-wide">
          {words.map((word, idx) => {
            const isTarget = normalizeText(word) === targetNorm;
            const isActive = idx === activeWordIndex;
            const isSpoken = idx < activeWordIndex;

            if (isTarget) {
              return (
                <React.Fragment key={idx}>
                  <span
                    className={`mx-1 px-3 py-0.5 rounded-lg border font-mono underline underline-offset-4 decoration-2 inline-block transition-all duration-150 ${
                      isAnswered
                        ? isActive
                          ? 'bg-amber-500/30 text-amber-300 border-amber-400 scale-110 shadow-lg decoration-amber-400'
                          : isSpoken
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 decoration-emerald-400'
                          : 'bg-emerald-950 text-emerald-300 border-emerald-500/40 decoration-emerald-400'
                        : isActive
                        ? 'bg-amber-500/30 text-amber-300 border-amber-400 scale-110 shadow-lg ring-2 ring-amber-400/50 animate-pulse decoration-amber-400'
                        : 'bg-indigo-950 text-indigo-300 border-indigo-500/50 decoration-indigo-400'
                    }`}
                  >
                    {isAnswered ? question.targetWord : '____'}
                  </span>
                  {idx < words.length - 1 && ' '}
                </React.Fragment>
              );
            }

            return (
              <React.Fragment key={idx}>
                <span
                  className={
                    isActive
                      ? 'text-amber-300 font-extrabold bg-amber-500/20 px-2 py-0.5 rounded-lg border-b-2 border-amber-400 shadow-md scale-105 inline-block transition-all duration-150'
                      : isSpoken
                      ? 'text-slate-100 font-semibold transition-colors duration-150'
                      : 'text-slate-300 transition-colors duration-150'
                  }
                >
                  {word}
                </span>
                {idx < words.length - 1 && ' '}
              </React.Fragment>
            );
          })}
        </p>

        {disabledOptions.size > 0 && !isAnswered && (
          <p className="text-xs text-red-400 bg-red-950/40 px-3 py-1 rounded-full border border-red-500/20 flex items-center gap-1.5">
            <AlertCircleIcon className="w-3.5 h-3.5" />
            <span>Incorrect option! Try another choice or listen to the line again.</span>
          </p>
        )}

        {!isAnswered && disabledOptions.size === 0 && (
          <p className="text-xs text-indigo-300/80 bg-indigo-950/40 px-3 py-1 rounded-full border border-indigo-500/20">
            Listen as many times as you need, then pick an option below.
          </p>
        )}
      </div>

      {/* 4 Multiple Choice Options Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {question.options.map((option, index) => {
          const isDisabledOption = disabledOptions.has(index);
          const isRight = isAnswered && index === question.correctOptionIndex;

          let optionStyle = 'bg-slate-900/90 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer';

          if (isRight) {
            optionStyle = 'bg-emerald-950/80 border-emerald-500 text-emerald-200 ring-2 ring-emerald-500/40 cursor-default';
          } else if (isDisabledOption) {
            optionStyle = 'bg-red-950/50 border-red-500/50 text-red-300/70 line-through cursor-not-allowed opacity-60';
          } else if (isAnswered) {
            optionStyle = 'bg-slate-900/40 border-slate-800/40 text-slate-600 cursor-default';
          }

          return (
            <button
              key={index}
              onClick={() => handleSelectOption(index)}
              disabled={isAnswered || isDisabledOption}
              className={`flex items-center gap-3 p-4 rounded-2xl border text-left font-semibold text-base transition-all ${optionStyle}`}
            >
              <span className={`flex items-center justify-center w-7 h-7 rounded-xl text-xs font-mono font-bold border ${
                isDisabledOption
                  ? 'bg-red-950/60 border-red-500/40 text-red-400'
                  : isRight
                  ? 'bg-emerald-900/80 border-emerald-500 text-emerald-300'
                  : 'bg-slate-800/80 border-slate-700 text-slate-400'
              }`}>
                {index + 1}
              </span>
              <span className="flex-1">{option}</span>
              {isRight && <CheckIcon className="w-5 h-5 text-emerald-400 shrink-0" />}
              {isDisabledOption && <AlertCircleIcon className="w-5 h-5 text-red-400/80 shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Action Controls: Replay Audio & Next Line */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          onClick={onReplayLine}
          className="px-5 py-3 bg-indigo-600/90 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition shadow-lg cursor-pointer"
          title="Listen to this line again"
        >
          <RotateCcwIcon className="w-4 h-4" />
          <span>Listen to Line Again (R)</span>
        </button>

        {isAnswered && onNextLine && (
          <button
            onClick={onNextLine}
            className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition shadow-lg cursor-pointer animate-in fade-in"
          >
            <span>Next Line</span>
            <ArrowRightIcon className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
