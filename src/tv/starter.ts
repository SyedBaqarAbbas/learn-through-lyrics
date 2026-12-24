import type { VideoProject } from '../types/transcript';
import { parseCsv } from '../features/transcripts/subtitleParser';

const lines = `Start,Duration,Text
0.38,3.2,We caught the last train to the sea.
4.4,3.3,The sky was pink above the trees.
8.37,3.1,I put my bag beside the door.
12.38,3.2,You spread a map across the floor.
16.34,3.2,We missed our stop by half a mile.
20.34,1.7,And walked back slowly.`;

export const starter: VideoProject = {
  id: 'starter-train', title: 'The Last Train', youtubeVideoId: '', youtubeUrl: '',
  createdAt: '', updatedAt: '',
  tracks: [{
    id: 'train', languageName: 'English', languageCode: 'en',
    filename: 'train.csv', format: 'csv', cues: parseCsv(lines),
  }],
};

// Indexed like the starter clues, so even repeated words refer to the right noun.
const meanings = [
  [
    'The speaker and the other travellers.',
    'Got on the train in time.',
    'Identifies a specific train, the last one.',
    'Final, with no later departure.',
    'A vehicle that carries passengers on rails.',
    'Towards the destination.',
    'Refers to the sea as a familiar place.',
    'The large body of salt water by the coast.',
  ],
  [
    'Refers to the sky everyone can see.',
    'The space above the earth where clouds appear.',
    'Past form of “is”, linking the sky to its colour.',
    'A pale red colour.',
    'Higher than the trees.',
    'Points to the particular trees in view.',
    'Tall plants with trunks and branches.',
  ],
  [
    'The person telling the story.',
    'Placed the bag beside the door.',
    'Belonging to the speaker.',
    'A container for carrying belongings.',
    'Next to the door.',
    'Identifies a particular door.',
    'A panel that opens to let people enter or leave.',
  ],
  [
    'The person being spoken to.',
    'Opened the map out flat.',
    'Introduces one map for the first time.',
    'A drawing showing places and routes.',
    'Over a surface from one side towards the other.',
    'Identifies the floor of the room.',
    'The surface you walk on inside a room.',
  ],
  [
    'The speaker and the other travellers.',
    'Went past the intended stop by mistake.',
    'Belonging to the speaker and fellow travellers.',
    'The place where passengers get off.',
    'Introduces the distance past the stop.',
    'One of two equal parts.',
    'Means one in “half a mile”.',
    'A unit of distance equal to about 1.6 kilometres.',
  ],
  [
    'Connects the next action to the previous one.',
    'Travelled on foot.',
    'Towards a place you are returning to.',
    'At a gentle pace, without hurrying.',
  ],
];

export function starterMeaning(line: number, wordIndex: number) {
  return meanings[line]?.[wordIndex];
}
