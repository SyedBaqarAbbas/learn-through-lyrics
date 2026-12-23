import { useEffect, useMemo, useRef, useState } from 'react';
import { generateMultipleChoiceQuestion } from '../features/exercises/exerciseGenerator';
import { normalizeText } from '../features/transcripts/subtitleParser';
import { useLearningStore } from '../stores/useLearningStore';
import type { SubtitleCue } from '../types/transcript';

interface QuizProps {
  cue: SubtitleCue;
  cues: SubtitleCue[];
  pause: () => void;
  advance: () => void;
}

export function Quiz({ cue, cues, pause, advance }: QuizProps) {
  const { mode, difficulty, recordAnswer, recordMistake } = useLearningStore();
  const [blank, setBlank] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [hint, setHint] = useState(false);
  const first = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // Mix in the timestamp so early lines do not all hide the first word.
  const question = useMemo(() => generateMultipleChoiceQuestion(cue, cues, difficulty,
    12345 + cue.startMs * 155), [cue, cues, difficulty]);
  const item = question?.items[blank];
  const gap = useRef<HTMLElement>(null);
  useEffect(() => {
    (first.current || input.current)?.focus();
    gap.current?.scrollIntoView({ block: 'nearest' });
  }, [blank]);
  if (!question || !item) return null;

  function answer(value: string) {
    if (!item || !question || !value.trim() || wrong.includes(value)) return;
    pause();
    if (normalizeText(value) !== normalizeText(item.targetWord)) {
      setWrong([...wrong, value]);
      recordMistake(item.targetWord, cue.text, value);
      recordAnswer(cue.id, false);
      input.current?.select();
      return;
    }
    setWrong([]);
    setTyped('');
    setHint(false);
    if (blank + 1 < question.items.length) {
      setBlank(blank + 1);
      input.current?.focus();
    } else {
      if (!useLearningStore.getState().completedCueIds.has(cue.id)) recordAnswer(cue.id, true);
      advance();
    }
  }

  return <section className="exercise">
    <span className="eyebrow">{wrong.length ? 'Try again' : 'Fill the gap'} · {blank + 1} / {question.items.length}</span>
    <h2 dir="auto" className={cue.text.length > 85 ? 'long' : ''}>
      {cue.text.split(/\s+/).map((word, i) => <span key={i}>
        {i === item.wordIndex ? <strong ref={gap}>{hint ? item.targetWord[0] : ''}____</strong>
          : i > item.wordIndex && question.targetIndices.has(i) ? '____' : word}{' '}
      </span>)}
    </h2>
    {mode === 'multiple-choice' ? [0, 2].map(start =>
      <div className="choices" key={start} data-row>
        {item.options.slice(start, start + 2).map((option, idx) =>
          <button key={idx} ref={idx + start === 0 ? first : null}
            className={wrong.includes(option) ? 'wrong' : ''}
            onClick={() => answer(option)}>{option}</button>)}
      </div>
    ) : <form data-row onSubmit={e => { e.preventDefault(); answer(typed); }}>
      <input ref={input} placeholder="Missing word" value={typed} autoComplete="off"
        onChange={e => setTyped(e.target.value)} enterKeyHint="done" />
      <button type="submit">Check</button>
      <button type="button" onClick={() => setHint(true)}>Hint</button>
    </form>}
  </section>;
}
