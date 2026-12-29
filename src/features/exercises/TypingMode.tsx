import type { AnswerMethod } from './scoring';
import React, { useEffect, useRef } from 'react';
import type { SubtitleCue } from '../../types/transcript';
import { useLearningStore, type DifficultyLevel } from '../../stores/useLearningStore';
import { focusedMobileMode } from './modeFocus';
import { QuizStart } from './QuizStart';
import { QuizScore } from './QuizScore';
import { GameCompletionSummary } from './GameCompletionSummary';
import { generateMultipleChoiceQuestion, promptWords, type MultipleChoiceBlank } from './exerciseGenerator';
import { normalizeText } from '../transcripts/subtitleParser';
import { RotateCcwIcon, CheckIcon, AlertCircleIcon, ArrowRightIcon } from '../../components/icons';

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

function splitCharacters(word: string) {
  return graphemes
    ? Array.from(graphemes.segment(word), part => part.segment)
    : Array.from(word);
}

// Used only after exact grading. Allow one substitution in longer words,
// or any number of differences confined to combining marks.
function spellingMissIndex(target: string, guess: string) {
  const expected = splitCharacters(target);
  const entered = splitCharacters(guess);
  if (expected.length !== entered.length) return -1;

  const first = expected.findIndex((letter, i) => letter !== entered[i]);
  if (first < 0) return -1;
  const withoutMarks = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '');
  if (withoutMarks(target) === withoutMarks(guess)) return first;
  return expected.length >= 3 && expected.every((letter, i) => i === first || letter === entered[i])
    ? first : -1;
}

interface TypingModeProps {
  recall?: boolean;
  firstPlay?: boolean;
  preparedQuestion?: MultipleChoiceBlank;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  currentCue: SubtitleCue | null;
  allCues: SubtitleCue[];
  languageCode?: string;
  difficulty: DifficultyLevel;
  seed: number;
  score: number;
  totalAttempts: number;
  correctAnswers: number;
  onAnswerSubmit: (isCorrect: boolean, method: AnswerMethod) => void;
  textOnly?: boolean;
  onNextQuestion?: () => void;
  onReplayLine: () => void;
  onReplayPhrase?: (cue: SubtitleCue) => void;
  onRestartGame?: () => void;
  onSwitchMode?: (mode: 'watch' | 'karaoke') => void;
}

