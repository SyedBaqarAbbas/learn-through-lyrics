import { Play } from 'lucide-react';
import { StarterClue } from './StarterClue';
import { useLayoutEffect, useRef, useState } from 'react';
import { starter } from '../../tv/starter';
import { generateMultipleChoiceQuestion, retryOptions } from './exerciseGenerator';

const { cues } = starter.tracks[0];
// Choose blanks that can be solved from context without listening.
const allQuestions = [
  { wordIndex: 4, explanation: 'To catch a train means to get on it in time. “Last” tells us there was no later train to the sea.' },
  { wordIndex: 1, explanation: '“Above the trees” tells us where to look to see the pink sky.' },
  { wordIndex: 3, explanation: 'A bag is something you can carry and put down beside the door.' },
  { wordIndex: 3, explanation: 'You can spread a folded map flat on the floor to see the whole route.' },
  { wordIndex: 3, explanation: 'To miss your stop means to travel past the place where you meant to get off.' },
  { wordIndex: 1, explanation: 'After missing their stop, the travellers walked back to it on foot.' },
].map(({ wordIndex, explanation }, index) => ({
  ...generateMultipleChoiceQuestion({ ...cues[index], preferredIndices: [wordIndex] }, cues, 'beginner')!,
  explanation,
}));

const sets = [allQuestions.slice(0, 2), allQuestions.slice(2, 4), allQuestions.slice(4)];

type Mode = number | 'review';
type Result = { missed: string[]; pending: string[]; practiceRounds: number };
const resultKey = 'web.starter-train.v1';

function readResult(): Result | null {
  try {
    const saved = JSON.parse(localStorage.getItem(resultKey) ?? 'null');
    if (!Array.isArray(saved?.missed)) return null;
    const missed = allQuestions.filter(q => saved.missed.includes(q.cueId)).map(q => q.cueId);
    if (missed.length !== new Set(saved.missed).size) return null;
    const practiceRounds = Number.isSafeInteger(saved.practiceRounds) && saved.practiceRounds > 0
      ? saved.practiceRounds : 0;
    // Older saves recorded review completion for the whole starter.
    if (Array.isArray(saved.pending)) {
      return { missed, practiceRounds, pending: missed.filter(id => saved.pending.includes(id)) };
    }
    if (typeof saved.reviewed !== 'boolean') return null;
    return { missed, practiceRounds, pending: saved.reviewed ? [] : missed };
  } catch {
    return null;
  }
}

