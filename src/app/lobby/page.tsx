'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Users } from 'lucide-react';

function LobbyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const prefillCode = searchParams.get('code');
    if (prefillCode && /^\d{4}$/.test(prefillCode)) {
      setCode(prefillCode);
    }
    const savedName = localStorage.getItem('jamx_username');
    if (savedName) setUsername(savedName);
  }, [searchParams]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const existingToken = localStorage.getItem(`jamx_token_${code}`);
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, username, sessionToken: existingToken }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to join room');
        setLoading(false);
        return;
      }

      localStorage.setItem('jamx_username', data.participant.username);
      localStorage.setItem(`jamx_token_${data.roomCode}`, data.participant.session_token);
      localStorage.setItem(`jamx_participant_${data.roomCode}`, data.participant.id);

      router.push(`/room/${data.roomCode}`);
    } catch {
      setError('Network error. Check your connection.');
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleJoin} className="space-y-4">
      <div>
        <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-2">
          4-Digit Room Code
        </label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={4}
          placeholder="4829"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          className="w-full rounded-xl bg-[#101214] border border-zinc-800 px-4 py-3.5 text-center font-mono text-2xl tracking-[0.4em] text-white focus:border-[#E2FF32] focus:outline-none"
          required
        />
      </div>

      <div>
        <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-2">
          Your Name
        </label>
        <input
          type="text"
          maxLength={30}
          placeholder="e.g. Alex"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full rounded-xl bg-[#101214] border border-zinc-800 px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:border-[#E2FF32] focus:outline-none"
          required
        />
      </div>

      {error && (
        <p className="rounded-lg bg-red-950/50 border border-red-900/60 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || code.length !== 4 || username.trim().length < 2}
        className="w-full rounded-xl bg-[#E2FF32] py-3.5 text-sm font-semibold text-black transition hover:brightness-95 disabled:opacity-40"
      >
        {loading ? 'Joining Room...' : 'Join Queue'}
      </button>
    </form>
  );
}

export default function LobbyPage() {
  return (
    <main className="min-h-screen bg-[#101214] text-white flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-mono text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>

        <div className="rounded-2xl bg-[#171A1D] border border-zinc-800/80 p-6 space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E2FF32]/10 text-[#E2FF32]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Join a Jam Room</h1>
              <p className="text-xs text-zinc-400">No Spotify account required</p>
            </div>
          </div>

          <Suspense fallback={<div className="text-xs text-zinc-500">Loading...</div>}>
            <LobbyForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}