export const TypingMode: React.FC<TypingModeProps> = ({
  recall,
  firstPlay,
  preparedQuestion,
  inputRef: externalInputRef,
  currentCue,
  allCues,
  languageCode,
  difficulty,
  seed,
  score,
  totalAttempts,
  correctAnswers,
  onAnswerSubmit,
  textOnly,
  onNextQuestion,
  onReplayLine,
  onReplayPhrase,
  onRestartGame,
  onSwitchMode,
}) => {
  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? localInputRef;
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const gapRef = useRef<HTMLSpanElement>(null);
  const completedCueIds = useLearningStore(state => state.completedCueIds);
  const partialAnswer = useLearningStore(state => state.partialAnswer);
  const question = React.useMemo(() => {
    if (!currentCue) return null;
    if (preparedQuestion?.cueId === currentCue.id) return preparedQuestion;
    return generateMultipleChoiceQuestion(currentCue, allCues, difficulty, seed, languageCode);
  }, [currentCue, allCues, difficulty, seed, languageCode, preparedQuestion]);

  // Both quiz modes use the same ordered blanks and completion record.
  const isAnswered = !!currentCue && completedCueIds.has(currentCue.id);
  const partial = partialAnswer && partialAnswer.cueId === currentCue?.id && question?.items[partialAnswer.activeBlankIndex]
    ? partialAnswer : null;
  const activeBlankIndex = partial?.activeBlankIndex ?? 0;
  const typedInput = isAnswered ? '' : partial?.draft ?? '';
  const attempts = partial?.typingAttempts ?? 0;
  const revealed = !recall && partial?.revealed;
  const [previewCueId, setPreviewCueId] = React.useState<string | null>(null);
  const canPreview = !isAnswered && activeBlankIndex === 0 && !attempts && !partial?.disabledOptions.length;
  const previewing = canPreview && previewCueId === currentCue?.id;
  const activeItem = question?.items[activeBlankIndex];
  const characters = splitCharacters(activeItem?.targetWord ?? '');
  const canHint = !recall || characters.length > 1;
  const beginnerHint = !recall && !isAnswered && difficulty === 'beginner';
  const showHint = (beginnerHint && partial?.hinted) ||
    (canHint && !isAnswered && difficulty !== 'expert' && attempts > 0);

  useEffect(() => {
    if (!currentCue || !activeItem) return;
    if (beginnerHint && !partial) {
      // Keep the current question open across mode switches without counting help.
      useLearningStore.getState().setPartialAnswer({
        cueId: currentCue.id, activeBlankIndex, disabledOptions: [],
      });
    } else if (showHint && partial && !partial.hinted) {
      useLearningStore.getState().setPartialAnswer({ ...partial, hinted: true, clue: 'automatic' });
    }
  }, [beginnerHint, showHint, currentCue, activeItem, activeBlankIndex, partial]);

  useEffect(() => {
    if (focusedMobileMode()) return;
    if (isAnswered) nextButtonRef.current?.focus();
    else inputRef.current?.focus();
  }, [currentCue?.id, difficulty, activeBlankIndex, isAnswered, inputRef, previewing]);

  useEffect(() => {
    const form = formRef.current;
    const gap = gapRef.current;
    if (!form || !gap || isAnswered) return;

    const viewport = window.visualViewport;
    const keepAnswerVisible = (event?: Event) => {
      if (event && !form.contains(document.activeElement)) return;
      const sentence = gap.parentElement!;
      const bounds = sentence.getBoundingClientRect();
      const word = gap.getBoundingClientRect();
      if (word.top < bounds.top) sentence.scrollTop += word.top - bounds.top;
      else if (word.bottom > bounds.bottom) sentence.scrollTop += word.bottom - bounds.bottom;

      if (focusedMobileMode()) return;
      const overlay = form.closest<HTMLElement>('[data-focus-mode="true"]');
      const header = overlay ? null : document.querySelector('header');
      const offset = viewport?.offsetTop ?? 0;
      const top = Math.max(offset, header?.getBoundingClientRect().bottom ?? 0) + 8;
      const bottom = offset + (viewport?.height ?? window.innerHeight) - 8;
      const answer = form.getBoundingClientRect();
      if (!answer.height) return;

      // Include the gap and feedback when they fit. On very short screens
      // keep the input and Submit row in reach first.
      const gapTop = gap.getBoundingClientRect().top;
      const start = answer.bottom - gapTop <= bottom - top ? gapTop : answer.top;
      const delta = Math.min(start - top, Math.max(0, answer.bottom - bottom));
      if (delta) (overlay ?? window).scrollBy(0, delta);
    };
    keepAnswerVisible();
    window.addEventListener('resize', keepAnswerVisible);
    viewport?.addEventListener('resize', keepAnswerVisible);
    return () => {
      window.removeEventListener('resize', keepAnswerVisible);
      viewport?.removeEventListener('resize', keepAnswerVisible);
    };
  }, [currentCue?.id, activeBlankIndex, isAnswered, attempts, revealed, firstPlay, previewing]);

  if (allCues.length > 0 && completedCueIds.size >= allCues.length) {
    return (
      <GameCompletionSummary
        textOnly={textOnly}
        totalCues={allCues.length}
        allCues={allCues}
        onReplayPhrase={onReplayPhrase}
        onRestartGame={onRestartGame ?? useLearningStore.getState().resetProgress}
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

  if (previewing) {
    return (
      <section aria-label="Line preview" className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 text-center">
        <h3 className="font-semibold text-indigo-300">Unscored preview</h3>
        <p className="max-h-40 overflow-y-auto wrap-anywhere text-xl font-bold text-slate-100">{currentCue.text}</p>
        <p className="text-sm text-slate-300">Use the original words when you return. This line counts as assisted.</p>
        <button
          type="button"
          autoFocus
          onClick={() => setPreviewCueId(null)}
          className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-500 cursor-pointer"
        >
          Back to Typing
        </button>
      </section>
    );
  }

  const displayedWords = promptWords(question.words, isAnswered ? [] : question.items.slice(activeBlankIndex));
  const { targetWord } = activeItem;
  const spellingMiss = difficulty === 'expert' ? partial?.spellingMiss : undefined;
  const hintLetter = canHint && spellingMiss && spellingMiss.count >= 3
    ? splitCharacters(normalizeText(targetWord))[spellingMiss.index] : undefined;
  const prompt = question.isPhrase
    ? 'Type the whole phrase from the original line'
    : 'Type the missing word from the original line';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const answer = typedInput.trim();
    if (isAnswered || !answer) return;

    const store = useLearningStore.getState();
    const target = normalizeText(targetWord);
    const guess = normalizeText(answer);
    const correct = target ? guess === target : answer === targetWord;
    if (!correct) {
      const index = difficulty === 'expert' ? spellingMissIndex(target, guess) : -1;
      store.setPartialAnswer({
        ...(partial ?? { cueId: currentCue.id, activeBlankIndex, disabledOptions: [] }),
        typingAttempts: attempts + 1,
        spellingMiss: index < 0 ? undefined : { index, count: (spellingMiss?.count ?? 0) + 1, shown: false },
      });
      store.recordMistake(targetWord, currentCue.text, answer);
      onAnswerSubmit(false, 'typing');
      inputRef.current?.focus();
      inputRef.current?.select();
      return;
    }

    if (activeBlankIndex + 1 < question.items.length) {
      store.recordCorrectBlank('typing');
      store.setPartialAnswer({ cueId: currentCue.id, activeBlankIndex: activeBlankIndex + 1, disabledOptions: [] });
    } else {
      onAnswerSubmit(true, 'typing');
    }
  };

  return (
    <div className="w-full space-y-3">
      {/* Sentence Box */}
      <div className="question p-2 sm:p-4 bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl flex flex-col items-center justify-center text-center gap-1 sm:gap-3">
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
            <span className="flex flex-wrap gap-x-2 text-slate-400" role="status">
              {isAnswered ? 'Complete' : (
                <>
                  {question.items.length > 1 && <span>Blank {activeBlankIndex + 1} of {question.items.length}</span>}
                  <span id="typing-prompt">{prompt}</span>
                </>
              )}
            </span>
          </span>
          <QuizScore score={score} correctAnswers={correctAnswers} totalAttempts={totalAttempts} />
        </div>

        <p className="question-line whitespace-pre-wrap w-full max-lg:max-h-24 max-lg:overflow-y-auto wrap-anywhere text-xl sm:text-2xl font-extrabold text-slate-100 leading-relaxed tracking-wide">
          {displayedWords.map((word, index) => {
            const solved = isAnswered || index < activeItem.wordIndex;
            const active = index === activeItem.wordIndex;
            return (
              <React.Fragment key={index}>
                {question.separators[index]}
                {question.targetIndices.has(index) ? (
                  <span ref={active ? gapRef : undefined} className={`inline-block max-w-full px-2 py-0.5 rounded-lg border font-mono underline underline-offset-4 decoration-2 ${
                    solved
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 decoration-emerald-400'
                      : active
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/70 decoration-amber-400'
                      : 'bg-slate-950 text-slate-500 border-slate-700 decoration-slate-700'
                  }`}>
                    {word}
                  </span>
                ) : word}
              </React.Fragment>
            );
          })}
          {question.separators[question.words.length]}
        </p>
      </div>

      {/* Typing Form */}
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
        <div hidden={isAnswered && !!onNextQuestion} className="flex items-center gap-2 p-2 bg-slate-900 border border-slate-800 rounded-2xl focus-within:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-xl">
          <input
            ref={inputRef}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typedInput}
            onChange={e => useLearningStore.getState().setPartialAnswer({
              ...(partial ?? { cueId: currentCue.id, activeBlankIndex, disabledOptions: [] }),
              draft: e.target.value,
            })}
            disabled={isAnswered}
            placeholder="Type your answer here"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-base sm:text-lg font-medium text-slate-100 placeholder-slate-500 focus:outline-none"
            aria-label={question.isPhrase ? 'Type whole phrase' : 'Type missing word'}
            aria-describedby={isAnswered ? 'typing-feedback' : 'typing-prompt typing-feedback'}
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
          <div id="typing-feedback" className="flex flex-wrap items-center gap-2" aria-live="polite">
            {isAnswered ? (
              <span className="text-emerald-300 inline-flex items-center gap-2 font-semibold">
                <CheckIcon className="w-4 h-4 shrink-0" />
                Correct answer!
              </span>
            ) : (
              <>
                {attempts > 0 && (
                  <span className="inline-flex items-center gap-2 text-rose-300">
                    <AlertCircleIcon className="w-4 h-4 shrink-0" />
                    <span>Previous submission</span>
                    <span>That doesn’t match the original line. Try again.</span>
                  </span>
                )}
                {hintLetter && spellingMiss?.shown && (
                  <span className="text-amber-300">
                    Character #{spellingMiss.index + 1} is <strong>{hintLetter}</strong>.
                  </span>
                )}
                {showHint && (
                  <span className="text-amber-300 wrap-anywhere">
                    {revealed
                      ? <>Type <strong>{targetWord}</strong> to continue.</>
                      : <>Starts with <strong>{characters[0]}</strong> ({characters.length} {characters.length === 1 ? 'character' : 'characters'}). Seeing this clue counts as help for this blank, even if you switch modes.</>}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAnswered && onNextQuestion && (
              <button
                ref={nextButtonRef}
                type="button"
                onClick={onNextQuestion}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500 cursor-pointer"
              >
                Next question
                <ArrowRightIcon className="w-4 h-4" />
              </button>
            )}
            {beginnerHint && !showHint && (
              <button
                type="button"
                onClick={() => {
                  useLearningStore.getState().setPartialAnswer({
                    ...(partial ?? { cueId: currentCue.id, activeBlankIndex, disabledOptions: [] }),
                    hinted: true, clue: 'requested',
                  });
                  inputRef.current?.focus();
                }}
                className="text-sm text-indigo-300 hover:text-indigo-200 underline cursor-pointer"
              >
                Show spelling hint (counts as help)
              </button>
            )}
            {!isAnswered && partial && hintLetter && spellingMiss && !spellingMiss.shown && (
              <button
                type="button"
                onClick={() => {
                  useLearningStore.getState().setPartialAnswer({
                    ...partial, hinted: true, clue: 'requested', spellingMiss: { ...spellingMiss, shown: true },
                  });
                  inputRef.current?.focus();
                  inputRef.current?.select();
                }}
                className="text-xs text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
              >
                Show spelling hint
              </button>
            )}
            {!recall && partial && showHint && attempts >= 2 && !revealed && (
              <button
                type="button"
                onClick={() => {
                  useLearningStore.getState().setPartialAnswer({ ...partial, draft: undefined, revealed: true });
                  inputRef.current?.focus();
                }}
                className="text-xs text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
              >
                Reveal Answer
              </button>
            )}

            {textOnly ? null : firstPlay ? <QuizStart available onPlay={onReplayLine} /> : (
              <button
                type="button"
                onClick={onReplayLine}
                className="disabled:opacity-50 disabled:cursor-not-allowed px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer font-medium"
              >
                <RotateCcwIcon className="w-3.5 h-3.5" />
                <span>Replay Audio (F2)</span>
              </button>
            )}
          </div>
        </div>
      </form>

      {canPreview && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <button
            type="button"
            aria-describedby="typing-preview-scoring"
            className="shrink-0 rounded-lg bg-indigo-500/15 px-3 py-2 font-semibold text-indigo-200 hover:bg-indigo-500/30 cursor-pointer"
            onClick={() => {
              useLearningStore.getState().setPartialAnswer({
                ...(partial ?? { cueId: currentCue.id, activeBlankIndex, disabledOptions: [] }),
                previewed: true,
              });
              setPreviewCueId(currentCue.id);
            }}
          >
            Preview line · Unscored
          </button>
          <p id="typing-preview-scoring" className="flex-1 basis-64">
            Preview marks every blank as assisted without changing your score. Each submission still counts toward accuracy.
            Completing the line still earns 10 points.
          </p>
        </div>
      )}
    </div>
  );
};
