import { useState } from 'react';

// One clue per word, in the order of the six starter sentences. TV can
// select any word, including short function words on higher difficulties.
const clues = [
  [
    'The speaker travelled with others. Use a plural subject that includes the speaker.',
    'Use a past-tense verb for getting on board in time.',
    'Only one departure was left. Use a definite article.',
    'No more departures followed this one. Which adjective means final?',
    'Think of a vehicle that runs on rails and leaves at scheduled times.',
    'A destination follows. Choose a preposition that points towards it.',
    'English usually uses a definite article when naming this body of water.',
    'Think of a place on the coast where waves reach the shore.',
  ],
  [
    'Use a definite article for something everyone outdoors can see.',
    'Look up past the treetops. What changes colour at sunset?',
    'Link a singular subject to a colour in the past tense.',
    'The missing adjective describes a colour you might see at sunset.',
    'Which preposition places something higher than the treetops?',
    'Use a definite article for a particular group of plants.',
    'Think of tall plants with trunks and branches. Use a plural noun.',
  ],
  [
    'The speaker is describing a personal action. Use a singular subject pronoun.',
    'The speaker moves an object to a new location. Choose an action verb that can take “my bag” as its object.',
    'The item belongs to the speaker. Use a possessive before the noun.',
    'What could a traveller carry belongings in and set down on arrival?',
    'Choose a preposition meaning next to something.',
    'Use a definite article for a specific entrance.',
    'Think of what swings open when someone enters a room.',
  ],
  [
    'The speaker is addressing another person. Choose a subject pronoun.',
    'Use an action verb for opening something out flat over a surface.',
    'Introduce one unspecified object with an indefinite article.',
    'What could a traveller unfold to see roads and routes?',
    'Choose a preposition showing that something extends from one side to another.',
    'Use a definite article for a particular surface in the room.',
    'Think of the indoor surface under your feet.',
  ],
  [
    'Choose a plural subject that includes the speaker and other travellers.',
    'Use a past-tense verb for going past a destination by mistake.',
    'Use a possessive that includes the speaker and fellow travellers.',
    'Where do passengers normally get off along a route?',
    'Choose a preposition introducing how far off the travellers were.',
    'Think of the fraction you get when you divide one distance into two equal parts.',
    'Use the indefinite article before a consonant sound.',
    'Choose a unit of distance longer than a kilometre.',
  ],
  [
    'Use a conjunction to add another action to the previous sentence.',
    'Use a past-tense verb for travelling on foot.',
    'Which direction word suggests returning to a place already passed?',
    'Choose an adverb of pace that suggests taking your time.',
  ],
];

function showClue(node: HTMLParagraphElement | null) {
  node?.scrollIntoView?.({ block: 'nearest' });
}

export function StarterClue({ line, wordIndex }: { line: number; wordIndex: number }) {
  const [open, setOpen] = useState(false);
  const clue = clues[line]?.[wordIndex];
  if (!clue) return null;

  return (
    <div data-row className="mt-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="rounded-xl px-4 py-2 font-semibold text-indigo-200 hover:bg-slate-800 focus-visible:ring-2">
        {open ? 'Hide clue' : 'Show clue'}
      </button>
      {open && <p role="note" aria-live="polite" ref={showClue}>{clue}</p>}
    </div>
  );
}
