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
