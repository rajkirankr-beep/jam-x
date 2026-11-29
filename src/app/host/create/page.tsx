import Link from 'next/link';
import { ArrowLeft, Disc3 } from 'lucide-react';

export const instant = false;

export default async function HostCreatePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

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
              <Disc3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Host a Session</h1>
              <p className="text-xs text-zinc-400">Requires Spotify Premium for queue playback</p>
            </div>
          </div>

          <form method="GET" action="/api/auth/spotify/login" className="space-y-4">
            <div>
              <label
                htmlFor="hostName"
                className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-2"
              >
                Host Display Name
              </label>
              <input
                id="hostName"
                name="hostName"
                type="text"
                required
                minLength={2}
                maxLength={30}
                placeholder="e.g. Rajkiran"
                className="w-full rounded-xl bg-[#101214] border border-zinc-800 px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:border-[#E2FF32] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-lg bg-red-950/50 border border-red-900/60 px-3 py-2 text-xs text-red-300">
                Spotify authorization failed ({error}). Open the app at{' '}
                <code className="text-white">http://127.0.0.1:3000</code> and try again.
              </p>
            )}

            <button
              type="submit"
              className="w-full cursor-pointer rounded-xl bg-[#E2FF32] py-3.5 text-sm font-semibold text-black transition hover:brightness-95"
            >
              Connect Spotify & Launch Room
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}