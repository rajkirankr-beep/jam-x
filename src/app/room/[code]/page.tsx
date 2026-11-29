'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { QrCode } from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type { PublicRoom, Participant, QueueItem, Vote } from '@/types/database';
import NowPlayingCard from '@/components/NowPlayingCard';
import QueueList from '@/components/QueueList';
import SearchDrawer from '@/components/SearchDrawer';
import QrModal from '@/components/QrModal';

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = params.code as string;

  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [me, setMe] = useState<Participant | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const syncIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Hydrate localStorage from one-time URL params ──────────────────────────
  useEffect(() => {
    const token = searchParams.get('session_token');
    const pid = searchParams.get('participant_id');

    if (token && pid) {
      localStorage.setItem(`jamx_token_${code}`, token);
      localStorage.setItem(`jamx_participant_${code}`, pid);
      // Clean the URL without re-rendering
      router.replace(`/room/${code}`);
    }
  }, [code, router, searchParams]);

  // ── Guard: redirect if no token ────────────────────────────────────────────
  useEffect(() => {
    const token = localStorage.getItem(`jamx_token_${code}`);
    if (!token) {
      router.replace(`/lobby?code=${code}`);
    }
  }, [code, router]);

  // ── Initial data fetch ─────────────────────────────────────────────────────
  const loadInitialData = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const participantId = localStorage.getItem(`jamx_participant_${code}`);

    // Room
    const { data: roomData } = await supabase
      .from('rooms')
      .select('id, code, host_id, is_active, created_at')
      .eq('code', code)
      .maybeSingle();

    if (!roomData) {
      setLoading(false);
      return;
    }
    setRoom(roomData as PublicRoom);

    // Participants
    const { data: pData } = await supabase
      .from('participants')
      .select('id, room_id, username, session_token, is_host, suggestions_count, created_at')
      .eq('room_id', roomData.id);
    setParticipants((pData ?? []) as Participant[]);

    // Find self
    if (participantId) {
      const self = (pData ?? []).find((p: Participant) => p.id === participantId) as
        | Participant
        | undefined;
      if (self) setMe(self as Participant);
    }

    // Queue
    const { data: qData } = await supabase
      .from('queue_items')
      .select(
        'id, room_id, added_by, spotify_track_id, artist_id, title, artist_name, album_art_url, duration_ms, status, upvote_count, duplicate_count, priority_score, created_at'
      )
      .eq('room_id', roomData.id)
      .order('priority_score', { ascending: false });
    setQueue((qData ?? []) as QueueItem[]);

    // Votes by this participant
    if (participantId) {
      const { data: vData } = await supabase
        .from('votes')
        .select('queue_item_id')
        .eq('participant_id', participantId);
      setMyVotes(new Set((vData ?? []).map((v: Pick<Vote, 'queue_item_id'>) => v.queue_item_id)));
    }

    setLoading(false);
  }, [code]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // ── Realtime subscriptions ─────────────────────────────────────────────────
  useEffect(() => {
    if (!room) return;
    const supabase = getSupabaseBrowserClient();

    const channel = supabase
      .channel(`room-${room.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${room.id}` },
        (payload) => {
          if (payload.new && typeof payload.new === 'object') {
            setRoom((prev) => ({ ...prev, ...(payload.new as PublicRoom) }));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'participants', filter: `room_id=eq.${room.id}` },
        () => {
          // Refresh participants list
          supabase
            .from('participants')
            .select('id, room_id, username, session_token, is_host, suggestions_count, created_at')
            .eq('room_id', room.id)
            .then(({ data }) => {
              if (data) {
                setParticipants(data as Participant[]);
                const participantId = localStorage.getItem(`jamx_participant_${code}`);
                if (participantId) {
                  const self = data.find((p: Participant) => p.id === participantId);
                  if (self) setMe(self as Participant);
                }
              }
            });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queue_items',
          filter: `room_id=eq.${room.id}`,
        },
        () => {
          supabase
            .from('queue_items')
            .select(
              'id, room_id, added_by, spotify_track_id, artist_id, title, artist_name, album_art_url, duration_ms, status, upvote_count, duplicate_count, priority_score, created_at'
            )
            .eq('room_id', room.id)
            .order('priority_score', { ascending: false })
            .then(({ data }) => {
              if (data) setQueue(data as QueueItem[]);
            });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room, code]);

  // ── Sync polling (5s) ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!room?.is_active) return;

    syncIntervalRef.current = setInterval(() => {
      fetch(`/api/rooms/${code}/sync`).catch(() => {/* silent */});
    }, 5_000);

    return () => {
      if (syncIntervalRef.current) clearInterval(syncIntervalRef.current);
    };
  }, [code, room?.is_active]);

  // ── Host control helper ────────────────────────────────────────────────────
  const hostAction = useCallback(
    async (action: string) => {
      const token = localStorage.getItem(`jamx_token_${code}`);
      await fetch(`/api/rooms/${code}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionToken: token, action }),
      });
    },
    [code]
  );

  // ── Vote toggle ────────────────────────────────────────────────────────────
  const handleVote = useCallback(
    async (queueItemId: string) => {
      const token = localStorage.getItem(`jamx_token_${code}`);
      const res = await fetch(`/api/rooms/${code}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionToken: token, queueItemId }),
      });
      if (res.ok) {
        const data = await res.json();
        setMyVotes((prev) => {
          const next = new Set(prev);
          if (data.voted) next.add(queueItemId);
          else next.delete(queueItemId);
          return next;
        });
      }
    },
    [code]
  );

  // ── Add to queue ───────────────────────────────────────────────────────────
  const handleAdd = useCallback(
    async (track: {
      spotify_track_id: string;
      title: string;
      artist_name: string;
      artist_id: string;
      album_art_url: string;
      duration_ms: number;
    }) => {
      const token = localStorage.getItem(`jamx_token_${code}`);
      const res = await fetch(`/api/rooms/${code}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionToken: token, track }),
      });
      if (res.ok && me) {
        setMe((prev) =>
          prev ? { ...prev, suggestions_count: prev.suggestions_count + 1 } : prev
        );
      }
      return res.ok;
    },
    [code, me]
  );

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <main className="min-h-screen bg-[#101214] text-white flex items-center justify-center">
        <p className="text-sm font-mono text-zinc-500">Loading room…</p>
      </main>
    );
  }

  // ── Session Ended ──────────────────────────────────────────────────────────
  if (!room?.is_active) {
    return (
      <main className="min-h-screen bg-[#101214] text-white flex flex-col items-center justify-center gap-6 px-4">
        <div className="rounded-2xl bg-[#171A1D] border border-zinc-800 p-10 text-center max-w-sm w-full">
          <p className="text-4xl mb-4">🎵</p>
          <h1 className="text-xl font-semibold mb-2">Session Ended</h1>
          <p className="text-sm text-zinc-400 mb-6">The host has closed this jam room.</p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-[#E2FF32] px-6 py-3 text-sm font-semibold text-black hover:brightness-95"
          >
            Back to Home
          </Link>
        </div>
      </main>
    );
  }

  const nowPlaying = queue.find((q) => q.status === 'playing') ?? null;
  const isHost = me?.is_host ?? false;

  return (
    <main className="min-h-screen bg-[#101214] text-white flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-4 border-b border-zinc-800">
        <div>
          <span className="text-xs font-mono text-zinc-500 uppercase tracking-widest">Room</span>
          <span className="ml-2 font-mono text-[#E2FF32] text-lg font-bold tracking-widest">
            {code}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-zinc-500">
            {participants.length} listener{participants.length !== 1 ? 's' : ''}
          </span>
          <button
            onClick={() => setShowQr(true)}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-400 hover:border-zinc-600 hover:text-white"
          >
            <QrCode className="h-3.5 w-3.5" />
            Invite
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4 max-w-xl mx-auto w-full">
        <NowPlayingCard
          track={nowPlaying}
          isHost={isHost}
          onSkip={() => hostAction('skip')}
          onTogglePlay={() => hostAction('toggle_play')}
          onEndRoom={() => hostAction('end_room')}
        />

        <QueueList
          items={queue}
          myVotes={myVotes}
          code={code}
          onVote={handleVote}
        />
      </div>

      {/* Footer: Add Song */}
      <div className="sticky bottom-0 bg-[#101214] border-t border-zinc-800 px-4 py-3">
        <button
          onClick={() => setShowSearch(true)}
          className="w-full rounded-xl bg-[#E2FF32] py-3.5 text-sm font-semibold text-black hover:brightness-95"
        >
          + Add a Song
        </button>
      </div>

      {/* Drawers / Modals */}
      {showSearch && (
        <SearchDrawer
          code={code}
          me={me}
          onAdd={handleAdd}
          onClose={() => setShowSearch(false)}
        />
      )}
      {showQr && <QrModal code={code} onClose={() => setShowQr(false)} />}
    </main>
  );
}
