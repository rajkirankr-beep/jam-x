import Link from 'next/link';
import { Disc3, Users, ArrowUpRight } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#101214] text-white flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="space-y-2">
          <span className="inline-block rounded-full bg-[#E2FF32]/10 border border-[#E2FF32]/30 px-3 py-1 font-mono text-xs text-[#E2FF32]">
            JAM X // V1
          </span>
          <h1 className="text-3xl font-bold tracking-tight">Crowd-sourced Spotify queues.</h1>
          <p className="text-sm text-zinc-400">
            Start a room with Spotify, share a 4-digit code, and let everyone vote on what plays next.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3">
          <Link
            href="/host/create"
            className="group rounded-2xl bg-[#171A1D] border border-zinc-800 hover:border-[#E2FF32]/60 p-5 transition flex items-center justify-between"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E2FF32] text-black">
                <Disc3 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-base">Host a Room</h2>
                <p className="text-xs text-zinc-400">Link Spotify & generate a 4-digit code</p>
              </div>
            </div>
            <ArrowUpRight className="h-5 w-5 text-zinc-500 group-hover:text-[#E2FF32] transition" />
          </Link>

          <Link
            href="/lobby"
            className="group rounded-2xl bg-[#171A1D] border border-zinc-800 hover:border-zinc-600 p-5 transition flex items-center justify-between"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-800 text-white">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-base">Join a Room</h2>
                <p className="text-xs text-zinc-400">Enter a 4-digit code — no login needed</p>
              </div>
            </div>
            <ArrowUpRight className="h-5 w-5 text-zinc-500 group-hover:text-white transition" />
          </Link>
        </div>
      </div>
    </main>
  );
}