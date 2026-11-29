import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { spotifyFetch } from '@/lib/spotify';

interface SpotifyCurrentlyPlaying {
  is_playing: boolean;
  progress_ms: number | null;
  item: {
    id: string;
    duration_ms: number;
  } | null;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const supabase = getSupabaseAdminClient();

  // 1. Load room
  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select('id, is_active, transition_lock_until')
    .eq('code', code)
    .eq('is_active', true)
    .maybeSingle();

  if (roomError || !room) {
    return NextResponse.json({ error: 'Room not found or inactive.' }, { status: 404 });
  }

  // 2. Fetch currently playing from Spotify
  const { status: spStatus, data: nowPlaying } =
    await spotifyFetch<SpotifyCurrentlyPlaying>(room.id, '/me/player/currently-playing');

  // 3. Sync playing → played when track changes
  if (spStatus === 200 && nowPlaying?.item) {
    const currentSpotifyId = nowPlaying.item.id;

    // Mark any "playing" item that no longer matches the current Spotify track as "played"
    await supabase
      .from('queue_items')
      .update({ status: 'played' })
      .eq('room_id', room.id)
      .eq('status', 'playing')
      .neq('spotify_track_id', currentSpotifyId);

    // If the current Spotify track is in our queue as "queued", mark it "playing"
    await supabase
      .from('queue_items')
      .update({ status: 'playing' })
      .eq('room_id', room.id)
      .eq('status', 'queued')
      .eq('spotify_track_id', currentSpotifyId);
  } else if (spStatus !== 200) {
    // No track info – mark any currently-playing as played
    await supabase
      .from('queue_items')
      .update({ status: 'played' })
      .eq('room_id', room.id)
      .eq('status', 'playing');
  }

  // 4. Determine if we should queue the next track
  const remaining =
    nowPlaying?.item && nowPlaying.progress_ms != null
      ? nowPlaying.item.duration_ms - nowPlaying.progress_ms
      : 0;

  const isNearEnd = nowPlaying?.is_playing ? remaining < 12_000 : true;

  if (!isNearEnd) {
    return NextResponse.json({ synced: true, queued: false });
  }

  // 5. Check transition lock
  const lockExpiry = room.transition_lock_until
    ? new Date(room.transition_lock_until).getTime()
    : 0;
  if (lockExpiry > Date.now()) {
    return NextResponse.json({ synced: true, queued: false, locked: true });
  }

  // 6. Atomically claim the lock
  const newLockUntil = new Date(Date.now() + 10_000).toISOString();
  const { data: lockResult } = await supabase
    .from('rooms')
    .update({ transition_lock_until: newLockUntil })
    .eq('id', room.id)
    .or(`transition_lock_until.is.null,transition_lock_until.lt.${new Date().toISOString()}`)
    .select('id');

  if (!lockResult || lockResult.length === 0) {
    return NextResponse.json({ synced: true, queued: false, locked: true });
  }

  // 7. Pick top queued item
  const { data: nextItem } = await supabase
    .from('queue_items')
    .select('id, spotify_track_id')
    .eq('room_id', room.id)
    .eq('status', 'queued')
    .order('priority_score', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!nextItem) {
    await supabase
      .from('rooms')
      .update({ transition_lock_until: null })
      .eq('id', room.id);
    return NextResponse.json({ synced: true, queued: false });
  }

  // 8. Queue on Spotify
  const uri = `spotify:track:${nextItem.spotify_track_id}`;
  const { status: queueStatus } = await spotifyFetch(
    room.id,
    `/me/player/queue?uri=${encodeURIComponent(uri)}`,
    { method: 'POST' }
  );

  if (queueStatus === 429) {
    await supabase.from('rooms').update({ transition_lock_until: null }).eq('id', room.id);
    return NextResponse.json({ synced: true, queued: false, rateLimited: true });
  }

  // 9. If Spotify was idle, also start playback
  if (!nowPlaying?.is_playing) {
    await spotifyFetch(room.id, '/me/player/play', { method: 'PUT' });
  }

  // 10. Mark item as playing
  await supabase.from('queue_items').update({ status: 'playing' }).eq('id', nextItem.id);

  return NextResponse.json({ synced: true, queued: true, trackId: nextItem.spotify_track_id });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const supabase = getSupabaseAdminClient();

  let body: { sessionToken?: string; action?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const { sessionToken, action } = body;
  if (!sessionToken || !action) {
    return NextResponse.json({ error: 'sessionToken and action are required.' }, { status: 400 });
  }

  // Verify host
  const { data: participant } = await supabase
    .from('participants')
    .select('id, is_host, room_id')
    .eq('session_token', sessionToken)
    .maybeSingle();

  if (!participant?.is_host) {
    return NextResponse.json({ error: 'Host only.' }, { status: 403 });
  }

  const { data: room } = await supabase
    .from('rooms')
    .select('id')
    .eq('code', code)
    .eq('id', participant.room_id)
    .maybeSingle();

  if (!room) {
    return NextResponse.json({ error: 'Room not found.' }, { status: 404 });
  }

  if (action === 'skip') {
    await spotifyFetch(room.id, '/me/player/next', { method: 'POST' });
    return NextResponse.json({ ok: true });
  }

  if (action === 'toggle_play') {
    const { data: state } = await spotifyFetch<SpotifyCurrentlyPlaying>(
      room.id,
      '/me/player/currently-playing'
    );
    const isPlaying = state?.is_playing ?? false;
    if (isPlaying) {
      await spotifyFetch(room.id, '/me/player/pause', { method: 'PUT' });
    } else {
      await spotifyFetch(room.id, '/me/player/play', { method: 'PUT' });
    }
    return NextResponse.json({ ok: true, wasPlaying: isPlaying });
  }

  if (action === 'end_room') {
    await supabase.from('rooms').update({ is_active: false }).eq('id', room.id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}
