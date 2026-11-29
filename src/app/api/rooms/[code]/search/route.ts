import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { spotifyFetch } from '@/lib/spotify';

interface SpotifySearchResponse {
  tracks: {
    items: Array<{
      id: string;
      name: string;
      duration_ms: number;
      artists: Array<{ id: string; name: string }>;
      album: {
        images: Array<{ url: string; width: number; height: number }>;
      };
    }>;
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const q = request.nextUrl.searchParams.get('q')?.trim();

  if (!q || q.length < 1) {
    return NextResponse.json({ error: 'q is required.' }, { status: 400 });
  }

  const supabase = getSupabaseAdminClient();

  const { data: room } = await supabase
    .from('rooms')
    .select('id')
    .eq('code', code)
    .eq('is_active', true)
    .maybeSingle();

  if (!room) {
    return NextResponse.json({ error: 'Room not found.' }, { status: 404 });
  }

  const endpoint = `/search?q=${encodeURIComponent(q)}&type=track&limit=10`;

  const { status, data, retryAfter } = await spotifyFetch<SpotifySearchResponse>(
    room.id,
    endpoint,
    {
      next: { revalidate: 60 },
    } as RequestInit
  );

  if (status === 429) {
    return NextResponse.json(
      { error: 'Rate limited. Try again shortly.' },
      {
        status: 429,
        headers: retryAfter ? { 'Retry-After': String(retryAfter) } : {},
      }
    );
  }

  if (!data) {
    return NextResponse.json({ tracks: [] });
  }

  const tracks = (data.tracks?.items ?? []).map((t) => ({
    spotify_track_id: t.id,
    title: t.name,
    artist_name: t.artists[0]?.name ?? 'Unknown Artist',
    artist_id: t.artists[0]?.id ?? '',
    album_art_url: t.album.images[0]?.url ?? '',
    duration_ms: t.duration_ms,
  }));

  return NextResponse.json({ tracks });
}
