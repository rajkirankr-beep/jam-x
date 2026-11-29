'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { X, Search, Plus, Loader2 } from 'lucide-react';
import type { Participant } from '@/types/database';

interface SpotifyTrack {
  spotify_track_id: string;
  title: string;
  artist_name: string;
  artist_id: string;
  album_art_url: string;
  duration_ms: number;
}

interface Props {
  code: string;
  me: Participant | null;
  onAdd: (track: SpotifyTrack) => Promise<boolean>;
  onClose: () => void;
}

export default function SearchDrawer({ code, me, onAdd, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SpotifyTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isHost = me?.is_host ?? false;
  const suggestionsLeft = isHost ? null : Math.max(0, 2 - (me?.suggestions_count ?? 0));
  const canAdd = isHost || (suggestionsLeft !== null && suggestionsLeft > 0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const doSearch = useCallback(
    async (q: string) => {
      if (!q.trim()) {
        setResults([]);
        return;
      }
      setSearching(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/rooms/${code}/search?q=${encodeURIComponent(q.trim())}`
        );
        if (res.ok) {
          const data = await res.json();
          setResults(data.tracks ?? []);
        } else {
          setError('Search failed. Try again.');
        }
      } catch {
        setError('Network error.');
      } finally {
        setSearching(false);
      }
    },
    [code]
  );

  function handleQueryChange(val: string) {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(val), 350);
  }

  async function handleAdd(track: SpotifyTrack) {
    if (!canAdd || adding) return;
    setAdding(track.spotify_track_id);
    const ok = await onAdd(track);
    if (ok) {
      setAddedIds((prev) => new Set(prev).add(track.spotify_track_id));
    } else {
      setError('Could not add track. You may have reached your limit.');
    }
    setAdding(null);
  }

  const fmt = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 z-40"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-[#171A1D] border-t border-zinc-800 max-h-[85vh] flex flex-col animate-slide-up">
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="h-1 w-10 rounded-full bg-zinc-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold">Search Tracks</h2>
            <p className="text-xs text-zinc-500 font-mono mt-0.5">
              {isHost
                ? 'Unlimited suggestions'
                : `${suggestionsLeft} suggestion${suggestionsLeft !== 1 ? 's' : ''} remaining`}
            </p>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search input */}
        <div className="px-4 py-3 border-b border-zinc-800">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              ref={inputRef}
              type="text"
              placeholder="Song title or artist…"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              className="w-full rounded-xl bg-[#101214] border border-zinc-800 pl-9 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#E2FF32] focus:outline-none"
            />
            {searching && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500 animate-spin" />
            )}
          </div>
          {error && (
            <p className="mt-2 text-xs text-red-400 font-mono">{error}</p>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto">
          {results.length === 0 && !searching && query.trim() && (
            <p className="text-center text-xs text-zinc-500 font-mono py-10">No results found.</p>
          )}
          {results.length === 0 && !query.trim() && (
            <p className="text-center text-xs text-zinc-500 font-mono py-10">
              Type to search Spotify…
            </p>
          )}

          <ul className="divide-y divide-zinc-800">
            {results.map((track) => {
              const isAdded = addedIds.has(track.spotify_track_id);
              const isAddingThis = adding === track.spotify_track_id;

              return (
                <li key={track.spotify_track_id} className="flex items-center gap-3 px-4 py-3">
                  {track.album_art_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={track.album_art_url}
                      alt={track.title}
                      className="h-11 w-11 rounded-lg object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded-lg bg-zinc-800 flex-shrink-0" />
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{track.title}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      {track.artist_name} · {fmt(track.duration_ms)}
                    </p>
                  </div>

                  <button
                    onClick={() => handleAdd(track)}
                    disabled={!canAdd || isAdded || isAddingThis}
                    className={`flex-shrink-0 flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      isAdded
                        ? 'bg-zinc-800 text-zinc-500 cursor-default'
                        : !canAdd
                        ? 'bg-zinc-800 text-zinc-600 cursor-not-allowed'
                        : 'bg-[#E2FF32] text-black hover:brightness-95'
                    } disabled:opacity-60`}
                  >
                    {isAddingThis ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isAdded ? (
                      '✓ Added'
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </>
  );
}
