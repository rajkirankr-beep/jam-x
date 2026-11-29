import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

interface QueueTrack {
  spotify_track_id: string;
  title: string;
  artist_name: string;
  artist_id: string;
  album_art_url: string;
  duration_ms: number;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const supabase = getSupabaseAdminClient();

  let body: { sessionToken?: string; track?: QueueTrack };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const { sessionToken, track } = body;

  if (!sessionToken || !track?.spotify_track_id) {
    return NextResponse.json({ error: 'sessionToken and track are required.' }, { status: 400 });
  }

  // Verify participant
  const { data: participant } = await supabase
    .from('participants')
    .select('id, room_id, is_host, suggestions_count')
    .eq('session_token', sessionToken)
    .maybeSingle();

  if (!participant) {
    return NextResponse.json({ error: 'Invalid session.' }, { status: 401 });
  }

  // Confirm room matches
  const { data: room } = await supabase
    .from('rooms')
    .select('id')
    .eq('code', code)
    .eq('id', participant.room_id)
    .eq('is_active', true)
    .maybeSingle();

  if (!room) {
    return NextResponse.json({ error: 'Room not found.' }, { status: 404 });
  }

  // Guest suggestion cap
  if (!participant.is_host && participant.suggestions_count >= 2) {
    return NextResponse.json({ error: 'Suggestion limit reached (max 2).' }, { status: 403 });
  }

  // Check for duplicate track in queue
  const { data: existing } = await supabase
    .from('queue_items')
    .select('id, duplicate_count, status')
    .eq('room_id', room.id)
    .eq('spotify_track_id', track.spotify_track_id)
    .neq('status', 'played')
    .maybeSingle();

  if (existing) {
    // Boost duplicate
    await supabase
      .from('queue_items')
      .update({ duplicate_count: existing.duplicate_count + 1 })
      .eq('id', existing.id);

    // Increment suggestions_count for guest
    if (!participant.is_host) {
      await supabase
        .from('participants')
        .update({ suggestions_count: participant.suggestions_count + 1 })
        .eq('id', participant.id);
    }

    return NextResponse.json({ action: 'boosted', queueItemId: existing.id });
  }

  // Insert new queue item
  const { data: newItem, error: insertError } = await supabase
    .from('queue_items')
    .insert({
      room_id: room.id,
      added_by: participant.id,
      spotify_track_id: track.spotify_track_id,
      artist_id: track.artist_id,
      title: track.title,
      artist_name: track.artist_name,
      album_art_url: track.album_art_url,
      duration_ms: track.duration_ms,
      status: 'queued',
    })
    .select('id')
    .single();

  if (insertError || !newItem) {
    return NextResponse.json({ error: 'Failed to add track.' }, { status: 500 });
  }

  // Increment suggestions_count for guest
  if (!participant.is_host) {
    await supabase
      .from('participants')
      .update({ suggestions_count: participant.suggestions_count + 1 })
      .eq('id', participant.id);
  }

  return NextResponse.json({ action: 'added', queueItemId: newItem.id });
}
