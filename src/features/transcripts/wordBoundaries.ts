const scripts: [RegExp, string][] = [
  [/\p{Script=Hiragana}|\p{Script=Katakana}/u, 'ja'],
  [/\p{Script=Han}/u, 'zh'],
  [/\p{Script=Thai}/u, 'th'],
  [/\p{Script=Lao}/u, 'lo'],
  [/\p{Script=Khmer}/u, 'km'],
  [/\p{Script=Myanmar}/u, 'my'],
];

export function scriptLanguage(text: string) {
  return scripts.find(([pattern]) => pattern.test(text))?.[1];
}

// Reuse dictionaries across the vocabulary pass, but detect scripts per cue.
// Older attempts used the track tag alone to determine all option indices.
export function cueSplitter(languageCode?: string, autoSegment = true) {
  const tag = languageCode?.split(/[-_]/)[0].toLowerCase();
  const tagged = tag && ['zh', 'ja', 'th', 'lo', 'km', 'my', 'yue'].includes(tag) ? tag : undefined;
  const dictionaries = new Map<string, Intl.Segmenter>();
  return (text: string) => {
    const words: string[] = [];
    const separators: string[] = [];
    let end = 0;
    function add(word: string, index: number) {
      separators.push(text.slice(end, index));
      words.push(word);
      end = index + word.length;
    }

    const script = autoSegment ? scriptLanguage(text) : tagged;
    if (script && typeof Intl.Segmenter === 'function') {
      const language = tagged ?? script;
      try {
        let dictionary = dictionaries.get(language);
        if (!dictionary) {
          dictionary = new Intl.Segmenter(language, { granularity: 'word' });
          dictionaries.set(language, dictionary);
        }
        for (const part of dictionary.segment(text)) {
          if (!part.isWordLike) continue;
          // Keep compounds in the spaced portion of a bilingual caption intact.
          if (autoSegment && /^[-‐‑'’]$/u.test(text.slice(end, part.index))
            && /\p{Script=Latin}$/u.test(words.at(-1) ?? '') && /^\p{Script=Latin}/u.test(part.segment)) {
            words[words.length - 1] += text.slice(end, part.index) + part.segment;
            end = part.index + part.segment.length;
          } else {
            add(part.segment, part.index);
          }
        }
      } catch {
        // A missing or incomplete implementation cannot provide safe indices.
        words.length = 0;
        separators.length = 0;
        end = 0;
      }
    } else if (!script) {
      for (const match of text.matchAll(/\S+/g)) add(match[0], match.index);
    }
    const fallback = !words.length && !!text.trim();
    if (fallback) {
      const phrase = autoSegment && text.match(/[\p{L}\p{N}](?:[\s\S]*[\p{L}\p{M}\p{N}])?/u);
      if (phrase) add(phrase[0], phrase.index!);
      else add(text.trim(), text.search(/\S/));
    }
    separators.push(text.slice(end));
    // Tagged quizzes historically call a single target the whole phrase.
    // A detected standalone word still supports lookup and ordinary word hints.
    const isPhrase = fallback || (!!script && !!tagged && words.length === 1);
    return { words, separators, isPhrase, fallback };
  };
}
