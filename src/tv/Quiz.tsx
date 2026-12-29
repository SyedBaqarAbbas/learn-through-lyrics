import { StarterClue } from '../features/exercises/StarterClue';
import { scoringRule } from '../features/exercises/scoring';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { retryOptions, type MultipleChoiceBlank } from '../features/exercises/exerciseGenerator';
import { normalizeText } from '../features/transcripts/subtitleParser';
import type { SubtitleCue } from '../types/transcript';
import { points, revealStatus, type Answer, type PracticeMode, type Round } from './round';
import { tvQuestion, wordKey } from './targets';

export type LetterBankMode = 'closed' | 'current' | 'continue';

interface QuizProps {
  isStarter?: boolean;
  index: number;
  cues: SubtitleCue[];
  mode: PracticeMode;
  round: Round;
  retryWord?: number;
  retryMistakeIndex?: number;
  available: boolean;
  preparedQuestion?: MultipleChoiceBlank;
  actions?: React.ReactNode;
  dialogOpen?: boolean;
  onEdit?: (draft: string, hinted: boolean) => void;
  bankMode?: LetterBankMode;
  onBankChange?: (mode: LetterBankMode) => void;
  onAssist?: () => void;
  onReveal: () => void;
  onAnswer: (answer: Answer) => void;
}

