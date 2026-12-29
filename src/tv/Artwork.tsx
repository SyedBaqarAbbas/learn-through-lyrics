import { useEffect, useRef } from 'react';
import { YOUTUBE_ID_REGEX } from '../features/video/youtubeUrl';
import { Music2 } from 'lucide-react';
import train from './train.webp';

function imageSource(videoId: string, size: 'mq' | 'hq' | 'maxres' = 'mq') {
  if (!videoId) return train;
  if (YOUTUBE_ID_REGEX.test(videoId)) return `https://i.ytimg.com/vi/${videoId}/${size}default.jpg`;
}

// Interpolate a tiny copy of the thumbnail once per track. This keeps full-screen
// blur out of the TV compositor during playback and never reads cross-origin pixels.
export function Atmosphere({ videoId }: { videoId: string }) {
  const wash = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const url = imageSource(videoId);
    if (!url) return;
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      const context = wash.current?.getContext('2d');
      if (!context) return;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, 5, 4);
    };
    image.src = url;
    return () => { image.onload = null; };
  }, [videoId]);
  return <div className="atmosphere" aria-hidden="true"><canvas ref={wash} width="5" height="4"/></div>;
}

export function Artwork({ videoId, large = false }: { videoId: string; large?: boolean }) {
  const url = imageSource(videoId, large ? 'maxres' : 'mq');
  function fallback(image: HTMLImageElement) {
    const smaller = large && videoId && imageSource(videoId, 'hq');
    if (smaller && image.src === url) image.src = smaller;
    else image.hidden = true;
  }
  return <span className="artwork" aria-hidden="true">
    {videoId && <Music2/>}
    {url && <img key={url} src={url} alt=""
      loading={large ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer"
      onLoad={event => {
        // Some recordings serve a 120px placeholder instead of a missing image error.
        if (large && videoId && event.currentTarget.naturalWidth <= 120) fallback(event.currentTarget);
      }}
      onError={event => fallback(event.currentTarget)}/>}
  </span>;
}
