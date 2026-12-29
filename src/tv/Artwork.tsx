import { Music2 } from 'lucide-react';
import type { VideoProject } from '../types/transcript';
import { lessonIdentity } from '../features/persistence/home';
import train from './train.webp';

// Only music imports use the title — byline convention.
export function credits(project: VideoProject) {
  const identity = lessonIdentity(project);
  const split = project.tracks[0].format === 'lrc' ? identity.title.lastIndexOf(' — ') : -1;
  return split <= 0 ? { ...identity, artist: '' }
    : { ...identity, title: identity.title.slice(0, split), artist: identity.title.slice(split + 3) };
}

export function Artwork({ videoId, large = false }: { videoId: string; large?: boolean }) {
  const valid = /^[\w-]{11}$/.test(videoId);
  const url = valid ? `https://i.ytimg.com/vi/${videoId}/${large ? 'hq' : 'mq'}default.jpg` : '';
  return <span className="artwork" aria-hidden="true">
    {videoId && <Music2/>}
    {(!videoId || valid) && <img key={url} src={videoId ? url : train} alt=""
      loading={large ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer"
      onError={event => { event.currentTarget.hidden = true; }}/>}
  </span>;
}
