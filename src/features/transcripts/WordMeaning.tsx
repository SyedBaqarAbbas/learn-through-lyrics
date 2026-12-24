import { useId, useRef, useState } from 'react';
import { lookupMeaning } from './glossary';

// Only offer a dictionary link for one word, never a multi-word lyric.
function singleWord(term: string) {
  if (typeof Intl.Segmenter !== 'function' || term.length > 64) return false;
  if (!/^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u.test(term)) return false;
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
  return term.split('-').every(part => {
    const segments = [...segmenter.segment(part)];
    return segments.length === 1 && segments[0].isWordLike;
  });
}

export function WordMeaning({ word, className }: { word: string; className: string }) {
  const [result, setResult] = useState<{ term: string; message: string; offerLink: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const term = word.normalize().toLowerCase().replace(/[‐‑]/g, '-').replace(/^[^\p{L}]+|[^\p{L}\p{M}]+$/gu, '');
  if (!term) return <span className={className}>{word}</span>;
  const open = result?.term === term;

  function showMeaning() {
    try {
      const meaning = lookupMeaning(term);
      setResult({
        term,
        message: meaning ?? 'Meaning unavailable in the offline glossary.',
        offerLink: !meaning && singleWord(term),
      });
    } catch {
      setResult({ term, message: 'Word lookup failed. Close and try again.', offerLink: false });
    }
  }

  function close() {
    setResult(null);
    trigger.current?.focus();
  }

  return (
    <span
      onClick={event => event.stopPropagation()}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setResult(null);
      }}
      onKeyDown={event => {
        if (!open) return;
        // Keep player shortcuts from moving the line while reading a meaning.
        event.stopPropagation();
        if (event.key === 'Escape') close();
      }}
    >
      <button
        type="button"
        ref={trigger}
        className={`${className} cursor-help underline decoration-dotted underline-offset-4 hover:text-indigo-200`}
        aria-label={`Meaning of ${word}`}
        aria-expanded={open}
        title="Show word meaning"
        onClick={open ? close : showMeaning}
      >
        {word}
      </button>
      {open && (
        <span className="inline-flex flex-wrap items-center gap-2 mx-2 rounded-lg bg-slate-950 px-3 py-2 text-sm font-normal tracking-normal text-slate-100">
          <span id={id}>{result.message}</span>
          <button type="button" autoFocus aria-describedby={id} onClick={close}
            className="cursor-pointer text-indigo-300 underline">
            Close meaning
          </button>
          {result.offerLink && (
            <a
              href={`https://en.wiktionary.org/wiki/${encodeURIComponent(term)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-300 underline"
            >
              Look up “{term}” on Wiktionary (new tab)
            </a>
          )}
        </span>
      )}
    </span>
  );
}
