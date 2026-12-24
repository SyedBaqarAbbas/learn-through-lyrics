// Label the language since imported subtitles may have no language metadata.
const glossary = new Map([
  ['toujours', 'French · always, still'],
  ['jamais', 'French · never, ever'],
  ['souvent', 'French · often'],
  ['encore', 'French · again, still'],
  ['où', 'French · where'],
  ['ici', 'French · here'],
  ['quand', 'French · when'],
  ['pourquoi', 'French · why'],
  ['papa', 'French · dad'],
  ['maman', 'French · mom'],
  ['père', 'French · father'],
  ['mère', 'French · mother'],
  ['enfant', 'French · child'],
  ['monde', 'French · world'],
  ['amour', 'French · love'],
  ['cœur', 'French · heart'],
  ['vie', 'French · life'],
  ['jour', 'French · day'],
  ['nuit', 'French · night'],
  ['love', 'English · deep affection'],
  ['always', 'English · every time'],
  ['hello', 'English · a greeting'],
  ['world', 'English · the earth or its people'],
]);

export function lookupMeaning(word: string) {
  const term = word.normalize().toLowerCase().replace(/^[^\p{L}]+|[^\p{L}\p{M}]+$/gu, '');
  return { term, meaning: glossary.get(term) };
}
