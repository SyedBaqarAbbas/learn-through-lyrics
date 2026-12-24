import type { SubtitleCue } from '../../types/transcript';
import { cleanTargetWord } from './exerciseGenerator';
import { cueSplitter, scriptLanguage } from '../transcripts/wordBoundaries';
import { normalizeText } from '../transcripts/subtitleParser';
import { WordMeaning } from '../transcripts/WordMeaning';
import { ScoringNote } from './QuizScore';
import { quizResult } from './quizResult';
import React from 'react';
import { useLearningStore } from '../../stores/useLearningStore';
import { TrophyIcon, StarIcon, BookOpenIcon, RefreshCwIcon, ArrowRightIcon, CheckIcon } from '../../components/icons';

interface GameCompletionSummaryProps {
  textOnly?: boolean;
  totalCues: number;
  allCues?: SubtitleCue[];
  onReplayPhrase?: (cue: SubtitleCue) => void;
  onRestartGame: () => void;
  onSwitchMode?: (mode: 'watch' | 'karaoke') => void;
}

// A saved miss has the answer and the original cue, but no token index or locale.
function retryPrompt(cueText: string, targetWord: string) {
  const text = cueText.normalize('NFC');
  const answer = cleanTargetWord(targetWord.trim());
  if (!answer) return text;

  // Mixed scripts can have adjacent words without whitespace on either side.
  if (scriptLanguage(text)) {
    const { words, separators } = cueSplitter()(text);
    const matches = words.map(word => cleanTargetWord(word).toLowerCase() === answer.toLowerCase());
    if (matches.some(Boolean)) {
      return separators[0] + words.map((word, i) => (matches[i] ? '____' : word) + separators[i + 1]).join('');
    }
  }

  // Older attempts and phrase answers may span multiple current words.
  const literal = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/'/g, "['’`]").replace(/\s+/g, '\\s+');
  // Keep apostrophes and hyphens inside a word, but leave surrounding quotes visible.
  const letter = String.raw`[\p{L}\p{M}\p{N}]`;
  const joiner = "['’`-]?";
  const pattern = scriptLanguage(answer) ? literal
    : `(?<!${letter}${joiner})${literal}(?!${joiner}${letter})`;
  return text.replace(new RegExp(pattern, 'giu'), '____');
}

