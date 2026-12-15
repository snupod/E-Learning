import { useEffect, useRef, useState } from 'react';
import { VideoWatch } from '../lib/video-watch.js';
import { recordSessionActivity } from '../lib/api.js';

type Player = {
  getCurrentTime(): number;
  getDuration(): number;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
  seekTo(position: number, allow: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  destroy(): void;
};
type YoutubeAPI = {
  Player: new (element: HTMLElement, options: Record<string, unknown>) => Player;
};
const youtubeWindow = window as typeof window & {
  YT?: YoutubeAPI;
  onYouTubeIframeAPIReady?: () => void;
};
let loading: Promise<YoutubeAPI> | undefined;
function loadYoutube() {
  if (youtubeWindow.YT?.Player) return Promise.resolve(youtubeWindow.YT);
  return (loading ??= new Promise<YoutubeAPI>((resolve, reject) => {
    const previous = youtubeWindow.onYouTubeIframeAPIReady;
    youtubeWindow.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(youtubeWindow.YT!);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      loading = undefined;
      reject(new Error('YouTube gagal dimuat'));
    };
    document.head.appendChild(script);
  }));
}

export function LessonYoutube({
  url,
  title,
  onProgress,
  onFinished,
  allowSeeking = false,
}: {
  allowSeeking?: boolean;
  url: string;
  title: string;
  onProgress: (position: number, duration: number) => void;
  onFinished: (position: number, duration: number) => void;
}) {
  const seekingAllowed = useRef(allowSeeking);
  seekingAllowed.current = allowSeeking;
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  const callbacks = useRef({ onProgress, onFinished });
  useEffect(() => {
    callbacks.current = { onProgress, onFinished };
  }, [onProgress, onFinished]);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let running = false;
    let finished = false;
    const watch = new VideoWatch();
    const sample = (player: Player, ending = false) => {
      if (running) recordSessionActivity();
      if (player.getPlaybackRate() !== 1) player.setPlaybackRate(1);
      const position = player.getCurrentTime();
      setPosition(position);
      setDuration(player.getDuration());
      if (!seekingAllowed.current && !watch.update(position, running || ending)) {
        player.seekTo(watch.position, true);
        return false;
      }
      callbacks.current.onProgress(position, player.getDuration());
      return true;
    };
    void loadYoutube()
      .then((api) => {
        if (disposed || !host.current) return;
        const mount = document.createElement('div');
        host.current.appendChild(mount);
        const player = new api.Player(mount, {
          videoId: new URL(url).pathname.split('/').pop(),
          width: '100%',
          height: '100%',
          playerVars: { controls: 0, disablekb: 1, fs: 0, playsinline: 1, origin: location.origin },
          events: {
            onReady: () => {
              if (disposed) return;
              player.setPlaybackRate(1);
              setReady(true);
              callbacks.current.onProgress(0, player.getDuration());
              timer = setInterval(() => {
                if (running) sample(player);
              }, 200);
            },
            onStateChange: ({ data }: { data: number }) => {
              if (disposed) return;
              if (data === 1) {
                watch.playing();
                running = true;
                setPlaying(true);
              } else if (data === 0) {
                const valid = sample(player, true);
                running = false;
                setPlaying(false);
                if (
                  valid &&
                  (seekingAllowed.current || watch.finished(player.getDuration())) &&
                  !finished
                ) {
                  finished = true;
                  callbacks.current.onFinished(watch.position, player.getDuration());
                }
              } else {
                if (running) sample(player);
                running = false;
                setPlaying(false);
              }
            },
            onPlaybackRateChange: () => {
              if (player.getPlaybackRate() !== 1) player.setPlaybackRate(1);
            },
            onError: () => setError(true),
          },
        });
        playerRef.current = player;
      })
      .catch(() => {
        if (!disposed) setError(true);
      });
    return () => {
      disposed = true;
      clearInterval(timer);
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [url]);
  return (
    <div className="bg-black">
      <div
        ref={host}
        aria-label={title}
        className="pointer-events-none aspect-video w-full min-h-[200px] [&_iframe]:h-full [&_iframe]:w-full"
        inert
      />
      {allowSeeking && (
        <input
          type="range"
          aria-label="Posisi video YouTube"
          min={0}
          max={duration}
          step={0.1}
          value={position}
          className="w-full"
          onChange={(e) => {
            const next = Number(e.target.value);
            playerRef.current?.seekTo(next, true);
            setPosition(next);
          }}
        />
      )}
      <div className="flex items-center gap-3 px-4 py-3 text-sm text-white">
        {error ? (
          <p>Video gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>
        ) : (
          <button
            type="button"
            disabled={!ready}
            onClick={() =>
              playing ? playerRef.current?.pauseVideo() : playerRef.current?.playVideo()
            }
            className="rounded border border-white/40 px-3 py-1 disabled:opacity-50"
          >
            {playing ? 'Jeda video' : 'Putar video'}
          </button>
        )}
      </div>
    </div>
  );
}
