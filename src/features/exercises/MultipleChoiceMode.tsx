import React, { useState, useEffect, useMemo } from 'react';
import type { SubtitleCue } from '../../types/transcript';
import type { DifficultyLevel } from '../../stores/useLearningStore';
import { generateMultipleChoiceQuestion } from './exerciseGenerator';
import { normalizeText } from '../transcripts/subtitleParser';
import { RotateCcwIcon, CheckIcon, AlertCircleIcon, ArrowRightIcon, PlayIcon } from '../../components/icons';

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
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const question = useMemo(() => {
    if (!currentCue) return null;
    return generateMultipleChoiceQuestion(currentCue, allCues, difficulty, seed);
  }, [currentCue, allCues, difficulty, seed]);

  // Reset local state when current cue changes
  useEffect(() => {
    setSelectedOption(null);
    setIsAnswered(false);
    setIsCorrect(false);
    setAnnouncement('');
  }, [currentCue?.id]);

  const handleSelectOption = (index: number) => {
    if (isAnswered || !question) return;

    setSelectedOption(index);
    const chosen = question.options[index];
    const correct = normalizeText(chosen) === normalizeText(question.targetWord);

    setIsAnswered(true);
    setIsCorrect(correct);

    if (correct) {
      setAnnouncement('Correct! You can now continue to the next line.');
    } else {
      setAnnouncement(`Incorrect. The correct word is ${question.targetWord}.`);
    }

    onAnswerSubmit(correct);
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
  }, [isAnswered, question]);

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

  return (
    <div className="w-full space-y-6">
      {/* Screen Reader Live Announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {/* Question Masked Sentence Display Card */}
      <div className="p-8 bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center gap-4 min-h-[160px]">
        <div className="flex flex-wrap items-center justify-between w-full text-xs text-slate-400 pb-2 border-b border-slate-800/80 gap-2">
          <span className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-semibold">Multiple Choice</span>
            <span className="text-slate-400">Select an option to proceed</span>
          </span>
          <div className="flex items-center gap-3">
            <span className="font-mono">Score: <strong className="text-indigo-400">{score}</strong></span>
            <span className="font-mono">Accuracy: <strong className="text-emerald-400">{accuracy}%</strong></span>
          </div>
        </div>

        <p className="text-xl sm:text-3xl font-extrabold text-slate-100 leading-relaxed tracking-wide">
          {question.maskedText.split('____').map((part, i, arr) => (
            <React.Fragment key={i}>
              <span>{part}</span>
              {i < arr.length - 1 && (
                <span className={`mx-1 px-3 py-0.5 rounded-lg border font-mono underline underline-offset-4 decoration-2 ${
                  isAnswered
                    ? isCorrect
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 decoration-emerald-400'
                      : 'bg-red-500/20 text-red-300 border-red-500/50 decoration-red-400'
                    : 'bg-indigo-950 text-indigo-300 border-indigo-500/50 decoration-indigo-400'
                }`}>
                  {isAnswered ? question.targetWord : '____'}
                </span>
              )}
            </React.Fragment>
          ))}
        </p>

        {!isAnswered && (
          <p className="text-xs text-indigo-300/80 bg-indigo-950/40 px-3 py-1 rounded-full border border-indigo-500/20">
            Listen as many times as you need, then pick an option below.
          </p>
        )}
      </div>

      {/* 4 Multiple Choice Options Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {question.options.map((option, index) => {
          const isChosen = selectedOption === index;
          const isRight = index === question.correctOptionIndex;

          let optionStyle = 'bg-slate-900/90 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-slate-700';
          if (isAnswered) {
            if (isRight) {
              optionStyle = 'bg-emerald-950/80 border-emerald-500 text-emerald-200 ring-2 ring-emerald-500/40';
            } else if (isChosen) {
              optionStyle = 'bg-red-950/80 border-red-500 text-red-200';
            } else {
              optionStyle = 'bg-slate-900/40 border-slate-800/40 text-slate-600';
            }
          }

          return (
            <button
              key={index}
              onClick={() => handleSelectOption(index)}
              disabled={isAnswered}
              className={`flex items-center gap-3 p-4 rounded-2xl border text-left font-semibold text-base transition-all cursor-pointer disabled:cursor-default ${optionStyle}`}
            >
              <span className="flex items-center justify-center w-7 h-7 rounded-xl bg-slate-800/80 text-xs font-mono font-bold text-slate-400 border border-slate-700">
                {index + 1}
              </span>
              <span className="flex-1">{option}</span>
              {isAnswered && isRight && <CheckIcon className="w-5 h-5 text-emerald-400 shrink-0" />}
              {isAnswered && isChosen && !isRight && <AlertCircleIcon className="w-5 h-5 text-red-400 shrink-0" />}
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
