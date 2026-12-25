import { describe, it, expect } from 'vitest';
import { parseSubtitleFile, parseSrt, parseVtt, normalizeText, parseTimestampToMs } from './subtitleParser';

describe('Subtitle Parser', () => {
  describe('Timestamp Conversion', () => {
    it('converts HH:MM:SS,mmm timestamp to ms', () => {
      expect(parseTimestampToMs('01:02:03,456')).toBe(3723456);
    });

    it('converts MM:SS.mmm timestamp to ms', () => {
      expect(parseTimestampToMs('02:05.100')).toBe(125100);
    });
  });

  describe('Text Normalization', () => {
    it('normalizes case, punctuation, quotes, and spaces', () => {
      expect(normalizeText("Hello, World! It's a BEAUTIFUL day...")).toBe("hello world it's a beautiful day");
      expect(normalizeText("C'est l’amour!")).toBe("c'est l'amour");
    });
  });

  describe('SRT Parsing', () => {
    it('parses valid SRT string correctly', () => {
      const srt = `1
00:00:01,000 --> 00:00:04,000
First subtitle line

2
00:00:04,500 --> 00:00:08,000
Second subtitle line`;

      const cues = parseSrt(srt);
      expect(cues).toHaveLength(2);
      expect(cues[0].startMs).toBe(1000);
      expect(cues[0].endMs).toBe(4000);
      expect(cues[0].text).toBe('First subtitle line');
      expect(cues[0].normalizedText).toBe('first subtitle line');
    });

    it('handles multiline cues and HTML formatting tags in SRT', () => {
      const srt = `1
00:01:00,000 --> 00:01:05,000
<b>Line 1 of cue</b>
<i>Line 2 of cue</i>`;

      const cues = parseSrt(srt);
      expect(cues[0].text).toBe('Line 1 of cue Line 2 of cue');
      expect(cues[0].normalizedText).toBe('line 1 of cue line 2 of cue');
    });

    it('handles missing cue numbers gracefully', () => {
      const srt = `00:00:02,000 --> 00:00:05,000
No cue number here

00:00:06,000 --> 00:00:09,000
Another line`;

      const cues = parseSrt(srt);
      expect(cues).toHaveLength(2);
      expect(cues[0].text).toBe('No cue number here');
    });
  });

  describe('WebVTT Parsing', () => {
    it('parses valid WebVTT string', () => {
      const vtt = `WEBVTT

00:00.500 --> 00:03.000 align:middle
Welcome to LTL!

00:03.500 --> 00:07.000
Learn languages through lyrics.`;

      const cues = parseVtt(vtt);
      expect(cues).toHaveLength(2);
      expect(cues[0].startMs).toBe(500);
      expect(cues[0].endMs).toBe(3000);
      expect(cues[0].text).toBe('Welcome to LTL!');
    });

    it('throws error for invalid WebVTT without header', () => {
      expect(() => parseVtt('Not a vtt header\n00:01.000 --> 00:02.000\nHi')).toThrow();
    });
  });

  describe('CSV Parsing', () => {
    it('reports all invalid times in the example before returning any cues', () => {
      const csv = 'Start,Duration,Text\n0,3,Hola\ninvalid,-3,No\n300,3,Fin';
      expect(() => parseSubtitleFile(csv, 'test.csv', 19_000))
        .toThrow(/row 3.*Start.*Duration[\s\S]*row 4.*19 seconds/i);
    });

    it.each(['', '-1', '1s', 'Infinity', '0x10', '1:60', '00:90:00', '00:bad', '-1:02', '::'])(
      'rejects an invalid Start "%s" and counts blank lines in the row number',
      start => {
        const csv = '\uFEFFStart,Duration,Text\r\n\r\n' + start + ',1,Line';
        expect(() => parseSubtitleFile(csv, 'test.csv')).toThrow(/row 3.*Start/i);
      },
    );

    it.each(['', '0', '-1', '2min', 'NaN', '00:00', '0:-1', '1:02oops'])(
      'rejects an invalid Duration "%s" even when the runtime is unknown',
      duration => {
        const csv = 'Start,Duration,Text\n0,' + duration + ',Line';
        expect(() => parseSubtitleFile(csv, 'test.csv')).toThrow(/row 2.*Duration/i);
      },
    );

    it('checks explicit End times against Start', () => {
      expect(() => parseSubtitleFile('Start,End,Text\n2,2,Line', 'test.csv')).toThrow(/row 2.*End/i);
      expect(() => parseSubtitleFile('Start,End,Text\n2,invalid,Line', 'test.csv')).toThrow(/row 2.*End/i);
    });

    it('preserves zero and fractional times, including short cues ending exactly at the runtime', () => {
      const csv = 'Start,Duration,Text\n0,.125,First\n"00:18,750",0.25,Last';
      expect(parseSubtitleFile(csv, 'test.csv', 19_000)).toMatchObject([
        { startMs: 0, endMs: 125 },
        { startMs: 18_750, endMs: 19_000 },
      ]);
    });

    it.each(['19,1', '18.75,.251'])('flags a cue outside the recording (%s)', times => {
      const csv = 'Start,Duration,Text\n' + times + ',Line';
      expect(() => parseSubtitleFile(csv, 'test.csv', 19_000)).toThrow(/row 2.*19 seconds/i);
    });

    it.each([undefined, 0, NaN, Infinity])('allows valid times when runtime is unknown (%s)', duration => {
      const csv = 'Start,End,Text\n300,301.5,Line';
      expect(parseSubtitleFile(csv, 'test.csv', duration)).toMatchObject([{ startMs: 300_000, endMs: 301_500 }]);
    });

    it('parses CSV with Start, Duration, Text columns', () => {
      const csv = `Start,Duration,Text
1.5,3.2,"Hello, welcome to LTL!"
5.0,4.0,"Learn languages through music"`;

      const cues = parseSubtitleFile(csv, 'transcript.csv');
      expect(cues).toHaveLength(2);
      expect(cues[0].startMs).toBe(1500);
      expect(cues[0].endMs).toBe(4700);
      expect(cues[0].text).toBe('Hello, welcome to LTL!');
      expect(cues[0].normalizedText).toBe('hello welcome to ltl');

      expect(cues[1].startMs).toBe(5000);
      expect(cues[1].endMs).toBe(9000);
    });

    it('parses CSV with timestamp strings and quoted text', () => {
      const csv = `Start,Duration,Text
00:00:02.500,00:00:03.000,"Sing along with lyrics"`;

      const cues = parseSubtitleFile(csv, 'transcript.csv');
      expect(cues[0].startMs).toBe(2500);
      expect(cues[0].endMs).toBe(5500);
      expect(cues[0].text).toBe('Sing along with lyrics');
    });
  });

  describe('Unicode & Multilingual Subtitles', () => {
    it('parses Korean subtitles', () => {
      const srt = `1
00:00:01,000 --> 00:00:03,000
안녕하세요! 가사를 통해 언어를 배워보세요.`;

      const cues = parseSubtitleFile(srt, 'korean.srt');
      expect(cues[0].text).toBe('안녕하세요! 가사를 통해 언어를 배워보세요.');
      expect(cues[0].normalizedText).toBe('안녕하세요 가사를 통해 언어를 배워보세요');
    });

    it('parses Japanese subtitles', () => {
      const vtt = `WEBVTT

00:01.000 --> 00:04.000
こんにちは！音楽で外国語を学ぼう。`;

      const cues = parseSubtitleFile(vtt, 'japanese.vtt');
      expect(cues[0].text).toBe('こんにちは！音楽で外国語を学ぼう。');
    });

    it('parses Arabic subtitles', () => {
      const srt = `1
00:00:02,000 --> 00:00:05,000
مرحبا بكم في التطبيق التعلم!`;

      const cues = parseSubtitleFile(srt, 'arabic.srt');
      expect(cues[0].text).toBe('مرحبا بكم في التطبيق التعلم!');
    });
  });

  describe('Validation & Edge Cases', () => {
    it('throws error on empty file', () => {
      expect(() => parseSubtitleFile('', 'test.srt')).toThrow('Subtitle file is empty.');
    });

    it('throws error when no valid cues found', () => {
      expect(() => parseSubtitleFile('Random text with no timestamps', 'test.srt')).toThrow('No valid subtitle cues found in file.');
    });

    it('sorts overlapping or out-of-order cues chronologically', () => {
      const srt = `1
00:00:10,000 --> 00:00:15,000
Second cue chronologically

2
00:00:01,000 --> 00:00:05,000
First cue chronologically`;

      const cues = parseSubtitleFile(srt, 'out-of-order.srt');
      expect(cues[0].text).toBe('First cue chronologically');
      expect(cues[1].text).toBe('Second cue chronologically');
    });
  });
});