export const GameCompletionSummary: React.FC<GameCompletionSummaryProps> = ({
  textOnly,
  totalCues,
  allCues = [],
  onReplayPhrase,
  onRestartGame,
  onSwitchMode,
}) => {
  const { score, correctAnswers, totalAttempts, submissionMode, mistakes, outcomes, solvedBlanks, review, setReview } = useLearningStore();
  const reviewed = review?.completed ?? 0;
  const remaining = mistakes.length - reviewed;
  const reviewComplete = reviewed > 0 && remaining === 0;
  const [incorrect, setIncorrect] = React.useState(false);
  const resultHeading = React.useRef<HTMLHeadingElement>(null);
  const answerInput = React.useRef<HTMLInputElement>(null);
  const cuesByText = React.useMemo(() => {
    // Saved misses identify a phrase by its text, including for repeated lyrics.
    const byText = new Map<string, SubtitleCue>();
    for (const cue of allCues) {
      if (!byText.has(cue.text)) byText.set(cue.text, cue);
    }
    return byText;
  }, [allCues]);
  const active = review?.active ? mistakes[reviewed] : null;
  React.useLayoutEffect(() => {
    const heading = resultHeading.current;
    if (heading) {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView?.({ block: 'start' });
      return;
    }
    const input = answerInput.current;
    if (!input) return;
    input.form?.scrollIntoView?.({ block: 'start' });
    input.focus({ preventScroll: true });
  }, [active, reviewed]);

  const replayButton = (text: string, word?: string) => {
    const cue = cuesByText.get(text);
    if (textOnly || !cue || !onReplayPhrase) return null;
    return (
      <button type="button" onClick={() => onReplayPhrase(cue)}
        aria-label={word ? `Replay phrase for ${word}` : 'Replay phrase'}
        className="text-sm font-bold text-indigo-300 hover:underline cursor-pointer">
        Replay phrase
      </button>
    );
  };

  if (active) {
    const target = normalizeText(active.targetWord) || active.targetWord;
    const prompt = retryPrompt(active.cueText, active.targetWord);
    return (
      <form key={reviewed} className="scroll-mt-28 p-6 space-y-4 bg-slate-900 rounded-2xl text-center text-white"
        onSubmit={event => {
          event.preventDefault();
          const input = answerInput.current;
          if (!input) return;
          const answer = input.value.trim();
          if (!answer) return;
          if ((normalizeText(answer) || answer) !== target) {
            setIncorrect(true);
            input.select();
            return;
          }
          setIncorrect(false);
          setReview({ completed: reviewed + 1, active: remaining > 1 });
        }}>
        <h2 className="font-bold">Missed word {reviewed + 1} of {mistakes.length}</h2>
        <p className="text-lg whitespace-pre-wrap">{prompt}</p>
        {replayButton(active.cueText)}
        <input ref={answerInput} aria-label="Type missing word" placeholder="Type missing word"
          autoComplete="off" spellCheck={false} className="block w-full bg-slate-800 rounded-xl p-3" />
        <p role="status" className="text-rose-300">{incorrect && 'Try again.'}</p>
        <div className="flex flex-wrap justify-center gap-4">
          <button className="rounded-xl bg-indigo-600 px-4 py-2 font-bold cursor-pointer">Check answer</button>
          <button type="button" onClick={() => { setReview({ completed: reviewed, active: false }); setIncorrect(false); }}
            className="text-slate-300 cursor-pointer">Back to results</button>
        </div>
      </form>
    );
  }

  // Keep the remaining words visible first in the scrollable results list.
  const displayMistakes = reviewed && remaining ? [...mistakes.slice(reviewed), ...mistakes.slice(0, reviewed)] : mistakes;
  const missingDetails = correctAnswers - solvedBlanks.length;
  const { accuracy, rating, wrongAnswers, title: ratingTitle } = quizResult(correctAnswers, totalAttempts, mistakes.length);
  const assisted = outcomes.assisted > 0 || outcomes.revealed > 0;
  const practice = submissionMode === 'mixed' ? 'Mixed practice · Multiple Choice and Typing'
    : submissionMode === 'multiple-choice' ? 'Multiple Choice · Word recognition'
    : submissionMode === 'typing' ? (assisted ? 'Assisted typing' : 'Typing practice')
    : 'Quiz practice';
  let ratingColor = 'from-amber-400 to-orange-500';
  let badgeText = 'Practice complete';
  let IconComponent = BookOpenIcon;

  if (rating === 'perfect') {
    ratingColor = 'from-amber-300 via-yellow-400 to-amber-500';
    badgeText = '100% submission accuracy';
    IconComponent = TrophyIcon;
  } else if (rating === 'outstanding') {
    ratingColor = 'from-emerald-400 to-teal-500';
    badgeText = 'Strong accuracy';
    IconComponent = StarIcon;
  } else if (rating === 'great') {
    ratingColor = 'from-indigo-400 to-purple-500';
    badgeText = 'Solid Progress 👍';
    IconComponent = StarIcon;
  }

  return (
    <div className="w-full max-w-3xl mx-auto p-6 sm:p-10 bg-slate-900/95 border border-slate-800 rounded-3xl shadow-2xl space-y-8 animate-in fade-in zoom-in-95 duration-300 relative overflow-hidden">
      {/* Subtle Glowing Radial Background Effect */}
      <div className="absolute -top-24 -left-24 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header Banner */}
      <div className="text-center space-y-3 relative z-10">
        {reviewComplete ? (
          <>
            <div role="status" className="rounded-2xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-emerald-300">
              <h2 ref={resultHeading} tabIndex={-1} className="scroll-mt-28 text-2xl font-bold">Review complete!</h2>
              <p>You corrected {reviewed === 1 ? 'the missed word' : `all ${reviewed} missed words`}.</p>
            </div>
            <h2 className="text-xl font-bold text-slate-100">Original quiz results</h2>
          </>
        ) : (
          <>
            <div className="inline-flex items-center justify-center p-4 bg-slate-800/90 border border-slate-700/80 rounded-2xl shadow-xl mb-2">
              <IconComponent className="w-10 h-10 text-amber-400 animate-bounce" />
            </div>
            <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-indigo-500/10 text-indigo-300 border border-indigo-500/30 inline-block">
              {badgeText}
            </span>
            <h2 ref={resultHeading} tabIndex={-1} className={`scroll-mt-28 text-3xl sm:text-5xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r ${ratingColor}`}>
              {rating === 'perfect' ? 'All submissions correct' : ratingTitle}
            </h2>
          </>
        )}
        <p className="text-sm font-semibold text-indigo-300">
          <span>{practice}</span>
          {assisted && submissionMode !== 'typing' && ' · Assisted'}
          {textOnly && ' · Text only'}
        </p>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          You completed {totalCues > 1 && 'all '}<strong className="text-slate-200">{totalCues}</strong> {totalCues === 1 ? 'question' : 'questions'}.
          {' '}{correctAnswers} of {totalAttempts} answers correct, counting each blank and retry during the quiz.
        </p>
        {remaining > 0 && (
          <button onClick={() => setReview({ completed: reviewed, active: true })}
            className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer">
            Retry missed words
          </button>
        )}
      </div>

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 relative z-10">
        <div className="p-4 bg-slate-950/70 border border-slate-800/80 rounded-2xl text-center space-y-1">
          <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Final Score</span>
          <p className="text-2xl sm:text-3xl font-extrabold text-indigo-400 font-mono">{score}</p>
        </div>

        <div className="p-4 bg-slate-950/70 border border-slate-800/80 rounded-2xl text-center space-y-1">
          <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Submission accuracy</span>
          <p className={`text-2xl sm:text-3xl font-extrabold font-mono ${accuracy >= 80 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {accuracy}%
          </p>
        </div>

        <div className="p-4 bg-slate-950/70 border border-slate-800/80 rounded-2xl text-center space-y-1">
          <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Questions</span>
          <p className="text-2xl sm:text-3xl font-extrabold text-purple-400 font-mono">{totalCues} / {totalCues}</p>
        </div>

        <div className="p-4 bg-slate-950/70 border border-slate-800/80 rounded-2xl text-center space-y-1">
          <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Wrong answers</span>
          <p className={`text-2xl sm:text-3xl font-extrabold font-mono ${wrongAnswers === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {wrongAnswers}
          </p>
        </div>
      </div>

      <section className="space-y-3 text-center">
        <h3 className="font-bold text-slate-100">How you solved {correctAnswers} {correctAnswers === 1 ? 'blank' : 'blanks'}</h3>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm text-slate-300">
          <div><dt>First try</dt><dd>{outcomes.firstTry}</dd></div>
          <div><dt>Retry without a hint</dt><dd>{outcomes.retry}</dd></div>
          <div><dt>With a hint or preview</dt><dd>{outcomes.assisted}</dd></div>
          <div><dt>After reveal</dt><dd>{outcomes.revealed}</dd></div>
        </dl>
        {missingDetails > 0 && (
          <p className="text-sm text-slate-400">
            An older save has no question details for {missingDetails} {missingDetails === 1 ? 'blank' : 'blanks'}.
          </p>
        )}
        {solvedBlanks.length > 0 && (
          <ol aria-label="Answers by question" className="max-h-60 overflow-y-auto text-left text-sm text-slate-300 divide-y divide-slate-800">
            {solvedBlanks.map(({ question, blank, outcome, clue, previewed }) => {
              const sources = [
                clue === 'automatic' && 'automatic spelling clue',
                clue === 'requested' && 'requested spelling hint',
                previewed && 'line preview',
                outcome === 'revealed' && 'answer reveal',
              ].filter(Boolean);
              const description = outcome === 'firstTry' ? 'Unaided on first try'
                : outcome === 'retry' ? 'Retry without help'
                : sources.length ? `Assisted by ${sources.join(', ')}` : 'Assisted';
              return (
                <li key={`${question}-${blank}`} className="py-2">
                  <strong>Question {question} · Blank {blank}</strong> — {description}
                </li>
              );
            })}
          </ol>
        )}
        <ScoringNote />
      </section>

      {/* Words to Revise Section */}
      <div className="space-y-4 text-left relative z-10 pt-2 border-t border-slate-800/80">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <BookOpenIcon className="w-5 h-5 text-indigo-400" />
            <span>{reviewComplete ? `Missed in the quiz (${mistakes.length})` : `Words to Revise (${remaining})`}</span>
          </h3>
          <span className="text-xs text-slate-400 font-medium">
            {mistakes.length > 0 ? 'Select a missed word for its meaning' : ''}
          </span>
        </div>

        {mistakes.length === 0 && wrongAnswers > 0 ? (
          <p className="text-sm text-slate-300">This saved quiz has totals only. Play again to review missed words.</p>
        ) : mistakes.length === 0 ? (
          <div className="p-6 bg-emerald-950/30 border border-emerald-500/30 rounded-2xl text-center space-y-2">
            <div className="inline-flex p-2 bg-emerald-500/20 text-emerald-400 rounded-full mb-1">
              <CheckIcon className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-emerald-300">No incorrect submissions</p>
            <p className="text-xs text-emerald-400/80">
              {assisted ? 'You used help to complete the quiz.' : 'There are no missed words to review.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-64 overflow-y-auto pr-2 scroll-smooth">
            {displayMistakes.map((record, index) => (
              <article
                key={index}
                className="p-4 bg-slate-950/80 border border-rose-500/20 rounded-2xl space-y-2 hover:border-rose-500/40 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-rose-300 font-mono bg-rose-950/60 border border-rose-500/30 px-2.5 py-0.5 rounded-lg">
                    Correct word · <WordMeaning word={record.targetWord} className="text-white font-bold" />
                  </span>
                  <span className="text-xs text-rose-400/80 font-medium">
                    {record.incorrectOptions.length} incorrect {record.incorrectOptions.length === 1 ? 'attempt' : 'attempts'}
                  </span>
                </div>

                {reviewed > 0 && (
                  <p className={`text-xs font-bold ${index < remaining ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {index < remaining ? 'Needs practice' : 'Reviewed'}
                  </p>
                )}
                <p className="text-xs text-slate-300 leading-relaxed italic bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
                  "{record.cueText}"
                </p>

                {replayButton(record.cueText, record.targetWord)}
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 pt-1">
                  <span className="font-semibold text-slate-400">Your answers</span>
                  {record.incorrectOptions.map((opt, i) => (
                    <span key={i} className="px-2 py-0.5 bg-rose-950/50 text-rose-300 border border-rose-500/30 rounded-md font-mono line-through text-[11px]">
                      {opt}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Navigation & Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-4 border-t border-slate-800/80 relative z-10">
        <button
          onClick={onRestartGame}
          className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 transition shadow-lg cursor-pointer"
        >
          <RefreshCwIcon className="w-4 h-4" />
          <span>Play Again</span>
        </button>

        {onSwitchMode && (
          <button
            onClick={() => onSwitchMode('watch')}
            className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition border border-slate-700 cursor-pointer"
          >
            <span>Switch to Watch Mode</span>
            <ArrowRightIcon className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
