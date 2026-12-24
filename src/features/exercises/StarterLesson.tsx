import { StarterClue } from './StarterClue';
import { useRef, useState } from 'react';
import { starter } from '../../tv/starter';
import { generateMultipleChoiceQuestion, retryOptions } from './exerciseGenerator';

const { cues } = starter.tracks[0];
// Choose blanks that can be solved from context without listening.
const allQuestions = [4, 1, 3, 3].map((wordIndex, index) =>
  generateMultipleChoiceQuestion({ ...cues[index], preferredIndices: [wordIndex] }, cues, 'beginner')!
);

const starterQuestions = allQuestions.slice(0, 2);
const practiceQuestions = allQuestions.slice(2);

type Mode = 'starter' | 'practice' | 'review';
type Result = { missed: string[]; reviewed: boolean };
const resultKey = 'web.starter-train.v1';

function readResult(): Result | null {
  try {
    const saved = JSON.parse(localStorage.getItem(resultKey) ?? 'null');
    if (!Array.isArray(saved?.missed) || typeof saved.reviewed !== 'boolean') return null;
    const missed = starterQuestions.filter(q => saved.missed.includes(q.cueId)).map(q => q.cueId);
    return missed.length === saved.missed.length ? { missed, reviewed: saved.reviewed } : null;
  } catch {
    return null;
  }
}

export function StarterLesson({ hasLessons }: { hasLessons: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState(readResult);
  const [mode, setMode] = useState<Mode>('starter');
  const [corrected, setCorrected] = useState<string[]>([]);
  const questions = mode === 'review'
    ? starterQuestions.filter(q => result?.missed.includes(q.cueId))
    : mode === 'practice' ? practiceQuestions : starterQuestions;
  const [index, setIndex] = useState(0);
  const [misses, setMisses] = useState<string[]>([]);
  const question = questions[index];
  if (hasLessons && !result) return null;

  function start(mode: Mode) {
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
    if (word !== question.targetWord) {
      setMisses([...misses, word]);
      return;
    }
    const finished = index + 1 === questions.length;
    if (mode === 'starter') {
      const missed = misses.length ? [...corrected, question.cueId] : corrected;
      setCorrected(missed);
      if (finished) saveResult({ missed, reviewed: false });
    } else if (mode === 'review' && finished && result) {
      saveResult({ ...result, reviewed: true });
    }
    setMisses([]);
    setIndex(index + 1);
  }

  return (
    <>
      <button type="button" onClick={() => start('starter')}
        className="rounded-xl border border-indigo-500/60 bg-indigo-950/70 px-4 py-3 hover:bg-indigo-900 focus-visible:ring-2 focus-visible:ring-indigo-300">
        <span className="block font-bold text-indigo-200">Try a starter lesson{result && ' again'}</span>
        <span className="block text-sm text-slate-300">
          {result
            ? `Starter complete · ${result.missed.length} missed word${result.missed.length === 1 ? '' : 's'}${result.reviewed ? ' · Reviewed' : ''}`
            : '2 questions · No audio or files needed'}
        </span>
      </button>
      {!!result?.missed.length && (
        <button type="button" onClick={() => start('review')}
          className="block mx-auto rounded-xl bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500">
          Review missed words
        </button>
      )}
      <dialog ref={dialog} aria-labelledby="starter-title"
        className="m-auto w-full max-w-md rounded-2xl bg-slate-900 p-6 text-slate-100 backdrop:bg-slate-950/80">
        <h2 id="starter-title" className="text-xl font-bold">
          {question === starterQuestions[0] ? 'Starter lesson' : starter.title}
        </h2>
        <div aria-live="polite" aria-atomic="true" className="my-5">
          {question ? (
            <>
              <p className="text-sm text-indigo-200">Question {index + 1} of {questions.length} · Choose the missing word</p>
              <p className="mt-3 text-lg font-semibold">{question.maskedText}</p>
              {misses.length > 0 && <p className="mt-2 text-amber-300">Try another word.</p>}
            </>
          ) : (
            <>
              <p className="font-bold text-emerald-300">
                {mode === 'review' ? 'Review complete!' : mode === 'practice' ? 'Practice complete!' : 'Starter complete!'}
              </p>
              {mode === 'starter' && (
                <p className="mb-3 text-indigo-200">
                  {questions.length - corrected.length} of {questions.length} correct on the first try · {corrected.length} corrected
                </p>
              )}
              {questions.map(item => <p key={item.cueId}>{item.originalText}</p>)}
            </>
          )}
        </div>
        {question && (
          <div className="grid grid-cols-2 gap-3">
            {(mode === 'review' ? retryOptions(question) : question.options).map((word, position) => (
              <button type="button" key={position} disabled={misses.includes(word)} onClick={() => choose(word)}
                className="rounded-xl bg-indigo-600 p-3 font-semibold hover:bg-indigo-500 disabled:opacity-50">
                {word}
              </button>
            ))}
          </div>
        )}
        {question && misses.length > 0 && (
          <StarterClue line={allQuestions.indexOf(question)} wordIndex={question.targetWordIndex} />
        )}
        {!question && mode === 'starter' && (
          <button type="button" onClick={() => start('practice')}
            className="w-full rounded-xl bg-indigo-600 p-3 font-semibold hover:bg-indigo-500">
            Continue English practice · {practiceQuestions.length} more questions
          </button>
        )}
        <button type="button" onClick={() => dialog.current?.close()}
          className="mt-4 rounded-xl px-4 py-3 font-semibold text-indigo-200 hover:bg-slate-800">
          Choose a song
        </button>
      </dialog>
    </>
  );
}
