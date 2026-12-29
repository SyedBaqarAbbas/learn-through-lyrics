import { useEffect, useEffectEvent, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import type { VideoPlayerAdapter, PlayerState } from '../../types/player';
import type { YTPlayer } from '../../types/youtube';
import { LoaderIcon, AlertTriangleIcon, PlayIcon, PauseIcon } from '../../components/icons';

interface YouTubePlayerProps {
  videoId: string;
  embedded?: boolean;
  onPlaybackRateChange?: (rate: number) => void;
  onStateChange?: (state: PlayerState) => void;
  onReady?: (adapter: VideoPlayerAdapter) => void;
  onError?: (errorMessage: string) => void;
  onTogglePlay?: () => void;
  className?: string;
}

let apiLoadingPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(signal?: AbortSignal): Promise<void> {
  if (window.YT && window.YT.Player) {
    return Promise.resolve();
  }

  if (apiLoadingPromise) {
    return apiLoadingPromise;
  }

  apiLoadingPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const tag = existingScript || document.createElement('script');
    const previousCallback = window.onYouTubeIframeAPIReady;
    const clear = () => {
      tag.removeEventListener('error', fail);
      signal?.removeEventListener('abort', fail);
      window.onYouTubeIframeAPIReady = previousCallback;
      apiLoadingPromise = null;
    };
    const fail = () => {
      clear();
      if (!existingScript) tag.remove();
      reject(new Error('Could not connect to YouTube.'));
    };
    tag.addEventListener('error', fail);
    signal?.addEventListener('abort', fail);
    window.onYouTubeIframeAPIReady = () => {
      clear();
      resolve();
      previousCallback?.();
    };
    if (!existingScript) {
      tag.setAttribute('src', 'https://www.youtube.com/iframe_api');
      document.head.appendChild(tag);
    }
  });

  return apiLoadingPromise;
}

