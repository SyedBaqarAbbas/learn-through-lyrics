import { useEffect, useMemo, useRef, useState } from 'react';
import { generateMultipleChoiceQuestion } from '../features/exercises/exerciseGenerator';
import { normalizeText } from '../features/transcripts/subtitleParser';
import type { SubtitleCue } from '../types/transcript';
import { revealStatus, type Answer, type PracticeMode, type Round } from './round';
import { preferredTargets, wordKey } from './targets';

interface QuizProps {
  index: number;
  cues: (SubtitleCue & { sourceCount?: number })[];
  mode: PracticeMode;
  round: Round;
  retryWord?: number;
  available: boolean;
  onReveal: () => void;
  onAnswer: (answer: Answer) => void;
}

export function Quiz({ index, cues, mode, round, retryWord, available, onReveal, onAnswer }: QuizProps) {
  const cue = cues[index];
  const { blank, seed } = round;
  const difficulty = round.questionDifficulty ?? round.difficulty;
  const drill = round.drill?.active ? round.drill : undefined;
  const { rejected, solved } = drill ?? round;
  const [typed, setTyped] = useState('');
  const [hint, setHint] = useState(!!round.hinted);
  const reveal = mode === 'typing' && revealStatus(round);
  const revealed = reveal === 'revealed';
  const panel = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const gap = useRef<HTMLElement>(null);
  const question = useMemo(() => {
    const web = round.webLanguage !== undefined;
    if (web && retryWord === undefined) {
      return generateMultipleChoiceQuestion(cue, cues, difficulty, seed, round.webLanguage);
    }
    const questionSeed = web ? seed : seed + cue.startMs * 155;
    const preferredIndices = retryWord === undefined ? preferredTargets(cue, round, questionSeed) : [retryWord];
    return generateMultipleChoiceQuestion({ ...cue, preferredIndices }, cues,
      retryWord === undefined ? difficulty : 'beginner', questionSeed, round.webLanguage);
  }, [cue, cues, difficulty, seed, round, retryWord]);
  const item = retryWord === undefined ? question?.items[blank]
    : question?.items.find(candidate => candidate.wordIndex === retryWord);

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
  }, [blank, rejected, available, solved, mode, revealed]);
  if (!question || !item) return null;

  const hidden = new Set(solved ? [] : question.items.slice(drill ? 0 : blank).map(item => wordKey(item.targetWord)));

  function answer(choice: string) {
    const value = choice.trim();
    if (!available || solved || !item || !question || !value || rejected.includes(value)) return;
    const correct = normalizeText(value) === normalizeText(item.targetWord);
    onAnswer({ value, target: item.targetWord, wordIndex: item.wordIndex,
      targets: Array.from(question.targetIndices), correct, last: !!drill || blank + 1 === question.items.length });
    if (correct) {
      setTyped('');
      setHint(false);
    }
  }

  const gapText = revealed ? item.targetWord : (hint ? item.targetWord[0] : '') + '____';
  return <section className="exercise" ref={panel}>
    {drill ? <span className="eyebrow">Missed word {drill.index + 1} of {drill.total}</span>
    : <span className="eyebrow">Question {index + 1}/{cues.length}
      {(cue.sourceCount ?? 1) > 1 && ' · ' + cue.sourceCount + ' lines'}
      {' · Blank ' + (blank + 1) + '/' + question.items.length}</span>}
    <h2 dir="auto" className={cue.text.length > 85 ? 'long' : ''}>
      {question.words.map((word, i) => <span key={i}>
        {question.separators[i]}
        {i === item.wordIndex ? <strong ref={gap}>{solved ? word : gapText}</strong>
          : !drill && i > item.wordIndex && question.targetIndices.has(i) ? '____'
          : hidden.has(wordKey(word)) ? '…' : word}
      </span>)}{question.separators[question.words.length]}
    </h2>
    <span role="status" className="eyebrow">
      {!available ? 'Waiting for playback' : solved ? 'Correct!' : revealed ? 'Retype the word'
        : rejected.length ? 'Try again' : 'Fill the gap'}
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
      <button disabled={!available || solved || hint || revealed} type="button"
        onClick={() => { setHint(true); input.current?.focus(); }}>Hint</button>
      {reveal === 'available' && <button type="button" disabled={!available}
        onClick={() => {
          setTyped('');
          onReveal();
          input.current?.focus();
        }}>Reveal</button>}
    </form>}
  </section>;
}
