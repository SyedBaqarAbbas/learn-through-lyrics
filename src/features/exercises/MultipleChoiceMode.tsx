import type { AnswerMethod } from './scoring';
import React, { useState, useEffect, useEffectEvent, useMemo } from 'react';
import type { SubtitleCue } from '../../types/transcript';
import type { DifficultyLevel } from '../../stores/useLearningStore';
import { generateMultipleChoiceQuestion, promptWords, type MultipleChoiceBlank } from './exerciseGenerator';
import { normalizeText } from '../transcripts/subtitleParser';
import { calculateActiveWordIndex } from '../transcripts/WordHighlighter';
import { useLearningStore } from '../../stores/useLearningStore';
import { RotateCcwIcon, AlertCircleIcon, ArrowRightIcon } from '../../components/icons';
import { TypingMode } from './TypingMode';
import { QuizStart } from './QuizStart';
import { QuizScore } from './QuizScore';
import { GameCompletionSummary } from './GameCompletionSummary';

const readingRetry = 'Incorrect option! Reread the words around the blank and try another choice.';

interface MultipleChoiceModeProps {
  inputRef?: React.RefObject<HTMLInputElement | null>;
  firstPlay?: boolean;
  preparedQuestion?: MultipleChoiceBlank;
  currentCue: SubtitleCue | null;
  allCues: SubtitleCue[];
  languageCode?: string;
  difficulty: DifficultyLevel;
  seed: number;
  score: number;
  totalAttempts: number;
  correctAnswers: number;
  shortcutsDisabled?: boolean;
  onAnswerSubmit: (isCorrect: boolean, method: AnswerMethod) => void;
  textOnly?: boolean;
  onReplayLine: () => void;
  onNextLine?: () => void;
  onReplayPhrase?: (cue: SubtitleCue) => void;
  onRestartGame?: () => void;
  onSwitchMode?: (mode: 'watch' | 'karaoke') => void;
}

