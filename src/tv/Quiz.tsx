import { useEffect, useMemo, useRef, useState } from 'react';
import { generateMultipleChoiceQuestion } from '../features/exercises/exerciseGenerator';
import { normalizeText } from '../features/transcripts/subtitleParser';
import type { SubtitleCue } from '../types/transcript';
import type { Answer, PracticeMode, Round } from './round';

interface QuizProps {
  index: number;
  cues: (SubtitleCue & { sourceCount?: number })[];
  mode: PracticeMode;
  round: Round;
  available: boolean;
  onAnswer: (answer: Answer) => void;
}

export function Quiz({ index, cues, mode, round, available, onAnswer }: QuizProps) {
  const cue = cues[index];
  const { blank, rejected, solved, difficulty, seed } = round;
  const [typed, setTyped] = useState('');
  const [hint, setHint] = useState(!!round.hinted);
  const panel = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const gap = useRef<HTMLElement>(null);
  const question = useMemo(() => generateMultipleChoiceQuestion(cue, cues, difficulty,
    round.webLanguage === undefined ? seed + cue.startMs * 155 : seed, round.webLanguage),
    [cue, cues, difficulty, seed, round.webLanguage]);
  const item = question?.items[blank];

  useEffect(() => {
    if (!available || solved) return;
    const target = input.current || panel.current?.querySelector<HTMLButtonElement>('button:enabled');
    target?.focus();
    if (rejected.length) input.current?.select();
    const revealGap = () => gap.current?.scrollIntoView({ block: 'nearest' });
    revealGap();
    // The keyboard can reflow long prompts after the input receives focus.
    if (mode !== 'typing') return;
    window.addEventListener('resize', revealGap);
    return () => window.removeEventListener('resize', revealGap);
  }, [blank, rejected, available, solved, mode]);
  if (!question || !item) return null;

  function answer(choice: string) {
    const value = choice.trim();
    if (!available || solved || !item || !question || !value || rejected.includes(value)) return;
    const correct = normalizeText(value) === normalizeText(item.targetWord);
    onAnswer({ value, target: item.targetWord, wordIndex: item.wordIndex,
      correct, last: blank + 1 === question.items.length });
    if (correct) {
      setTyped('');
      setHint(false);
    }
  }

  return <section className="exercise" ref={panel}>
    <span className="eyebrow">Question {index + 1}/{cues.length}
      {(cue.sourceCount ?? 1) > 1 && ' · ' + cue.sourceCount + ' lines'}
      {' · Blank ' + (blank + 1) + '/' + question.items.length}</span>
    <h2 dir="auto" className={cue.text.length > 85 ? 'long' : ''}>
      {question.words.map((word, i) => <span key={i}>
        {question.separators[i]}
        {i === item.wordIndex ? <strong ref={gap}>{solved ? word : (hint ? item.targetWord[0] : '') + '____'}</strong>
          : i > item.wordIndex && question.targetIndices.has(i) ? '____' : word}
      </span>)}{question.separators[question.words.length]}
    </h2>
    <span role="status" className="eyebrow">
      {!available ? 'Waiting for playback' : solved ? 'Correct!' : rejected.length ? 'Try again' : 'Fill the gap'}
    </span>
    {mode === 'multiple-choice' ? [0, 2].map(start =>
      <div className="choices" key={start} data-row>
        {item.options.slice(start, start + 2).map((option, idx) =>
          <button key={idx} disabled={!available || solved || rejected.includes(option)}
            className={rejected.includes(option) ? 'wrong' : solved && option === item.targetWord ? 'correct' : ''}
            onClick={() => answer(option)}>{option}</button>)}
      </div>
    ) : <form data-row onSubmit={e => { e.preventDefault(); answer(typed); }}>
      <input ref={input} placeholder="Missing word" value={typed} autoComplete="off" disabled={!available || solved}
        onChange={e => setTyped(e.target.value)} enterKeyHint="done" />
      <button disabled={!available || solved} type="submit">Check</button>
      <button disabled={!available || solved || hint} type="button"
        onClick={() => { setHint(true); input.current?.focus(); }}>Hint</button>
    </form>}
  </section>;
}
