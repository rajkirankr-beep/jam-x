'use client';

import { useEffect, useRef, useState } from 'react';
import { SkipForward, Play, Pause, StopCircle } from 'lucide-react';
import type { QueueItem } from '@/types/database';

interface Props {
  track: QueueItem | null;
  isHost: boolean;
  onSkip: () => void;
  onTogglePlay: () => void;
  onEndRoom: () => void;
}

export default function NowPlayingCard({ track, isHost, onSkip, onTogglePlay, onEndRoom }: Props) {
  const [progress, setProgress] = useState(0); // 0–100
  const startRef = useRef<number>(Date.now());
  const durationRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);

  // Reset interpolation clock whenever track changes
  useEffect(() => {
    startRef.current = Date.now();
    durationRef.current = track?.duration_ms ?? 0;
    setProgress(0);
    setIsPlaying(true);
  }, [track?.id]);

  // rAF-driven progress interpolation
  useEffect(() => {
    if (!track || durationRef.current === 0) return;

    function tick() {
      const elapsed = Date.now() - startRef.current;
      const pct = Math.min((elapsed / durationRef.current) * 100, 100);
      setProgress(pct);
      if (pct < 100) {
        rafRef.current = requestAnimationFrame(tick);
      }
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [track?.id]);

  if (!track) {
    return (
      <div className="rounded-2xl bg-[#171A1D] border border-zinc-800 p-6 text-center">
        <p className="text-sm text-zinc-500 font-mono">Waiting for first track…</p>
      </div>
    );
  }

  const elapsed = Math.floor((progress / 100) * (track.duration_ms / 1000));
  const total = Math.floor(track.duration_ms / 1000);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="rounded-2xl bg-[#171A1D] border border-zinc-800 overflow-hidden">
      <div className="flex gap-4 p-4">
        {/* Album Art */}
        {track.album_art_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={track.album_art_url}
            alt={track.title}
            className="h-20 w-20 rounded-xl object-cover flex-shrink-0"
          />
        ) : (
          <div className="h-20 w-20 rounded-xl bg-zinc-800 flex-shrink-0" />
        )}

        {/* Info */}
        <div className="flex flex-col justify-between flex-1 min-w-0">
          <div>
            <p className="text-xs font-mono uppercase text-[#E2FF32] tracking-widest mb-0.5">
              Now Playing
            </p>
            <p className="font-semibold text-white truncate">{track.title}</p>
            <p className="text-sm text-zinc-400 truncate">{track.artist_name}</p>
          </div>
          {/* Timer */}
          <p className="text-xs font-mono text-zinc-500">
            {fmt(elapsed)} / {fmt(total)}
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-zinc-800">
        <div
          className="h-1 bg-[#E2FF32] transition-none"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Host controls */}
      {isHost && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-zinc-800">
          <button
            onClick={() => {
              setIsPlaying((p) => !p);
              onTogglePlay();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-mono text-zinc-300 hover:border-zinc-500 hover:text-white"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            onClick={onSkip}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-mono text-zinc-300 hover:border-zinc-500 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5" />
            Skip
          </button>

          <button
            onClick={onEndRoom}
            className="flex items-center gap-1.5 rounded-lg border border-red-900/60 px-3 py-2 text-xs font-mono text-red-400 hover:border-red-700 hover:text-red-300"
          >
            <StopCircle className="h-3.5 w-3.5" />
            End Room
          </button>
        </div>
      )}
    </div>
  );
}
