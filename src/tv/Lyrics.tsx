import { Fragment, useEffect, useMemo, useRef } from 'react';
import { calculateActiveWordIndex } from '../features/transcripts/WordHighlighter';
import { cueSplitter } from '../features/transcripts/wordBoundaries';
import type { SubtitleCue } from '../types/transcript';

interface Props {
  cue: SubtitleCue;
  cues: SubtitleCue[];
  language?: string;
  index: number;
  time: number;
  replay: boolean;
}

export function Lyrics({ cue, cues, language, index, time, replay }: Props) {
  const line = useRef<HTMLHeadingElement>(null);
  const { words, separators } = useMemo(() => cueSplitter(language)(cue.text), [cue.text, language]);
  const active = calculateActiveWordIndex(cue, time, words.length);
  const elapsed = (time - cue.startMs) / Math.max(1, cue.endMs - cue.startMs);
  const fill = Math.min(1, Math.max(0, elapsed * words.length - active));
  useEffect(() => {
    const el = line.current;
    if (!el || el.scrollHeight <= el.clientHeight) return;
    const word = el.querySelector('.now');
    if (word) word.scrollIntoView({ block: 'nearest' });
    else el.scrollTop = 0;
  }, [active, cue]);

  return <section className="lyrics">
    <span className="eyebrow">{replay ? 'Replay phrase · Question ' + (index + 1)
      : 'Line ' + (index + 1) + ' of ' + cues.length}</span>
    <div className="verse" key={cue.id}>
      {!replay && <div className="before" aria-hidden="true">
        {cues.slice(Math.max(0, index - 2), index).map(line => <p key={line.id} dir="auto">{line.text}</p>)}
      </div>}
      <h2 ref={line} dir="auto" className={cue.text.length > 65 ? 'long' : ''}>
        {words.map((word, i) => <Fragment key={i}>
          {separators[i]}
          <span className={i === active ? 'now' : i < active ? 'spoken' : 'future'}
            style={i === active ? { backgroundSize: fill * 100 + '% 100%' } : undefined}>{word}</span>
        </Fragment>)}{separators[words.length]}
      </h2>
      {!replay && <div className="after" aria-hidden="true">
        {cues.slice(index + 1, index + 3).map(line => <p key={line.id} dir="auto">{line.text}</p>)}
      </div>}
    </div>
  </section>;
}