export const YouTubePlayer = forwardRef<VideoPlayerAdapter, YouTubePlayerProps>(({
  videoId,
  embedded,
  onPlaybackRateChange,
  onStateChange,
  onReady,
  onError,
  onTogglePlay,
  className = '',
}, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const [playerState, setPlayerState] = useState<PlayerState>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isReady = useRef(false);
  const [showClickBadge, setShowClickBadge] = useState(false);

  const adapterRef = useRef<VideoPlayerAdapter>({
    play: () => playerRef.current?.playVideo(),
    pause: () => playerRef.current?.pauseVideo(),
    seekTo: (seconds: number) => playerRef.current?.seekTo(seconds, true),
    getCurrentTime: () => playerRef.current?.getCurrentTime() ?? 0,
    getDuration: () => playerRef.current?.getDuration() ?? 0,
    getAvailablePlaybackRates: () => playerRef.current?.getAvailablePlaybackRates?.(),
    setPlaybackRate: (rate: number) => playerRef.current?.setPlaybackRate(rate),
    isReady: () => isReady.current && !!playerRef.current,
  });

  useImperativeHandle(ref, () => adapterRef.current, []);
  const reportReady = useEffectEvent(() => onReady?.(adapterRef.current));
  const reportRate = useEffectEvent((rate: number) => onPlaybackRateChange?.(rate));
  const reportState = useEffectEvent((state: PlayerState) => onStateChange?.(state));
  const reportError = useEffectEvent((message: string) => onError?.(message));

  useEffect(() => {
    let isMounted = true;
    const playerContainerId = `yt-player-${videoId}-${Math.random().toString(36).substr(2, 9)}`;
    
    if (containerRef.current) {
      containerRef.current.innerHTML = `<div id="${playerContainerId}" class="w-full h-full"></div>`;
    }

    setPlayerState('loading');
    setErrorMessage(null);
    isReady.current = false;

    // The TV unmounts the embed on timeout. Cancel its pending script so
    // Retry makes a new request even if the old script never fired an event.
    const load = embedded ? new AbortController() : null;
    loadYouTubeIframeApi(load?.signal).then(() => {
      if (!isMounted) return;

      try {
        const player = new window.YT!.Player(playerContainerId, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 0,
            controls: 0,           // Hide native YouTube controls & seek bar
            cc_load_policy: 0,     // Force native YouTube subtitles/captions OFF
            cc_lang_pref: 'none',  // Disable caption language preference
            disablekb: 1,          // Disable YouTube keyboard shortcuts
            fs: 0,                 // Hide native fullscreen button
            iv_load_policy: 3,     // Hide annotations
            modestbranding: 1,     // Minimal YouTube branding
            rel: 0,                // Do not show external related videos
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!isMounted) return;
              isReady.current = true;
              setPlayerState('paused');

              // Turn off native YouTube captions module
              try {
                if (typeof (player as any).unloadModule === 'function') {
                  (player as any).unloadModule('captions');
                  (player as any).unloadModule('cc');
                }
                if (typeof (player as any).setOption === 'function') {
                  (player as any).setOption('captions', 'track', {});
                }
              } catch {
                // ignore
              }

              // Ensure iframe does not accept keyboard tab focus
              const iframe = containerRef.current?.querySelector('iframe');
              if (iframe) {
                iframe.setAttribute('tabindex', '-1');
                iframe.setAttribute('aria-hidden', 'true');
              }

              reportReady();
            },
            onPlaybackRateChange: (event) => {
              if (isMounted) reportRate(event.data);
            },
            onStateChange: (event) => {
              if (!isMounted) return;
              let state: PlayerState = 'paused';
              switch (event.data) {
                case window.YT?.PlayerState.PLAYING:
                  state = 'playing';
                  try {
                    if (typeof (playerRef.current as any)?.unloadModule === 'function') {
                      (playerRef.current as any).unloadModule('captions');
                      (playerRef.current as any).unloadModule('cc');
                    }
                  } catch {
                    // ignore
                  }
                  break;
                case window.YT?.PlayerState.PAUSED:
                  state = 'paused';
                  break;
                case window.YT?.PlayerState.BUFFERING:
                  state = 'buffering';
                  break;
                case window.YT?.PlayerState.ENDED:
                  state = 'ended';
                  break;
                case window.YT?.PlayerState.CUED:
                  state = 'cued';
                  break;
                default:
                  state = 'unstarted';
              }
              setPlayerState(state);
              reportState(state);
            },
            onError: (event) => {
              if (!isMounted) return;
              isReady.current = false;
              let msg = 'Failed to load YouTube video.';
              if (event.data === 2) msg = 'Invalid YouTube video ID.';
              if (event.data === 5) msg = 'HTML5 player error on YouTube.';
              if (event.data === 100) msg = 'YouTube video not found or removed.';
              if (event.data === 101 || event.data === 150) {
                msg = 'Owner has disabled embedding for this video.';
              }
              setPlayerState('error');
              setErrorMessage(msg);
              reportError(msg);
            },
          },
        });
        playerRef.current = player;
      } catch {
        if (!isMounted) return;
        const msg = 'Error initializing YouTube Player.';
        setPlayerState('error');
        setErrorMessage(msg);
        reportError(msg);
      }
    }).catch((error: Error) => {
      if (!isMounted) return;
      setPlayerState('error');
      setErrorMessage(error.message);
      reportError(error.message);
    });

    return () => {
      isMounted = false;
      load?.abort();
      isReady.current = false;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore cleanup error
        }
        playerRef.current = null;
      }
    };
  }, [videoId, embedded]);

  if (embedded) {
    return (
      <div className="embed">
        <div ref={containerRef} />
        {playerState === 'loading' && <p>Connecting to YouTube…</p>}
        {errorMessage && <p>{errorMessage}</p>}
      </div>
    );
  }

  const handleContainerClick = () => {
    if (playerState === 'loading' || playerState === 'error') return;

    if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
      (document.activeElement as HTMLElement).blur();
      window.focus();
    }

    if (playerState === 'playing') {
      adapterRef.current.pause();
    } else {
      adapterRef.current.play();
    }

    setShowClickBadge(true);
    setTimeout(() => setShowClickBadge(false), 800);
    onTogglePlay?.();
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`web-recording relative w-full aspect-video bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-800/80 cursor-pointer group select-none ${className}`}
      title="Click to Play/Pause"
    >
      <div ref={containerRef} className="w-full h-full pointer-events-none" />

      {/* Transparent Click Surface */}
      <div className="absolute inset-0 z-10 bg-transparent" />

      {/* Centered Play/Pause Click Indicator Badge */}
      {(showClickBadge || playerState === 'paused') && playerState !== 'loading' && playerState !== 'error' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/20 backdrop-blur-[2px] transition-all duration-200">
          <div className="p-5 bg-slate-900/90 border border-slate-700/80 rounded-full text-indigo-400 shadow-2xl group-hover:scale-110 transition-transform">
            {playerState === 'playing' ? (
              <PauseIcon className="w-8 h-8 fill-current" />
            ) : (
              <PlayIcon className="w-8 h-8 fill-current translate-x-0.5" />
            )}
          </div>
        </div>
      )}

      {playerState === 'loading' && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-slate-300 z-30">
          <LoaderIcon className="w-8 h-8 text-indigo-400" />
          <p className="text-sm font-medium">Loading YouTube player...</p>
        </div>
      )}

      {playerState === 'error' && (
        <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center gap-3 z-30">
          <div className="p-3 bg-red-500/10 rounded-full text-red-400 border border-red-500/20">
            <AlertTriangleIcon className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-semibold text-slate-100">Unable to play video</h3>
          <p className="text-sm text-slate-400 max-w-md">{errorMessage || 'YouTube video could not be loaded.'}</p>
        </div>
      )}
    </div>
  );
});

YouTubePlayer.displayName = 'YouTubePlayer';
