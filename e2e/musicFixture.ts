export const song = {
  videoId: 'abcdefghijk', title: 'Test Song', byline: 'Example & Guest', artist: 'Example', duration: 135,
};
export const projectTitle = 'Test Song — Example & Guest';
export const track = {
  id: 'lrclib-47', filename: 'lrclib-47.lrc', format: 'lrc',
  languageName: 'Synced lyrics · LRCLIB', languageCode: 'und',
  cues: [
    { id: 'a', index: 0, text: 'The first line', normalizedText: 'the first line', startMs: 0, endMs: 6000 },
    { id: 'b', index: 1, text: 'The second line', normalizedText: 'the second line', startMs: 6000, endMs: 11000 },
  ],
};

export const briefing = {
  videoId: 'report00001', title: 'Weather briefing', artist: 'Forecast desk', byline: 'Forecast desk', duration: 65,
};
export const briefings = [briefing, briefing, { ...briefing, videoId: 'report00002' },
  { ...briefing, videoId: 'report00003', detail: 'Evening edition' }];