export const MultipleChoiceMode: React.FC<MultipleChoiceModeProps> = (props) => {
  const {
    firstPlay,
    preparedQuestion,
    currentCue,
    allCues,
    languageCode,
    difficulty,
    seed,
    score,
    totalAttempts,
    correctAnswers,
    shortcutsDisabled = false,
    onAnswerSubmit,
    onNextLine,
    textOnly,
    onReplayLine,
    onReplayPhrase,
    onRestartGame,
    onSwitchMode,
  } = props;
  const partialAnswer = useLearningStore((state) => state.partialAnswer);
  const setPartialAnswer = useLearningStore((state) => state.setPartialAnswer);
  const [announcement, setAnnouncement] = useState('');

  const currentTimeMs = useLearningStore((state) => state.currentTimeMs);
  const completedCueIds = useLearningStore((state) => state.completedCueIds);

  const question = useMemo(() => {
    if (!currentCue) return null;
    if (preparedQuestion?.cueId === currentCue.id) return preparedQuestion;
    return generateMultipleChoiceQuestion(currentCue, allCues, difficulty, seed, languageCode);
  }, [currentCue, allCues, difficulty, seed, languageCode, preparedQuestion]);

  const isAnswered = !!currentCue && completedCueIds.has(currentCue.id);
  const isGameComplete = allCues.length > 0 && completedCueIds.size >= allCues.length;

  const partial = partialAnswer && partialAnswer.cueId === currentCue?.id && question?.items[partialAnswer.activeBlankIndex]
    ? partialAnswer : null;
  const activeBlankIndex = isAnswered && question ? question.items.length - 1 : partial?.activeBlankIndex ?? 0;
  const activeItem = question?.items[activeBlankIndex];
  const needsRecall = activeItem && activeItem.options.length < 2;
  const disabledOptions = new Set(partial?.disabledOptions);
  // Never block the answer if a project came from a backup with different choices.
  if (activeItem) disabledOptions.delete(activeItem.correctOptionIndex);

  useEffect(() => {
    setAnnouncement('');
  }, [currentCue?.id, difficulty, isGameComplete]);

  const handleSelectOption = (index: number) => {
    if (needsRecall || isAnswered || disabledOptions.has(index) || !question || !activeItem || !currentCue) return;

    const chosen = activeItem.options[index];
    const correct = normalizeText(chosen) === normalizeText(activeItem.targetWord);

    if (correct) {
      if (activeBlankIndex + 1 < question.items.length) {
        useLearningStore.getState().recordCorrectBlank('multiple-choice');
        setPartialAnswer({ cueId: currentCue.id, activeBlankIndex: activeBlankIndex + 1, disabledOptions: [] });
        setAnnouncement(`Correct! Solve blank ${activeBlankIndex + 2} of ${question.items.length}.`);
      } else {
        setAnnouncement('Correct! You completed the sentence.');
        onAnswerSubmit(true, 'multiple-choice');
      }
    } else {
      useLearningStore.getState().recordMistake(activeItem.targetWord, currentCue.text, chosen);
      setPartialAnswer({ ...partial, cueId: currentCue.id, activeBlankIndex, disabledOptions: [...disabledOptions, index] });
      setAnnouncement(textOnly ? readingRetry : 'Incorrect option! Try another choice.');
      onAnswerSubmit(false, 'multiple-choice');
    }
  };

  // An automatic pause changes the submit callback even when the blank stays the same.
  const handleNumberKey = useEffectEvent((event: KeyboardEvent) => {
    if (shortcutsDisabled || isGameComplete || !activeItem || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)) return;
    const num = Number(event.key);
    if (num >= 1 && num <= activeItem.options.length) handleSelectOption(num - 1);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleNumberKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  if (isGameComplete) {
    return (
      <GameCompletionSummary
        textOnly={textOnly}
        totalCues={allCues.length}
        allCues={allCues}
        onReplayPhrase={onReplayPhrase}
        onRestartGame={() => {
          if (onRestartGame) {
            onRestartGame();
          } else {
            useLearningStore.getState().resetProgress();
          }
        }}
        onSwitchMode={onSwitchMode}
      />
    );
  }

  if (!currentCue || !question || !activeItem) {
    return (
      <div className="p-8 text-center bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl">
        <QuizStart available={!textOnly && !currentCue && allCues.length > 0} onPlay={onReplayLine} />
      </div>
    );
  }

  if (needsRecall && !isAnswered) {
    return <TypingMode recall {...props} preparedQuestion={question} />;
  }

  const displayedWords = promptWords(question.words, isAnswered ? [] : question.items.slice(activeBlankIndex));
  const { words, separators } = question;
  const opensSentence = activeItem.wordIndex === 0 ||
    /[.!?。！？][\p{Pe}\p{Pf}"']*$/u.test(words[activeItem.wordIndex - 1]);
  const activeWordIndex = textOnly ? -1 : calculateActiveWordIndex(currentCue, currentTimeMs, words.length);

  return (
    <div className="w-full space-y-3">
      {/* Accessibility Announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {/* Question Sentence Card */}
      <div className="question p-4 sm:p-5 bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center gap-3">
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
              {difficulty} ({question.items.length} {question.items.length === 1 ? 'blank' : 'blanks'})
            </span>
            <span className="text-slate-400">
              {isAnswered
                ? onNextLine ? 'Choose Next Line to continue' : 'Question complete'
                : question.items.length > 1
                ? `Blank ${activeBlankIndex + 1} of ${question.items.length}`
                : question.isPhrase ? 'Select the whole phrase' : 'Select an option to proceed'}
            </span>
          </span>
          <QuizScore score={score} correctAnswers={correctAnswers} totalAttempts={totalAttempts} />
        </div>

        {/* Masked Sentence with Progressive Karaoke & Multi-Blank Rendering */}
        <p className="question-line whitespace-pre-wrap text-xl sm:text-2xl wrap-anywhere font-extrabold text-slate-100 leading-relaxed tracking-wide">
          {separators[0]}
          {displayedWords.map((word, idx) => {
            const isTarget = question.targetIndices.has(idx);
            const isSolved = isAnswered || idx < activeItem.wordIndex;
            const isActiveBlank = activeItem.wordIndex === idx;
            const isActivePlaying = idx === activeWordIndex;

            if (isTarget) {
              return (
                <React.Fragment key={idx}>
                  <span
                    className={`mx-1 px-3 py-0.5 rounded-lg border font-mono underline underline-offset-4 decoration-2 inline-block transition-all duration-150 ${
                      isSolved
                        ? isActivePlaying
                          ? 'bg-amber-500/30 text-amber-300 border-amber-400 scale-110 shadow-lg decoration-amber-400'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 decoration-emerald-400'
                        : isActiveBlank
                        ? isActivePlaying
                          ? 'bg-amber-500/30 text-amber-300 border-amber-400 scale-110 shadow-lg ring-2 ring-amber-400/50 animate-pulse decoration-amber-400'
                          : 'bg-indigo-950 text-indigo-300 border-indigo-500/50 decoration-indigo-400'
                        : 'bg-slate-950/60 text-slate-500 border-slate-800 decoration-slate-700'
                    }`}
                  >
                    {word}
                  </span>
                  {separators[idx + 1]}
                </React.Fragment>
              );
            }

            return (
              <React.Fragment key={idx}>
                <span
                  className={
                    isActivePlaying
                      ? 'text-amber-300 font-extrabold bg-amber-500/20 px-2 py-0.5 rounded-lg border-b-2 border-amber-400 shadow-md scale-105 inline-block transition-all duration-150'
                      : idx < activeWordIndex
                      ? 'text-slate-100 font-semibold transition-colors duration-150'
                      : 'text-slate-300 transition-colors duration-150'
                  }
                >
                  {word}
                </span>
                {separators[idx + 1]}
              </React.Fragment>
            );
          })}
        </p>

        {disabledOptions.size > 0 && !isAnswered && (
          <p className="text-xs text-red-400 bg-red-950/40 px-3 py-1 rounded-full border border-red-500/20 flex items-center gap-1.5">
            <AlertCircleIcon className="w-3.5 h-3.5" />
            <span>{textOnly ? readingRetry : 'Incorrect option! Try another choice or listen to the line again.'}</span>
          </p>
        )}

        {!isAnswered && disabledOptions.size === 0 && (
          <p className="text-xs text-indigo-300/80 bg-indigo-950/40 px-3 py-1 rounded-full border border-indigo-500/20">
            {textOnly
              ? 'Read the sentence and use the context to choose what fits the blank.'
              : 'Listen as many times as you need, then pick an option below.'}
          </p>
        )}
      </div>

      {/* Multiple Choice Options Grid */}
      <div className="answers-grid grid grid-cols-2 gap-2 sm:gap-3">
        {!needsRecall && activeItem.options.map((option, index) => {
          const isDisabledOption = disabledOptions.has(index);
          // Match sentence casing for display only. Keep original words for review and scoring.
          let label = option;
          if (opensSentence) {
            label = option.toLowerCase();
            if (/^[\p{Lu}\p{Lt}]/u.test(activeItem.targetWord)) {
              label = label.replace(/^./u, letter => letter.toUpperCase());
            }
          }

          let optionStyle = 'bg-slate-900/90 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer';

          if (isDisabledOption) {
            optionStyle = 'bg-red-950/50 border-red-500/50 text-red-300/70 line-through cursor-not-allowed opacity-60';
          } else if (isAnswered) {
            optionStyle = 'bg-slate-900/40 border-slate-800/40 text-slate-600 cursor-default';
          }

          return (
            <button
              key={index}
              onClick={() => handleSelectOption(index)}
              disabled={isAnswered || isDisabledOption}
              className={`flex items-center min-w-0 gap-2 p-2.5 sm:p-3 rounded-2xl border text-left font-semibold text-base transition-all ${optionStyle}`}
            >
              <span className={`flex items-center justify-center shrink-0 w-7 h-7 rounded-xl text-xs font-mono font-bold border ${
                isDisabledOption
                  ? 'bg-red-950/60 border-red-500/40 text-red-400'
                  : 'bg-slate-800/80 border-slate-700 text-slate-400'
              }`}>
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
              {isDisabledOption && <AlertCircleIcon className="w-5 h-5 text-red-400/80 shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Action Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        {textOnly ? null : firstPlay ? <QuizStart available onPlay={onReplayLine} /> : (
          <button
            onClick={onReplayLine}
            className="disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 bg-indigo-600/90 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition shadow-lg cursor-pointer"
            title="Listen to this line again"
          >
            <RotateCcwIcon className="w-4 h-4" />
            <span>Replay Line (R)</span>
          </button>
        )}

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
