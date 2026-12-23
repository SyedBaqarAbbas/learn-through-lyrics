import { describe, it, expect } from 'vitest';
import { mergeShortCues, findMergedCueIndex } from './mergeShortCues';
import type { SubtitleCue } from '../../types/transcript';

function makeCue(id: string, index: number, startMs: number, endMs: number, text: string): SubtitleCue {
  return { id, index, startMs, endMs, text, normalizedText: text.toLowerCase() };
}

describe('mergeShortCues', () => {
  it('returns empty array for empty input', () => {
    expect(mergeShortCues([])).toEqual([]);
  });

  it('does not merge cues that are already >= 5s', () => {
    const cues = [
      makeCue('1', 0, 0, 6000, 'Hello world'),
      makeCue('2', 1, 6000, 12000, 'Goodbye world'),
    ];
    const merged = mergeShortCues(cues);
    expect(merged).toHaveLength(2);
    expect(merged[0].text).toBe('Hello world');
    expect(merged[1].text).toBe('Goodbye world');
  });

  it('merges a short cue with the next cue', () => {
    const cues = [
      makeCue('1', 0, 0, 2000, 'Short'),       // 2s - too short
      makeCue('2', 1, 2000, 8000, 'Long enough'), // 6s
    ];
    const merged = mergeShortCues(cues);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('1+2');
    expect(merged[0].startMs).toBe(0);
    expect(merged[0].endMs).toBe(8000);
    expect(merged[0].text).toBe('Short Long enough');
    expect(merged[0].index).toBe(0); // Uses first cue's index
  });

  it('merges multiple consecutive short cues', () => {
    const cues = [
      makeCue('1', 0, 0, 1000, 'One'),      // 1s
      makeCue('2', 1, 1000, 2000, 'Two'),    // 1s
      makeCue('3', 2, 2000, 3000, 'Three'),  // 1s
      makeCue('4', 3, 3000, 4000, 'Four'),   // 1s
      makeCue('5', 4, 4000, 6000, 'Five'),   // 2s -> total = 6s, >= 5s
    ];
    const merged = mergeShortCues(cues);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('1+2+3+4+5');
    expect(merged[0].startMs).toBe(0);
    expect(merged[0].endMs).toBe(6000);
    expect(merged[0].text).toBe('One Two Three Four Five');
  });

  it('keeps a short line separate from lyrics after a long silence', () => {
    const merged = mergeShortCues([
      makeCue('1', 0, 0, 1000, 'First'),
      makeCue('2', 1, 31000, 33000, 'Second'),
    ]);
    expect(merged.map(c => [c.startMs, c.endMs, c.sourceCount])).toEqual([[0, 1000, 1], [31000, 33000, 1]]);
  });

  it('preserves the furthest end of overlapping cues', () => {
    const merged = mergeShortCues([
      makeCue('1', 0, 0, 4000, 'Long'),
      makeCue('2', 1, 1000, 1500, 'Short'),
      makeCue('3', 2, 4500, 6000, 'Next'),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: '1+2+3', endMs: 6000, sourceCount: 3 });
    expect(mergeShortCues([
      makeCue('1', 0, 0, 4000, 'Long'),
      makeCue('2', 1, 1000, 1500, 'Short'),
    ])[0].endMs).toBe(4000);
  });

  it('handles mix of short and long cues', () => {
    const cues = [
      makeCue('1', 0, 0, 7000, 'Long one'),          // 7s - OK
      makeCue('2', 1, 7000, 9000, 'Short one'),       // 2s - needs merge
      makeCue('3', 2, 9000, 15000, 'Another long'),   // 6s - merged with 2
      makeCue('4', 3, 15000, 21000, 'Final long'),    // 6s - OK
    ];
    const merged = mergeShortCues(cues);
    expect(merged).toHaveLength(3);
    expect(merged[0].text).toBe('Long one');
    expect(merged[1].text).toBe('Short one Another long');
    expect(merged[1].startMs).toBe(7000);
    expect(merged[1].endMs).toBe(15000);
    expect(merged[2].text).toBe('Final long');
  });

  it('handles a single short cue (no next to merge with)', () => {
    const cues = [makeCue('1', 0, 0, 2000, 'Alone')];
    const merged = mergeShortCues(cues);
    expect(merged).toHaveLength(1);
    expect(merged[0].text).toBe('Alone');
    expect(merged[0].id).toBe('1');
  });

  it('last cue is short but nothing to merge with', () => {
    const cues = [
      makeCue('1', 0, 0, 6000, 'Long'),
      makeCue('2', 1, 6000, 8000, 'Short last'),
    ];
    const merged = mergeShortCues(cues);
    expect(merged).toHaveLength(2);
    expect(merged[0].text).toBe('Long');
    expect(merged[1].text).toBe('Short last');
  });
});

describe('findMergedCueIndex', () => {
  const cues = [
    makeCue('a', 0, 0, 5000, 'First'),
    makeCue('b', 1, 5000, 10000, 'Second'),
    makeCue('c', 2, 10000, 15000, 'Third'),
  ];

  it('finds the correct cue for a time within range', () => {
    expect(findMergedCueIndex(cues, 2500)).toBe(0);
    expect(findMergedCueIndex(cues, 7500)).toBe(1);
    expect(findMergedCueIndex(cues, 12500)).toBe(2);
  });

  it('returns -1 for time before first cue', () => {
    const gappedCues = [makeCue('a', 0, 1000, 5000, 'First')];
    expect(findMergedCueIndex(gappedCues, 500)).toBe(-1);
  });

  it('handles boundary values', () => {
    expect(findMergedCueIndex(cues, 0)).toBe(0);     // start of first
    expect(findMergedCueIndex(cues, 5000)).toBe(0);   // endMs of first overlaps startMs of second
    expect(findMergedCueIndex(cues, 5001)).toBe(1);   // clearly in second
    expect(findMergedCueIndex(cues, 15000)).toBe(2);  // end of last
  });

  it('returns nearest preceding cue in a gap', () => {
    const gappedCues = [
      makeCue('a', 0, 0, 3000, 'First'),
      makeCue('b', 1, 5000, 10000, 'Second'),
    ];
    expect(findMergedCueIndex(gappedCues, 4000)).toBe(0); // In gap, nearest preceding
  });
});