export function Quiz({ actions, isStarter, index, cues, mode, round, retryWord, retryMistakeIndex, available, preparedQuestion, dialogOpen, onEdit, bankMode, onBankChange, onAssist, onReveal, onAnswer }: QuizProps) {
  const cue = cues[index];
  const { blank } = round;
  const drill = round.drill?.active ? round.drill : undefined;
  const { rejected, solved } = drill ?? round;
  const [typed, setTyped] = useState((drill ?? round).draft ?? '');
  const [hint, setHint] = useState(!!(drill ?? round).hinted);
  function edit(draft: string, hinted = hint) {
    setTyped(draft);
    setHint(hinted);
    onEdit?.(draft, hinted);
  }
  const [localBank, setLocalBank] = useState(false);
  const bankOpen = bankMode === undefined ? localBank : bankMode !== 'closed';
  const setBank = useCallback((open: boolean) => {
    if (onBankChange) onBankChange(open ? 'current' : 'closed');
    else setLocalBank(open);
  }, [onBankChange]);
  const panel = useRef<HTMLElement>(null);
  const feedback = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const gap = useRef<HTMLElement>(null);
  const question = useMemo(() => preparedQuestion ?? tvQuestion(cue, cues, round, retryWord),
    [preparedQuestion, cue, cues, round, retryWord]);
  const item = retryWord === undefined ? question?.items[blank]
    : question?.items.find(candidate => candidate.wordIndex === retryWord);

  const typing = mode === 'typing' || (item?.options.length ?? 0) < 2;
  // For a one-character recall prompt, even the letter bank gives the full answer.
  const canHint = mode === 'typing' || [...(item?.targetWord ?? '').normalize('NFC')].length > 1;
  const bank = bankOpen && typing && canHint;
  const reveal = mode === 'typing' && revealStatus(round);
  const revealed = reveal === 'revealed';

  useEffect(() => {
    // Release Back before the dialog saves its previous handler. Restart replaces this Quiz.
    if (!typing || !bank || dialogOpen) return;
    const previous = window.tvBack;
    window.tvBack = () => { setBank(false); return true; };
    return () => { window.tvBack = previous; };
  }, [typing, bank, dialogOpen, setBank]);

  useLayoutEffect(() => {
    if (solved) feedback.current?.focus();
  }, [solved]);

  useEffect(() => {
    if (!available || solved) return;
    const target = input.current || panel.current?.querySelector<HTMLButtonElement>('button:enabled');
    target?.focus();
    if (input.current && rejected.includes(input.current.value.trim())) input.current.select();
    const revealGap = () => {
      gap.current?.scrollIntoView({ block: 'nearest' });
      if (bank) panel.current?.querySelector(':focus')?.scrollIntoView({ block: 'nearest' });
    };
    revealGap();
    // The keyboard can reflow long prompts after the input receives focus.
    if (!typing) return;
    window.addEventListener('resize', revealGap);
    return () => window.removeEventListener('resize', revealGap);
  }, [blank, rejected, available, solved, typing, bank, revealed]);
  if (!question || !item) return null;

  const originalIndex = retryMistakeIndex === undefined ? undefined : round.mistakes[retryMistakeIndex]?.originalOptionIndex;
  const options = drill && !typing ? retryOptions(item, originalIndex) : item.options;
  const letters = bank ? [...new Set(item.targetWord.normalize('NFC').toLowerCase())].sort() : [];
  const disabled = !available || solved;
  const hidden = new Set(solved ? [] : question.items.slice(drill ? 0 : blank).map(item => wordKey(item.targetWord)));

  function answer(choice: string) {
    const value = choice.trim();
    if (!available || solved || !item || !question || !value || rejected.includes(value)) return;
    const target = normalizeText(item.targetWord);
    const correct = target ? normalizeText(value) === target : value === item.targetWord;
    onAnswer({ value, target: item.targetWord, wordIndex: item.wordIndex,
      originalOptionIndex: !typing && !drill ? item.correctOptionIndex : undefined,
      targets: Array.from(question.targetIndices), correct, last: !!drill || blank + 1 === question.items.length });
    if (correct) {
      setTyped('');
      setHint(false);
    }
  }

  const initial = hint && canHint ? [...item.targetWord][0] : '';
  const gapText = revealed ? item.targetWord : initial + '____';
  const guidance = typing && initial && !revealed && !solved
    ? <small id="word-guidance">Enter the whole {question.isPhrase ? 'phrase' : 'word'}, including “{initial}”.</small>
    : typing && !disabled && canHint && !bank && !typed && !revealed
      ? <small id="word-guidance">With a remote, move right to Letters (assisted) and press OK.</small>
      : null;
  const starterQuiz = isStarter && !typing;
  return <section className="exercise controls" ref={panel}>
    <span className="points">{round.assisted && !drill && "Assisted · "}{points(round)} pts</span>
    {drill ? <span className="eyebrow">Missed word {drill.index + 1} of {drill.total}</span>
    : <span className="eyebrow">Question {index + 1}/{cues.length}
      {' · Blank ' + (blank + 1) + '/' + question.items.length}</span>}
    <h2 dir="auto" style={{ whiteSpace: 'pre-wrap' }} className={cue.text.length > 85 ? 'long' : ''}>
      {question.words.map((word, i) => <span key={i}>
        {question.separators[i]}
        {i === item.wordIndex ? <strong ref={gap}>{solved ? word : gapText}</strong>
          : !drill && i > item.wordIndex && question.targetIndices.has(i) ? '____'
          : hidden.has(wordKey(word)) ? '…' : word}
      </span>)}{question.separators[question.words.length]}
    </h2>
    <span role="status" ref={feedback} tabIndex={solved ? -1 : undefined} className="eyebrow">
      {!available ? 'Waiting for playback' : solved ? 'Correct!' : revealed ? (question.isPhrase ? 'Retype the phrase' : 'Retype the word')
        : !rejected.length ? (question.isPhrase ? 'Fill the whole phrase' : typing && mode === 'multiple-choice' ? 'Type the missing word' : 'Fill the gap')
        : typing && typed.trim() !== rejected.at(-1) ? 'Previous answer incorrect · Try again' : 'Try again'}
    </span>
    {!bank && guidance}
    {!typing ? [0, 2].map(start =>
      <div className="choices" key={start} data-row>
        {options.slice(start, start + 2).map((option, idx) =>
          <button key={idx} disabled={!available || solved || rejected.includes(option)}
            className={rejected.includes(option) ? 'wrong' : solved && option === item.targetWord ? 'correct' : ''}
            onClick={() => answer(option)}>{option}</button>)}
      </div>
    ) : bank ? <div className="letter-bank">
      <p>Assisted · <b dir="auto">{typed || '____'}</b> {guidance}</p>
      {Array.from({ length: Math.ceil(letters.length / 6) }, (_, row) =>
        <div key={row} data-row className="letters">
          {letters.slice(row * 6, row * 6 + 6).map(letter =>
            <button key={letter} disabled={disabled} onClick={() => edit(typed + letter)}>{letter}</button>)}
        </div>)}
      <div data-row>
        <button disabled={disabled} onClick={() => edit([...typed].slice(0, -1).join(''))}>Delete</button>
        <button disabled={disabled} type="submit" onClick={() => answer(typed)}>Check</button>
        <button disabled={disabled} onClick={() => setBank(false)}>Keyboard</button>
      </div>
      {onBankChange && <div data-row>
        <button disabled={disabled} aria-pressed={bankMode === 'continue'}
          onClick={() => onBankChange(bankMode === 'continue' ? 'current' : 'continue')}>
          Keep Letters on for later questions
          <span aria-hidden="true">{bankMode === 'continue' ? 'On' : 'Off'}</span>
        </button>
      </div>}
    </div> : <form data-row onSubmit={e => { e.preventDefault(); answer(typed); }}>
      <input ref={input} aria-describedby={guidance ? 'word-guidance' : undefined}
        placeholder={question.isPhrase ? 'Whole phrase' : 'Missing word'} value={typed} autoComplete="off" disabled={!available || solved}
        onChange={e => edit(e.target.value)} enterKeyHint="done" />
      <button disabled={!available || solved} type="submit">Check</button>
      <button disabled={!available || solved || !canHint || hint || revealed} type="button"
        onClick={() => { edit(typed, true); input.current?.focus(); }}>Hint</button>
      {reveal === 'available' && <button type="button" disabled={!available}
        onClick={() => {
          setTyped('');
          onReveal();
          input.current?.focus();
        }}>Reveal</button>}
      <button disabled={disabled || !canHint} type="button"
        aria-describedby={canHint ? 'letters-help' : undefined}
        onFocus={() => panel.current?.querySelector('#letters-help')?.scrollIntoView({ block: 'nearest' })}
        onClick={() => {
          setBank(true);
          if (!drill && !round.assisted) onAssist?.();
        }}>Letters</button>
    </form>}
    {typing && canHint && !bank && <small id="letters-help">
      {drill ? 'Revealing letters helps with practice. Your score stays the same.'
        : 'Revealing letters marks this answer as assisted. You can still earn points.'}
      {' The next question starts without Letters.'}
    </small>}
    {starterQuiz && !disabled && rejected.length > 0 &&
      <StarterClue line={index} wordIndex={item.wordIndex} />}
    {actions}
    {!drill && <small className="scoring-rule">{scoringRule}</small>}
  </section>;
}
