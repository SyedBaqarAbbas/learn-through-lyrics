import { StarterClue } from './StarterClue';
import { useRef, useState } from 'react';
import { starter } from '../../tv/starter';
import { generateMultipleChoiceQuestion } from './exerciseGenerator';

const { cues } = starter.tracks[0];
// Choose blanks that can be solved from context without listening.
const allQuestions = [4, 1, 3, 3].map((wordIndex, index) =>
  generateMultipleChoiceQuestion({ ...cues[index], preferredIndices: [wordIndex] }, cues, 'beginner')!
);

const starterQuestions = allQuestions.slice(0, 2);
const practiceQuestions = allQuestions.slice(2);

export function StarterLesson() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [practicing, setPracticing] = useState(false);
  const questions = practicing ? practiceQuestions : starterQuestions;
  const [index, setIndex] = useState(0);
  const [misses, setMisses] = useState<string[]>([]);
  const question = questions[index];

  function choose(word: string) {
    if (word !== question.targetWord) {
      setMisses([...misses, word]);
      return;
    }
    setMisses([]);
    setIndex(index + 1);
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()}
        className="rounded-xl border border-indigo-500/60 bg-indigo-950/70 px-4 py-3 hover:bg-indigo-900 focus-visible:ring-2 focus-visible:ring-indigo-300">
        <span className="block font-bold text-indigo-200">Try a starter lesson</span>
        <span className="block text-sm text-slate-300">2 questions · No audio or files needed</span>
      </button>
      <dialog ref={dialog} aria-labelledby="starter-title" onClose={() => { setPracticing(false); setIndex(0); setMisses([]); }}
        className="m-auto w-full max-w-md rounded-2xl bg-slate-900 p-6 text-slate-100 backdrop:bg-slate-950/80">
        <h2 id="starter-title" className="text-xl font-bold">{starter.title}</h2>
        <div aria-live="polite" aria-atomic="true" className="my-5">
          {question ? (
            <>
              <p className="text-sm text-indigo-200">Question {index + 1} of {questions.length} · Choose the missing word</p>
              <p className="mt-3 text-lg font-semibold">{question.maskedText}</p>
              {misses.length > 0 && <p className="mt-2 text-amber-300">Try another word.</p>}
            </>
          ) : (
            <>
              <p className="font-bold text-emerald-300">{practicing ? 'Practice complete!' : 'Starter complete!'}</p>
              {questions.map(item => <p key={item.cueId}>{item.originalText}</p>)}
            </>
          )}
        </div>
        {question && (
          <div className="grid grid-cols-2 gap-3">
            {question.options.map((word, position) => (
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
        {!question && !practicing && (
          <button type="button" onClick={() => { setPracticing(true); setIndex(0); }}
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
