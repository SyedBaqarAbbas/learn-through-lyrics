import React, { useState, useEffect, useRef } from 'react';
import type { SubtitleCue } from '../../types/transcript';
import type { DifficultyLevel } from '../../stores/useLearningStore';
import { generateMultipleChoiceQuestion } from './exerciseGenerator';
import { normalizeText } from '../transcripts/subtitleParser';
import { RotateCcwIcon, CheckIcon, AlertCircleIcon, ArrowRightIcon } from '../../components/icons';

interface TypingModeProps {
  currentCue: SubtitleCue | null;
  allCues: SubtitleCue[];
  difficulty: DifficultyLevel;
  seed: number;
  score: number;
  totalAttempts: number;
  correctAnswers: number;
  onAnswerSubmit: (isCorrect: boolean) => void;
  onReplayLine: () => void;
}

export const TypingMode: React.FC<TypingModeProps> = ({
  currentCue,
  allCues,
  difficulty,
  seed,
  score,
  totalAttempts,
  correctAnswers,
  onAnswerSubmit,
  onReplayLine,
}) => {
  const [typedInput, setTypedInput] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [showReveal, setShowReveal] = useState(false);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const question = React.useMemo(() => {
    if (!currentCue) return null;
    return generateMultipleChoiceQuestion(currentCue, allCues, difficulty, seed);
  }, [currentCue, allCues, difficulty, seed]);

  // Reset state when cue changes & auto-focus input
  useEffect(() => {
    setTypedInput('');
    setAttempts(0);
    setShowHint(difficulty === 'beginner');
    setShowReveal(false);
    setIsAnswered(false);
    setIsCorrect(false);
    setAnnouncement('');
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [currentCue?.id, difficulty]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnswered || !question || !typedInput.trim()) return;

    const normTyped = normalizeText(typedInput);
    const normTarget = normalizeText(question.targetWord);
    const correct = normTyped === normTarget;

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    if (correct) {
      setIsAnswered(true);
      setIsCorrect(true);
      setAnnouncement('Correct answer! Resume video.');
      onAnswerSubmit(true);
    } else {
      if (difficulty !== 'expert') {
        setShowHint(true);
      }
      setAnnouncement(`Incorrect attempt. Hint available.`);
      if (nextAttempts >= 2 && difficulty !== 'expert') {
        setShowReveal(true);
      }
      onAnswerSubmit(false);
    }
  };

  if (!currentCue || !question) {
    return (
      <div className="p-8 text-center bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl space-y-4">
        <p className="text-slate-400">Waiting for a subtitle line to practice typing...</p>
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
  const targetWord = question.targetWord;

  return (
    <div className="w-full space-y-3">
      {/* Accessibility Announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {/* Sentence Box */}
      <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center gap-3">
        <div className="flex flex-wrap items-center justify-between w-full text-xs text-slate-400 pb-2 border-b border-slate-800/80 gap-2">
          <span className="flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-lg font-bold text-xs capitalize border ${
              difficulty === 'beginner'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : difficulty === 'intermediate'
                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                : difficulty === 'advanced'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            }`}>
              {difficulty} mode
            </span>
            <span className="text-slate-400">Type the missing word</span>
          </span>
          <div className="flex items-center gap-3">
            <span className="font-mono">Score: <strong className="text-indigo-400">{score}</strong></span>
            <span className="font-mono">Accuracy: <strong className="text-emerald-400">{accuracy}%</strong></span>
          </div>
        </div>

        <p className="w-full wrap-anywhere text-xl sm:text-2xl font-extrabold text-slate-100 leading-relaxed tracking-wide">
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
                  {isAnswered ? targetWord : '____'}
                </span>
              )}
            </React.Fragment>
          ))}
        </p>
      </div>

      {/* Typing Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex items-center gap-2 p-2 bg-slate-900 border border-slate-800 rounded-2xl focus-within:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-xl">
          <input
            ref={inputRef}
            type="text"
            value={typedInput}
            onChange={(e) => setTypedInput(e.target.value)}
            disabled={isAnswered}
            placeholder="Type your answer here"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-base sm:text-lg font-medium text-slate-100 placeholder-slate-500 focus:outline-none"
            aria-label="Type missing word"
          />
          <button
            type="submit"
            disabled={isAnswered || !typedInput.trim()}
            className="shrink-0 px-3 sm:px-5 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold rounded-xl inline-flex items-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Submit</span>
            <ArrowRightIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback / Hints */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {showHint && !isAnswered && (
              <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded-xl flex items-center gap-2">
                <AlertCircleIcon className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Hint:</strong> Starts with &apos;<strong>{targetWord[0]}</strong>&apos; ({targetWord.length} letters)
                </span>
              </div>
            )}

            {isAnswered && isCorrect && (
              <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-xl flex items-center gap-2 font-semibold">
                <CheckIcon className="w-4 h-4 shrink-0" />
                <span>Excellent! Correct answer.</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showReveal && !isAnswered && (
              <button
                type="button"
                onClick={() => {
                  setTypedInput(targetWord);
                  setIsAnswered(true);
                  setIsCorrect(false);
                  onAnswerSubmit(false);
                }}
                className="text-xs text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
              >
                Reveal Answer
              </button>
            )}

            <button
              type="button"
              onClick={onReplayLine}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer font-medium"
            >
              <RotateCcwIcon className="w-3.5 h-3.5" />
              <span>Replay Audio (R)</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
