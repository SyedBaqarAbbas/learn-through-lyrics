import { useId, useRef, useState } from 'react';
import { lookupMeaning } from './glossary';

// Only offer a dictionary link for one word, never a multi-word lyric.
function singleWord(term: string) {
  if (typeof Intl.Segmenter !== 'function' || term.length > 64) return false;
  const parts = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(term)];
  return parts.length === 1 && parts[0].isWordLike;
}

export function WordMeaning({ word, className }: { word: string; className: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { term, meaning } = lookupMeaning(word);
  if (!term) return <span className={className}>{word}</span>;

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <span
      onClick={event => event.stopPropagation()}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className={`${className} cursor-help underline decoration-dotted underline-offset-4 hover:text-indigo-200`}
        aria-label={`Meaning of ${word}`}
        aria-expanded={open}
        title="Show word meaning"
        onClick={() => setOpen(!open)}
      >
        {word}
      </button>
      {open && (
        <span className="inline-flex flex-wrap items-center gap-2 mx-2 rounded-lg bg-slate-950 px-3 py-2 text-sm font-normal tracking-normal text-slate-100">
          <span id={id}>{meaning ?? 'Meaning unavailable in the offline glossary.'}</span>
          <button type="button" autoFocus aria-describedby={id} onClick={close}
            className="cursor-pointer text-indigo-300 underline">
            Close meaning
          </button>
          {!meaning && singleWord(term) && (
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
