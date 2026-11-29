'use client';

import { useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import type { QueueItem } from '@/types/database';

interface Props {
  items: QueueItem[];
  myVotes: Set<string>;
  code: string;
  onVote: (queueItemId: string) => Promise<void>;
}

export default function QueueList({ items, myVotes, onVote }: Props) {
  const [pending, setPending] = useState<Set<string>>(new Set());

  const queued = items
    .filter((i) => i.status === 'queued')
    .sort((a, b) => {
      if (b.priority_score !== a.priority_score) return b.priority_score - a.priority_score;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

  async function handleVote(id: string) {
    if (pending.has(id)) return;
    setPending((p) => new Set(p).add(id));
    await onVote(id);
    setPending((p) => {
      const next = new Set(p);
      next.delete(id);
      return next;
    });
  }

  if (queued.length === 0) {
    return (
      <div className="rounded-2xl bg-[#171A1D] border border-zinc-800 p-6 text-center">
        <p className="text-sm text-zinc-500 font-mono">Queue is empty — add a track!</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#171A1D] border border-zinc-800 overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-800">
        <h2 className="text-xs font-mono uppercase tracking-widest text-zinc-400">
          Up Next · {queued.length}
        </h2>
      </div>

      <ul className="divide-y divide-zinc-800">
        {queued.map((item, idx) => {
          const voted = myVotes.has(item.id);
          const isPending = pending.has(item.id);

          return (
            <li key={item.id} className="flex items-center gap-3 px-4 py-3">
              {/* Rank */}
              <span className="w-5 text-center text-xs font-mono text-zinc-600 flex-shrink-0">
                {idx + 1}
              </span>

              {/* Album Art */}
              {item.album_art_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.album_art_url}
                  alt={item.title}
                  className="h-11 w-11 rounded-lg object-cover flex-shrink-0"
                />
              ) : (
                <div className="h-11 w-11 rounded-lg bg-zinc-800 flex-shrink-0" />
              )}

              {/* Track info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-white truncate">{item.title}</p>
                  {item.duplicate_count > 1 && (
                    <span className="flex-shrink-0 rounded bg-[#E2FF32]/10 px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#E2FF32]">
                      ×{item.duplicate_count}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <p className="text-xs text-zinc-400 truncate">{item.artist_name}</p>
                  <span className="text-[10px] font-mono text-zinc-600 flex-shrink-0">
                    {item.priority_score}pts
                  </span>
                </div>
              </div>

              {/* Upvote */}
              <button
                onClick={() => handleVote(item.id)}
                disabled={isPending}
                className={`flex flex-col items-center gap-0.5 rounded-xl border px-2.5 py-2 transition ${
                  voted
                    ? 'border-[#E2FF32]/40 bg-[#E2FF32]/10 text-[#E2FF32]'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-white'
                } disabled:opacity-50`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                <span className="text-[10px] font-mono">{item.upvote_count}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