export function StarterLesson({ hasLessons, modern }: { hasLessons: boolean; modern?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState(readResult);
  const [mode, setMode] = useState<Mode>(0);
  const [corrected, setCorrected] = useState<{ cueId: string; firstChoice: string }[]>([]);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const pending = result?.pending.length ?? 0;
  const reviewCount = `${pending} ${pending === 1 ? 'word' : 'words'} to review`;
  const practiceRounds = result?.practiceRounds ?? 0;
  const missed = result?.missed.length ?? 0;
  const reviewLabel = pending
    ? `Review missed words (${pending})`
    : `Review again · ${missed} previously missed ${missed === 1 ? 'word' : 'words'}`;
  const questions = mode === 'review'
    ? allQuestions.filter(q => reviewIds.includes(q.cueId))
    : sets[mode];
  const [index, setIndex] = useState(0);
  const [misses, setMisses] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const question = questions[index];
  // Replays count as rounds, so offer them only after all fresh sets are done.
  const nextIndex = practiceRounds + 1;
  const nextSet = sets[nextIndex];

  function practiceButton(from: Mode | 'home') {
    const inPractice = typeof from === 'number' && from > 0;
    const repeatIndex = inPractice ? Math.min(from + 1, sets.length - 1) : 1;
    const repeatLabel = !inPractice ? 'Repeat English practice'
      : from === repeatIndex ? 'Repeat this set' : 'Repeat next set';
    return (
      <button type="button" onClick={() => start(nextSet ? nextIndex : repeatIndex)}
        className={`rounded-xl bg-indigo-600 p-3 font-semibold hover:bg-indigo-500 ${from === 'home' ? 'block mx-auto' : 'mt-3 w-full'}`}>
        {nextSet ? `Continue English practice · ${nextSet.length} more questions` : repeatLabel}
      </button>
    );
  }

  // Consume the docs link once. Reloading or returning Home should not reopen the dialog.
  useLayoutEffect(() => {
    if (location.hash !== '#starter') return;
    history.replaceState(history.state, '', location.pathname + location.search);
    dialog.current?.showModal();
  }, []);

  useLayoutEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => {
      if (!dialog.current?.open) return;
      setConfirming(false);
      setMisses([]);
      setIndex(current => current + 1);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (modal?.open) modal.querySelector<HTMLButtonElement>('button:enabled')?.focus();
  }, [mode, index, misses]);

  function start(mode: Mode) {
    setConfirming(false);
    if (mode === 'review' && result) {
      setReviewIds(pending ? result.pending : result.missed);
    }
    setMode(mode);
    setIndex(0);
    setMisses([]);
    setCorrected([]);
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  function saveResult(next: Result) {
    setResult(next);
    try {
      localStorage.setItem(resultKey, JSON.stringify(next));
    } catch {
      // Keep the result available in this session when storage is blocked.
    }
  }

  function choose(word: string) {
    if (confirming) return;
    if (word !== question.targetWord) {
      setMisses([...misses, word]);
      return;
    }
    const finished = index + 1 === questions.length;
    const corrections = misses.length
      ? [...corrected, { cueId: question.cueId, firstChoice: misses[0] }]
      : corrected;
    setCorrected(corrections);
    if (mode !== 'review') {
      if (finished) {
        const missed = corrections.map(item => item.cueId);
        // Replace only this set's performance and outstanding work.
        const updateSet = (previous: string[] = []) => [
          ...previous.filter(id => !questions.some(q => q.cueId === id)),
          ...missed,
        ];
        saveResult({
          missed: updateSet(result?.missed),
          pending: updateSet(result?.pending),
          practiceRounds: mode === 0 ? practiceRounds : practiceRounds + 1,
        });
      }
    } else if (finished && result) {
      saveResult({ ...result, pending: [] });
    }
    setConfirming(true);
  }

  return (
    <>
      <button type="button" data-starter onClick={() => start(0)}
        className={`rounded-xl border border-indigo-500/60 bg-indigo-950/70 px-4 hover:bg-indigo-900 focus-visible:ring-2 focus-visible:ring-indigo-300 ${hasLessons ? 'py-1 text-sm' : 'py-3'}`}>
        <span className="starter-cta block font-bold text-indigo-200">
          {modern && <Play size={16} fill="currentColor" aria-hidden="true" />}
          Try a starter lesson{result && ' again'}{!modern && ' · English'}
        </span>
        <span className="starter-info block text-sm text-slate-300">
          {modern && 'English · '}{result
            ? `Starter complete · ${result.missed.length} corrected · ${reviewCount}${result.missed.length && !pending ? ' · Reviewed' : ''}`
            : '2 questions · No audio or files needed'}
        </span>
        {practiceRounds > 0 && (
          <span className="block text-sm text-indigo-200">
            {practiceRounds} additional practice {practiceRounds === 1 ? 'round' : 'rounds'} complete
          </span>
        )}
      </button>
      {result && practiceButton('home')}
      {missed > 0 && (
        <button type="button" onClick={() => start('review')}
          className="block mx-auto rounded-xl bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500">
          {reviewLabel}
        </button>
      )}
      <dialog data-starter-dialog ref={dialog} aria-labelledby="starter-title"
        onClose={event => {
          if (!event.currentTarget.open) setConfirming(false);
        }}
        onKeyDown={event => {
          if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
        }}
        className="m-auto w-full max-w-md rounded-2xl bg-slate-900 p-6 text-slate-100 backdrop:bg-slate-950/80">
        <h2 id="starter-title" className="text-xl font-bold">
          {mode === 'review' ? `Review · ${starter.title}`
            : question === allQuestions[0] ? 'Starter lesson' : starter.title}
        </h2>
        <div aria-live="polite" aria-atomic="true" className="my-5">
          {question ? (
            <>
              <p className="text-sm text-indigo-200">Question {index + 1} of {questions.length} · {confirming
                ? <strong className="text-emerald-300">{misses.length ? 'Corrected!' : 'Correct!'}</strong>
                : 'Choose the missing word'}</p>
              <p className="starter-line mt-3 text-lg font-semibold">{confirming ? question.originalText : question.maskedText}</p>
              {!confirming && misses.length > 0 && <p className="mt-2 text-amber-300">Try another word.</p>}
            </>
          ) : (
            <>
              <p className="font-bold text-emerald-300">
                {mode === 'review' ? 'Review complete!' : mode !== 0 ? 'Practice complete!' : 'Starter complete!'}
              </p>
              {mode !== 'review' && (
                <p className="mb-3 text-indigo-200">
                  {questions.length - corrected.length} of {questions.length} correct on the first try · {corrected.length} corrected
                </p>
              )}
              <p className="mb-3 text-indigo-200">{reviewCount}</p>
              <ol className="space-y-3">
                {questions.map(item => {
                  const correction = corrected.find(entry => entry.cueId === item.cueId);
                  return (
                    <li key={item.cueId}>
                      <p className="font-semibold">{item.originalText}</p>
                      {correction && (
                        <div className="mt-1 text-sm">
                          <p className="text-amber-300">Your first choice: {correction.firstChoice}</p>
                          <p className="text-emerald-300">Correct answer: {item.targetWord}</p>
                          <p className="mt-1 text-slate-200">{item.explanation}</p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>
        {question && (
          <div key={question.cueId} className="grid grid-cols-2 gap-3">
            {(mode === 'review' ? retryOptions(question) : question.options).map((word, position) => (
              <button type="button" key={position}
                disabled={misses.includes(word)} aria-disabled={confirming || undefined}
                onClick={() => choose(word)}
                className={`rounded-xl p-3 font-semibold disabled:opacity-50 ${confirming && word === question.targetWord
                  ? 'bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-500'}`}>
                {word}
              </button>
            ))}
          </div>
        )}
        {question && !confirming && misses.length > 0 && (
          <StarterClue line={allQuestions.indexOf(question)} wordIndex={question.targetWordIndex} />
        )}
        {!question && mode !== 'review' && practiceButton(mode)}
        {!question && missed > 0 && (
          <button type="button" onClick={() => start('review')}
            className="mt-3 w-full rounded-xl bg-indigo-600 p-3 font-semibold hover:bg-indigo-500">
            {reviewLabel}
          </button>
        )}
        {!question && mode === 'review' && practiceButton(mode)}
        {!question && (
          <button type="button" onClick={() => dialog.current?.close()}
            className="mt-4 rounded-xl px-4 py-3 font-semibold text-indigo-200 hover:bg-slate-800">
            Back to Home
          </button>
        )}
        <button type="button" onClick={() => {
          dialog.current?.close();
          document.querySelector('input[type="search"]')?.scrollIntoView?.({ block: 'nearest' });
        }}
          className="mt-4 rounded-xl px-4 py-3 font-semibold text-indigo-200 hover:bg-slate-800">
          Choose a song
        </button>
      </dialog>
    </>
  );
}
