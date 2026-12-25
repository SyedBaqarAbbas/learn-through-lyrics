import './audioPanel.css';

// Decorative playback status only. No access to the audio stream.
export function PlaybackBars({ playing = false }: { playing?: boolean }) {
  return (
    <span aria-hidden="true" data-playing={playing} className="lesson-playback-bars">
      {[5, 11, 18, 9, 14, 22, 12, 16, 8, 13, 5].map((height, index) =>
        <span key={index} style={{ height, animationDelay: `-${index * 137}ms` }} />)}
    </span>
  );
}
